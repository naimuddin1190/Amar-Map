import { formatDistance, formatDuration, formatNumber, translate } from "@/lib/i18n";
import type { Lang, Place, TripRecord } from "@/lib/types";

const locale = (lang: Lang) => (lang === "bn" ? "bn-BD" : "en-GB");

export function tripDate(lang: Lang, ms: number) {
  return new Date(ms).toLocaleDateString(locale(lang), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function tripTime(lang: Lang, ms: number) {
  return new Date(ms).toLocaleTimeString(lang === "bn" ? "bn-BD" : "en-US", { hour: "numeric", minute: "2-digit" });
}

export function placeLabel(lang: Lang, p: Place) {
  if (p.name) return p.name;
  if (p.isMyLocation) return translate(lang, "startPoint");
  return `${formatNumber(lang, Math.round(p.lat * 1e4) / 1e4, 4)}, ${formatNumber(lang, Math.round(p.lng * 1e4) / 1e4, 4)}`;
}

export function avgSpeed(lang: Lang, t: TripRecord) {
  const kmh = t.distanceM / 1000 / Math.max(t.durationS / 3600, 1 / 60);
  return `${formatNumber(lang, Math.round(kmh * 10) / 10)} ${translate(lang, "kmh")}`;
}

/** The rows of a trip's summary, in reading order. */
export function tripRows(lang: Lang, t: TripRecord): [string, string][] {
  return [
    [translate(lang, "tripDate"), tripDate(lang, t.arrivedAt)],
    [translate(lang, "tripStart"), tripTime(lang, t.startedAt)],
    [translate(lang, "tripEnd"), tripTime(lang, t.arrivedAt)],
    [translate(lang, "tripDistance"), formatDistance(lang, t.distanceM)],
    [translate(lang, "tripDuration"), formatDuration(lang, t.durationS)],
    [translate(lang, "tripAvgSpeed"), avgSpeed(lang, t)],
    [translate(lang, "tripMode"), translate(lang, t.mode)],
  ];
}

/** Plain text for sharing (WhatsApp keeps *bold*). */
export function tripShareText(lang: Lang, t: TripRecord) {
  const lines = [
    `🗺️ *${translate(lang, "tripShareHead")}*`,
    "",
    `🟢 ${translate(lang, "tripFrom")}: ${placeLabel(lang, t.from)}`,
    ...t.stops.map((s) => `⚪ ${translate(lang, "tripVia")}: ${placeLabel(lang, s)}`),
    `🔴 ${translate(lang, "tripTo")}: ${placeLabel(lang, t.to)}`,
    "",
    ...tripRows(lang, t).map(([k, v]) => `• ${k}: ${v}`),
    "",
    `${location.origin}/#map=16/${t.to.lat.toFixed(5)}/${t.to.lng.toFixed(5)}`,
  ];
  return lines.join("\n");
}

export function shareOnWhatsApp(lang: Lang, t: TripRecord) {
  window.open(`https://wa.me/?text=${encodeURIComponent(tripShareText(lang, t))}`, "_blank", "noopener");
}
