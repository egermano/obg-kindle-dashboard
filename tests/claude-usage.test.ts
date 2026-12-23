import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchClaudePlanUsage, ClaudeUsageError } from "../packages/dashboard/src/providers/claude.ts";

const credentials = { accessToken: "secret-claude-access-token", plan: "max" };
const now = new Date("2026-12-10T21:00:00.000Z");

function payload(overrides: Record<string, unknown> = {}) {
  return {
    five_hour: { utilization: 100, resets_at: "2026-12-11T03:00:00.000Z" },
    seven_day: { utilization: 36, resets_at: "2026-12-17T12:00:00.000Z" },
    seven_day_opus: null,
    seven_day_sonnet: { utilization: 12, resets_at: null },
    ...overrides,
  };
}

test("Claude plan usage maps OAuth windows and required headers", async (t) => {
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    assert.equal(String(input), "https://api.anthropic.com/api/oauth/usage");
    const headers = init?.headers as Record<string, string>;
    assert.equal(headers.Authorization, `Bearer ${credentials.accessToken}`);
    assert.equal(headers["anthropic-beta"], "oauth-2025-04-20");
    assert.match(headers["User-Agent"], /^claude-code\//);
    assert.equal(init?.cache, "no-store");
    return Response.json(payload());
  });
  const usage = await fetchClaudePlanUsage(credentials, { now });
  assert.equal(usage.provider, "Claude");
  assert.equal(usage.source, "claude-oauth");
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
  assert.equal(serialized.includes(credentials.accessToken), false);
});

test("Claude plan usage reads modern limits windows and ignores scoped weekly limits", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => Response.json({
    limits: [
      { kind: "session", group: "session", percent: 27.5, resets_at: "2026-12-11T03:00:00.000Z" },
      { kind: "weekly_scoped", group: "weekly", percent: 83, scope: "Fable", resets_at: "2026-12-17T12:00:00.000Z" },
      { kind: "weekly_all", group: "weekly", percent: 65, resets_at: "2026-12-17T12:00:00.000Z" },
    ],
  }));
  const modern = await fetchClaudePlanUsage({ accessToken: credentials.accessToken }, { now });
  assert.equal(modern.plan, "CLAUDE");
  assert.equal(modern.fiveHourUsedPercent, 28);
  assert.equal(modern.weeklyUsedPercent, 65);
  assert.equal(modern.fiveHourReset, "00:00");
  assert.equal(modern.weeklyReset, "QUI., 09:00");
  assert.equal(modern.limitReached, false);

  fetchMock.mock.mockImplementation(async () => Response.json({
    five_hour: { utilization: 101, resets_at: null },
    seven_day: null,
  }));
  const sessionOnly = await fetchClaudePlanUsage(credentials, { now });
  assert.equal(sessionOnly.fiveHourUsedPercent, 100);
  assert.equal(sessionOnly.fiveHourReset, "SEM PREVISÃO");
  assert.equal(sessionOnly.weeklyAvailable, false);
  assert.equal(sessionOnly.weeklyReset, "SEM PREVISÃO");
  assert.equal(sessionOnly.limitReached, true);
});

test("invalid Claude plan responses are rejected without fake percentages", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => Response.json({}, { status: 503 }));
  await assert.rejects(fetchClaudePlanUsage(credentials, { now }), ClaudeUsageError);
  for (const status of [401, 403]) {
    fetchMock.mock.mockImplementation(async () => Response.json({ error: "denied" }, { status }));
    await assert.rejects(fetchClaudePlanUsage(credentials, { now }), ClaudeUsageError);
  }
  for (const value of [null, {}, { five_hour: null, seven_day: null },
    { five_hour: { utilization: null }, seven_day: null },
    { limits: [{ kind: "weekly_scoped", percent: 83, scope: "Fable" }] }]) {
    fetchMock.mock.mockImplementation(async () => Response.json(value));
    await assert.rejects(fetchClaudePlanUsage(credentials, { now }), ClaudeUsageError);
  }
});
