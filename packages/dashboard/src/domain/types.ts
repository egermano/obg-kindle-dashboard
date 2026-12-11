import type { SlideKind } from "./slide-catalog.ts";

export type SlideId = "weather" | "agenda" | "tokens" | "servers" | "disks" | `servers-${string}` | `disks-${string}-${number}`;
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
export type Appointment = { time: string; title: string; detail: string };
export type ProviderUsage = {
  provider: string; fiveHourUsedPercent: number; weeklyUsedPercent: number;
  fiveHourReset: string; weeklyReset: string;
};
export type DashboardData = {
  updatedAt: string; weather: WeatherData; agenda: Appointment[];
  servers: Server[]; tokens: ProviderUsage[];
};
