import { DurableObject } from "azion:durable_objects";
import type { Env, Storage } from "./contracts.ts";
import { DashboardState } from "./state.ts";
import { handleStateRequest } from "./handler.ts";
import { authorizeApi, privateHeaders } from "../../web/lib/access.ts";
import { log, OperationError } from "./log.ts";

export class DashboardObject extends DurableObject {
  #state: DashboardState;
  #env: Env;
  constructor(ctx: { storage: Storage }, env: Env) {
    super(ctx, env);
    this.#state = new DashboardState(ctx.storage, env);
    this.#env = env;
  }
  async fetch(request: Request) { return handleStateRequest(request, this.#env, this.#state); }
  async alarm(info: { scheduledTime: number; retryCount: number; isRetry: boolean }) { return this.#state.alarm(info); }
}
type WorkerEnv = Env & { OBG_KD_STATE: { getByName(name: string): { fetch(request: Request): Promise<Response> } } };
export default {
  async fetch(request: Request, env: WorkerEnv) {
    const denied = authorizeApi(request, env.OBG_KD_DO_API_KEY ?? "", "OBG_KD_DO_API_KEY");
    if (denied) return denied;
    // No user-controlled object name: this Function owns one configured dashboard.
    try {
      return await env.OBG_KD_STATE.getByName(env.OBG_KD_DASHBOARD_ID ?? "default").fetch(request);
    } catch (error) {
      log("durable.dispatch.failed", { error: new OperationError("DURABLE_DISPATCH_FAILED", 503, true, error) });
      return Response.json({ error: "DURABLE_DISPATCH_FAILED" }, { status: 503, headers: privateHeaders });
    }
  },
};
