import { authorizeApi } from "../../../../../lib/access";
import { stateRequest } from "../../../../../lib/durable";
import { oauthCookie, oauthHeaders, publicOrigin } from "../../../../../lib/calendar-oauth";
import { randomSecret } from "../../../../../../durable/src/secrets.ts";
import { log } from "../../../../../../durable/src/log.ts";

export async function POST(request: Request) {
  const denied = authorizeApi(request);
  if (denied) return denied;
  try {
    const origin = publicOrigin();
    if (request.headers.get("origin") !== origin.origin) return Response.json({ error: "Origin rejected" }, { status: 403, headers: oauthHeaders });
    const browserSecret = randomSecret();
    const result = await stateRequest<{ url: string }>("/oauth/start", { browserSecret });
    return Response.json(result, { headers: { ...oauthHeaders, "Set-Cookie": oauthCookie(browserSecret) } });
  } catch (error) {
    log("oauth.start.failed", { error });
    return Response.json({ error: "Não foi possível iniciar o OAuth. Confira a configuração do servidor." }, { status: 503, headers: oauthHeaders });
  }
}
