import { useEffect } from "react";
import { create } from "zustand";
import { fb, firebaseEnabled } from "@/lib/firebase";
import { useAppStore } from "@/lib/store";

/**
 * Is the signed-in user the admin? The Firestore rules decide: only the admin
 * may read config/barikoi, so a successful read means yes. No email in the code.
 */
const useAdminState = create<{ uid: string | null; admin: boolean }>(() => ({ uid: null, admin: false }));

export function useIsAdmin(): boolean {
  const uid = useAppStore((s) => s.user?.uid ?? null);
  const verified = useAppStore((s) => !!s.user?.emailVerified);
  const state = useAdminState();

  useEffect(() => {
    if (!firebaseEnabled || !uid || !verified || useAdminState.getState().uid === uid) return;
    let live = true;
    useAdminState.setState({ uid, admin: false });
    fb()
      .then(({ db, fs }) => fs.getDoc(fs.doc(db, "config", "barikoi")))
      .then(() => live && useAdminState.setState({ uid, admin: true }))
      .catch(() => {});
    return () => {
      live = false;
      if (useAdminState.getState().uid === uid && !useAdminState.getState().admin) useAdminState.setState({ uid: null });
    };
  }, [uid, verified]);

  return !!uid && state.uid === uid && state.admin;
}
