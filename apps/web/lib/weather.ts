import { fetchWeather, WeatherProviderError } from "@obg/dashboard/open-meteo";
export { WeatherProviderError };
import type { WeatherData } from "@obg/dashboard/types";
import { unstable_cache } from "next/cache";

// Coordinates are server-side configuration, never request input.
const locations = {
  "sao-paulo": { latitude: -23.55, longitude: -46.63, timezone: "America/Sao_Paulo" },
} as const;

export type LocationId = keyof typeof locations;
export function weatherLocation(): { id: LocationId; latitude: number; longitude: number; timezone: string } {
  const requested = process.env.OBG_KD_WEATHER_LOCATION;
  const id = requested && requested in locations ? (requested as LocationId) : "sao-paulo";
  return { id, ...locations[id] };
}

export const WEATHER_REVALIDATE_SECONDS = 12 * 60 * 60;

// Only provider data is cached. API authentication and PNG responses stay uncached.
// Location arguments participate in the cache key; no request credentials enter it.
const cachedWeather = unstable_cache(async (location: ReturnType<typeof weatherLocation>): Promise<WeatherData> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new Error("Weather provider timeout")), 8000);
  try {
    return await fetchWeather(location, controller.signal);
  } catch (error) {
    if (error instanceof WeatherProviderError) throw error;
    throw new WeatherProviderError("Weather unavailable");
  } finally {
    clearTimeout(timeout);
  }
}, ["obg-kd-weather-open-meteo-v1"], {
  revalidate: WEATHER_REVALIDATE_SECONDS,
  tags: ["obg-kd-weather"],
});

export async function currentWeather(): Promise<WeatherData> {
  if (process.env.OBG_KD_WEATHER_ENABLED === "false") throw new WeatherProviderError("Weather disabled");
  return cachedWeather(weatherLocation());
}
