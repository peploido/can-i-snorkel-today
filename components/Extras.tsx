"use client";
import { useEffect, useState } from "react";
import { BathingWater, Photo, Species, fetchBathingWater, fetchPlacePhoto, fetchSpecies } from "@/lib/api/extras";

type S<T> = { s: "loading" | "ok" | "error"; d?: T };
const useLoad = <T,>(fn: () => Promise<T>, key: string): S<T> => {
  const [st, set] = useState<S<T>>({ s: "loading" });
  useEffect(() => { let on = true; set({ s: "loading" }); fn().then((d) => on && set({ s: "ok", d })).catch(() => on && set({ s: "error" })); return () => { on = false; }; }, [key]); // eslint-disable-line
  return st;
};

export function Extras({ lat, lon }: { lat: number; lon: number }) {
  const key = `${lat},${lon}`;
  const photo = useLoad<Photo>(() => fetchPlacePhoto(lat, lon), key);
  const bw = useLoad<BathingWater>(() => fetchBathingWater(lat, lon), key);
  const [radius, setRadius] = useState(2);
  const wild = useLoad<Species[]>(() => fetchSpecies(lat, lon, radius), key + radius);
  return (
    <>
      {photo.s === "ok" && photo.d && (
        <div className="card"><img src={photo.d.url} alt={photo.d.title} style={{ width: "100%", borderRadius: 16 }} />
          <p className="small">Orientation photo: nearest Wikipedia article with an image (“{photo.d.title}”). It may not show this exact spot. <a href={photo.d.page} target="_blank" rel="noreferrer">Source &amp; license</a></p></div>
      )}
      <div className="card">
        <h2>Water quality</h2>
        {bw.s === "loading" && <p>Checking official bathing-water data…</p>}
        {bw.s === "error" && <p className="small">Bathing-water service is unavailable right now.</p>}
        {bw.s === "ok" && bw.d && <p><b>{bw.d.name}</b> ({bw.d.distKm.toFixed(1)} km away): <span className="pill">{bw.d.status} (2025)</span>{bw.d.previous && <span className="small"> · 2024: {bw.d.previous}</span>} {bw.d.profile && <a href={bw.d.profile} target="_blank" rel="noreferrer">profile</a>}</p>}
        {bw.s === "ok" && !bw.d && <p>No official EU bathing site within 5 km (the register covers EU/EEA countries only).</p>}
        <p className="small">This is <b>microbiological</b> quality (E. coli, enterococci) from the EEA register, a seasonal classification, not today’s reading. <b>Underwater visibility / clarity is not available</b> from any free open API, so it is not scored. Ask locals or check on site.</p>
      </div>
      <div className="card">
        <h2>Who can I meet underwater?</h2>
        <div className="small">Records within ~{radius} km square of the point: <button type="button" onClick={() => setRadius(radius === 2 ? 10 : 2)}>{radius === 2 ? "widen to 10 km" : "back to 2 km"}</button></div>
        {wild.s === "loading" && <p>Loading species records…</p>}
        {wild.s === "error" && <p className="small">Biodiversity services are unavailable right now.</p>}
        {wild.s === "ok" && !wild.d?.length && <><p>We don’t have enough local observation data for this spot yet.</p><p className="small">Absence of records does not mean absence of marine life.{radius === 2 && " Try widening the radius."}</p></>}
        {wild.s === "ok" && !!wild.d?.length && (
          <div className="days">{wild.d.map((x) => (
            <div key={x.sci} className="card" style={{ margin: 0, padding: 10 }}>
              {x.photo ? <img src={x.photo.url} alt={x.common ?? x.sci} style={{ width: "100%", height: 110, objectFit: "cover", borderRadius: 12 }} /> : <div style={{ height: 110, borderRadius: 12, background: "#d7f3ee", display: "grid", placeItems: "center" }}>🐟</div>}
              <b>{x.common ?? x.sci}</b><div className="small"><i>{x.sci}</i></div>
              <div className="small">{x.records} OBIS records (all years)</div>
              {x.photo && <div className="small">Photo: {x.photo.credit} · {x.photo.license}</div>}
              <a className="small" href={x.page} target="_blank" rel="noreferrer">iNaturalist</a>
            </div>))}</div>
        )}
        <p className="small">Source: OBIS (records) + iNaturalist (names, photos). Counts are database records, not animals and not the chance of seeing a species. Records can be historical and are within a {radius} km area, not necessarily at this exact beach.</p>
      </div>
    </>
  );
}
