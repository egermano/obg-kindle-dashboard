import type { CSSProperties, ReactNode } from "react";
import { mock, diskPages, usedPercent, formatCapacity, pathLines, playlistFor, type PlaylistSlide, type Server, type Disk, type SlideId } from "./config";
import { dashboard } from "./config";

const row: CSSProperties = { display: "flex", alignItems: "center", justifyContent: "space-between" };
const column: CSSProperties = { display: "flex", flexDirection: "column" };
const heavy: CSSProperties = { fontFamily: "Inter", fontWeight: 900, textTransform: "uppercase", lineHeight: 1, letterSpacing: -1.5 };
const caption: CSSProperties = { fontFamily: "Space Grotesk", fontSize: 14, fontWeight: 600, textTransform: "uppercase", letterSpacing: 1 };

function Stack({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={{ ...column, flexShrink: 0, ...style }}>{children}</div>;
}

function Frame({ children, dark = false, style }: { children: ReactNode; dark?: boolean; style?: CSSProperties }) {
  return <Stack style={{
    border: "4px solid #000", background: dark ? "#000" : "#fff",
    color: dark ? "#fff" : "#000", padding: 14, boxShadow: "8px 8px 0 #000", ...style,
  }}>{children}</Stack>;
}

function Meter({ value }: { value: number }) {
  return <div style={{ display: "flex", width: "100%", height: 19, border: "3px solid #000", background: "#fff", flexShrink: 0 }}>
    <div style={{ width: `${value}%`, height: "100%", background: "#000" }} />
  </div>;
}

function Heading({ children, note }: { children: ReactNode; note: string }) {
  return <div style={{ ...row, width: 756, height: 62, borderBottom: "5px solid #000", marginBottom: 14 }}>
    <span style={{ ...heavy, fontSize: 42 }}>{children}</span>
    <span style={{ ...caption, fontSize: 12, maxWidth: 230, padding: "7px 9px", border: "3px solid #000", background: "#fff", boxShadow: "4px 4px 0 #000", transform: "rotate(2deg)", textAlign: "right" }}>{note}</span>
  </div>;
}

function Weather({ now }: { now: Date }) {
  const clock = new Intl.DateTimeFormat("pt-BR", { timeZone: dashboard.timezone, hour: "2-digit", minute: "2-digit" }).format(now);
  const date = new Intl.DateTimeFormat("pt-BR", { timeZone: dashboard.timezone, weekday: "long", day: "numeric", month: "long" }).format(now);
  return <div style={{ display: "flex", gap: 14, width: 756, height: 452 }}>
    <Stack style={{ width: 458, gap: 14 }}>
      <Frame style={{ width: 450, height: 282, justifyContent: "space-between" }}>
        <div style={row}><span style={{ ...caption, border: "3px solid #000", padding: "5px 8px" }}>AGORA / BRASIL</span><span style={{ ...caption, border: "3px solid #000", padding: "5px 7px", boxShadow: "4px 4px 0 #000", transform: "rotate(-3deg)" }}>UTC −03</span></div>
        <span style={{ ...heavy, fontSize: 128, letterSpacing: -7 }}>{clock}</span>
        <span style={{ ...caption, fontSize: 16 }}>{date}</span>
      </Frame>
      <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
        {mock.weather.forecast.map((day, i) => <Frame key={day.day} dark={i === 0} style={{ width: 146, height: 150, padding: 12, justifyContent: "space-between" }}>
          <span style={{ ...heavy, fontSize: 27 }}>{day.day}</span>
          <span style={{ ...heavy, fontSize: 43 }}>{day.high}°</span>
          <span style={{ ...caption, fontSize: 13 }}>MÍN. {day.low}°</span>
        </Frame>)}
      </div>
    </Stack>
    <Stack style={{ width: 284, gap: 14 }}>
      <Frame dark style={{ height: 282, justifyContent: "space-between" }}>
        <span style={{ ...heavy, fontSize: 28 }}>{mock.weather.city}</span>
        <span style={{ ...heavy, fontSize: 112 }}>{mock.weather.temperature}°</span>
        <span style={{ fontSize: 21, fontWeight: 700, lineHeight: 1.15 }}>{mock.weather.condition}</span>
      </Frame>
      <Frame style={{ height: 156, padding: 12, justifyContent: "space-between" }}>
        <div style={row}><span style={caption}>UMIDADE</span><span style={{ ...heavy, fontSize: 35 }}>{mock.weather.humidity}%</span></div>
        <div style={{ height: 3, width: "100%", background: "#000" }} />
        <div style={row}><span style={caption}>CHUVA</span><span style={{ ...heavy, fontSize: 35 }}>{mock.weather.rain}%</span></div>
      </Frame>
    </Stack>
  </div>;
}

function Agenda() {
  return <Stack style={{ width: 756 }}>
    <Heading note="QUINTA / 10 DEZEMBRO">AGENDA DO DIA.</Heading>
    <div style={{ display: "flex", gap: 14 }}>
      <Frame dark style={{ width: 178, height: 370, justifyContent: "space-between" }}>
        <span style={caption}>NA AGENDA</span>
        <span style={{ ...heavy, fontSize: 98 }}>04</span>
        <Stack style={{ gap: 6 }}><span style={{ ...heavy, fontSize: 17 }}>COMPROMISSOS.</span><span style={{ fontSize: 15 }}>Um bloco de cada vez.</span></Stack>
      </Frame>
      <Stack style={{ width: 564, gap: 10 }}>
        {mock.agenda.map((event, i) => <div key={event.time} style={{ display: "flex", height: 85, border: "3px solid #000", boxShadow: "4px 4px 0 #000" }}>
          <div style={{ ...column, justifyContent: "center", alignItems: "center", width: 112, flexShrink: 0, background: i === 1 ? "#000" : "#eee", color: i === 1 ? "#fff" : "#000", borderRight: "3px solid #000" }}>
            <span style={{ ...heavy, fontSize: 34 }}>{event.time}</span>
          </div>
          <Stack style={{ padding: "11px 14px", justifyContent: "space-between" }}>
            <span style={{ fontSize: 19, fontWeight: 700 }}>{event.title}</span>
            <span style={{ ...caption, fontSize: 12 }}>{event.detail}</span>
          </Stack>
        </div>)}
      </Stack>
    </div>
  </Stack>;
}

function Sparkline({ samples }: { samples: number[] }) {
  const points = samples.map((value, i) => `${i * 208 / Math.max(1, samples.length - 1)},${68 - Math.max(0, Math.min(100, value)) * 0.62}`).join(" ");
  return <svg width="208" height="76" viewBox="0 0 208 76">
    <path d="M0 70H208M0 38H208" stroke="#bbb" strokeWidth="1" />
    <polyline points={points} fill="none" stroke="#000" strokeWidth="4" strokeLinejoin="round" />
  </svg>;
}

function Servers({ server }: { server: Server }) {
  const memoryPercent = usedPercent({ usedGB: server.memoryUsedGB, totalGB: server.memoryTotalGB, path: "" });
  return <Stack style={{ width: 756 }}>
    <Heading note={`${server.status} / ${server.source === "telemetry" && server.sampledAt ? new Intl.DateTimeFormat("pt-BR", { timeZone: dashboard.timezone, hour: "2-digit", minute: "2-digit" }).format(new Date(server.sampledAt)) : "DEMO 12:41"}`}>{server.name.length > 12 ? `${server.name.slice(0,11)}…` : server.name} / GERAL.</Heading>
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
        <Stack style={{ gap: 10 }}><span style={caption}>↑ UPLOAD</span><span style={{ ...heavy, fontSize: 55 }}>{server.networkUpMBps.toLocaleString("pt-BR")}</span><span style={caption}>MB/s</span></Stack>
        <Stack style={{ gap: 10, borderTop: "3px solid #000", paddingTop: 14 }}><span style={caption}>↓ DOWNLOAD</span><span style={{ ...heavy, fontSize: 55 }}>{server.networkDownMBps.toLocaleString("pt-BR")}</span><span style={caption}>MB/s</span></Stack>
      </Frame>
    </div>
  </Stack>;
}

function DiskRing({ disk, dark }: { disk: Disk; dark: boolean }) {
  const percent = usedPercent(disk);
  const angle = percent / 100 * Math.PI * 2;
  const x = 52 + 44 * Math.sin(angle);
  const y = 52 - 44 * Math.cos(angle);
  const ink = dark ? "#fff" : "#000";
  return <div style={{ display: "flex", position: "relative", width: 104, height: 104, flexShrink: 0 }}>
    <svg width="104" height="104" viewBox="0 0 104 104">
      <circle cx="52" cy="52" r="44" fill="none" stroke={dark ? "#555" : "#ddd"} strokeWidth="9" />
      {percent === 100 ? <circle cx="52" cy="52" r="44" fill="none" stroke={ink} strokeWidth="9" /> :
        percent > 0 ? <path d={`M52 8 A44 44 0 ${percent > 50 ? 1 : 0} 1 ${x} ${y}`} fill="none" stroke={ink} strokeWidth="9" /> : null}
    </svg>
    <Stack style={{ position: "absolute", top: 27, left: 5, width: 94, alignItems: "center", gap: 4 }}>
      <span style={{ ...heavy, fontSize: 28 }}>{percent}%</span>
      <span style={{ ...caption, fontSize: 12, letterSpacing: 0 }}>{formatCapacity(disk.totalGB)}</span>
    </Stack>
  </div>;
}

function Disks({ server, page }: { server: Server; page: number }) {
  const pages = diskPages(server.disks);
  const disks = pages[page] ?? [];
  return <Stack style={{ width: 756 }}>
    <Heading note={`${server.stale ? "ATRASADO / " : ""}${server.disks.length} VOLUMES / ${page + 1} DE ${pages.length}`}>{server.name.length > 12 ? `${server.name.slice(0,11)}…` : server.name} / DISCOS.</Heading>
    <Stack style={{ gap: 12 }}>
      {[disks.slice(0, 4), disks.slice(4, 8)].filter((disks) => disks.length).map((group, rowIndex) =>
        <div key={rowIndex} style={{ display: "flex", gap: 12 }}>
          {group.map((disk) => {
            const dark = usedPercent(disk) >= 90;
            return <Frame key={disk.path} dark={dark} style={{ width: 180, height: 180, borderWidth: 3, padding: "6px 8px", boxShadow: "4px 4px 0 #000", alignItems: "center", justifyContent: "space-between" }}>
              <DiskRing disk={disk} dark={dark} />
              <Stack style={{ alignItems: "center", height: 31, justifyContent: "center" }}>{pathLines(disk.path).map((line, i) =>
                <span key={i} style={{ fontFamily: "Space Grotesk", fontSize: 12, fontWeight: 600 }}>{line}</span>)}</Stack>
              <span style={{ fontSize: 11 }}>{formatCapacity(disk.usedGB)} / {formatCapacity(disk.totalGB)}{dark ? " !" : ""}</span>
            </Frame>;
          })}
        </div>)}
    </Stack>
  </Stack>;
}

function Tokens() {
  return <Stack style={{ width: 756 }}>
    <Heading note="PERCENTUAL UTILIZADO / DEMO">LIMITES DE USO.</Heading>
    <div style={{ display: "flex", gap: 16 }}>
      {mock.tokens.map((provider, i) => <Frame key={provider.provider} style={{ width: 370, height: 370, padding: 0 }}>
        <div style={{ ...row, height: 70, flexShrink: 0, background: i === 0 ? "#000" : "#fff", color: i === 0 ? "#fff" : "#000", borderBottom: "4px solid #000", padding: "10px 16px" }}>
          <span style={{ ...heavy, fontSize: 44 }}>{provider.provider}</span>
          <span style={{ ...heavy, fontSize: 21 }}>0{i + 1}</span>
        </div>
        <Stack style={{ padding: "12px 16px", gap: 14 }}>
          {[
            { label: "JANELA / 5 HORAS", value: provider.fiveHourUsedPercent, reset: `RENOVA ÀS ${provider.fiveHourReset}` },
            { label: "LIMITE / SEMANAL", value: provider.weeklyUsedPercent, reset: `RENOVA ${provider.weeklyReset}` },
          ].map((window) => <Stack key={window.label} style={{ gap: 7 }}>
            <div style={row}><span style={caption}>{window.label}</span><span style={{ ...heavy, fontSize: 52 }}>{window.value}%</span></div>
            <Meter value={window.value} />
            <span style={{ ...caption, fontSize: 12 }}>{window.reset}</span>
          </Stack>)}
        </Stack>
      </Frame>)}
    </div>
  </Stack>;
}

export function Slide({ id, now = new Date(mock.updatedAt), servers = mock.servers, playlist = playlistFor(servers) }: { id: SlideId; now?: Date; servers?: Server[]; playlist?: PlaylistSlide[] }) {
  const index = playlist.findIndex((slide) => slide.id === id);
  const entry = playlist[index];
  const kind = entry.kind;
  const server = servers.find((server) => (server.serverId ?? server.name) === entry.serverId);
  const live = server?.source === "telemetry";
  const names = { weather: "TEMPO & CLIMA", agenda: "AGENDA", servers: "INFRAESTRUTURA", disks: "ARMAZENAMENTO", tokens: "OPENAI / Z.AI" };
  const grounds = { weather: "#eee", agenda: "#fff", servers: "#ddd", disks: "#eee", tokens: "#f5f5f5" };
  return <Stack style={{ width: 800, height: 600, padding: 18, border: "4px solid #000", background: grounds[kind], color: "#000", fontFamily: "OBG", fontWeight: 700, boxSizing: "border-box" }}>
    <div style={{ ...row, height: 44, flexShrink: 0, background: "#000", color: "#fff", padding: "0 12px", marginBottom: 12 }}>
      <span style={{ ...heavy, fontSize: 25 }}>OBG / {names[kind]}</span>
      <svg width="58" height="22" viewBox="0 0 58 22"><path d="M0 22L22 0M14 22L36 0M28 22L50 0M42 22L64 0" stroke="#fff" strokeWidth="5" /></svg>
      <span style={{ ...caption, fontSize: 11, border: "3px solid #000", padding: "4px 8px", background: "#fff", color: "#000", transform: "rotate(-2deg)" }}>{live ? server.stale ? "COLETA ATRASADA" : "TELEMETRIA / HOST" : "DADOS FICTÍCIOS / DEMO"}</span>
    </div>
    <Stack style={{ height: 452, width: 756 }}>
      {id === "weather" && <Weather now={now} />}
      {id === "agenda" && <Agenda />}
      {kind === "servers" && server && <Servers server={server} />}
      {kind === "disks" && server && <Disks server={server} page={"page" in entry ? entry.page ?? 0 : 0} />}
      {id === "tokens" && <Tokens />}
    </Stack>
    <div style={{ ...row, height: 34, border: "3px solid #000", padding: "0 10px", marginTop: 10, flexShrink: 0 }}>
      <span style={{ ...caption, fontSize: 11 }}>OBG KINDLE DASHBOARD / {live ? "TELEMETRIA" : "MOCK EDITION"}</span>
      <span style={{ ...heavy, fontSize: 20 }}>{String(index + 1).padStart(2, "0")} — {String(playlist.length).padStart(2, "0")}</span>
    </div>
  </Stack>;
}
