import { createHash } from "node:crypto";
import { act, joinRoom, RoomError, view } from "@/lib/room";
import { cleanCode as clean } from "@/lib/game"; // 5 or 6 characters; 4-character codes from an earlier switch keep working
import { allow, clientKey, spent } from "@/lib/rateLimit";
import { handle } from "../handle";

const JOINS_PER_MINUTE = 30;
const noStore = { "Cache-Control": "no-store" };

// GET (x-pid / x-token headers, kept out of URLs and logs) → this player's view, polled by every phone
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = clean((await params).code);
  return handle(async (db) => {
    // a view also tells whether a code is live: misses count against the join limit, and once it is used up
    // outsiders get "rate_limited" for hits and misses alike, so codes can't be probed here instead of by joining
    const guesses = `join:${clientKey(req)}`;
    try {
      const v = await view(db, code, req.headers.get("x-pid"), req.headers.get("x-token"));
      if (v.me < 0 && (await spent(guesses, JOINS_PER_MINUTE))) throw new RoomError("rate_limited");
      const json = JSON.stringify(v);
      const etag = `W/"${createHash("sha1").update(json).digest("base64url").slice(0, 16)}"`;
      if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: { ...noStore, ETag: etag } });
      return new Response(json, { headers: { ...noStore, "Content-Type": "application/json", ETag: etag } });
    } catch (e) {
      if (e instanceof RoomError && e.code === "not_found" && !(await allow(guesses, JOINS_PER_MINUTE))) throw new RoomError("rate_limited");
      throw e;
    }
  });
}

// POST { type: "join", name } or { pid, token, type, ...action }
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = clean((await params).code);
  return handle(async (db) => {
    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new RoomError("bad_request");
    const { pid, token, ...a } = body as { pid?: unknown; token?: unknown; type?: unknown; name?: unknown } & Record<string, unknown>;
    const guesses = `join:${clientKey(req)}`;
    if (a.type === "join") {
      // join attempts per IP: stops scripts from trying codes until they hit someone's open lobby
      if (!(await allow(guesses, JOINS_PER_MINUTE))) throw new RoomError("rate_limited");
      return joinRoom(db, code, a.name);
    }
    try {
      return await act(db, code, pid, token, a as Parameters<typeof act>[4]);
    } catch (e) {
      if (e instanceof RoomError && e.code === "not_found" && !(await allow(guesses, JOINS_PER_MINUTE))) throw new RoomError("rate_limited");
      throw e;
    }
  });
}
