import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, writeFile, readFile, rm, chmod, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { createServer } from "node:net";
import { createServer as createHttpServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { MemoryStorage } from "../tests/helpers/durable.ts";
import { DashboardState } from "../apps/durable/src/state.ts";
import { handleStateRequest } from "../apps/durable/src/handler.ts";
import { agendaDay } from "../packages/dashboard/src/domain/agenda.ts";

const root = process.cwd();
const temp = await mkdtemp(join(tmpdir(), "obg-e2e-"));
const apiKey = randomUUID();
const doKey = randomUUID();
const stateStorage = new MemoryStorage();
const stateEnv = { OBG_KD_DO_API_KEY: doKey, OBG_KD_DASHBOARD_ID: "e2e", OBG_KD_WEATHER_ENABLED: "false" };
const state = new DashboardState(stateStorage, stateEnv);
const stateServer = createHttpServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const request = new Request(`http://127.0.0.1${req.url}`, {
      method: req.method, headers: req.headers,
      body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks),
    });
    const response = await handleStateRequest(request, stateEnv, state);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch { res.writeHead(503); res.end(); }
});
await new Promise((resolve) => stateServer.listen(0, "127.0.0.1", resolve));
const stateUrl = `http://127.0.0.1:${stateServer.address().port}`;
const socket = createServer();
await new Promise((resolve) => socket.listen(0, "127.0.0.1", resolve));
const port = socket.address().port;
await new Promise((resolve) => socket.close(resolve));
const base = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, [resolve(root, "apps/web/node_modules/next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", String(port)], {
  cwd: join(root, "apps/web"),
  env: { ...process.env, OBG_KD_DASHBOARD_ID: "e2e", OBG_KD_DO_URL: stateUrl, OBG_KD_DO_API_KEY: doKey, OBG_KD_API_KEY: apiKey, OBG_KD_PUBLIC_ORIGIN: base, OBG_KD_OPENAI_ENABLED: "false", OBG_KD_ZAI_ENABLED: "false", OBG_KD_CLAUDE_ENABLED: "false" },
  stdio: ["ignore", "pipe", "pipe"],
});
let logs = "";
child.stdout.on("data", (chunk) => { const text = chunk.toString(); logs = (logs + text).slice(-8000); if (process.env.OBG_KD_E2E_VERBOSE) process.stdout.write(text); });
child.stderr.on("data", (chunk) => { const text = chunk.toString(); logs = (logs + text).slice(-8000); if (process.env.OBG_KD_E2E_VERBOSE) process.stderr.write(text); });
child.on("exit", (code, signal) => { if (process.env.OBG_KD_E2E_VERBOSE) process.stderr.write(`server exited ${code} ${signal}\n`); });
const request = (path, token = apiKey, options = {}) => fetch(base + path, { ...options, headers: { ...(token ? { "X-API-Key": token } : {}), ...options.headers } });
function sample(serverId, disks = 1) {
  return { serverId, name: serverId, role: "E2E fixture", sampledAt: new Date().toISOString(), cpu: 23,
    memory: { usedGB: 12, totalGB: 32 }, network: { upMBps: 2.4, downMBps: 18 },
    disks: Array.from({ length: disks }, (_, i) => ({ path: `/disk/${i}`, usedGB: 42, totalGB: 100 })) };
}
const post = (data, token = apiKey) => request("/api/telemetry", token, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
const manifest = async () => {
  const response = await request("/api/manifest");
  assert.equal(response.status, 200);
  return response.json();
};
try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    try { ready = (await request("/api/manifest", "")).status === 401; } catch {}
    if (ready) break;
    if (child.exitCode !== null) throw new Error(logs);
    await delay(100);
  }
  assert.ok(ready, logs);
  assert.equal((await manifest()).slides.length, 4);
  assert.equal((await fetch(base + "/")).status, 200);
  assert.equal((await fetch(base + "/settings/calendar")).status, 200);
  assert.equal((await request("/api/oauth/google", "")).status, 401);
  assert.equal((await request("/api/oauth/google/start", "", { method: "POST" })).status, 401);
  assert.equal((await request("/api/oauth/google", apiKey, { method: "DELETE", headers: { Origin: "https://wrong.example" } })).status, 403);
  const callback = await fetch(base + "/api/oauth/google/callback?state=invalid&code=invalid", { redirect: "manual" });
  assert.equal(callback.status, 303);
  assert.equal(callback.headers.get("location"), "/settings/calendar?oauth=failed");
  assert.equal((await post(sample("denied"), "wrong-key")).status, 401);
  assert.equal((await request("/api/slides/weather", "")).status, 401);
  assert.equal((await post({ ...sample("invalid"), cpu: 101 })).status, 400);
  assert.equal((await post(sample("bound-host"))).status, 201);
  const payload = sample("discovered-host", 9);
  assert.equal((await post(payload)).status, 201);
  assert.equal((await (await post(payload)).json()).result, "ignored");
  let current = await manifest();
  const discovered = current.slides.filter((slide) => slide.serverId === payload.serverId);
  assert.equal(discovered.length, 3);
  assert.ok(discovered.every((slide) => slide.durationSeconds === 30));
  const initialIds = discovered.map((slide) => slide.id);
  await delay(5);
  assert.equal((await post({ ...payload, name: "Renamed host", sampledAt: new Date().toISOString() })).status, 200);
  current = await manifest();
  assert.deepEqual(current.slides.filter((slide) => slide.serverId === payload.serverId).map((slide) => slide.id), initialIds);
  for (const slide of current.slides) {
    const response = await request(slide.image);
    assert.equal(response.status, 200, slide.id);
    const png = Buffer.from(await response.arrayBuffer());
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(png.readUInt32BE(16), 800);
    assert.equal(png.readUInt32BE(20), 600);
    assert.ok(response.headers.get("cache-control").includes("private"));
  }
  assert.equal((await request("/api/slides/unknown")).status, 404);
  // Dense current-day calendar with all-day blocks and cross-page overlaps.
  const day = agendaDay(new Date());
  const events = Array.from({ length: 20 }, (_, index) => ({
    id: `event-${index}`, calendarId: `calendar-${index % 3}`, calendarName: `Agenda ${index % 3 + 1}`,
    title: `Compromisso sintético ${index + 1}`, detail: "Fixture",
    start: `${day}T${String(8 + Math.floor(index / 3)).padStart(2, "0")}:00:00-03:00`,
    end: `${day}T${String(10 + Math.floor(index / 3)).padStart(2, "0")}:00:00-03:00`,
    time: `${String(8 + Math.floor(index / 3)).padStart(2, "0")}:00–${String(10 + Math.floor(index / 3)).padStart(2, "0")}:00`,
  }));
  events[0] = { ...events[0], title: "🏠 Local de trabalho", allDay: true, time: "DIA TODO",
    start: day, end: new Date(Date.parse(`${day}T00:00:00Z`) + 86400_000).toISOString().slice(0, 10) };
  events[1].title = "Reunião de alinhamento com título suficientemente longo para testar o corte visual sem reduzir a legibilidade";
  await stateStorage.put("agenda", { data: { day, events }, updatedAt: new Date().toISOString(), partial: true });
  await stateStorage.put("oauth:tokens", "test-double-only");
  current = await manifest();
  assert.equal(current.slides.filter((slide) => slide.kind === "agenda").length, 4);
  for (const slide of current.slides.filter((slide) => slide.kind === "agenda")) {
    const response = await request(slide.image);
    assert.equal(response.status, 200);
    const png = Buffer.from(await response.arrayBuffer());
    assert.equal(png.readUInt32BE(16), 800);
    assert.equal(png.readUInt32BE(20), 600);
    if (slide.id === "agenda") {
      await mkdir("/tmp/opencode", { recursive: true });
      await writeFile("/tmp/opencode/obg-agenda-preview.png", png);
    }
  }
  const tooLarge = await request("/api/telemetry", apiKey, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ padding: "x".repeat(65536) }) });
  assert.equal(tooLarge.status, 413);
  const state = join(temp, "kindle");
  await import("node:fs/promises").then(({ mkdir }) => mkdir(state));
  const tokenPath = join(temp, "read-token");
  const display = join(temp, "display.sh");
  await writeFile(tokenPath, apiKey, { mode: 0o600 });
  await writeFile(display, '#!/bin/sh\nprintf "%s\\n" "$1" > "$OBG_KD_STATE_DIR/displayed"\n');
  await chmod(display, 0o700);
  // Pretend the last seen slide was the existing host's disk page.
  // The client must discover the newly arrived host without any local playlist.
  await writeFile(join(state, "last-slide"), "disks-bound-host-1\n");
  async function kindle() {
    const client = spawn("sh", [join(root, "apps/kindle/dashboard.sh"), "--once"], {
      env: { ...process.env, OBG_KD_BASE_URL: base, OBG_KD_STATE_DIR: state, OBG_KD_API_KEY_FILE: tokenPath, OBG_KD_DISPLAY_COMMAND: display, OBG_KD_ALLOW_INSECURE_HTTP: "1" },
      stdio: ["ignore", "ignore", "pipe"],
    });
    let error = "";
    client.stderr.on("data", (chunk) => { error += chunk; });
    const exit = await new Promise((resolve) => client.on("exit", resolve));
    assert.equal(exit, 0, error);
  }
  await kindle();
  assert.ok((await readFile(join(state, "displayed"), "utf8")).includes("servers-discovered-host.png"));
  // A DO outage must not block direct token providers or fabricate telemetry.
  await new Promise((resolve) => stateServer.close(resolve));
  assert.equal((await request("/api/slides/tokens")).status, 200);
  assert.equal((await request("/api/slides/weather")).status, 200);
  assert.equal((await request("/api/slides/servers")).status, 200);
  assert.equal((await request("/api/slides/servers-discovered-host")).status, 503);
  assert.equal((await manifest()).degraded, true);
  await new Promise((resolve) => { child.once("exit", resolve); child.kill("SIGTERM"); });
  // Cached playlist + image remain usable with the API offline.
  await writeFile(join(state, "last-slide"), "disks-bound-host-1\n");
  await kindle();
  assert.ok((await readFile(join(state, "displayed"), "utf8")).includes("servers-discovered-host.png"));
  console.log("E2E OK: auth, DO transport, OAuth guards, discovery, disk/20-event agenda pagination, 800×600 PNGs, dynamic Kindle client and offline cache.");
} finally {
  if (child.exitCode === null) child.kill("SIGTERM");
  if (stateServer.listening) await new Promise((resolve) => stateServer.close(resolve));
  await rm(temp, { recursive: true, force: true });
}
