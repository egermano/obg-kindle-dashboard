import type { Server } from "../../domain/types";
import { usedPercent, formatCapacity, shortHostName } from "../../domain/format";
import { Stack, Frame, Heading, Sparkline } from "../../components";
import { heavy, caption } from "../../theme";

export function ServerOverviewSlide({ server, timezone }: { server: Server; timezone: string }) {
  const memoryPercent = usedPercent({ usedGB: server.memoryUsedGB, totalGB: server.memoryTotalGB, path: "" });
  const collected = server.source === "telemetry" && server.sampledAt ? new Intl.DateTimeFormat("pt-BR", { timeZone: timezone, hour: "2-digit", minute: "2-digit" }).format(new Date(server.sampledAt)) : "DEMO 12:41";
  return <Stack style={{ width: 756 }}>
    <Heading note={`${server.status} / ${collected}`}>{shortHostName(server.name)} / GERAL.</Heading>
    <div style={{ display: "flex", gap: 12 }}>
      <Frame style={{ width: 244, height: 370, padding: 14, justifyContent: "space-between" }}>
        <span style={{ ...caption, borderBottom: "3px solid #000", paddingBottom: 10 }}>PROCESSADOR / CPU</span>
        <span style={{ ...heavy, fontSize: server.cpu >= 100 ? 72 : 85 }}>{server.cpu}%</span>
        <Stack style={{ gap: 8 }}><Sparkline samples={server.cpuHistory} /><span style={{ ...caption, fontSize: 11 }}>ÚLTIMAS 12 COLETAS</span></Stack>
        <span style={{ fontSize: 15, width: 208 }}>{server.role}</span>
      </Frame>
      <Frame dark style={{ width: 244, height: 370, padding: 14, justifyContent: "space-between" }}>
        <span style={{ ...caption, borderBottom: "3px solid #fff", paddingBottom: 10 }}>MEMÓRIA / RAM</span>
        <span style={{ ...heavy, fontSize: memoryPercent >= 100 ? 72 : 85 }}>{memoryPercent}%</span>
        <Stack style={{ gap: 10 }}><span style={{ ...heavy, fontSize: 37 }}>{formatCapacity(server.memoryUsedGB)}</span><span style={{ ...caption, fontSize: 12 }}>EM USO / {formatCapacity(server.memoryTotalGB)}</span></Stack>
        <span style={{ fontSize: 15 }}>{formatCapacity(server.memoryTotalGB - server.memoryUsedGB)} livres</span>
      </Frame>
      <Frame style={{ width: 244, height: 370, padding: 14, justifyContent: "space-between" }}>
        <span style={{ ...caption, borderBottom: "3px solid #000", paddingBottom: 10 }}>REDE / ATUAL</span>
        <Stack style={{ gap: 10 }}><span style={caption}>↑ UPLOAD</span><span style={{ ...heavy, fontSize: 55 }}>{server.networkUpMBps.toLocaleString("pt-BR")}</span><span style={{ ...caption, textTransform: "none" }}>MB/s</span></Stack>
        <Stack style={{ gap: 10, borderTop: "3px solid #000", paddingTop: 14 }}><span style={caption}>↓ DOWNLOAD</span><span style={{ ...heavy, fontSize: 55 }}>{server.networkDownMBps.toLocaleString("pt-BR")}</span><span style={{ ...caption, textTransform: "none" }}>MB/s</span></Stack>
      </Frame>
    </div>
  </Stack>;
}
