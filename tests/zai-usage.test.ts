import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchZaiPlanUsage, ZaiUsageError } from "../packages/dashboard/src/providers/zai.ts";

const credentials = { apiKey: "secret-zai-api-key" };
const now = new Date("2026-12-10T21:00:00.000Z");

function payload(overrides: Record<string, unknown> = {}) {
  return {
    code: 200,
    success: true,
    data: {
      level: "max",
      limits: [
        { type: "TOKENS_LIMIT", unit: 3, number: 5, percentage: 100, nextResetTime: 1796958028000 },
        { type: "TOKENS_LIMIT", unit: 6, number: 1, percentage: 36, nextResetTime: 1797508805000 },
        { type: "TIME_LIMIT", unit: 5, number: 1, percentage: 22, nextResetTime: 1797508805000 },
      ],
      ...overrides,
    },
  };
}

test("z.ai plan usage maps the five-hour and weekly windows by type, unit and number", async (t) => {
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    assert.equal(String(input), "https://api.z.ai/api/monitor/usage/quota/limit");
    const headers = init?.headers as Record<string, string>;
    assert.equal(headers.Authorization, credentials.apiKey);
    assert.equal(headers["Accept-Language"], "en-US,en");
    return Response.json(payload());
  });
  const usage = await fetchZaiPlanUsage(credentials, { now });
  assert.equal(usage.provider, "z.ai");
  assert.equal(usage.source, "zai-coding-plan");
  assert.equal(usage.plan, "MAX");
  assert.equal(usage.fiveHourUsedPercent, 100);
  assert.equal(usage.weeklyUsedPercent, 36);
  assert.equal(usage.fiveHourReset, "00:00");
  assert.equal(usage.weeklyReset, "QUI., 09:00");
  assert.equal(usage.limitReached, true);
  assert.equal(usage.fiveHourAvailable, true);
  assert.equal(usage.weeklyAvailable, true);
  assert.equal(usage.sampledAt, now.toISOString());
  const serialized = JSON.stringify(usage);
  assert.equal(serialized.includes(credentials.apiKey), false);
});

test("z.ai credit plans compute percentages from counts and keep missing windows unavailable", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => Response.json({
    code: 200,
    success: true,
    data: {
      level: "lite",
      limits: [
        { type: "CREDIT_LIMIT", unit: 3, number: 5, usage: 2000, currentValue: 71, remaining: 1929 },
        { type: "CREDIT_LIMIT", unit: 6, number: 1, usage: 10000, currentValue: 71, remaining: 9929 },
      ],
    },
  }));
  const credits = await fetchZaiPlanUsage(credentials, { now });
  assert.equal(credits.plan, "LITE");
  assert.equal(credits.fiveHourUsedPercent, 4);
  assert.equal(credits.weeklyUsedPercent, 1);
  assert.equal(credits.fiveHourAvailable, true);
  assert.equal(credits.weeklyAvailable, true);
  assert.equal(credits.limitReached, false);

  fetchMock.mock.mockImplementation(async () => Response.json({
    success: true,
    data: {
      limits: [
        { type: "FUTURE_LIMIT", unit: 3, number: 5, percentage: 90 },
        { type: "TOKENS_LIMIT", unit: 6, number: 1, percentage: 30 },
      ],
    },
  }));
  const weeklyOnly = await fetchZaiPlanUsage(credentials, { now });
  assert.equal(weeklyOnly.fiveHourAvailable, false);
  assert.equal(weeklyOnly.fiveHourReset, "SEM PREVISÃO");
  assert.equal(weeklyOnly.weeklyUsedPercent, 30);
  assert.equal(weeklyOnly.weeklyAvailable, true);
});

test("invalid z.ai plan responses are rejected without fake percentages", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => Response.json({}, { status: 503 }));
  await assert.rejects(fetchZaiPlanUsage(credentials, { now }), ZaiUsageError);
  for (const status of [401, 403]) {
    fetchMock.mock.mockImplementation(async () => Response.json({ error: "denied" }, { status }));
    await assert.rejects(fetchZaiPlanUsage(credentials, { now }), ZaiUsageError);
  }
  for (const value of [null, {}, { success: false }, { data: null },
    { data: { limits: [] } },
    { data: { limits: [{ type: "TIME_LIMIT", unit: 5, number: 1, percentage: 22 }] } },
    { data: { limits: [{ type: "TOKENS_LIMIT", unit: 3, number: 5 }] } }]) {
    fetchMock.mock.mockImplementation(async () => Response.json(value));
    await assert.rejects(fetchZaiPlanUsage(credentials, { now }), ZaiUsageError);
  }
});
