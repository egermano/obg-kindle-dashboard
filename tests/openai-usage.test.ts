import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchOpenAIPlanUsage, OpenAIUsageError } from "../packages/dashboard/src/providers/openai-codex.ts";

const credentials = { accessToken: "secret-access-token", accountId: "account-123" };
const now = new Date("2026-12-10T21:00:00.000Z");

function payload(overrides: Record<string, unknown> = {}) {
  return {
    plan_type: "plus",
    rate_limit: {
      allowed: false,
      limit_reached: true,
      primary_window: { used_percent: 100, limit_window_seconds: 18000, reset_after_seconds: 8100, reset_at: 1796958028 },
      secondary_window: { used_percent: 36, limit_window_seconds: 604800, reset_after_seconds: 558877, reset_at: 1797508805 },
    },
    ...overrides,
  };
}

test("OpenAI plan usage classifies 5-hour and weekly windows by duration", async (t) => {
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    assert.equal(String(input), "https://chatgpt.com/backend-api/wham/usage");
    const headers = init?.headers as Record<string, string>;
    assert.equal(headers.Authorization, `Bearer ${credentials.accessToken}`);
    assert.equal(headers["ChatGPT-Account-Id"], credentials.accountId);
    return Response.json(payload());
  });
  const usage = await fetchOpenAIPlanUsage(credentials, { now });
  assert.equal(usage.provider, "OpenAI");
  assert.equal(usage.source, "openai-codex");
  assert.equal(usage.plan, "PLUS");
  assert.equal(usage.fiveHourUsedPercent, 100);
  assert.equal(usage.weeklyUsedPercent, 36);
  assert.equal(usage.fiveHourReset, "00:00");
  assert.equal(usage.weeklyReset, "QUI., 09:00");
  assert.equal(usage.limitReached, true);
  assert.equal(usage.fiveHourAvailable, true);
  assert.equal(usage.weeklyAvailable, true);
  assert.equal(usage.sampledAt, now.toISOString());
  const serialized = JSON.stringify(usage);
  assert.equal(serialized.includes(credentials.accessToken), false);
  assert.equal(serialized.includes(credentials.accountId), false);
});

test("OpenAI plan usage accepts weekly-only plans and legacy positional windows", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => Response.json({
    plan_type: "team",
    rate_limit: { allowed: true, limit_reached: false,
      primary_window: { used_percent: 55, limit_window_seconds: 604800, reset_at: 1797508805 },
      secondary_window: null },
  }));
  const weeklyOnly = await fetchOpenAIPlanUsage(credentials, { now });
  assert.equal(weeklyOnly.fiveHourAvailable, false);
  assert.equal(weeklyOnly.weeklyUsedPercent, 55);
  assert.equal(weeklyOnly.fiveHourReset, "SEM PREVISÃO");
  assert.equal(weeklyOnly.weeklyReset, "QUI., 09:00");
  assert.equal(weeklyOnly.limitReached, false);

  fetchMock.mock.mockImplementation(async () => Response.json({
    plan_type: "pro",
    rate_limit: { allowed: true, limit_reached: false,
      primary_window: { used_percent: 20, reset_after_seconds: 3600 },
      secondary_window: { used_percent: 70, reset_after_seconds: 259200 } },
  }));
  const legacy = await fetchOpenAIPlanUsage(credentials, { now });
  assert.equal(legacy.fiveHourUsedPercent, 20);
  assert.equal(legacy.weeklyUsedPercent, 70);
  assert.match(legacy.fiveHourReset, /^\d{2}:\d{2}$/);
  assert.match(legacy.weeklyReset, /^[A-Z]{3}\., \d{2}:\d{2}$/);
});

test("invalid OpenAI plan responses are rejected without fake percentages", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => Response.json({}, { status: 503 }));
  await assert.rejects(fetchOpenAIPlanUsage(credentials, { now }), OpenAIUsageError);
  for (const status of [401, 403]) {
    fetchMock.mock.mockImplementation(async () => Response.json({ error: "denied" }, { status }));
    await assert.rejects(fetchOpenAIPlanUsage(credentials, { now }), OpenAIUsageError);
  }
  for (const value of [null, {}, { rate_limit: null },
    { rate_limit: { primary_window: null, secondary_window: null } },
    { rate_limit: { primary_window: { used_percent: null }, secondary_window: null } }]) {
    fetchMock.mock.mockImplementation(async () => Response.json(value));
    await assert.rejects(fetchOpenAIPlanUsage(credentials, { now }), OpenAIUsageError);
  }
});
