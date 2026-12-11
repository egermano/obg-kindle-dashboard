import type { Appointment } from "../../domain/types";
import { Stack, Frame, Heading } from "../../components";
import { column, heavy, caption } from "../../theme";

export function AgendaSlide({ events, dateLabel }: { events: Appointment[]; dateLabel: string }) {
  return <Stack style={{ width: 756 }}>
    <Heading note={dateLabel}>AGENDA DO DIA.</Heading>
    <div style={{ display: "flex", gap: 14 }}>
      <Frame dark style={{ width: 178, height: 370, justifyContent: "space-between" }}>
        <span style={caption}>NA AGENDA</span><span style={{ ...heavy, fontSize: 98 }}>{String(events.length).padStart(2, "0")}</span>
        <Stack style={{ gap: 6 }}><span style={{ ...heavy, fontSize: 17 }}>COMPROMISSOS.</span><span style={{ fontSize: 15 }}>Um bloco de cada vez.</span></Stack>
      </Frame>
      <Stack style={{ width: 564, gap: 10 }}>
        {events.map((event, i) => <div key={`${event.time}-${i}`} style={{ display: "flex", height: 85, border: "3px solid #000", boxShadow: "4px 4px 0 #000" }}>
          <div style={{ ...column, justifyContent: "center", alignItems: "center", width: 112, flexShrink: 0, background: i === 1 ? "#000" : "#eee", color: i === 1 ? "#fff" : "#000", borderRight: "3px solid #000" }}><span style={{ ...heavy, fontSize: 34 }}>{event.time}</span></div>
          <Stack style={{ padding: "11px 14px", justifyContent: "space-between" }}><span style={{ fontSize: 19, fontWeight: 700 }}>{event.title}</span><span style={{ ...caption, fontSize: 12 }}>{event.detail}</span></Stack>
        </div>)}
      </Stack>
    </div>
  </Stack>;
}
