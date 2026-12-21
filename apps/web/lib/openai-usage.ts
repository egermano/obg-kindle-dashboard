import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { providerRequest } from "../../durable/src/http.ts";
import { log } from "../../durable/src/log.ts";
import {
  fetchOpenAIPlanUsage,
  OpenAIUsageError,
  type OpenAIPlanUsage,
} from "@obg/dashboard/openai-usage";

export { OpenAIUsageError };

type Credentials = { accessToken: string; accountId: string };

function env(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

function authFilePath(): string | undefined {
  const path = env("OBG_KD_OPENAI_AUTH_FILE");
  if (!path) return undefined;
  return path.replace(/^~(?=$|\/)/, homedir());
}

export function openAIUsageConfigured(): boolean {
  if (env("OBG_KD_OPENAI_ENABLED") === "false") return false;
  if (env("OBG_KD_OPENAI_ACCESS_TOKEN") && env("OBG_KD_OPENAI_ACCOUNT_ID")) return true;
  return Boolean(authFilePath());
}

async function loadCredentials(): Promise<Credentials> {
  const accessToken = env("OBG_KD_OPENAI_ACCESS_TOKEN");
  const accountId = env("OBG_KD_OPENAI_ACCOUNT_ID");
  if (accessToken && accountId) return { accessToken, accountId };

  const path = authFilePath();
  if (!path) throw new OpenAIUsageError("OpenAI plan usage is not configured");

  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(/* turbopackIgnore: true */ path, "utf8"));
  } catch {
    throw new OpenAIUsageError("OpenAI auth file is unreadable");
  }
  const auth = parsed as { auth_mode?: unknown; tokens?: { access_token?: unknown; account_id?: unknown } };
  if (auth.auth_mode !== undefined && auth.auth_mode !== "chatgpt") {
    throw new OpenAIUsageError("OpenAI auth file is not a ChatGPT login");
  }
  const fileToken = auth.tokens?.access_token;
  const fileAccount = auth.tokens?.account_id;
  if (typeof fileToken !== "string" || !fileToken || typeof fileAccount !== "string" || !fileAccount) {
    throw new OpenAIUsageError("OpenAI auth file has no plan credentials");
  }
  return { accessToken: fileToken, accountId: fileAccount };
}

async function fetchCurrentOpenAIUsage(runId: string): Promise<OpenAIPlanUsage> {
  const credentials = await loadCredentials();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const result = await fetchOpenAIPlanUsage(credentials, { signal: controller.signal,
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
