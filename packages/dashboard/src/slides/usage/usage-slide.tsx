import type { ProviderUsage } from "../../domain/types";
import { Stack, Frame, Heading, Meter } from "../../components";
import { row, caption, heavy } from "../../theme";

function isLive(provider: ProviderUsage): boolean {
  return provider.source === "openai-codex" || provider.source === "zai-coding-plan";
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
  const openAI = providers.some((provider) => provider.source === "openai-codex");
  const zai = providers.some((provider) => provider.source === "zai-coding-plan");
  if (openAI && zai) return "OPENAI + Z.AI / DIRETO";
  if (zai) return "Z.AI / PLANO GLM";
  if (openAI) return "OPENAI / PLANO CODEX";
  return "PERCENTUAL UTILIZADO / DEMO";
}

function planLabel(provider: ProviderUsage): string {
  if (provider.source === "openai-codex") return `PLANO ${provider.plan ?? "CODEX"}`;
  if (provider.source === "zai-coding-plan") return `PLANO ${provider.plan ?? "GLM"}`;
  return "DEMO";
}

export function UsageSlide({ providers, timezone, now }: { providers: ProviderUsage[]; timezone: string; now: Date }) {
  return <Stack style={{ width: 756 }}>
    <Heading note={headingNote(providers)}>LIMITES DE USO.</Heading>
    <div style={{ display: "flex", gap: 16 }}>
      {providers.map((provider, i) => {
        const sampled = sampledLabel(provider, timezone, now);
        return <Frame key={provider.provider} style={{ width: 370, height: 370, padding: 0 }}>
          <div style={{ ...row, height: 70, flexShrink: 0, background: i === 0 ? "#000" : "#fff", color: i === 0 ? "#fff" : "#000", borderBottom: "4px solid #000", padding: "10px 16px" }}>
            <span style={{ ...heavy, fontSize: 44 }}>{provider.provider}</span>
            <Stack style={{ alignItems: "flex-end", gap: 3 }}>
              <span style={{ ...heavy, fontSize: 21 }}>0{i + 1}</span>
              <span style={{ ...caption, fontSize: 9 }}>{planLabel(provider)}</span>
            </Stack>
          </div>
          <Stack style={{ padding: "12px 16px", gap: 12 }}>
            {provider.limitReached && <span style={{ ...caption, fontSize: 10, alignSelf: "flex-start", padding: "3px 6px", background: "#000", color: "#fff" }}>LIMITE ATINGIDO / AGUARDE RENOVAÇÃO</span>}
            {[
              { label: "JANELA / 5 HORAS", value: provider.fiveHourUsedPercent, available: provider.fiveHourAvailable !== false, reset: `RENOVA ÀS ${provider.fiveHourReset}` },
              { label: "LIMITE / SEMANAL", value: provider.weeklyUsedPercent, available: provider.weeklyAvailable !== false, reset: `RENOVA ${provider.weeklyReset}` },
            ].map((window) => <Stack key={window.label} style={{ gap: 7 }}>
              <div style={row}><span style={caption}>{window.label}</span><span style={{ ...heavy, fontSize: 52 }}>{window.available ? `${window.value}%` : "—"}</span></div>
              <Meter value={window.available ? window.value : 0} />
              <span style={{ ...caption, fontSize: 12 }}>{window.reset}</span>
            </Stack>)}
            <span style={{ ...caption, fontSize: 9, letterSpacing: 0.5 }}>{sampled ? (sampled.stale ? `COLETA ATRASADA / ${sampled.label}` : `COLETA / ${sampled.label} · CONSULTA DIRETA`) : isLive(provider) ? "COLETA INDISPONÍVEL" : "DADOS FICTÍCIOS / DEMO"}</span>
          </Stack>
        </Frame>;
      })}
    </div>
  </Stack>;
}
