import type { ProviderUsage } from "../domain/types.ts";
import { formatFiveHourReset, formatWeeklyReset } from "./usage-format.ts";

const usageEndpoint = "https://api.z.ai/api/monitor/usage/quota/limit";
const defaultTimezone = "America/Sao_Paulo";

export class ZaiUsageError extends Error {}

type LimitPayload = {
  type?: unknown;
  unit?: unknown;
  number?: unknown;
  percentage?: unknown;
  usage?: unknown;
  currentValue?: unknown;
  remaining?: unknown;
  nextResetTime?: unknown;
};

export type ZaiPlanUsage = ProviderUsage & {
  provider: "z.ai";
  source: "zai-coding-plan";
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

// Both legacy TOKENS_LIMIT and newer credit-based plans use the same window
// positions. Identify by type/unit/number, never by array position: z.ai is
// free to reorder limits and omits the weekly entry on some plans.
function isCodingPlanLimit(limit: LimitPayload): boolean {
  return limit.type === "TOKENS_LIMIT" || limit.type === "CREDIT_LIMIT";
}
function isFiveHourWindow(limit: LimitPayload): boolean {
  return isCodingPlanLimit(limit) && finiteNumber(limit.unit) === 3 && finiteNumber(limit.number) === 5;
}
function isWeeklyWindow(limit: LimitPayload): boolean {
  return isCodingPlanLimit(limit) && finiteNumber(limit.unit) === 6 && finiteNumber(limit.number) === 1;
}

function usedPercent(limit: LimitPayload): number | null {
  const reported = finiteNumber(limit.percentage);
  if (reported !== null) return Math.round(Math.max(0, Math.min(100, reported)));

  // Older readings omit percentage but expose real counts. Never invent a
  // denominator: only a positive usage total can produce a percentage.
  const total = finiteNumber(limit.usage);
  if (total === null || total <= 0) return null;
  const current = finiteNumber(limit.currentValue);
  const remaining = finiteNumber(limit.remaining);
  let used = current;
  if (remaining !== null) {
    const fromRemaining = total - remaining;
    used = used === null ? fromRemaining : Math.max(fromRemaining, used);
  }
  if (used === null) return null;
  return Math.round(Math.max(0, Math.min(100, (Math.max(0, Math.min(total, used)) / total) * 100)));
}

function resetAt(limit: LimitPayload): Date | null {
  const raw = finiteNumber(limit.nextResetTime);
  if (raw === null || raw <= 0) return null;
  // The endpoint reports epoch milliseconds; accept seconds defensively.
  const at = new Date(raw < 100_000_000_000 ? raw * 1000 : raw);
  return Number.isNaN(at.getTime()) ? null : at;
}

function planName(payload: Record<string, unknown>, data: Record<string, unknown>): string {
  for (const source of [data, payload]) {
    for (const key of ["planName", "plan", "plan_type", "packageName", "level"]) {
      const value = source[key];
      if (typeof value === "string" && value.trim()) return value.trim().toUpperCase();
    }
  }
  return "GLM";
}

// The GLM Coding Plan quota endpoint is server-side only. Its API key must
// never reach the browser, Kindle, fixtures, logs or generated slides.
export async function fetchZaiPlanUsage(
  credentials: { apiKey: string },
  options: { signal?: AbortSignal; now?: Date; timezone?: string; request?: typeof fetch } = {},
): Promise<ZaiPlanUsage> {
  const now = options.now ?? new Date();
  const timezone = options.timezone ?? defaultTimezone;
  let response: Response;
  try {
    response = await (options.request ?? fetch)(usageEndpoint, {
      signal: options.signal,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "Accept-Language": "en-US,en",
        // The quota endpoint expects the raw key, not a Bearer token.
        Authorization: credentials.apiKey,
      },
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new ZaiUsageError("z.ai plan usage provider unreachable", { cause: error });
  }
  if (response.status === 401 || response.status === 403) throw new ZaiUsageError("z.ai plan usage credential rejected");
  if (!response.ok) throw new ZaiUsageError(`z.ai plan usage provider answered ${response.status}`);

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ZaiUsageError("Malformed z.ai plan usage payload");
  }
  if (!isRecord(payload)) throw new ZaiUsageError("Malformed z.ai plan usage payload");
  if (payload.success === false) throw new ZaiUsageError("z.ai plan usage has no active Coding Plan");
  if (typeof payload.code === "number" && payload.code !== 200) {
    throw new ZaiUsageError(`z.ai plan usage provider answered ${payload.code}`);
  }
  const data = isRecord(payload.data) ? payload.data : payload;
  if (!Array.isArray(data.limits)) throw new ZaiUsageError("Missing z.ai plan usage limits");

  const limits = data.limits.filter(isRecord) as LimitPayload[];
  const fiveHour = limits.find(isFiveHourWindow) ?? null;
  const weekly = limits.find(isWeeklyWindow) ?? null;
  if (!fiveHour && !weekly) throw new ZaiUsageError("Missing z.ai plan usage windows");

  const fiveHourPercent = fiveHour ? usedPercent(fiveHour) : null;
  const weeklyPercent = weekly ? usedPercent(weekly) : null;
  if (fiveHourPercent === null && weeklyPercent === null) {
    throw new ZaiUsageError("z.ai plan usage has no readable percentages");
  }

  const fiveHourReset = fiveHour ? resetAt(fiveHour) : null;
  const weeklyReset = weekly ? resetAt(weekly) : null;

  return {
    provider: "z.ai",
    fiveHourUsedPercent: fiveHourPercent ?? 0,
    weeklyUsedPercent: weeklyPercent ?? 0,
    fiveHourReset: fiveHourReset ? formatFiveHourReset(fiveHourReset, timezone) : "SEM PREVISÃO",
    weeklyReset: weeklyReset ? formatWeeklyReset(weeklyReset, timezone) : "SEM PREVISÃO",
    fiveHourAvailable: fiveHourPercent !== null,
    weeklyAvailable: weeklyPercent !== null,
    plan: planName(payload, data),
    source: "zai-coding-plan",
    sampledAt: now.toISOString(),
    limitReached: fiveHourPercent === 100 || weeklyPercent === 100,
  };
}
