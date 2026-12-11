import type { ReactNode } from "react";
import { row, heavy, canvas } from "../theme";
import { Badge } from "./badge";

export function Heading({ children, note }: { children: ReactNode; note: string }) {
  return <div style={{ ...row, width: canvas.contentWidth, height: 62, borderBottom: "5px solid #000", marginBottom: 14 }}>
    <span style={{ ...heavy, fontSize: 42 }}>{children}</span>
    <Badge style={{ textAlign: "right", transform: "rotate(2deg)" }}>{note}</Badge>
  </div>;
}
