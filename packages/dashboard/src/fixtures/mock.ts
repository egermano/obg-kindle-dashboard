import type { DashboardData } from "../domain/types.ts";

// Deliberately fictional data. No provider or host is contacted.
export const mock: DashboardData = {
  updatedAt: "2026-12-10T12:41:00-03:00",
  weather: {
    city: "São Paulo", temperature: 24, condition: "Parcialmente nublado",
    low: 19, high: 27, humidity: 68, rain: 20,
    forecast: [{ day: "SEX", low: 20, high: 28 }, { day: "SÁB", low: 19, high: 26 }, { day: "DOM", low: 18, high: 25 }],
    sampledAt: "2026-12-10T12:41", source: "mock",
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
    { provider: "Claude", fiveHourUsedPercent: 41, weeklyUsedPercent: 23, fiveHourReset: "15:00", weeklyReset: "qua., 10:00" },
  ],
};
