import { useCallback } from "react";
import { useAppStore } from "@/lib/store";
import type { Lang } from "@/lib/types";
import { dictionaries, type DictKey } from "./dict";

export type { DictKey };

export function translate(lang: Lang, key: DictKey, vars?: Record<string, string | number>): string {
  let s = dictionaries[lang][key] ?? dictionaries.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      s = s.replaceAll(`{${k}}`, typeof v === "number" ? formatNumber(lang, v) : v);
    }
  }
  return s;
}

/** Hook: returns t(key, vars) bound to the current language. */
export function useT() {
  const lang = useAppStore((s) => s.lang);
  return useCallback(
    (key: DictKey, vars?: Record<string, string | number>) => translate(lang, key, vars),
    [lang],
  );
}

const nf = {
  bn: new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 1 }),
  en: new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }),
};

export function formatNumber(lang: Lang, n: number, digits = 1): string {
  if (digits === 1) return nf[lang].format(n);
  return new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en-US", {
    maximumFractionDigits: digits,
  }).format(n);
}

export function formatDistance(lang: Lang, metres: number): string {
  if (metres < 1000) {
    const v = metres < 100 ? Math.round(metres / 5) * 5 : Math.round(metres / 10) * 10;
    return `${formatNumber(lang, v)} ${translate(lang, "m")}`;
  }
  const km = metres / 1000;
  return `${formatNumber(lang, km < 10 ? Math.round(km * 10) / 10 : Math.round(km))} ${translate(lang, "km")}`;
}

export function formatDuration(lang: Lang, seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${formatNumber(lang, mins)} ${translate(lang, "min")}`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const hs = `${formatNumber(lang, h)} ${translate(lang, "hr")}`;
  return m ? `${hs} ${formatNumber(lang, m)} ${translate(lang, "min")}` : hs;
}

export function formatCoord(lang: Lang, lat: number, lng: number): string {
  const f = (n: number) => formatNumber(lang, Math.round(n * 1e5) / 1e5, 5);
  return `${f(lat)}° N, ${f(lng)}° E`;
}
