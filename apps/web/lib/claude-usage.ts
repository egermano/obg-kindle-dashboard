import {
  fetchClaudePlanUsage,
  ClaudeUsageError,
  type ClaudePlanUsage,
} from "@obg/dashboard/claude-usage";
import { providerRequest } from "../../durable/src/http.ts";
import { log } from "../../durable/src/log.ts";

export { ClaudeUsageError };

function env(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export function claudeUsageConfigured(): boolean {
  if (env("OBG_KD_CLAUDE_ENABLED") === "false") return false;
  return Boolean(env("OBG_KD_CLAUDE_ACCESS_TOKEN"));
}

async function fetchCurrentClaudeUsage(runId: string): Promise<ClaudePlanUsage> {
  const accessToken = env("OBG_KD_CLAUDE_ACCESS_TOKEN");
  if (!accessToken) throw new ClaudeUsageError("Claude plan usage is not configured");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const result = await fetchClaudePlanUsage(
      { accessToken, plan: env("OBG_KD_CLAUDE_PLAN") },
      { signal: controller.signal,
        request: (url, init) => providerRequest(url as string | URL, init ?? {}, "claude-usage", runId, false) },
    );
    log("tokens.validated", { runId, provider: "claude-usage" });
    return result;
  } catch (error) {
    if ((error as Error).name === "AbortError") throw new ClaudeUsageError("Claude plan usage timed out");
    if (error instanceof ClaudeUsageError) throw error;
    throw new ClaudeUsageError("Claude plan usage unavailable");
  } finally {
    clearTimeout(timeout);
  }
}

export async function currentClaudeUsage(runId = crypto.randomUUID()): Promise<ClaudePlanUsage | null> {
  if (!claudeUsageConfigured()) return null;
  return fetchCurrentClaudeUsage(runId);
}
