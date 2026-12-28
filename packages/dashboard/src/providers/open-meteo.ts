import type { WeatherData } from "../domain/types.ts";
import { describeWeatherCode } from "../domain/wmo.ts";

const forecastEndpoint = "https://api.open-meteo.com/v1/forecast";
export class WeatherProviderError extends Error {}

export function weatherLocation(value?: string) {
  const parts = (value?.trim() || "São Paulo,-23.55,-46.63,America/Sao_Paulo").split(",").map(s => s.trim());
  const [city, lat, lon, timezone] = parts;
  const coordinate = (s: string, bound: number) => /^-?\d+(\.\d+)?$/.test(s) && Math.abs(Number(s)) <= bound;
  if (parts.length !== 4 || !city || city.length > 36 || !coordinate(lat, 90) || !coordinate(lon, 180) || !timezone)
    throw new WeatherProviderError("Invalid weather location");
  try { new Intl.DateTimeFormat("pt-BR", { timeZone: timezone }); }
  catch { throw new WeatherProviderError("Invalid weather timezone"); }
  return { city, latitude: Number(lat), longitude: Number(lon), timezone };
}

type CurrentPayload = {
  time?: unknown; temperature_2m?: unknown; relative_humidity_2m?: unknown; weather_code?: unknown;
};
type DailyPayload = {
  time?: unknown; weather_code?: unknown;
  temperature_2m_max?: unknown; temperature_2m_min?: unknown; precipitation_probability_max?: unknown;
};

// Requests stay on the server. No Open-Meteo call ever happens from a device or browser.
export async function fetchWeather(
  location: { city?: string; latitude: number; longitude: number; timezone: string },
  signal?: AbortSignal,
  request: typeof fetch = fetch,
): Promise<WeatherData> {
  const url = new URL(forecastEndpoint);
  url.searchParams.set("latitude", String(location.latitude));
  url.searchParams.set("longitude", String(location.longitude));
  url.searchParams.set("timezone", location.timezone);
  url.searchParams.set("forecast_days", "4");
  url.searchParams.set("current", "temperature_2m,relative_humidity_2m,weather_code");
  url.searchParams.set("daily", "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max");
  let response: Response;
  try {
    response = await request(url, { signal, headers: { Accept: "application/json" }, cache: "no-store" });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new WeatherProviderError("Weather provider unreachable", { cause: error });
  }
  if (!response.ok) throw new WeatherProviderError(`Weather provider answered ${response.status}`);
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new WeatherProviderError("Malformed weather payload");
  }
  const current = (payload as Record<string, unknown>)?.current as CurrentPayload | undefined;
  const daily = (payload as Record<string, unknown>)?.daily as DailyPayload | undefined;
  const times = Array.isArray(daily?.time) ? daily!.time as string[] : [];
  if (!current || !daily || times.length < 4) throw new WeatherProviderError("Malformed weather payload");
  const lows = Array.isArray(daily.temperature_2m_min) ? daily.temperature_2m_min as number[] : [];
  const highs = Array.isArray(daily.temperature_2m_max) ? daily.temperature_2m_max as number[] : [];
  const rainChances = Array.isArray(daily.precipitation_probability_max) ? daily.precipitation_probability_max as number[] : [];
  const weekdays = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];
  const forecast = times.slice(1, 4).map((date, index) => {
    const day = weekdays[new Date(`${date}T12:00:00Z`).getUTCDay()];
    const low = lows[index + 1];
    const high = highs[index + 1];
    if (!day || !Number.isFinite(low) || !Number.isFinite(high)) throw new WeatherProviderError("Incomplete forecast");
    return { day, low: Math.round(low), high: Math.round(high) };
  });
  if (typeof current.temperature_2m !== "number" || !Number.isFinite(current.temperature_2m) ||
      typeof current.relative_humidity_2m !== "number" || !Number.isFinite(current.relative_humidity_2m) ||
      current.relative_humidity_2m < 0 || current.relative_humidity_2m > 100 ||
      typeof current.weather_code !== "number" || !Number.isFinite(current.weather_code)) {
    throw new WeatherProviderError("Incomplete current conditions");
  }
  if (!Number.isFinite(lows[0]) || !Number.isFinite(highs[0]) || !Number.isFinite(rainChances[0])) throw new WeatherProviderError("Incomplete forecast");
  const rain = rainChances[0];
  const offset = (payload as Record<string, unknown>).utc_offset_seconds;
  if (typeof offset !== "number" || !Number.isFinite(offset) || Math.abs(offset) > 86400 ||
      typeof current.time !== "string" || !Number.isFinite(Date.parse(`${current.time}Z`))) {
    throw new WeatherProviderError("Invalid weather observation timestamp");
  }
  return {
    temperature: Math.round(current.temperature_2m),
    humidity: Math.round(current.relative_humidity_2m),
    condition: describeWeatherCode(current.weather_code),
    low: Math.round(lows[0]),
    high: Math.round(highs[0]),
    rain: Math.round(Math.max(0, Math.min(100, rain))),
    forecast,
    city: location.city ?? "São Paulo",
    sampledAt: new Date(Date.parse(`${current.time}Z`) - offset * 1000).toISOString(),
    source: "open-meteo",
  };
}
