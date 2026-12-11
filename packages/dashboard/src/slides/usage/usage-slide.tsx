import type { ProviderUsage } from "../../domain/types";
import { Stack, Frame, Heading, Meter } from "../../components";
import { row, caption, heavy } from "../../theme";

export function UsageSlide({ providers }: { providers: ProviderUsage[] }) {
  return <Stack style={{ width: 756 }}>
    <Heading note="PERCENTUAL UTILIZADO / DEMO">LIMITES DE USO.</Heading>
    <div style={{ display: "flex", gap: 16 }}>
      {providers.map((provider, i) => <Frame key={provider.provider} style={{ width: 370, height: 370, padding: 0 }}>
        <div style={{ ...row, height: 70, flexShrink: 0, background: i === 0 ? "#000" : "#fff", color: i === 0 ? "#fff" : "#000", borderBottom: "4px solid #000", padding: "10px 16px" }}>
          <span style={{ ...heavy, fontSize: 44 }}>{provider.provider}</span><span style={{ ...heavy, fontSize: 21 }}>0{i + 1}</span>
        </div>
        <Stack style={{ padding: "12px 16px", gap: 14 }}>
          {[
            { label: "JANELA / 5 HORAS", value: provider.fiveHourUsedPercent, reset: `RENOVA ÀS ${provider.fiveHourReset}` },
            { label: "LIMITE / SEMANAL", value: provider.weeklyUsedPercent, reset: `RENOVA ${provider.weeklyReset}` },
          ].map((window) => <Stack key={window.label} style={{ gap: 7 }}>
            <div style={row}><span style={caption}>{window.label}</span><span style={{ ...heavy, fontSize: 52 }}>{window.value}%</span></div>
            <Meter value={window.value} /><span style={{ ...caption, fontSize: 12 }}>{window.reset}</span>
          </Stack>)}
        </Stack>
      </Frame>)}
    </div>
  </Stack>;
}
