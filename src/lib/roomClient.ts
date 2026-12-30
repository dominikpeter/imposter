// browser side of online rooms: who I am in each room, and calls to /api/rooms
export type Identity = { pid: string; token: string };

export const idKey = (code: string) => `imposter:room:${code}`;
const viewKey = (code: string) => `imposter:view:${code}`;
const VIEW_TTL_MS = 5000;

export function saveInitialView(code: string, view: unknown) {
  try {
    sessionStorage.setItem(viewKey(code), JSON.stringify({ at: Date.now(), view }));
  } catch {}
}

export function takeInitialView<T>(code: string): T | null {
  try {
    const raw = sessionStorage.getItem(viewKey(code));
    sessionStorage.removeItem(viewKey(code));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at?: number; view?: T };
    return typeof parsed.at === "number" && Date.now() - parsed.at <= VIEW_TTL_MS && parsed.view ? parsed.view : null;
  } catch {
    return null;
  }
}

export function loadIdentity(code: string): Identity | null {
  try {
    return JSON.parse(localStorage.getItem(idKey(code)) ?? "null");
  } catch {
    return null;
  }
}

export function saveIdentity(code: string, id: Identity) {
  try {
    localStorage.setItem(idKey(code), JSON.stringify(id));
  } catch {}
}

export class ApiError extends Error {}

export const SAVE_KEY = "imposter:v1"; // the one-phone game's saved state; rooms read/write only its `lang`

function makeSignal(signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(10_000);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

export async function api<T>(path: string, body?: unknown, id?: Identity | null, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`/api/rooms${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? { "x-pid": id?.pid ?? "", "x-token": id?.token ?? "" } : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: makeSignal(signal),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "offline");
  return data as T;
}

export type PollResult<T> = { notModified: true; etag: string } | { notModified: false; text: string; data: T; etag: string };

/** GET room view with weak ETag support so unchanged polls return 0-byte 304 responses without JSON parsing. */
export async function apiText<T>(path: string, id?: Identity | null, signal?: AbortSignal, etag?: string): Promise<PollResult<T>> {
  const headers: Record<string, string> = { "x-pid": id?.pid ?? "", "x-token": id?.token ?? "" };
  if (etag) headers["If-None-Match"] = etag;
  const res = await fetch(`/api/rooms${path}`, {
    method: "GET",
    headers,
    cache: "no-store",
    signal: makeSignal(signal),
  });
  const nextEtag = res.headers.get("etag") ?? etag ?? "";
  if (res.status === 304) return { notModified: true, etag: nextEtag };
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {}
  if (!res.ok) throw new ApiError(String(data.error ?? "offline"));
  return { notModified: false, text, data: data as T, etag: res.headers.get("etag") ?? "" };
}

/** A room API error code as the i18n key of the message players see (anything unknown: connection problem). */
export const errorKey = (code: string) =>
  (({ started: "errStarted", not_found: "errNotFound", full: "errFull", no_storage: "errNoStorage", rate_limited: "errTooMany" }) as const)[
    code as "started"
  ] ?? "errOffline";

/** The one-phone game's saved state (the room page reads/writes its language and name too). Read fresh each time. */
export function readSaved<T extends object>(): Partial<T> {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}
export function writeSaved(patch: object) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...readSaved(), ...patch }));
  } catch {}
}
