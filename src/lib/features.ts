import { create } from "zustand";
import { fb, firebaseEnabled } from "@/lib/firebase";

/**
 * Parts of the app the admin can switch on and off (Firestore `public/app`,
 * readable by everyone, writable only by the admin per the rules), plus a
 * notice shown on the home card.
 */
export interface Features {
  directions: boolean;
  nearby: boolean;
  reach: boolean;
  measure: boolean;
  saved: boolean;
  layers: boolean;
  liveShare: boolean;
  trips: boolean;
  noticeBn: string;
  noticeEn: string;
}

export const DEFAULT_FEATURES: Features = {
  directions: true,
  nearby: true,
  reach: true,
  measure: true,
  saved: true,
  layers: true,
  liveShare: true,
  trips: true,
  noticeBn: "",
  noticeEn: "",
};

export const FEATURE_LABELS: [keyof Omit<Features, "noticeBn" | "noticeEn">, string, string][] = [
  ["directions", "দিকনির্দেশনা ও নেভিগেশন", "রুট, নেভিগেশন, হোম কার্ডের দ্রুত রুট"],
  ["nearby", "আশেপাশে", "রেস্টুরেন্ট, হাসপাতাল ইত্যাদি খোঁজা"],
  ["reach", "কত দূর যাওয়া যায়", "সময় অনুযায়ী পৌঁছানোর এলাকা"],
  ["measure", "মাপজোখ", "দূরত্ব আর জমির মাপ"],
  ["saved", "সেভড", "সেভ করা জায়গা আর ট্রিপ"],
  ["layers", "লেয়ার", "ম্যাপের ধরন, 3D, পাহাড়"],
  ["liveShare", "লাইভ লোকেশন শেয়ার", "অ্যাকাউন্ট পাতার লাইভ শেয়ার"],
  ["trips", "ট্রিপ সেভ", "পৌঁছানোর পর ট্রিপ সেভ, প্রিন্ট, WhatsApp"],
];

export const useFeatures = create<Features>(() => DEFAULT_FEATURES);

let started = false;
/** Follows the admin's switches live. Call once in the app. */
export function watchFeatures() {
  if (started || !firebaseEnabled) return () => {};
  started = true;
  let unsub = () => {};
  let stopped = false;
  fb()
    .then(({ db, fs }) => {
      if (stopped) return;
      unsub = fs.onSnapshot(
        fs.doc(db, "public", "app"),
        (snap) => useFeatures.setState({ ...DEFAULT_FEATURES, ...((snap.data() ?? {}) as Partial<Features>) }),
        () => {},
      );
    })
    .catch(() => {});
  return () => {
    stopped = true;
    started = false;
    unsub();
  };
}
