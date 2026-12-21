import type { Snapshot } from "../../durable/src/contracts.ts";
import { log, OperationError } from "../../durable/src/log.ts";
import { todayEvents, agendaDay } from "../../../packages/dashboard/src/domain/agenda.ts";
import type { DashboardData } from "@obg/dashboard/types";

export async function stateRequest<T>(path: string, body?: unknown, requestId = crypto.randomUUID()): Promise<T> {
  const base = process.env.OBG_KD_DO_URL;
  const key = process.env.OBG_KD_DO_API_KEY;
  if (!base || !key) throw new OperationError("DURABLE_OBJECT_NOT_CONFIGURED");
  const url = new URL(base);
  if ((url.protocol !== "https:" && !(url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname))) ||
      url.username || url.password || url.search || url.hash) throw new OperationError("INVALID_DURABLE_OBJECT_URL");
  url.pathname = path;
  const started = Date.now();
  log("durable.request.started", { requestId, stage: path });
  try {
    const response = await fetch(url, {
      method: body === undefined ? "GET" : "POST",
      headers: { "X-API-Key": key, "X-Request-Id": requestId, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(path === "/oauth/complete" ? 25000 : 12000),
    });
    if (!response.ok) {
      // The service returns allowlisted error codes, never provider response bodies.
      const result = await response.json().catch(() => null);
      const code = typeof result?.error === "string" && /^[A-Z0-9_]{1,80}$/.test(result.error)
        ? result.error : "DURABLE_OBJECT_UNAVAILABLE";
      throw new OperationError(code, response.status);
    }
    const result = await response.json() as T;
    log("durable.request.finished", { requestId, durationMs: Date.now() - started, stage: path, status: response.status });
    return result;
  } catch (error) {
    log("durable.request.failed", { requestId, durationMs: Date.now() - started, stage: path, error });
    throw error;
  }
}
export const snapshot = (requestId?: string) => stateRequest<Snapshot>("/snapshot", undefined, requestId);

export function applySnapshot(data: DashboardData, state: Snapshot | null, now = new Date()) {
  data.agenda = state?.agenda.data?.day === agendaDay(now) ? todayEvents(state.agenda.data.events, now) : [];
  const stale = (date?: string) => !date || now.getTime() - Date.parse(date) >= 600_000;
  data.agendaStatus = {
    source: "google-calendar", day: agendaDay(now), updatedAt: state?.agenda.updatedAt,
    stale: stale(state?.agenda.updatedAt) || !!state?.agenda.error, partial: state?.agenda.partial,
    message: !state ? "AGENDA TEMPORARIAMENTE INDISPONÍVEL"
      : state.connection.needsAuthorization ? "RECONECTE SUA CONTA GOOGLE"
      : !state.connection.connected ? "CONECTE O GOOGLE CALENDAR"
      : state.agenda.error ? "FALHA NA ATUALIZAÇÃO / ÚLTIMOS DADOS"
      : !state.agenda.data || state.agenda.data.day !== agendaDay(now) ? "AGUARDANDO SINCRONIZAÇÃO DE HOJE"
      : state.agenda.partial ? "ATUALIZAÇÃO PARCIAL / ALGUMAS AGENDAS FALHARAM" : undefined,
  };
  if (state?.weather.data) data.weather = state.weather.data;
  data.weatherStatus = {
    available: !!state?.weather.data, updatedAt: state?.weather.updatedAt,
    stale: stale(state?.weather.updatedAt) || !!state?.weather.error,
    message: !state ? "CLIMA TEMPORARIAMENTE INDISPONÍVEL"
      : !state.weather.data ? "AGUARDANDO DADOS DE CLIMA"
      : state.weather.error || stale(state.weather.updatedAt) ? "CLIMA DESATUALIZADO / ÚLTIMOS DADOS" : undefined,
  };
}
