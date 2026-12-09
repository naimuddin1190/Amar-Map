import { create } from "zustand";
import { persist } from "zustand/middleware";
import { askNotificationPermission } from "@/lib/nav/background";
import type { DictKey } from "@/lib/i18n/dict";
import type {
  Basemap,
  Lang,
  LngLat,
  MeasureKind,
  NavTrip,
  NearbyCategory,
  PanelId,
  Place,
  Route,
  ThemeMode,
  TravelMode,
  TripRecord,
} from "./types";

/** Chase camera defaults: no extra zoom, low behind the car. */
export const NAV_CAM = { dz: 0, pitch: 66, rot: 0 };

export interface AppUser {
  uid: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  photo: string | null;
  emailVerified: boolean;
  /** Has an email + password sign-in (Google-only accounts don't, until they set one). */
  hasPassword: boolean;
}

/** Someone's shared live location, as the viewer sees it. */
export interface SharedLocation {
  id: string;
  name: string;
  lng: number;
  lat: number;
  heading: number | null;
  speed: number | null;
  updatedAt: number;
  expiresAt: number;
  active: boolean;
  dest?: { name: string; lng: number; lat: number } | null;
  etaAt?: number | null;
}

export interface ReachState {
  center: Place;
  mode: TravelMode;
  status: "loading" | "ready" | "error";
  data: GeoJSON.FeatureCollection | null;
  minutes: number[];
}

export interface UserLocation {
  lng: number;
  lat: number;
  accuracy: number;
  heading: number | null;
  /** When this fix was taken (ms since epoch). */
  time: number;
  /** Metres per second, when known. */
  speed?: number | null;
}

interface AppState {
  // preferences (persisted)
  lang: Lang;
  theme: ThemeMode;
  basemap: Basemap;
  buildings3d: boolean;
  /** Building blocks on top of satellite photos (off: the photo already shows the roofs). */
  satBuildings: boolean;
  setSatBuildings: (v: boolean) => void;
  terrain: boolean;
  bdHighlight: boolean;

  // ui
  panel: PanelId;
  panelOpen: boolean;
  toast: string | null;

  // explore
  selectedPlace: Place | null;
  nearbyCategory: NearbyCategory | null;
  results: Place[];

  // directions
  waypoints: (Place | null)[];
  mode: TravelMode;
  routes: Route[];
  activeRoute: number;
  routeStatus: "idle" | "loading" | "error";

  // location
  userLocation: UserLocation | null;
  locating: boolean;

  // measure
  measureKind: MeasureKind;
  measurePoints: LngLat[];

  // saved (persisted)
  savedPlaces: Place[];

  // navigation
  nav: { active: boolean; simulate: boolean };
  /** The trip under way (origin, start time, distance so far). */
  navTrip: NavTrip | null;
  /** The "you have arrived" card after a trip ends. */
  arrival: TripRecord | null;
  /** Saved trips (signed-in users), newest first. */
  trips: TripRecord[];
  /** A trip back home the user put off for later ("I'll go back later"). */
  returnLater: { from: Place; to: Place; at: number } | null;
  /** A saved trip opened as a receipt. */
  tripView: TripRecord | null;
  setArrival: (t: TripRecord | null) => void;
  saveTrip: (t: TripRecord) => void;
  removeTrip: (id: string) => void;
  setReturnLater: (r: AppState["returnLater"]) => void;
  setTripView: (t: TripRecord | null) => void;
  /** Route from where you are back to a place (the way you came). */
  goBackTo: (p: Place) => void;
  navFollow: boolean;
  voiceOn: boolean;
  /** Re-centring also puts the chase camera's zoom and tilt back. */
  setNavFollow: (v: boolean) => void;
  /** The driver's own zoom (added to the automatic one) and tilt for the chase camera. */
  navCam: { dz: number; pitch: number; rot: number };
  setNavCam: (c: Partial<{ dz: number; pitch: number; rot: number }>) => void;
  /** Phone bottom sheet pulled up to full height (map controls step aside). */
  sheetFull: boolean;
  /** Where the nav car is drawn: snapped onto the route when close to it. */
  navPose: { lng: number; lat: number; heading: number } | null;
  /** What to draw for the traveller when it differs from the mode (walking to the train). */
  navVehicle: TravelMode | null;
  setSheetFull: (v: boolean) => void;

  setMeasureKind: (k: MeasureKind) => void;
  addMeasurePoint: (p: LngLat) => void;
  moveMeasurePoint: (i: number, p: LngLat) => void;
  undoMeasure: () => void;
  clearMeasure: () => void;
  toggleSaved: (p: Place) => boolean;
  removeSaved: (id: string) => void;
  startNav: (simulate: boolean) => void;
  stopNav: () => void;
  setVoiceOn: (v: boolean) => void;

  setLang: (l: Lang) => void;
  setTheme: (t: ThemeMode) => void;
  setBasemap: (b: Basemap) => void;
  setBuildings3d: (v: boolean) => void;
  setTerrain: (v: boolean) => void;
  setBdHighlight: (v: boolean) => void;
  openPanel: (p: PanelId) => void;
  setPanelOpen: (v: boolean) => void;
  showToast: (msg: string) => void;
  selectPlace: (p: Place | null) => void;
  setNearby: (c: NearbyCategory | null, results: Place[]) => void;
  /** "How far can I go" areas around a place. */
  reach: ReachState | null;
  // accounts
  user: AppUser | null;
  authReady: boolean;
  accountOpen: boolean;
  setAccountOpen: (v: boolean) => void;
  /** My live-location share while it runs. */
  liveShare: { id: string; expiresAt: number } | null;
  /** A share I'm watching (opened from a link). */
  watching: SharedLocation | null;
  watchingId: string | null;
  watchFailed: boolean;
  /** An email sign-in link that still needs the email address (opened on another device). */
  emailLinkUrl: string | null;
  emailLinkError: DictKey | null;
  setReach: (r: ReachState | null) => void;
  setWaypoint: (i: number, p: Place | null) => void;
  addWaypoint: () => void;
  removeWaypoint: (i: number) => void;
  swapEnds: () => void;
  /** Fill the first empty waypoint (used by map clicks in directions mode). */
  fillNextWaypoint: (p: Place) => void;
  setMode: (m: TravelMode) => void;
  setRoutes: (r: Route[]) => void;
  setActiveRoute: (i: number) => void;
  setRouteStatus: (s: AppState["routeStatus"]) => void;
  directionsTo: (p: Place) => void;
  directionsFrom: (p: Place) => void;
  setUserLocation: (u: UserLocation | null) => void;
  setLocating: (v: boolean) => void;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      lang: "bn",
      theme: "dark",
      basemap: "satellite",
      buildings3d: true,
      satBuildings: false,
      setSatBuildings: (satBuildings) => set({ satBuildings }),
      terrain: false,
      bdHighlight: true,

      panel: "explore",
      panelOpen: true,
      toast: null,

      selectedPlace: null,
      nearbyCategory: null,
      results: [],

      waypoints: [null, null],
      mode: "car",
      routes: [],
      activeRoute: 0,
      routeStatus: "idle",

      userLocation: null,
      locating: false,

      measureKind: "area",
      measurePoints: [],
      savedPlaces: [],
      nav: { active: false, simulate: false },
      navFollow: true,
      voiceOn: true,
      setNavFollow: (navFollow) => set(navFollow ? { navFollow, navCam: NAV_CAM } : { navFollow }),
      navCam: NAV_CAM,
      setNavCam: (c) => set((s) => ({ navCam: { ...s.navCam, ...c } })),
      sheetFull: false,
      navPose: null,
      navVehicle: null,
      setSheetFull: (sheetFull) => set({ sheetFull }),

      setMeasureKind: (measureKind) => set({ measureKind }),
      addMeasurePoint: (p) => set((s) => ({ measurePoints: [...s.measurePoints, p] })),
      moveMeasurePoint: (i, p) =>
        set((s) => ({ measurePoints: s.measurePoints.map((q, j) => (j === i ? p : q)) })),
      undoMeasure: () => set((s) => ({ measurePoints: s.measurePoints.slice(0, -1) })),
      clearMeasure: () => set({ measurePoints: [] }),
      toggleSaved: (p) => {
        const exists = get().savedPlaces.some((x) => x.id === p.id);
        set((s) => ({
          savedPlaces: exists
            ? s.savedPlaces.filter((x) => x.id !== p.id)
            : [{ ...p, isMyLocation: undefined }, ...s.savedPlaces].slice(0, 200),
        }));
        return !exists;
      },
      removeSaved: (id) => set((s) => ({ savedPlaces: s.savedPlaces.filter((x) => x.id !== id) })),
      startNav: (simulate) => {
        if (!simulate) askNotificationPermission();
        const s = get();
        const origin = s.waypoints[0] ?? (s.userLocation ? myLocationPlace(s.userLocation) : null);
        set({
          nav: { active: true, simulate },
          navFollow: true,
          navCam: NAV_CAM,
          panelOpen: false,
          arrival: null,
          navTrip: origin ? { origin: { ...origin }, startedAt: Date.now(), traveledM: 0 } : null,
        });
      },
      navTrip: null,
      arrival: null,
      trips: [],
      returnLater: null,
      tripView: null,
      setArrival: (arrival) => set({ arrival }),
      saveTrip: (t) => set((s) => ({ trips: [t, ...s.trips.filter((x) => x.id !== t.id)].slice(0, 200) })),
      removeTrip: (id) => set((s) => ({ trips: s.trips.filter((x) => x.id !== id) })),
      setReturnLater: (returnLater) => set({ returnLater }),
      setTripView: (tripView) => set({ tripView }),
      goBackTo: (p) => {
        const s = get();
        const here = s.userLocation ? myLocationPlace(s.userLocation) : null;
        set({ waypoints: [here, { ...p, isMyLocation: undefined }], panel: "directions", panelOpen: true, returnLater: null, arrival: null });
      },
      stopNav: () => set({ nav: { active: false, simulate: false }, panelOpen: true, navPose: null, navVehicle: null }),
      setVoiceOn: (voiceOn) => set({ voiceOn }),

      setLang: (lang) => set({ lang }),
      setTheme: (theme) => set({ theme }),
      setBasemap: (basemap) => set({ basemap }),
      setBuildings3d: (buildings3d) => set({ buildings3d }),
      setTerrain: (terrain) => set({ terrain }),
      setBdHighlight: (bdHighlight) => set({ bdHighlight }),
      openPanel: (panel) => set({ panel, panelOpen: true }),
      setPanelOpen: (panelOpen) => set({ panelOpen }),
      showToast: (toast) => {
        clearTimeout(toastTimer);
        set({ toast });
        toastTimer = setTimeout(() => set({ toast: null }), 2600);
      },
      selectPlace: (selectedPlace) =>
        set(selectedPlace ? { selectedPlace, panel: get().panel === "layers" ? "explore" : get().panel, panelOpen: true } : { selectedPlace }),
      setNearby: (nearbyCategory, results) => set({ nearbyCategory, results }),
      reach: null,
      user: null,
      authReady: false,
      accountOpen: false,
      setAccountOpen: (accountOpen) => set({ accountOpen }),
      liveShare: null,
      watching: null,
      watchingId: null,
      watchFailed: false,
      emailLinkUrl: null,
      emailLinkError: null,
      setReach: (reach) => set({ reach }),
      setWaypoint: (i, p) =>
        set((s) => {
          const w = [...s.waypoints];
          w[i] = p;
          return { waypoints: w };
        }),
      addWaypoint: () =>
        set((s) => {
          if (s.waypoints.length >= 8) return s;
          const w = [...s.waypoints];
          w.splice(w.length - 1, 0, null); // insert before destination
          return { waypoints: w };
        }),
      removeWaypoint: (i) =>
        set((s) => {
          if (s.waypoints.length <= 2) {
            const w = [...s.waypoints];
            w[i] = null;
            return { waypoints: w };
          }
          return { waypoints: s.waypoints.filter((_, j) => j !== i) };
        }),
      swapEnds: () => set((s) => ({ waypoints: [...s.waypoints].reverse() })),
      fillNextWaypoint: (p) =>
        set((s) => {
          const w = [...s.waypoints];
          const i = w.findIndex((x) => x === null);
          w[i === -1 ? w.length - 1 : i] = p;
          return { waypoints: w };
        }),
      setMode: (mode) => set({ mode }),
      setRoutes: (routes) => set({ routes, activeRoute: 0 }),
      setActiveRoute: (activeRoute) => set({ activeRoute }),
      setRouteStatus: (routeStatus) => set({ routeStatus }),
      directionsTo: (p) =>
        set((s) => {
          const w = [...s.waypoints];
          w[w.length - 1] = p;
          if (!w[0] && s.userLocation) {
            w[0] = myLocationPlace(s.userLocation);
          }
          return { waypoints: w, panel: "directions", panelOpen: true };
        }),
      directionsFrom: (p) =>
        set((s) => {
          const w = [...s.waypoints];
          w[0] = p;
          return { waypoints: w, panel: "directions", panelOpen: true };
        }),
      setUserLocation: (userLocation) => set({ userLocation }),
      setLocating: (locating) => set({ locating }),
    }),
    {
      name: "amarmap-prefs",
      version: 2,
      // v2: the satellite map became the default; move anyone still on "auto" to it.
      migrate: (persisted, version) => {
        const p = (persisted ?? {}) as { basemap?: Basemap };
        if (version < 2 && (!p.basemap || p.basemap === "auto")) p.basemap = "satellite";
        return p as never;
      },
      partialize: (s) => ({
        lang: s.lang,
        theme: s.theme,
        basemap: s.basemap,
        buildings3d: s.buildings3d,
        satBuildings: s.satBuildings,
        terrain: s.terrain,
        bdHighlight: s.bdHighlight,
        mode: s.mode,
        savedPlaces: s.savedPlaces,
        trips: s.trips,
        returnLater: s.returnLater,
        voiceOn: s.voiceOn,
        measureKind: s.measureKind,
      }),
    },
  ),
);

export function myLocationPlace(u: { lng: number; lat: number }): Place {
  return { id: "my-location", name: "", lng: u.lng, lat: u.lat, isMyLocation: true };
}

