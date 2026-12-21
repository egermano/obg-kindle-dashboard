import type { Server } from "@obg/dashboard";
import type { Telemetry } from "@obg/dashboard/telemetry";
import { stateRequest } from "./durable.ts";

export interface TelemetryRepository {
  list(dashboardId: string, now?: Date): Promise<Server[]>;
  upsert(dashboardId: string, sample: Telemetry, now?: Date): Promise<"created" | "updated" | "ignored">;
}
// The configured Function owns the dashboard. No filesystem or bucket fallback.
export function repository(requestId?: string): TelemetryRepository {
  function checkDashboard(id: string) {
    if (id !== (process.env.OBG_KD_DASHBOARD_ID ?? "default")) throw new Error("Dashboard not configured");
  }
  return {
    async list(id) {
      checkDashboard(id);
      const servers = await stateRequest<Server[]>("/servers", undefined, requestId);
      if (!Array.isArray(servers)) throw new Error("Invalid state response");
      return servers;
    },
    async upsert(id, sample) {
      checkDashboard(id);
      return (await stateRequest<{ result: "created" | "updated" | "ignored" }>("/telemetry", sample, requestId)).result;
    },
  };
}
