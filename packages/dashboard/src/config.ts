export type SlideId = "weather" | "agenda" | "tokens" | "servers" | "disks" | `servers-${string}` | `disks-${string}-${number}`;
export type Disk = { path: string; totalGB: number; usedGB: number };
export function diskPages<T>(disks: readonly T[]): T[][] {
  const pages: T[][] = [];
  for (let i = 0; i < disks.length; i += 8) pages.push(disks.slice(i, i + 8));
  return pages;
}
export function usedPercent(disk: Disk): number {
  if (disk.totalGB <= 0) return 0;
  return Math.round(Math.max(0, Math.min(100, disk.usedGB / disk.totalGB * 100)));
}
export function formatCapacity(gb: number): string {
  return gb >= 1000 ? `${Number((gb / 1000).toFixed(2)).toLocaleString("pt-BR")} TB` : `${Number(gb.toFixed(1)).toLocaleString("pt-BR")} GB`;
}
export function pathLines(path: string, width = 19): string[] {
  const lines: string[] = [];
  let remaining = path;
  while (remaining.length > width) {
    const separator = remaining.lastIndexOf("/", width);
    const cut = separator >= width / 2 ? separator : width;
    lines.push(remaining.slice(0, cut));
    remaining = remaining.slice(cut);
  }
  if (remaining) lines.push(remaining);
  if (lines.length > 2) return [lines[0], `${lines[1].slice(0, width - 1)}…`];
  return lines;
}

export function isSlideId(value: string): value is SlideId {
  return dashboard.playlist.some((slide) => slide.id === value);
}

// All fixtures are intentionally fictional. No provider API is called.
export const mock = {
  updatedAt: "2026-12-10T12:41:00-03:00",
  weather: {
    city: "São Paulo",
    temperature: 24,
    condition: "Parcialmente nublado",
    low: 19,
    high: 27,
    humidity: 68,
    rain: 20,
    forecast: [
      { day: "SEX", low: 20, high: 28 },
      { day: "SÁB", low: 19, high: 26 },
      { day: "DOM", low: 18, high: 25 },
    ],
  },
  agenda: [
    { time: "09:00", title: "Planejamento da semana", detail: "Trabalho · 30 min" },
    { time: "14:00", title: "Revisão do homelab", detail: "Pessoal · 1 hora" },
    { time: "16:30", title: "Conversa com o time", detail: "Trabalho · 45 min" },
    { time: "19:00", title: "Tempo para aprender", detail: "Pessoal · 1 hora" },
  ],
  servers: [
    { name: "atlas", role: "Compute / Proxmox", status: "ONLINE", cpu: 23, cpuHistory: [12, 18, 15, 32, 27, 45, 19, 25, 38, 28, 17, 23], memoryUsedGB: 34.6, memoryTotalGB: 64, networkUpMBps: 2.4, networkDownMBps: 18,
      disks: [
        { path: "/", totalGB: 128, usedGB: 42 },
        { path: "/mnt/data", totalGB: 4000, usedGB: 3120 },
        { path: "/mnt/backups", totalGB: 4000, usedGB: 3680 },
        { path: "/mnt/media", totalGB: 8000, usedGB: 4960 },
        { path: "/mnt/vm", totalGB: 2000, usedGB: 880 },
        { path: "/mnt/containers", totalGB: 1000, usedGB: 310 },
        { path: "/mnt/archive", totalGB: 8000, usedGB: 7200 },
        { path: "/mnt/fast-cache/nvme", totalGB: 2000, usedGB: 240 },
      ] },
    { name: "orion", role: "Storage / NAS", status: "ONLINE", cpu: 8, cpuHistory: [3, 4, 9, 12, 6, 4, 7, 11, 5, 6, 9, 8], memoryUsedGB: 13.4, memoryTotalGB: 32, networkUpMBps: 24, networkDownMBps: 6.2,
      disks: [{ path: "/", totalGB: 256, usedGB: 64 }, { path: "/pool/data", totalGB: 16000, usedGB: 11200 }, { path: "/pool/snapshots", totalGB: 8000, usedGB: 2400 }] },
    { name: "vega", role: "Apps / containers", status: "ATENÇÃO", cpu: 81, cpuHistory: [22, 31, 42, 38, 51, 67, 58, 72, 65, 78, 90, 81], memoryUsedGB: 12.2, memoryTotalGB: 16, networkUpMBps: 0.8, networkDownMBps: 3.4,
      disks: [{ path: "/", totalGB: 256, usedGB: 168 }, { path: "/var/lib/containers", totalGB: 1000, usedGB: 930 }] },
  ],
  tokens: [
    { provider: "OpenAI", fiveHourUsedPercent: 68, weeklyUsedPercent: 42, fiveHourReset: "14:30", weeklyReset: "seg., 09:00" },
    { provider: "z.ai", fiveHourUsedPercent: 32, weeklyUsedPercent: 19, fiveHourReset: "16:00", weeklyReset: "ter., 12:00" },
  ],
};

export type Server = {
  serverId?: string; name: string; role: string; status: string; cpu: number;
  cpuHistory: number[]; memoryUsedGB: number; memoryTotalGB: number;
  networkUpMBps: number; networkDownMBps: number; disks: Disk[];
  sampledAt?: string; receivedAt?: string; stale?: boolean; source?: "mock" | "telemetry";
};
export type PlaylistSlide = { id: SlideId; title: string; durationSeconds: number; kind: "weather" | "agenda" | "tokens" | "servers" | "disks"; serverName?: string; serverId?: string; page?: number };

export function serverPlaylist(servers: readonly Server[]): PlaylistSlide[] {
  return servers.flatMap((server) => [
    { id: `servers-${server.serverId ?? server.name}`, kind: "servers", serverId: server.serverId ?? server.name, serverName: server.name, title: `${server.name} / visão geral`, durationSeconds: 30 } as PlaylistSlide,
    ...diskPages(server.disks).map((_, page): PlaylistSlide => ({
      id: `disks-${server.serverId ?? server.name}-${page + 1}`,
      kind: "disks", serverId: server.serverId ?? server.name, serverName: server.name, page,
      title: `${server.name} / discos${server.disks.length > 8 ? ` · ${page + 1}` : ""}`,
      durationSeconds: 30,
    })),
  ]);
}

export const dashboard = {
  name: "Germano / desk", timezone: "America/Sao_Paulo", width: 800, height: 600,
  playlist: [
    { id: "weather", kind: "weather", title: "Hora & clima", durationSeconds: 60 },
    { id: "agenda", kind: "agenda", title: "Agenda", durationSeconds: 60 },
    ...serverPlaylist(mock.servers),
    { id: "tokens", kind: "tokens", title: "Limites de uso", durationSeconds: 60 },
  ] satisfies PlaylistSlide[],
};
export const slideIds = dashboard.playlist.map((slide) => slide.id);

export function playlistFor(servers: readonly Server[]): PlaylistSlide[] {
  return [
    { id: "weather", kind: "weather", title: "Hora & clima", durationSeconds: 60 },
    { id: "agenda", kind: "agenda", title: "Agenda", durationSeconds: 60 },
    ...serverPlaylist(servers),
    { id: "tokens", kind: "tokens", title: "Limites de uso", durationSeconds: 60 },
  ];
}

export function getManifest(servers: readonly Server[] = mock.servers, now = new Date()) {
  return {
    version: 1,
    mode: servers.some((server) => server.source === "telemetry") ? "mixed" : "mock",
    generatedAt: now.toISOString(),
    refreshSeconds: 15,
    width: dashboard.width,
    height: dashboard.height,
    slides: playlistFor(servers).map((slide) => ({
      ...slide,
      image: `/api/slides/${slide.id}`,
    })),
  };
}
export type Manifest = ReturnType<typeof getManifest>;
