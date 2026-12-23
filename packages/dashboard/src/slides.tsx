import type { DashboardData, PlaylistSlide, Server, SlideId } from "./domain/types";
import { mock } from "./fixtures/mock";
import { playlistFor } from "./playlist";
import { dashboardSettings } from "./settings";
import { SlideCanvas } from "./components";
import { slideRegistry } from "./slides/registry";
import { agendaPages } from "./domain/agenda";

export function Slide({ id, data = mock, now = new Date(data.updatedAt), servers = data.servers, playlist = playlistFor(servers), standalone = false }: {
  id: SlideId; data?: DashboardData; now?: Date; servers?: Server[]; playlist?: PlaylistSlide[]; standalone?: boolean;
}) {
  const index = playlist.findIndex((slide) => slide.id === id);
  const entry = playlist[index];
  if (!entry) throw new Error(`Unknown slide: ${id}`);
  const server = servers.find((server) => (server.serverId ?? server.name) === entry.serverId);
  const definition = slideRegistry[entry.kind];
  const usageNames = entry.kind !== "tokens" ? [] : [...new Set(data.tokens.flatMap((provider) =>
    provider.source === "openai-codex" ? ["OPENAI"]
      : provider.source === "zai-coding-plan" ? ["Z.AI"]
      : provider.source === "claude-oauth" ? ["CLAUDE"] : []))];
  const usageLabel = usageNames.length <= 2 ? usageNames.join(" + ") : `${usageNames.length} PROVEDORES`;
  return <SlideCanvas label={definition.label} background={definition.background}
    positionLabel={standalone ? entry.kind === "agenda" ? `${(entry.page ?? 0) + 1} / ${agendaPages(data.agenda).length}` : definition.label : undefined}
    sourceLabel={entry.kind === "weather" && data.weatherStatus ? data.weatherStatus.available ? `DO / CLIMA${data.weatherStatus.stale ? " DESATUALIZADO" : " / 10 MIN"}` : "DO / SEM DADOS"
      : entry.kind === "agenda" && data.agendaStatus ? "GOOGLE CALENDAR / DO"
      : entry.kind === "servers" && !server ? "DO / TELEMETRIA"
      : usageLabel ? `${usageLabel} / DIRETO` : undefined}
    live={server?.source === "telemetry"} stale={server?.stale ?? false} index={index} total={playlist.length}>
    {definition.render({ entry, data, now, server, timezone: dashboardSettings.timezone })}
  </SlideCanvas>;
}
