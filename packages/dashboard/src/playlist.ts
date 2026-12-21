import { diskPages } from "./domain/format.ts";
import type { Appointment, PlaylistSlide, Server, SlideId } from "./domain/types.ts";
import { agendaPages } from "./domain/agenda.ts";
import { slideCatalog } from "./domain/slide-catalog.ts";
import { dashboardSettings } from "./settings.ts";
import { mock } from "./fixtures/mock.ts";

export function serverPlaylist(servers: readonly Server[]): PlaylistSlide[] {
  return servers.flatMap((server) => [
    {
      id: `servers-${server.serverId ?? server.name}`, kind: "servers",
      serverId: server.serverId ?? server.name, serverName: server.name,
      title: `${server.name} / visão geral`, durationSeconds: slideCatalog.servers.durationSeconds,
    } as PlaylistSlide,
    ...diskPages(server.disks).map((_, page): PlaylistSlide => ({
      id: `disks-${server.serverId ?? server.name}-${page + 1}`,
      kind: "disks", serverId: server.serverId ?? server.name, serverName: server.name, page,
      title: `${server.name} / discos${server.disks.length > 8 ? ` · ${page + 1}` : ""}`,
      durationSeconds: slideCatalog.disks.durationSeconds,
    })),
  ]);
}
export function playlistFor(servers: readonly Server[], agenda: readonly Appointment[] = []): PlaylistSlide[] {
  return [
    { id: "weather", kind: "weather", title: "Hora & clima", durationSeconds: slideCatalog.weather.durationSeconds },
    ...agendaPages(agenda).map((_, page): PlaylistSlide => ({
      id: page === 0 ? "agenda" : `agenda-${page + 1}`, kind: "agenda", page,
      title: `Agenda${agendaPages(agenda).length > 1 ? ` / ${page + 1}` : ""}`,
      durationSeconds: slideCatalog.agenda.durationSeconds,
    })),
    ...(servers.length ? serverPlaylist(servers) : [{
      id: "servers" as const, kind: "servers" as const, title: "Aguardando telemetria",
      durationSeconds: slideCatalog.servers.durationSeconds,
    }]),
    { id: "tokens", kind: "tokens", title: "Limites de uso", durationSeconds: slideCatalog.tokens.durationSeconds },
  ];
}
export const dashboard = { ...dashboardSettings, playlist: playlistFor(mock.servers) };
export const slideIds = dashboard.playlist.map((slide) => slide.id);
export function isSlideId(value: string): value is SlideId {
  return dashboard.playlist.some((slide) => slide.id === value);
}
export function getManifest(servers: readonly Server[] = mock.servers, now = new Date(), agenda: readonly Appointment[] = []) {
  return {
    version: 1,
    mode: servers.some((server) => server.source === "telemetry") ? "mixed" : "mock",
    generatedAt: now.toISOString(), refreshSeconds: 15,
    width: dashboardSettings.width, height: dashboardSettings.height,
    slides: playlistFor(servers, agenda).map((slide) => ({ ...slide, image: `/api/slides/${slide.id}` })),
  };
}
export type Manifest = ReturnType<typeof getManifest>;
