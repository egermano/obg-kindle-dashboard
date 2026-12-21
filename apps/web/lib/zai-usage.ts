import {
  fetchZaiPlanUsage,
  ZaiUsageError,
  type ZaiPlanUsage,
} from "@obg/dashboard/zai-usage";
import { providerRequest } from "../../durable/src/http.ts";
import { log } from "../../durable/src/log.ts";

export { ZaiUsageError };

function env(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export function zaiUsageConfigured(): boolean {
  if (env("OBG_KD_ZAI_ENABLED") === "false") return false;
  return Boolean(env("OBG_KD_ZAI_API_KEY"));
}

async function fetchCurrentZaiUsage(runId: string): Promise<ZaiPlanUsage> {
  const apiKey = env("OBG_KD_ZAI_API_KEY");
  if (!apiKey) throw new ZaiUsageError("z.ai plan usage is not configured");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const result = await fetchZaiPlanUsage({ apiKey }, { signal: controller.signal,
      request: (url, init) => providerRequest(url as string | URL, init ?? {}, "zai-usage", runId, false) });
    log("tokens.validated", { runId, provider: "zai-usage" });
    return result;
  } catch (error) {
    if ((error as Error).name === "AbortError") throw new ZaiUsageError("z.ai plan usage timed out");
    if (error instanceof ZaiUsageError) throw error;
    throw new ZaiUsageError("z.ai plan usage unavailable");
  } finally {
    clearTimeout(timeout);
  }
}

export async function currentZaiUsage(runId = crypto.randomUUID()): Promise<ZaiPlanUsage | null> {
  if (!zaiUsageConfigured()) return null;
  return fetchCurrentZaiUsage(runId);
}
