import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

function required(env, name) {
  const value = env[name];
  if (typeof value !== "string" || !value.trim() || /[\r\n]/.test(value)) throw new Error(`${name} is required`);
  return value;
}
export function origin(env, name) {
  const value = required(env, name);
  let url;
  try { url = new URL(value); } catch { throw new Error(`${name} must be an HTTPS origin`); }
  if (url.protocol !== "https:" || url.origin !== value || url.username || url.password) {
    throw new Error(`${name} must be an HTTPS origin without path, credentials or query`);
  }
  return value;
}
export function validateConfig(env, target, stateTarget) {
  const stateOrigin = origin(env, "OBG_KD_DO_URL");
  const webOrigin = origin(env, "OBG_KD_PUBLIC_ORIGIN");
  if (stateOrigin === webOrigin) throw new Error("State and Web must use their separate Workload origins");
  required(env, "OBG_KD_AZION_DEPLOY_TOKEN");
  const webKey = required(env, "OBG_KD_API_KEY");
  const stateKey = required(env, "OBG_KD_DO_API_KEY");
  if (webKey === stateKey) throw new Error("Web and State API keys must be distinct");
  const positive = (value) => Number.isSafeInteger(value) && value > 0;
  if (!target || target["not-first-run"] !== true || !positive(target.application?.id) ||
      !positive(target.workloads?.id) || !target.workloads?.deployment_id?.length ||
      !target.workloads.deployment_id.every((entry) => positive(entry.id)) ||
      !Array.isArray(target.function) || target.function.length !== 1 ||
      !target.function.every((entry) => positive(entry.id) && positive(entry["instance-id"])) ||
      !target.connectors?.length || !target.connectors.every((entry) => positive(entry.id)) ||
      !target["cache-settings"]?.length || !target["cache-settings"].every((entry) => positive(entry.id)) ||
      !target["rules-engine"]?.rules?.length || !target["rules-engine"].rules.every((entry) => positive(entry.id))) {
    throw new Error("Web target must reference a fully provisioned API v4 stack in apps/web/azion/azion.json");
  }
  if (target.function.some((entry) => entry.id === stateTarget?.function?.[0]?.id)) {
    throw new Error("State and Web Functions must be distinct");
  }
  const webHost = new URL(webOrigin).hostname;
  if (!target.workloads.domains?.includes(webHost) && target.workloads.url !== webOrigin) {
    throw new Error("OBG_KD_PUBLIC_ORIGIN must match the linked Web Workload");
  }
  if (!stateTarget || stateTarget["not-first-run"] !== true ||
      !positive(stateTarget.application?.id) || !positive(stateTarget.workloads?.id) ||
      !stateTarget.workloads?.deployment_id?.length ||
      !stateTarget.workloads.deployment_id.every((entry) => positive(entry.id)) ||
      !Array.isArray(stateTarget.function) || stateTarget.function.length !== 1 ||
      !positive(stateTarget.function[0].id) || !positive(stateTarget.function[0]["instance-id"]) ||
      !stateTarget["rules-engine"]?.rules?.length ||
      !stateTarget["rules-engine"].rules.every((entry) => positive(entry.id))) {
    throw new Error("State target must reference the existing API v4 stack in apps/durable/azion/azion.json");
  }
  if (stateTarget.application.id === target.application.id || stateTarget.workloads.id === target.workloads.id) {
    throw new Error("State and Web resource identities must be distinct");
  }
  if (stateTarget.bucket || stateTarget.connectors?.length) throw new Error("State must not have an asset bucket or connector");
  if (!stateTarget.workloads.domains?.includes(new URL(stateOrigin).hostname) && stateTarget.workloads.url !== stateOrigin) {
    throw new Error("OBG_KD_DO_URL must match the linked State Workload");
  }
}

class ProbeError extends Error {
  constructor(message, permanent = false) { super(message); this.permanent = permanent; }
}
async function request(url, key) {
  try {
    return await fetch(url, {
      headers: key ? { "X-API-Key": key } : {},
      cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(10000),
    });
  } catch { throw new ProbeError("Endpoint unreachable or timed out"); }
}
function successful(response) {
  if (!response.ok) throw new ProbeError(`Endpoint returned HTTP ${response.status}`, [401, 403].includes(response.status));
  const cache = response.headers.get("cache-control") ?? "";
  if (!cache.includes("private") || !cache.includes("no-store")) throw new ProbeError("Private response cache policy is missing");
}
async function json(response) {
  successful(response);
  try { return await response.json(); }
  catch { throw new ProbeError("Endpoint did not return valid JSON"); }
}
async function rejectsAnonymous(url) {
  const response = await request(url);
  await response.body?.cancel();
  if (response.status !== 401) throw new ProbeError(`Anonymous request returned HTTP ${response.status}, expected 401`);
}
export async function probeState(env) {
  const base = origin(env, "OBG_KD_DO_URL");
  const key = required(env, "OBG_KD_DO_API_KEY");
  await rejectsAnonymous(`${base}/servers`);
  const servers = await json(await request(`${base}/servers`, key));
  if (!Array.isArray(servers)) throw new ProbeError("State did not return a server array");
}
export async function probeWeb(env) {
  const base = origin(env, "OBG_KD_PUBLIC_ORIGIN");
  const key = required(env, "OBG_KD_API_KEY");
  await rejectsAnonymous(`${base}/api/manifest`);
  const manifest = await json(await request(`${base}/api/manifest`, key));
  if (manifest?.version !== 1 || manifest.width !== 800 || manifest.height !== 600 ||
      manifest.mode !== "live" || manifest.degraded !== false || !Array.isArray(manifest.slides) || !manifest.slides.length) {
    throw new ProbeError("Manifest is invalid or reports a degraded DO connection");
  }
  const image = manifest.slides[0].image;
  if (typeof image !== "string" || !/^\/api\/slides\/[a-z0-9-]+$/.test(image)) throw new ProbeError("Manifest image path is unsafe", true);
  const response = await request(base + image, key);
  successful(response);
  if (!response.headers.get("content-type")?.startsWith("image/png")) throw new ProbeError("Slide is not a PNG");
  let bytes;
  try { bytes = Buffer.from(await response.arrayBuffer()); }
  catch { throw new ProbeError("Slide download failed"); }
  if (bytes.length < 24 || bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
      bytes.readUInt32BE(16) !== 800 || bytes.readUInt32BE(20) !== 600) throw new ProbeError("Slide dimensions or PNG signature are invalid");
}
async function smoke(name, probe) {
  for (let attempt = 1; attempt <= 18; attempt++) {
    try {
      await probe(process.env);
      console.log(`${name}: authentication and response checks passed`);
      return;
    } catch (error) {
      // Only controlled ProbeError messages may enter production CI logs.
      const reason = error instanceof ProbeError ? error.message : "Probe configuration is invalid";
      console.error(`${name}: attempt ${attempt}/18: ${reason}`);
      if (!(error instanceof ProbeError) || error.permanent || attempt === 18) throw new Error(`${name} verification failed`);
      await delay(5000);
    }
  }
}
async function main() {
  const phase = process.argv[2];
  if (phase === "preflight") {
    const target = JSON.parse(await readFile(new URL("../apps/web/azion/azion.json", import.meta.url), "utf8"));
    const stateTarget = JSON.parse(await readFile(new URL("../apps/durable/azion/azion.json", import.meta.url), "utf8"));
    validateConfig(process.env, target, stateTarget);
    console.log("Deployment configuration validated; existing resource IDs will be reused");
  } else if (phase === "smoke-state") await smoke("State", probeState);
  else if (phase === "smoke-web") await smoke("Web", probeWeb);
  else throw new Error("Expected preflight, smoke-state or smoke-web");
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : "Deployment check failed");
    process.exitCode = 1;
  });
}
