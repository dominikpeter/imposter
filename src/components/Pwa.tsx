"use client";

import { Download, Share, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { UI, type Lang } from "@/lib/i18n";
import { ghost, press } from "@/lib/styles";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

// shared single-use beforeinstallprompt store: InstallBanner and lazy InstallApp never double-consume or miss it
let deferredPrompt: InstallEvent | null = null;
let installedFlag = false;
let listening = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
function ensureInstallListeners() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // keep it for our button instead of the browser's own mini-bar
    deferredPrompt = e as InstallEvent;
    notify();
  });
  addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installedFlag = true;
    notify();
  });
}
function subscribeInstall(cb: () => void) {
  ensureInstallListeners();
  listeners.add(cb);
  return () => listeners.delete(cb);
}
async function triggerInstallPrompt() {
  const p = deferredPrompt;
  if (!p) return "dismissed";
  deferredPrompt = null; // single-use event: clear globally before prompting
  notify();
  await p.prompt();
  const { outcome } = await p.userChoice;
  if (outcome === "accepted") {
    installedFlag = true;
    notify();
  }
  return outcome;
}

/** Already running as the installed app (home-screen icon), on Android/desktop or on iPhone. */
const isStandalone = () =>
  typeof window !== "undefined" && (matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true);
const inStoreApp = () =>
  typeof window !== "undefined" && !!(window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();

/** Settings: "Install app" where the browser offers it (Chrome/Edge/Android), Share → Add to Home Screen on iPhone. */
export function InstallApp({ lang }: { lang: Lang }) {
  const t = (k: keyof typeof UI) => UI[k][lang];
  const prompt = useSyncExternalStore(subscribeInstall, () => deferredPrompt, () => null);
  const installed = useSyncExternalStore(subscribeInstall, () => installedFlag || isStandalone() || inStoreApp(), () => true);
  const [ios] = useState(() => typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent));
  if (installed || (!prompt && !ios)) return null;
  return prompt ? (
    <button
      onClick={() => void triggerInstallPrompt()}
      className={`${ghost} flex items-center justify-center gap-2 border border-line`}
    >
      <Download className="size-5 shrink-0" aria-hidden /> {t("installApp")}
    </button>
  ) : (
    <p className="flex items-start gap-2 rounded-2xl bg-tint px-4 py-3 text-sm">
      <Share className="mt-0.5 size-4 shrink-0 text-primary-ink" aria-hidden /> {t("installIos")}
    </p>
  );
}

const DISMISS_KEY = "imposter:install-dismissed:v1"; // versioned: a later redesign can re-offer by bumping v1
const isPhone = () => typeof window !== "undefined" && matchMedia("(pointer: coarse)").matches && innerWidth <= 820 && !isStandalone() && !inStoreApp();

/**
 * Proactive "add to home screen" banner for phones that haven't installed the app. Shown once ever (per
 * browser): as soon as it appears it is marked seen, whether the player taps Add, Not now, or just plays on.
 * Android/Chrome: an Add button that fires the native install prompt. iPhone: the Share → Add to Home Screen hint.
 * Hidden once installed, once seen, inside the native store app, and on desktop.
 */
export function InstallBanner({ lang }: { lang: Lang }) {
  const t = (k: keyof typeof UI) => UI[k][lang];
  const prompt = useSyncExternalStore(subscribeInstall, () => deferredPrompt, () => null);
  const installed = useSyncExternalStore(subscribeInstall, () => installedFlag || isStandalone() || inStoreApp(), () => true);
  const [show, setShow] = useState(false);
  const [ios] = useState(() => typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent));

  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(DISMISS_KEY) === "1";
    } catch {} // private mode / blocked storage: just treat as not seen yet
    if (seen || !isPhone()) return;
    const markSeen = () => {
      try {
        localStorage.setItem(DISMISS_KEY, "1");
      } catch {}
    };
    if (deferredPrompt) {
      setShow(true); // eslint-disable-line react-hooks/set-state-in-effect -- syncs with pre-captured prompt
      markSeen();
      return;
    }
    const unsub = subscribeInstall(() => {
      if (installedFlag) setShow(false);
      else if (deferredPrompt) {
        setShow(true);
        markSeen(); // shown once: even closing the tab or moving on must not bring it back next time
      }
    });
    // iOS fires no beforeinstallprompt: show the Share hint on its own (Safari only — Chrome iOS can't add to home screen)
    const t0 =
      ios && /Safari/.test(navigator.userAgent) && !/CriOS|FxiOS/.test(navigator.userAgent)
        ? setTimeout(() => {
            setShow(true);
            markSeen();
          }, 1200)
        : undefined;
    return () => {
      unsub();
      if (t0) clearTimeout(t0);
    };
  }, [ios]);

  const dismiss = () => {
    setShow(false);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {}
  };
  if (!show || installed) return null;
  // in normal flow, right below the header: a fixed bottom sheet would sit on top of (and hide) each
  // screen's own sticky bottom action bar (e.g. "Start game"); here it only ever pushes content down
  return (
    <div className="enter mb-4" role="dialog" aria-label={t("installBannerTitle")}>
      <div className="flex items-start gap-3 rounded-3xl border border-line bg-surface p-4 shadow-lg">
        {/* eslint-disable-next-line @next/next/no-img-element -- tiny static PWA icon, no optimization needed */}
        <img src="/icon-192.png" alt="" className="size-12 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{t("installBannerTitle")}</p>
          <p className="mt-0.5 flex items-start gap-1.5 text-sm text-muted">
            {ios && <Share className="mt-0.5 size-4 shrink-0 text-primary-ink" aria-hidden />}
            <span>{ios ? t("installBannerIos") : t("installBannerNote")}</span>
          </p>
          <div className="mt-3 flex items-center gap-2">
            {prompt && (
              <button
                onClick={async () => {
                  await triggerInstallPrompt();
                  dismiss();
                }}
                className={`flex min-h-11 items-center gap-1.5 rounded-full bg-primary-dark px-5 font-semibold text-on-primary ${press}`}
              >
                <Download className="size-5" aria-hidden /> {t("installBannerAdd")}
              </button>
            )}
            <button onClick={dismiss} className={`${ghost} min-h-11 text-muted`}>
              {t("installBannerDismiss")}
            </button>
          </div>
        </div>
        <button onClick={dismiss} aria-label={t("close")} className="-mr-1 -mt-1 grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-tint">
          <X className="size-5" aria-hidden />
        </button>
      </div>
    </div>
  );
}
