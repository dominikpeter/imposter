import type { Lang } from "./i18n.ts";

export type Text = string | Record<Lang, string>;
// authors = players who wrote this word; they already know it, so they can't be the imposter
export type Secret = { word: Text; clue: Text; authors: number[]; key: string };
// jokered = imposters who spent a joker this round and get the word hint
export type Round = Secret & { imposters: number[]; starter: number; jokered?: number[] };

// unbiased crypto RNG (rejection sampling removes modulo bias) for imposters, words, starter and room codes
export function pick(n: number) {
  if (n <= 1) return 0;
  const limit = 0x1_0000_0000 - (0x1_0000_0000 % n);
  const buf = new Uint32Array(1);
  let x = 0;
  do {
    crypto.getRandomValues(buf);
    x = buf[0];
  } while (x >= limit);
  return x % n;
}

// room codes: random length per room (not always the same shape), 4-char codes from an earlier switch still work
export const MIN_CODE_LENGTH = 5;
export const MAX_CODE_LENGTH = 6; // 32^5 ≈ 33M codes, 32^6 ≈ 1B; guessing a live one is hopeless either way
/** A room code as typed or taken from a URL: upper case, letters and digits only, at most MAX_CODE_LENGTH. */
export const cleanCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, MAX_CODE_LENGTH);

// stats and jokers are keyed by name, so two "Tim"s become "Tim" and "Tim 2"
export function uniqueName(name: string, taken: string[]) {
  const t = new Set(taken.map((x) => x.toLowerCase()));
  let n = name;
  for (let i = 2; t.has(n.toLowerCase()); i++) n = `${name} ${i}`;
  return n;
}
export const uniqueNames = (names: string[]) => names.reduce<string[]>((a, n) => [...a, uniqueName(n, a)], []);

export function shuffle<T>(a: T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

export type Draft = { word: string; clue: string };
// problem: "taken" = another player's word (index into `taken`), "twice" = repeated in the same draft, "too_hard" = AI verdict
export type Review = Draft & { problem: null | "taken" | "twice" | "too_hard"; taken: number };

export const wordKey = (w: string) => w.trim().toLocaleLowerCase().replace(/\s+/g, " ");

/** The checks that need no AI: exact duplicates of taken words, or the same word twice in one draft. */
export function exactReview(draft: Draft[], taken: string[]): Review[] {
  const keys = taken.map(wordKey);
  return draft.map((d, i) => {
    const k = wordKey(d.word);
    const t = keys.indexOf(k);
    const twice = draft.slice(0, i).some((x) => wordKey(x.word) === k);
    return { word: d.word.trim(), clue: d.clue.trim(), problem: t >= 0 ? "taken" : twice ? "twice" : null, taken: t };
  });
}

export type Note = Review["problem"] | "corrected";

/** Turns reviews into what the form shows: corrected text, a note per field, and whether the draft can be accepted as is. */
export function reviewNotes(draft: Draft[], reviews: Review[]) {
  const notes: (Note | null)[] = reviews.map(
    (r, i) => r.problem ?? (r.word !== draft[i].word.trim() || r.clue !== draft[i].clue.trim() ? "corrected" : null),
  );
  // a rejected word is cleared so the player has to write a new one; corrections stay for a quick look
  const fixed = reviews.map((r) => ({ word: r.problem ? "" : r.word, clue: r.clue }));
  return { fixed, notes, ok: notes.every((n) => n === null) };
}

/** Merge players' written words; the same word (case/space-insensitive) becomes one secret with all its authors. */
export function mergeWritten(pool: Secret[], words: { word: string; clue: string }[], author: number): Secret[] {
  const next = [...pool];
  for (const { word, clue } of words) {
    const w = word.trim();
    if (!w) continue;
    const key = wordKey(w);
    const i = next.findIndex((s) => s.key === key);
    if (i >= 0) next[i] = { ...next[i], authors: [...next[i].authors, author], clue: next[i].clue || clue.trim() };
    else next.push({ word: w, clue: clue.trim(), authors: [author], key });
  }
  return next;
}

export function newRound(players: number, imposterCount: number, secret: Secret): Round {
  const candidates = [...Array(players).keys()].filter((i) => !secret.authors.includes(i));
  return { ...secret, imposters: shuffle(candidates).slice(0, imposterCount), starter: pick(players) };
}

/** The joker's word hint: pack words → first letter + one blank per letter ("S _ _ _"), own words → the writer's hint. */
export function wordHint(s: Pick<Secret, "word" | "clue">): Text {
  if (typeof s.word === "string") return s.clue;
  const mask = (w: string) => [...w].map((ch, i) => (i === 0 ? ch.toUpperCase() : /[\s-]/.test(ch) ? ch : "_")).join(" ");
  return Object.fromEntries(Object.entries(s.word).map(([l, w]) => [l, mask(w)])) as Record<Lang, string>;
}

/** Joker holders (player ids or names) who are imposters this round spend their joker; returns who spent and who still holds one. */
export function spendJokers(imposters: number[], ids: string[], holders: string[]) {
  const jokered = imposters.filter((i) => holders.includes(ids[i]));
  return { jokered, holders: holders.filter((h) => !jokered.some((i) => ids[i] === h)) };
}

/** Imposters who survived a vote (someone else was accused) earn a joker; a skipped vote earns nothing. */
/** The one place that decides a round: skipped vote → nothing decided; a caught imposter who guesses the word got away. */
export function outcome(imposters: number[], accused: number | null, guessed = false) {
  const decided = accused !== null;
  const caught = decided && imposters.includes(accused) && !guessed;
  const survivors = decided ? imposters.filter((i) => i !== accused || guessed) : [];
  return { decided, caught, survivors, crewWins: caught };
}

/** Imposters who got away earn a joker (no doubles). */
export function earnJokers(imposters: number[], accused: number | null, ids: string[], holders: string[], guessed = false) {
  return [...new Set([...holders, ...outcome(imposters, accused, guessed).survivors.map((i) => ids[i])])];
}

/** Who speaks at step `k` of the word round: everyone once, in seat order, starting with the starter. */
export const speakerAt = (starter: number, k: number, players: number) => (starter + k) % players;

/** Every spelling of the secret a guess may match: all languages of a pack word, or the written word. */
export const answers = (word: Text) => (typeof word === "string" ? [word] : Object.values(word));
