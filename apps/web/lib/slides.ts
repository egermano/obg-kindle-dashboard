import { slideCatalog } from "../../../packages/dashboard/src/domain/slide-catalog.ts";

export function slideEnabled(value = process.env.OBG_KD_DISABLED_SLIDES ?? "") {
  const disabled = new Set(value.split(",").map(s => s.trim()).filter(Boolean));
  for (const kind of disabled) {
    if (!Object.hasOwn(slideCatalog, kind)) throw new Error("Invalid OBG_KD_DISABLED_SLIDES");
  }
  return (slide: { kind: string }) => !disabled.has(slide.kind);
}
