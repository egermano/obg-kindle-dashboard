import type { Server } from "../../domain/types";
import { diskPages, shortHostName } from "../../domain/format";
import { Stack, Heading } from "../../components";
import { DiskCard } from "./disk-card";

export function StorageSlide({ server, page }: { server: Server; page: number }) {
  const pages = diskPages(server.disks);
  const disks = pages[page] ?? [];
  return <Stack style={{ width: 756 }}>
    <Heading note={`${server.stale ? "ATRASADO / " : ""}${server.disks.length} VOLUMES / ${page + 1} DE ${pages.length}`}>{shortHostName(server.name)} / DISCOS.</Heading>
    <Stack style={{ gap: 12 }}>{[disks.slice(0, 4), disks.slice(4, 8)].filter((disks) => disks.length).map((group, rowIndex) =>
      <div key={rowIndex} style={{ display: "flex", gap: 12 }}>{group.map((disk) => <DiskCard key={disk.path} disk={disk} />)}</div>)}</Stack>
  </Stack>;
}
