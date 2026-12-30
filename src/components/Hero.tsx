import { useState, type CSSProperties } from "react";
import { VenetianMask } from "lucide-react";
import { pick } from "@/lib/game";
import type { Lang } from "@/lib/i18n";

// a dealt hand: four printed word cards and one deep-accent imposter card. Content sits top-left like a
// playing card's index, so the overlapping neighbour never covers it. Sizes are in cqw so the fan scales cleanly to 320px.
const CARDS = [
  { x: -28, y: 12, rot: -12 },
  { x: -14, y: 3, rot: -6 },
  { x: 0, y: 0, rot: 0 },
  { x: 14, y: 3, rot: 6 },
  { x: 28, y: 12, rot: 12 },
];
// short single words fit the small cards; kept separate from the 1,080-word packs so the start screen stays tiny
export const HERO_WORDS: Record<Lang, readonly string[]> = {
  en: ["Banana", "Apple", "Tomato", "Egg", "Bread", "Honey", "Soup", "Salad", "Cake", "Waffle", "Rice", "Corn", "Beach", "School", "Cinema", "Church", "Circus", "Office", "Shark", "Cow", "Owl", "Monkey", "Bear", "Fox"],
  fr: ["Banane", "Pomme", "Tomate", "Œuf", "Pain", "Miel", "Soupe", "Salade", "Gâteau", "Gaufre", "Riz", "Maïs", "Plage", "École", "Cinéma", "Église", "Cirque", "Bureau", "Requin", "Vache", "Hibou", "Singe", "Ours", "Renard"],
  de: ["Banane", "Apfel", "Tomate", "Ei", "Brot", "Honig", "Suppe", "Salat", "Kuchen", "Waffel", "Reis", "Mais", "Strand", "Schule", "Kino", "Kirche", "Zirkus", "Büro", "Hai", "Kuh", "Eule", "Affe", "Bär", "Fuchs"],
};

/** Start-screen illustration: a compact deck of five cards dealt once into place. Decorative only. */
export function Hero({ lang }: { lang: Lang }) {
  const [{ idx, imposter }] = useState(() => ({ idx: pick(HERO_WORDS[lang].length), imposter: pick(CARDS.length) }));
  const word = HERO_WORDS[lang][idx % HERO_WORDS[lang].length] ?? "Pizza";
  return (
    <div aria-hidden className="@container relative mx-auto h-32 w-full max-w-xs sm:h-36">
      {CARDS.map((c, i) => (
        <div
          key={i}
          className={`hero-card flex aspect-card flex-col rounded-2xl p-2 shadow-card ${
            i === imposter
              ? "imposter-back items-center justify-center text-white"
              : "items-start justify-between border border-line bg-surface text-ink"
          }`}
          style={{ "--x": `${c.x}cqw`, "--y": `${c.y}px`, "--rot": `${c.rot}deg`, "--i": i } as CSSProperties}
        >
          {i === imposter ? (
            <>
              <div className="pointer-events-none absolute inset-1.5 rounded-xl border border-white/25" />
              <VenetianMask className="hero-mask relative text-white" strokeWidth={1.9} />
            </>
          ) : (
            <>
              <span className="font-display leading-tight font-bold tracking-tight">{word}</span>
              <span className="size-1.5 self-end rotate-45 bg-divider/60" />
            </>
          )}
        </div>
      ))}
    </div>
  );
}
