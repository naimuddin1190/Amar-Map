import type { ConfirmationResult, RecaptchaVerifier } from "firebase/auth";
import { useAppStore } from "@/lib/store";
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
      unsub = authMod.onAuthStateChanged(auth, (u) => {
        stopSync?.();
        stopSync = null;
        useAppStore.setState({
          authReady: true,
          user: u
            ? {
                uid: u.uid,
                name: u.displayName,
                email: u.email,
                phone: u.phoneNumber,
                photo: u.photoURL,
              }
            : null,
        });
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

export async function emailSignUp(email: string, password: string, name: string) {
  const { auth, authMod } = await fb();
  const cred = await authMod.createUserWithEmailAndPassword(auth, email.trim(), password);
  if (name.trim()) {
    await authMod.updateProfile(cred.user, { displayName: name.trim() });
    // onAuthStateChanged fired before the name was set; refresh it.
    const u = useAppStore.getState().user;
    if (u) useAppStore.setState({ user: { ...u, name: name.trim() } });
  }
}

export async function resetPassword(email: string) {
  const { auth, authMod } = await fb();
  await authMod.sendPasswordResetEmail(auth, email.trim());
}

let verifier: RecaptchaVerifier | null = null;

/** Bangladesh numbers: 01XXXXXXXXX or +8801XXXXXXXXX → +8801XXXXXXXXX. */
export function normalizeBdPhone(input: string): string | null {
  const d = input.replace(/[^\d+]/g, "").replace(/^\+?880/, "0");
  return /^01[3-9]\d{8}$/.test(d) ? `+88${d}` : null;
}

export async function sendPhoneCode(phone: string, containerId: string): Promise<ConfirmationResult> {
  const { auth, authMod } = await fb();
  verifier?.clear();
  verifier = new authMod.RecaptchaVerifier(auth, containerId, { size: "invisible" });
  try {
    return await authMod.signInWithPhoneNumber(auth, phone, verifier);
  } catch (e) {
    verifier.clear();
    verifier = null;
    throw e;
  }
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
    case "auth/email-already-in-use":
      return "err_emailUsed";
    case "auth/weak-password":
      return "err_weakPassword";
    case "auth/invalid-verification-code":
      return "err_code";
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
