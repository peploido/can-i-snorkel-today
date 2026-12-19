import { scoreConditions, categoryFor, Conditions, ScoreResult } from "./snorkelingScore";
// Open-Meteo returns local-time strings ("2026-12-19T10:00") when timezone=auto.
// We NEVER convert them with the device timezone: dates/hours are read from the string.
export type Hour = { time: string; conditions: Conditions };
export type Window = { start: string; end: string; score: number; reason: string };
export type Day = { date: string; score: number | null; category: string | null; worstHour: number | null; best: Window | null; hours: number };

const hourOf = (t: string) => Number(t.slice(11, 13));
export const DAYLIGHT = [7, 19]; // snorkeling window considered, local hours

export function scoreHours(hours: Hour[]) {
  return hours.map((h) => ({ time: h.time, result: scoreConditions(h.conditions) as ScoreResult }));
}

/** Best consecutive 2-hour window (daytime). Ranked by the weaker hour first, then the mean, so a bad hour is never averaged away. */
export function bestWindow(hours: Hour[]): Window | null {
  const s = scoreHours(hours).filter((h) => h.result.available && hourOf(h.time) >= DAYLIGHT[0] && hourOf(h.time) < DAYLIGHT[1]);
  let best: { a: typeof s[0]; b: typeof s[0]; min: number; mean: number } | null = null;
  for (let i = 0; i < s.length - 1; i++) {
    const a = s[i], b = s[i + 1];
    if (hourOf(b.time) !== hourOf(a.time) + 1) continue;
    const min = Math.min(a.result.score!, b.result.score!), mean = (a.result.score! + b.result.score!) / 2;
    if (!best || min > best.min || (min === best.min && mean > best.mean)) best = { a, b, min, mean };
  }
  if (!best) return null;
  const end = String(hourOf(best.b.time) + 1).padStart(2, "0") + ":00";
  const wave = best.a.result.factorScores.waveHeight, wind = best.a.result.factorScores.wind;
  const why = [wave !== undefined && wave >= 75 && "low waves", wind !== undefined && wind >= 75 && "light wind"].filter(Boolean).join(" and ");
  return { start: best.a.time.slice(11, 16), end, score: Math.round(best.mean),
    reason: why ? `Best two consecutive hours of the day: ${why}.` : "Best two consecutive hours of the day, relative to the rest." };
}

/** Daily score = score of the best window (what you can actually do), with the worst daytime hour exposed alongside. */
export function dailyForecast(hours: Hour[], days = 3): Day[] {
  const byDate = new Map<string, Hour[]>();
  for (const h of hours) { const d = h.time.slice(0, 10); byDate.set(d, [...(byDate.get(d) ?? []), h]); }
  return [...byDate.keys()].sort().slice(0, days).map((date) => {
    const hs = byDate.get(date)!; const w = bestWindow(hs);
    const day = scoreHours(hs).filter((h) => h.result.available && hourOf(h.time) >= DAYLIGHT[0] && hourOf(h.time) < DAYLIGHT[1]);
    const worst = day.length ? Math.min(...day.map((h) => h.result.score!)) : null;
    return { date, score: w?.score ?? null, category: w ? categoryFor(w.score) : null, worstHour: worst, best: w, hours: hs.length };
  });
}
