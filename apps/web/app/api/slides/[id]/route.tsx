import { ImageResponse } from "next/og";
import { dashboard, playlistFor, mock } from "@obg/dashboard";
import { Slide } from "@obg/dashboard/slides";
import { repository } from "../../../../lib/repository";
import { slideEnabled } from "../../../../lib/slides";
import { authorizeApi, dashboardId, privateHeaders } from "../../../../lib/access";
import { snapshot, applySnapshot } from "../../../../lib/durable";
import { log } from "../../../../../durable/src/log.ts";
import type { Server } from "@obg/dashboard";
import { currentOpenAIUsage, openAIUsageConfigured, OpenAIUsageError } from "../../../../lib/openai-usage";
import { currentZaiUsage, zaiUsageConfigured, ZaiUsageError } from "../../../../lib/zai-usage";
import { currentClaudeUsage, claudeUsageConfigured, ClaudeUsageError } from "../../../../lib/claude-usage";

// The serverless runtime has no project filesystem and cannot instantiate
// multi-megabyte embedded literals. Fonts live in the static asset bucket
// and are loaded once per isolate, fully in memory afterwards.
const FONT_FILES = ["Inter-Black.ttf", "NotoSans-Bold.ttf", "SpaceGrotesk-SemiBold.ttf"] as const;
type Fonts = [ArrayBuffer, ArrayBuffer, ArrayBuffer];
const fontStore = globalThis as typeof globalThis & { __obgFonts?: Map<string, Promise<Fonts>> };
function loadFonts(origin: string): Promise<Fonts> {
  const cache = (fontStore.__obgFonts ??= new Map());
  cache.get(origin) ?? cache.set(origin, Promise.all(FONT_FILES.map(async (file) => {
    const response = await fetch(new URL(`/fonts/${file}`, origin), { cache: "no-store" });
    if (!response.ok) throw new Error(`FONT_HTTP_${response.status}`);
    return response.arrayBuffer();
  })) as Promise<Fonts>);
  return cache.get(origin)!;
}

export const runtime = "nodejs";
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = authorizeApi(request);
  if (denied) return denied;
  const requestId = crypto.randomUUID();
  const started = Date.now();
  log("slide.request.started", { requestId });
  try {
    return await renderSlide((await context.params).id, requestId, started, new URL(request.url).origin);
  } catch (error) {
    log("slide.request.failed", { requestId, durationMs: Date.now() - started, error });
    return Response.json({ error: "Slide temporarily unavailable", requestId }, { status: 503, headers: privateHeaders });
  }
}

async function renderSlide(id: string, requestId: string, started: number, origin: string) {
  let servers: Server[] = [];
  const data = { ...mock, servers };
  const now = new Date();
  if (id === "weather" || id === "agenda" || /^agenda-\d+$/.test(id)) {
    try { applySnapshot(data, await snapshot(requestId), now); }
    catch (error) { log("slide.state.failed", { requestId, error }); applySnapshot(data, null, now); }
  } else if (id === "servers" || id.startsWith("servers-") || id.startsWith("disks-")) {
    try { servers = await repository(requestId).list(dashboardId()); data.servers = servers; }
    catch (error) { log("slide.telemetry.failed", { requestId, error }); data.serverMessage = "Não foi possível consultar o DO. Tente novamente."; }
  }
  const playlist = playlistFor(servers, data.agendaStatus ? data.agenda : []).filter(slideEnabled());
  const slide = playlist.find((slide) => slide.id === id);
  if (!slide && data.serverMessage) return Response.json({ error: "Telemetry temporarily unavailable" }, { status: 503, headers: privateHeaders });
  if (!slide) return Response.json({ error: "Unknown slide" }, { status: 404, headers: privateHeaders });
  const [display, body, labels] = await loadFonts(origin);
  log("slide.fonts.loaded", { requestId });
  if (slide.kind === "tokens") {
    // Each provider fails independently; one unavailable plan must not hide
    // the other providers' real numbers.
    const [openAIUsage, zaiUsage, claudeUsage] = await Promise.all([
      openAIUsageConfigured()
        ? currentOpenAIUsage(requestId).catch((error: unknown) => {
            if (!(error instanceof OpenAIUsageError)) throw error;
             log("tokens.openai.failed", { requestId, error });
            return null;
          })
        : null,
      zaiUsageConfigured()
        ? currentZaiUsage(requestId).catch((error: unknown) => {
            if (!(error instanceof ZaiUsageError)) throw error;
             log("tokens.zai.failed", { requestId, error });
            return null;
          })
        : null,
      claudeUsageConfigured()
        ? currentClaudeUsage(requestId).catch((error: unknown) => {
            if (!(error instanceof ClaudeUsageError)) throw error;
             log("tokens.claude.failed", { requestId, error });
            return null;
          })
        : null,
    ]);
    if (openAIUsage) data.tokens = data.tokens.map((provider) => provider.provider === "OpenAI" ? openAIUsage : provider);
    if (zaiUsage) data.tokens = data.tokens.map((provider) => provider.provider === "z.ai" ? zaiUsage : provider);
    if (claudeUsage) data.tokens = data.tokens.map((provider) => provider.provider === "Claude" ? claudeUsage : provider);
  }
  const tokenSources = slide.kind === "tokens" ? data.tokens.flatMap((provider) =>
    provider.source === "openai-codex" || provider.source === "zai-coding-plan" || provider.source === "claude-oauth" ? [provider.source] : []) : [];
  log("slide.render.started", { requestId, stage: slide.kind });
  const image = new ImageResponse(<Slide id={slide.id} data={data} servers={servers} playlist={playlist} now={now} standalone />, {
    width: dashboard.width,
    height: dashboard.height,
    fonts: [
      { name: "Inter", data: display, weight: 900, style: "normal" },
      { name: "OBG", data: body, weight: 700, style: "normal" },
      { name: "Space Grotesk", data: labels, weight: 600, style: "normal" },
    ],
    headers: { ...privateHeaders, "X-Request-Id": requestId, "X-Dashboard-Mode": slide.kind === "weather" || slide.kind === "agenda" ? "durable" : tokenSources.length ? tokenSources.join("+") : slide.kind === "servers" || slide.kind === "disks" ? "telemetry" : "mock" },
  });
  // Finish rendering within the error boundary; streaming failures must not
  // escape as an unexplained truncated PNG after headers have already been sent.
  const png = await image.arrayBuffer();
  log("slide.render.finished", { requestId, stage: slide.kind, durationMs: Date.now() - started, count: png.byteLength });
  return new Response(png, { headers: image.headers });
}
