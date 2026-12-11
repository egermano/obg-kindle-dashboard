import { timingSafeEqual } from "node:crypto";

export const privateHeaders = { "Cache-Control": "private, no-store", Vary: "X-API-Key" };
export function dashboardId() { return process.env.OBG_KD_DASHBOARD_ID ?? "default"; }

// All API data routes are private; the studio HTML/assets are public.
export function authorizeApi(request: Request): Response | null {
  const expected = process.env.OBG_KD_API_KEY;
  if (!expected) return Response.json({ error: "Configure OBG_KD_API_KEY before using the API" }, { status: 503, headers: privateHeaders });
  const actual = Buffer.from(request.headers.get("x-api-key") ?? "");
  const secret = Buffer.from(expected);
  if (actual.length !== secret.length || !timingSafeEqual(actual, secret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401, headers: privateHeaders });
  }
  return null;
}
