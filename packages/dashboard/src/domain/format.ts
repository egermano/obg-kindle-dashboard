import type { Disk } from "./types.ts";

export function diskPages<T>(disks: readonly T[]): T[][] {
  const pages: T[][] = [];
  for (let i = 0; i < disks.length; i += 8) pages.push(disks.slice(i, i + 8));
  return pages;
}
export function usedPercent(disk: Disk): number {
  if (disk.totalGB <= 0) return 0;
  return Math.round(Math.max(0, Math.min(100, disk.usedGB / disk.totalGB * 100)));
}
export function formatCapacity(gb: number): string {
  return gb >= 1000 ? `${Number((gb / 1000).toFixed(2)).toLocaleString("pt-BR")} TB` : `${Number(gb.toFixed(1)).toLocaleString("pt-BR")} GB`;
}
export function pathLines(path: string, width = 19): string[] {
  const lines: string[] = [];
  let remaining = path;
  while (remaining.length > width) {
    const separator = remaining.lastIndexOf("/", width);
    const cut = separator >= width / 2 ? separator : width;
    lines.push(remaining.slice(0, cut));
    remaining = remaining.slice(cut);
  }
  if (remaining) lines.push(remaining);
  if (lines.length > 2) return [lines[0], `${lines[1].slice(0, width - 1)}…`];
  return lines;
}
export function shortHostName(name: string): string {
  return name.length > 12 ? `${name.slice(0, 11)}…` : name;
}
