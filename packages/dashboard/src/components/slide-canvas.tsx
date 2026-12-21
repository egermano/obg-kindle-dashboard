import type { ReactNode } from "react";
import { row, caption, heavy, canvas } from "../theme";
import { Stack } from "./stack";
import { Badge } from "./badge";

export function SlideCanvas({ children, background, label, live, stale, index, total, sourceLabel, positionLabel }: {
  children: ReactNode; background: string; label: string; live: boolean; stale: boolean; index: number; total: number; sourceLabel?: string; positionLabel?: string;
}) {
  return <Stack style={{ width: canvas.width, height: canvas.height, padding: 18, border: "4px solid #000", background, color: "#000", fontFamily: "OBG", fontWeight: 700, boxSizing: "border-box" }}>
    <div style={{ ...row, height: 44, flexShrink: 0, background: "#000", color: "#fff", padding: "0 12px", marginBottom: 12 }}>
      <span style={{ ...heavy, fontSize: 25 }}>OBG / {label}</span>
      <svg width="58" height="22" viewBox="0 0 58 22"><path d="M0 22L22 0M14 22L36 0M28 22L50 0M42 22L64 0" stroke="#fff" strokeWidth="5" /></svg>
      <Badge style={{ fontSize: 11, padding: "4px 8px", transform: "rotate(-2deg)" }}>{sourceLabel ?? (live ? stale ? "COLETA ATRASADA" : "TELEMETRIA / HOST" : "DADOS FICTÍCIOS / DEMO")}</Badge>
    </div>
    <Stack style={{ height: canvas.contentHeight, width: canvas.contentWidth }}>{children}</Stack>
    <div style={{ ...row, height: 34, border: "3px solid #000", padding: "0 10px", marginTop: 10, flexShrink: 0 }}>
      <span style={{ ...caption, fontSize: 11 }}>OBG KINDLE DASHBOARD / {sourceLabel ?? (live ? "TELEMETRIA" : "MOCK EDITION")}</span>
      <span style={{ ...heavy, fontSize: 20 }}>{positionLabel ?? `${String(index + 1).padStart(2, "0")} — ${String(total).padStart(2, "0")}`}</span>
    </div>
  </Stack>;
}
