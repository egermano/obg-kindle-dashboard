import type { Disk, Server } from "./domain/types.ts";

export type Telemetry = {
  serverId: string; name: string; role: string; sampledAt: string; cpu: number;
  memory: { usedGB: number; totalGB: number };
  network: { upMBps: number; downMBps: number };
  disks: Disk[];
};
export class ValidationError extends Error {}
const object = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ValidationError("Expected an object");
  return value as Record<string, unknown>;
};
function text(value: unknown, field: string, max: number): string {
  if (typeof value !== "string" || !value.trim() || value.length > max || /[\u0000-\u001f\u007f]/.test(value)) throw new ValidationError(`Invalid ${field}`);
  return value.trim();
}
function number(value: unknown, field: string, max = 1e12): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > max) throw new ValidationError(`Invalid ${field}`);
  return value;
}
export function validateTelemetry(value: unknown, now = new Date()): Telemetry {
  const data = object(value);
  const serverId = text(data.serverId, "serverId", 48);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(serverId)) throw new ValidationError("serverId must use lowercase letters, numbers and hyphens");
  const name = text(data.name, "name", 64);
  const role = data.role === undefined ? "Servidor" : text(data.role, "role", 80);
  const sampledAt = text(data.sampledAt, "sampledAt", 40);
  const time = Date.parse(sampledAt);
  if (!/T.*(?:Z|[+-]\d\d:\d\d)$/.test(sampledAt) || !Number.isFinite(time) || time > now.getTime() + 300_000 || time < now.getTime() - 7 * 86400_000) throw new ValidationError("sampledAt must be a timezone-qualified date within the last 7 days (5 min future tolerance)");
  const memory = object(data.memory);
  const memoryTotal = number(memory.totalGB, "memory.totalGB");
  const memoryUsed = number(memory.usedGB, "memory.usedGB");
  if (memoryTotal <= 0 || memoryUsed > memoryTotal) throw new ValidationError("Invalid memory capacity");
  const network = object(data.network);
  if (!Array.isArray(data.disks) || data.disks.length > 64) throw new ValidationError("disks must contain at most 64 mounted volumes");
  const paths = new Set<string>();
  const disks = data.disks.map((value) => {
    const disk = object(value);
    const path = text(disk.path, "disk.path", 256);
    if (!path.startsWith("/") || paths.has(path)) throw new ValidationError("Volume paths must be absolute and unique");
    paths.add(path);
    const totalGB = number(disk.totalGB, "disk.totalGB");
    const usedGB = number(disk.usedGB, "disk.usedGB");
    if (totalGB <= 0 || usedGB > totalGB) throw new ValidationError("Invalid disk capacity");
    return { path, totalGB, usedGB };
  });
  return {
    serverId, name, role, sampledAt: new Date(time).toISOString(), cpu: number(data.cpu, "cpu", 100),
    memory: { totalGB: memoryTotal, usedGB: memoryUsed },
    network: { upMBps: number(network.upMBps, "network.upMBps"), downMBps: number(network.downMBps, "network.downMBps") },
    disks,
  };
}
export function serverFromTelemetry(sample: Telemetry, previous?: Server, now = new Date()): Server {
  return {
    serverId: sample.serverId, name: sample.name, role: sample.role,
    status: sample.cpu >= 80 ? "ATENÇÃO" : "ONLINE", cpu: sample.cpu,
    cpuHistory: [...(previous?.cpuHistory ?? []), sample.cpu].slice(-12),
    memoryUsedGB: sample.memory.usedGB, memoryTotalGB: sample.memory.totalGB,
    networkUpMBps: sample.network.upMBps, networkDownMBps: sample.network.downMBps,
    disks: sample.disks, sampledAt: sample.sampledAt, receivedAt: now.toISOString(), source: "telemetry",
  };
}
export function withFreshness(server: Server, now = new Date()): Server {
  if (server.source !== "telemetry") return { ...server, stale: false };
  const stale = !server.sampledAt || now.getTime() - Date.parse(server.sampledAt) > 300_000;
  return { ...server, stale, status: stale ? "SEM DADOS RECENTES" : server.status };
}
