// Builds src/data/bd-rail.json: Bangladesh's railway lines and stations from
// OpenStreetMap (© OpenStreetMap contributors, ODbL), packed small enough to
// route trains on the server without calling Overpass at request time.
//
//   node scripts/build-rail.mjs            (downloads from Overpass)
//   node scripts/build-rail.mjs rail.json  (uses a saved Overpass response)
import { readFileSync, writeFileSync } from "node:fs";
import { booleanPointInPolygon, buffer } from "@turf/turf";

// Keep only Bangladesh (with a little margin so border stations stay in).
const BD = buffer(JSON.parse(readFileSync(new URL("../src/data/bangladesh.json", import.meta.url), "utf8")), 2, { units: "kilometers" });
const inBD = (lng, lat) => booleanPointInPolygon([lng, lat], BD);

const BBOX = "20.5,88.0,26.7,92.7";
const QUERY = `[out:json][timeout:180];
way["railway"="rail"]["service"!~"yard|siding|spur|crossover"](${BBOX})->.r;
(.r;>;);out skel qt;
node["railway"~"^(station|halt)$"]["name"](${BBOX});out body qt;`;

async function load() {
  if (process.argv[2]) return JSON.parse(readFileSync(process.argv[2], "utf8"));
  const res = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "AmarMap rail builder" },
    body: new URLSearchParams({ data: QUERY }),
  });
  if (!res.ok) throw new Error(`Overpass ${res.status}`);
  return res.json();
}

const R = 6371008.8;
const rad = (d) => (d * Math.PI) / 180;
function dist(a, b) {
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** "Kamalapur Railway Station" → "Kamalapur": the app adds "station" itself. */
const trim = (n) =>
  n
    .replace(/\s*(railway station|rail station|station|rly\.? stn\.?)$/i, "")
    .replace(/\s*(রেলওয়ে স্টেশন|রেলওয়ে ষ্টেশন|রেল স্টেশন|রেল ষ্টেশন|রেলস্টেশন|স্টেশন|ষ্টেশন)$/, "")
    .trim() || n;

const data = await load();
const pos = new Map();
const ways = [];
const stations = [];
for (const el of data.elements) {
  if (el.type === "node" && el.tags?.railway) {
    const t = el.tags;
    // Metro stations are not on Bangladesh Railway's network.
    if (/subway|light_rail|monorail/.test(t.station ?? "") || t.subway === "yes" || t.light_rail === "yes") continue;
    // Some buildings near the line are mis-tagged as stations.
    if (/hotel|residen|office|colony|quarter|school|hospital/i.test(`${t.name} ${t["name:en"] ?? ""}`)) continue;
    const bangla = /[ঀ-৿]/;
    const en = t["name:en"] || (bangla.test(t.name) ? "" : t.name);
    const bn = t["name:bn"] || (bangla.test(t.name) ? t.name : "");
    if (inBD(el.lon, el.lat)) stations.push({ name: trim(en || bn), bn: trim(bn), lng: el.lon, lat: el.lat });
  } else if (el.type === "node" && inBD(el.lon, el.lat)) pos.set(el.id, [el.lon, el.lat]);
  else if (el.type === "way") ways.push(el.nodes);
}

// Count how many ways touch each node: ends and shared nodes become graph vertices.
const uses = new Map();
for (const w of ways) {
  w.forEach((id, i) => {
    const k = i === 0 || i === w.length - 1 ? 2 : 1;
    uses.set(id, (uses.get(id) ?? 0) + k);
  });
}
const vertexIndex = new Map();
const vertices = [];
const vid = (id) => {
  let v = vertexIndex.get(id);
  if (v === undefined) {
    v = vertices.length;
    vertexIndex.set(id, v);
    vertices.push(pos.get(id));
  }
  return v;
};

// Edges: runs of track between vertices, with their shape.
const edges = [];
// A way that leaves the country is cut into the parts inside it.
const parts = [];
for (const w of ways) {
  let cur = [];
  for (const id of w) {
    if (pos.has(id)) cur.push(id);
    else {
      if (cur.length > 1) parts.push(cur);
      cur = [];
    }
  }
  if (cur.length > 1) parts.push(cur);
}
for (const ids of parts) {
  let start = 0;
  for (let i = 1; i < ids.length; i++) {
    if (i === ids.length - 1 || (uses.get(ids[i]) ?? 0) > 1) {
      const run = ids.slice(start, i + 1).map((id) => pos.get(id));
      let len = 0;
      for (let j = 1; j < run.length; j++) len += dist(run[j - 1], run[j]);
      if (len > 0) edges.push([vid(ids[start]), vid(ids[i]), Math.round(len), run]);
      start = i;
    }
  }
}

// Pack coordinates as integers (1e5 ≈ 1 m) and shape points as deltas.
const q = (n) => Math.round(n * 1e5);
const out = {
  attribution: "© OpenStreetMap contributors (ODbL)",
  builtAt: new Date().toISOString().slice(0, 10),
  vertices: vertices.flatMap(([x, y]) => [q(x), q(y)]),
  edges: edges.map(([a, b, len, run]) => {
    const flat = [];
    let px = q(run[0][0]);
    let py = q(run[0][1]);
    for (const [x, y] of run.slice(1, -1)) {
      flat.push(q(x) - px, q(y) - py);
      px = q(x);
      py = q(y);
    }
    return [a, b, len, flat];
  }),
  stations: stations.map((s) => [s.name, s.bn, q(s.lng), q(s.lat)]),
};
writeFileSync(new URL("../src/data/bd-rail.json", import.meta.url), JSON.stringify(out));
console.log(`vertices ${vertices.length}, edges ${edges.length}, stations ${stations.length}`);
