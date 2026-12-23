import { test } from "node:test";
import assert from "node:assert/strict";
import { usageLayout } from "../packages/dashboard/src/slides/usage/usage-layout.ts";

test("usage slide layout adapts to two, three and four providers inside 800x600", () => {
  const layouts = [2, 3, 4].map((count) => ({ count, layout: usageLayout(count) }));
  assert.deepEqual(layouts.map(({ layout }) => layout.mode), ["wide", "compact", "grid"]);
  for (const { count, layout } of layouts) {
    assert.ok(layout.rows * layout.columns >= count);
    const width = layout.columns * layout.cardWidth + (layout.columns - 1) * layout.gapX;
    const height = layout.rows * layout.cardHeight + (layout.rows - 1) * layout.gapY + 8;
    assert.equal(width, 756);
    assert.ok(height <= 378);
  }
  assert.equal(usageLayout(3).columns, 3);
  assert.equal(usageLayout(4).rows, 2);
});
