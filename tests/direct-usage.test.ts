import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { currentOpenAIUsage } from "../apps/web/lib/openai-usage.ts";
import { currentZaiUsage } from "../apps/web/lib/zai-usage.ts";
import { currentClaudeUsage } from "../apps/web/lib/claude-usage.ts";

test("each token slide provider call goes directly upstream, never through a cache or DO", async (t) => {
  const vars = {
    OBG_KD_OPENAI_ENABLED: "true", OBG_KD_OPENAI_ACCESS_TOKEN: randomUUID(),
    OBG_KD_OPENAI_ACCOUNT_ID: randomUUID(), OBG_KD_ZAI_ENABLED: "true", OBG_KD_ZAI_API_KEY: randomUUID(),
    OBG_KD_CLAUDE_ENABLED: "true", OBG_KD_CLAUDE_ACCESS_TOKEN: randomUUID(), OBG_KD_CLAUDE_PLAN: "max",
  };
  const previous = Object.fromEntries(Object.keys(vars).map((key) => [key, process.env[key]]));
  Object.assign(process.env, vars);
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  let openAI = 0, zai = 0, claude = 0;
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    assert.equal(init?.cache, "no-store");
    if (String(input) === "https://chatgpt.com/backend-api/wham/usage") {
      openAI++;
      return Response.json({ rate_limit: {
        primary_window: { used_percent: 20, limit_window_seconds: 18000 },
        secondary_window: { used_percent: 30, limit_window_seconds: 604800 },
      } });
    }
    if (String(input) === "https://api.anthropic.com/api/oauth/usage") {
      claude++;
      return Response.json({
        five_hour: { utilization: 20 },
        seven_day: { utilization: 30 },
      });
    }
    assert.equal(String(input), "https://api.z.ai/api/monitor/usage/quota/limit");
    zai++;
    return Response.json({ success: true, data: { limits: [
      { type: "TOKENS_LIMIT", unit: 3, number: 5, percentage: 20 },
      { type: "TOKENS_LIMIT", unit: 6, number: 1, percentage: 30 },
    ] } });
  });
  await Promise.all([currentOpenAIUsage(), currentZaiUsage(), currentClaudeUsage()]);
  await Promise.all([currentOpenAIUsage(), currentZaiUsage(), currentClaudeUsage()]);
  assert.equal(openAI, 2);
  assert.equal(zai, 2);
  assert.equal(claude, 2);
});
