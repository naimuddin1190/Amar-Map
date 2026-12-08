import type { User } from "firebase/auth";
import { useAppStore, type AppUser } from "@/lib/store";
import { isMobile } from "@/lib/ui/viewport";
import type { DictKey } from "@/lib/i18n";
import { fb, firebaseEnabled } from "./index";
import { startSavedSync } from "./sync";

let stopSync: (() => void) | null = null;

/** Starts listening for the signed-in user. Call once. */
export function initAuth() {
  if (!firebaseEnabled) {
    useAppStore.setState({ authReady: true });
    return () => {};
  }
  let unsub = () => {};
  let cancelled = false;
  fb()
    .then(({ auth, authMod }) => {
      if (cancelled) return;
      // Finishes a Google sign-in that went through a full-page redirect (phones).
      authMod.getRedirectResult(auth).catch(() => {});
      // Opened from the sign-in link in the email.
      if (authMod.isSignInWithEmailLink(auth, location.href)) {
        const url = location.href;
        useAppStore.setState({ emailLinkUrl: url });
        cleanUrl();
        finishEmailLink().catch((e) => {
          useAppStore.setState({ accountOpen: true, emailLinkError: authErrorKey(e) });
        });
      }
      unsub = authMod.onAuthStateChanged(auth, (u) => {
        stopSync?.();
        stopSync = null;
        useAppStore.setState({ authReady: true, user: u ? toAppUser(u) : null });
        if (u) stopSync = startSavedSync(u.uid);
      });
    })
    .catch(() => useAppStore.setState({ authReady: true }));
  return () => {
    cancelled = true;
    unsub();
    stopSync?.();
  };
}

export async function signInWithGoogle() {
  const { auth, authMod } = await fb();
  const provider = new authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  // Popups are unreliable in phone browsers and installed PWAs; redirect there.
  if (isMobile()) return authMod.signInWithRedirect(auth, provider);
  try {
    await authMod.signInWithPopup(auth, provider);
  } catch (e) {
    if (code(e) === "auth/popup-blocked") return authMod.signInWithRedirect(auth, provider);
    throw e;
  }
}

export async function emailSignIn(email: string, password: string) {
  const { auth, authMod } = await fb();
  await authMod.signInWithEmailAndPassword(auth, email.trim(), password);
}

function toAppUser(u: User): AppUser {
  return {
    uid: u.uid,
    name: u.displayName,
    email: u.email,
    phone: u.phoneNumber,
    photo: u.photoURL,
    emailVerified: u.emailVerified,
    hasPassword: u.providerData.some((p) => p.providerId === "password"),
  };
}

/** Re-reads the signed-in user (after verifying the email, setting a password…). */
export async function refreshUser() {
  const { auth } = await fb();
  if (!auth.currentUser) return;
  await auth.currentUser.reload();
  useAppStore.setState({ user: toAppUser(auth.currentUser) });
}

export async function emailSignUp(email: string, password: string, name: string) {
  const { auth, authMod } = await fb();
  const cred = await authMod.createUserWithEmailAndPassword(auth, email.trim(), password);
  if (name.trim()) await authMod.updateProfile(cred.user, { displayName: name.trim() });
  // Gmail gets a "verify your email" message.
  await authMod.sendEmailVerification(cred.user, { url: location.origin }).catch(() => {});
  // onAuthStateChanged fired before the name was set; refresh it.
  useAppStore.setState({ user: toAppUser(cred.user) });
}

export async function resendVerification() {
  const { auth, authMod } = await fb();
  if (auth.currentUser) await authMod.sendEmailVerification(auth.currentUser, { url: location.origin });
}

/** Google-only account: adds an email + password sign-in to it. */
export async function setAccountPassword(password: string) {
  const { auth, authMod } = await fb();
  const u = auth.currentUser;
  if (!u?.email) throw Object.assign(new Error("no email"), { code: "auth/missing-email" });
  await authMod.linkWithCredential(u, authMod.EmailAuthProvider.credential(u.email, password));
  await refreshUser();
}

/** Changes the password after confirming the current one. */
export async function changeAccountPassword(current: string, next: string) {
  const { auth, authMod } = await fb();
  const u = auth.currentUser;
  if (!u?.email) throw Object.assign(new Error("no email"), { code: "auth/missing-email" });
  await authMod.reauthenticateWithCredential(u, authMod.EmailAuthProvider.credential(u.email, current));
  await authMod.updatePassword(u, next);
}

export async function resetPassword(email: string) {
  const { auth, authMod } = await fb();
  await authMod.sendPasswordResetEmail(auth, email.trim());
}

const LINK_EMAIL_KEY = "am-signin-email";

/** Passwordless: emails a sign-in link; tapping it in Gmail signs the user in. */
export async function sendEmailLink(email: string) {
  const { auth, authMod } = await fb();
  await authMod.sendSignInLinkToEmail(auth, email.trim(), {
    url: `${location.origin}/?signin=1`,
    handleCodeInApp: true,
  });
  localStorage.setItem(LINK_EMAIL_KEY, email.trim());
}

/** Finishes an email-link sign-in. `email` is needed when the link opened on another device. */
export async function finishEmailLink(email?: string) {
  const { auth, authMod } = await fb();
  const url = useAppStore.getState().emailLinkUrl ?? location.href;
  const addr = (email ?? localStorage.getItem(LINK_EMAIL_KEY) ?? "").trim();
  if (!addr) {
    useAppStore.setState({ emailLinkUrl: url, accountOpen: true });
    return;
  }
  await authMod.signInWithEmailLink(auth, addr, url);
  localStorage.removeItem(LINK_EMAIL_KEY);
  useAppStore.setState({ emailLinkUrl: null });
}

/** Drops the sign-in link's parameters from the address bar, keeping the map position. */
function cleanUrl() {
  history.replaceState(null, "", `${location.pathname}${location.hash}`);
}

export async function signOutUser() {
  const { auth, authMod } = await fb();
  await authMod.signOut(auth);
}

function code(e: unknown): string {
  return typeof e === "object" && e && "code" in e ? String((e as { code: unknown }).code) : "";
}

/** Maps a Firebase error to a message key the user can understand. */
export function authErrorKey(e: unknown): DictKey {
  switch (code(e)) {
    case "auth/invalid-email":
      return "err_email";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "err_login";
    case "auth/requires-recent-login":
      return "err_recentLogin";
    case "auth/provider-already-linked":
    case "auth/credential-already-in-use":
      return "err_passwordExists";
    case "auth/email-already-in-use":
      return "err_emailUsed";
    case "auth/weak-password":
      return "err_weakPassword";
    case "auth/invalid-action-code":
    case "auth/expired-action-code":
      return "err_linkExpired";
    case "auth/too-many-requests":
      return "err_tooMany";
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "err_cancelled";
    case "auth/operation-not-allowed":
    case "auth/billing-not-enabled":
      return "err_methodOff";
    case "auth/network-request-failed":
      return "err_network";
    default:
      return "err_generic";
  }
}
