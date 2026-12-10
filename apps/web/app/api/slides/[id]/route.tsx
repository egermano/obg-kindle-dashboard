import { ImageResponse } from "next/og";
import { dashboard, playlistFor, mock } from "@obg/dashboard";
import { Slide } from "@obg/dashboard/slides";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { repository } from "../../../../lib/repository";
import { authorizeRead, dashboardId, privateHeaders } from "../../../../lib/access";

const fonts = Promise.all([
  readFile(join(process.cwd(), "assets/fonts/Inter-Black.ttf")),
  readFile(join(process.cwd(), "assets/fonts/NotoSans-Bold.ttf")),
  readFile(join(process.cwd(), "assets/fonts/SpaceGrotesk-SemiBold.ttf")),
]);

export const runtime = "nodejs";
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = authorizeRead(request);
  if (denied) return denied;
  const { id } = await context.params;
  let servers;
  try {
    servers = await repository().list(dashboardId());
    if (!process.env.DASHBOARD_READ_TOKEN && servers.some((server) => server.source === "telemetry")) throw new Error("Private data requires authentication");
  } catch {
    return Response.json({ error: "Slides temporarily unavailable" }, { status: 503, headers: privateHeaders });
  }
  const playlist = playlistFor(servers);
  const slide = playlist.find((slide) => slide.id === id);
  if (!slide) return Response.json({ error: "Unknown slide" }, { status: 404, headers: privateHeaders });
  const [display, body, labels] = await fonts;
  return new ImageResponse(<Slide id={slide.id} servers={servers} playlist={playlist} now={new Date(mock.updatedAt)} />, {
    width: dashboard.width,
    height: dashboard.height,
    fonts: [
      { name: "Inter", data: display, weight: 900, style: "normal" },
      { name: "OBG", data: body, weight: 700, style: "normal" },
      { name: "Space Grotesk", data: labels, weight: 600, style: "normal" },
    ],
    headers: { ...privateHeaders, "X-Dashboard-Mode": slide.serverId && servers.some((server) => server.serverId === slide.serverId && server.source === "telemetry") ? "telemetry" : "mock" },
  });
}
