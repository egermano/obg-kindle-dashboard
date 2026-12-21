const fiveHourFormat = (timezone: string) => new Intl.DateTimeFormat("pt-BR", {
  timeZone: timezone, hour: "2-digit", minute: "2-digit", hour12: false,
});
const weeklyFormat = (timezone: string) => new Intl.DateTimeFormat("pt-BR", {
  timeZone: timezone, weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false,
});

export function formatFiveHourReset(at: Date, timezone: string): string {
  return fiveHourFormat(timezone).format(at).replace(/^24:/, "00:");
}

export function formatWeeklyReset(at: Date, timezone: string): string {
  return weeklyFormat(timezone).format(at).toUpperCase();
}
