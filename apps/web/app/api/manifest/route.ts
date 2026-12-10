import { getManifest } from "@obg/dashboard";
import { repository } from "../../../lib/repository";
import { authorizeRead, dashboardId, privateHeaders } from "../../../lib/access";

export const runtime = "nodejs";
export async function GET(request: Request) {
  const denied = authorizeRead(request);
  if (denied) return denied;
  try {
    const servers = await repository().list(dashboardId());
    if (!process.env.DASHBOARD_READ_TOKEN && servers.some((server) => server.source === "telemetry")) throw new Error("Private data requires authentication");
    const manifest = getManifest(servers);
    if (new URL(request.url).searchParams.get("format") === "tsv") {
      const text = [
        `OBG-KINDLE\t1\t${manifest.width}\t${manifest.height}`,
        ...manifest.slides.map((slide) => `slide\t${slide.id}\t${slide.durationSeconds}\t${slide.image}`),
      ].join("\n") + "\n";
      return new Response(text, { headers: { ...privateHeaders, "Content-Type": "text/tab-separated-values; charset=utf-8" } });
    }
    return Response.json(manifest, { headers: privateHeaders });
  } catch {
    return Response.json({ error: "Manifest temporarily unavailable" }, { status: 503, headers: privateHeaders });
  }
}
