import { test } from "node:test";
import assert from "node:assert/strict";
import { aiEnabled, allow, allowAi, setAiEnabled } from "./rateLimit.ts";

test("allow enforces per-minute limit atomically under concurrent bursts", async () => {
  const k = `burst-${Math.random()}`;
  const results = await Promise.all(Array.from({ length: 10 }, () => allow(k, 3)));
  assert.equal(results.filter(Boolean).length, 3);
  assert.equal(results.filter((r) => !r).length, 7);
});

test("AI limit: per client per minute, plus one daily budget for everyone", async () => {
  const k = `t${Math.random()}`;
  for (let i = 0; i < 3; i++) assert.equal(await allowAi(k, 3, 1e9), true);
  assert.equal(await allowAi(k, 3, 1e9), false); // 4th call this minute
  assert.equal(await allowAi(`${k}-other`, 3, 1e9), true); // other clients unaffected
  assert.equal(await allowAi(`${k}-x`, 100, 0), false); // daily budget used up blocks everyone
});

test("global AI switch: off blocks every AI call, on restores it", async () => {
  const k = `t${Math.random()}`;
  await setAiEnabled(false);
  assert.equal(await aiEnabled(), false);
  assert.equal(await allowAi(k), false);
  await setAiEnabled(true);
  assert.equal(await aiEnabled(), true);
  assert.equal(await allowAi(k), true);
});
