import { getManifest, mock } from "@obg/dashboard";
import { repository } from "../../../lib/repository";
import { slideEnabled } from "../../../lib/slides";
import { authorizeApi, dashboardId, privateHeaders } from "../../../lib/access";
import { snapshot, applySnapshot } from "../../../lib/durable";
import { log } from "../../../../durable/src/log.ts";

export const runtime = "nodejs";
export async function GET(request: Request) {
  const denied = authorizeApi(request);
  if (denied) return denied;
  const requestId = crypto.randomUUID();
  const started = Date.now();
  log("manifest.request.started", { requestId });
  try {
    const [hosts, state] = await Promise.allSettled([repository(requestId).list(dashboardId()), snapshot(requestId)]);
    if (hosts.status === "rejected") log("manifest.telemetry.failed", { requestId, error: hosts.reason });
    if (state.status === "rejected") log("manifest.state.failed", { requestId, error: state.reason });
    const servers = hosts.status === "fulfilled" ? hosts.value : [];
    const data = { ...mock };
    applySnapshot(data, state.status === "fulfilled" ? state.value : null);
    const manifest = { ...getManifest(servers, new Date(), data.agenda), mode: "live",
      degraded: hosts.status === "rejected" || state.status === "rejected" };
    manifest.slides = manifest.slides.filter(slideEnabled());
    if (!manifest.slides.length) throw new Error("No active slides");
    log("manifest.request.finished", { requestId, durationMs: Date.now() - started, count: manifest.slides.length, failed: manifest.degraded ? 1 : 0 });
    if (new URL(request.url).searchParams.get("format") === "tsv") {
      const text = [
        `OBG-KINDLE\t1\t${manifest.width}\t${manifest.height}`,
        ...manifest.slides.map((slide) => `slide\t${slide.id}\t${slide.durationSeconds}\t${slide.image}`),
      ].join("\n") + "\n";
      return new Response(text, { headers: { ...privateHeaders, "Content-Type": "text/tab-separated-values; charset=utf-8" } });
    }
    return Response.json(manifest, { headers: privateHeaders });
  } catch (error) {
    log("manifest.request.failed", { requestId, durationMs: Date.now() - started, error });
    return Response.json({ error: "Manifest temporarily unavailable" }, { status: 503, headers: privateHeaders });
  }
}
