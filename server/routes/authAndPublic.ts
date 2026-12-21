import { Router } from "express";
import { z } from "zod";
import { db, withTransaction } from "../db";
import {
  authenticate,
  createNotification,
  hashPassword,
  loadAuthUser,
  signAuthToken,
  verifyPassword,
  writeAuditLog,
  type AuthedRequest,
} from "../auth";

export const authAndPublicRouter = Router();

const loginSchema = z.object({
  identifier: z.string().trim().min(3, "Email atau nomor telepon wajib diisi"),
  password: z.string().min(6, "Password minimal 6 karakter"),
});

authAndPublicRouter.post("/auth/login", (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Input login tidak valid" });
    return;
  }
  const { identifier, password } = parsed.data;
  const normalized = identifier.toLowerCase();

  const userRow = db
    .prepare(
      `SELECT id, role, email, telepon, password_hash, is_active, approval_status
       FROM users
       WHERE lower(email) = ? OR telepon = ?`
    )
    .get(normalized, identifier) as
    | {
        id: number;
        role: string;
        email: string | null;
        telepon: string;
        password_hash: string;
        is_active: number;
        approval_status?: string;
      }
    | undefined;

  if (!userRow || !verifyPassword(password, userRow.password_hash)) {
    db.prepare(
      `INSERT INTO login_activities (user_id, identifier, role, status, ip_address, user_agent)
       VALUES (?, ?, ?, 'failed', ?, ?)`
    ).run(userRow?.id ?? null, identifier, userRow?.role ?? null, req.ip || "", req.headers["user-agent"] || "");
    res.status(401).json({ error: "Email/telepon atau password salah." });
    return;
  }

  if (userRow.approval_status === "pending") {
    res.status(403).json({
      error: "Pengajuan akun mitra Anda masih menunggu verifikasi dan persetujuan Super Admin.",
    });
    return;
  }

  if (userRow.approval_status === "rejected") {
    res.status(403).json({
      error: "Pengajuan akun mitra Anda ditolak oleh Super Admin. Hubungi administrator untuk informasi lanjut.",
    });
    return;
  }

  if (!userRow.is_active) {
    res.status(403).json({ error: "Akun Anda dinonaktifkan. Hubungi Super Admin." });
    return;
  }

  const user = loadAuthUser(userRow.id);
  if (!user) {
    res.status(401).json({ error: "Gagal memuat profil pengguna." });
    return;
  }

  db.prepare(
    `INSERT INTO login_activities (user_id, identifier, role, status, ip_address, user_agent)
     VALUES (?, ?, ?, 'success', ?, ?)`
  ).run(user.id, identifier, user.role, req.ip || "", req.headers["user-agent"] || "");

  const token = signAuthToken(user.id, user.role);
  res.json({ token, user });
});

const registerPendonorSchema = z.object({
  nama: z.string().trim().min(2, "Nama lengkap wajib diisi"),
  telepon: z.string().trim().min(9, "Nomor telepon tidak valid"),
  email: z.string().trim().email("Format email tidak valid").optional().or(z.literal("")),
  password: z.string().min(6, "Password minimal 6 karakter"),
  golongan_darah: z.string().optional(),
  jenis_kelamin: z.enum(["L", "P"]).optional(),
});

authAndPublicRouter.post("/auth/register-pendonor", (req, res) => {
  const parsed = registerPendonorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Data registrasi tidak valid" });
    return;
  }

  const data = parsed.data;
  const emailVal = data.email && data.email.trim() !== "" ? data.email.trim().toLowerCase() : null;

  const duplicate = db
    .prepare(`SELECT id FROM users WHERE telepon = ? OR (? IS NOT NULL AND lower(email) = ?)`)
    .get(data.telepon, emailVal, emailVal);

  if (duplicate) {
    res.status(409).json({ error: "Nomor telepon atau email sudah terdaftar." });
    return;
  }

  const createdUser = withTransaction(() => {
    const passHash = hashPassword(data.password);
    const uRes = db
      .prepare(
        `INSERT INTO users (role, nama, email, telepon, password_hash, is_active, approval_status)
         VALUES ('pendonor', ?, ?, ?, ?, 1, 'approved')`
      )
      .run(data.nama, emailVal, data.telepon, passHash);

    const userId = Number(uRes.lastInsertRowid);
    const donorCode = `DNR-${new Date().getFullYear()}-${String(userId).padStart(4, "0")}`;
    const gol = data.golongan_darah || null;
    const rhesus = gol ? (gol.endsWith("-") ? "-" : "+") : null;

    db.prepare(
      `INSERT INTO donor_profiles (user_id, donor_code, jenis_kelamin, golongan_darah, rhesus)
       VALUES (?, ?, ?, ?, ?)`
    ).run(userId, donorCode, data.jenis_kelamin ?? null, gol, rhesus);

    return loadAuthUser(userId)!;
  });

  writeAuditLog({
    actor: createdUser,
    action: "PENDONOR_REGISTERED",
    entityType: "user",
    entityId: createdUser.id,
    statusAfter: "active",
    notes: "Registrasi pendonor baru melalui halaman publik",
  });

  const token = signAuthToken(createdUser.id, createdUser.role);
  res.status(201).json({ token, user: createdUser });
});

const registerMitraSchema = z.object({
  role: z.enum(["petugas", "rumah_sakit"]),
  nama: z.string().trim().min(2, "Nama lengkap wajib diisi"),
  telepon: z.string().trim().min(9, "Nomor telepon wajib diisi (minimal 9 digit)"),
  email: z.string().trim().email("Email institusi wajib valid"),
  password: z.string().min(6, "Password minimal 6 karakter"),
  jabatan: z.string().trim().min(2, "Jabatan atau bagian wajib diisi"),
  pmi_unit_id: z.number().int().positive().optional().nullable(),
  hospital_id: z.number().int().positive().optional().nullable(),
  approval_note: z.string().trim().max(300).optional(),
});

authAndPublicRouter.post("/auth/register-mitra", (req, res) => {
  const parsed = registerMitraSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Data pengajuan akun mitra tidak valid" });
    return;
  }
  const d = parsed.data;
  const emailVal = d.email.trim().toLowerCase();

  let orgName = "";
  let pmiUnitId: number | null = null;
  let hospitalId: number | null = null;

  if (d.role === "petugas") {
    if (!d.pmi_unit_id) {
      res.status(400).json({ error: "Unit PMI / UTD wajib dipilih." });
      return;
    }
    const unit = db
      .prepare(`SELECT id, nama FROM pmi_units WHERE id = ? AND is_active = 1`)
      .get(d.pmi_unit_id) as { id: number; nama: string } | undefined;
    if (!unit) {
      res.status(400).json({ error: "Unit PMI / UTD yang dipilih tidak ditemukan atau tidak aktif." });
      return;
    }
    pmiUnitId = unit.id;
    orgName = unit.nama;
  } else {
    if (!d.hospital_id) {
      res.status(400).json({ error: "Rumah Sakit Mitra wajib dipilih." });
      return;
    }
    const hosp = db
      .prepare(`SELECT id, nama FROM hospitals WHERE id = ? AND is_active = 1`)
      .get(d.hospital_id) as { id: number; nama: string } | undefined;
    if (!hosp) {
      res.status(400).json({ error: "Rumah Sakit Mitra yang dipilih tidak ditemukan atau tidak aktif." });
      return;
    }
    hospitalId = hosp.id;
    orgName = hosp.nama;
  }

  const duplicate = db
    .prepare(`SELECT id FROM users WHERE telepon = ? OR lower(email) = ?`)
    .get(d.telepon, emailVal);
  if (duplicate) {
    res.status(409).json({ error: "Nomor telepon atau email sudah terdaftar pada sistem." });
    return;
  }

  const passHash = hashPassword(d.password);
  const insertRes = db
    .prepare(
      `INSERT INTO users (role, nama, email, telepon, password_hash, pmi_unit_id, jabatan, hospital_id, is_active, approval_status, approval_note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'pending', ?)`
    )
    .run(
      d.role,
      d.nama,
      emailVal,
      d.telepon,
      passHash,
      pmiUnitId,
      d.jabatan,
      hospitalId,
      d.approval_note?.trim() || ""
    );

  const newUserId = Number(insertRes.lastInsertRowid);
  const roleLabel = d.role === "petugas" ? "PMI / UTD" : "Rumah Sakit";

  createNotification({
    targetRole: "admin",
    category: "sistem",
    title: `Pengajuan Akun Mitra Baru (${roleLabel})`,
    message: `${d.nama} (${d.jabatan}) mengajukan akun ${roleLabel} untuk ${orgName}. Buka Manajemen Pengguna untuk menyetujui atau menolak.`,
    link: "/admin/users",
  });

  writeAuditLog({
    actor: {
      id: newUserId,
      role: d.role,
      nama: d.nama,
      email: emailVal,
      telepon: d.telepon,
      pmi_unit_id: pmiUnitId,
      jabatan: d.jabatan,
      hospital_id: hospitalId,
      default_pmi_unit_id: null,
      permissions: [],
    },
    action: "PARTNER_REGISTRATION_SUBMITTED",
    entityType: "user",
    entityId: newUserId,
    statusAfter: "pending",
    notes: `Pengajuan akun ${roleLabel} (${orgName})${d.approval_note ? ` · ${d.approval_note}` : ""}`,
  });

  res.status(201).json({
    pending: true,
    message: `Pengajuan akun ${roleLabel} untuk ${orgName} berhasil dikirim. Akun akan aktif setelah disetujui oleh Super Admin.`,
  });
});

authAndPublicRouter.get("/auth/me", authenticate, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

authAndPublicRouter.put("/auth/profile", authenticate, (req: AuthedRequest, res) => {
  const schema = z.object({
    nama: z.string().trim().min(2),
    email: z.string().trim().email().optional().or(z.literal("")),
    telepon: z.string().trim().min(9),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Data profil tidak valid" });
    return;
  }
  const emailVal = parsed.data.email ? parsed.data.email.toLowerCase() : null;
  try {
    db.prepare(`UPDATE users SET nama = ?, email = ?, telepon = ?, updated_at = datetime('now') WHERE id = ?`).run(
      parsed.data.nama,
      emailVal,
      parsed.data.telepon,
      req.user!.id
    );
    const updated = loadAuthUser(req.user!.id);
    res.json({ user: updated });
  } catch {
    res.status(409).json({ error: "Email atau telepon sudah digunakan akun lain." });
  }
});

authAndPublicRouter.put("/auth/password", authenticate, (req: AuthedRequest, res) => {
  const schema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(6, "Password baru minimal 6 karakter"),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Input password tidak valid" });
    return;
  }
  const row = db.prepare(`SELECT password_hash FROM users WHERE id = ?`).get(req.user!.id) as {
    password_hash: string;
  };
  if (!verifyPassword(parsed.data.currentPassword, row.password_hash)) {
    res.status(400).json({ error: "Password saat ini tidak sesuai." });
    return;
  }
  db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
    hashPassword(parsed.data.newPassword),
    req.user!.id
  );
  res.json({ message: "Password berhasil diperbarui." });
});

authAndPublicRouter.get("/public/landing", (_req, res) => {
  const pmiUnits = (db.prepare(`SELECT COUNT(*) AS c FROM pmi_units WHERE is_active = 1`).get() as { c: number }).c;
  const hospitals = (db.prepare(`SELECT COUNT(*) AS c FROM hospitals WHERE is_active = 1`).get() as { c: number }).c;
  const donors = (db.prepare(`SELECT COUNT(*) AS c FROM users WHERE role = 'pendonor' AND is_active = 1`).get() as { c: number }).c;
  const availableBags = (
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM blood_bags WHERE status = 'darah_tersedia' AND datetime(tanggal_kedaluwarsa) > datetime('now')`
      )
      .get() as { c: number }
  ).c;

  const stockSummary = db
    .prepare(
      `SELECT golongan_darah, COUNT(*) AS jumlah
       FROM blood_bags
       WHERE status = 'darah_tersedia' AND datetime(tanggal_kedaluwarsa) > datetime('now')
       GROUP BY golongan_darah
       ORDER BY golongan_darah ASC`
    )
    .all();

  const events = db
    .prepare(
      `SELECT e.id, e.judul, e.lokasi, e.kuota, e.tanggal_mulai, p.nama AS pmi_unit_name, p.kota,
              (SELECT COUNT(*) FROM donor_registrations r WHERE r.event_id = e.id AND r.status != 'dibatalkan') AS pendaftar_count
       FROM donor_events e
       JOIN pmi_units p ON p.id = e.pmi_unit_id
       WHERE e.status = 'aktif' AND e.tipe = 'umum'
       ORDER BY e.tanggal_mulai ASC LIMIT 4`
    )
    .all();

  const news = db
    .prepare(
      `SELECT id, judul, slug, kategori, cover_image, published_at, substr(konten, 1, 160) AS ringkasan
       FROM news_articles WHERE status = 'published' ORDER BY published_at DESC LIMIT 3`
    )
    .all();

  const testimonials = db
    .prepare(
      `SELECT t.id, t.kategori, t.judul, t.isi, t.created_at,
              u.nama AS donor_nama,
              COALESCE(dp.total_donations, 0) AS total_donations,
              p.nama AS pmi_unit_name, p.kota AS pmi_kota
       FROM donor_testimonials t
       JOIN users u ON u.id = t.donor_id
       LEFT JOIN donor_profiles dp ON dp.user_id = u.id
       JOIN pmi_units p ON p.id = t.pmi_unit_id
       WHERE t.status = 'disetujui' AND t.tampil_publik = 1 AND t.bersedia_publik = 1
       ORDER BY COALESCE(t.reviewed_at, t.created_at) DESC
       LIMIT 3`
    )
    .all();

  res.json({
    stats: { pmiUnits, hospitals, donors, availableBags },
    stockSummary,
    events,
    news,
    testimonials,
  });
});

authAndPublicRouter.get("/public/news", (_req, res) => {
  const rows = db
    .prepare(
      `SELECT n.*, u.nama AS author_name
       FROM news_articles n LEFT JOIN users u ON u.id = n.author_id
       WHERE n.status = 'published'
       ORDER BY n.published_at DESC`
    )
    .all();
  res.json({ articles: rows });
});

authAndPublicRouter.get("/public/news/:slug", (req, res) => {
  const row = db
    .prepare(
      `SELECT n.*, u.nama AS author_name
       FROM news_articles n LEFT JOIN users u ON u.id = n.author_id
       WHERE n.slug = ? AND n.status = 'published'`
    )
    .get(req.params.slug);
  if (!row) {
    res.status(404).json({ error: "Artikel tidak ditemukan." });
    return;
  }
  res.json({ article: row });
});

authAndPublicRouter.get("/public/edukasi", (_req, res) => {
  const items = db.prepare(`SELECT * FROM donor_educations ORDER BY id ASC`).all();
  res.json({ items });
});

authAndPublicRouter.get("/public/komunitas", (_req, res) => {
  const items = db.prepare(`SELECT * FROM donor_communities ORDER BY anggota_count DESC`).all();
  const testimonials = db
    .prepare(
      `SELECT t.id, t.kategori, t.judul, t.isi, t.created_at,
              u.nama AS donor_nama,
              COALESCE(dp.total_donations, 0) AS total_donations,
              p.nama AS pmi_unit_name, p.kota AS pmi_kota
       FROM donor_testimonials t
       JOIN users u ON u.id = t.donor_id
       LEFT JOIN donor_profiles dp ON dp.user_id = u.id
       JOIN pmi_units p ON p.id = t.pmi_unit_id
       WHERE t.status = 'disetujui' AND t.tampil_publik = 1 AND t.bersedia_publik = 1
       ORDER BY COALESCE(t.reviewed_at, t.created_at) DESC
       LIMIT 12`
    )
    .all();
  res.json({ items, testimonials });
});

authAndPublicRouter.get("/public/pmi-units", (_req, res) => {
  const units = db.prepare(`SELECT id, kode, nama, kota, alamat, telepon FROM pmi_units WHERE is_active = 1`).all();
  const hospitals = db.prepare(`SELECT id, kode, nama, kota FROM hospitals WHERE is_active = 1`).all();
  res.json({ pmiUnits: units, hospitals });
});
