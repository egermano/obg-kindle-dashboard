import type { CSSProperties, ReactNode } from "react";
import { column } from "../theme";

export function Stack({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={{ ...column, flexShrink: 0, ...style }}>{children}</div>;
}
