import type { WeatherData } from "../../domain/types";
import { Stack, Frame, Badge } from "../../components";
import { row, caption, heavy } from "../../theme";

export function WeatherSlide({ weather, now, timezone }: { weather: WeatherData; now: Date; timezone: string }) {
  const clock = new Intl.DateTimeFormat("pt-BR", { timeZone: timezone, hour: "2-digit", minute: "2-digit" }).format(now);
  const date = new Intl.DateTimeFormat("pt-BR", { timeZone: timezone, weekday: "long", day: "numeric", month: "long" }).format(now);
  return <div style={{ display: "flex", gap: 14, width: 756, height: 452 }}>
    <Stack style={{ width: 458, gap: 14 }}>
      <Frame style={{ width: 450, height: 282, justifyContent: "space-between" }}>
        <div style={row}><Badge style={{ boxShadow: "none", padding: "5px 8px" }}>AGORA / BRASIL</Badge><Badge style={{ padding: "5px 7px", transform: "rotate(-3deg)" }}>UTC −03</Badge></div>
        <span style={{ ...heavy, fontSize: 128, letterSpacing: -7 }}>{clock}</span>
        <span style={{ ...caption, fontSize: 16 }}>{date}</span>
      </Frame>
      <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
        {weather.forecast.map((day, i) => <Frame key={day.day} dark={i === 0} style={{ width: 146, height: 150, padding: 12, justifyContent: "space-between" }}>
          <span style={{ ...heavy, fontSize: 27 }}>{day.day}</span><span style={{ ...heavy, fontSize: 43 }}>{day.high}°</span><span style={{ ...caption, fontSize: 13 }}>MÍN. {day.low}°</span>
        </Frame>)}
      </div>
    </Stack>
    <Stack style={{ width: 284, gap: 14 }}>
      <Frame dark style={{ height: 282, justifyContent: "space-between" }}>
        <span style={{ ...heavy, fontSize: 28 }}>{weather.city}</span><span style={{ ...heavy, fontSize: 112 }}>{weather.temperature}°</span><span style={{ fontSize: 21, fontWeight: 700, lineHeight: 1.15 }}>{weather.condition}</span>
        {weather.source === "open-meteo" && weather.sampledAt && <span style={{ ...caption, fontSize: 10, letterSpacing: 0 }}>MODELO / {new Intl.DateTimeFormat("pt-BR", { timeZone: timezone, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(weather.sampledAt))}</span>}
      </Frame>
      <Frame style={{ height: 156, padding: 12, justifyContent: "space-between" }}>
        <div style={row}><span style={caption}>UMIDADE</span><span style={{ ...heavy, fontSize: 35 }}>{weather.humidity}%</span></div>
        <div style={{ height: 3, width: "100%", background: "#000" }} />
        <div style={row}><span style={caption}>CHUVA</span><span style={{ ...heavy, fontSize: 35 }}>{weather.rain}%</span></div>
      </Frame>
    </Stack>
  </div>;
}
