export const privateHeaders = { "Cache-Control": "private, no-store", Vary: "X-API-Key" };
export function dashboardId() { return process.env.OBG_KD_DASHBOARD_ID ?? "default"; }

// Constant-time comparison without node:crypto: this guard is shared by Node
// routes and the edge-runtime slide route, where node:crypto is unavailable.
function timingSafeEqual(actual: Uint8Array, secret: Uint8Array): boolean {
  const length = Math.max(actual.length, secret.length);
  let difference = actual.length ^ secret.length;
  for (let index = 0; index < length; index++) {
    difference |= (actual[index] ?? 0) ^ (secret[index] ?? 0);
  }
  return difference === 0;
}

// All API data routes are private; the studio HTML/assets are public.
export function authorizeApi(request: Request, expected = process.env.OBG_KD_API_KEY, configurationName: "OBG_KD_API_KEY" | "OBG_KD_DO_API_KEY" = "OBG_KD_API_KEY"): Response | null {
  if (!expected) return Response.json({ error: `Configure ${configurationName} before using the API` }, { status: 503, headers: privateHeaders });
  const actual = new TextEncoder().encode(request.headers.get("x-api-key") ?? "");
  const secret = new TextEncoder().encode(expected);
  if (!timingSafeEqual(actual, secret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401, headers: privateHeaders });
  }
  return null;
}
