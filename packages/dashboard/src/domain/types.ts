import type { SlideKind } from "./slide-catalog.ts";

export type SlideId = "weather" | "agenda" | `agenda-${number}` | "tokens" | "servers" | "disks" | `servers-${string}` | `disks-${string}-${number}`;
export type Disk = { path: string; totalGB: number; usedGB: number };
export type Server = {
  serverId?: string; name: string; role: string; status: string; cpu: number;
  cpuHistory: number[]; memoryUsedGB: number; memoryTotalGB: number;
  networkUpMBps: number; networkDownMBps: number; disks: Disk[];
  sampledAt?: string; receivedAt?: string; stale?: boolean; source?: "mock" | "telemetry";
};
export type PlaylistSlide = {
  id: SlideId; title: string; durationSeconds: number; kind: SlideKind;
  serverName?: string; serverId?: string; page?: number;
};
export type WeatherData = {
  city: string; temperature: number; condition: string; low: number; high: number;
  humidity: number; rain: number; forecast: { day: string; low: number; high: number }[];
  sampledAt?: string; source?: "mock" | "open-meteo";
};
export type Appointment = {
  time: string; title: string; detail: string;
  id?: string; calendarId?: string; calendarName?: string;
  start?: string; end?: string; allDay?: boolean; stale?: boolean;
};
export type AgendaStatus = {
  day?: string; updatedAt?: string; stale?: boolean; partial?: boolean;
  message?: string; source?: "google-calendar";
};
export type ProviderUsage = {
  provider: string; fiveHourUsedPercent: number; weeklyUsedPercent: number;
  fiveHourReset: string; weeklyReset: string;
  fiveHourAvailable?: boolean; weeklyAvailable?: boolean;
  plan?: string; source?: "mock" | "openai-codex" | "zai-coding-plan" | "claude-oauth";
  sampledAt?: string; limitReached?: boolean;
};
export type DashboardData = {
  updatedAt: string; weather: WeatherData; agenda: Appointment[];
  servers: Server[]; tokens: ProviderUsage[];
  agendaStatus?: AgendaStatus;
  weatherStatus?: { message?: string; updatedAt?: string; stale?: boolean; available?: boolean };
  serverMessage?: string;
};
