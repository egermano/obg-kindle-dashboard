import { Stack } from "./stack";
import { heavy } from "../theme";

export function DataMessage({ title, detail }: { title: string; detail: string }) {
  return <Stack style={{ width: 756, padding: "60px 24px", gap: 24 }}>
    <span style={{ ...heavy, fontSize: 42 }}>{title}</span>
    <span style={{ fontSize: 22 }}>{detail}</span>
  </Stack>;
}
