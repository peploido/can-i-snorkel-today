// Water quality (EEA), place photo (Wikipedia), wildlife (OBIS + iNaturalist). All keyless, called from the browser.
export type BathingWater = { name: string; status: string; previous?: string; lat: number; lon: number; profile?: string; distKm: number } | null;
export const km = (a: number, b: number, c: number, d: number) => {
  const r = Math.PI / 180, x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};

/** EU Bathing Water Directive status (microbiological: E. coli + enterococci). NOT water clarity. EU/EEA countries only. */
export async function fetchBathingWater(lat: number, lon: number): Promise<BathingWater> {
  const u = new URL("https://water.discomap.eea.europa.eu/arcgis/rest/services/BathingWater/BathingWater_Dyna_WM_2025/MapServer/3/query");
  Object.entries({ f: "json", geometry: `${lon},${lat}`, geometryType: "esriGeometryPoint", inSR: "4326", spatialRel: "esriSpatialRelIntersects",
    distance: "5000", units: "esriSRUnit_Meter", outFields: "bathingWaterName,qualityStatus,qualityStatus_minus1,latitude,longitude,bwProfileLink", returnGeometry: "false", resultRecordCount: "50" })
    .forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u); if (!r.ok) throw new Error("EEA bathing water service unavailable");
  const j = await r.json(); if (j.error) throw new Error("EEA bathing water query failed");
  const best = (j.features ?? []).map((f: any) => f.attributes)
    .map((a: any) => ({ a, d: km(lat, lon, a.latitude, a.longitude) })).sort((x: any, y: any) => x.d - y.d)[0];
  return best ? { name: best.a.bathingWaterName, status: best.a.qualityStatus, previous: best.a.qualityStatus_minus1, lat: best.a.latitude, lon: best.a.longitude, profile: best.a.bwProfileLink, distKm: best.d } : null;
}

export type Photo = { url: string; title: string; page: string } | null;
/** Nearest Wikipedia article with a lead image within 10 km. Orientation only: may not show this exact spot. */
export async function fetchPlacePhoto(lat: number, lon: number): Promise<Photo> {
  const u = `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch&ggscoord=${lat}%7C${lon}&ggsradius=10000&ggslimit=15&prop=pageimages&piprop=thumbnail&pithumbsize=800`;
  const j = await (await fetch(u)).json();
  const pages = Object.values(j.query?.pages ?? {}).filter((p: any) => p.thumbnail).sort((a: any, b: any) => a.index - b.index) as any[];
  const p = pages[0]; return p ? { url: p.thumbnail.source, title: p.title, page: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, "_"))}` } : null;
}

export type Species = { sci: string; common?: string; records: number; photo?: { url: string; credit: string; license: string }; group?: string; page?: string };
const ANIMAL = new Set(["Actinopterygii", "Mammalia", "Reptilia", "Aves", "Amphibia", "Mollusca", "Animalia", "Arachnida", "Insecta"]);
const wkt = (lat: number, lon: number, rKm: number) => {
  const dy = rKm / 111, dx = rKm / (111 * Math.cos((lat * Math.PI) / 180));
  return `POLYGON((${lon - dx} ${lat - dy},${lon + dx} ${lat - dy},${lon + dx} ${lat + dy},${lon - dx} ${lat + dy},${lon - dx} ${lat - dy}))`;
};

/** OBIS checklist inside a square of half-width radiusKm, enriched with iNaturalist names/photos. Counts are RECORDS, not animals or encounter odds. */
export async function fetchSpecies(lat: number, lon: number, radiusKm: number): Promise<Species[]> {
  const r = await fetch(`https://api.obis.org/v3/checklist?geometry=${encodeURIComponent(wkt(lat, lon, radiusKm))}&size=300`);
  if (!r.ok) throw new Error("OBIS unavailable");
  const rows = ((await r.json()).results ?? []) as any[];
  const sp = rows.map((x) => ({ sci: String(x.scientificName ?? x.scientific_name ?? ""), records: Number(x.records ?? 0), rank: String(x.taxonRank ?? x.taxonrank ?? "") }))
    .filter((x) => x.sci.split(" ").length === 2 && (!x.rank || x.rank.toLowerCase() === "species"))
    .sort((a, b) => b.records - a.records).slice(0, 24);
  const out: Species[] = []; let i = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { // gentle concurrency for iNaturalist
    while (i < sp.length) {
      const s = sp[i++];
      try {
        const t = (await (await fetch(`https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(s.sci)}&rank=species&per_page=3`)).json()).results
          ?.find((x: any) => x.name?.toLowerCase() === s.sci.toLowerCase());
        if (!t || !ANIMAL.has(t.iconic_taxon_name)) continue;
        const ph = t.default_photo;
        out.push({ sci: s.sci, records: s.records, common: t.preferred_common_name, group: t.iconic_taxon_name, page: `https://www.inaturalist.org/taxa/${t.id}`,
          photo: ph?.license_code ? { url: ph.medium_url, credit: ph.attribution, license: String(ph.license_code).toUpperCase() } : undefined });
      } catch { /* skip species on error, never invent */ }
    }
  }));
  return out.sort((a, b) => b.records - a.records).slice(0, 12);
}
