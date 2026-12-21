import type { Appointment, AgendaStatus } from "../../domain/types";
import { agendaPages, overlaps } from "../../domain/agenda";
import { Stack } from "../../components";
import { heavy, caption } from "../../theme";

function short(text: string, limit: number) {
  // Calendar emoji must not trigger remote emoji/CDN requests during PNG rendering.
  const printable = text.replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\uFE0F\u200D\u20E3]/gu, "")
    .replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  return printable.length > limit ? printable.slice(0, limit - 1) + "…" : printable;
}
export function AgendaSlide({ events, dateLabel, page = 0, status }: {
  events: Appointment[]; dateLabel: string; page?: number; status?: AgendaStatus;
}) {
  const pages = agendaPages(events);
  const visible = pages[page] ?? [];
  const updated = status?.updatedAt ? new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit",
  }).format(new Date(status.updatedAt)) : "—";
  return <Stack style={{ width: 756, height: 452, gap: 7 }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "4px solid #000", height: 48, flexShrink: 0 }}>
      <span style={{ ...heavy, fontSize: 34 }}>AGENDA / HOJE</span>
      <span style={{ ...caption, fontSize: 13 }}>{dateLabel} · {page + 1}/{pages.length}</span>
    </div>
    <div style={{ display: "flex", justifyContent: "space-between", height: 23, flexShrink: 0, fontSize: 12 }}>
      <span>{events.length} COMPROMISSOS / TODAS AS AGENDAS</span>
      <span>{status?.partial ? "PARCIAL" : status?.stale ? "DESATUALIZADO" : "ATUALIZADO"} {updated}</span>
    </div>
    {status?.message && <div style={{ display: "flex", background: "#000", color: "#fff", padding: "4px 8px", fontSize: 11, flexShrink: 0 }}>{status.message}</div>}
    {!visible.length && <Stack style={{ padding: "44px 20px", gap: 16 }}>
      <span style={{ ...heavy, fontSize: 30 }}>{status?.message ? "SEM DADOS DISPONÍVEIS." : "NENHUM COMPROMISSO HOJE."}</span>
      <span style={{ fontSize: 17 }}>{status?.message ? "A próxima sincronização acontece automaticamente." : "O dia está livre nas agendas consultadas."}</span>
    </Stack>}
    {visible.map((event, index) => {
      const simultaneous = events.filter((other) => overlaps(event, other));
      const outsidePage = simultaneous.some((other) => !visible.includes(other));
      return <div key={`${event.calendarId}-${event.id ?? index}`} style={{
        display: "flex", height: status?.message ? 50 : 54, flexShrink: 0,
        border: "2px solid #000", borderLeft: `${simultaneous.length ? 8 : 2}px solid #000`,
      }}>
        <Stack style={{ width: 125, flexShrink: 0, justifyContent: "center", padding: "4px 8px", background: event.allDay ? "#000" : "#eee", color: event.allDay ? "#fff" : "#000" }}>
          <span style={{ fontSize: 14 }}>{event.time}</span>
          {simultaneous.length > 0 && <span style={{ fontSize: 10 }}>SOBREPOSIÇÃO +{simultaneous.length}{outsidePage ? " / OUTRA PÁG." : ""}</span>}
        </Stack>
        <Stack style={{ padding: "3px 10px", justifyContent: "center", gap: 3, flex: 1 }}>
          <span style={{ fontSize: 17, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 570 }}>{short(event.title, 53)}</span>
          <span style={{ ...caption, fontSize: 12, letterSpacing: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 570 }}>{event.stale ? "[ANTERIOR] " : ""}{short(event.calendarName ?? event.detail, 76)}{event.allDay ? " / DIA INTEIRO" : ""}</span>
        </Stack>
      </div>;
    })}
  </Stack>;
}
