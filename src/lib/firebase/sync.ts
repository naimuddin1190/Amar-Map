import { useAppStore } from "@/lib/store";
import type { Place } from "@/lib/types";
import { fb } from "./index";

/** Firestore document ids can't contain "/". */
const docId = (id: string) => encodeURIComponent(id).slice(0, 700);

/**
 * Keeps saved places in users/{uid}/places. On first sign-in the places saved on
 * this device are merged into the account; after that the account is the source.
 */
export function startSavedSync(uid: string): () => void {
  let stopped = false;
  let unsubSnap = () => {};
  let unsubStore = () => {};
  let cloud = new Map<string, Place>(); // what the account holds, by place id
  let applying = false;

  fb().then(({ db, fs }) => {
    if (stopped) return;
    const col = fs.collection(db, "users", uid, "places");
    let first = true;

    const push = (list: Place[]) => {
      const ids = new Set(list.map((p) => p.id));
      for (const p of list) {
        if (!cloud.has(p.id)) {
          cloud.set(p.id, p);
          const data = Object.fromEntries(
            Object.entries({ ...p, isMyLocation: undefined, savedAt: Date.now() }).filter(([, v]) => v !== undefined),
          );
          fs.setDoc(fs.doc(col, docId(p.id)), data).catch(() => {});
        }
      }
      for (const id of [...cloud.keys()]) {
        if (!ids.has(id)) {
          cloud.delete(id);
          fs.deleteDoc(fs.doc(col, docId(id))).catch(() => {});
        }
      }
    };


    unsubSnap = fs.onSnapshot(
      col,
      (snap) => {
        const next = new Map<string, Place>();
        snap.forEach((d) => {
          const p = d.data() as Place & { savedAt?: number };
          next.set(p.id, { id: p.id, name: p.name, address: p.address, lng: p.lng, lat: p.lat, category: p.category });
        });
        cloud = next;
        const local = useAppStore.getState().savedPlaces;
        let merged: Place[];
        if (first) {
          first = false;
          // keep device-only places, account places after them
          merged = [...local, ...[...next.values()].filter((p) => !local.some((l) => l.id === p.id))];
        } else {
          // keep local order for places that are still in the account
          merged = [
            ...local.filter((l) => next.has(l.id)),
            ...[...next.values()].filter((p) => !local.some((l) => l.id === p.id)),
          ];
        }
        applying = true;
        useAppStore.setState({ savedPlaces: merged });
        applying = false;
        push(merged);
      },
      () => {
        // rules not published yet or offline: places stay on this device
      },
    );


    unsubStore = useAppStore.subscribe((s, prev) => {
      if (applying || s.savedPlaces === prev.savedPlaces || first) return;
      push(s.savedPlaces);
    });
  });

  return () => {
    stopped = true;
    unsubSnap();
    unsubStore();
  };
}
