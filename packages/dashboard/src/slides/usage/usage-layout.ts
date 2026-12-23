export type UsageLayoutMode = "wide" | "compact" | "grid";

export type UsageLayout = {
  mode: UsageLayoutMode;
  columns: number;
  rows: number;
  cardWidth: number;
  cardHeight: number;
  gapX: number;
  gapY: number;
};

const contentWidth = 756;
const contentHeight = 376; // 452px body minus the 62px heading and 14px margin.

// The slide supports two, three or four providers. More than four rows will
// simply shrink to keep the 800x600 frame valid if an unexpected count arrives.
export function usageLayout(providerCount: number): UsageLayout {
  const count = Math.max(1, Math.floor(providerCount));
  if (count <= 2) {
    return {
      mode: "wide",
      columns: count,
      rows: 1,
      cardWidth: count === 2 ? 370 : contentWidth,
      cardHeight: 370,
      gapX: 16,
      gapY: 0,
    };
  }
  if (count === 3) {
    return {
      mode: "compact",
      columns: 3,
      rows: 1,
      cardWidth: 244,
      cardHeight: 370,
      gapX: 12,
      gapY: 0,
    };
  }
  const columns = 2;
  const rows = Math.ceil(count / columns);
  const gapY = 12;
  const shadow = 8;
  const cardHeight = Math.floor((contentHeight - shadow - gapY * (rows - 1)) / rows);
  return {
    mode: "grid",
    columns,
    rows,
    cardWidth: count === 4 ? 370 : Math.floor((contentWidth - 16) / columns),
    cardHeight,
    gapX: 16,
    gapY,
  };
}
