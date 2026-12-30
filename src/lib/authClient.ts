"use client";

import { useEffect, useState } from "react";
import type { AiUser } from "./auth";

// ai: false when the admin switched AI off for everyone
// email: sign-in with a mailed code is available; coffee: the "buy me a coffee" tip (Stripe) is set up
export type Me = { user: AiUser | null; providers: ("google" | "github" | "microsoft")[]; email: boolean; coffee: boolean; ai: boolean };
const FALLBACK: Me = { user: null, providers: [], email: false, coffee: false, ai: false };
let cache: Promise<Me> | null = null;
// the answer once it's in: components mounted later (Settings' sign-in block) start with it instead of a blank frame
let known: Me | null = null;
export const loadMe = () =>
  (cache ??= fetch("/api/me", { cache: "no-store" })
    .then((r) => {
      if (!r.ok) throw new Error();
      return r.json() as Promise<Me>;
    })
    .then((m) => (known = m))
    .catch(() => {
      cache = null; // allow a later retry after a transient offline/5xx blip
      return FALLBACK;
    }));

/** Who is signed in (null while loading, or when `enabled` is false and not loaded yet). */
export function useMe(enabled = true) {
  const [me, setMe] = useState<Me | null>(known);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    loadMe().then((m) => live && setMe(m));
    return () => {
      live = false;
    };
  }, [enabled]);
  return me;
}

// Settings was open when sign-in started: keep it open after the redirect/reload comes back, so the player
// sees they're signed in instead of the sheet just vanishing. TopControls reopens it once and clears this.
const REOPEN_KEY = "imposter:reopen-settings";
// a timestamp, not a flag: an abandoned sign-in (Back from the provider, a failed redirect) must not pop Settings
// open on some unrelated page load much later in the same tab
const REOPEN_WITHIN_MS = 10 * 60_000;
const keepSettingsOpen = () => {
  try {
    sessionStorage.setItem(REOPEN_KEY, String(Date.now()));
  } catch {}
};
/** True once, right after a sign-in that started with Settings open (clears itself so it never fires again). */
export const consumeReopenSettings = () => {
  try {
    const at = Number(sessionStorage.getItem(REOPEN_KEY));
    sessionStorage.removeItem(REOPEN_KEY);
    return at > 0 && Date.now() - at < REOPEN_WITHIN_MS;
  } catch {
    return false;
  }
};

// direct same-origin Better Auth endpoints (avoids pulling ~76 KB of better-auth client chunks into the browser)
const authPost = (path: string, body: object, headers?: Record<string, string>) =>
  fetch(`/api/auth${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

export const signIn = async (provider: Me["providers"][number]) => {
  keepSettingsOpen();
  const res = await authPost("/sign-in/social", { provider, callbackURL: location.pathname });
  if (!res.ok) return;
  const data = (await res.json().catch(() => null)) as { url?: string } | null;
  if (data?.url) location.assign(data.url);
};
/** Mail a sign-in code; true when sent. */
export const sendCode = async (email: string, lang: string) =>
  (await authPost("/email-otp/send-verification-otp", { email, type: "sign-in" }, { "x-lang": lang })).ok;
/** Sign in with the mailed code; true when it matched (the page reloads signed in). */
export const signInWithCode = async (email: string, otp: string) => {
  if (!(await authPost("/sign-in/email-otp", { email, otp })).ok) return false;
  cache = null;
  known = null;
  keepSettingsOpen();
  location.reload();
  return true;
};
export const signOut = async () => {
  await authPost("/sign-out", {});
  cache = null;
  known = null;
  location.reload();
};
