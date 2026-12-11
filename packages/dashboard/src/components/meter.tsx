export function Meter({ value }: { value: number }) {
  return <div style={{ display: "flex", width: "100%", height: 19, border: "3px solid #000", background: "#fff", flexShrink: 0 }}>
    <div style={{ width: `${Math.max(0, Math.min(100, value))}%`, height: "100%", background: "#000" }} />
  </div>;
}
