import "server-only";

import type { LngLat, Route, RouteStep } from "@/lib/types";
import raw from "@/data/bd-rail.json";

/**
 * Train routes over Bangladesh's railway lines (from OpenStreetMap, packed by
 * scripts/build-rail.mjs). A trip is: get to the nearest good station, ride the
 * rails, get off at the station nearest the destination, then the last stretch.
 */

interface Edge {
  a: number;
  b: number;
  coords: LngLat[];
  cum: number[]; // metres from a to each shape point
  len: number;
}
interface Station {
  name: string;
  bn: string;
  at: LngLat;
}
interface Graph {
  vertices: LngLat[];
  edges: Edge[];
  adj: { e: number; to: number }[][];
  stations: Station[];
}

const R = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;
export function metres(a: LngLat, b: LngLat): number {
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

let graph: Graph | null = null;
function load(): Graph {
  if (graph) return graph;
  const d = raw as unknown as {
    vertices: number[];
    edges: [number, number, number, number[]][];
    stations: [string, string, number, number][];
  };
  const vertices: LngLat[] = [];
  for (let i = 0; i < d.vertices.length; i += 2) vertices.push([d.vertices[i] / 1e5, d.vertices[i + 1] / 1e5]);
  const adj: Graph["adj"] = vertices.map(() => []);
  const edges: Edge[] = d.edges.map(([a, b, , flat], i) => {
    const coords: LngLat[] = [vertices[a]];
    let x = Math.round(vertices[a][0] * 1e5);
    let y = Math.round(vertices[a][1] * 1e5);
    for (let k = 0; k < flat.length; k += 2) {
      x += flat[k];
      y += flat[k + 1];
      coords.push([x / 1e5, y / 1e5]);
    }
    coords.push(vertices[b]);
    const cum = [0];
    for (let k = 1; k < coords.length; k++) cum.push(cum[k - 1] + metres(coords[k - 1], coords[k]));
    adj[a].push({ e: i, to: b });
    adj[b].push({ e: i, to: a });
    return { a, b, coords, cum, len: cum[cum.length - 1] };
  });
  const stations = d.stations.map(([name, bn, x, y]) => ({ name, bn, at: [x / 1e5, y / 1e5] as LngLat }));
  graph = { vertices, edges, adj, stations };
  return graph;
}

/** The nearest point of track to p: which edge, which shape point. */
interface Snap {
  e: number;
  i: number;
  off: number; // metres from the track
}
function snap(g: Graph, p: LngLat): Snap {
  let best: Snap = { e: 0, i: 0, off: Infinity };
  const cos = Math.cos(rad(p[1]));
  for (let e = 0; e < g.edges.length; e++) {
    const c = g.edges[e].coords;
    for (let i = 0; i < c.length; i++) {
      const dx = (c[i][0] - p[0]) * cos;
      const dy = c[i][1] - p[1];
      const d2 = dx * dx + dy * dy;
      if (d2 < best.off) best = { e, i, off: d2 };
    }
  }
  best.off = metres(p, g.edges[best.e].coords[best.i]);
  return best;
}

/** Shortest distances over the rails from a snapped point. */
function dijkstra(g: Graph, s: Snap) {
  const n = g.vertices.length;
  const dist = new Float64Array(n).fill(Infinity);
  const prevEdge = new Int32Array(n).fill(-1);
  const e = g.edges[s.e];
  dist[e.a] = e.cum[s.i];
  dist[e.b] = e.len - e.cum[s.i];
  const heap: [number, number][] = [
    [dist[e.a], e.a],
    [dist[e.b], e.b],
  ];
  const push = (item: [number, number]) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  heap.sort((x, y) => x[0] - y[0]);
  while (heap.length) {
    const [d, v] = pop();
    if (d > dist[v]) continue;
    for (const { e: ei, to } of g.adj[v]) {
      const nd = d + g.edges[ei].len;
      if (nd < dist[to]) {
        dist[to] = nd;
        prevEdge[to] = ei;
        push([nd, to]);
      }
    }
  }
  return { dist, prevEdge };
}

/** Coordinates along one edge between shape points i and j (either order). */
function slice(e: Edge, i: number, j: number): LngLat[] {
  return i <= j ? e.coords.slice(i, j + 1) : e.coords.slice(j, i + 1).reverse();
}

function railPath(g: Graph, from: Snap, to: Snap): { coords: LngLat[]; m: number } | null {
  const ef = g.edges[from.e];
  const et = g.edges[to.e];
  if (from.e === to.e) {
    return { coords: slice(ef, from.i, to.i), m: Math.abs(ef.cum[from.i] - ef.cum[to.i]) };
  }
  const { dist, prevEdge } = dijkstra(g, from);
  const viaA = dist[et.a] + et.cum[to.i];
  const viaB = dist[et.b] + et.len - et.cum[to.i];
  const m = Math.min(viaA, viaB);
  if (!Number.isFinite(m)) return null;
  const end = viaA <= viaB ? et.a : et.b;
  // Walk back from `end` to the start edge.
  const chain: LngLat[][] = [];
  let v = end;
  while (prevEdge[v] !== -1) {
    const e = g.edges[prevEdge[v]];
    const prev = e.a === v ? e.b : e.a;
    chain.push(prev === e.a ? e.coords : [...e.coords].reverse());
    v = prev;
  }
  // v is now ef.a or ef.b: ride from the start point to it.
  const first = slice(ef, from.i, v === ef.a ? 0 : ef.coords.length - 1);
  const last = slice(et, end === et.a ? 0 : et.coords.length - 1, to.i);
  const coords = [...first];
  for (const part of chain.reverse()) coords.push(...part.slice(1));
  coords.push(...last.slice(1));
  return { coords, m };
}

const TRAIN_KMH = 50; // average including stops on Bangladesh Railway
const ACCESS_KMH = 12; // rickshaw / walk to and from the station

/** A train route from a to b, or null when no railway makes sense. */
export function trainRoute(a: LngLat, b: LngLat): Route | null {
  const g = load();
  const near = (p: LngLat, k: number) =>
    g.stations
      .map((s) => ({ s, d: metres(p, s.at) }))
      .filter((x) => x.d < 40_000)
      .sort((x, y) => x.d - y.d)
      .slice(0, k);
  const starts = near(a, 3);
  const ends = near(b, 4);
  if (!starts.length || !ends.length) return null;

  let best: { cost: number; from: Station; to: Station; path: { coords: LngLat[]; m: number } } | null = null;
  for (const o of starts) {
    const so = snap(g, o.s.at);
    if (so.off > 1500) continue;
    for (const t of ends) {
      if (t.s === o.s || t.s.name === o.s.name) continue;
      const st = snap(g, t.s.at);
      if (st.off > 1500) continue;
      const path = railPath(g, so, st);
      if (!path) continue;
      // Getting to a station is slower than riding, so weigh it more.
      const cost = path.m / TRAIN_KMH + (3 * (o.d + t.d)) / ACCESS_KMH;
      if (!best || cost < best.cost) best = { cost, from: o.s, to: t.s, path };
    }
  }
  if (!best || best.path.m < 2000) return null;

  const { from, to, path } = best;
  const rail = path.coords;
  const coords: LngLat[] = [a, from.at, ...rail, to.at, b];
  const lens = [metres(a, from.at), metres(from.at, rail[0])];
  let railM = 0;
  for (let i = 1; i < rail.length; i++) railM += metres(rail[i - 1], rail[i]);
  const tail = metres(rail[rail.length - 1], to.at) + metres(to.at, b);
  const access1 = lens[0] + lens[1];
  const t = (m: number, kmh: number) => (m / 1000 / kmh) * 3600;

  const steps: RouteStep[] = [
    { type: "to station", road: from.name, roadBn: from.bn, distance: access1, duration: t(access1, ACCESS_KMH), location: a },
    { type: "board", road: from.name, roadBn: from.bn, distance: railM, duration: t(railM, TRAIN_KMH), location: from.at },
    { type: "alight", road: to.name, roadBn: to.bn, distance: tail, duration: t(tail, ACCESS_KMH), location: to.at },
    { type: "arrive", road: "", distance: 0, duration: 0, location: b },
  ];
  const distance = access1 + railM + tail;
  const duration = steps.reduce((s, x) => s + x.duration, 0);
  return {
    distance,
    duration,
    geometry: { type: "LineString", coordinates: coords },
    steps,
    summary: `${from.name} → ${to.name}`,
  };
}
