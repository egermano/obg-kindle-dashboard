import type { Env, Storage, Snapshot, ProviderState, AgendaData, TokenSet, StoredServer } from "./contracts.ts";
import type { WeatherData } from "../../../packages/dashboard/src/domain/types.ts";
import { validateTelemetry, serverFromTelemetry, withFreshness, type Telemetry } from "../../../packages/dashboard/src/telemetry.ts";
import { fetchWeather } from "../../../packages/dashboard/src/providers/open-meteo.ts";
import { agendaDay } from "../../../packages/dashboard/src/domain/agenda.ts";
import { digest, randomSecret, seal, unseal } from "./secrets.ts";
import { GOOGLE_SCOPES, googleConfig, exchangeCode, refreshToken, fetchAgenda } from "./google.ts";
import { providerRequest } from "./http.ts";
import { log, OperationError } from "./log.ts";

export const SYNC_INTERVAL_MS = 600_000;
type Pending = { verifier: string; nonce: string; browserHash: string; expiresAt: number; generation: number };
export class DashboardState {
  private storage: Storage;
  private env: Env;
  constructor(storage: Storage, env: Env) { this.storage = storage; this.env = env; }
  private context() { return `obg-kd:${this.env.OBG_KD_DASHBOARD_ID ?? "default"}`; }

  async ensureAlarm() {
    await this.storage.transaction(async (tx) => {
      if (await tx.getAlarm() === null) {
        await tx.setAlarm(Date.now());
        log("alarm.initialized", { nextAlarm: Date.now() });
      }
    });
  }
  async servers(now = new Date()) {
    const stored = await this.storage.list<StoredServer>({ prefix: "server:" });
    return [...stored.values()].sort((a, b) => a.serverId.localeCompare(b.serverId))
      .map((server) => withFreshness(server, now));
  }
  async telemetry(input: unknown, now = new Date()) {
    const sample = validateTelemetry(input, now);
    return this.upsert(sample, now);
  }
  async upsert(sample: Telemetry, now = new Date()) {
    return this.storage.transaction(async (tx) => {
      const key = `server:${sample.serverId}`;
      const previous = await tx.get<StoredServer>(key);
      if (previous && Date.parse(sample.sampledAt) <= Date.parse(previous.sampledAt)) return "ignored" as const;
      if (!previous && (await tx.list({ prefix: "server:" })).size >= 128) throw new OperationError("HOST_LIMIT_REACHED", 409);
      const server = serverFromTelemetry(sample, previous, now);
      await tx.put(key, server);
      return previous ? "updated" as const : "created" as const;
    });
  }
  async snapshot(): Promise<Snapshot> {
    await this.ensureAlarm();
    const [weather, agenda, tokens, needsAuthorization, nextAlarm] = await Promise.all([
      this.storage.get<ProviderState<WeatherData>>("weather"),
      this.storage.get<ProviderState<AgendaData>>("agenda"),
      this.storage.get<string>("oauth:tokens"),
      this.storage.get<boolean>("oauth:needsAuthorization"),
      this.storage.getAlarm(),
    ]);
    return { weather: weather ?? {}, agenda: agenda ?? {},
      connection: { connected: !!tokens, needsAuthorization: needsAuthorization ?? false }, nextAlarm };
  }
  async startOAuth(browserSecret: string) {
    const { clientId, redirectUri, workspaceDomain } = googleConfig(this.env);
    const state = randomSecret();
    const verifier = randomSecret();
    const nonce = randomSecret();
    const generation = await this.storage.get<number>("oauth:generation") ?? 0;
    const pending: Pending = { verifier, nonce, generation, browserHash: await digest(browserSecret), expiresAt: Date.now() + 600_000 };
    const encrypted = await seal(pending, this.env.OBG_KD_OAUTH_ENCRYPTION_KEY, this.context() + ":pending");
    await this.storage.transaction(async (tx) => {
      for (const [key, item] of await tx.list<{ expiresAt: number }>({ prefix: "oauth:pending:" })) {
        if (item.expiresAt <= Date.now()) await tx.delete(key);
      }
      if ((await tx.list({ prefix: "oauth:pending:" })).size >= 16) throw new OperationError("OAUTH_TOO_MANY_ATTEMPTS", 429);
      await tx.put(`oauth:pending:${await digest(state)}`, { encrypted, expiresAt: pending.expiresAt });
    });
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({
      client_id: clientId, redirect_uri: redirectUri, response_type: "code",
      scope: GOOGLE_SCOPES.join(" "), access_type: "offline", prompt: "consent select_account",
      state, nonce, code_challenge: await digest(verifier), code_challenge_method: "S256",
    }).toString();
    if (workspaceDomain) url.searchParams.set("hd", workspaceDomain);
    return { url: url.toString() };
  }
  async completeOAuth(state: string, code: string, browserSecret: string, runId: string) {
    const key = `oauth:pending:${await digest(state)}`;
    const pending = await this.storage.transaction(async (tx) => {
      const item = await tx.get<{ encrypted: string; expiresAt: number }>(key);
      if (!item || item.expiresAt <= Date.now()) throw new OperationError("OAUTH_STATE_EXPIRED", 403);
      const value = await unseal<Pending>(item.encrypted, this.env.OBG_KD_OAUTH_ENCRYPTION_KEY, this.context() + ":pending");
      if (value.browserHash !== await digest(browserSecret)) throw new OperationError("OAUTH_BROWSER_MISMATCH", 403);
      await tx.delete(key); // Consume before the outbound call: a callback is single-use.
      return value;
    });
    const tokens = await exchangeCode(this.env, code, pending.verifier, pending.nonce, runId);
    const encrypted = await seal(tokens, this.env.OBG_KD_OAUTH_ENCRYPTION_KEY, this.context() + ":tokens");
    await this.storage.transaction(async (tx) => {
      const generation = await tx.get<number>("oauth:generation") ?? 0;
      if (generation !== pending.generation) throw new OperationError("OAUTH_CONNECTION_CHANGED", 409);
      await tx.put("oauth:tokens", encrypted);
      await tx.put("oauth:needsAuthorization", false);
      await tx.put("oauth:generation", generation + 1);
      await tx.delete("agenda"); // Never show the previous account's events.
      await tx.delete("sync:completed"); // A new connection requires initial sync even after a recent cycle.
      await tx.setAlarm(Date.now());
    });
    log("oauth.connected", { runId });
  }
  async disconnect(runId: string) {
    // Remove local credentials first even when Google's revocation service is down.
    const encrypted = await this.storage.transaction(async (tx) => {
      const previous = await tx.get<string>("oauth:tokens");
      await tx.delete("oauth:tokens");
      await tx.delete("agenda");
      await tx.put("oauth:needsAuthorization", false);
      await tx.put("oauth:generation", (await tx.get<number>("oauth:generation") ?? 0) + 1);
      for (const key of (await tx.list({ prefix: "oauth:pending:" })).keys()) await tx.delete(key);
      return previous;
    });
    if (!encrypted) return { revoked: true };
    try {
      const tokens = await unseal<TokenSet>(encrypted, this.env.OBG_KD_OAUTH_ENCRYPTION_KEY, this.context() + ":tokens");
      await providerRequest("https://oauth2.googleapis.com/revoke", {
        method: "POST", body: new URLSearchParams({ token: tokens.refreshToken }),
      }, "google-revoke", runId, false);
      log("oauth.disconnected", { runId });
      return { revoked: true };
    } catch (error) {
      log("oauth.revocation.failed", { runId, error });
      return { revoked: false };
    }
  }
  async alarm(info: { scheduledTime: number; retryCount: number; isRetry: boolean }) {
    const started = Date.now();
    const runId = crypto.randomUUID();
    log("sync.started", { runId, retryCount: info.retryCount });
    // Schedule before external I/O. A provider failure must never stop the clock.
    const acquired = await this.storage.transaction(async (tx) => {
      await tx.setAlarm(started + SYNC_INTERVAL_MS);
      const lease = await tx.get<{ expiresAt: number }>("sync:lease");
      if (lease && lease.expiresAt > started) return false;
      const completed = await tx.get<number>("sync:completed");
      if (completed !== undefined && started - completed < 30_000) return false;
      await tx.put("sync:lease", { runId, expiresAt: started + 300_000 });
      return true;
    }).catch((error) => {
      log("sync.schedule.failed", { runId, error });
      throw error; // No confirmed future alarm: let Azion retry the event.
    });
    if (!acquired) { log("sync.duplicate.skipped", { runId }); return; }
    try {
      const results = await Promise.allSettled([this.updateWeather(runId), this.updateAgenda(runId)]);
      const failure = results.find((result) => result.status === "rejected");
      if (failure?.status === "rejected") throw failure.reason;
      await this.storage.put("sync:completed", Date.now());
      log("sync.finished", { runId, durationMs: Date.now() - started, nextAlarm: started + SYNC_INTERVAL_MS });
    } catch (error) {
      log("sync.failed", { runId, durationMs: Date.now() - started, error });
      // The next alarm is already durable. Throwing after setAlarm would enter
      // native retries while resetting their counter on every attempt. Defer
      // this failed cycle to the next tick instead of creating a retry storm.
    } finally {
      try { await this.storage.delete("sync:lease"); }
      catch (error) { log("sync.lease.release.failed", { runId, error }); }
    }
  }
  private async updateWeather(runId: string) {
    const previous = await this.storage.get<ProviderState<WeatherData>>("weather") ?? {};
    try {
      if (this.env.OBG_KD_WEATHER_ENABLED === "false") throw new OperationError("WEATHER_DISABLED");
      log("weather.refresh.started", { runId });
      const data = await fetchWeather({ latitude: -23.55, longitude: -46.63, timezone: "America/Sao_Paulo" }, undefined,
        (url, init) => providerRequest(url as string | URL, init ?? {}, "open-meteo", runId));
      await this.storage.put("weather", { data, updatedAt: new Date().toISOString(), attemptedAt: new Date().toISOString() });
      log("weather.persisted", { runId });
    } catch (error) {
      log("weather.refresh.failed", { runId, error });
      await this.storage.put("weather", { ...previous, attemptedAt: new Date().toISOString(),
        error: error instanceof OperationError ? error.code : "WEATHER_UNAVAILABLE" });
    }
  }
  private async updateAgenda(runId: string) {
    const encrypted = await this.storage.get<string>("oauth:tokens");
    if (!encrypted || await this.storage.get<boolean>("oauth:needsAuthorization")) {
      log("agenda.refresh.skipped", { runId, stage: "authorization-required" });
      return;
    }
    const generation = await this.storage.get<number>("oauth:generation") ?? 0;
    const previous = await this.storage.get<ProviderState<AgendaData>>("agenda") ?? {};
    try {
      let tokens = await unseal<TokenSet>(encrypted, this.env.OBG_KD_OAUTH_ENCRYPTION_KEY, this.context() + ":tokens");
      if (tokens.expiresAt <= Date.now() + 60_000) {
        tokens = await refreshToken(this.env, tokens, runId);
        const fresh = await seal(tokens, this.env.OBG_KD_OAUTH_ENCRYPTION_KEY, this.context() + ":tokens");
        await this.storage.transaction(async (tx) => {
          if ((await tx.get<number>("oauth:generation") ?? 0) !== generation) throw new OperationError("OAUTH_CONNECTION_CHANGED", 409);
          await tx.put("oauth:tokens", fresh);
        });
        log("oauth.token.renewed", { runId });
      }
      const result = await fetchAgenda(tokens.accessToken, new Date(), runId, previous.data);
      await this.storage.transaction(async (tx) => {
        if ((await tx.get<number>("oauth:generation") ?? 0) !== generation) return;
        await tx.put("agenda", {
          data: result.data, updatedAt: new Date().toISOString(), attemptedAt: new Date().toISOString(),
          partial: result.failed > 0, failedCalendars: result.failed,
        });
      });
      log("agenda.persisted", { runId, count: result.data.events.length, failed: result.failed });
    } catch (error) {
      log("agenda.refresh.failed", { runId, error });
      await this.storage.transaction(async (tx) => {
        if ((await tx.get<number>("oauth:generation") ?? 0) !== generation) return;
        const code = error instanceof OperationError ? error.code : "AGENDA_UNAVAILABLE";
        if (code === "GOOGLE_REAUTHORIZATION_REQUIRED" || (error instanceof OperationError && error.status === 401)) {
          await tx.put("oauth:needsAuthorization", true);
        }
        await tx.put("agenda", { ...previous, attemptedAt: new Date().toISOString(), error: code,
          // Retained data stays in storage; the viewer independently filters today.
          partial: previous.data?.day !== agendaDay(new Date()) || previous.partial });
      });
    }
  }
}
