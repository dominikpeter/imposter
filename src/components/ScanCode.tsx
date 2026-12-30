"use client";

import { ScanLine } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { press } from "@/lib/ui";
import { MAX_CODE_LENGTH } from "@/lib/game";

const CODE = `[A-Za-z0-9]{4,${MAX_CODE_LENGTH}}`; // 5 or 6 chars; 4 for older rooms
const LINK = new RegExp(`/r/(${CODE})\\b`);
const BARE = new RegExp(`^(${CODE})$`);

/** Pulls a room code out of a scanned QR: our join link (…/r/AB3K7) or a bare code. */
export function codeFromQr(text: string): string | null {
  const m = text.match(LINK) ?? text.trim().match(BARE);
  return m ? m[1].toUpperCase() : null;
}

type BarcodeHit = { rawValue: string };
type NativeDetector = { detect: (src: ImageBitmapSource) => Promise<BarcodeHit[]> };
type BarcodeDetectorCtor = { new (opts: { formats: string[] }): NativeDetector; getSupportedFormats?: () => Promise<string[]> };

async function makeNativeDetector(): Promise<NativeDetector | null> {
  const BD = (window as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  if (!BD) return null;
  try {
    if (BD.getSupportedFormats) {
      const formats = await BD.getSupportedFormats();
      if (!formats.includes("qr_code")) return null;
    }
    return new BD({ formats: ["qr_code"] });
  } catch {
    return null;
  }
}

type Labels = { scan: string; pointCamera: string; noCamera: string; close: string };

/** Camera button → full-screen camera that reads the room QR and hands back the code. */
export function ScanCode({ onCode, labels }: { onCode: (code: string) => void; labels: Labels }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  const found = useEffectEvent((code: string) => onCode(code)); // latest callback without restarting the camera

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const videoEl = video.current;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    (async () => {
      try {
        const [detector, s] = await Promise.all([
          makeNativeDetector(),
          navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }),
        ]);
        stream = s;
        if (stopped || !video.current) return s.getTracks().forEach((t) => t.stop());
        video.current.srcObject = s;
        await video.current.play();
        // prefer hardware-accelerated BarcodeDetector; fall back to lazy-loaded jsqr (130 KB) on Safari/Firefox
        const jsQR = detector ? null : (await import("jsqr")).default;
        const scan = async () => {
          const v = video.current;
          if (stopped || !v) return;
          if (v.readyState >= 2 && v.videoWidth) {
            let text: string | null = null;
            if (detector) {
              const hits = await detector.detect(v).catch(() => [] as BarcodeHit[]);
              text = hits[0]?.rawValue ?? null;
            } else if (jsQR && ctx) {
              // scan a downscaled frame (≤480px) — plenty for a big on-screen QR, much cheaper per frame
              const k = Math.min(1, 480 / Math.max(v.videoWidth, v.videoHeight));
              const w = Math.round(v.videoWidth * k);
              const h = Math.round(v.videoHeight * k);
              if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
              }
              ctx.drawImage(v, 0, 0, w, h);
              text = jsQR(ctx.getImageData(0, 0, w, h).data, w, h)?.data ?? null;
            }
            const code = text && codeFromQr(text);
            if (code) {
              navigator.vibrate?.(40);
              sheet.current?.close();
              return found(code);
            }
          }
          if (!stopped) timer = setTimeout(() => void scan(), 150);
        };
        void scan();
      } catch {
        setError(true); // no camera, permission denied, or not https
      }
    })();

    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      if (videoEl) videoEl.srcObject = null;
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(false);
          setOpen(true);
          sheet.current?.showModal();
        }}
        aria-label={labels.scan}
        className={`grid size-12 shrink-0 place-items-center rounded-2xl border border-line bg-surface text-2xl ${press}`}
      >
        <ScanLine className="size-6" aria-hidden />
      </button>
      <dialog
        ref={sheet}
        onClose={() => setOpen(false)}
        className="sheet m-auto h-dvh max-h-none w-full max-w-none bg-black p-0 text-white backdrop:bg-black"
      >
        <div className="relative flex h-full flex-col items-center justify-center">
          <video ref={video} playsInline muted className="absolute inset-0 size-full object-cover" />
          {/* viewfinder */}
          <div className="relative size-64 rounded-3xl border-4 border-white/90 shadow-viewfinder">
            <span className="absolute inset-x-4 top-1/2 h-0.5 animate-pulse bg-glow" />
          </div>
          <p className="relative mt-6 max-w-xs text-center text-lg font-semibold">{error ? labels.noCamera : labels.pointCamera}</p>
          <button
            onClick={() => sheet.current?.close()}
            aria-label={labels.close}
            className={`absolute top-safe right-4 grid size-12 place-items-center rounded-full bg-black/60 text-2xl ${press}`}
          >
            ×
          </button>
        </div>
      </dialog>
    </>
  );
}
