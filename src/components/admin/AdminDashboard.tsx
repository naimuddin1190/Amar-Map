"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import {
  Activity,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LayoutGrid,
  Map as MapIcon,
  Loader2,
  LogIn,
  LogOut,
  Save,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  TriangleAlert,
  XCircle,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import { fb } from "@/lib/firebase";
import { initAuth, signInWithGoogle, signOutUser } from "@/lib/firebase/auth";
import Logo from "../Logo";
import { DEFAULT_FEATURES, FEATURE_LABELS, type Features } from "@/lib/features";

/**
 * /admin: Barikoi key and limits, and today's usage. Who is an admin is decided
 * only by the Firestore rules (config/* is readable by the admin email set
 * there), so no email lives in the code.
 */
interface Config {
  provider: "barikoi" | "osm";
  apiKey: string;
  dailyLimit: number;
  search: boolean;
  reverse: boolean;
  route: boolean;
  map: boolean;
  localFirst: boolean;
  updatedAt?: number;
  updatedBy?: string;
}
const EMPTY: Config = { provider: "barikoi", apiKey: "", dailyLimit: 900, search: true, reverse: true, route: true, map: true, localFirst: true };

type Day = { day: string; search: number; reverse: number; route: number; map: number };
const dayTotal = (d: Day) => d.search + d.reverse + d.route + d.map;

const dayId = (d: Date) => d.toISOString().slice(0, 10);

function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={clsx("relative h-7 w-12 shrink-0 rounded-full transition", on ? "bg-accent" : "bg-surface-3")}
    >
      <span className={clsx("absolute top-1 size-5 rounded-full bg-white shadow transition-all", on ? "left-6" : "left-1")} />
    </button>
  );
}

export default function AdminDashboard() {
  const user = useAppStore((s) => s.user);
  const authReady = useAppStore((s) => s.authReady);
  const [state, setState] = useState<"loading" | "denied" | "ready" | "error">("loading");
  const [cfg, setCfg] = useState<Config>(EMPTY);
  const [saved, setSaved] = useState<Config>(EMPTY);
  const [app, setApp] = useState<Features>(DEFAULT_FEATURES);
  const [savedApp, setSavedApp] = useState<Features>(DEFAULT_FEATURES);
  const [days, setDays] = useState<Day[]>([]);
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [test, setTest] = useState<{ status: "idle" | "busy" | "ok" | "bad"; text?: string }>({ status: "idle" });
  const [server, setServer] = useState<{ linked: boolean; budgetLeft: number } | null>(null);

  useEffect(() => {
    document.documentElement.classList.add("dark");
    return initAuth();
  }, []);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const { db, fs } = await fb();
      const snap = await fs.getDoc(fs.doc(db, "config", "barikoi"));
      const c = { ...EMPTY, ...((snap.data() ?? {}) as Partial<Config>) };
      setCfg(c);
      setSaved(c);
      const a = await fs.getDoc(fs.doc(db, "public", "app")).catch(() => null);
      const f = { ...DEFAULT_FEATURES, ...((a?.data() ?? {}) as Partial<Features>) };
      setApp(f);
      setSavedApp(f);
      const list: Day[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400_000);
        const s = await fs.getDoc(fs.doc(db, "stats", `barikoi-${dayId(d)}`)).catch(() => null);
        const v = (s?.data() ?? {}) as Partial<Day>;
        list.push({ day: dayId(d), search: v.search ?? 0, reverse: v.reverse ?? 0, route: v.route ?? 0, map: v.map ?? 0 });
      }
      setDays(list);
      setState("ready");
    } catch (e) {
      const code = (e as { code?: string }).code ?? "";
      setState(code.includes("permission") ? "denied" : "error");
    }
    fetch("/api/config", { cache: "no-store" })
      .then((r) => r.json())
      .then((c: { linked: boolean; budgetLeft: number }) => setServer(c))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return;
    // Loading data for the signed-in user is what this effect is for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [user, load]);

  const save = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const { db, fs } = await fb();
      const next: Config = {
        ...cfg,
        apiKey: cfg.apiKey.trim(),
        dailyLimit: Math.max(1, Math.round(Number(cfg.dailyLimit) || 900)),
        updatedAt: Date.now(),
        updatedBy: user?.email ?? "",
      };
      if (cfgDirty) await fs.setDoc(fs.doc(db, "config", "barikoi"), next);
      if (appDirty) {
        const nextApp = { ...app, noticeBn: app.noticeBn.trim(), noticeEn: app.noticeEn.trim() };
        await fs.setDoc(fs.doc(db, "public", "app"), { ...nextApp, updatedAt: Date.now() });
        setApp(nextApp);
        setSavedApp(nextApp);
      }
      if (cfgDirty) {
        setCfg(next);
        setSaved(next);
      }
      setNotice({
        ok: true,
        text: cfgDirty
          ? "সেভ হয়েছে। এক মিনিটের মধ্যে সার্ভার নতুন সেটিং ব্যবহার শুরু করবে।"
          : "সেভ হয়েছে। খোলা অ্যাপগুলোতেও সাথে সাথে বদলে যাবে।",
      });
    } catch (e) {
      setNotice({ ok: false, text: `সেভ হয়নি: ${(e as Error).message}` });
    } finally {
      setSaving(false);
    }
  };

  const testKey = async () => {
    const key = cfg.apiKey.trim();
    if (!key) return;
    setTest({ status: "busy" });
    try {
      const r = await fetch(
        `https://barikoi.xyz/v2/api/search/reverse/geocode?${new URLSearchParams({ api_key: key, latitude: "23.7340", longitude: "90.4085" })}`,
      );
      const d = (await r.json()) as { status?: number; place?: { address?: string }; message?: string };
      if (r.ok && d.place) setTest({ status: "ok", text: d.place.address });
      else setTest({ status: "bad", text: d.message ?? `HTTP ${r.status}` });
    } catch (e) {
      setTest({ status: "bad", text: (e as Error).message });
    }
  };

  const cfgDirty = JSON.stringify({ ...cfg, updatedAt: 0, updatedBy: "" }) !== JSON.stringify({ ...saved, updatedAt: 0, updatedBy: "" });
  const appDirty = FEATURE_LABELS.some(([k]) => app[k] !== savedApp[k]) || app.noticeBn !== savedApp.noticeBn || app.noticeEn !== savedApp.noticeEn;
  const dirty = cfgDirty || appDirty;
  const today = days[days.length - 1];
  const usedToday = today ? dayTotal(today) : 0;
  const maxDay = Math.max(1, ...days.map(dayTotal));
  const masked = cfg.apiKey ? `${cfg.apiKey.slice(0, 9)}${"•".repeat(Math.max(0, Math.min(24, cfg.apiKey.length - 13)))}${cfg.apiKey.slice(-4)}` : "";

  const card = "rounded-3xl border border-line bg-surface-solid p-5 shadow-panel";

  return (
    <main className="min-h-dvh bg-bg text-fg">
      <header className="sticky top-0 z-10 border-b border-line bg-surface-solid/90 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center gap-3 px-4 py-3">
          <Logo size={34} />
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-bold leading-tight">AmarMap অ্যাডমিন</div>
            <div className="truncate text-[12px] text-fg-3">{user?.email ?? "লগইন করা নেই"}</div>
          </div>
          <Link href="/" className="flex h-10 items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-semibold hover:bg-surface-3">
            <MapIcon size={16} /> ম্যাপ
          </Link>
          {user && (
            <button onClick={() => signOutUser()} className="flex h-10 items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-semibold hover:bg-surface-3">
              <LogOut size={16} /> লগআউট
            </button>
          )}
        </div>
      </header>

      <div className="mx-auto flex max-w-4xl flex-col gap-5 px-4 py-6">
        {!authReady ? (
          <div className="grid place-items-center py-24 text-fg-3">
            <Loader2 className="animate-spin" />
          </div>
        ) : !user ? (
          <div className={clsx(card, "mx-auto mt-10 flex w-full max-w-md flex-col items-center gap-4 p-8 text-center")}>
            <span className="grid size-16 place-items-center rounded-2xl bg-accent/15 text-accent">
              <ShieldCheck size={32} />
            </span>
            <h1 className="text-xl font-bold">অ্যাডমিন লগইন</h1>
            <p className="text-sm text-fg-2">অ্যাডমিন Gmail দিয়ে লগইন করুন।</p>
            <button onClick={() => signInWithGoogle().catch(() => {})} className="btn-primary flex h-12 w-full items-center justify-center gap-2 rounded-2xl font-semibold">
              <LogIn size={18} /> Google দিয়ে লগইন
            </button>
          </div>
        ) : state === "loading" ? (
          <div className="grid place-items-center py-24 text-fg-3">
            <Loader2 className="animate-spin" />
          </div>
        ) : state === "denied" ? (
          <div className={clsx(card, "mx-auto mt-10 flex w-full max-w-md flex-col items-center gap-3 p-8 text-center")}>
            <span className="grid size-16 place-items-center rounded-2xl bg-danger/15 text-danger">
              <ShieldAlert size={32} />
            </span>
            <h1 className="text-xl font-bold">এই অ্যাকাউন্ট অ্যাডমিন নয়</h1>
            <p className="text-sm text-fg-2">
              {user.email} দিয়ে অ্যাডমিন পাতা খোলা যায় না। অ্যাডমিন Gmail দিয়ে লগইন করুন, অথবা Firestore Rules-এ অ্যাডমিন ইমেইল ঠিক আছে কিনা দেখুন।
            </p>
            <button onClick={() => signOutUser()} className="mt-2 h-11 w-full rounded-2xl border border-line font-semibold hover:bg-surface-3">
              অন্য অ্যাকাউন্ট দিয়ে লগইন
            </button>
          </div>
        ) : state === "error" ? (
          <div className={clsx(card, "text-center")}>
            <p className="text-sm text-fg-2">লোড করা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।</p>
            <button onClick={() => load()} className="mt-3 h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-white">
              আবার চেষ্টা
            </button>
          </div>
        ) : (
          <>
            {/* provider */}
            <section className={card}>
              <h2 className="flex items-center gap-2 text-base font-bold">
                <MapIcon size={18} className="text-accent" /> ম্যাপ ও সার্ভিস
              </h2>
              <p className="mt-1 text-[12.5px] text-fg-3">
                Barikoi চালু থাকলে ম্যাপ, সার্চ, ঠিকানা আর রুট Barikoi থেকে আসে। এখনকারটায় ফিরলে সব আগের মতো খোলা সার্ভিস থেকে আসবে।
              </p>
              <div className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-surface-3 p-1">
                {(
                  [
                    ["barikoi", "Barikoi"],
                    ["osm", "এখনকার (OSM)"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setCfg({ ...cfg, provider: id })}
                    className={clsx(
                      "h-11 rounded-xl text-sm font-semibold transition",
                      cfg.provider === id ? "bg-accent text-white shadow-sm" : "text-fg-2 hover:text-fg",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {cfg.provider === "barikoi" && !cfg.apiKey.trim() && (
                <p className="mt-2 text-[12px] text-amber-500">নিচে API key না বসানো পর্যন্ত এখনকার সার্ভিসই চলবে।</p>
              )}
              <p className="mt-2 text-[11.5px] text-fg-3">সেভ করার পর এক-দুই মিনিট পরে যে অ্যাপ খোলা হবে, সেটাতে নতুনটা দেখাবে।</p>
            </section>

            {server && !server.linked && (
              <div className="flex gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-[13.5px]">
                <TriangleAlert size={20} className="mt-0.5 shrink-0 text-amber-500" />
                <div>
                  <div className="font-semibold">সার্ভার এখনো এই সেটিং পড়তে পারছে না</div>
                  <div className="text-fg-2">
                    Vercel-এ <code className="rounded bg-surface-3 px-1">FIREBASE_SERVICE_ACCOUNT</code> বসানো হলে এখানের key আর সীমা কাজ শুরু করবে। ততক্ষণ সার্ভার{" "}
                    <code className="rounded bg-surface-3 px-1">BARIKOI_API_KEY</code> ব্যবহার করে।
                  </div>
                </div>
              </div>
            )}

            {/* usage */}
            <section className={card}>
              <h2 className="flex items-center gap-2 text-base font-bold">
                <Activity size={18} className="text-accent" /> Barikoi ব্যবহার
              </h2>
              <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                {[
                  ["আজ মোট", usedToday],
                  ["দৈনিক সীমা", saved.dailyLimit],
                  ["আজ বাকি", Math.max(0, saved.dailyLimit - usedToday)],
                  ["৭ দিনে", days.reduce((a, d) => a + dayTotal(d), 0)],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-2xl bg-surface-2 p-3">
                    <div className="text-[12px] text-fg-3">{k}</div>
                    <div className="text-2xl font-extrabold tabular-nums">{Number(v).toLocaleString("bn-BD")}</div>
                  </div>
                ))}
              </div>
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-surface-3">
                <div
                  className={clsx("h-full rounded-full", usedToday / saved.dailyLimit > 0.85 ? "bg-danger" : "bg-gradient-to-r from-emerald-400 to-accent")}
                  style={{ width: `${Math.min(100, (usedToday / Math.max(1, saved.dailyLimit)) * 100)}%` }}
                />
              </div>
              <div className="mt-5 flex h-36 items-end gap-2">
                {days.map((d) => {
                  const total = dayTotal(d);
                  const seg = (n: number) => `${(n / maxDay) * 100}%`;
                  return (
                    <div key={d.day} className="flex h-full flex-1 flex-col items-center gap-1">
                      <span className="text-[11px] font-semibold tabular-nums text-fg-2">{total.toLocaleString("bn-BD")}</span>
                      <div className="flex w-full max-w-10 flex-1 flex-col-reverse overflow-hidden rounded-lg bg-surface-2">
                        <div className="bg-accent" style={{ height: seg(d.search) }} title={`সার্চ ${d.search}`} />
                        <div className="bg-emerald-500" style={{ height: seg(d.reverse) }} title={`ঠিকানা ${d.reverse}`} />
                        <div className="bg-amber-500" style={{ height: seg(d.route) }} title={`রুট ${d.route}`} />
                        <div className="bg-violet-500" style={{ height: seg(d.map) }} title={`ম্যাপ ${d.map}`} />
                      </div>
                      <span className="text-[10.5px] text-fg-3">{new Date(d.day).toLocaleDateString("bn-BD", { day: "numeric", month: "short" })}</span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap gap-4 text-[12px] text-fg-2">
                <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-accent" /> সার্চ</span>
                <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-emerald-500" /> ঠিকানা</span>
                <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-amber-500" /> রুট</span>
                <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-violet-500" /> ম্যাপ</span>
              </div>
            </section>

            {/* key */}
            <section className={card}>
              <h2 className="flex items-center gap-2 text-base font-bold">
                <KeyRound size={18} className="text-accent" /> Barikoi API key
              </h2>
              <p className="mt-1 text-[13px] text-fg-2">key শুধু সার্ভারে ব্যবহার হয়, ব্যবহারকারীর ব্রাউজারে কখনো যায় না।</p>
              <div className="mt-3 flex gap-2">
                <div className="relative min-w-0 flex-1">
                  <input
                    value={showKey ? cfg.apiKey : masked}
                    readOnly={!showKey}
                    onChange={(e) => setCfg({ ...cfg, apiKey: e.target.value })}
                    onFocus={() => setShowKey(true)}
                    placeholder="bkoi_..."
                    spellCheck={false}
                    autoComplete="off"
                    className="h-12 w-full rounded-2xl border border-line bg-surface-2 px-4 pr-12 font-mono text-[13.5px] outline-none focus:border-accent"
                  />
                  <button
                    onClick={() => setShowKey(!showKey)}
                    className="absolute right-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-xl text-fg-3 hover:bg-surface-3"
                    aria-label={showKey ? "লুকান" : "দেখান"}
                  >
                    {showKey ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
                <button
                  onClick={testKey}
                  disabled={!cfg.apiKey.trim() || test.status === "busy"}
                  className="h-12 shrink-0 rounded-2xl border border-line px-4 text-sm font-semibold hover:bg-surface-3 disabled:opacity-50"
                >
                  {test.status === "busy" ? <Loader2 size={17} className="animate-spin" /> : "টেস্ট"}
                </button>
              </div>
              {test.status === "ok" && (
                <p className="mt-2 flex items-center gap-1.5 text-[13px] text-emerald-500">
                  <CheckCircle2 size={15} /> key কাজ করছে ({test.text})
                </p>
              )}
              {test.status === "bad" && (
                <p className="mt-2 flex items-center gap-1.5 text-[13px] text-danger">
                  <XCircle size={15} /> key কাজ করছে না: {test.text}
                </p>
              )}
              <p className="mt-2 text-[11.5px] text-fg-3">টেস্টে ১টি কল খরচ হয়।</p>
            </section>

            {/* settings */}
            <section className={card}>
              <h2 className="flex items-center gap-2 text-base font-bold">
                <SlidersHorizontal size={18} className="text-accent" /> সেটিংস
              </h2>
              <label className="mt-4 flex items-center justify-between gap-4 rounded-2xl bg-surface-2 p-3.5">
                <span>
                  <span className="block text-sm font-semibold">দৈনিক কলের সীমা</span>
                  <span className="block text-[12px] text-fg-3">এর বেশি হলে সেদিন OSM সার্ভিস ব্যবহার হবে (ফ্রি প্ল্যান: দিনে ১,০০০)।</span>
                </span>
                <input
                  type="number"
                  min={1}
                  value={cfg.dailyLimit}
                  onChange={(e) => setCfg({ ...cfg, dailyLimit: Number(e.target.value) })}
                  className="h-11 w-28 rounded-xl border border-line bg-surface-solid px-3 text-right font-semibold tabular-nums outline-none focus:border-accent"
                />
              </label>
              {(
                [
                  ["search", "সার্চে Barikoi", "জায়গা আর ঠিকানা খোঁজা"],
                  ["reverse", "ঠিকানায় Barikoi", "ম্যাপে চাপলে জায়গার নাম"],
                  ["map", "ম্যাপে Barikoi", "Barikoi-র নিজের ম্যাপ, বাংলা নাম আর দোকানপাট সহ"],
                  ["route", "রুটে Barikoi", "দিকনির্দেশনা আর নেভিগেশন"],
                  ["localFirst", "আগে নিজের তালিকা", "চালু থাকলে নিজের ১৭ হাজার জায়গায় যথেষ্ট মিললে Barikoi কল হয় না"],
                ] as const
              ).map(([k, title, hint]) => (
                <div key={k} className="mt-2 flex items-center justify-between gap-4 rounded-2xl bg-surface-2 p-3.5">
                  <span>
                    <span className="block text-sm font-semibold">{title}</span>
                    <span className="block text-[12px] text-fg-3">{hint}</span>
                  </span>
                  <Toggle on={cfg[k]} onChange={(v) => setCfg({ ...cfg, [k]: v })} />
                </div>
              ))}
            </section>

            {/* app sections */}
            <section className={card}>
              <h2 className="flex items-center gap-2 text-base font-bold">
                <LayoutGrid size={18} className="text-accent" /> অ্যাপের সেকশন
              </h2>
              <p className="mt-1 text-[12.5px] text-fg-3">বন্ধ করলে সব ইউজারের অ্যাপ থেকে সেই অংশ সাথে সাথে লুকিয়ে যাবে।</p>
              {FEATURE_LABELS.map(([k, title, hint]) => (
                <div key={k} className="mt-2 flex items-center justify-between gap-4 rounded-2xl bg-surface-2 p-3.5">
                  <span>
                    <span className="block text-sm font-semibold">{title}</span>
                    <span className="block text-[12px] text-fg-3">{hint}</span>
                  </span>
                  <Toggle on={app[k]} onChange={(v) => setApp({ ...app, [k]: v })} />
                </div>
              ))}
              <div className="mt-4 rounded-2xl bg-surface-2 p-3.5">
                <span className="block text-sm font-semibold">ঘোষণা</span>
                <span className="block text-[12px] text-fg-3">হোম কার্ডের উপরে দেখাবে। খালি রাখলে কিছু দেখাবে না।</span>
                <textarea
                  value={app.noticeBn}
                  onChange={(e) => setApp({ ...app, noticeBn: e.target.value })}
                  placeholder="বাংলায় ঘোষণা"
                  rows={2}
                  className="mt-3 w-full resize-y rounded-xl border border-line bg-surface-solid p-3 text-sm outline-none focus:border-accent"
                />
                <textarea
                  value={app.noticeEn}
                  onChange={(e) => setApp({ ...app, noticeEn: e.target.value })}
                  placeholder="Notice in English"
                  rows={2}
                  className="mt-2 w-full resize-y rounded-xl border border-line bg-surface-solid p-3 text-sm outline-none focus:border-accent"
                />
              </div>
            </section>

            <div className="sticky bottom-4 flex items-center gap-3 rounded-2xl border border-line bg-surface-solid/95 p-3 shadow-panel backdrop-blur">
              <span className={clsx("min-w-0 flex-1 truncate text-[13px]", notice ? (notice.ok ? "text-emerald-500" : "text-danger") : "text-fg-3")}>
                {notice?.text ??
                  (saved.updatedAt
                    ? `শেষ বদল: ${new Date(saved.updatedAt).toLocaleString("bn-BD")}`
                    : "এখনো কিছু সেভ করা হয়নি")}
              </span>
              <button
                onClick={save}
                disabled={!dirty || saving}
                className="btn-primary flex h-11 shrink-0 items-center gap-2 rounded-xl px-5 text-sm font-semibold disabled:opacity-50"
              >
                {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} সেভ করুন
              </button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
