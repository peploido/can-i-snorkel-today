"use client";
import { useState } from "react";
import { geocode, fetchForecast, Place, Forecast } from "@/lib/api/openmeteo";
import { scoreConditions, FactorKey } from "@/lib/scoring/snorkelingScore";
import { bestWindow, dailyForecast } from "@/lib/scoring/forecast";
import { Extras } from "@/components/Extras";
import { Mascot, MASCOT_TEXT } from "@/components/Mascot";

const LABEL: Record<FactorKey, string> = { waveHeight: "Wave height", wind: "Wind", current: "Current (modeled)", wavePeriod: "Wave period / steepness", weather: "Weather", waterTemp: "Water temperature" };
const UNIT = (k: FactorKey, c: any) => ({ waveHeight: c.waveHeightM != null && `${c.waveHeightM.toFixed(1)} m`, wind: c.windKmh != null && `${Math.round(c.windKmh)} km/h`, current: c.currentMs != null && `${c.currentMs.toFixed(2)} m/s`, wavePeriod: c.wavePeriodS != null && `${c.wavePeriodS.toFixed(0)} s`, weather: c.precipProbPct != null && `${c.precipProbPct}% rain`, waterTemp: c.waterTempC != null && `${c.waterTempC.toFixed(0)} °C` }[k] || "n/a");

export default function Home() {
  const [q, setQ] = useState(""); const [place, setPlace] = useState<Place | null>(null);
  const [options, setOptions] = useState<Place[]>([]); const [f, setF] = useState<Forecast | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle"); const [err, setErr] = useState("");

  async function load(p: Place) {
    setPlace(p); setOptions([]); setState("loading"); setF(null);
    try { setF(await fetchForecast(p.lat, p.lon)); setState("idle"); } catch (e: any) { setErr(e.message); setState("error"); }
  }
  async function search(e: React.FormEvent) {
    e.preventDefault(); setState("loading");
    try { const r = await geocode(q); setState("idle"); r.length === 1 ? load(r[0]) : setOptions(r); if (!r.length) { setErr("No places found."); setState("error"); } }
    catch (e: any) { setErr(e.message); setState("error"); }
  }
  function locate() {
    if (!navigator.geolocation) { setErr("Geolocation is not supported."); setState("error"); return; }
    navigator.geolocation.getCurrentPosition((p) => load({ name: "My location", lat: p.coords.latitude, lon: p.coords.longitude }),
      () => { setErr("Location permission denied. Search for a place instead."); setState("error"); });
  }

  // current hour in the LOCATION's timezone, not the device's
  const localNow = f ? new Date().toLocaleString("sv-SE", { timeZone: f.timezone }).slice(0, 13).replace(" ", "T") : "";
  const now = f ? (f.hours.find((h) => h.time.startsWith(localNow)) ?? f.hours[0]) : null;
  const today = f ? f.hours.filter((h) => h.time.slice(0, 10) === f.hours[0].time.slice(0, 10)) : [];
  const r = now ? scoreConditions(now.conditions) : null;
  const win = f ? bestWindow(today) : null;

  return (
    <main>
      <h1>🐟 Can I Snorkel Today?</h1>
      <form onSubmit={search}>
        <input aria-label="Search for a beach or town" placeholder="Search a beach, town or region…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button>Search</button><button type="button" onClick={locate} title="Used only to fetch the forecast for where you are">Use my location</button>
      </form>
      {options.length > 1 && <div className="card">{options.map((o, i) => <div className="row" key={i}><span>{o.name}, {o.country}</span><button onClick={() => load(o)}>Select</button></div>)}</div>}
      {state === "loading" && <div className="card">Loading conditions…</div>}
      {state === "error" && <div className="card" role="alert">⚠️ {err}</div>}
      {f && place && r && (
        <>
          <div className="card hero">
            <Mascot category={r.category} />
            <div>
              <div className="small">{place.name}</div>
              <div className="score">{r.available ? r.score : "–"}</div>
              <span className="pill">{r.category ?? "Unavailable"}</span> <span className="pill">Data confidence: {r.confidence}</span>
              <p>{r.category ? MASCOT_TEXT[r.category] : r.recommendation}</p>
              {win && <strong>Best time today: {win.start}–{win.end}</strong>}
              {win && <div className="small">{win.reason}</div>}
            </div>
          </div>
          <div className="card">
            <h2>Why this score?</h2>
            {(Object.keys(LABEL) as FactorKey[]).map((k) => (
              <div className="row" key={k}><span>{LABEL[k]}: <b>{UNIT(k, now!.conditions)}</b></span>
                <span>{r.factorScores[k] === undefined ? "No data" : `${Math.round(r.factorScores[k]!)}/100`}</span></div>
            ))}
            {r.caps.map((c) => <p key={c} className="small">⚠️ {c}</p>)}
            {f.marineMissing && <p className="small">Marine data unavailable for this point (possibly inland).</p>}
            <p className="small">Source: Open-Meteo, {f.kind}. Updated {new Date(f.fetchedAt).toLocaleTimeString()}. Marine grids may describe open water, not this exact bay.</p>
          </div>
          <Extras lat={place.lat} lon={place.lon} />
          <div className="card"><h2>Next 3 days</h2><div className="days">
            {dailyForecast(f.hours).map((d) => (
              <div key={d.date}><b>{d.date}</b><div>{d.score ?? "–"} {d.category}</div>
                <div className="small">{d.best ? `Best ${d.best.start}–${d.best.end}` : "No data"}{d.worstHour != null && ` · worst hour ${d.worstHour}`}</div></div>
            ))}</div></div>
        </>
      )}
      <p className="small">Snorkeling conditions can change quickly. Forecasts are estimates, not safety guarantees. Always check local conditions, official warnings, currents, tides and hazards before entering the water. Never snorkel alone or enter the water in conditions beyond your ability.</p>
    </main>
  );
}
