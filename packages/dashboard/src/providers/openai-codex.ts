import type { ProviderUsage } from "../domain/types.ts";
import { formatFiveHourReset, formatWeeklyReset } from "./usage-format.ts";

const usageEndpoint = "https://chatgpt.com/backend-api/wham/usage";
const defaultTimezone = "America/Sao_Paulo";

export class OpenAIUsageError extends Error {}

type WindowPayload = {
  used_percent?: unknown;
  limit_window_seconds?: unknown;
  reset_after_seconds?: unknown;
  reset_at?: unknown;
};

export type OpenAIPlanUsage = ProviderUsage & {
  provider: "OpenAI";
  source: "openai-codex";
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

function windowKind(window: WindowPayload): "fiveHour" | "weekly" | null {
  const seconds = finiteNumber(window.limit_window_seconds);
  if (seconds === 18000) return "fiveHour";
  if (seconds === 604800) return "weekly";
  return null;
}

function resetAt(window: WindowPayload, now: Date): Date | null {
  const absolute = finiteNumber(window.reset_at);
  if (absolute !== null && absolute > 0) return new Date(absolute * 1000);
  const relative = finiteNumber(window.reset_after_seconds);
  if (relative !== null && relative >= 0) return new Date(now.getTime() + relative * 1000);
  return null;
}

function formatFiveHour(window: WindowPayload, now: Date, timezone: string) {
  const at = resetAt(window, now);
  return at ? formatFiveHourReset(at, timezone) : "SEM PREVISÃO";
}
function formatWeekly(window: WindowPayload, now: Date, timezone: string) {
  const at = resetAt(window, now);
  return at ? formatWeeklyReset(at, timezone) : "SEM PREVISÃO";
}

// The ChatGPT plan quota endpoint is used by the official Codex client. It is
// intentionally server-side only: access tokens must never reach the browser,
// Kindle or generated slides.
export async function fetchOpenAIPlanUsage(
  credentials: { accessToken: string; accountId: string },
  options: { signal?: AbortSignal; now?: Date; timezone?: string; request?: typeof fetch } = {},
): Promise<OpenAIPlanUsage> {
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
        "ChatGPT-Account-Id": credentials.accountId,
        "User-Agent": "codex-cli",
      },
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new OpenAIUsageError("OpenAI plan usage provider unreachable", { cause: error });
  }
  if (response.status === 401 || response.status === 403) throw new OpenAIUsageError("OpenAI plan usage credential rejected");
  if (!response.ok) throw new OpenAIUsageError(`OpenAI plan usage provider answered ${response.status}`);

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new OpenAIUsageError("Malformed OpenAI plan usage payload");
  }
  if (!isRecord(payload)) throw new OpenAIUsageError("Malformed OpenAI plan usage payload");
  const rateLimit = payload.rate_limit;
  if (!isRecord(rateLimit)) throw new OpenAIUsageError("Missing OpenAI plan rate limit");
  const primary = isRecord(rateLimit.primary_window) ? rateLimit.primary_window as WindowPayload : null;
  const secondary = isRecord(rateLimit.secondary_window) ? rateLimit.secondary_window as WindowPayload : null;
  if (!primary && !secondary) throw new OpenAIUsageError("Missing OpenAI plan usage windows");

  // Classify by declared duration first. Some plans return only a weekly window
  // in the primary slot, so slot position alone is not trustworthy.
  const primaryKind = primary ? windowKind(primary) : null;
  const secondaryKind = secondary ? windowKind(secondary) : null;
  let fiveHour = primaryKind === "fiveHour" ? primary : secondaryKind === "fiveHour" ? secondary : null;
  let weekly = primaryKind === "weekly" ? primary : secondaryKind === "weekly" ? secondary : null;
  if (!fiveHour && !weekly) {
    // Older payloads omitted durations entirely; preserve their slot mapping.
    fiveHour = primary;
    weekly = secondary;
  } else {
    // Duration-less windows fill only the slot their position suggests.
    if (!fiveHour) fiveHour = primaryKind === null && primary && primary !== weekly ? primary
      : secondaryKind === null && secondary && secondary !== weekly ? secondary : null;
    if (!weekly) weekly = primaryKind === null && primary && primary !== fiveHour ? primary
      : secondaryKind === null && secondary && secondary !== fiveHour ? secondary : null;
  }
  if (!fiveHour && !weekly) throw new OpenAIUsageError("Unrecognized OpenAI plan usage windows");

  const percent = (window: WindowPayload | null) => {
    if (!window) return { value: 0, available: false };
    const raw = finiteNumber(window.used_percent);
    if (raw === null) return { value: 0, available: false };
    return { value: Math.round(Math.max(0, Math.min(100, raw))), available: true };
  };
  const fiveHourPercent = percent(fiveHour);
  const weeklyPercent = percent(weekly);
  if (!fiveHourPercent.available && !weeklyPercent.available) {
    throw new OpenAIUsageError("OpenAI plan usage has no readable percentages");
  }
  const plan = typeof payload.plan_type === "string" && payload.plan_type.trim()
    ? payload.plan_type.trim().toUpperCase()
    : "CODEX";

  return {
    provider: "OpenAI",
    fiveHourUsedPercent: fiveHourPercent.value,
    weeklyUsedPercent: weeklyPercent.value,
    fiveHourReset: fiveHour ? formatFiveHour(fiveHour, now, timezone) : "SEM PREVISÃO",
    weeklyReset: weekly ? formatWeekly(weekly, now, timezone) : "SEM PREVISÃO",
    fiveHourAvailable: fiveHourPercent.available,
    weeklyAvailable: weeklyPercent.available,
    plan,
    source: "openai-codex",
    sampledAt: now.toISOString(),
    limitReached: rateLimit.limit_reached === true || rateLimit.allowed === false,
  };
}
