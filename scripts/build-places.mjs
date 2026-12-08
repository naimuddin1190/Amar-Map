// Builds public/data/places-bd.json: a small list of Bangladesh place names
// (areas, towns, villages, landmarks) from OpenStreetMap, searched in the
// browser so results appear while typing, without waiting for a server.
//
//   node scripts/build-places.mjs            fetch from Overpass and build
//   node scripts/build-places.mjs a.json b.json   build from saved Overpass JSON
//
// Data © OpenStreetMap contributors, ODbL.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { booleanPointInPolygon } from "@turf/turf";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const BD = JSON.parse(fs.readFileSync(path.join(root, "src/data/bangladesh.json"), "utf8"));
const BBOX = "20.5,88.0,26.7,92.8";
const QUERIES = [
  `[out:json][timeout:200][bbox:${BBOX}];node["place"~"^(city|town|suburb|quarter|neighbourhood|village)$"]["name"];out qt;`,
  `[out:json][timeout:200][bbox:${BBOX}];(nwr["amenity"~"^(university|college|hospital|bus_station|marketplace|ferry_terminal)$"]["name"];nwr["railway"="station"]["name"];nwr["aeroway"="aerodrome"]["name"];nwr["shop"="mall"]["name"];nwr["tourism"~"^(attraction|museum|hotel)$"]["name"];nwr["leisure"~"^(park|stadium)$"]["name"];nwr["historic"]["name"];);out center tags qt;`,
];
const MIRRORS = ["https://maps.mail.ru/osm/tools/overpass/api", "https://overpass.kumi.systems/api", "https://overpass-api.de/api"];

async function overpass(q) {
  for (const base of MIRRORS) {
    try {
      const r = await fetch(`${base}/interpreter`, {
        method: "POST",
        headers: { "user-agent": "AmarMap/0.1 (+https://github.com/naimuddin1190/Amar-Map)", "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ data: q }).toString(),
        signal: AbortSignal.timeout(240_000),
      });
      const t = await r.text();
      if (r.ok && t.startsWith("{")) return JSON.parse(t).elements;
    } catch {}
  }
  throw new Error("All Overpass mirrors failed");
}

/** Kind codes, most important first (lower sorts higher in results). */
function kind(t) {
  if (t.place === "city") return 0;
  if (t.aeroway === "aerodrome") return 1;
  if (t.place === "town") return 2;
  if (t.railway === "station" || t.amenity === "bus_station" || t.amenity === "ferry_terminal") return 3;
  if (t.place === "suburb" || t.place === "quarter") return 4;
  if (t.amenity === "university" || t.amenity === "hospital" || t.shop === "mall" || t.leisure === "stadium") return 5;
  if (t.place === "neighbourhood") return 6;
  if (t.tourism || t.historic || t.leisure === "park" || t.amenity === "college" || t.amenity === "marketplace") return 7;
  return 8; // village
}

const files = process.argv.slice(2);
const elements = files.length
  ? files.flatMap((f) => JSON.parse(fs.readFileSync(f, "utf8")).elements)
  : (await Promise.all(QUERIES.map(overpass))).flat();

const seen = new Set();
const out = [];
for (const e of elements) {
  const t = e.tags ?? {};
  const lat = e.lat ?? e.center?.lat;
  const lon = e.lon ?? e.center?.lon;
  if (lat == null || lon == null || !t.name) continue;
  if (!booleanPointInPolygon([lon, lat], BD)) continue;
  const en = t["name:en"] || t.name;
  const bn = t["name:bn"] || (/[ঀ-৿]/.test(t.name) ? t.name : "");
  const k = kind(t);
  // Same name close by (a node and its area) only once.
  const key = `${en.toLowerCase()}|${Math.round(lat * 50)}|${Math.round(lon * 50)}`;
  if (seen.has(key)) continue;
  seen.add(key);
  out.push([en === bn ? "" : en, bn, Math.round(lat * 1e5) / 1e5, Math.round(lon * 1e5) / 1e5, k]);
}
out.sort((a, b) => a[4] - b[4]);
const dest = path.join(root, "public/data/places-bd.json");
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, JSON.stringify({ v: 1, attribution: "© OpenStreetMap contributors (ODbL)", places: out }));
console.log(`${out.length} places → ${path.relative(root, dest)} (${(fs.statSync(dest).size / 1024).toFixed(0)} KB)`);
