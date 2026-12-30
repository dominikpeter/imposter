"use client";

import { Settings } from "lucide-react";
import dynamic from "next/dynamic";
import { memo, useEffect, useRef, useState } from "react";
import { UI, type Lang } from "@/lib/i18n";
import { consumeReopenSettings, loadMe } from "@/lib/authClient";
import { press } from "@/lib/ui";

const loadSettingsSheet = () => import("@/components/SettingsSheet").then((m) => m.SettingsSheet);
const SettingsSheet = dynamic(loadSettingsSheet, { ssr: false });

/** Holds the button's place in the header (same box, invisible), so the header keeps its size while the real button floats. */
export function TopControlsSpace() {
  return <span className="size-11 shrink-0" aria-hidden />;
}

/**
 * Settings button + lazy sheet (language, appearance, colors). Sticks to the top right while the screen
 * scrolls: render it as a direct child of <main> right after the header (order-first lifts it above the header, while
 * keyboard focus still reaches it after the header's back button) and put <TopControlsSpace /> in the
 * header where it sits at rest. The zero-height band lets taps through; only the button itself is clickable.
 */
export const TopControls = memo(function TopControls({ lang, setLang, prefetch }: { lang: Lang; setLang: (l: Lang) => void; prefetch?: boolean }) {
  const t = (k: keyof typeof UI) => UI[k][lang];
  const sheet = useRef<HTMLDialogElement>(null);
  const [mounted, setMounted] = useState(false);
  // back from Stripe (?coffee=thanks): open Settings on the thank-you, and drop the flag from the address
  const [thanks, setThanks] = useState(false);

  const open = () => {
    setMounted(true);
    if (!sheet.current?.open) sheet.current?.showModal();
  };

  useEffect(() => {
    if (prefetch) void loadSettingsSheet(); // offline one-phone play: keep Settings cached by sw.js
  }, [prefetch]);

  useEffect(() => {
    const url = new URL(location.href);
    const backFromCoffee = url.searchParams.get("coffee") === "thanks";
    if (backFromCoffee) {
      url.searchParams.delete("coffee");
      history.replaceState(history.state, "", url);
      setThanks(true); // eslint-disable-line react-hooks/set-state-in-effect -- reads the address once after hydration
    }
    // back from signing in (OAuth redirect or the emailed-code reload): keep Settings open so the player sees
    // they're signed in, instead of it just vanishing along with the full page reload/redirect that just happened
    const backFromSignIn = consumeReopenSettings(); // always consumed: never left over for a later page load
    // once /api/me answered: opened before, the sheet jumps as the signed-in block pops in
    if (backFromCoffee || backFromSignIn) {
      setMounted(true);
      void loadMe().then(() => {
        if (!sheet.current?.open) sheet.current?.showModal();
      });
    }
    // Back from the provider without signing in restores this page from the back/forward cache (no remount):
    // drop the flag there, the sign-in didn't happen
    const onShow = (e: PageTransitionEvent) => e.persisted && consumeReopenSettings();
    addEventListener("pageshow", onShow);
    return () => removeEventListener("pageshow", onShow);
  }, []);

  return (
    <>
      <div className="pointer-events-none sticky top-pt-safe z-30 order-first flex h-0 justify-end">
        <button
          onClick={open}
          onPointerEnter={() => void loadSettingsSheet()}
          onFocus={() => void loadSettingsSheet()}
          aria-label={t("settings")}
          className={`pointer-events-auto grid size-11 place-items-center self-start rounded-xl text-ink/80 hover:bg-tint hover:text-ink ${press}`}
        >
          <Settings className="size-5" aria-hidden />
        </button>
      </div>
      <dialog
        ref={sheet}
        onClick={(e) => e.target === sheet.current && sheet.current.close()} // tap outside closes
        className="sheet mx-auto mt-auto mb-0 max-h-dvh w-full max-w-md overflow-y-auto rounded-t-3xl bg-surface p-0 text-ink backdrop:bg-black/50 sm:mb-auto sm:rounded-3xl"
      >
        {mounted && <SettingsSheet lang={lang} setLang={setLang} thanks={thanks} onClose={() => sheet.current?.close()} />}
      </dialog>
    </>
  );
});
