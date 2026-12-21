import type { Appointment } from "./types.ts";

export const AGENDA_PAGE_SIZE = 6;
export const AGENDA_TIMEZONE = "America/Sao_Paulo";
export function agendaDay(now: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: AGENDA_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
export function dayWindow(now: Date) {
  const day = agendaDay(now);
  // São Paulo uses UTC-03:00; there is no DST in the supported dashboard period.
  const start = new Date(`${day}T00:00:00-03:00`);
  return { day, start: start.toISOString(), end: new Date(start.getTime() + 86400_000).toISOString() };
}
export function todayEvents(events: readonly Appointment[], now: Date): Appointment[] {
  const { day, start, end } = dayWindow(now);
  return events.filter((event) => {
    if (!event.start || !event.end) return true; // mock-only compatibility
    if (event.allDay) return event.start <= day && event.end > day;
    return Date.parse(event.start) < Date.parse(end) && Date.parse(event.end) > Date.parse(start);
  }).sort((a, b) => Number(!!b.allDay) - Number(!!a.allDay) ||
    (a.start && b.start && !a.allDay && !b.allDay ? Date.parse(a.start) - Date.parse(b.start) : (a.start ?? a.time).localeCompare(b.start ?? b.time)) ||
    (a.calendarName ?? "").localeCompare(b.calendarName ?? "") ||
    (a.id ?? "").localeCompare(b.id ?? ""));
}
export function overlaps(event: Appointment, other: Appointment) {
  return event !== other && !event.allDay && !other.allDay &&
    !!event.start && !!event.end && !!other.start && !!other.end &&
    Date.parse(event.start) < Date.parse(other.end) && Date.parse(other.start) < Date.parse(event.end);
}
export function agendaPages(events: readonly Appointment[]) {
  const pages = Array.from({ length: Math.max(1, Math.ceil(events.length / AGENDA_PAGE_SIZE)) },
    (_, index) => events.slice(index * AGENDA_PAGE_SIZE, (index + 1) * AGENDA_PAGE_SIZE));
  return pages;
}
