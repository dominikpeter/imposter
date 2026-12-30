"use client";

import { BookOpen, Bug, Check, Heart, Moon, Sparkles, Sun, SunMoon, X } from "lucide-react";
import { UI, LANGS, type Lang } from "@/lib/i18n";
import { SignIn } from "@/components/SignIn";
import { InstallApp } from "@/components/Pwa";
import { Coffee } from "@/components/Coffee";
import { useMe } from "@/lib/authClient";
import { aiStore, paletteStore, PALETTES, press, segmented, themeStore, THEMES, useAi, usePalette, useTheme } from "@/lib/ui";

/** Inner content of the Settings bottom sheet (lazy-loaded so the initial page stays light). */
export function SettingsSheet({ lang, setLang, thanks, onClose }: { lang: Lang; setLang: (l: Lang) => void; thanks: boolean; onClose: () => void }) {
  const t = (k: keyof typeof UI) => UI[k][lang];
  const theme = useTheme();
  const palette = usePalette();
  const ai = useAi();
  const me = useMe(true);

  return (
    <div className="flex flex-col gap-5 p-5 pt-0 pb-safe">
      <div className="sticky top-0 z-10 flex items-center justify-between bg-surface pt-5 pb-2">
        <h2 className="font-display text-2xl font-bold tracking-tight">{t("settings")}</h2>
        <button
          onClick={onClose}
          aria-label={t("close")}
          className={`grid size-11 place-items-center rounded-xl text-muted hover:bg-tint hover:text-ink ${press}`}
        >
          <X className="size-5" aria-hidden />
        </button>
      </div>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-muted">{t("language")}</h3>
        {segmented(
          LANGS.map((l) => ({ id: l.id, label: l.label, title: l.label })),
          lang,
          setLang,
          "sm",
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-muted">{t("appearance")}</h3>
        {segmented(
          THEMES.map((id) => ({
            id,
            label: (
              <>
                {id === "auto" ? <SunMoon className="size-4" aria-hidden /> : id === "light" ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
                {t(id === "auto" ? "themeAuto" : id === "light" ? "themeLight" : "themeDark")}
              </>
            ),
          })),
          theme,
          themeStore.set,
          "sm",
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-muted">{t("colors")}</h3>
        <div className="grid grid-cols-2 gap-2">
          {PALETTES.map((p) => {
            const active = palette === p.id;
            return (
              <button
                key={p.id}
                onClick={() => paletteStore.set(p.id)}
                aria-pressed={active}
                className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-3 text-left text-sm font-semibold ${press} ${
                  active ? "border-primary-dark bg-tint text-ink" : "border-line bg-surface text-muted hover:border-divider hover:text-ink"
                }`}
              >
                <span className="flex h-5 w-7 shrink-0 overflow-hidden rounded-md border border-divider/60" aria-hidden>
                  {p.swatch.map((c, idx) => (
                    <span key={`${p.id}-${idx}`} className="h-full flex-1" style={{ background: c }} />
                  ))}
                </span>
                <span className="min-w-0 flex-1 truncate">{t(`palette_${p.id}`)}</span>
                {active && <Check className="size-4 shrink-0 text-primary-ink" aria-hidden />}
              </button>
            );
          })}
        </div>
      </section>

      {/* AI is for signed-in players only: signed out, this is just the way in (hidden when no login is configured) */}
      {me?.user && me.ai ? (
        <section className="flex flex-col gap-3 border-t border-line pt-4">
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
            <span>
              <span className="flex items-center gap-1.5 font-semibold">
                <Sparkles className="size-4 text-primary-ink" aria-hidden /> {t("aiHelp")}
              </span>
              <span className="block text-sm text-muted">{t("aiHelpDesc")}</span>
            </span>
            <input type="checkbox" checked={ai} onChange={(e) => aiStore.set(e.target.checked ? "on" : "off")} className="peer sr-only" />
            <span className="switch shrink-0 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary" />
          </label>
          <SignIn lang={lang} />
        </section>
      ) : (
        me?.user ? (
          <section className="border-t border-line pt-4">
            <SignIn lang={lang} />
          </section>
        ) : !!me?.ai && (!!me.providers.length || me.email) && (
          <section className="flex flex-col gap-2 border-t border-line pt-4">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-muted">
              <Sparkles className="size-4 text-primary-ink" aria-hidden /> {t("aiHelp")}
            </h3>
            <SignIn lang={lang} />
          </section>
        )
      )}

      {(me?.coffee || thanks) && (
        <div className="border-t border-line pt-4">
          <Coffee lang={lang} thanks={thanks} />
        </div>
      )}

      <div className="flex flex-col gap-2 border-t border-line pt-4">
        <a
          href="https://github.com/dominikpeter/imposter/blob/main/docs/MANUAL.md"
          target="_blank"
          rel="noreferrer"
          className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border border-divider/70 bg-surface text-sm font-semibold text-ink hover:bg-tint ${press}`}
        >
          <BookOpen className="size-4 text-primary-ink" aria-hidden /> {t("howToPlay")}
        </a>

        <a
          href="https://github.com/dominikpeter/imposter/issues"
          target="_blank"
          rel="noreferrer"
          className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border border-divider/70 bg-surface text-sm font-semibold text-ink hover:bg-tint ${press}`}
        >
          <Bug className="size-4 text-primary-ink" aria-hidden /> {t("reportProblem")}
        </a>

        <InstallApp lang={lang} />
      </div>

      <footer className="flex flex-col items-center gap-1 pt-1 text-sm text-muted">
        <p className="flex items-center gap-1">
          {t("madeWith").split("{heart}")[0]}
          <Heart className="size-4 fill-danger text-danger" aria-hidden />
          {t("madeWith").split("{heart}")[1]}
        </p>
        <a
          href="https://github.com/dominikpeter/imposter"
          target="_blank"
          rel="noreferrer"
          className="flex min-h-11 items-center gap-1.5 font-medium text-primary-ink hover:underline"
        >
          {/* GitHub mark (lucide has no brand icons) */}
          <svg viewBox="0 0 16 16" className="size-4 fill-current" aria-hidden>
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
          </svg>
          {t("sourceOnGithub")}
        </a>
        <p>{t("byMaker")}</p>
        <span className="tabular-nums">v{process.env.NEXT_PUBLIC_VERSION}</span>
      </footer>
    </div>
  );
}
