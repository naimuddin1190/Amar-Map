"use client";

import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import { along, bbox, lineSliceAlong, nearestPointOnLine, point, pointToLineDistance } from "@turf/turf";
import { Loader2, Map as MapIcon, Plus, Route as RouteIcon, Share2, Timer, X } from "lucide-react";
import clsx from "clsx";
import { myLocationPlace, useAppStore } from "@/lib/store";
import { formatDistance, formatDuration, formatNumber } from "@/lib/i18n";
import { fitBounds, getMap } from "@/lib/map/instance";
import { fetchNearby } from "@/lib/geo/client";
import { startLiveShare, shareLink } from "@/lib/firebase/live";
import { firebaseEnabled } from "@/lib/firebase";
import { instructionFor, type NavProgress, type Prepared } from "@/lib/nav/useNavigation";
import type { NearbyCategory, Place } from "@/lib/types";
import { StepIcon } from "../panels/DirectionsPanel";

/** Things to find along the way, with a mark for the map. */
const ALONG: { id: NearbyCategory; bn: string; en: string; icon: string; color: string }[] = [
  { id: "fuel", bn: "পেট্রোল পাম্প", en: "Fuel", icon: "⛽", color: "#f97316" },
  { id: "mosque", bn: "মসজিদ", en: "Mosque", icon: "🕌", color: "#10b981" },
  { id: "restaurant", bn: "খাবার", en: "Food", icon: "🍽️", color: "#ef4444" },
  { id: "atm", bn: "ATM", en: "ATM", icon: "🏧", color: "#0ea5e9" },
  { id: "pharmacy", bn: "ফার্মেসি", en: "Pharmacy", icon: "💊", color: "#22c55e" },
  { id: "parking", bn: "পার্কিং", en: "Parking", icon: "🅿️", color: "#6366f1" },
];

type Found = { place: Place; aheadM: number; offM: number };

/**
 * The navigation "more" panel: the whole route at a glance, every turn ahead,
 * places along the way that can be added as a stop, sharing the arrival time,
 * and the trip so far.
 */
export default function NavExtras({
  open,
  onClose,
  prepared,
  progress,
}: {
  open: boolean;
  onClose: () => void;
  prepared: Prepared;
  progress: NavProgress | null;
}) {
  const lang = useAppStore((s) => s.lang);
  const L = (bn: string, en: string) => (lang === "bn" ? bn : en);
  const doneKm = progress ? Math.max(0, prepared.totalKm - progress.remainingM / 1000) : 0;

  const [cat, setCat] = useState<NearbyCategory | null>(null);
  const [found, setFound] = useState<Found[] | null>(null);
  const [busy, setBusy] = useState(false);
  const marks = useRef<maplibregl.Marker[]>([]);

  const clearMarks = () => {
    marks.current.forEach((m) => m.remove());
    marks.current = [];
  };
  useEffect(() => clearMarks, []);

  // ---- places along the way ----
  const search = async (c: NearbyCategory) => {
    if (cat === c) {
      setCat(null);
      setFound(null);
      clearMarks();
      return;
    }
    setCat(c);
    setFound(null);
    setBusy(true);
    clearMarks();
    try {
      // Look around a point a little ahead, then keep what lies near the road still to come.
      const aheadKm = Math.min(prepared.totalKm, doneKm + 1.2);
      const [lng, lat] = along(prepared.line, aheadKm).geometry.coordinates;
      const places = await fetchNearby(c, lng, lat, lang);
      const rest = lineSliceAlong(prepared.line, doneKm, prepared.totalKm);
      const list = places
        .map((p) => {
          const pt = point([p.lng, p.lat]);
          const offM = pointToLineDistance(pt, rest, { units: "meters" });
          const on = nearestPointOnLine(rest, pt, { units: "kilometers" });
          return { place: p, offM, aheadM: (on.properties.location ?? 0) * 1000 };
        })
        .filter((f) => f.offM < 300)
        .sort((a, b) => a.aheadM - b.aheadM)
        .slice(0, 8);
      setFound(list);
      const map = getMap();
      const look = ALONG.find((a) => a.id === c)!;
      if (map) {
        marks.current = list.map((f) => {
          const el = document.createElement("div");
          el.className = "am-nav-poi";
          el.style.cssText = `display:grid;place-items:center;width:34px;height:34px;border-radius:12px;background:${look.color};box-shadow:0 6px 16px -4px rgba(0,0,0,.45);border:2px solid #fff;font-size:17px;cursor:pointer`;
          el.textContent = look.icon;
          el.title = f.place.name;
          el.onclick = (e) => {
            e.stopPropagation();
            addStop(f.place);
          };
          return new maplibregl.Marker({ element: el }).setLngLat([f.place.lng, f.place.lat]).addTo(map);
        });
      }
    } catch {
      setFound([]);
    } finally {
      setBusy(false);
    }
  };

  // The route goes through the stop first, then on to where it was going.
  const addStop = (p: Place) => {
    const s = useAppStore.getState();
    const here = s.userLocation ? myLocationPlace(s.userLocation) : s.waypoints[0];
    const rest = (s.waypoints.slice(1).filter(Boolean) as Place[]).filter((w) => w.id !== p.id);
    if (!here) return;
    useAppStore.setState({ waypoints: [here, { ...p, isMyLocation: undefined }, ...rest] });
    s.showToast(L(`স্টপ যোগ হলো: ${p.name}`, `Stop added: ${p.name}`));
    setCat(null);
    setFound(null);
    clearMarks();
    onClose();
  };

  // ---- whole route ----
  const overview = () => {
    const rest = lineSliceAlong(prepared.line, doneKm, prepared.totalKm);
    const [w, so, e, n] = bbox(rest);
    useAppStore.getState().setNavFollow(false);
    fitBounds(
      [
        [w, so],
        [e, n],
      ],
      { padding: { top: 150, bottom: 190, left: 50, right: 70 }, pitch: 0, bearing: 0, duration: 900, maxZoom: 17 },
    );
    onClose();
  };

  // ---- share arrival time ----
  const [sharing, setSharing] = useState(false);
  const shareEta = async () => {
    const s = useAppStore.getState();
    const dest = s.waypoints[s.waypoints.length - 1];
    const eta = progress
      ? new Date(progress.etaMs).toLocaleTimeString(lang === "bn" ? "bn-BD" : "en-US", { hour: "numeric", minute: "2-digit" })
      : "";
    const mins = Math.round((progress?.remainingS ?? prepared.route.duration) / 60);
    let text = L(
      `আমি ${dest?.name ?? "গন্তব্যে"} যাচ্ছি, প্রায় ${formatNumber("bn", mins, 0)} মিনিট লাগবে (পৌঁছাব ${eta}-এ)।`,
      `On my way to ${dest?.name ?? "my destination"}, about ${mins} min (arriving ${eta}).`,
    );
    setSharing(true);
    try {
      // Signed in: a live location link that also shows the destination and arrival time.
      if (firebaseEnabled && s.user) {
        const id = s.liveShare?.id ?? (await startLiveShare(Math.max(30, mins + 30)));
        text += "\n" + L("লাইভ দেখুন: ", "Follow live: ") + shareLink(id);
      }
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        s.showToast(L("কপি হয়েছে", "Copied"));
      }
    } catch {
      /* cancelled */
    } finally {
      setSharing(false);
    }
  };

  // ---- the trip so far ----
  const trip = useAppStore((s) => s.navTrip);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(id);
  }, [open]);
  const elapsedS = trip ? Math.max(0, (now - trip.startedAt) / 1000) : 0;
  const avg = trip && elapsedS > 60 ? trip.traveledM / 1000 / (elapsedS / 3600) : null;

  if (!open) return null;
  const turns = prepared.route.steps
    .map((st, i) => ({ st, i, aheadM: (prepared.stepKm[i] - doneKm) * 1000 }))
    .filter((x) => x.i >= (progress?.stepIndex ?? 1) && x.st.type !== "depart")
    .slice(0, 30);

  const card = "rounded-2xl bg-surface-2 p-3";
  return (
    <div className="absolute inset-x-2 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-50 md:inset-x-auto md:bottom-28 md:left-1/2 md:w-[560px] md:-translate-x-1/2">
      <div className="am-pop flex max-h-[58vh] flex-col overflow-hidden rounded-[24px] border border-line bg-surface-solid/97 shadow-[0_20px_50px_-18px_rgba(15,23,42,.6)] backdrop-blur-xl">
        <div className="flex items-center justify-between px-4 pb-1 pt-3">
          <span className="text-[15px] font-bold">{L("যাত্রার আরও", "More for this trip")}</span>
          <button onClick={onClose} className="grid size-9 place-items-center rounded-xl text-fg-3 hover:bg-surface-3" aria-label={L("বন্ধ", "Close")}>
            <X size={18} />
          </button>
        </div>
        <div className="flex flex-col gap-3 overflow-y-auto px-4 pb-4 pt-1">
          {/* quick actions */}
          <div className="grid grid-cols-2 gap-2">
            <button onClick={overview} className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-accent/12 text-sm font-semibold text-accent active:scale-[.98]">
              <MapIcon size={17} /> {L("পুরো রুট দেখুন", "Route overview")}
            </button>
            <button
              onClick={shareEta}
              disabled={sharing}
              className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-500/12 text-sm font-semibold text-emerald-600 active:scale-[.98] dark:text-emerald-400"
            >
              {sharing ? <Loader2 size={17} className="animate-spin" /> : <Share2 size={17} />} {L("পৌঁছানোর সময় শেয়ার", "Share arrival")}
            </button>
          </div>

          {/* the trip so far */}
          <div className={clsx(card, "grid grid-cols-3 text-center")}>
            {[
              [L("চলেছেন", "Driven"), formatDistance(lang, trip?.traveledM ?? 0)],
              [L("সময়", "Time"), formatDuration(lang, elapsedS)],
              [L("গড় গতি", "Avg speed"), avg === null ? "—" : `${formatNumber(lang, avg, 0)} ${L("কিমি/ঘ", "km/h")}`],
            ].map(([k, v]) => (
              <div key={k}>
                <div className="text-[11.5px] text-fg-3">{k}</div>
                <div className="mt-0.5 text-[15px] font-bold tabular-nums">{v}</div>
              </div>
            ))}
          </div>

          {/* along the way */}
          <div>
            <div className="mb-2 flex items-center gap-1.5 px-1 text-[13px] font-semibold">
              <RouteIcon size={15} className="text-accent" /> {L("পথে খুঁজুন", "Find along the way")}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ALONG.map((a) => (
                <button
                  key={a.id}
                  onClick={() => search(a.id)}
                  className={clsx(
                    "flex h-9 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition active:scale-95",
                    cat === a.id ? "border-accent bg-accent/12 text-accent" : "border-line bg-surface-2 hover:bg-surface-3",
                  )}
                >
                  <span>{a.icon}</span> {L(a.bn, a.en)}
                </button>
              ))}
            </div>
            {busy && (
              <div className="flex items-center gap-2 px-1 py-3 text-[13px] text-fg-3">
                <Loader2 size={15} className="animate-spin" /> {L("খুঁজছি…", "Searching…")}
              </div>
            )}
            {found && !busy && (
              <div className="mt-2 flex flex-col gap-1.5">
                {found.length === 0 && <div className="px-1 py-2 text-[13px] text-fg-3">{L("সামনের পথে কিছু পাওয়া যায়নি।", "Nothing found on the road ahead.")}</div>}
                {found.map((f) => (
                  <div key={f.place.id} className="flex items-center gap-3 rounded-2xl bg-surface-2 p-2.5 pl-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-semibold">{f.place.name}</div>
                      <div className="text-[12px] text-fg-3">
                        {L(`${formatDistance(lang, f.aheadM)} সামনে`, `${formatDistance(lang, f.aheadM)} ahead`)}
                        {f.offM > 40 && ` · ${L(`রাস্তা থেকে ${formatDistance(lang, f.offM)}`, `${formatDistance(lang, f.offM)} off the road`)}`}
                      </div>
                    </div>
                    <button
                      onClick={() => addStop(f.place)}
                      className="flex h-9 shrink-0 items-center gap-1 rounded-xl bg-accent px-3 text-[12.5px] font-semibold text-white active:scale-95"
                    >
                      <Plus size={15} /> {L("স্টপ", "Stop")}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* every turn ahead */}
          <div>
            <div className="mb-2 flex items-center gap-1.5 px-1 text-[13px] font-semibold">
              <Timer size={15} className="text-accent" /> {L("সামনের মোড়গুলো", "Turns ahead")}
            </div>
            <div className="flex flex-col divide-y divide-line rounded-2xl bg-surface-2">
              {turns.map(({ st, i, aheadM }) => (
                <div key={i} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-solid text-fg-2">
                    <StepIcon step={st} size={17} />
                  </span>
                  <span className="min-w-0 flex-1 text-[13.5px] leading-snug">{instructionFor(lang, prepared, i)}</span>
                  <span className="shrink-0 text-[12.5px] font-semibold tabular-nums text-fg-2">{formatDistance(lang, Math.max(0, aheadM))}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
