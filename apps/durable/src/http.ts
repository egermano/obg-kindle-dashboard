import { log, OperationError } from "./log.ts";

// Bodies, request headers and full URLs never enter diagnostics.
export async function providerRequest(
  url: string | URL, init: RequestInit, provider: string, runId: string, retry = true, accepted: number[] = [],
): Promise<Response> {
  const code = provider.toUpperCase().replace(/[^A-Z0-9]/g, "_");
  for (let attempt = 1; attempt <= (retry ? 3 : 1); attempt++) {
    const started = Date.now();
    log("provider.request.started", { provider, runId, attempt });
    try {
      const response = await fetch(url, {
        ...init, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
      });
      log("provider.request.finished", { provider, runId, attempt, status: response.status, durationMs: Date.now() - started });
      if (response.ok || accepted.includes(response.status)) return response;
      const retryable = response.status === 429 || response.status >= 500;
      if (retry && retryable && attempt < 3) {
        const header = response.headers.get("retry-after");
        const seconds = header && /^\d+$/.test(header) ? Number(header) : NaN;
        const date = header ? Date.parse(header) : NaN;
        const wait = Number.isFinite(seconds) ? seconds * 1000 : Number.isFinite(date) ? date - Date.now() : 250 * 2 ** attempt;
        // Long Retry-After is deferred to the next 10-minute cycle.
        if (wait > 5000) throw new OperationError(`${code}_RATE_LIMITED`, 503, true);
        await response.body?.cancel();
        await new Promise((resolve) => setTimeout(resolve, Math.max(0, wait)));
        continue;
      }
      throw new OperationError(
        `${code}_HTTP_${response.status}`,
        response.status === 401 ? 401 : response.status === 403 ? 403 : 503, retryable,
      );
    } catch (error) {
      log("provider.request.failed", { provider, runId, attempt, durationMs: Date.now() - started, error });
      if (error instanceof OperationError || !retry || attempt === 3) {
        throw error instanceof OperationError ? error : new OperationError(`${code}_UNREACHABLE`, 503, true, error);
      }
      await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
    }
  }
  throw new OperationError("PROVIDER_UNAVAILABLE");
}
export async function jsonResponse(response: Response): Promise<Record<string, unknown>> {
  try {
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error();
    return data as Record<string, unknown>;
  } catch (error) {
    throw new OperationError("PROVIDER_INVALID_JSON", 503, false, error);
  }
}
