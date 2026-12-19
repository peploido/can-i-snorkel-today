import type { Hour } from "../scoring/forecast";
// Verify parameters against https://open-meteo.com/en/docs/marine-weather-api before shipping.
export type Place = { name: string; lat: number; lon: number; country?: string; timezone?: string };

export async function geocode(q: string): Promise<Place[]> {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=en`);
  if (!r.ok) throw new Error(`Geocoding failed (${r.status})`);
  const j = await r.json();
  return (j.results ?? []).map((x: any) => ({ name: [x.name, x.admin1].filter(Boolean).join(", "), lat: x.latitude, lon: x.longitude, country: x.country, timezone: x.timezone }));
}

export type Forecast = { hours: Hour[]; timezone: string; fetchedAt: string; marineMissing: boolean; kind: "forecast (modeled)" };

export async function fetchForecast(lat: number, lon: number): Promise<Forecast> {
  const base = `latitude=${lat}&longitude=${lon}&timezone=auto&forecast_days=3`;
  const [m, w] = await Promise.all([
    fetch(`https://marine-api.open-meteo.com/v1/marine?${base}&hourly=wave_height,wave_period,sea_surface_temperature,ocean_current_velocity`),
    fetch(`https://api.open-meteo.com/v1/forecast?${base}&hourly=wind_speed_10m,precipitation_probability,weather_code`),
  ]);
  if (!w.ok) throw new Error(`Weather API failed (${w.status})`);
  const wj = await w.json();
  // A failed marine call (e.g. inland point) is surfaced, never replaced with fake values.
  const mj = m.ok ? await m.json() : null;
  const mh = mj?.hourly, wh = wj.hourly;
  // Open-Meteo marine current velocity is documented in km/h; converted to m/s here.
  const hours: Hour[] = wh.time.map((time: string, i: number) => ({
    time,
    conditions: {
      waveHeightM: mh?.wave_height?.[i] ?? null, wavePeriodS: mh?.wave_period?.[i] ?? null,
      waterTempC: mh?.sea_surface_temperature?.[i] ?? null,
      currentMs: mh?.ocean_current_velocity?.[i] != null ? mh.ocean_current_velocity[i] / 3.6 : null,
      windKmh: wh.wind_speed_10m?.[i] ?? null, precipProbPct: wh.precipitation_probability?.[i] ?? null, weatherCode: wh.weather_code?.[i] ?? null,
    },
  }));
  return { hours, timezone: wj.timezone, fetchedAt: new Date().toISOString(), marineMissing: !mh, kind: "forecast (modeled)" };
}
