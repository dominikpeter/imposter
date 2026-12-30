"use client";

import { useEffect } from "react";

/** Registers the offline service worker in production (never in dev: stale caches would fight hot reload). */
export function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") return;
    navigator.serviceWorker.register(`/sw.js?v=${process.env.NEXT_PUBLIC_VERSION}`, { scope: "/" }).catch(() => {}); // new version → new worker + fresh cache
  }, []);
  return null;
}
