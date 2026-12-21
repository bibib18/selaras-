import { useState } from "react";
import { useAuth, type UserRole } from "../context/AuthContext";
import {
  BookOpen,
  Building2,
  ClipboardCheck,
  HeartHandshake,
  Hospital,
  QrCode,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";

type GuideSectionKey = "ringkasan" | "pendonor" | "petugas" | "rumah_sakit" | "admin";

const GUIDE_SECTIONS: Record<
  GuideSectionKey,
  {
    title: string;
    subtitle: string;
    steps: { title: string; detail: string; actionTab?: string; actionLabel?: string }[];
  }
> = {
  ringkasan: {
    title: "Gambaran Umum & Fitur Terbaru SELARAS+",
    subtitle: "Ringkasan pembaruan utama agar pendonor, PMI/UTD, rumah sakit, dan admin langsung memahami alur kerja terbaru.",
    steps: [
      {
        title: "01. Pendaftaran Pendonor & Pengajuan Akun Mitra (PMI / RS)",
        detail:
          "Calon pendonor dapat mendaftar di halaman Daftar dan akun langsung aktif. Untuk petugas PMI/UTD dan Rumah Sakit tersedia tab Mitra PMI / Rumah Sakit yang diverifikasi serta disetujui Super Admin sebelum dapat masuk ke sistem.",
      },
      {
        title: "02. Aturan Jeda Donor Minimal 60 Hari",
        detail:
          "Sistem menghitung otomatis jeda minimal 60 hari sejak tanggal donor darah utuh terakhir di Dashboard Pendonor dan memvalidasi pendaftaran kegiatan baru sesuai aturan tersebut.",
      },
      {
        title: "03. QR Code Bisa Diperbesar & Dipindai Kamera",
        detail:
          "Klik QR pendaftaran (REG-...) atau QR kantong darah (SLR-...) untuk memperbesarnya hingga ukuran layar penuh agar mudah dipindai melalui fitur Scan Kamera QR di menu Petugas PMI dan Blood Traceability.",
      },
      {
        title: "04. Pengingat & Laporan Kondisi Pasca-Donor",
        detail:
          "Setelah pengambilan darah selesai—termasuk bila pengambilan dihentikan (Stop) atau tercatat reaksi seperti pusing/memar—pendonor mendapat pengingat di Notifikasi, Dashboard, dan Riwayat Donor untuk mengonfirmasi kondisi baik atau melapor ke tim medis PMI.",
      },
      {
        title: "05. Filter Unit PMI di Ketersediaan Darah & Testimoni Evaluasi",
        detail:
          "Rumah Sakit dan Admin dapat menyaring Ketersediaan Darah berdasarkan Unit PMI asal, golongan darah, dan komponen. Pendonor juga dapat mengirim testimoni atau saran perbaikan langsung ke PMI tujuan.",
      },
    ],
  },
  pendonor: {
    title: "Panduan Pendonor Sukarela",
    subtitle: "Langkah lengkap mulai dari membuat akun, ikut donor darah, hingga pemantauan pemulihan pasca-donor.",
    steps: [
      {
        title: "01. Lengkapi Profil & Identitas Pendonor",
        detail:
          "Masuk ke menu Profil Saya untuk melengkapi NIK, tanggal lahir, golongan darah, serta alamat agar kartu digital (kode DNR) dan riwayat donasi tercatat akurat.",
        actionTab: "donor-profile",
        actionLabel: "Buka Profil Saya",
      },
      {
        title: "02. Daftar Kegiatan & Isi 41 Pertanyaan Kuesioner",
        detail:
          "Pilih jadwal di Jadwal & Kegiatan (sistem memeriksa aturan jeda minimal 60 hari), lengkapi kuesioner skrining kesehatan dan Informed Consent untuk menerbitkan nomor antrean serta QR pendaftaran.",
        actionTab: "donor-events",
        actionLabel: "Lihat Jadwal Kegiatan",
      },
      {
        title: "03. Tunjukkan QR Check-In & Jalani Pemeriksaan Medis",
        detail:
          "Di lokasi UTD, buka Riwayat Donor lalu klik gambar QR pendaftaran Anda untuk memperbesar tampilan agar petugas mudah memindai saat Check-In, dilanjutkan Wawancara Dokter, Cek HB, dan Aftap.",
        actionTab: "donor-history",
        actionLabel: "Buka Riwayat & Tiket QR",
      },
      {
        title: "04. Pantau Pengingat & Lapor Kondisi Pasca-Donor",
        detail:
          "Setelah donor selesai atau bila proses donor dihentikan (Stop), cek pengingat di Dashboard atau Riwayat Donor. Tekan Kondisi Saya Baik bila pulih tanpa keluhan, atau klik Lapor Kondisi Pasca-Donor bila mengalami pusing, lemas, atau memar agar tim medis PMI menindaklanjuti.",
        actionTab: "donor-history",
        actionLabel: "Buka Pemantauan Pasca-Donor",
      },
      {
        title: "05. Kirim Testimoni & Masukan Layanan ke PMI",
        detail:
          "Gunakan menu Testimoni & Masukan untuk memberi evaluasi pelayanan kepada PMI tujuan. Anda dapat memilih apakah masukan bersifat internal atau diizinkan tampil di halaman publik setelah disetujui PMI.",
        actionTab: "donor-testimonials",
        actionLabel: "Tulis Testimoni",
      },
    ],
  },
  petugas: {
    title: "Panduan Petugas PMI / UTD",
    subtitle: "Operasional UTD dari check-in pendonor, aftap, uji lab IMLTD, rantai dingin, hingga distribusi ke rumah sakit.",
    steps: [
      {
        title: "01. Kegiatan Donor & Check-In Scan QR",
        detail:
          "Buat jadwal donor di Kegiatan Donor, lalu gunakan fitur Scan Kamera QR atau input kode REG-... di Wawancara Dokter untuk memverifikasi kehadiran, memeriksa jawaban kuesioner, dan mencatat hasil Cek HB serta keputusan Dokter.",
        actionTab: "pmi-checkin",
        actionLabel: "Buka Wawancara Dokter",
      },
      {
        title: "02. Petugas Aftap & Pantauan Kondisi Pasca-Donor",
        detail:
          "Catat status pengambilan darah (Lancar, Tak Lancar, atau Stop beserta volume cc dan reaksi fisik) untuk menerbitkan kode kantong SLR. Pantau laporan keluhan pendonor melalui sub-tab Pantauan Reaksi, Stop & Keluhan Pasca-Donor dan isi catatan tindak lanjut medis.",
        actionTab: "pmi-aftap",
        actionLabel: "Buka Petugas Aftap",
      },
      {
        title: "03. Uji Lab IMLTD, Pengolahan Komponen & Cold Chain",
        detail:
          "Input hasil uji saring (HIV, HBV, HCV, Sifilis) dan pengolahan komponen (WB/PRC/TC/FFP/AHF) di Pemeriksaan & Olah agar kantong berstatus tersedia. Catat suhu penyimpanan berkala di Cold Chain.",
        actionTab: "pmi-lab",
        actionLabel: "Buka Pemeriksaan & Olah",
      },
      {
        title: "04. Tinjau Permintaan RS, Distribusi & Tagihan BPPD",
        detail:
          "Proses permintaan darah dari Rumah Sakit di Permintaan Darah, siapkan pengiriman kantong sesuai prinsip FEFO di Distribusi, serta pantau status invoice BPPD di BPPD & Pembayaran.",
        actionTab: "requests",
        actionLabel: "Buka Permintaan Darah",
      },
      {
        title: "05. Evaluasi Testimoni Pendonor & SELARAS AI",
        detail:
          "Tinjau masukan dari pendonor di Evaluasi & Testimoni untuk perbaikan layanan unit PMI atau persetujuan publikasi, serta manfaatkan AI Assistant untuk rangkuman stok dan deteksi anomali.",
        actionTab: "pmi-testimonials",
        actionLabel: "Buka Evaluasi & Testimoni",
      },
    ],
  },
  rumah_sakit: {
    title: "Panduan Rumah Sakit / BDRS",
    subtitle: "Cek stok tiap PMI, ajukan permintaan darah, lacak pengiriman QR, dan selesaikan administrasi BPPD.",
    steps: [
      {
        title: "01. Cek Ketersediaan Darah per Unit PMI",
        detail:
          "Buka menu Ketersediaan Darah, lalu gunakan Filter Dari Unit PMI, Golongan Darah, dan Komponen untuk melihat jumlah kantong tersedia serta status kedaluwarsa di tiap PMI/UTD.",
        actionTab: "inventory",
        actionLabel: "Buka Ketersediaan Darah",
      },
      {
        title: "02. Ajukan Permintaan Darah (Umum atau BPJS)",
        detail:
          "Pada menu Permintaan Darah, pilih PMI/UTD tujuan, tingkat urgensi (Biasa, Mendesak, atau Darurat), penjamin (Umum atau BPJS dengan No. SEP), serta rincian golongan dan komponen darah.",
        actionTab: "requests",
        actionLabel: "Ajukan Permintaan",
      },
      {
        title: "03. Lacak Pengiriman & Konfirmasi Penerimaan",
        detail:
          "Pantau status pengiriman di Distribusi Masuk dan klik Terima Pengiriman saat kantong darah tiba dengan kondisi suhu sesuai standar. Gunakan Blood Traceability untuk memverifikasi riwayat kantong lewat QR.",
        actionTab: "distributions",
        actionLabel: "Buka Distribusi Masuk",
      },
      {
        title: "04. Pembayaran Tagihan BPPD & Unduh Invoice PDF",
        detail:
          "Buka menu BPPD & Pembayaran untuk melihat rincian biaya pengganti pengolahan darah, memilih metode pembayaran (QRIS, Virtual Account, atau Transfer), dan mengunduh invoice PDF resmi.",
        actionTab: "bppd",
        actionLabel: "Buka BPPD & Pembayaran",
      },
    ],
  },
  admin: {
    title: "Panduan Super Admin",
    subtitle: "Tata kelola organisasi mitra, persetujuan akun PMI/RS, pengaturan jeda donor, dan audit sistem.",
    steps: [
      {
        title: "01. Verifikasi & Setujui Pengajuan Akun Mitra (PMI / RS)",
        detail:
          "Buka menu Manajemen Pengguna untuk meninjau pendaftaran akun petugas PMI/UTD atau Rumah Sakit yang berstatus Menunggu Persetujuan. Periksa instansi dan jabatannya lalu klik Setujui & Aktifkan atau Tolak.",
        actionTab: "users",
        actionLabel: "Buka Manajemen Pengguna",
      },
      {
        title: "02. Kelola Data PMI / UTD & Rumah Sakit Mitra",
        detail:
          "Tambahkan atau perbarui daftar resmi Unit PMI/UTD dan Rumah Sakit Mitra agar tersedia saat pendaftaran akun baru, penyaringan stok, maupun pengajuan darah.",
        actionTab: "pmi-units",
        actionLabel: "Buka Data PMI / UTD",
      },
      {
        title: "03. Atur Parameter Sistem (Jeda Donor 60 Hari) & Audit Log",
        detail:
          "Periksa konfigurasi sistem termasuk jarak minimal antar donor (60 hari) di Pengaturan, serta pantau seluruh riwayat aktivitas penting pengguna pada Audit Log.",
        actionTab: "settings",
        actionLabel: "Buka Pengaturan",
      },
      {
        title: "04. Pantau Laporan Terpadu & SELARAS AI Assistant",
        detail:
          "Ekspor laporan operasional dan keuangan BPPD ke Excel/PDF di Laporan & Analitik, dan gunakan AI Assistant untuk ringkasan lintas unit seluruh UTD.",
        actionTab: "reports",
        actionLabel: "Buka Laporan & Analitik",
      },
    ],
  },
};

function defaultSectionForRole(role?: UserRole): GuideSectionKey {
  if (role === "pendonor") return "pendonor";
  if (role === "petugas") return "petugas";
  if (role === "rumah_sakit") return "rumah_sakit";
  if (role === "admin") return "admin";
  return "ringkasan";
}

export function GuidePage({
  onNavigateTab,
  onPublicAction,
}: {
  onNavigateTab?: (tab: string) => void;
  onPublicAction?: (view: "login" | "register" | "syarat") => void;
}) {
  const { user } = useAuth();
  const [activeKey, setActiveKey] = useState<GuideSectionKey>(() => defaultSectionForRole(user?.role));
  const current = GUIDE_SECTIONS[activeKey];

  const tabs: { key: GuideSectionKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: "ringkasan", label: "Ringkasan & Pembaruan", icon: BookOpen },
    { key: "pendonor", label: "Pendonor", icon: HeartHandshake },
    { key: "petugas", label: "PMI / UTD", icon: Building2 },
    { key: "rumah_sakit", label: "Rumah Sakit", icon: Hospital },
    { key: "admin", label: "Super Admin", icon: ShieldCheck },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-[#E5E5E2] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#B8202D]">Dokumentasi Operasional SELARAS+</p>
            <h2 className="font-display mt-1 text-lg font-semibold tracking-[-0.015em] text-[#343A40] sm:text-xl">
              Panduan Penggunaan Aplikasi
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#73777D] sm:text-sm">
              Alur kerja terbaru untuk seluruh peran—termasuk pendaftaran mitra PMI/RS dengan persetujuan Admin, jeda donor 60 hari, QR diperbesar, filter PMI pada ketersediaan darah, serta pengingat dan pelaporan kondisi pasca-donor.
            </p>
          </div>
          {!user && onPublicAction && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onPublicAction("register")}
                className="rounded-md bg-[#B8202D] px-4 py-2 text-xs font-medium whitespace-nowrap text-white hover:bg-[#8F1725]"
              >
                Daftar Akun
              </button>
              <button
                type="button"
                onClick={() => onPublicAction("login")}
                className="rounded-md border border-[#E5E5E2] bg-white px-4 py-2 text-xs font-medium whitespace-nowrap text-[#343A40] hover:bg-[#F5F5F3]"
              >
                Masuk / Login
              </button>
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap gap-1.5 rounded-lg border border-[#E5E5E2] bg-[#FAF9F6] p-1">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = activeKey === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveKey(t.key)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                  active ? "bg-white text-[#B8202D] shadow-xs" : "text-[#73777D] hover:text-[#343A40]"
                }`}
              >
                <Icon className="size-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-lg border border-[#E5E5E2] bg-white p-6">
        <h3 className="font-display text-base font-semibold text-[#343A40]">{current.title}</h3>
        <p className="mt-1 text-xs text-[#73777D] sm:text-sm">{current.subtitle}</p>

        <div className="mt-5 divide-y divide-[#E5E5E2]">
          {current.steps.map((step) => (
            <div key={step.title} className="flex flex-col justify-between gap-3 py-4 first:pt-1 last:pb-1 sm:flex-row sm:items-center">
              <div className="max-w-3xl">
                <h4 className="text-sm font-semibold text-[#343A40]">{step.title}</h4>
                <p className="mt-1 text-xs leading-relaxed text-[#73777D] sm:text-sm">{step.detail}</p>
              </div>
              {onNavigateTab && step.actionTab && (activeKey === user?.role || user?.role === "admin") && (
                <button
                  type="button"
                  onClick={() => onNavigateTab(step.actionTab!)}
                  className="shrink-0 self-start rounded-md border border-[#E5E5E2] bg-white px-3 py-1.5 text-xs font-medium whitespace-nowrap text-[#B8202D] hover:bg-[#FBEAEC] sm:self-center"
                >
                  {step.actionLabel || "Buka Menu"}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-lg border border-[#E5E5E2] bg-white p-5">
          <QrCode className="size-4 text-[#B8202D]" />
          <h4 className="mt-2.5 text-sm font-semibold text-[#343A40]">Pemindaian QR &amp; Kode</h4>
          <p className="mt-1 text-xs leading-relaxed text-[#73777D]">
            Gunakan menu Scan Kamera QR di dalam aplikasi untuk memindai tiket REG-... dan kantong SLR-.... Klik QR kapan saja untuk memperbesar tampilan.
          </p>
        </div>
        <div className="rounded-lg border border-[#E5E5E2] bg-white p-5">
          <Stethoscope className="size-4 text-[#B8202D]" />
          <h4 className="mt-2.5 text-sm font-semibold text-[#343A40]">Keselamatan Pasca-Donor</h4>
          <p className="mt-1 text-xs leading-relaxed text-[#73777D]">
            Setelah donor, selalu perhatikan pengingat pemulihan 24 jam. Bila mengalami pusing, lemas, atau memar, segera laporkan lewat Riwayat Donor agar tim PMI menindaklanjuti.
          </p>
        </div>
        <div className="rounded-lg border border-[#E5E5E2] bg-white p-5">
          <ClipboardCheck className="size-4 text-[#B8202D]" />
          <h4 className="mt-2.5 text-sm font-semibold text-[#343A40]">Verifikasi Akun Mitra</h4>
          <p className="mt-1 text-xs leading-relaxed text-[#73777D]">
            Akun PMI/UTD dan Rumah Sakit memerlukan persetujuan Super Admin sebelum aktif agar akses stok darah, rekam lab, dan tagihan BPPD tetap aman.
          </p>
        </div>
      </div>
    </div>
  );
}
