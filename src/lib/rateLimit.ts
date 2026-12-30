import { db, persistent } from "./store.ts";

const PER_MINUTE = 60; // per account
const PER_USER_DAY = 200; // per account and day: one person can't use up everyone's budget
const PER_DAY = 1000; // all AI calls together: this is what caps the OpenAI bill

export const clientKey = (req: Request) =>
  req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";

const minuteBucket = (key: string) => `rl:${key}:${Math.floor(Date.now() / 60_000)}`;

/** Counts one hit for `key` in the current minute atomically; false once `perMinute` is used up. Fails open without shared storage. */
export async function allow(key: string, perMinute: number) {
  if (!persistent && process.env.VERCEL) return true; // nothing to count with; rooms need Redis anyway
  if (perMinute <= 0) return false;
  return (await db.incr(minuteBucket(key), 60)) <= perMinute;
}

/** Whether `key` has used up this minute's `perMinute`, without counting a hit. */
export async function spent(key: string, perMinute: number) {
  if (!persistent && process.env.VERCEL) return false;
  return ((await db.get<number>(minuteBucket(key))) ?? 0) >= perMinute;
}

// global AI switch, flipped on the admin page; every AI path goes through allowAi, so off means off everywhere
export const AI_OFF = "config:ai-off";
export const aiEnabled = async () => !(await db.get<boolean>(AI_OFF).catch(() => null));
export const setAiEnabled = (on: boolean) => db.set(AI_OFF, !on, { ex: 10 * 365 * 86_400 });

/** Counts one AI call for `key` (an account) atomically; false once its minute/day budget, global day budget, or AI switch blocks it. */
export async function allowAi(key: string, perMinute = PER_MINUTE, perDay = PER_DAY, perUserDay = PER_USER_DAY) {
  // serverless instances don't share memory: without Redis a limit can't hold on Vercel, so no AI there
  if (!persistent && process.env.VERCEL) return false;
  if (perMinute <= 0 || perDay <= 0 || perUserDay <= 0) return false;
  if (await db.get<boolean>(AI_OFF)) return false;
  const now = Date.now();
  const minute = `rl:${key}:${Math.floor(now / 60_000)}`;
  const day = `rl:day:${Math.floor(now / 86_400_000)}`;
  const userDay = `rl:uday:${key}:${Math.floor(now / 86_400_000)}`;
  const [m, d, u] = await Promise.all([db.incr(minute, 60), db.incr(day, 2 * 86_400), db.incr(userDay, 2 * 86_400)]);
  return m <= perMinute && d <= perDay && u <= perUserDay;
}
