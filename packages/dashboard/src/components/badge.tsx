import type { CSSProperties, ReactNode } from "react";
import { caption } from "../theme";

export function Badge({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <span style={{ ...caption, fontSize: 12, maxWidth: 230, padding: "7px 9px", border: "3px solid #000", background: "#fff", color: "#000", boxShadow: "4px 4px 0 #000", ...style }}>{children}</span>;
}
