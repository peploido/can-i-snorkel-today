// Deterministic, configurable snorkeling score. Thresholds are product hypotheses,
// NOT validated marine-safety limits. See README "Scoring".
export type Conditions = {
  waveHeightM?: number | null; windKmh?: number | null; currentMs?: number | null;
  wavePeriodS?: number | null; weatherCode?: number | null; precipProbPct?: number | null;
  waterTempC?: number | null;
};
export type FactorKey = "waveHeight" | "wind" | "current" | "wavePeriod" | "weather" | "waterTemp";
export type Category = "Perfect" | "Great" | "Good" | "Not ideal" | "Poor" | "Unsuitable";
export type Confidence = "HIGH" | "MEDIUM" | "LOW";

type Curve = [number, number][]; // [value, score], linear interpolation, clamped
export const CONFIG = {
  weights: { waveHeight: 0.25, wind: 0.15, current: 0.15, wavePeriod: 0.1, weather: 0.1, waterTemp: 0.25 } as Record<FactorKey, number>,
  curves: {
    waveHeight: [[0.3, 100], [0.6, 75], [1.0, 40], [1.5, 10], [2.0, 0]] as Curve, // m
    wind: [[10, 100], [20, 75], [30, 40], [40, 10], [50, 0]] as Curve,           // km/h
    current: [[0.1, 100], [0.3, 70], [0.5, 30], [0.8, 0]] as Curve,              // m/s
    steepness: [[0.01, 100], [0.03, 60], [0.05, 20], [0.07, 0]] as Curve,         // H/(1.56 T^2)
    waterTemp: [[8, 0], [12, 15], [16, 45], [19, 70], [22, 90], [25, 100]] as Curve, // °C
  },
  categories: [[90, "Perfect"], [75, "Great"], [60, "Good"], [40, "Not ideal"], [20, "Poor"], [0, "Unsuitable"]] as [number, Category][],
  minAvailableWeight: 0.5,
  // Cold water gates the score: below each temperature the overall score cannot exceed the cap.
  coldCaps: [[10, 25], [14, 39], [17, 59]] as [number, number][],
  caps: { missingWaterTemp: 74, missingCurrent: 70, hazardousFactor: 39, thunderstorm: 19 },
  hazardFactorBelow: 10,
};

export function interpolate(curve: Curve, x: number): number {
  if (x <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [x1, y1] = curve[i]; const [x0, y0] = curve[i - 1];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return curve[curve.length - 1][1];
}
const ok = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export const factorScorers: Record<FactorKey, (c: Conditions) => number | null> = {
  waveHeight: (c) => (ok(c.waveHeightM) ? interpolate(CONFIG.curves.waveHeight, c.waveHeightM) : null),
  wind: (c) => (ok(c.windKmh) ? interpolate(CONFIG.curves.wind, c.windKmh) : null),
  current: (c) => (ok(c.currentMs) ? interpolate(CONFIG.curves.current, c.currentMs) : null),
  // Period is judged via wave steepness (height vs period), not "longer is better".
  wavePeriod: (c) => ok(c.wavePeriodS) && c.wavePeriodS > 0 && ok(c.waveHeightM)
    ? interpolate(CONFIG.curves.steepness, c.waveHeightM / (1.56 * c.wavePeriodS ** 2)) : null,
  weather: (c) => {
    if (!ok(c.weatherCode) && !ok(c.precipProbPct)) return null;
    let s = ok(c.precipProbPct) ? 100 - 0.6 * c.precipProbPct : 100;
    const code = c.weatherCode ?? 0;
    if (code >= 95) return 0;                       // thunderstorm
    if (code >= 51) s = Math.min(s, 40);            // drizzle / rain / snow / showers
    return Math.max(0, s);
  },
  waterTemp: (c) => (ok(c.waterTempC) ? interpolate(CONFIG.curves.waterTemp, c.waterTempC) : null),
};

export function categoryFor(score: number): Category {
  return CONFIG.categories.find(([min]) => score >= min)![1];
}

export type ScoreResult = {
  available: boolean; score: number | null; category: Category | null;
  factorScores: Partial<Record<FactorKey, number>>;
  contributions: Partial<Record<FactorKey, number>>; // points of the final score, after renormalization
  positives: FactorKey[]; negatives: FactorKey[]; missing: FactorKey[];
  completeness: number; confidence: Confidence; caps: string[]; recommendation: string;
};

export function scoreConditions(c: Conditions, opts: { dataAgeHours?: number } = {}): ScoreResult {
  const keys = Object.keys(CONFIG.weights) as FactorKey[];
  const factorScores: ScoreResult["factorScores"] = {};
  const missing: FactorKey[] = [];
  for (const k of keys) { const s = factorScorers[k](c); if (s === null) missing.push(k); else factorScores[k] = s; }
  const avail = keys.filter((k) => !missing.includes(k));
  const availWeight = avail.reduce((a, k) => a + CONFIG.weights[k], 0);
  const blank = { factorScores, contributions: {}, positives: [], negatives: [], missing, completeness: availWeight, caps: [] as string[] };
  if (availWeight < CONFIG.minAvailableWeight || !(avail.includes("waveHeight") || avail.includes("wind")))
    return { ...blank, available: false, score: null, category: null, confidence: "LOW",
      recommendation: "Not enough data to estimate conditions for this location." };

  const contributions: ScoreResult["contributions"] = {};
  let raw = 0;
  for (const k of avail) { contributions[k] = (CONFIG.weights[k] / availWeight) * factorScores[k]!; raw += contributions[k]!; }

  // Conservative caps: absence of current data is NOT evidence of weak currents.
  const caps: string[] = []; let score = raw;
  const cap = (limit: number, why: string) => { if (score > limit) { score = limit; } caps.push(why); };
  if (missing.includes("waterTemp")) cap(CONFIG.caps.missingWaterTemp, "Water temperature unavailable: score capped");
  if (ok(c.waterTempC)) {
    const cold = CONFIG.coldCaps.find(([t]) => c.waterTempC! < t);
    if (cold) cap(cold[1], `Cold water (${c.waterTempC.toFixed(0)} °C): score capped, wetsuit or no snorkeling`);
  }
  if (missing.includes("current")) cap(CONFIG.caps.missingCurrent, "Current data unavailable: score capped");
  if (["waveHeight", "wind", "current"].some((k) => (factorScores[k as FactorKey] ?? 100) < CONFIG.hazardFactorBelow))
    cap(CONFIG.caps.hazardousFactor, "A hazardous factor caps the score");
  if ((c.weatherCode ?? 0) >= 95) cap(CONFIG.caps.thunderstorm, "Thunderstorm forecast");
  score = Math.round(score);

  const positives = avail.filter((k) => factorScores[k]! >= 75);
  const negatives = avail.filter((k) => factorScores[k]! < 50);
  const confidence: Confidence =
    availWeight >= 0.95 && (opts.dataAgeHours ?? 0) <= 6 ? "HIGH" : availWeight >= 0.7 && !missing.includes("current") ? "MEDIUM" : "LOW";
  const category = categoryFor(score);
  return { available: true, score, category, factorScores, contributions, positives, negatives, missing,
    completeness: availWeight, confidence, caps,
    recommendation: score >= 60 ? "Conditions look promising. Still check local warnings before entering the water."
      : score >= 40 ? "Some unfavorable conditions. Consider waiting or choosing a sheltered spot." : "Better to stay out of the water today." };
}
