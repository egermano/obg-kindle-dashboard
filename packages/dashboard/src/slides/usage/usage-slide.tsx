import type { ProviderUsage } from "../../domain/types";
import { Stack, Frame, Heading, Meter } from "../../components";
import { row, caption, heavy } from "../../theme";
import { usageLayout, type UsageLayout } from "./usage-layout";

type UsageWindow = {
  label: string;
  value: number;
  available: boolean;
  reset: string;
};

function isLive(provider: ProviderUsage): boolean {
  return provider.source === "openai-codex" || provider.source === "zai-coding-plan" || provider.source === "claude-oauth";
}

function liveName(provider: ProviderUsage): string | null {
  if (provider.source === "openai-codex") return "OPENAI";
  if (provider.source === "zai-coding-plan") return "Z.AI";
  if (provider.source === "claude-oauth") return "CLAUDE";
  return null;
}

function sampledLabel(provider: ProviderUsage, timezone: string, now: Date): { label: string; stale: boolean } | null {
  if (!isLive(provider) || !provider.sampledAt) return null;
  const sampled = new Date(provider.sampledAt);
  if (Number.isNaN(sampled.getTime())) return null;
  return {
    label: new Intl.DateTimeFormat("pt-BR", {
      timeZone: timezone, hour: "2-digit", minute: "2-digit",
    }).format(sampled),
    stale: now.getTime() - sampled.getTime() > 5 * 60 * 1000,
  };
}

function headingNote(providers: ProviderUsage[]): string {
  const names = [...new Set(providers.flatMap((provider) => {
    const name = liveName(provider);
    return name ? [name] : [];
  }))];
  if (!names.length) return "PERCENTUAL UTILIZADO / DEMO";
  if (names.length === 1) {
    if (names[0] === "OPENAI") return "OPENAI / PLANO CODEX";
    if (names[0] === "Z.AI") return "Z.AI / PLANO GLM";
    const claude = providers.find((provider) => provider.source === "claude-oauth");
    return `CLAUDE / PLANO ${claude?.plan ?? "CLAUDE"}`;
  }
  if (names.length === 2) return `${names.join(" + ")} / DIRETO`;
  return `${names.length} PROVEDORES / DIRETO`;
}

function planLabel(provider: ProviderUsage): string {
  if (provider.source === "openai-codex") return `PLANO ${provider.plan ?? "CODEX"}`;
  if (provider.source === "zai-coding-plan") return `PLANO ${provider.plan ?? "GLM"}`;
  if (provider.source === "claude-oauth") return `PLANO ${provider.plan ?? "CLAUDE"}`;
  return "DEMO";
}

function windowsFor(provider: ProviderUsage): UsageWindow[] {
  return [
    {
      label: "JANELA / 5 HORAS",
      value: provider.fiveHourUsedPercent,
      available: provider.fiveHourAvailable !== false,
      reset: `RENOVA ÀS ${provider.fiveHourReset}`,
    },
    {
      label: "LIMITE / SEMANAL",
      value: provider.weeklyUsedPercent,
      available: provider.weeklyAvailable !== false,
      reset: `RENOVA ${provider.weeklyReset}`,
    },
  ];
}

function statusText(provider: ProviderUsage, timezone: string, now: Date): string {
  const sampled = sampledLabel(provider, timezone, now);
  if (sampled) return sampled.stale ? `COLETA ATRASADA / ${sampled.label}` : `COLETA / ${sampled.label} · CONSULTA DIRETA`;
  return isLive(provider) ? "COLETA INDISPONÍVEL" : "DADOS FICTÍCIOS / DEMO";
}

function ProviderHeader({ provider, index, layout }: { provider: ProviderUsage; index: number; layout: UsageLayout }) {
  const sizes = layout.mode === "wide"
    ? { height: 70, padding: "10px 16px", name: 44, number: 21, plan: 9, gap: 3 }
    : layout.mode === "compact"
      ? { height: 64, padding: "8px 10px", name: 32, number: 19, plan: 9, gap: 2 }
      : { height: 44, padding: "5px 12px", name: 30, number: 17, plan: 8, gap: 1 };
  return <div style={{
    ...row, height: sizes.height, flexShrink: 0,
    background: index === 0 ? "#000" : "#fff", color: index === 0 ? "#fff" : "#000",
    borderBottom: "4px solid #000", padding: sizes.padding,
  }}>
    <span style={{ ...heavy, fontSize: sizes.name }}>{provider.provider}</span>
    <Stack style={{ alignItems: "flex-end", gap: sizes.gap }}>
      <span style={{ ...heavy, fontSize: sizes.number }}>0{index + 1}</span>
      <span style={{ ...caption, fontSize: sizes.plan }}>{planLabel(provider)}</span>
    </Stack>
  </div>;
}

function ProviderCard({ provider, index, layout, timezone, now }: {
  provider: ProviderUsage; index: number; layout: UsageLayout; timezone: string; now: Date;
}) {
  const windows = windowsFor(provider);
  const status = statusText(provider, timezone, now);
  return <Frame style={{ width: layout.cardWidth, height: layout.cardHeight, padding: 0 }}>
    <ProviderHeader provider={provider} index={index} layout={layout} />
    {layout.mode === "wide" && <Stack style={{ padding: "12px 16px", gap: 12 }}>
      {provider.limitReached && <span style={{ ...caption, fontSize: 10, alignSelf: "flex-start", padding: "3px 6px", background: "#000", color: "#fff" }}>LIMITE ATINGIDO / AGUARDE RENOVAÇÃO</span>}
      {windows.map((window) => <Stack key={window.label} style={{ gap: 7 }}>
        <div style={row}><span style={caption}>{window.label}</span><span style={{ ...heavy, fontSize: 52 }}>{window.available ? `${window.value}%` : "—"}</span></div>
        <Meter value={window.available ? window.value : 0} />
        <span style={{ ...caption, fontSize: 12 }}>{window.reset}</span>
      </Stack>)}
      <span style={{ ...caption, fontSize: 9, letterSpacing: 0.5 }}>{status}</span>
    </Stack>}
    {layout.mode === "compact" && <Stack style={{ flex: 1, padding: "12px", gap: 10, justifyContent: "space-between" }}>
      <Stack style={{ gap: 12 }}>
        {provider.limitReached && <span style={{ ...caption, fontSize: 9, alignSelf: "flex-start", padding: "3px 6px", background: "#000", color: "#fff" }}>LIMITE ATINGIDO</span>}
        {windows.map((window) => <Stack key={window.label} style={{ gap: 5 }}>
          <span style={{ ...caption, fontSize: 11, letterSpacing: 0.6 }}>{window.label}</span>
          <span style={{ ...heavy, fontSize: 46 }}>{window.available ? `${window.value}%` : "—"}</span>
          <Meter value={window.available ? window.value : 0} />
          <span style={{ ...caption, fontSize: 10 }}>{window.reset}</span>
        </Stack>)}
      </Stack>
      <span style={{ ...caption, fontSize: 9, letterSpacing: 0.3 }}>{status}</span>
    </Stack>}
    {layout.mode === "grid" && <Stack style={{ flex: 1, padding: "6px 12px 8px", gap: 4, justifyContent: "space-between" }}>
      <div style={{ display: "flex", gap: 12 }}>
        {windows.map((window) => <Stack key={window.label} style={{ width: 163, gap: 3 }}>
          <span style={{ ...caption, fontSize: 10, letterSpacing: 0.4 }}>{window.label}</span>
          <span style={{ ...heavy, fontSize: 36 }}>{window.available ? `${window.value}%` : "—"}</span>
          <Meter value={window.available ? window.value : 0} />
          <span style={{ ...caption, fontSize: 10, letterSpacing: 0.3 }}>{window.reset}</span>
        </Stack>)}
      </div>
      {provider.limitReached
        ? <span style={{ ...caption, fontSize: 8.5, letterSpacing: 0.2, background: "#000", color: "#fff", padding: "2px 5px" }}>LIMITE ATINGIDO · {status}</span>
        : <span style={{ ...caption, fontSize: 8.5, letterSpacing: 0.2 }}>{status}</span>}
    </Stack>}
  </Frame>;
}

export function UsageSlide({ providers, timezone, now }: { providers: ProviderUsage[]; timezone: string; now: Date }) {
  const layout = usageLayout(providers.length);
  const rows = Array.from({ length: layout.rows }, (_, rowIndex) =>
    providers.slice(rowIndex * layout.columns, (rowIndex + 1) * layout.columns));
  return <Stack style={{ width: 756 }}>
    <Heading note={headingNote(providers)}>LIMITES DE USO.</Heading>
    <Stack style={{ gap: layout.gapY }}>
      {rows.map((rowProviders, rowIndex) => <div key={rowIndex} style={{ display: "flex", gap: layout.gapX }}>
        {rowProviders.map((provider, columnIndex) => {
          const index = rowIndex * layout.columns + columnIndex;
          return <ProviderCard key={`${provider.provider}-${index}`} provider={provider} index={index}
            layout={layout} timezone={timezone} now={now} />;
        })}
      </div>)}
    </Stack>
  </Stack>;
}
