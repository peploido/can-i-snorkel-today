import { describe, it, expect } from "vitest";
import { scoreConditions, categoryFor, interpolate, CONFIG } from "../lib/scoring/snorkelingScore";
import { bestWindow, dailyForecast, Hour } from "../lib/scoring/forecast";

const calm = { waveHeightM: 0.2, windKmh: 8, currentMs: 0.05, wavePeriodS: 8, weatherCode: 0, precipProbPct: 0, waterTempC: 25 };

describe("scoring", () => {
  it("scores calm conditions as Perfect with HIGH confidence", () => {
    const r = scoreConditions(calm); expect(r.score).toBeGreaterThanOrEqual(90); expect(r.category).toBe("Perfect"); expect(r.confidence).toBe("HIGH");
  });
  it("maps categories at boundaries", () => {
    expect([100, 90, 89, 75, 74, 60, 59, 40, 39, 20, 19, 0].map(categoryFor)).toEqual(
      ["Perfect","Perfect","Great","Great","Good","Good","Not ideal","Not ideal","Poor","Poor","Unsuitable","Unsuitable"]);
  });
  it("weights sum to 1", () => expect(Object.values(CONFIG.weights).reduce((a, b) => a + b, 0)).toBeCloseTo(1));
  it("interpolates and clamps", () => { expect(interpolate(CONFIG.curves.wind, 15)).toBe(87.5); expect(interpolate(CONFIG.curves.wind, 99)).toBe(0); });
  it("missing current is not treated as weak current: capped, LOW/MEDIUM, listed missing", () => {
    const r = scoreConditions({ ...calm, currentMs: null });
    expect(r.missing).toContain("current"); expect(r.score!).toBeLessThanOrEqual(CONFIG.caps.missingCurrent); expect(r.confidence).not.toBe("HIGH");
  });
  it("renormalizes weights over available factors (raw contributions sum to 100 for perfect inputs)", () => {
    const r = scoreConditions({ waveHeightM: 0.2, windKmh: 8, currentMs: 0.05 });
    expect(Object.values(r.contributions).reduce((a, b) => a + b!, 0)).toBeCloseTo(100, 5);
  });
  it("cold water cannot be Perfect (Sopot in winter)", () => {
    const r = scoreConditions({ ...calm, waterTempC: 4 });
    expect(r.score!).toBeLessThanOrEqual(25); expect(r.category).toBe("Poor");
    expect(scoreConditions({ ...calm, waterTempC: 12 }).score!).toBeLessThanOrEqual(39);
    expect(scoreConditions({ ...calm, waterTempC: 16 }).score!).toBeLessThanOrEqual(59);
  });
  it("missing water temperature is capped, not assumed warm", () => {
    expect(scoreConditions({ ...calm, waterTempC: null }).score!).toBeLessThanOrEqual(74);
  });
  it("returns unavailable, never a number, with insufficient data", () => {
    const r = scoreConditions({ waterTempC: 22 }); expect(r.available).toBe(false); expect(r.score).toBeNull();
  });
  it("caps thunderstorms and hazardous factors", () => {
    expect(scoreConditions({ ...calm, weatherCode: 96 }).score!).toBeLessThanOrEqual(19);
    expect(scoreConditions({ ...calm, waveHeightM: 2.5 }).score!).toBeLessThanOrEqual(39);
  });
  it("short-period steep waves score worse than long-period at the same height", () => {
    const steep = scoreConditions({ ...calm, waveHeightM: 0.8, wavePeriodS: 3 }).factorScores.wavePeriod!;
    const long = scoreConditions({ ...calm, waveHeightM: 0.8, wavePeriodS: 9 }).factorScores.wavePeriod!;
    expect(long).toBeGreaterThan(steep);
  });
});

const mk = (h: number, windKmh: number): Hour => ({ time: `2026-12-19T${String(h).padStart(2, "0")}:00`, conditions: { ...calm, windKmh } });
describe("forecast", () => {
  const hours = [8, 9, 10, 11, 12, 13].map((h) => mk(h, h === 10 || h === 11 ? 5 : 30));
  it("picks the best consecutive two-hour window in local time", () => {
    const w = bestWindow(hours)!; expect([w.start, w.end]).toEqual(["10:00", "12:00"]);
  });
  it("does not let one bad hour hide behind a good average", () => {
    const w = bestWindow([mk(9, 5), mk(10, 60), mk(11, 20), mk(12, 20)])!; expect(w.start).toBe("11:00");
  });
  it("groups days by the location's local date string", () => {
    const d = dailyForecast([...hours, { ...mk(9, 5), time: "2026-12-20T09:00" }, { ...mk(10, 5), time: "2026-12-20T10:00" }]);
    expect(d.map((x) => x.date)).toEqual(["2026-12-19", "2026-12-20"]);
  });
});
