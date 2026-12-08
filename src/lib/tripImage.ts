import { translate } from "@/lib/i18n";
import { placeLabel, tripRows, tripShareText } from "@/lib/trips";
import type { Lang, TripRecord } from "@/lib/types";

const W = 1080;
const PAD = 64;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Splits text into at most `max` lines that fit `width` (the last one ends in …). */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width <= width || !line) line = next;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= max) return lines;
  const kept = lines.slice(0, max);
  let last = kept[max - 1];
  while (last.length > 1 && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1);
  kept[max - 1] = `${last}…`;
  return kept;
}

/** The trip as a share card (JPEG), drawn with the page's own Bangla font. */
export async function tripImage(lang: Lang, t: TripRecord): Promise<Blob> {
  const family = getComputedStyle(document.body).fontFamily || "sans-serif";
  await document.fonts.ready;
  const font = (size: number, weight = 500) => `${weight} ${size}px ${family}`;

  const stops = [
    { color: "#10b981", label: translate(lang, "tripFrom"), name: placeLabel(lang, t.from) },
    ...t.stops.map((s) => ({ color: "#94a3b8", label: translate(lang, "tripVia"), name: placeLabel(lang, s) })),
    { color: "#f43f5e", label: translate(lang, "tripTo"), name: placeLabel(lang, t.to) },
  ];
  const [date, ...rest] = tripRows(lang, t);
  const statRows = Math.ceil(rest.length / 2);

  // Measure the route block first so the canvas fits it.
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = font(40, 700);
  const routeLines = stops.map((s) => wrap(probe, s.name, W - PAD * 2 - 110, 2));
  const routeH = routeLines.reduce((h, l) => h + 50 + l.length * 54 + 26, 30);
  const H = 300 + routeH + 40 + 96 + 40 + statRows * 170 + 150;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.textBaseline = "alphabetic";

  // background
  ctx.fillStyle = "#f1f5fb";
  ctx.fillRect(0, 0, W, H);

  // header
  const g = ctx.createLinearGradient(0, 0, W, 300);
  g.addColorStop(0, "#2f5ff0");
  g.addColorStop(0.55, "#4f5cf0");
  g.addColorStop(1, "#7c4dff");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, 300);
  ctx.fillStyle = "rgba(255,255,255,0.1)";
  ctx.beginPath();
  ctx.arc(W - 90, 40, 190, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(W - 300, 330, 120, 0, Math.PI * 2);
  ctx.fill();
  // logo mark
  const lg = ctx.createLinearGradient(PAD, 60, PAD + 70, 130);
  lg.addColorStop(0, "#22c55e");
  lg.addColorStop(1, "#047857");
  ctx.fillStyle = lg;
  roundRect(ctx, PAD, 60, 70, 70, 20);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(PAD + 35, 92, 17, Math.PI, 0);
  ctx.lineTo(PAD + 35, 120);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#e11d48";
  ctx.beginPath();
  ctx.arc(PAD + 35, 92, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = font(40, 700);
  ctx.fillText("AmarMap", PAD + 92, 110);
  ctx.font = font(62, 800);
  ctx.fillText(translate(lang, "tripReceipt"), PAD, 238);

  // route card
  let y = 300 + 40;
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, PAD, y, W - PAD * 2, routeH, 36);
  ctx.fill();
  let cy = y + 30;
  stops.forEach((s, i) => {
    const lines = routeLines[i];
    const blockH = 50 + lines.length * 54 + 26;
    const dotY = cy + 44;
    if (i < stops.length - 1) {
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 5;
      ctx.setLineDash([2, 12]);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(PAD + 58, dotY + 22);
      ctx.lineTo(PAD + 58, cy + blockH + 30);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(PAD + 58, dotY, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#7b8aa3";
    ctx.font = font(28, 500);
    ctx.fillText(s.label, PAD + 110, cy + 36);
    ctx.fillStyle = "#0b1324";
    ctx.font = font(40, 700);
    lines.forEach((l, j) => ctx.fillText(l, PAD + 110, cy + 90 + j * 54));
    cy += blockH;
  });
  y += routeH + 40;

  // date
  ctx.fillStyle = "#e3ebff";
  roundRect(ctx, PAD, y, W - PAD * 2, 96, 28);
  ctx.fill();
  ctx.fillStyle = "#2f5ff0";
  ctx.font = font(34, 600);
  ctx.fillText(`📅  ${date[1]}`, PAD + 34, y + 61);
  y += 96 + 40;

  // stats
  const cw = (W - PAD * 2 - 28) / 2;
  rest.forEach(([k, v], i) => {
    const x = PAD + (i % 2) * (cw + 28);
    const yy = y + Math.floor(i / 2) * 170;
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, x, yy, cw, 146, 30);
    ctx.fill();
    ctx.fillStyle = "#7b8aa3";
    ctx.font = font(28, 500);
    ctx.fillText(k, x + 32, yy + 52);
    ctx.fillStyle = "#0b1324";
    ctx.font = font(44, 800);
    ctx.fillText(wrap(ctx, v, cw - 60, 1)[0], x + 32, yy + 112);
  });
  y += statRows * 170 + 30;

  // footer
  ctx.fillStyle = "#7b8aa3";
  ctx.font = font(28, 500);
  ctx.textAlign = "center";
  ctx.fillText(`${location.host} · AmarMap`, W / 2, y + 60);

  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("image"))), "image/jpeg", 0.92));
}

/**
 * Sends the trip as a JPG picture. Phones open their share sheet (pick WhatsApp);
 * where sharing files isn't possible the picture is downloaded and WhatsApp opens
 * with the trip as text, so the picture can be attached there.
 */
export async function shareTripImage(lang: Lang, t: TripRecord) {
  const blob = await tripImage(lang, t);
  const file = new File([blob], `AmarMap-trip-${new Date(t.arrivedAt).toISOString().slice(0, 10)}.jpg`, { type: "image/jpeg" });
  const data: ShareData = { files: [file], title: translate(lang, "tripShareHead") };
  if (navigator.canShare?.(data)) {
    try {
      await navigator.share(data);
      return "shared" as const;
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled" as const;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  window.open(`https://wa.me/?text=${encodeURIComponent(tripShareText(lang, t))}`, "_blank", "noopener");
  return "downloaded" as const;
}

/** Sends the trip on WhatsApp as a JPG picture (see shareTripImage). */
export async function shareOnWhatsApp(lang: Lang, t: TripRecord, toast: (m: string) => void) {
  try {
    if ((await shareTripImage(lang, t)) === "downloaded") toast(translate(lang, "tripImageSaved"));
  } catch {
    window.open(`https://wa.me/?text=${encodeURIComponent(tripShareText(lang, t))}`, "_blank", "noopener");
  }
}
