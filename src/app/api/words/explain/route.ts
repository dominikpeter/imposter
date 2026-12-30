import { explain } from "@/lib/ai";
import { aiUser } from "@/lib/auth";
import { LANGS } from "@/lib/i18n";

// POST { word, lang } → { text } short explanation of a secret word
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const word = String(body?.word ?? "").trim().slice(0, 40);
  // a game word/title (max 6 words, e.g. "Der König der Löwen"), not free text: keeps this from being a general-purpose AI endpoint
  if (!word || word.split(/\s+/).length > 6) return Response.json({ error: "bad_request" }, { status: 400 });
  const user = await aiUser(req);
  if (!user) return Response.json({ error: "login" }, { status: 401 });
  const lang = LANGS.find((l) => l.id === body?.lang)?.id ?? "en";
  const text = await explain(word, lang, user.id);
  if (text === "rate_limited") return Response.json({ error: "rate_limited" }, { status: 429 });
  return text ? Response.json({ text }) : Response.json({ error: "no_ai" }, { status: 503 });
}
