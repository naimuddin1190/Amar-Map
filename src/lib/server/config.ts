import type { Firestore } from "firebase-admin/firestore";

/**
 * Settings the admin dashboard changes (Firestore `config/barikoi`), read on the
 * server with the Firebase Admin SDK so the API key never reaches a browser.
 * The SDK needs a service-account key in FIREBASE_SERVICE_ACCOUNT (the JSON, or
 * it base64-encoded). Without it the env vars below are used instead.
 */
export interface BarikoiConfig {
  /** Master switch: "barikoi" uses Barikoi for the map and services, "osm" the open services. */
  provider: "barikoi" | "osm";
  apiKey: string;
  dailyLimit: number;
  search: boolean;
  reverse: boolean;
  route: boolean;
  /** Barikoi's own base map (its styles, fonts and Bangladesh tiles). */
  map: boolean;
  /** Look in the built-in place list first and skip Barikoi when it has enough. */
  localFirst: boolean;
}

const DEFAULTS: BarikoiConfig = {
  provider: "barikoi",
  apiKey: process.env.BARIKOI_API_KEY ?? "",
  dailyLimit: Number(process.env.BARIKOI_DAILY_LIMIT ?? 900),
  search: true,
  reverse: true,
  route: true,
  map: true,
  localFirst: true,
};

let dbPromise: Promise<Firestore | null> | null = null;

/** Firestore with admin rights, or null when no service account is set up. */
export function adminDb(): Promise<Firestore | null> {
  dbPromise ??= (async () => {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
    if (!raw) return null;
    try {
      const json = JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8"));
      const { initializeApp, getApps, cert } = await import("firebase-admin/app");
      const { getFirestore } = await import("firebase-admin/firestore");
      const app = getApps().find((a) => a.name === "amarmap-admin") ?? initializeApp({ credential: cert(json) }, "amarmap-admin");
      return getFirestore(app);
    } catch (e) {
      console.warn("FIREBASE_SERVICE_ACCOUNT is not usable:", (e as Error).message);
      return null;
    }
  })();
  return dbPromise;
}

let cached: { at: number; value: BarikoiConfig; usedToday: number } | null = null;
const CONFIG_TTL = 60_000;

export const today = () => new Date().toISOString().slice(0, 10);

/** The current settings (refreshed every minute) and calls already made today. */
export async function barikoiConfig(): Promise<{ config: BarikoiConfig; usedToday: number; linked: boolean }> {
  const db = await adminDb();
  if (cached && Date.now() - cached.at < CONFIG_TTL) return { config: cached.value, usedToday: cached.usedToday, linked: !!db };
  let value = DEFAULTS;
  let usedToday = 0;
  if (db) {
    try {
      const [cfg, stats] = await Promise.all([db.doc("config/barikoi").get(), db.doc(`stats/barikoi-${today()}`).get()]);
      const d = (cfg.data() ?? {}) as Partial<BarikoiConfig>;
      value = {
        provider: d.provider === "osm" ? "osm" : "barikoi",
        apiKey: (d.apiKey || DEFAULTS.apiKey).trim(),
        dailyLimit: Number(d.dailyLimit) > 0 ? Number(d.dailyLimit) : DEFAULTS.dailyLimit,
        search: d.search ?? DEFAULTS.search,
        reverse: d.reverse ?? DEFAULTS.reverse,
        route: d.route ?? DEFAULTS.route,
        map: d.map ?? DEFAULTS.map,
        localFirst: d.localFirst ?? DEFAULTS.localFirst,
      };
      const s = (stats.data() ?? {}) as Record<string, number>;
      usedToday = (s.search ?? 0) + (s.reverse ?? 0) + (s.route ?? 0) + (s.map ?? 0);
    } catch (e) {
      console.warn("reading config/barikoi failed:", (e as Error).message);
    }
  }
  cached = { at: Date.now(), value, usedToday };
  return { config: value, usedToday, linked: !!db };
}

/** Counts one Barikoi call for the dashboard (fire and forget). */
export async function recordBarikoiCall(kind: "search" | "reverse" | "route" | "map") {
  const db = await adminDb();
  if (!db) return;
  const { FieldValue } = await import("firebase-admin/firestore");
  db.doc(`stats/barikoi-${today()}`)
    .set({ [kind]: FieldValue.increment(1), day: today() }, { merge: true })
    .catch(() => {});
}
