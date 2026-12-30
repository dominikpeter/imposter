import { JokerHint } from "@/components/Joker";
import { UI, type Lang } from "@/lib/i18n";

/** What one player sees, words already in the right language (clue: app language, word/hint: word language). */
export type ShownCard = { imposter: true; clue: string | null; jokerHint: string | null } | { imposter: false; word: string; clue: string };

/** The revealed playing card, matching the deck proportions and framing in both modes. Tapping it (rooms) hides it again. */
export function SecretCard({ card, lang, onClick }: { card: ShownCard; lang: Lang; onClick?: () => void }) {
  const t = (k: keyof typeof UI) => UI[k][lang];
  const Box = onClick ? "button" : "div"; // a tag name, not a component defined here: no remount, the flip plays once
  return card.imposter ? (
    <Box
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className="flip imposter-back glow relative mx-auto w-full max-w-64 rounded-3xl px-6 py-14 text-white shadow-card short:py-9 tiny:px-4 tiny:py-4"
    >
      <span aria-hidden className="pointer-events-none absolute inset-3 rounded-2xl border border-white/20" />
      <p className="relative text-sm font-medium text-white/80">{t("youAre")}</p>
      <p className="font-display shake relative mt-1 text-3xl font-extrabold tracking-tight wrap-anywhere sm:text-5xl tiny:text-3xl">{t("imposter")}</p>
      {card.clue && (
        <p className="relative mx-auto mt-6 inline-block rounded-full bg-white/15 px-4 py-1.5 text-sm font-semibold tiny:mt-3">
          {t("clueLabel")}: {card.clue}
        </p>
      )}
      {card.jokerHint && <JokerHint label={t("jokerHint")} hint={card.jokerHint} />}
      <p className="relative mt-4 text-sm text-white/80 tiny:hidden">{t("blend")}</p>
    </Box>
  ) : (
    <Box
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className="flip relative mx-auto w-full max-w-64 rounded-3xl border border-line bg-surface px-6 py-14 shadow-card short:py-9 tiny:px-4 tiny:py-4"
    >
      <span aria-hidden className="pointer-events-none absolute inset-3 rounded-2xl border border-line/80" />
      <p className="relative text-sm font-medium text-muted">{card.clue || t("yourWord")}</p>
      <p data-testid="word" className="font-display relative mt-2 text-4xl font-extrabold tracking-tight wrap-anywhere text-primary-ink sm:text-5xl short:text-3xl tiny:text-3xl">
        {card.word}
      </p>
      <p className="relative mt-4 text-sm text-muted tiny:hidden">{t("crewNote")}</p>
    </Box>
  );
}
