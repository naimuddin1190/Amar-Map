"use client";

import {
  ArrowDownUp,
  ArrowUp,
  Bike,
  Bus,
  Car,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  Footprints,
  Loader2,
  MoveUpLeft,
  MoveUpRight,
  Navigation,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  TrainFront,
  X,
} from "lucide-react";
import clsx from "clsx";
import { myLocationPlace, useAppStore } from "@/lib/store";
import { formatDistance, formatDuration, useT, type DictKey } from "@/lib/i18n";
import { describeStep } from "@/lib/i18n/maneuver";
import { getMap } from "@/lib/map/instance";
import { locateMe } from "@/lib/hooks";
import type { RouteStep, TravelMode } from "@/lib/types";
import PlaceSearch from "../PlaceSearch";

export const MODES: { id: TravelMode; icon: typeof Car }[] = [
  { id: "car", icon: Car },
  { id: "motorcycle", icon: MotorbikeIcon as unknown as typeof Car },
  { id: "cng", icon: CngIcon as unknown as typeof Car },
  { id: "bus", icon: Bus },
  { id: "train", icon: TrainFront },
  { id: "bike", icon: Bike },
  { id: "walk", icon: Footprints },
];

function MotorbikeIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="5" cy="17" r="3" />
      <circle cx="19" cy="17" r="3" />
      <path d="M8 17h6l3-6h-4l-2-3H8" />
      <path d="M15 6h3l1 5" />
    </svg>
  );
}

/** A Bangladeshi CNG auto-rickshaw: rounded cab, one wheel in front, two behind. */
export function CngIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 16V10a5 5 0 0 1 5-5h7l4 5v6" />
      <path d="M4 10h16" />
      <path d="M11 5v11" />
      <circle cx="7" cy="17" r="2" />
      <circle cx="17" cy="17" r="2" />
      <path d="M9 17h6" />
    </svg>
  );
}

export function StepIcon({ step, size = 16 }: { step: RouteStep; size?: number }) {
  const p = { size };
  if (step.type === "arrive") return <Flag {...p} />;
  if (step.type === "board") return <TrainFront {...p} />;
  if (step.type === "to station" || step.type === "alight") return <Footprints {...p} />;
  if (step.type === "depart") return <ArrowUp {...p} />;
  if (step.type.includes("roundabout") || step.type.includes("rotary")) return <RotateCw {...p} />;
  switch (step.modifier) {
    case "left":
    case "sharp left":
      return <CornerUpLeft {...p} />;
    case "right":
    case "sharp right":
      return <CornerUpRight {...p} />;
    case "slight left":
      return <MoveUpLeft {...p} />;
    case "slight right":
      return <MoveUpRight {...p} />;
    case "uturn":
      return <RotateCcw {...p} />;
    default:
      return <ArrowUp {...p} />;
  }
}

export default function DirectionsPanel() {
  const t = useT();
  const lang = useAppStore((s) => s.lang);
  const waypoints = useAppStore((s) => s.waypoints);
  const mode = useAppStore((s) => s.mode);
  const routes = useAppStore((s) => s.routes);
  const active = useAppStore((s) => s.activeRoute);
  const status = useAppStore((s) => s.routeStatus);
  const s = useAppStore.getState();

  const last = waypoints.length - 1;
  const route = routes[active];

  // Index of each "arrive" step so we can say "arrive at stop N".
  let arriveCount = 0;

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Navigation size={17} className="text-accent" /> {t("directions")}
        </h2>
        <button
          onClick={() => s.setPanelOpen(false)}
          className="text-fg-3 hover:text-fg"
          aria-label={t("close")}
        >
          <X size={18} />
        </button>
      </div>

      {/* waypoints */}
      <div className="flex gap-2">
        <div className="flex flex-1 flex-col gap-2">
          {waypoints.map((w, i) => {
            const kind = i === 0 ? "start" : i === last ? "end" : "via";
            const placeholder = i === 0 ? t("from") : i === last ? t("to") : t("stop");
            const dot = (
              <span
                className={clsx(
                  "grid size-4 shrink-0 place-items-center rounded-full text-[9px] font-bold text-white",
                  kind === "start" && "bg-emerald-500",
                  kind === "end" && "bg-rose-500",
                  kind === "via" && "bg-amber-500",
                )}
              >
                {kind === "via" ? String.fromCharCode(64 + i) : ""}
              </span>
            );
            return (
              <div key={i} className="flex items-center gap-1.5">
                <div className="min-w-0 flex-1">
                  <PlaceSearch
                    leading={dot}
                    placeholder={placeholder}
                    value={w ? (w.isMyLocation ? t("myLocation") : w.name) : undefined}
                    onPick={(p) => s.setWaypoint(i, p)}
                    onMyLocation={async () => {
                      const u = await locateMe({ fly: false });
                      if (u) useAppStore.getState().setWaypoint(i, myLocationPlace(u));
                    }}
                  />
                </div>
                {(w || waypoints.length > 2) && (
                  <button
                    onClick={() => s.removeWaypoint(i)}
                    className="grid size-8 shrink-0 place-items-center rounded-lg text-fg-3 hover:bg-surface-3 hover:text-fg"
                    aria-label={t("removeStop")}
                    title={t("removeStop")}
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <button
          onClick={s.swapEnds}
          className="grid w-9 shrink-0 place-items-center self-stretch rounded-xl text-fg-3 hover:bg-surface-3 hover:text-fg"
          aria-label={t("swap")}
          title={t("swap")}
        >
          <ArrowDownUp size={17} />
        </button>
      </div>

      {waypoints.length < 8 && (
        <button
          onClick={s.addWaypoint}
          className="-mt-2 flex w-fit items-center gap-1.5 px-1 text-sm font-medium text-accent hover:underline"
        >
          <Plus size={15} /> {t("addStop")}
        </button>
      )}

      {/* travel mode */}
      <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-surface-2 p-1">
        {MODES.map(({ id, icon: Icon }) => (
          <button
            key={id}
            onClick={() => s.setMode(id)}
            aria-pressed={mode === id}
            className={clsx(
              "flex flex-col items-center gap-0.5 rounded-lg py-2 text-[11px] font-medium transition",
              mode === id ? "chip-active" : "text-fg-2 hover:text-fg",
            )}
          >
            <Icon size={16} />
            {t(id as DictKey)}
          </button>
        ))}
      </div>
      {mode === "motorcycle" && <p className="-mt-2 px-1 text-[11px] text-fg-3">{t("motorcycleNote")}</p>}
      {(mode === "bus" || mode === "cng") && <p className="-mt-2 px-1 text-[11px] text-fg-3">{t("busNote")}</p>}
      {mode === "train" && <p className="-mt-2 px-1 text-[11px] text-fg-3">{t("trainNote")}</p>}

      {/* status */}
      {status === "loading" && (
        <div className="flex items-center gap-2 px-1 text-sm text-fg-2">
          <Loader2 size={16} className="animate-spin" /> {t("routing")}
        </div>
      )}
      {status === "error" && (
        <div className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2.5 text-sm text-danger">
          {t(mode === "train" ? "noTrain" : "routeError")}
        </div>
      )}
      {!routes.length && status === "idle" && <p className="px-1 text-xs text-fg-3">{t("pickOnMap")}</p>}

      {/* route options */}
      {routes.length > 0 && status !== "loading" && (
        <div className="flex flex-col gap-2">
          <h3 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-fg-3">
            {routes.length === 1 ? t("routeFound") : t("routesFound", { n: routes.length })}
          </h3>
          {routes.map((r, i) => (
            <button
              key={i}
              onClick={() => s.setActiveRoute(i)}
              className={clsx(
                "rounded-xl border p-3 text-left transition",
                i === active ? "border-accent bg-accent/10" : "border-line bg-surface-2 hover:bg-surface-3",
              )}
            >
              <div className="flex items-center gap-2">
                <span className={clsx("size-2 rounded-full", i === active ? "bg-accent" : "bg-fg-3")} />
                <span className="text-[15px] font-bold">{formatDuration(lang, r.duration)}</span>
                <span className="text-sm text-fg-2">{formatDistance(lang, r.distance)}</span>
                <span
                  className={clsx(
                    "ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold",
                    i === 0 ? "chip-active" : "bg-surface-3 text-fg-2",
                  )}
                >
                  {i === 0 ? t("fastest") : t("alternative")}
                </span>
              </div>
              {r.summary && <div className="mt-1 truncate pl-4 text-xs text-fg-3">{t("via", { road: r.summary })}</div>}
            </button>
          ))}
        </div>
      )}

      {/* steps */}
      {route && status !== "loading" && (
        <div>
          <h3 className="mb-1 px-1 text-[11px] font-semibold uppercase tracking-wider text-fg-3">{t("steps")}</h3>
          <ol className="flex flex-col">
            {route.steps.map((st, i) => {
              let wpIndex: number | undefined;
              if (st.type === "arrive") {
                arriveCount++;
                // Every arrive except the final one is an intermediate stop.
                if (i !== route.steps.length - 1) wpIndex = arriveCount;
              }
              return (
                <li key={i}>
                  <button
                    onClick={() => getMap()?.flyTo({ center: st.location, zoom: 17 })}
                    className="flex w-full items-start gap-3 rounded-lg px-1.5 py-2 text-left hover:bg-surface-3"
                  >
                    <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-surface-3 text-fg-2">
                      <StepIcon step={st} />
                    </span>
                    <span className="flex-1 text-sm leading-snug">
                      {describeStep(lang, st, i, route.steps, wpIndex)}
                    </span>
                    {st.distance > 0 && (
                      <span className="shrink-0 pt-0.5 text-xs text-fg-3">{formatDistance(lang, st.distance)}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {/* start: always in reach at the bottom of the panel, even while scrolling the steps */}
      {route && status !== "loading" && (
        <div className="sticky bottom-0 z-10 -mx-4 -mb-4 mt-auto flex gap-2 bg-gradient-to-t from-surface-solid from-60% to-transparent px-4 pb-4 pt-5">
          <button
            onClick={() => s.startNav(false)}
            className="btn-primary flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold active:scale-[.98]"
          >
            <Navigation size={18} /> {t("startNavigation")}
          </button>
          <button
            onClick={() => s.startNav(true)}
            title={t("startDemoHint")}
            className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-surface-solid px-4 text-sm font-medium hover:bg-surface-3 active:scale-[.98]"
          >
            <Play size={15} /> {t("startDemo")}
          </button>
        </div>
      )}
    </div>
  );
}
