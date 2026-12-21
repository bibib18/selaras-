import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import { Html5Qrcode } from "html5-qrcode";
import { Camera, CameraOff, Maximize2, Search, X } from "lucide-react";

export function QrCodeDisplay({
  value,
  size = 140,
  caption,
  expandable = true,
}: {
  value: string;
  size?: number;
  caption?: string;
  expandable?: boolean;
}) {
  const [dataUrl, setDataUrl] = useState<string>("");
  const [largeDataUrl, setLargeDataUrl] = useState<string>("");
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size,
      margin: 1,
      color: { dark: "#343A40", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [value, size]);

  useEffect(() => {
    if (!expanded) return;
    let active = true;
    QRCode.toDataURL(value, {
      width: 320,
      margin: 2,
      color: { dark: "#1F2328", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setLargeDataUrl(url);
      })
      .catch(() => {});

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      active = false;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [expanded, value]);

  const content = (
    <>
      <div className="relative">
        {dataUrl ? (
          <img src={dataUrl} alt={`QR Code ${caption || value}`} width={size} height={size} className="block" />
        ) : (
          <div style={{ width: size, height: size }} className="animate-pulse rounded bg-[#F5F5F3]" />
        )}
        {expandable && dataUrl && (
          <span
            aria-hidden="true"
            className="absolute right-0.5 bottom-0.5 flex size-5 items-center justify-center rounded bg-white/90 text-[#73777D] shadow-xs ring-1 ring-[#E5E5E2] transition-colors group-hover:text-[#B8202D]"
          >
            <Maximize2 className="size-3" />
          </span>
        )}
      </div>
      {caption && <span className="font-mono-tabular text-xs font-medium text-[#343A40]">{caption}</span>}
    </>
  );

  return (
    <>
      {expandable ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          title="Klik untuk memperbesar QR Code"
          aria-label={`Perbesar QR Code ${caption || value}`}
          className="group inline-flex cursor-zoom-in flex-col items-center gap-2 rounded-lg border border-[#E5E5E2] bg-white p-3 transition-colors hover:border-[#B8202D] focus:border-[#B8202D] focus:outline-none"
        >
          {content}
        </button>
      ) : (
        <div className="inline-flex flex-col items-center gap-2 rounded-lg border border-[#E5E5E2] bg-white p-3">
          {content}
        </div>
      )}

      {expanded &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`QR Code ${caption || value}`}
            onClick={() => setExpanded(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[1px]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative flex w-full max-w-sm flex-col items-center gap-3 rounded-xl border border-[#E5E5E2] bg-white p-6 shadow-xl"
            >
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Tutup tampilan QR besar"
                className="absolute top-3 right-3 rounded-md p-1.5 text-[#73777D] transition-colors hover:bg-[#F5F5F3] hover:text-[#343A40]"
              >
                <X className="size-4" />
              </button>

              <p className="text-xs font-medium text-[#73777D]">Pindai QR Code</p>

              <div className="rounded-lg border border-[#E5E5E2] bg-white p-3">
                {largeDataUrl || dataUrl ? (
                  <img
                    src={largeDataUrl || dataUrl}
                    alt={`QR Code Besar ${caption || value}`}
                    className="block h-64 w-64 sm:h-72 sm:w-72"
                  />
                ) : (
                  <div className="h-64 w-64 animate-pulse rounded bg-[#F5F5F3] sm:h-72 sm:w-72" />
                )}
              </div>

              {(caption || value) && (
                <p className="max-w-full break-all text-center font-mono-tabular text-sm font-semibold text-[#343A40]">
                  {caption || value}
                </p>
              )}

              <p className="text-[11px] text-[#73777D]">Ketuk area di luar QR atau tekan Tutup untuk kembali.</p>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

export function QrScannerBox({
  onScan,
  placeholder = "Masukkan kode kantong (SLR-2026-000001) atau registrasi (REG-...)",
}: {
  onScan: (code: string) => void;
  placeholder?: string;
}) {
  const [manualCode, setManualCode] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [camError, setCamError] = useState("");
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const regionId = useRef(`qr-reader-${Math.random().toString(36).slice(2, 8)}`);

  async function stopCamera() {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // ignore stop errors
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  }

  async function startCamera() {
    setCamError("");
    try {
      const instance = new Html5Qrcode(regionId.current);
      scannerRef.current = instance;
      setCameraActive(true);
      await instance.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          onScan(decodedText);
          stopCamera();
        },
        () => {}
      );
    } catch {
      setCameraActive(false);
      setCamError("Kamera tidak tersedia atau izin ditolak. Gunakan pencarian kode manual di sebelah.");
    }
  }

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!manualCode.trim()) return;
    onScan(manualCode.trim());
  }

  return (
    <div className="rounded-lg border border-[#E5E5E2] bg-white p-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <form onSubmit={handleSubmit} className="flex flex-1 gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#73777D]" />
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder={placeholder}
              className="h-10 w-full rounded-md border border-[#E5E5E2] bg-white pr-3 pl-9 font-mono-tabular text-sm text-[#343A40] placeholder:font-sans placeholder:text-[#73777D] focus:border-[#B8202D] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="h-10 shrink-0 rounded-md bg-[#B8202D] px-4 text-sm font-medium whitespace-nowrap text-white transition-colors hover:bg-[#8F1725]"
          >
            Lacak / Pindai
          </button>
        </form>

        <button
          type="button"
          onClick={cameraActive ? stopCamera : startCamera}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md border border-[#E5E5E2] bg-[#F5F5F3] px-4 text-sm font-medium whitespace-nowrap text-[#343A40] transition-colors hover:bg-[#E5E5E2]"
        >
          {cameraActive ? <CameraOff className="size-4" /> : <Camera className="size-4" />}
          {cameraActive ? "Tutup Kamera" : "Scan Kamera QR"}
        </button>
      </div>

      {camError && <p className="mt-2 text-xs text-[#8F1725]">{camError}</p>}
      <div id={regionId.current} className={cameraActive ? "mt-3 max-w-sm overflow-hidden rounded-md border border-[#E5E5E2]" : "hidden"} />
    </div>
  );
}
