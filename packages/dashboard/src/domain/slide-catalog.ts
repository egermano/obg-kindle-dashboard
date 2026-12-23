// Serializable metadata: no React, runtime adapters, fixtures or storage dependencies.
export const slideCatalog = {
  weather: { label: "TEMPO & CLIMA", background: "#eee", durationSeconds: 60 },
  agenda: { label: "AGENDA", background: "#fff", durationSeconds: 60 },
  servers: { label: "INFRAESTRUTURA", background: "#ddd", durationSeconds: 30 },
  disks: { label: "ARMAZENAMENTO", background: "#eee", durationSeconds: 30 },
  tokens: { label: "USO / PROVEDORES", background: "#f5f5f5", durationSeconds: 60 },
} as const;
export type SlideKind = keyof typeof slideCatalog;
