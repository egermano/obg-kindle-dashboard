import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateTelemetry, withFreshness, ValidationError } from "../packages/dashboard/src/telemetry.ts";
import { getManifest } from "../packages/dashboard/src/config.ts";
import { JsonTelemetryRepository } from "../apps/web/lib/repository.ts";

const now = new Date("2026-12-10T15:41:00Z");
function payload(serverId = "new-host") {
  return {
    serverId, name: "Novo servidor", sampledAt: now.toISOString(), cpu: 23,
    memory: { usedGB: 12, totalGB: 32 }, network: { upMBps: 2.4, downMBps: 18 },
    disks: [{ path: "/", totalGB: 100, usedGB: 42 }],
  };
}
test("invalid telemetry is rejected", () => {
  for (const invalid of [
    null, [], {}, { ...payload(), serverId: "../escape" }, { ...payload(), cpu: 101 },
    { ...payload(), cpu: NaN }, { ...payload(), name: "bad\nname" },
    { ...payload(), sampledAt: "2026-12-10" }, { ...payload(), sampledAt: "2099-01-01T00:00:00Z" },
    { ...payload(), memory: { usedGB: 100, totalGB: 32 } },
    { ...payload(), disks: [{ path: "/", totalGB: 0, usedGB: 0 }] },
    { ...payload(), disks: [{ path: "/", totalGB: 10, usedGB: 11 }] },
    { ...payload(), disks: [payload().disks[0], payload().disks[0]] },
    { ...payload(), disks: Array.from({ length: 65 }, (_, i) => ({ path: `/${i}`, totalGB: 10, usedGB: 1 })) },
  ]) assert.throws(() => validateTelemetry(invalid, now), ValidationError);
});

test("new host discovers slides, rename preserves IDs, duplicate/old samples are ignored", async () => {
  const dir = await mkdtemp(join(tmpdir(), "obg-repository-"));
  try {
    const repository = new JsonTelemetryRepository(join(dir, "state.json"), false, "desk");
    assert.equal((await repository.list("desk", now)).length, 0);
    const first = validateTelemetry(payload(), now);
    assert.equal(await repository.upsert("desk", first, now), "created");
    assert.equal(await repository.upsert("desk", first, now), "ignored");
    const initial = getManifest(await repository.list("desk", now), now);
    assert.equal(initial.slides.length, 5);
    const serverIds = initial.slides.filter((slide) => slide.serverId).map((slide) => slide.id);
    assert.deepEqual(serverIds, ["servers-new-host", "disks-new-host-1"]);
    const later = new Date(now.getTime() + 60_000);
    const updated = validateTelemetry({ ...payload(), name: "Hostname alterado", sampledAt: later.toISOString(), cpu: 77 }, later);
    assert.equal(await repository.upsert("desk", updated, later), "updated");
    assert.equal(await repository.upsert("desk", first, later), "ignored");
    const stored = await repository.list("desk", later);
    assert.equal(stored.length, 1);
    assert.equal(stored[0].name, "Hostname alterado");
    assert.deepEqual(stored[0].cpuHistory, [23, 77]);
    assert.deepEqual(getManifest(stored, later).slides.filter((slide) => slide.serverId).map((slide) => slide.id), serverIds);
    assert.equal((await repository.list("other-dashboard", later)).length, 0);
    assert.equal((await new JsonTelemetryRepository(join(dir, "state.json"), false, "desk").list("desk", later)).length, 1);
    const stale = withFreshness(stored[0], new Date(later.getTime() + 301_000));
    assert.equal(stale.stale, true);
    assert.equal(stale.status, "SEM DADOS RECENTES");
    assert.equal(getManifest([stale]).slides.length, 5);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("concurrent hosts, tenant isolation, automatic disk pagination", async () => {
  const dir = await mkdtemp(join(tmpdir(), "obg-concurrency-"));
  try {
    const repository = new JsonTelemetryRepository(join(dir, "state.json"), false, "desk");
    await Promise.all(Array.from({ length: 8 }, (_, i) => repository.upsert("desk", validateTelemetry(payload(`host-${i}`), now), now)));
    const servers = await repository.list("desk", now);
    assert.equal(servers.length, 8);
    await repository.upsert("other", validateTelemetry(payload("host-0"), now), now);
    assert.equal((await repository.list("desk", now)).length, 8);
    assert.equal((await repository.list("other", now)).length, 1);
    const later = new Date(now.getTime() + 60_000);
    await repository.upsert("desk", validateTelemetry({
      ...payload("host-0"), sampledAt: later.toISOString(),
      disks: Array.from({ length: 9 }, (_, i) => ({ path: `/disk/${i}`, usedGB: i, totalGB: 10 })),
    }, later), later);
    const slides = getManifest(await repository.list("desk", later), later).slides.filter((slide) => slide.serverId === "host-0");
    assert.equal(slides.length, 3);
    assert.deepEqual(slides.map((slide) => slide.durationSeconds), [30, 30, 30]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
