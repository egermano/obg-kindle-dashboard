import type { Disk } from "../../domain/types";
import { usedPercent, formatCapacity, pathLines } from "../../domain/format";
import { Frame, Stack, UsageRing } from "../../components";
import { heavy, caption } from "../../theme";

export function DiskCard({ disk }: { disk: Disk }) {
  const percent = usedPercent(disk);
  const dark = percent >= 90;
  return <Frame dark={dark} style={{ width: 180, height: 180, borderWidth: 3, padding: "6px 8px", boxShadow: "4px 4px 0 #000", alignItems: "center", justifyContent: "space-between" }}>
    <UsageRing value={percent} dark={dark}>
      <span style={{ ...heavy, fontSize: 28 }}>{percent}%</span>
      <span style={{ ...caption, fontSize: 12, letterSpacing: 0 }}>{formatCapacity(disk.totalGB)}</span>
    </UsageRing>
    <Stack style={{ alignItems: "center", height: 31, justifyContent: "center" }}>{pathLines(disk.path).map((line, i) =>
      <span key={i} style={{ fontFamily: "Space Grotesk", fontSize: 12, fontWeight: 600 }}>{line}</span>)}</Stack>
    <span style={{ fontSize: 11 }}>{formatCapacity(disk.usedGB)} / {formatCapacity(disk.totalGB)}{dark ? " !" : ""}</span>
  </Frame>;
}
