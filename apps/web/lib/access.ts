import { timingSafeEqual } from "node:crypto";

export const privateHeaders = { "Cache-Control": "private, no-store", Vary: "Authorization" };
export function dashboardId() { return process.env.DASHBOARD_ID ?? "default"; }
function matches(actual: string, expected: string) {
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
function bearer(request: Request) { return request.headers.get("authorization")?.replace(/^Bearer /, "") ?? ""; }

export function authorizeRead(request: Request): Response | null {
  const token = process.env.DASHBOARD_READ_TOKEN;
  if (token && !matches(bearer(request), token)) return Response.json({ error: "Unauthorized" }, { status: 401, headers: privateHeaders });
  return null;
}

export function authorizeWrite(request: Request): { error?: Response; serverId?: string } {
  // Never accept private telemetry while the image/manifest endpoints are public.
  if (!process.env.DASHBOARD_READ_TOKEN) return { error: Response.json({ error: "Configure a read token before enabling ingestion" }, { status: 503, headers: privateHeaders }) };
  const actual = bearer(request);
  if (process.env.TELEMETRY_WRITE_TOKEN && matches(actual, process.env.TELEMETRY_WRITE_TOKEN)) return {};
  // Optional sender-specific keys, bound to one stable serverId.
  const senders: { token: string; serverId: string }[] = JSON.parse(process.env.TELEMETRY_SENDERS ?? "[]");
  const sender = senders.find((sender) => typeof sender.token === "string" && typeof sender.serverId === "string" && matches(actual, sender.token));
  if (sender) return { serverId: sender.serverId };
  return { error: Response.json({ error: "Unauthorized" }, { status: 401, headers: privateHeaders }) };
}
