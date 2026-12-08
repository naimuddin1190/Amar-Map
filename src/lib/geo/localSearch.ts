import type { Lang, Place } from "@/lib/types";

/**
 * Instant place search in the browser over a small list of Bangladesh areas,
 * towns, villages and landmarks (public/data/places-bd.json, from OSM), so the
 * first results show while typing even when the online geocoder is slow.
 */
type Row = [en: string, bn: string, lat: number, lng: number, kind: number];

interface Entry {
  row: Row;
  en: string;
  bn: string;
}

let index: Entry[] | null = null;
let loading: Promise<Entry[]> | null = null;

const norm = (s: string) => s.toLowerCase().normalize("NFC").replace(/[\s,.\-_/]+/g, " ").trim();

/** Loads the list once (about 350 KB compressed). Safe to call often. */
export function loadPlaceIndex(): Promise<Entry[]> {
  if (index) return Promise.resolve(index);
  loading ??= fetch("/data/places-bd.json")
    .then((r) => r.json())
    .then((d: { places: Row[] }) => {
      index = d.places.map((row) => ({ row, en: norm(row[0]), bn: norm(row[1]) }));
      return index;
    })
    .catch(() => {
      loading = null;
      return [];
    });
  return loading;
}

export const placeIndexReady = () => !!index;

function matchScore(name: string, q: string): number {
  if (!name) return 9;
  if (name === q) return 0;
  if (name.startsWith(q)) return 1;
  if (name.includes(` ${q}`)) return 2;
  if (q.length >= 3 && name.includes(q)) return 3;
  return 9;
}

/** Best matches for `query`, nearest first among equally good names. Empty until the list has loaded. */
export function searchLocal(query: string, lang: Lang, near?: { lng: number; lat: number }, limit = 6): Place[] {
  if (!index) return [];
  const q = norm(query);
  if (q.length < 2) return [];
  const hits: { e: Entry; score: number }[] = [];
  for (const e of index) {
    const m = Math.min(matchScore(e.en, q), matchScore(e.bn, q));
    if (m === 9) continue;
    let score = m * 100 + e.row[4] * 6;
    if (near) {
      const dLat = e.row[2] - near.lat;
      const dLng = (e.row[3] - near.lng) * Math.cos((near.lat * Math.PI) / 180);
      // ~ +10 per 100 km: closer places win among similar matches.
      score += Math.min(60, Math.hypot(dLat, dLng) * 111 * 0.1);
    }
    hits.push({ e, score });
  }
  hits.sort((a, b) => a.score - b.score);
  return hits.slice(0, limit).map(({ e }) => {
    const [en, bn, lat, lng] = e.row;
    const name = lang === "bn" ? bn || en : en || bn;
    const other = lang === "bn" ? en : bn;
    return { id: `local:${lat},${lng}`, name, address: other && other !== name ? other : undefined, lng, lat };
  });
}
