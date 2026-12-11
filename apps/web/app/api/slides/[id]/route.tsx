import { ImageResponse } from "next/og";
import { dashboard, playlistFor, mock } from "@obg/dashboard";
import { Slide } from "@obg/dashboard/slides";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { repository } from "../../../../lib/repository";
import { authorizeApi, dashboardId, privateHeaders } from "../../../../lib/access";
import { currentWeather, WeatherProviderError } from "../../../../lib/weather";

const fonts = Promise.all([
  readFile(join(process.cwd(), "public/fonts/Inter-Black.ttf")),
  readFile(join(process.cwd(), "public/fonts/NotoSans-Bold.ttf")),
  readFile(join(process.cwd(), "public/fonts/SpaceGrotesk-SemiBold.ttf")),
]);

export const runtime = "nodejs";
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = authorizeApi(request);
  if (denied) return denied;
  const { id } = await context.params;
  let servers;
  try {
    servers = await repository().list(dashboardId());
  } catch {
    return Response.json({ error: "Slides temporarily unavailable" }, { status: 503, headers: privateHeaders });
  }
  const playlist = playlistFor(servers);
  const slide = playlist.find((slide) => slide.id === id);
  if (!slide) return Response.json({ error: "Unknown slide" }, { status: 404, headers: privateHeaders });
  const [display, body, labels] = await fonts;
  const data = { ...mock, servers };
  if (slide.kind === "weather") {
    try {
      const weather = await currentWeather();
      if (weather.source === "open-meteo") data.weather = weather;
    } catch (error) {
      if (!(error instanceof WeatherProviderError)) throw error;
      console.warn("Weather unavailable; rendering fixture weather");
    }
  }
  const now = slide.kind === "weather" ? new Date() : new Date(mock.updatedAt);
  return new ImageResponse(<Slide id={slide.id} data={data} servers={servers} playlist={playlist} now={now} />, {
    width: dashboard.width,
    height: dashboard.height,
    fonts: [
      { name: "Inter", data: display, weight: 900, style: "normal" },
      { name: "OBG", data: body, weight: 700, style: "normal" },
      { name: "Space Grotesk", data: labels, weight: 600, style: "normal" },
    ],
    headers: { ...privateHeaders, "X-Dashboard-Mode": slide.kind === "weather" && data.weather.source === "open-meteo" ? "open-meteo" : slide.serverId && servers.some((server) => server.serverId === slide.serverId && server.source === "telemetry") ? "telemetry" : "mock" },
  });
}
