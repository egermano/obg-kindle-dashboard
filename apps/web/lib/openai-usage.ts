import {
  fetchOpenAIPlanUsage,
  OpenAIUsageError,
  type OpenAIPlanUsage,
} from "@obg/dashboard/openai-usage";
import { providerRequest } from "../../durable/src/http.ts";
import { log } from "../../durable/src/log.ts";

export { OpenAIUsageError };

type Credentials = { accessToken: string; accountId: string };

function env(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

// No filesystem here: the slide route compiles for the serverless edge runtime.
// Credentials come from OBG_KD_OPENAI_ACCESS_TOKEN/OBG_KD_OPENAI_ACCOUNT_ID.
export function openAIUsageConfigured(): boolean {
  if (env("OBG_KD_OPENAI_ENABLED") === "false") return false;
  return Boolean(env("OBG_KD_OPENAI_ACCESS_TOKEN") && env("OBG_KD_OPENAI_ACCOUNT_ID"));
}

function loadCredentials(): Credentials {
  const accessToken = env("OBG_KD_OPENAI_ACCESS_TOKEN");
  const accountId = env("OBG_KD_OPENAI_ACCOUNT_ID");
  if (!accessToken || !accountId) throw new OpenAIUsageError("OpenAI plan usage is not configured");
  return { accessToken, accountId };
}

async function fetchCurrentOpenAIUsage(runId: string): Promise<OpenAIPlanUsage> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const result = await fetchOpenAIPlanUsage(loadCredentials(), { signal: controller.signal,
      request: (url, init) => providerRequest(url as string | URL, init ?? {}, "openai-usage", runId, false) });
    log("tokens.validated", { runId, provider: "openai-usage" });
    return result;
  } catch (error) {
    if ((error as Error).name === "AbortError") throw new OpenAIUsageError("OpenAI plan usage timed out");
    if (error instanceof OpenAIUsageError) throw error;
    throw new OpenAIUsageError("OpenAI plan usage unavailable");
  } finally {
    clearTimeout(timeout);
  }
}

export async function currentOpenAIUsage(runId = crypto.randomUUID()): Promise<OpenAIPlanUsage | null> {
  if (!openAIUsageConfigured()) return null;
  return fetchCurrentOpenAIUsage(runId);
}
