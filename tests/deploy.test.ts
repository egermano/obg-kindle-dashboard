import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import YAML from "yaml";
import { validateConfig, probeState, probeWeb } from "../scripts/deploy.mjs";
import stateConfig from "../apps/durable/azion.config.mjs";

const envFor = () => ({
  OBG_KD_AZION_DEPLOY_TOKEN: randomUUID(),
  OBG_KD_API_KEY: randomUUID(),
  OBG_KD_DO_API_KEY: randomUUID(),
  OBG_KD_DO_URL: "https://state.example",
  OBG_KD_PUBLIC_ORIGIN: "https://web.example",
});
const targetFor = () => ({
  "not-first-run": true,
  application: { id: 100 },
  workloads: { id: 101, domains: ["web.example"], deployment_id: [{ id: 102 }] },
  function: [{ id: 103, "instance-id": 104 }],
  connectors: [{ id: 105 }],
  "cache-settings": [{ id: 106 }],
  "rules-engine": { rules: [{ id: 107 }] },
});
const stateTargetFor = () => ({
  "not-first-run": true,
  application: { id: 201 },
  workloads: { id: 202, url: "https://state.example", deployment_id: [{ id: 203 }] },
  function: [{ id: 200, "instance-id": 204 }],
  "rules-engine": { rules: [{ id: 205 }] },
});
const privateHeaders = { "Cache-Control": "private, no-store" };

test("workflow shell steps have valid Bash syntax without executing deployment commands", async () => {
  const workflow = YAML.parse(await readFile(new URL("../.github/workflows/deploy.yml", import.meta.url), "utf8"));
  for (const step of workflow.jobs.deploy.steps.filter((step) => step.run)) {
    const result = spawnSync("bash", ["-n"], { input: step.run, encoding: "utf8" });
    assert.equal(result.status, 0, `${step.name}: ${result.stderr}`);
  }
});
test("deployment only targets main, serializes releases and validates before State then Web", async () => {
  const workflow = YAML.parse(await readFile(new URL("../.github/workflows/deploy.yml", import.meta.url), "utf8"));
  assert.deepEqual(workflow.on.push.branches, ["main"]);
  assert.ok(Object.hasOwn(workflow.on, "workflow_dispatch"));
  assert.equal(workflow.on.pull_request, undefined);
  assert.equal(workflow.on.pull_request_target, undefined);
  assert.deepEqual(workflow.permissions, { contents: "read" });
  assert.equal(workflow.concurrency["cancel-in-progress"], false);
  const job = workflow.jobs.deploy;
  assert.equal(job.if, "github.ref == 'refs/heads/main'");
  assert.equal(job.environment, "production");
  const managementSteps = job.steps.filter((step) => step.env?.OBG_KD_AZION_DEPLOY_TOKEN);
  assert.equal(managementSteps.length, 3);
  for (const step of managementSteps) {
    assert.equal(step.env.OBG_KD_AZION_DEPLOY_TOKEN, "${{ secrets.AZION_PERSONAL_TOKEN }}");
  }
  for (const step of job.steps.filter((step) => step.uses)) assert.match(step.uses, /@[0-9a-f]{40}$/);
  const commands = job.steps.filter((step) => step.run).map((step) => step.run);
  const publications = job.steps.filter((step) => step.run?.includes("azion deploy"));
  assert.equal(publications.length, 2);
  assert.equal(publications[0]["working-directory"], "apps/durable");
  assert.equal(publications[1]["working-directory"], "apps/web");
  const state = commands.indexOf(publications[0].run);
  const web = commands.lastIndexOf(publications[1].run);
  for (const check of ["pnpm test", "pnpm typecheck", "pnpm --filter @obg/kindle check"]) {
    assert.ok(commands.indexOf(check) >= 0 && commands.indexOf(check) < state, check);
  }
  assert.ok(state < commands.indexOf("node scripts/deploy.mjs smoke-state"));
  assert.ok(commands.indexOf("node scripts/deploy.mjs smoke-state") < web);
  assert.ok(web < commands.indexOf("node scripts/deploy.mjs smoke-web"));
  for (const step of publications) {
    assert.ok(step.run.includes("azion deploy --local --debug"));
    assert.equal(/--skip-(?:framework-)?build\b/.test(step.run), false);
  }
  assert.equal(commands.some((command) => /azion update function|esbuild|pnpm.*build|azion build/.test(command)), false);
  assert.ok(commands.indexOf("pnpm test:e2e") > web);
  assert.equal(commands.some((command) => /azion (create|delete|unlink)/.test(command)), false);
  for (const step of job.steps) {
    assert.notEqual(step.run?.includes("${{ secrets."), true);
    if (step.run?.includes("pnpm install") || step.run === "pnpm --filter @obg/durable build") {
      assert.equal(step.env?.OBG_KD_AZION_DEPLOY_TOKEN, undefined);
      assert.equal(step.env?.OBG_KD_API_KEY, undefined);
      assert.equal(step.env?.OBG_KD_DO_API_KEY, undefined);
    }
  }
});
test("preflight refuses missing settings, unsafe origins, first deploy and overlapping identities", () => {
  const env = envFor(), target = targetFor();
  const validate = (input = env, web = target, state = stateTargetFor()) => validateConfig(input, web, state);
  assert.doesNotThrow(() => validate());
  for (const key of Object.keys(env)) assert.throws(() => validate({ ...env, [key]: "" }), key);
  for (const value of ["http://state.example", "https://user:secret@state.example", "https://state.example/", "https://state.example?key=secret"]) {
    assert.throws(() => validate({ ...env, OBG_KD_DO_URL: value }));
  }
  assert.throws(() => validate({ ...env, OBG_KD_PUBLIC_ORIGIN: "https://unrelated.example" }));
  assert.throws(() => validate({ ...env, OBG_KD_DO_API_KEY: env.OBG_KD_API_KEY }));
  assert.throws(() => validate(env, { ...target, "not-first-run": false }));
  assert.throws(() => validate(env, { ...target, application: { id: 0 } }));
  assert.throws(() => validateConfig(env, target), /State target/);
  for (const invalid of [
    { ...stateTargetFor(), "not-first-run": false },
    { ...stateTargetFor(), application: target.application },
    { ...stateTargetFor(), workloads: target.workloads },
    { ...stateTargetFor(), bucket: "unexpected" },
    { ...stateTargetFor(), workloads: { ...stateTargetFor().workloads, url: "https://unrelated.example" } },
  ]) assert.throws(() => validate(env, target, invalid));
  // An unprovisioned Function ID in State metadata is the remaining "first deploy" marker.
  assert.doesNotThrow(() => validate(env, target, { ...stateTargetFor(), function: [{ id: 999, "instance-id": 204 }] }));
});
test("State is an initialized CLI project with a native ESM entry and no asset storage", async () => {
  const metadata = JSON.parse(await readFile(new URL("../apps/durable/azion/azion.json", import.meta.url), "utf8"));
  assert.equal(metadata.name, stateConfig.functions[0].name);
  assert.equal(metadata.preset, "typescript");
  if (metadata["not-first-run"]) assert.ok(metadata.function[0].id > 0);
  else assert.equal(metadata.application.id, 0);
  assert.equal(stateConfig.build.entry, "src/worker.ts");
  const base = { external: ["existing"] };
  const extended = stateConfig.build.extend(base);
  assert.equal(extended, base, "Azion builder requires in-place extension");
  assert.deepEqual(extended.entryPoints, { worker: "src/worker.ts" });
  assert.deepEqual(extended.external, ["existing", "azion:*", "node:*"]);
  assert.equal(extended.format, "esm");
  assert.equal(stateConfig.functions[0].path, "./functions/worker.js");
  assert.equal(stateConfig.storage, undefined);
  assert.equal(stateConfig.connectors, undefined);
  const pkg = JSON.parse(await readFile(new URL("../apps/durable/package.json", import.meta.url), "utf8"));
  assert.equal(pkg.scripts.build, "azion build --yes");
});
test("CLI build guard rejects missing named exports and native imports before publication", () => {
  const config = stateConfig.build.extend({});
  assert.equal(config.metafile, true);
  let onEnd;
  config.plugins.find((plugin) => plugin.name === "verify-native-state-entry").setup({
    onEnd(callback) { onEnd = callback; },
  });
  const output = {
    exports: ["DashboardObject", "default"],
    imports: [{ path: "azion:durable_objects", external: true }],
  };
  const check = (entry) => onEnd({ errors: [], metafile: { outputs: { ".edge/functions/worker.js": entry } } });
  assert.equal(check(output), undefined);
  for (const invalid of [
    { ...output, exports: ["default"] },
    { ...output, exports: ["DashboardObject"] },
    { ...output, imports: [] },
    { ...output, imports: [{ path: "azion:durable_objects", external: false }] },
  ]) assert.equal(check(invalid).errors.length, 1);
  assert.equal(onEnd({ errors: [], metafile: undefined }).errors.length, 1);
});
test("slide rendering loads fonts from static assets in memory, never the filesystem", async () => {
  const route = await readFile(new URL("../apps/web/app/api/slides/[id]/route.tsx", import.meta.url), "utf8");
  assert.equal(/node:fs|readFile\(/.test(route), false, "slide route must not read the filesystem at runtime");
  assert.match(route, /loadFonts\(origin\)/);
  assert.match(route, /new URL\(request\.url\)\.origin/);
  for (const file of ["Inter-Black.ttf", "NotoSans-Bold.ttf", "SpaceGrotesk-SemiBold.ttf"]) {
    await assert.doesNotReject(() => readFile(new URL(`../apps/web/public/fonts/${file}`, import.meta.url)));
  }
});
test("State smoke tests anonymous denial then authenticated native object access without writes", async (t) => {
  const env = envFor();
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    calls++;
    assert.equal(input, env.OBG_KD_DO_URL + "/servers");
    assert.equal(init.method, undefined);
    assert.equal(init.redirect, "manual");
    const key = new Headers(init.headers).get("x-api-key");
    if (!key) return new Response(null, { status: 401 });
    assert.equal(key, env.OBG_KD_DO_API_KEY);
    return Response.json([], { headers: privateHeaders });
  });
  await probeState(env);
  assert.equal(calls, 2);
});
test("Web smoke tests auth, non-degraded manifest, private PNG signature and dimensions", async (t) => {
  const env = envFor();
  const png = Buffer.alloc(24);
  Buffer.from("89504e470d0a1a0a", "hex").copy(png);
  png.writeUInt32BE(800, 16); png.writeUInt32BE(600, 20);
  let degraded = false, imagePath = "/api/slides/weather", width = 800;
  t.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    const url = new URL(input);
    assert.equal(url.origin, env.OBG_KD_PUBLIC_ORIGIN);
    const key = new Headers(init.headers).get("x-api-key");
    if (!key) return new Response(null, { status: 401 });
    assert.equal(key, env.OBG_KD_API_KEY);
    if (url.pathname === "/api/manifest") return Response.json({
      version: 1, width, height: 600, mode: "live", degraded, slides: [{ image: imagePath }],
    }, { headers: privateHeaders });
    return new Response(png, { headers: { ...privateHeaders, "Content-Type": "image/png" } });
  });
  await probeWeb(env);
  degraded = true;
  await assert.rejects(probeWeb(env), /degraded/);
  degraded = false; imagePath = "https://unrelated.example/image";
  await assert.rejects(probeWeb(env), /unsafe/);
  imagePath = "/api/slides/weather"; width = 600;
  await assert.rejects(probeWeb(env), /invalid/);
});
test("smoke failures do not echo response bodies or authentication secrets", async (t) => {
  const env = envFor();
  t.mock.method(globalThis, "fetch", async (_input: string, init: RequestInit) =>
    new Headers(init.headers).has("x-api-key") ? new Response(env.OBG_KD_DO_API_KEY, { status: 403 }) : new Response(null, { status: 401 }));
  await assert.rejects(probeState(env), (error: Error) =>
    error.message.includes("403") && !error.message.includes(env.OBG_KD_DO_API_KEY));
});
