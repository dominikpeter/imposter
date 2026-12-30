import { PartyPopper, VenetianMask } from "lucide-react";
import { Confetti } from "@/components/Confetti";
import { JokerEarned } from "@/components/Joker";
import { outcome, type Text } from "@/lib/game";
import { UI, type Lang } from "@/lib/i18n";

export type Guess = { text: string; correct: boolean } | null;

const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");

/** Round result shared by both modes: one bold outcome heading, then one composed reveal card. */
export function Verdict(p: { names: string[]; imposters: number[]; accused: number | null; word: Text; guess: Guess; joker: boolean; lang: Lang }) {
  const t = (k: keyof typeof UI) => UI[k][p.lang];
  const { names, imposters, accused, guess } = p;
  const guessed = accused !== null && imposters.includes(accused) && !!guess?.correct;
  const { survivors } = outcome(imposters, accused, guessed);
  const caught = accused !== null && imposters.includes(accused); // "Caught!" even when they then guess the word
  const icon = "inline size-9 -translate-y-1 text-primary-ink";
  const impWin = t(imposters.length > 1 ? "impsWin" : "impWins");
  return (
    <>
      {accused !== null && (
        <div className="enter relative mb-2 overflow-x-clip">
          {caught && !guessed && <Confetti />}
          <p className="font-display text-4xl font-extrabold tracking-tight">
            {/* crew wins: the popper goes off; imposter gets away (or guessed the word): the mask sneaks off with a wink */}
            {caught && !guessed ? (
              <span className="tada"><PartyPopper className={icon} aria-hidden /></span>
            ) : (
              <span className="sneak"><VenetianMask className={icon} aria-hidden /></span>
            )}{" "}
            {t(guessed ? "guessedRight" : caught ? "caught" : "wrong")}
          </p>
          <p className="mt-1 text-base text-balance text-muted">
            {guessed ? (
              `${fill(t("guessedRightHelp"), { name: names[accused] })} ${impWin}`
            ) : (
              <>
                <span className="font-semibold text-ink">{names[accused]}</span> {caught ? t("caughtHelp") : `${t("wrongHelp")} ${impWin}`}
              </>
            )}
          </p>
          {caught && guess && !guess.correct && guess.text && (
            <p className="mt-1 text-sm text-muted">{fill(t("guessedWrong"), { name: names[accused], guess: guess.text })}</p>
          )}
        </div>
      )}
      {p.joker && (
        <JokerEarned lang={p.lang} names={survivors.map((i) => names[i])} text={t(survivors.length > 1 ? "jokersEarned" : "jokerEarned")} />
      )}
      <div className="flip overflow-hidden rounded-3xl border border-line bg-surface shadow-card">
        <div className="imposter-back glow relative px-6 py-7 text-white">
          <p className="relative text-sm font-medium text-white/80">{t(imposters.length > 1 ? "impostersWere" : "imposterWas")}</p>
          <p className="font-display relative mt-1 text-3xl font-extrabold tracking-tight wrap-anywhere sm:text-4xl">
            {new Intl.ListFormat(p.lang).format(imposters.map((i) => names[i]))}
          </p>
        </div>
        <div className="bg-surface px-6 py-5">
          <p className="text-sm font-medium text-muted">{t("theWord")}</p>
          <p data-testid="result-word" className="font-display mt-1 text-3xl font-extrabold tracking-tight wrap-anywhere text-primary-ink">
            {typeof p.word === "string" ? p.word : p.word[p.lang]}
          </p>
        </div>
      </div>
    </>
  );
}
