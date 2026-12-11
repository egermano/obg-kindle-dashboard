import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, writeFile, readFile, rm, chmod } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";

const root = process.cwd();
const temp = await mkdtemp(join(tmpdir(), "obg-e2e-"));
const apiKey = randomUUID();
const socket = createServer();
await new Promise((resolve) => socket.listen(0, "127.0.0.1", resolve));
const port = socket.address().port;
await new Promise((resolve) => socket.close(resolve));
const base = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, [resolve(root, "apps/web/node_modules/next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", String(port)], {
  cwd: join(root, "apps/web"),
  env: { ...process.env, OBG_KD_DASHBOARD_ID: "e2e", OBG_KD_MOCK_SEED: "false", OBG_KD_TELEMETRY_STORE_PATH: join(temp, "store.json"), OBG_KD_API_KEY: apiKey, OBG_KD_WEATHER_ENABLED: "false" },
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
  assert.equal((await manifest()).slides.length, 3);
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
  await new Promise((resolve) => { child.once("exit", resolve); child.kill("SIGTERM"); });
  // Cached playlist + image remain usable with the API offline.
  await writeFile(join(state, "last-slide"), "disks-bound-host-1\n");
  await kindle();
  assert.ok((await readFile(join(state, "displayed"), "utf8")).includes("servers-discovered-host.png"));
  console.log("E2E OK: auth, discovery, stable IDs, 9-disk pagination, 30s duration, PNG rendering, dynamic Kindle client and offline cache.");
} finally {
  if (child.exitCode === null) child.kill("SIGTERM");
  await rm(temp, { recursive: true, force: true });
}
