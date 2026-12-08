"use client";

import { useMemo } from "react";
import { Ruler, Square, Trash2, Undo2, X } from "lucide-react";
import clsx from "clsx";
import { area as turfArea, length as turfLength } from "@turf/turf";
import { useAppStore } from "@/lib/store";
import { formatDistance, formatNumber, useT } from "@/lib/i18n";
import { bighaKatha, convertArea } from "@/lib/geo/land";
import type { MeasureKind } from "@/lib/types";

export function measureFeatures(kind: MeasureKind, pts: [number, number][]) {
  const line: GeoJSON.Feature<GeoJSON.LineString> | null =
    pts.length >= 2
      ? {
          type: "Feature",
          properties: {},
          geometry: { type: "LineString", coordinates: kind === "area" && pts.length >= 3 ? [...pts, pts[0]] : pts },
        }
      : null;
  const polygon: GeoJSON.Feature<GeoJSON.Polygon> | null =
    kind === "area" && pts.length >= 3
      ? { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...pts, pts[0]]] } }
      : null;
  return { line, polygon };
}

export default function MeasurePanel() {
  const t = useT();
  const lang = useAppStore((s) => s.lang);
  const kind = useAppStore((s) => s.measureKind);
  const pts = useAppStore((s) => s.measurePoints);
  const setKind = useAppStore((s) => s.setMeasureKind);
  const undo = useAppStore((s) => s.undoMeasure);
  const clear = useAppStore((s) => s.clearMeasure);
  const setPanelOpen = useAppStore((s) => s.setPanelOpen);

  const { lengthM, areaM2 } = useMemo(() => {
    const { line, polygon } = measureFeatures(kind, pts);
    return {
      lengthM: line ? turfLength(line) * 1000 : 0,
      areaM2: polygon ? turfArea(polygon) : 0,
    };
  }, [kind, pts]);

  const a = convertArea(areaM2);
  const bk = bighaKatha(areaM2);
  const n = (v: number, d = 2) => formatNumber(lang, Math.round(v * 10 ** d) / 10 ** d, d);

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Ruler size={17} className="text-accent" /> {t("measure")}
        </h2>
        <button onClick={() => setPanelOpen(false)} className="text-fg-3 hover:text-fg" aria-label={t("close")}>
          <X size={18} />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-surface-2 p-1">
        {(["area", "distance"] as const).map((k) => (
          <button
            key={k}
            onClick={() => setKind(k)}
            aria-pressed={kind === k}
            className={clsx(
              "flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition",
              kind === k ? "chip-active" : "text-fg-2 hover:text-fg",
            )}
          >
            {k === "area" ? <Square size={15} /> : <Ruler size={15} />}
            {t(k === "area" ? "measureArea" : "measureDistance")}
          </button>
        ))}
      </div>

      <p className="px-1 text-xs text-fg-3">{t(kind === "area" ? "measureHintArea" : "measureHintDistance")}</p>

      {kind === "area" && areaM2 > 0 && (
        <div className="rounded-2xl border border-line bg-surface-2 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-fg-3">{t("area")}</div>
          <div className="mt-1 text-2xl font-bold">
            {bk.bigha > 0 && (
              <>
                {formatNumber(lang, bk.bigha, 0)} {t("bigha")}{" "}
              </>
            )}
            {n(bk.katha)} {t("katha")}
          </div>
          <div className="mt-0.5 text-sm text-fg-2">
            {n(a.decimal)} {t("decimal")}
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
            {(
              [
                ["sqft", a.sqft, 0],
                ["sqm", a.sqm, 0],
                ["bigha", a.bigha, 3],
                ["acre", a.acre, 3],
                ["hectare", a.hectare, 3],
              ] as const
            ).map(([k, v, d]) => (
              <div key={k} className="flex justify-between gap-2 border-b border-line pb-1">
                <dt className="text-fg-3">{t(k)}</dt>
                <dd className="font-medium">{n(v, d)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-2 border-b border-line pb-1">
              <dt className="text-fg-3">{t("perimeter")}</dt>
              <dd className="font-medium">{formatDistance(lang, lengthM)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-[11px] text-fg-3">{t("landUnitNote")}</p>
        </div>
      )}

      {kind === "distance" && lengthM > 0 && (
        <div className="rounded-2xl border border-line bg-surface-2 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-fg-3">{t("totalDistance")}</div>
          <div className="mt-1 text-2xl font-bold">{formatDistance(lang, lengthM)}</div>
          <div className="mt-0.5 text-sm text-fg-2">
            {formatNumber(lang, Math.round(lengthM * 3.28084), 0)} ft
          </div>
        </div>
      )}

      <div className="flex items-center gap-2">
        <span className="flex-1 px-1 text-xs text-fg-3">{t("points", { n: pts.length })}</span>
        <button
          onClick={undo}
          disabled={!pts.length}
          className="flex h-9 items-center gap-1.5 rounded-xl border border-line px-3 text-sm hover:bg-surface-3 disabled:opacity-40"
        >
          <Undo2 size={15} /> {t("undo")}
        </button>
        <button
          onClick={clear}
          disabled={!pts.length}
          className="flex h-9 items-center gap-1.5 rounded-xl border border-line px-3 text-sm hover:bg-surface-3 disabled:opacity-40"
        >
          <Trash2 size={15} /> {t("clear")}
        </button>
      </div>
    </div>
  );
}
