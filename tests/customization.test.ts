import { test } from "node:test";
import assert from "node:assert/strict";
import { targets } from "../scripts/setup.mjs";
import { slideEnabled } from "../apps/web/lib/slides.ts";
import { getManifest } from "../packages/dashboard/src/playlist.ts";

test("instalação usa nomes separados, domínio opcional só na Web e rejeita entradas inválidas", () => {
  assert.deepEqual(targets("meu-painel").map(t => t.name), ["meu-painel-state", "meu-painel"]);
  assert.deepEqual(targets("meu-painel", "web.example").map(t => t.domain), ["", "web.example"]);
  for (const input of ["obg-kindle-dashboard", "../test", "abc'"]) assert.throws(() => targets(input));
  assert.throws(() => targets("painel", "https://web.example/"));
});

test("filtro remove todas as páginas do tipo sem alterar a demonstração", () => {
  const { slides } = getManifest();
  const active = slides.filter(slideEnabled("disks, tokens,agenda"));
  assert.deepEqual(active.map(s => s.kind), ["weather", "servers", "servers", "servers"]);
  assert.equal(slides.filter(slideEnabled("")).length, slides.length);
  assert.throws(() => slideEnabled("discos"));
});
