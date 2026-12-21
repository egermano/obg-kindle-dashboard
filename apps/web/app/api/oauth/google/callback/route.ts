import { stateRequest } from "../../../../../lib/durable";
import { OAUTH_COOKIE, oauthCookie, oauthHeaders } from "../../../../../lib/calendar-oauth";
import { log } from "../../../../../../durable/src/log.ts";

// Explicit public API exception: Google cannot send X-API-Key. This endpoint
// ONLY consumes an expiring, single-use state bound to an HttpOnly browser cookie.
// It never returns data or credentials. Initiation requires authorizeApi.
export async function GET(request: Request) {
  let clearCookie: string;
  try { clearCookie = oauthCookie("", true); }
  catch (error) {
    log("oauth.callback.configuration.failed", { error });
    return Response.json({ error: "OAuth temporarily unavailable" }, { status: 503, headers: oauthHeaders });
  }
  let result = "failed";
  try {
    const url = new URL(request.url);
    const state = url.searchParams.get("state");
    const code = url.searchParams.get("code");
    const cookie = (request.headers.get("cookie") ?? "").split(";").map((part) => part.trim())
      .find((part) => part.startsWith(`${OAUTH_COOKIE}=`))?.slice(OAUTH_COOKIE.length + 1);
    if (!state || !/^[\w-]{43}$/.test(state) || !code || code.length > 4096 || !cookie || !/^[\w-]{43}$/.test(cookie)) {
      return new Response(null, { status: 303, headers: { ...oauthHeaders,
        Location: "/settings/calendar?oauth=failed", "Set-Cookie": clearCookie } });
    }
    await stateRequest("/oauth/complete", { state, code, browserSecret: cookie });
    result = "connected";
  } catch (error) {
    log("oauth.callback.failed", { error });
  }
  return new Response(null, { status: 303, headers: { ...oauthHeaders,
    Location: `/settings/calendar?oauth=${result}`, "Set-Cookie": clearCookie } });
}
