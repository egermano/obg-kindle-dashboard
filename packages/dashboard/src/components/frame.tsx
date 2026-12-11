import type { CSSProperties, ReactNode } from "react";
import { Stack } from "./stack";

export function Frame({ children, dark = false, style }: { children: ReactNode; dark?: boolean; style?: CSSProperties }) {
  return <Stack style={{
    border: "4px solid #000", background: dark ? "#000" : "#fff",
    color: dark ? "#fff" : "#000", padding: 14, boxShadow: "8px 8px 0 #000", ...style,
  }}>{children}</Stack>;
}
