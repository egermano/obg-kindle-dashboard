import { test } from "node:test";
import assert from "node:assert/strict";
import { dashboard, getManifest, isSlideId, mock, diskPages, usedPercent, pathLines, serverPlaylist } from "../packages/dashboard/src/config.ts";

test("playlist has unique slides with positive durations", () => {
  const manifest = getManifest();
  assert.equal(manifest.slides.length, 9);
  assert.equal(new Set(manifest.slides.map((slide) => slide.id)).size, manifest.slides.length);
  for (const slide of manifest.slides) {
    assert.ok(slide.durationSeconds > 0);
    assert.ok(isSlideId(slide.id));
    assert.equal(slide.image, `/api/slides/${slide.id}`);
  }
});

test("server slides last 30 seconds; remaining slides last 60", () => {
  for (const slide of dashboard.playlist) {
    assert.equal(slide.durationSeconds, slide.kind === "servers" || slide.kind === "disks" ? 30 : 60);
  }
});

test("every host overview is immediately followed by its disks", () => {
  for (const server of mock.servers) {
    const index = dashboard.playlist.findIndex((slide) => "serverName" in slide && slide.serverName === server.name && slide.kind === "servers");
    const next = dashboard.playlist[index + 1];
    assert.equal(next.kind, "disks");
    assert.ok("serverName" in next && next.serverName === server.name);
  }
});

test("disk pages preserve every disk in groups of eight", () => {
  for (const count of [0, 1, 8, 9, 16, 17]) {
    const disks = Array.from({ length: count }, (_, i) => i);
    const pages = diskPages(disks);
    assert.deepEqual(pages.flat(), disks);
    assert.ok(pages.every((page) => page.length <= 8));
    assert.equal(pages.length, Math.ceil(count / 8));
  }
  const server = { ...mock.servers[0], disks: Array.from({ length: 17 }, (_, i) => ({ path: `/disk/${i}`, totalGB: 100, usedGB: i })) };
  const slides = serverPlaylist([server]);
  assert.equal(slides.length, 4);
  assert.equal(new Set(slides.map((slide) => slide.id)).size, 4);
  assert.deepEqual(slides.slice(1).map((slide) => slide.page), [0, 1, 2]);
});

test("ring percentages are clamped, including zero capacity", () => {
  for (const [usedGB, totalGB, expected] of [[0, 100, 0], [100, 100, 100], [200, 100, 100], [-1, 100, 0], [3, 4, 75], [1, 0, 0]]) {
    assert.equal(usedPercent({ path: "/", usedGB, totalGB }), expected);
  }
});

test("long paths use at most two bounded lines", () => {
  for (const path of ["/", "/mnt/fast-cache/nvme", "/very/long/mount/path/that/needs/more/than/two/lines"]) {
    const lines = pathLines(path);
    assert.ok(lines.length <= 2);
    assert.ok(lines.every((line) => line.length <= 19));
  }
});
test("image target matches Kindle Touch", () => {
  assert.equal(dashboard.width, 800);
  assert.equal(dashboard.height, 600);
});
test("invalid slide IDs are rejected", () => {
  for (const id of ["", "../weather", "unknown", "WEATHER"]) assert.equal(isSlideId(id), false);
});
test("demo is explicit and providers are OpenAI, z.ai and Claude", () => {
  assert.equal(getManifest().mode, "mock");
  assert.deepEqual(mock.tokens.map((provider) => provider.provider), ["OpenAI", "z.ai", "Claude"]);
  for (const provider of mock.tokens) {
    for (const value of [provider.fiveHourUsedPercent, provider.weeklyUsedPercent]) {
      assert.ok(value >= 0 && value <= 100);
    }
    assert.ok(provider.fiveHourReset);
    assert.ok(provider.weeklyReset);
  }
});
