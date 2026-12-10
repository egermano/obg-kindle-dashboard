import { validateTelemetry, ValidationError } from "@obg/dashboard/telemetry";
import { authorizeWrite, dashboardId, privateHeaders } from "../../../lib/access";
import { repository } from "../../../lib/repository";

export const runtime = "nodejs";
export async function POST(request: Request) {
  const access = authorizeWrite(request);
  if (access.error) return access.error;
  if (!request.headers.get("content-type")?.includes("application/json")) return Response.json({ error: "Expected application/json" }, { status: 415, headers: privateHeaders });
  const limit = 64 * 1024;
  const reader = request.body?.getReader();
  if (!reader) return Response.json({ error: "Empty body" }, { status: 400, headers: privateHeaders });
  try {
    let size = 0;
    const chunks: Uint8Array[] = [];
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        return Response.json({ error: "Payload exceeds 64 KiB" }, { status: 413, headers: privateHeaders });
      }
      chunks.push(value);
    }
    const sample = validateTelemetry(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    if (access.serverId && access.serverId !== sample.serverId) return Response.json({ error: "Sender cannot write this serverId" }, { status: 403, headers: privateHeaders });
    const result = await repository().upsert(dashboardId(), sample);
    return Response.json({ serverId: sample.serverId, result }, { status: result === "created" ? 201 : 200, headers: privateHeaders });
  } catch (error) {
    if (error instanceof ValidationError || error instanceof SyntaxError) return Response.json({ error: error.message }, { status: 400, headers: privateHeaders });
    console.error("Telemetry repository operation failed");
    return Response.json({ error: "Telemetry temporarily unavailable" }, { status: 503, headers: privateHeaders });
  }
}
