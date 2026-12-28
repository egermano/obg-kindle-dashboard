import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchWeather, WeatherProviderError, weatherLocation } from "../packages/dashboard/src/providers/open-meteo.ts";
import { describeWeatherCode } from "../packages/dashboard/src/domain/wmo.ts";

const location = { latitude: -23.55, longitude: -46.63, timezone: "America/Sao_Paulo" };
test("local configurado define coordenadas, cidade e fuso; rejeita locais incompletos", async () => {
  assert.deepEqual(weatherLocation(), { ...location, city: "São Paulo" });
  for (const text of ["Recife", "R,,0,UTC", "R,91,0,UTC", "R,0,-181,UTC", "R,0,0,invalido"])
    assert.throws(() => weatherLocation(text), WeatherProviderError);
  const weather = await fetchWeather(weatherLocation("Recife, -8.05, -34.9, America/Recife"), undefined, async input => {
    const { searchParams } = new URL(String(input));
    assert.equal(searchParams.get("latitude"), "-8.05");
    assert.equal(searchParams.get("longitude"), "-34.9");
    assert.equal(searchParams.get("timezone"), "America/Recife");
    return Response.json(payload());
  });
  assert.equal(weather.city, "Recife");
});
function payload() {
  return {
    utc_offset_seconds: -10800,
    current: { time: "2026-12-10T12:45", temperature_2m: 24.4, relative_humidity_2m: 68, weather_code: 2 },
    daily: { time: ["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"],
      temperature_2m_min: [19.1, 20, 19, 18], temperature_2m_max: [27.1, 28, 26, 25],
      precipitation_probability_max: [20, 30, 40, 50] },
  };
}
test("Open-Meteo maps current conditions, UTC observation and next three days", async (t) => {
  t.mock.method(globalThis, "fetch", async (input: URL | RequestInfo) => {
    const url = new URL(String(input));
    assert.equal(url.origin, "https://api.open-meteo.com");
    assert.equal(url.searchParams.get("forecast_days"), "4");
    assert.equal(url.searchParams.get("timezone"), location.timezone);
    return Response.json(payload());
  });
  const weather = await fetchWeather(location);
  assert.equal(weather.temperature, 24);
  assert.equal(weather.rain, 20);
  assert.equal(weather.condition, "Parcialmente nublado");
  assert.equal(weather.sampledAt, "2026-12-10T15:45:00.000Z");
  assert.deepEqual(weather.forecast.map((day) => day.day), ["SEX", "SÁB", "DOM"]);
  assert.equal(weather.source, "open-meteo");
});
test("invalid provider data and upstream errors are rejected", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => Response.json({}, { status: 503 }));
  await assert.rejects(fetchWeather(location), WeatherProviderError);
  for (const value of [null, {}, { ...payload(), current: { ...payload().current, temperature_2m: null } },
    { ...payload(), daily: { ...payload().daily, precipitation_probability_max: [] } }]) {
    fetchMock.mock.mockImplementation(async () => Response.json(value));
    await assert.rejects(fetchWeather(location), WeatherProviderError);
  }
  fetchMock.mock.mockImplementation(async () => { throw new Error("offline"); });
  await assert.rejects(fetchWeather(location), WeatherProviderError);
});
test("WMO codes have a stable fallback", () => {
  assert.equal(describeWeatherCode(95), "Tempestade");
  assert.equal(describeWeatherCode(999), "Condição desconhecida");
});
