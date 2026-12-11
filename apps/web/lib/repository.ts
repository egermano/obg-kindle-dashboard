import { mkdir, readFile, writeFile, rename, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { mock, type Server } from "@obg/dashboard";
import { serverFromTelemetry, withFreshness, type Telemetry } from "@obg/dashboard/telemetry";

type StoredServer = Server & { dashboardId: string; serverId: string };
type State = { version: 1; servers: StoredServer[] };
export interface TelemetryRepository {
  list(dashboardId: string, now?: Date): Promise<Server[]>;
  upsert(dashboardId: string, sample: Telemetry, now?: Date): Promise<"created" | "updated" | "ignored">;
}

// Local filesystem adapter only. An Azion SQL adapter must implement this interface.
export class JsonTelemetryRepository implements TelemetryRepository {
  private file: string;
  private seed: boolean;
  private seedDashboard: string;
  constructor(file: string, seed: boolean, seedDashboard: string) {
    this.file = file;
    this.seed = seed;
    this.seedDashboard = seedDashboard;
  }

  private async read(): Promise<State> {
    try {
      const data = JSON.parse(await readFile(this.file, "utf8")) as State;
      if (data.version !== 1 || !Array.isArray(data.servers)) throw new Error("Unsupported repository format");
      return data;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      return { version: 1, servers: this.seed ? mock.servers.map((server) => ({
        ...server, dashboardId: this.seedDashboard, serverId: server.name, source: "mock",
      })) : [] };
    }
  }

  async list(dashboardId: string, now = new Date()) {
    const state = await this.read();
    return state.servers.filter((server) => server.dashboardId === dashboardId)
      .sort((a, b) => a.serverId.localeCompare(b.serverId))
      .map(({ dashboardId: _dashboardId, ...server }) => withFreshness(server, now));
  }

  async upsert(dashboardId: string, sample: Telemetry, now = new Date()) {
    await mkdir(dirname(this.file), { recursive: true });
    const lock = `${this.file}.lock`;
    let acquired = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      try { await mkdir(lock); acquired = true; break; }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    }
    if (!acquired) throw new Error("Repository busy; retry later");
    const temporary = `${this.file}.${randomUUID()}.tmp`;
    try {
      const state = await this.read();
      const index = state.servers.findIndex((server) => server.dashboardId === dashboardId && server.serverId === sample.serverId);
      const previous = state.servers[index];
      if (previous?.sampledAt && Date.parse(sample.sampledAt) <= Date.parse(previous.sampledAt)) return "ignored";
      if (!previous && state.servers.filter((server) => server.dashboardId === dashboardId).length >= 128) throw new Error("Dashboard host limit reached");
      const server = { ...serverFromTelemetry(sample, previous, now), serverId: sample.serverId, dashboardId };
      if (index < 0) state.servers.push(server);
      else state.servers[index] = server;
      await writeFile(temporary, JSON.stringify(state), { mode: 0o600 });
      await rename(temporary, this.file);
      return index < 0 ? "created" : "updated";
    } finally {
      await rm(temporary, { force: true });
      await rm(lock, { recursive: true });
    }
  }
}

export function repository(): TelemetryRepository {
  return new JsonTelemetryRepository(
    resolve(/* turbopackIgnore: true */ process.env.OBG_KD_TELEMETRY_STORE_PATH ?? ".data/telemetry.json"),
    process.env.OBG_KD_MOCK_SEED !== "false",
    process.env.OBG_KD_DASHBOARD_ID ?? "default",
  );
}
