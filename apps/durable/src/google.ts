import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import type { Env, TokenSet, AgendaData } from "./contracts.ts";
import type { Appointment } from "../../../packages/dashboard/src/domain/types.ts";
import { dayWindow, todayEvents } from "../../../packages/dashboard/src/domain/agenda.ts";
import { providerRequest, jsonResponse } from "./http.ts";
import { log, OperationError } from "./log.ts";
import { digest } from "./secrets.ts";

export const GOOGLE_SCOPES = [
  "openid", "email",
  "https://www.googleapis.com/auth/calendar.events.readonly",
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
];
const jwks = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"), { timeoutDuration: 8000 });
export function googleConfig(env: Env) {
  const clientId = env.OBG_KD_GOOGLE_CLIENT_ID;
  const clientSecret = env.OBG_KD_GOOGLE_CLIENT_SECRET;
  const redirectUri = env.OBG_KD_GOOGLE_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) throw new OperationError("GOOGLE_NOT_CONFIGURED");
  const url = new URL(redirectUri);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) {
    throw new OperationError("GOOGLE_REDIRECT_REQUIRES_HTTPS");
  }
  const workspaceDomain = env.OBG_KD_GOOGLE_WORKSPACE_DOMAIN?.trim().toLowerCase() || undefined;
  return { clientId, clientSecret, redirectUri, workspaceDomain };
}
export function validateIdentity(payload: JWTPayload, nonce: string, workspaceDomain?: string) {
  const emailDomain = typeof payload.email === "string" && /^[^@\s]+@[^@\s]+$/.test(payload.email)
    ? payload.email.split("@")[1].toLowerCase() : undefined;
  if (payload.nonce !== nonce || payload.email_verified !== true || !emailDomain ||
      (workspaceDomain && (payload.hd !== workspaceDomain || emailDomain !== workspaceDomain)) ||
      typeof payload.sub !== "string" || !payload.sub) {
    throw new OperationError("GOOGLE_DOMAIN_OR_IDENTITY_REJECTED", 403);
  }
  return payload.sub;
}
export async function verifyIdentity(token: string, clientId: string, nonce: string, workspaceDomain?: string) {
  const { payload } = await jwtVerify(token, jwks, {
    algorithms: ["RS256"], issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: clientId, requiredClaims: ["exp", "iat", "sub", "nonce", "email", "email_verified"],
    maxTokenAge: "10 minutes",
  });
  if (payload.azp !== undefined && payload.azp !== clientId) throw new OperationError("GOOGLE_AUDIENCE_REJECTED", 403);
  return validateIdentity(payload, nonce, workspaceDomain);
}
export async function exchangeCode(env: Env, code: string, verifier: string, nonce: string, runId: string): Promise<TokenSet> {
  const { clientId, clientSecret, redirectUri, workspaceDomain } = googleConfig(env);
  const body = await jsonResponse(await providerRequest("https://oauth2.googleapis.com/token", {
    method: "POST", body: new URLSearchParams({
      client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri,
      grant_type: "authorization_code", code, code_verifier: verifier,
    }),
  }, "google-oauth", runId, false));
  if (typeof body.id_token !== "string" || typeof body.access_token !== "string" ||
      typeof body.refresh_token !== "string" || !body.refresh_token ||
      typeof body.expires_in !== "number" || body.expires_in <= 0) throw new OperationError("GOOGLE_INCOMPLETE_AUTHORIZATION", 403);
  const granted = typeof body.scope === "string" ? body.scope.split(" ") : [];
  if (!GOOGLE_SCOPES.slice(2).every((scope) => granted.includes(scope))) throw new OperationError("GOOGLE_REQUIRED_SCOPES_MISSING", 403);
  const subject = await verifyIdentity(body.id_token, clientId, nonce, workspaceDomain);
  return { subject, accessToken: body.access_token, refreshToken: body.refresh_token, expiresAt: Date.now() + body.expires_in * 1000 };
}
export async function refreshToken(env: Env, previous: TokenSet, runId: string): Promise<TokenSet> {
  const { clientId, clientSecret } = googleConfig(env);
  const response = await providerRequest("https://oauth2.googleapis.com/token", {
    method: "POST", body: new URLSearchParams({
      client_id: clientId, client_secret: clientSecret, grant_type: "refresh_token", refresh_token: previous.refreshToken,
    }),
  }, "google-refresh", runId, false, [400]);
  const body = await jsonResponse(response);
  if (body.error === "invalid_grant") throw new OperationError("GOOGLE_REAUTHORIZATION_REQUIRED", 401);
  if (!response.ok) throw new OperationError("GOOGLE_TOKEN_REFRESH_FAILED");
  if (typeof body.access_token !== "string" || typeof body.expires_in !== "number" || body.expires_in <= 0) {
    throw new OperationError("GOOGLE_INVALID_TOKEN_RESPONSE");
  }
  return { ...previous, accessToken: body.access_token, expiresAt: Date.now() + body.expires_in * 1000,
    refreshToken: typeof body.refresh_token === "string" ? body.refresh_token : previous.refreshToken };
}
type Calendar = { id: string; summary: string };
async function pages(url: URL, token: string, runId: string, deadline: number): Promise<Record<string, unknown>[]> {
  const items: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  do {
    if (Date.now() >= deadline) throw new OperationError("GOOGLE_SYNC_BUDGET_EXCEEDED");
    const body = await jsonResponse(await providerRequest(url, { headers: { Authorization: `Bearer ${token}` } }, "google-calendar", runId));
    if (!Array.isArray(body.items) || body.items.some((item) => !item || typeof item !== "object")) {
      throw new OperationError("GOOGLE_INVALID_LIST_RESPONSE");
    }
    items.push(...body.items);
    if (!body.nextPageToken) break;
    if (typeof body.nextPageToken !== "string" || seen.has(body.nextPageToken) || seen.size >= 1000) {
      throw new OperationError("GOOGLE_PAGINATION_INVALID");
    }
    seen.add(body.nextPageToken);
    url.searchParams.set("pageToken", body.nextPageToken);
  } while (true);
  return items;
}
function appointment(raw: Record<string, unknown>, calendar: Calendar): Appointment | null {
  if (raw.status === "cancelled") return null;
  const start = raw.start as { date?: string; dateTime?: string } | undefined;
  const end = raw.end as { date?: string; dateTime?: string } | undefined;
  const allDay = typeof start?.date === "string";
  const from = allDay ? start?.date : start?.dateTime;
  const to = allDay ? end?.date : end?.dateTime;
  if (typeof raw.id !== "string" || !from || !to ||
      (!allDay && (!/(?:Z|[+-]\d\d:\d\d)$/.test(from) || !/(?:Z|[+-]\d\d:\d\d)$/.test(to))) ||
      !Number.isFinite(Date.parse(from)) ||
      !Number.isFinite(Date.parse(to)) || Date.parse(to) <= Date.parse(from)) throw new OperationError("GOOGLE_INVALID_EVENT");
  const format = (value: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
  return {
    id: raw.id, calendarId: calendar.id, calendarName: calendar.summary.slice(0, 120),
    title: typeof raw.summary === "string" && raw.summary.trim() ? raw.summary.slice(0, 300) : "Ocupado",
    detail: calendar.summary.slice(0, 120), start: from, end: to, allDay,
    time: allDay ? "DIA TODO" : `${format(from)}–${format(to)}`,
  };
}
export async function fetchAgenda(
  accessToken: string, now: Date, runId: string,
  previous?: AgendaData,
): Promise<{ data: AgendaData; failed: number }> {
  const window = dayWindow(now);
  // Keep the whole cycle below the persisted five-minute execution lease even
  // on accounts with hundreds of calendars/pages and slow provider responses.
  const deadline = Date.now() + 240_000;
  const url = new URL("https://www.googleapis.com/calendar/v3/users/me/calendarList");
  url.search = new URLSearchParams({ minAccessRole: "reader", showHidden: "true", maxResults: "250" }).toString();
  const rawCalendars = await pages(url, accessToken, runId, deadline);
  const calendars = rawCalendars.map((raw): Calendar => {
    if (typeof raw.id !== "string" || typeof raw.summary !== "string") throw new OperationError("GOOGLE_INVALID_CALENDAR");
    return { id: raw.id, summary: typeof raw.summaryOverride === "string" ? raw.summaryOverride : raw.summary };
  });
  log("calendar.discovery.finished", { runId, count: calendars.length });
  let failed = 0;
  const events: Appointment[] = [];
  // Bound fan-out to avoid exhausting the runtime on accounts with many calendars.
  for (let index = 0; index < calendars.length; index += 4) {
    await Promise.all(calendars.slice(index, index + 4).map(async (calendar) => {
      const calendarRef = (await digest(calendar.id)).slice(0, 16);
      log("calendar.events.started", { runId, calendarRef });
      try {
        const endpoint = new URL(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendar.id)}/events`);
        endpoint.search = new URLSearchParams({
          timeMin: window.start, timeMax: window.end, singleEvents: "true", showDeleted: "false",
          orderBy: "startTime", timeZone: "America/Sao_Paulo", maxResults: "2500",
        }).toString();
        const raw = await pages(endpoint, accessToken, runId, deadline);
        const loaded = raw.map((item) => appointment(item, calendar)).filter((item): item is Appointment => item !== null);
        events.push(...loaded);
        log("calendar.events.validated", { runId, count: loaded.length, calendarRef });
      } catch (error) {
        if (error instanceof OperationError && error.status === 401) throw new OperationError("GOOGLE_REAUTHORIZATION_REQUIRED", 401);
        failed++;
        log("calendar.events.failed", { runId, calendarRef, error });
        // Retain this calendar's last valid events only for the current day.
        if (previous?.day === window.day) events.push(...previous.events.filter((event) => event.calendarId === calendar.id).map((event) => ({ ...event, stale: true })));
      }
    }));
  }
  if (calendars.length && failed === calendars.length) throw new OperationError("GOOGLE_ALL_CALENDARS_FAILED");
  return { data: { day: window.day, events: todayEvents(events, now) }, failed };
}
