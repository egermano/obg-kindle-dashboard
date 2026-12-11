import type { ReactNode } from "react";
import { Stack } from "./stack";

export function UsageRing({ value, dark = false, children }: { value: number; dark?: boolean; children: ReactNode }) {
  const percent = Math.max(0, Math.min(100, value));
  const angle = percent / 100 * Math.PI * 2;
  const x = 52 + 44 * Math.sin(angle);
  const y = 52 - 44 * Math.cos(angle);
  const ink = dark ? "#fff" : "#000";
  return <div style={{ display: "flex", position: "relative", width: 104, height: 104, flexShrink: 0 }}>
    <svg width="104" height="104" viewBox="0 0 104 104">
      <circle cx="52" cy="52" r="44" fill="none" stroke={dark ? "#555" : "#ddd"} strokeWidth="9" />
      {percent === 100 ? <circle cx="52" cy="52" r="44" fill="none" stroke={ink} strokeWidth="9" /> :
        percent > 0 ? <path d={`M52 8 A44 44 0 ${percent > 50 ? 1 : 0} 1 ${x} ${y}`} fill="none" stroke={ink} strokeWidth="9" /> : null}
    </svg>
    <Stack style={{ position: "absolute", top: 27, left: 5, width: 94, alignItems: "center", gap: 4 }}>{children}</Stack>
  </div>;
}
