import type { FirebaseApp } from "firebase/app";
import type { Auth } from "firebase/auth";
import type { Firestore } from "firebase/firestore";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

/** Accounts are optional: without a config the map works as before, just signed out. */
export const firebaseEnabled = !!(config.apiKey && config.projectId && config.appId);

export interface FB {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  authMod: typeof import("firebase/auth");
  fs: typeof import("firebase/firestore");
}

let loading: Promise<FB> | null = null;

/** Loads the Firebase SDK on first use, so the map's first paint doesn't wait for it. */
export function fb(): Promise<FB> {
  if (!firebaseEnabled) return Promise.reject(new Error("firebase_not_configured"));
  loading ??= (async () => {
    const [{ initializeApp, getApps }, authMod, fs] = await Promise.all([
      import("firebase/app"),
      import("firebase/auth"),
      import("firebase/firestore"),
    ]);
    const app = getApps()[0] ?? initializeApp(config);
    const auth = authMod.getAuth(app);
    auth.useDeviceLanguage();
    const db = fs.getFirestore(app);
    return { app, auth, db, authMod, fs };
  })();
  return loading;
}
