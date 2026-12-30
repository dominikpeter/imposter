// shared look & feel for the one-phone game and online rooms
import { useSyncExternalStore, type ReactNode } from "react";

export type Theme = "auto" | "light" | "dark";
export const THEMES: Theme[] = ["auto", "light", "dark"];
export type Palette = "night" | "classic" | "forest" | "berry" | "arosa" | "aarau";
// swatch = [canvas, primary, accent] preview for the settings sheet
export const PALETTES: { id: Palette; swatch: [string, string, string] }[] = [
  { id: "arosa", swatch: ["#f5f7fc", "#1a3ac4", "#ffd60a"] }, // default
  { id: "night", swatch: ["#f2f7f7", "#1c2541", "#5bc0be"] },
  { id: "classic", swatch: ["#f4f7fc", "#1976d2", "#5e35b1"] },
  { id: "forest", swatch: ["#f3f7f4", "#1b4332", "#52b788"] },
  { id: "berry", swatch: ["#f9f6fb", "#5a189a", "#e0569b"] },
  { id: "aarau", swatch: ["#f8f6f6", "#1a1a1a", "#c80612"] },
];

// a preference kept in localStorage and mirrored to <html data-*>; applied before paint by the script in layout.tsx
function pref<T extends string>(key: "theme" | "palette" | "ai", fallback: T, allowed: readonly T[]) {
  const listeners = new Set<() => void>();
  return {
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    get: (): T => {
      try {
        const v = localStorage.getItem(key) as T;
        return allowed.includes(v) ? v : fallback;
      } catch {
        return fallback;
      }
    },
    set: (next: T) => {
      const root = document.documentElement;
      if (next === fallback) delete root.dataset[key];
      else root.dataset[key] = next;
      try {
        if (next === fallback) localStorage.removeItem(key);
        else localStorage.setItem(key, next);
      } catch {}
      listeners.forEach((l) => l());
    },
  };
}
export const themeStore = pref<Theme>("theme", "auto", THEMES);
export const paletteStore = pref<Palette>("palette", "arosa", PALETTES.map((p) => p.id));
export const aiStore = pref<"on" | "off">("ai", "on", ["on", "off"]); // AI word check + explain button

// class strings live in styles.ts (hook-free, so server pages like /admin can use them too)
export { btn, card, ghost, heading, press } from "./styles";
import { press } from "./styles";
export const round_btn = `size-10 rounded-xl border border-divider/70 bg-surface text-xl leading-none text-ink hover:border-primary hover:text-primary-ink disabled:opacity-30 disabled:active:scale-100 disabled:hover:border-divider/70 disabled:hover:text-ink ${press}`;
export const field =
  "w-full rounded-xl border border-divider/70 bg-surface px-4 py-2.5 text-base transition outline-none placeholder:text-muted/60 focus:border-primary focus-visible:outline-none";

// recessed segmented control with a raised surface thumb (transform only)
export const segmented = <T extends string>(
  options: { id: T; label: ReactNode; title?: string }[],
  value: T,
  onChange: (v: T) => void,
  size: "sm" | "md" = "md",
) => {
  const i = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    <div
      className={`relative grid rounded-xl border border-line bg-tint p-1 ${size === "sm" ? "text-sm font-semibold" : "text-base font-medium"}`}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className="absolute top-1 bottom-1 left-1 rounded-lg bg-surface shadow-xs ring-1 ring-line transition-transform duration-200 ease-spring"
        style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${i * 100}%)` }}
      />
      {options.map((o) => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          aria-label={o.title}
          aria-pressed={o.id === value}
          className={`relative z-10 inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2 py-1 leading-tight text-balance transition-colors duration-200 ${o.id === value ? "font-semibold text-ink" : "text-muted hover:text-ink"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
};

export const stepper = (value: number, set: (n: number) => void, min: number, max: number) => (
  <div className="flex shrink-0 items-center gap-1">
    <button onClick={() => set(value - 1)} disabled={value <= min} className={round_btn} aria-label="−">
      −
    </button>
    <span key={value} className="pop inline-block w-7 text-center text-xl font-bold tabular-nums">
      {value}
    </span>
    <button onClick={() => set(value + 1)} disabled={value >= max} className={round_btn} aria-label="+">
      +
    </button>
  </div>
);

export const useTheme = () => useSyncExternalStore(themeStore.subscribe, themeStore.get, () => "auto" as Theme);
export const useAi = () => useSyncExternalStore(aiStore.subscribe, aiStore.get, () => "on" as const) === "on";
export const usePalette = () => useSyncExternalStore(paletteStore.subscribe, paletteStore.get, () => "arosa" as Palette);
