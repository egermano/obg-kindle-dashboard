import { authorizeApi } from "../../../../lib/access";
import { snapshot, stateRequest } from "../../../../lib/durable";
import { oauthHeaders, publicOrigin } from "../../../../lib/calendar-oauth";
import { log } from "../../../../../durable/src/log.ts";

export async function GET(request: Request) {
  const denied = authorizeApi(request);
  if (denied) return denied;
  try {
    const state = await snapshot();
    return Response.json({ ...state.connection, updatedAt: state.agenda.updatedAt,
      partial: !!state.agenda.partial, failedCalendars: state.agenda.failedCalendars ?? 0,
      stale: !state.agenda.updatedAt || Date.now() - Date.parse(state.agenda.updatedAt) >= 600_000,
      nextAlarm: state.nextAlarm }, { headers: oauthHeaders });
  } catch (error) {
    log("oauth.status.failed", { error });
    return Response.json({ error: "Estado da conexão indisponível." }, { status: 503, headers: oauthHeaders });
  }
}
export async function DELETE(request: Request) {
  const denied = authorizeApi(request);
  if (denied) return denied;
  try {
    if (request.headers.get("origin") !== publicOrigin().origin) return Response.json({ error: "Origin rejected" }, { status: 403, headers: oauthHeaders });
    return Response.json(await stateRequest("/oauth/disconnect", {}), { headers: oauthHeaders });
  } catch (error) {
    log("oauth.disconnect.failed", { error });
    return Response.json({ error: "Não foi possível desconectar." }, { status: 503, headers: oauthHeaders });
  }
}
