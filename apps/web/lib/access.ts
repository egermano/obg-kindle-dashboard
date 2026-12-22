import { timingSafeEqual } from "node:crypto";

export const privateHeaders = { "Cache-Control": "private, no-store", Vary: "X-API-Key" };
export function dashboardId() { return process.env.OBG_KD_DASHBOARD_ID ?? "default"; }

// TextEncoder instead of Buffer: the native Azion runtime has no Buffer global,
// and this guard is shared by the Web routes and the native State Function.
const encoder = new TextEncoder();

// All API data routes are private; the studio HTML/assets are public.
export function authorizeApi(request: Request, expected = process.env.OBG_KD_API_KEY, configurationName: "OBG_KD_API_KEY" | "OBG_KD_DO_API_KEY" = "OBG_KD_API_KEY"): Response | null {
  if (!expected) return Response.json({ error: `Configure ${configurationName} before using the API` }, { status: 503, headers: privateHeaders });
  const actual = encoder.encode(request.headers.get("x-api-key") ?? "");
  const secret = encoder.encode(expected);
  if (actual.length !== secret.length || !timingSafeEqual(actual, secret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401, headers: privateHeaders });
  }
  return null;
}
