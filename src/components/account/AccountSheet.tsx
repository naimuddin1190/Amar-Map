"use client";

import Link from "next/link";
import { useIsAdmin } from "@/lib/admin";
import { useFeatures } from "@/lib/features";
import { useEffect, useRef, useState } from "react";
import { Camera, ChevronRight, ShieldCheck, Check, Cloud, Copy, KeyRound, Pencil, Trash2, UserPlus, Loader2, LogOut, Mail, MailCheck, Moon, Radio, Share2, Sun, X } from "lucide-react";
import clsx from "clsx";
import { useAppStore } from "@/lib/store";
import { useT, type DictKey } from "@/lib/i18n";
import { firebaseEnabled } from "@/lib/firebase";
import {
  authErrorKey,
  emailSignIn,
  changeAccountPassword,
  emailSignUp,
  finishEmailLink,
  refreshUser,
  removeProfilePhoto,
  updateDisplayName,
  uploadProfilePhoto,
  resendVerification,
  setAccountPassword,
  resetPassword,
  sendEmailLink,
  signInWithGoogle,
  signOutUser,
} from "@/lib/firebase/auth";
import { shareLink, startLiveShare, stopLiveShare } from "@/lib/firebase/live";
import { haptic } from "@/lib/ui/viewport";
import Avatar from "./Avatar";

/** Sign-in, profile, live share and settings. Bottom sheet on phones, dialog on desktop. */
export default function AccountSheet() {
  const t = useT();
  const open = useAppStore((s) => s.accountOpen);
  const setOpen = useAppStore((s) => s.setAccountOpen);
  const user = useAppStore((s) => s.user);
  const authReady = useAppStore((s) => s.authReady);
  const liveShareOn = useFeatures((f) => f.liveShare);
  const isAdmin = useIsAdmin();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label={t("account")}>
      <button className="absolute inset-0 bg-black/45 backdrop-blur-[2px]" aria-label={t("close")} onClick={() => setOpen(false)} />
      <div
        className={clsx(
          "glass scroll-thin relative w-full overflow-y-auto overscroll-contain",
          "max-h-[90dvh] rounded-t-[26px] pb-[max(1rem,env(safe-area-inset-bottom))]",
          "md:max-h-[85vh] md:w-[440px] md:rounded-[26px] md:pb-4",
          "animate-[am-sheet-in_.28s_cubic-bezier(.2,.9,.25,1)]",
        )}
        style={{ background: "var(--surface-solid)" }}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between bg-surface-solid/95 px-5 pb-2 pt-3 backdrop-blur">
          <span className="mx-auto h-[5px] w-10 rounded-full bg-fg-3/40 md:hidden" />
        </div>
        <div className="flex items-center justify-between px-5 pb-3">
          <h2 className="text-lg font-bold">{user ? t("account") : firebaseEnabled ? t("signInTitle") : t("settings")}</h2>
          <button onClick={() => setOpen(false)} className="grid size-10 place-items-center rounded-xl text-fg-3 hover:bg-surface-3 hover:text-fg" aria-label={t("close")}>
            <X size={20} />
          </button>
        </div>

        <div className="flex flex-col gap-4 px-5">
          {firebaseEnabled && !authReady && (
            <div className="flex justify-center py-6 text-fg-3">
              <Loader2 className="animate-spin" />
            </div>
          )}
          {firebaseEnabled && authReady && (user ? <Profile /> : <SignIn />)}
          {isAdmin && (
            <Link
              href="/admin"
              className="flex items-center gap-3 rounded-2xl border border-accent/40 bg-accent/10 p-4 transition hover:bg-accent/15"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-white">
                <ShieldCheck size={22} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold">অ্যাডমিন প্যানেল</span>
                <span className="block text-[12.5px] text-fg-2">Barikoi key, ম্যাপ switch, সেকশন আর ঘোষণা</span>
              </span>
              <ChevronRight size={18} className="text-fg-3" />
            </Link>
          )}
          {firebaseEnabled && authReady && liveShareOn && <LiveShareCard />}
          <SettingsCard />
          {user && <PasswordCard />}
          {user && (
            <button
              onClick={() => signOutUser()}
              className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-line text-sm font-semibold text-danger hover:bg-danger/10"
            >
              <LogOut size={17} /> {t("signOut")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Profile() {
  const t = useT();
  const user = useAppStore((s) => s.user)!;
  const showToast = useAppStore((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.name ?? "");
  const fileRef = useRef<HTMLInputElement>(null);

  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      await uploadProfilePhoto(file);
      showToast(t("photoSaved"));
      haptic(20);
    } catch (e) {
      showToast(t(authErrorKey(e)));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="rounded-2xl border border-line bg-surface-2 p-4">
      <div className="flex items-center gap-3">
        <div className="relative shrink-0">
          <button
            onClick={() => (user.photo ? setMenu(!menu) : fileRef.current?.click())}
            className="relative block rounded-full ring-2 ring-accent/40 ring-offset-2 ring-offset-surface-2"
            aria-label={t(user.photo ? "changePhoto" : "uploadPhoto")}
          >
            <Avatar size={64} />
            <span className="absolute -bottom-0.5 -right-0.5 grid size-7 place-items-center rounded-full border-2 border-surface-solid bg-accent text-white">
              {busy ? <Loader2 size={13} className="animate-spin" /> : <Camera size={13} />}
            </span>
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
          {menu && (
            <div className="absolute left-0 top-full z-10 mt-2 w-44 overflow-hidden rounded-xl border border-line bg-surface-solid shadow-panel">
              <button
                onClick={() => {
                  setMenu(false);
                  fileRef.current?.click();
                }}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm hover:bg-surface-3"
              >
                <Camera size={15} /> {t("changePhoto")}
              </button>
              <button
                onClick={async () => {
                  setMenu(false);
                  await removeProfilePhoto().catch((e) => showToast(t(authErrorKey(e))));
                }}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-danger hover:bg-danger/10"
              >
                <Trash2 size={15} /> {t("removePhoto")}
              </button>
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          {editing ? (
            <form
              className="flex items-center gap-1.5"
              onSubmit={async (e) => {
                e.preventDefault();
                await updateDisplayName(name).catch(() => {});
                setEditing(false);
              }}
            >
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
                className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-surface-solid px-3 text-base outline-none focus:border-accent"
                aria-label={t("yourName")}
              />
              <button type="submit" className="grid size-10 place-items-center rounded-lg bg-accent text-white" aria-label={t("save")}>
                <Check size={16} />
              </button>
            </form>
          ) : (
            <button onClick={() => setEditing(true)} className="group flex max-w-full items-center gap-1.5 text-left" aria-label={t("editName")}>
              <span className="truncate text-base font-semibold">{user.name || user.phone || user.email}</span>
              <Pencil size={13} className="shrink-0 text-fg-3 group-hover:text-fg" />
            </button>
          )}
          <div className="truncate text-sm text-fg-3">{user.email || user.phone}</div>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-xl bg-ok/10 px-3 py-2 text-xs font-medium text-ok">
        <Cloud size={15} /> {t("synced")}
      </div>
      {user.email && user.hasPassword && !user.emailVerified && <VerifyEmail email={user.email} />}
    </div>
  );
}

function VerifyEmail({ email }: { email: string }) {
  const t = useT();
  const showToast = useAppStore((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
      <div className="flex items-center gap-2 text-sm font-semibold text-amber-600 dark:text-amber-400">
        <MailCheck size={16} /> {t("verifyTitle")}
      </div>
      <p className="mt-1 text-xs text-fg-2">{t("verifyBody", { email })}</p>
      <div className="mt-2 flex gap-2">
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await refreshUser().catch(() => {});
            setBusy(false);
            if (useAppStore.getState().user?.emailVerified) showToast(t("verified"));
          }}
          className="btn-primary h-9 flex-1 rounded-lg text-xs font-semibold"
        >
          {t("iVerified")}
        </button>
        <button
          onClick={() =>
            resendVerification()
              .then(() => showToast(t("verifySent")))
              .catch((e) => showToast(t(authErrorKey(e))))
          }
          className="h-9 rounded-lg border border-line px-3 text-xs font-medium hover:bg-surface-3"
        >
          {t("resend")}
        </button>
      </div>
    </div>
  );
}

/** Set a password (Google accounts) or change it. */
function PasswordCard() {
  const t = useT();
  const user = useAppStore((s) => s.user);
  const showToast = useAppStore((s) => s.showToast);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<DictKey | null>(null);
  if (!user?.email) return null;
  const has = user.hasPassword;

  return (
    <form
      className="rounded-2xl border border-line bg-surface-2 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (next !== confirm) return setError("err_mismatch");
        setBusy(true);
        setError(null);
        try {
          if (has) await changeAccountPassword(current, next);
          else await setAccountPassword(next);
          setCurrent("");
          setNext("");
          setConfirm("");
          showToast(t("passwordSaved"));
          haptic(20);
        } catch (err) {
          setError(authErrorKey(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <KeyRound size={15} /> {t("passwordSection")}
      </h3>
      {!has && <p className="mt-1 text-xs text-fg-3">{t("setPasswordHint")}</p>}
      <div className="mt-3 flex flex-col gap-2.5">
        {has && <Field type="password" placeholder={t("currentPassword")} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />}
        <Field type="password" placeholder={t("newPassword")} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" minLength={6} required />
        <Field type="password" placeholder={t("confirmPassword")} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" minLength={6} required />
        {error && <p className="text-xs text-danger">{t(error)}</p>}
        <button type="submit" disabled={busy} className="flex h-11 items-center justify-center gap-2 rounded-xl border border-accent/50 text-sm font-semibold text-accent hover:bg-accent/10 disabled:opacity-60">
          {busy && <Loader2 size={16} className="animate-spin" />}
          {t(has ? "changePassword" : "setPassword")}
        </button>
      </div>
    </form>
  );
}

function Field(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className="h-12 w-full rounded-xl border border-line bg-surface-2 px-4 text-base outline-none transition placeholder:text-fg-3 focus:border-accent focus:ring-2 focus:ring-accent/30"
    />
  );
}

function SignIn() {
  const t = useT();
  const [tab, setTab] = useState<"signin" | "signup">("signin");
  const [useLink, setUseLink] = useState(false);
  const linkPending = useAppStore((s) => !!s.emailLinkUrl);
  const linkError = useAppStore((s) => s.emailLinkError);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<DictKey | null>(null);
  const [notice, setNotice] = useState<DictKey | null>(null);

  const run = async (what: string, fn: () => Promise<unknown>) => {
    setBusy(what);
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch (e) {
      setError(authErrorKey(e));
      haptic(30);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm leading-relaxed text-fg-2">{t("signInBody")}</p>

      <button
        onClick={() => run("google", signInWithGoogle)}
        disabled={!!busy}
        className="flex h-12 items-center justify-center gap-3 rounded-2xl border border-line bg-white text-[15px] font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 active:scale-[.98] disabled:opacity-60"
      >
        {busy === "google" ? <Loader2 size={18} className="animate-spin" /> : <GoogleLogo />}
        {t("continueGoogle")}
      </button>

      <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-fg-3">
        <span className="h-px flex-1 bg-line" />
        <span>{lang() === "bn" ? "অথবা" : "or"}</span>
        <span className="h-px flex-1 bg-line" />
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-3/60 p-1">
        {(["signin", "signup"] as const).map((id) => (
          <button
            key={id}
            onClick={() => {
              setTab(id);
              setError(null);
            }}
            aria-pressed={tab === id}
            className={clsx(
              "flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-medium transition",
              tab === id ? "chip-active" : "text-fg-2",
            )}
          >
            {id === "signin" ? <KeyRound size={15} /> : <UserPlus size={15} />}
            {t(id === "signin" ? "signIn" : "createAccount")}
          </button>
        ))}
      </div>

      {linkPending ? (
        <ConfirmLinkForm busy={busy} run={run} />
      ) : tab === "signup" ? (
        <SignUpForm busy={busy} run={run} onMismatch={() => setError("err_mismatch")} />
      ) : useLink ? (
        <LinkForm busy={busy} run={run} />
      ) : (
        <EmailForm busy={busy} run={run} onNotice={setNotice} />
      )}
      {tab === "signin" && !linkPending && (
        <button onClick={() => setUseLink(!useLink)} className="-mt-1 text-sm font-medium text-accent">
          {t(useLink ? "backToPassword" : "orEmailLink")}
        </button>
      )}
      {linkError && !error && <p className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{t(linkError)}</p>}

      {error && <p className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{t(error)}</p>}
      {notice && <p className="rounded-xl bg-ok/10 px-3 py-2 text-sm text-ok">{t(notice)}</p>}
    </div>
  );
}

function lang() {
  return useAppStore.getState().lang;
}

type Run = (what: string, fn: () => Promise<unknown>) => Promise<void>;

function EmailForm({ busy, run, onNotice }: { busy: string | null; run: Run; onNotice: (k: DictKey) => void }) {
  const t = useT();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run("email", () => emailSignIn(email, password));
      }}
    >
      <Field type="email" inputMode="email" placeholder={t("email")} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
      <Field type="password" placeholder={t("password")} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
      <button type="submit" disabled={!!busy} className="btn-primary flex h-12 items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold disabled:opacity-60">
        {busy === "email" && <Loader2 size={17} className="animate-spin" />}
        {t("signIn")}
      </button>
      <button
        type="button"
        className="self-end text-sm text-fg-3 hover:text-fg"
        onClick={() => email && run("reset", () => resetPassword(email).then(() => onNotice("resetSent")))}
      >
        {t("forgotPassword")}
      </button>
    </form>
  );
}

function SignUpForm({ busy, run, onMismatch }: { busy: string | null; run: Run; onMismatch: () => void }) {
  const t = useT();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (password !== confirm) return onMismatch();
        run("signup", () => emailSignUp(email, password, name));
      }}
    >
      <p className="text-sm text-fg-2">{t("signUpBody")}</p>
      <Field placeholder={t("yourName")} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
      <Field type="email" inputMode="email" placeholder={t("email")} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
      <Field type="password" placeholder={t("password")} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={6} required />
      <Field type="password" placeholder={t("confirmPassword")} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" minLength={6} required />
      <button type="submit" disabled={!!busy} className="btn-primary flex h-12 items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold disabled:opacity-60">
        {busy === "signup" ? <Loader2 size={17} className="animate-spin" /> : <UserPlus size={17} />}
        {t("createAccount")}
      </button>
    </form>
  );
}

/** Passwordless: we email a link, tapping it in Gmail signs you in. */
function LinkForm({ busy, run }: { busy: string | null; run: Run }) {
  const t = useT();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);

  if (sentTo) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-ok/30 bg-ok/10 px-4 py-5 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-ok text-white">
          <MailCheck size={22} />
        </span>
        <p className="text-sm font-semibold">{t("linkSentTitle")}</p>
        <p className="text-sm text-fg-2">{t("linkSentBody", { email: sentTo })}</p>
        <button onClick={() => setSentTo(null)} className="text-sm font-medium text-accent">
          {t("useOtherEmail")}
        </button>
      </div>
    );
  }
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run("link", async () => {
          await sendEmailLink(email);
          setSentTo(email.trim());
        });
      }}
    >
      <Field type="email" inputMode="email" placeholder={t("gmailPlaceholder")} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
      <button type="submit" disabled={!!busy} className="btn-primary flex h-12 items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold disabled:opacity-60">
        {busy === "link" ? <Loader2 size={17} className="animate-spin" /> : <Mail size={17} />}
        {t("sendLink")}
      </button>
      <p className="text-xs text-fg-3">{t("linkHint")}</p>
    </form>
  );
}

/** The sign-in link was opened on a different device: ask which email it was sent to. */
function ConfirmLinkForm({ busy, run }: { busy: string | null; run: Run }) {
  const t = useT();
  const [email, setEmail] = useState("");
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run("confirm", () => finishEmailLink(email));
      }}
    >
      <p className="text-sm text-fg-2">{t("confirmLinkEmail")}</p>
      <Field type="email" placeholder={t("email")} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required autoFocus />
      <button type="submit" disabled={!!busy} className="btn-primary flex h-12 items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold disabled:opacity-60">
        {busy === "confirm" && <Loader2 size={17} className="animate-spin" />}
        {t("signIn")}
      </button>
    </form>
  );
}

function LiveShareCard() {
  const t = useT();
  const lng = useAppStore((s) => s.lang);
  const user = useAppStore((s) => s.user);
  const live = useAppStore((s) => s.liveShare);
  const showToast = useAppStore((s) => s.showToast);
  const setOpen = useAppStore((s) => s.setAccountOpen);
  const [minutes, setMinutes] = useState(60);
  const [busy, setBusy] = useState(false);

  const shareOut = async (id: string) => {
    const url = shareLink(id);
    if (navigator.share) {
      await navigator.share({ title: "AmarMap", text: t("shareLinkText"), url }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(url);
      showToast(t("linkCopied"));
    }
  };

  return (
    <div className="rounded-2xl border border-line bg-surface-2 p-4">
      <div className="flex items-center gap-3">
        <span className={clsx("grid size-10 place-items-center rounded-xl text-white", live ? "bg-gradient-to-br from-emerald-500 to-teal-600" : "bg-gradient-to-br from-sky-500 to-indigo-600")}>
          <Radio size={19} className={live ? "animate-pulse" : ""} />
        </span>
        <div className="min-w-0">
          <h3 className="font-semibold">{t("liveShare")}</h3>
          {live && (
            <p className="text-xs font-medium text-ok">
              {t("sharingUntil", {
                time: new Date(live.expiresAt).toLocaleTimeString(lng === "bn" ? "bn-BD" : "en-US", { hour: "numeric", minute: "2-digit" }),
              })}
            </p>
          )}
        </div>
      </div>
      {!live && <p className="mt-2 text-xs leading-relaxed text-fg-3">{t("liveShareBody")}</p>}

      {!user ? (
        <p className="mt-3 rounded-xl bg-surface-3/70 px-3 py-2 text-xs text-fg-2">{t("signInToShare")}</p>
      ) : live ? (
        <div className="mt-3 grid grid-cols-[1fr_auto_auto] gap-2">
          <button onClick={() => shareOut(live.id)} className="btn-primary flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold">
            <Share2 size={16} /> {t("share")}
          </button>
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(shareLink(live.id));
              showToast(t("linkCopied"));
            }}
            className="grid size-11 place-items-center rounded-xl border border-line hover:bg-surface-3"
            aria-label={t("copyLink")}
            title={t("copyLink")}
          >
            <Copy size={16} />
          </button>
          <button onClick={() => stopLiveShare()} className="h-11 rounded-xl border border-danger/40 px-3 text-sm font-semibold text-danger hover:bg-danger/10">
            {t("stopSharing")}
          </button>
        </div>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-surface-3/60 p-1">
            {([15, 60, 240] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMinutes(m)}
                aria-pressed={minutes === m}
                className={clsx("h-9 rounded-lg text-sm font-medium", minutes === m ? "chip-active" : "text-fg-2")}
              >
                {t(`for${m}` as DictKey)}
              </button>
            ))}
          </div>
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const id = await startLiveShare(minutes);
                haptic(20);
                await shareOut(id);
                setOpen(false);
              } catch (e) {
                showToast(t(e instanceof Error && e.message === "no_location" ? "locationUnavailable" : "err_generic"));
              } finally {
                setBusy(false);
              }
            }}
            className="btn-primary mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold disabled:opacity-60"
          >
            {busy ? <Loader2 size={17} className="animate-spin" /> : <Radio size={17} />} {t("startSharing")}
          </button>
        </>
      )}
    </div>
  );
}

function SettingsCard() {
  const t = useT();
  const lang = useAppStore((s) => s.lang);
  const theme = useAppStore((s) => s.theme);
  const setLang = useAppStore((s) => s.setLang);
  const setTheme = useAppStore((s) => s.setTheme);
  return (
    <div className="rounded-2xl border border-line bg-surface-2 p-4">
      <h3 className="mb-3 text-sm font-semibold">{t("settings")}</h3>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-fg-2">{t("language")}</span>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-3/60 p-1">
            {(["bn", "en"] as const).map((l) => (
              <button key={l} onClick={() => setLang(l)} aria-pressed={lang === l} className={clsx("h-9 rounded-lg px-4 text-sm font-medium", lang === l ? "chip-active" : "text-fg-2")}>
                {l === "bn" ? "বাংলা" : "English"}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-fg-2">{t("theme")}</span>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-3/60 p-1">
            {(["dark", "light"] as const).map((m) => (
              <button key={m} onClick={() => setTheme(m)} aria-pressed={theme === m} className={clsx("flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium", theme === m ? "chip-active" : "text-fg-2")}>
                {m === "dark" ? <Moon size={14} /> : <Sun size={14} />} {t(m)}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
