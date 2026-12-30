"use client";

import { Check } from "lucide-react";
import { speakerAt } from "@/lib/game";
import { UI, type Lang } from "@/lib/i18n";
import { btn } from "@/lib/ui";

const fill = (s: string, name: string) => s.replace("{name}", name);

/** Guides the word round: the player's name is the centerpiece, with a quiet inline speaking order. */
export function TurnGuide(p: {
  names: string[];
  starter: number;
  spoken: number; // how many have spoken in this word round
  wordRound: number;
  me?: number; // rooms: my seat, to say "Your turn!"
  canAdvance: boolean; // one phone: always; rooms: the speaker (or the host)
  disabled?: boolean;
  onSaid: () => void;
  lang: Lang;
}) {
  const t = (k: keyof typeof UI) => UI[k][p.lang];
  const n = p.names.length;
  const order = Array.from({ length: n }, (_, k) => speakerAt(p.starter, k, n));
  const speaker = order[p.spoken];
  const mine = p.me === speaker;
  return (
    <div className="flex w-full flex-col items-center gap-5 text-center short:gap-3 tiny:gap-2">
      <p className="text-sm font-medium text-muted">{fill(t("wordRound"), String(p.wordRound))}</p>
      {p.spoken < n ? (
        <div key={`${p.wordRound}-${p.spoken}`} className="turn-swap flex w-full flex-col items-center gap-2 short:gap-1.5">
          <h2 className="font-display max-w-full text-5xl font-extrabold tracking-tight text-ink wrap-anywhere short:text-4xl">
            {mine ? t("yourTurn") : fill(t("turnOf"), p.names[speaker])}
          </h2>
          {/* single printed highlighter stroke beneath the active speaker's name */}
          <svg viewBox="0 0 64 10" className="h-2.5 w-16 text-mark" aria-hidden>
            <path d="M4 6.5C18 4 44 3 60 5.5" stroke="currentColor" strokeWidth="5" strokeLinecap="round" fill="none" />
          </svg>
          <p className="mt-1 text-base text-muted">{t("sayWord")}</p>
        </div>
      ) : (
        <div className="turn-swap flex flex-col items-center gap-2">
          <Check className="size-8 text-primary-ink" strokeWidth={2.25} aria-hidden />
          <h2 className="font-display text-3xl font-bold tracking-tight text-ink">{t("allSaid")}</h2>
        </div>
      )}
      <ol className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 pt-1" aria-label={t("discuss")}>
        {order.map((s, k) => (
          <li
            key={s}
            className={`inline-flex items-center gap-1 text-sm transition-colors ${
              k < p.spoken
                ? "text-muted"
                : k === p.spoken
                  ? "border-b-2 border-primary-ink pb-0.5 font-bold text-primary-ink"
                  : "text-muted"
            }`}
          >
            {k < p.spoken && <Check className="size-3.5 shrink-0" aria-hidden />}
            {p.names[s]}
          </li>
        ))}
      </ol>
      {p.spoken < n && p.canAdvance && (
        <button onClick={p.onSaid} disabled={p.disabled} className={`${btn} mt-2`}>
          {p.spoken + 1 < n ? `${t("saidWord")} · ${fill(t("nextUp"), p.names[order[p.spoken + 1]])}` : t("saidWord")}
        </button>
      )}
    </div>
  );
}
