# Can I Snorkel Today? (MVP core)

Deterministic snorkeling score from real Open-Meteo marine + weather forecasts. No fake data: missing values are reported, not invented.

## Run
```bash
npm install
npm test        # scoring + forecast tests
npm run dev     # http://localhost:3000
```
Deploy: push to GitHub → import in Vercel (no env vars needed; all APIs are keyless).

## Scoring (`lib/scoring/snorkelingScore.ts`)
Weights: waves 25, wind 15, current 15, period 10, weather 10, water temp 25. Cold water also caps the score (<10 °C ≤25, <14 °C ≤39, <17 °C ≤59). Each factor → 0–100 via piecewise-linear curves in `CONFIG`
(all thresholds are product hypotheses, not marine-safety limits). Missing factors are listed and weights renormalized; confidence drops.
Conservative caps: missing current ≤70, any hazardous wave/wind/current factor ≤39, thunderstorm ≤19. Too little data → "unavailable", never a number.
Wave period is judged through steepness (H / 1.56T²), not "longer is better". Daily score = best 2-hour daytime window; the worst daytime hour is shown too.

## Not built yet (see spec)
Nearby spots (Overpass), saved spots/compare, biodiversity (OBIS/iNaturalist/WoRMS), Tailwind/Recharts design system, analytics layer.
Folders are laid out to match the spec (`lib/biodiversity`, `lib/analytics`, …) so they can be added next.

## Known assumptions
Open-Meteo marine current velocity is treated as km/h and converted to m/s: verify against the docs. Marine grids can be offshore; the UI says so.
