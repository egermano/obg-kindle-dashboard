import type { DashboardData, PlaylistSlide, Server, SlideId } from "./domain/types";
import { mock } from "./fixtures/mock";
import { playlistFor } from "./playlist";
import { dashboardSettings } from "./settings";
import { SlideCanvas } from "./components";
import { slideRegistry } from "./slides/registry";

export function Slide({ id, data = mock, now = new Date(data.updatedAt), servers = data.servers, playlist = playlistFor(servers) }: {
  id: SlideId; data?: DashboardData; now?: Date; servers?: Server[]; playlist?: PlaylistSlide[];
}) {
  const index = playlist.findIndex((slide) => slide.id === id);
  const entry = playlist[index];
  if (!entry) throw new Error(`Unknown slide: ${id}`);
  const server = servers.find((server) => (server.serverId ?? server.name) === entry.serverId);
  const definition = slideRegistry[entry.kind];
  return <SlideCanvas label={definition.label} background={definition.background}
    sourceLabel={entry.kind === "weather" && data.weather.source === "open-meteo" ? "OPEN-METEO / CACHE 12H" : undefined}
    live={server?.source === "telemetry"} stale={server?.stale ?? false} index={index} total={playlist.length}>
    {definition.render({ entry, data, now, server, timezone: dashboardSettings.timezone })}
  </SlideCanvas>;
}
