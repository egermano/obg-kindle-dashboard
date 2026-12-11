export function Sparkline({ samples }: { samples: number[] }) {
  const points = samples.map((value, i) => `${i * 208 / Math.max(1, samples.length - 1)},${68 - Math.max(0, Math.min(100, value)) * 0.62}`).join(" ");
  return <svg width="208" height="76" viewBox="0 0 208 76">
    <path d="M0 70H208M0 38H208" stroke="#bbb" strokeWidth="1" />
    <polyline points={points} fill="none" stroke="#000" strokeWidth="4" strokeLinejoin="round" />
  </svg>;
}
