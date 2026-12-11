import type { ReactNode } from "react";
import type { DashboardData, PlaylistSlide, Server } from "../domain/types";
import { slideCatalog, type SlideKind } from "../domain/slide-catalog";
import { WeatherSlide } from "./weather/weather-slide";
import { AgendaSlide } from "./agenda/agenda-slide";
import { ServerOverviewSlide } from "./servers/server-overview-slide";
import { StorageSlide } from "./storage/storage-slide";
import { UsageSlide } from "./usage/usage-slide";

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
  weather: { ...slideCatalog.weather, render: (ctx) => <WeatherSlide weather={ctx.data.weather} now={ctx.now} timezone={ctx.timezone} /> },
  agenda: { ...slideCatalog.agenda, render: (ctx) => <AgendaSlide events={ctx.data.agenda} dateLabel="QUINTA / 10 DEZEMBRO" /> },
  servers: { ...slideCatalog.servers, render: (ctx) => <ServerOverviewSlide server={requireServer(ctx)} timezone={ctx.timezone} /> },
  disks: { ...slideCatalog.disks, render: (ctx) => <StorageSlide server={requireServer(ctx)} page={ctx.entry.page ?? 0} /> },
  tokens: { ...slideCatalog.tokens, render: (ctx) => <UsageSlide providers={ctx.data.tokens} /> },
} satisfies Record<SlideKind, SlideDefinition>;
