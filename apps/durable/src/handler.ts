import { authorizeApi, privateHeaders } from "../../web/lib/access.ts";
import { ValidationError } from "../../../packages/dashboard/src/telemetry.ts";
import type { Env } from "./contracts.ts";
import type { DashboardState } from "./state.ts";
import { log, OperationError } from "./log.ts";

export async function handleStateRequest(request: Request, env: Env, state: DashboardState): Promise<Response> {
  const denied = authorizeApi(request, env.OBG_KD_DO_API_KEY ?? "", "OBG_KD_DO_API_KEY");
  if (denied) return denied;
  const incomingId = request.headers.get("x-request-id");
  const requestId = incomingId && /^[a-f0-9-]{36}$/.test(incomingId) ? incomingId : crypto.randomUUID();
  const started = Date.now();
  log("state.request.started", { requestId });
  try {
    const path = new URL(request.url).pathname;
    let result: unknown;
    if (request.method === "GET" && path === "/snapshot") result = await state.snapshot();
    else if (request.method === "GET" && path === "/servers") result = await state.servers();
    else if (request.method === "POST" && path === "/oauth/disconnect") result = await state.disconnect(requestId);
    else if (request.method === "POST" && ["/telemetry", "/oauth/start", "/oauth/complete"].includes(path)) {
      if (!request.headers.get("content-type")?.includes("application/json")) throw new OperationError("JSON_REQUIRED", 415);
      const reader = request.body?.getReader();
      if (!reader) throw new OperationError("BODY_REQUIRED", 400);
      let size = 0;
      const chunks: Uint8Array[] = [];
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 65536) { await reader.cancel(); throw new OperationError("BODY_TOO_LARGE", 413); }
        chunks.push(value);
      }
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      const body = JSON.parse(new TextDecoder().decode(bytes));
      if (path === "/telemetry") result = { result: await state.telemetry(body) };
      else {
        if (typeof body?.browserSecret !== "string" || !/^[\w-]{43}$/.test(body.browserSecret)) throw new OperationError("INVALID_BROWSER_STATE", 400);
        if (path === "/oauth/start") result = await state.startOAuth(body.browserSecret);
        else {
          if (typeof body.state !== "string" || !/^[\w-]{43}$/.test(body.state) ||
              typeof body.code !== "string" || !body.code || body.code.length > 4096) throw new OperationError("INVALID_OAUTH_CALLBACK", 400);
          await state.completeOAuth(body.state, body.code, body.browserSecret, requestId);
          result = { connected: true };
        }
      }
    } else throw new OperationError("NOT_FOUND", 404);
    log("state.request.finished", { requestId, durationMs: Date.now() - started, status: 200 });
    return Response.json(result, { headers: { ...privateHeaders, "X-Request-Id": requestId } });
  } catch (error) {
    const status = error instanceof OperationError ? error.status : error instanceof ValidationError || error instanceof SyntaxError ? 400 : 503;
    log("state.request.failed", { requestId, durationMs: Date.now() - started, status, error });
    return Response.json({ error: error instanceof OperationError ? error.code : "STATE_OPERATION_FAILED", requestId },
      { status, headers: { ...privateHeaders, "X-Request-Id": requestId } });
  }
}
