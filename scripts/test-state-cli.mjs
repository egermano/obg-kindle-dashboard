// Real CLI build contract, isolated from local .env files and deployment IDs.
// This never calls deploy or creates remote resources. The native runtime is not emulated.
import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";

const root = fileURLToPath(new URL("../", import.meta.url));
const temp = await mkdtemp(join(existsSync("/tmp/opencode") ? "/tmp/opencode" : tmpdir(), "obg-kd-state-cli-"));
const cwd = join(temp, "apps/durable");
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("OBG_KD_")));
function cli(...args) {
  const result = spawnSync("azion", args, { cwd, env, encoding: "utf8", timeout: 120000, maxBuffer: 4 * 1024 * 1024 });
  assert.equal(result.error, undefined, "Azion CLI must be installed and executable");
  assert.equal(result.status, 0, `azion ${args.join(" ")} failed:\n${result.stdout}\n${result.stderr}`);
}
async function verifyArtifact(build) {
  const manifest = JSON.parse(await readFile(join(cwd, ".edge/manifest.json"), "utf8"));
  assert.equal(manifest.version, 4);
  assert.equal(manifest.functions.length, 1);
  assert.equal(manifest.applications.length, 1);
  assert.equal(manifest.workloads.length, 1);
  assert.equal(manifest.workload_deployments.length, 1);
  assert.equal(manifest.storage?.length ?? 0, 0);
  assert.equal(manifest.connectors?.length ?? 0, 0);
  const entry = manifest.functions[0].path;
  assert.equal(entry, "./functions/worker.js");
  const code = await readFile(join(cwd, ".edge", entry), "utf8");
  assert.match(code, /from\s*["']azion:durable_objects["']/);
  assert.doesNotMatch(code, /addEventListener\s*\(\s*["']fetch["']/);
  // The native runtime has no Buffer global; this shared guard regressed once already.
  assert.doesNotMatch(code, /(?<![\w$.])Buffer\./, "artifact must not reference the Buffer global");
  // Replace only the native base class so Node can inspect exports and execute
  // the outer auth/dispatch handler. This does NOT validate DO storage or alarms.
  const nativeStub = "data:text/javascript,export class DurableObject {}";
  const inspected = join(cwd, `inspected-${build}.mjs`);
  await writeFile(inspected, code.replace(/(["'])azion:durable_objects\1/g, JSON.stringify(nativeStub)));
  const module = await import(pathToFileURL(inspected).href);
  assert.equal(typeof module.DashboardObject, "function");
  assert.equal(typeof module.DashboardObject.prototype.fetch, "function");
  assert.equal(typeof module.DashboardObject.prototype.alarm, "function");
  assert.equal(typeof module.default.fetch, "function");
  const key = "isolated-cli-contract-key";
  let dispatches = 0;
  const runtimeEnv = {
    OBG_KD_DO_API_KEY: key,
    OBG_KD_DASHBOARD_ID: "cli-contract",
    OBG_KD_STATE: {
      getByName(name) {
        assert.equal(name, "cli-contract");
        dispatches++;
        return { fetch: async () => Response.json([]) };
      },
    },
  };
  const request = (credential) => new Request("https://state.example/servers", {
    headers: credential ? { "X-API-Key": credential } : {},
  });
  assert.equal((await module.default.fetch(request(), {})).status, 503);
  assert.equal((await module.default.fetch(request(), runtimeEnv)).status, 401);
  assert.equal((await module.default.fetch(request("wrong"), runtimeEnv)).status, 401);
  assert.equal(dispatches, 0, "auth must run before native object dispatch");
  assert.equal((await module.default.fetch(request(key), runtimeEnv)).status, 200);
  assert.equal(dispatches, 1);
}
try {
  await mkdir(join(temp, "apps/web/lib"), { recursive: true });
  await mkdir(cwd, { recursive: true });
  for (const name of ["src", "package.json", "azion.config.mjs"]) {
    await cp(join(root, "apps/durable", name), join(cwd, name), { recursive: true });
  }
  await cp(join(root, "apps/web/lib/access.ts"), join(temp, "apps/web/lib/access.ts"));
  await cp(join(root, "packages/dashboard/src"), join(temp, "packages/dashboard/src"), { recursive: true });
  await symlink(join(root, "apps/durable/node_modules"), join(cwd, "node_modules"));
  const config = await readFile(join(cwd, "azion.config.mjs"), "utf8");
  cli("link", "--name", "obg-kindle-dashboard-state", "--preset", "typescript", "--package-manager", "pnpm", "--auto");
  assert.equal(await readFile(join(cwd, "azion.config.mjs"), "utf8"), config);
  const target = JSON.parse(await readFile(join(cwd, "azion/azion.json"), "utf8"));
  assert.equal(target.application.id, 0, "link must not provision remote resources");
  for (let build = 0; build < 2; build++) {
    cli("build", "--debug", "--yes");
    await verifyArtifact(build);
  }
  const worker = join(cwd, "src/worker.ts");
  const source = await readFile(worker, "utf8");
  assert.match(source, /export class DashboardObject/);
  await writeFile(worker, source.replace("export class DashboardObject", "class DashboardObject"));
  const rejected = spawnSync("azion", ["build", "--debug", "--yes"], { cwd, env, encoding: "utf8", timeout: 120000 });
  assert.equal(rejected.error, undefined);
  assert.notEqual(rejected.status, 0, "CLI must reject a module without the native class export");
  assert.match(rejected.stdout + rejected.stderr, /Native State entry must retain/);
  console.log("State CLI OK: fresh link, two builds, manifest, native exports, auth/dispatch and rejection of invalid artifact. No deployment.");
} finally {
  await rm(temp, { recursive: true, force: true });
}
