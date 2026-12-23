import type { ProviderUsage } from "../domain/types.ts";
import { formatFiveHourReset, formatWeeklyReset } from "./usage-format.ts";

const usageEndpoint = "https://api.anthropic.com/api/oauth/usage";
const oauthBeta = "oauth-2025-04-20";
const userAgent = "claude-code/2.1.207";
const defaultTimezone = "America/Sao_Paulo";

export class ClaudeUsageError extends Error {}

type WindowPayload = {
  utilization?: unknown;
  percent?: unknown;
  resets_at?: unknown;
};

type LimitPayload = WindowPayload & {
  kind?: unknown;
  group?: unknown;
  scope?: unknown;
};

export type ClaudePlanUsage = ProviderUsage & {
  provider: "Claude";
  source: "claude-oauth";
  plan: string;
  sampledAt: string;
  limitReached: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function resetAt(value: unknown): Date | null {
  if (typeof value === "string" && value.trim()) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const numeric = finiteNumber(value);
  if (numeric === null || numeric <= 0) return null;
  const parsed = new Date(numeric < 100_000_000_000 ? numeric * 1000 : numeric);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function pickWindow(window: WindowPayload | null, limit: LimitPayload | null) {
  const direct = window ? finiteNumber(window.utilization) ?? finiteNumber(window.percent) : null;
  const fallback = limit ? finiteNumber(limit.percent) ?? finiteNumber(limit.utilization) : null;
  const raw = direct ?? fallback;
  const reset = resetAt(window?.resets_at ?? limit?.resets_at);
  if (raw === null) return { available: false, value: 0, raw: 0, reset: null };
  return {
    available: true,
    value: Math.round(Math.max(0, Math.min(100, raw))),
    raw,
    reset,
  };
}

// The Claude Code OAuth usage endpoint is server-side only. Its access token
// must never reach the browser, Kindle, fixtures, logs or generated slides.
export async function fetchClaudePlanUsage(
  credentials: { accessToken: string; plan?: string },
  options: { signal?: AbortSignal; now?: Date; timezone?: string; request?: typeof fetch } = {},
): Promise<ClaudePlanUsage> {
  const now = options.now ?? new Date();
  const timezone = options.timezone ?? defaultTimezone;
  let response: Response;
  try {
    response = await (options.request ?? fetch)(usageEndpoint, {
      signal: options.signal,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${credentials.accessToken}`,
        "anthropic-beta": oauthBeta,
        "Content-Type": "application/json",
        "User-Agent": userAgent,
      },
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new ClaudeUsageError("Claude plan usage provider unreachable", { cause: error });
  }
  if (response.status === 401 || response.status === 403) throw new ClaudeUsageError("Claude plan usage credential rejected");
  if (!response.ok) throw new ClaudeUsageError(`Claude plan usage provider answered ${response.status}`);

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ClaudeUsageError("Malformed Claude plan usage payload");
  }
  if (!isRecord(payload)) throw new ClaudeUsageError("Malformed Claude plan usage payload");

  // Legacy payloads expose five_hour/seven_day; newer responses also include a
  // curated limits[] array. Prefer the account-wide values, ignoring per-model
  // weekly_scoped entries that do not fit the slide's two windows.
  const fiveHourWindow = isRecord(payload.five_hour) ? payload.five_hour as WindowPayload : null;
  const weeklyWindow = isRecord(payload.seven_day) ? payload.seven_day as WindowPayload : null;
  const limits = Array.isArray(payload.limits) ? payload.limits.filter(isRecord) as LimitPayload[] : [];
  const fiveHourLimit = limits.find((limit) => limit.kind === "session") ?? null;
  const weeklyLimit = limits.find((limit) => limit.kind === "weekly_all")
    ?? limits.find((limit) => limit.kind === "weekly" && (limit.scope === null || limit.scope === undefined))
    ?? null;
  if (!fiveHourWindow && !weeklyWindow && !fiveHourLimit && !weeklyLimit) {
    throw new ClaudeUsageError("Missing Claude plan usage windows");
  }

  const fiveHour = pickWindow(fiveHourWindow, fiveHourLimit);
  const weekly = pickWindow(weeklyWindow, weeklyLimit);
  if (!fiveHour.available && !weekly.available) {
    throw new ClaudeUsageError("Claude plan usage has no readable percentages");
  }

  const plan = typeof credentials.plan === "string" && credentials.plan.trim()
    ? credentials.plan.trim().toUpperCase()
    : "CLAUDE";

  return {
    provider: "Claude",
    fiveHourUsedPercent: fiveHour.value,
    weeklyUsedPercent: weekly.value,
    fiveHourReset: fiveHour.reset ? formatFiveHourReset(fiveHour.reset, timezone) : "SEM PREVISÃO",
    weeklyReset: weekly.reset ? formatWeeklyReset(weekly.reset, timezone) : "SEM PREVISÃO",
    fiveHourAvailable: fiveHour.available,
    weeklyAvailable: weekly.available,
    plan,
    source: "claude-oauth",
    sampledAt: now.toISOString(),
    limitReached: (fiveHour.available && fiveHour.raw >= 100) || (weekly.available && weekly.raw >= 100),
  };
}
