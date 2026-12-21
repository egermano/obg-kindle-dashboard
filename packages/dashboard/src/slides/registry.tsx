import type { ReactNode } from "react";
import type { DashboardData, PlaylistSlide, Server } from "../domain/types";
import { slideCatalog, type SlideKind } from "../domain/slide-catalog";
import { WeatherSlide } from "./weather/weather-slide";
import { AgendaSlide } from "./agenda/agenda-slide";
import { ServerOverviewSlide } from "./servers/server-overview-slide";
import { StorageSlide } from "./storage/storage-slide";
import { UsageSlide } from "./usage/usage-slide";
import { DataMessage } from "../components/data-message";

export type SlideContext = {
  data: DashboardData; entry: PlaylistSlide; server?: Server; now: Date; timezone: string;
};
type SlideDefinition = { label: string; background: string; render: (context: SlideContext) => ReactNode };
function requireServer(context: SlideContext): Server {
  if (!context.server) throw new Error(`Missing host for slide ${context.entry.id}`);
  return context.server;
}
// Adding a SlideKind requires an explicit renderer here (checked by TypeScript).
export const slideRegistry = {
  weather: { ...slideCatalog.weather, render: (ctx) => ctx.data.weatherStatus?.available === false
    ? <DataMessage title="CLIMA INDISPONÍVEL." detail={ctx.data.weatherStatus.message ?? "Aguardando sincronização."} />
    : <WeatherSlide weather={ctx.data.weather} now={ctx.now} timezone={ctx.timezone} /> },
  agenda: { ...slideCatalog.agenda, render: (ctx) => <AgendaSlide events={ctx.data.agenda} page={ctx.entry.page}
    status={ctx.data.agendaStatus} dateLabel={new Intl.DateTimeFormat("pt-BR", { timeZone: ctx.timezone, day: "2-digit", month: "2-digit" }).format(ctx.now)} /> },
  servers: { ...slideCatalog.servers, render: (ctx) => ctx.server ? <ServerOverviewSlide server={ctx.server} timezone={ctx.timezone} />
    : <DataMessage title={ctx.data.serverMessage ? "TELEMETRIA INDISPONÍVEL." : "AGUARDANDO TELEMETRIA."}
      detail={ctx.data.serverMessage ?? "Nenhum servidor enviou dados para este dashboard."} /> },
  disks: { ...slideCatalog.disks, render: (ctx) => <StorageSlide server={requireServer(ctx)} page={ctx.entry.page ?? 0} /> },
  tokens: { ...slideCatalog.tokens, render: (ctx) => <UsageSlide providers={ctx.data.tokens} timezone={ctx.timezone} now={ctx.now} /> },
} satisfies Record<SlideKind, SlideDefinition>;
