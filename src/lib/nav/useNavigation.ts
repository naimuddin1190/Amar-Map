"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { along, bbox, bearing, distance, length, lineSliceAlong, nearestPointOnLine, pointToLineDistance } from "@turf/turf";
import { myLocationPlace, useAppStore } from "@/lib/store";
import { getMap } from "@/lib/map/instance";
import { navRibbonGradient, navRibbonMask, setRouteAhead, setSignals, setTurnArrow } from "@/lib/map/navStyle";
import { locateMe, restartLocationWatch } from "@/lib/hooks";
import { formatDistance, formatDuration, translate } from "@/lib/i18n";
import { clearNavSession, closeNavNotification, saveNavSession, showNavNotification } from "./background";
import { describeStep } from "@/lib/i18n/maneuver";
import type { Lang, Place, Route, RouteStep, TravelMode, TripRecord } from "@/lib/types";
import { haptic } from "@/lib/ui/viewport";
import { speak, spokenDistance, spokenLang, stopSpeaking } from "./voice";

export interface NavProgress {
  stepIndex: number; // upcoming maneuver
  distToStep: number; // metres
  remainingM: number;
  remainingS: number;
  etaMs: number;
  offRoute: boolean;
  /** Point on the route the driver is matched to, or null when clearly off it. */
  snapped: [number, number] | null;
  /** Direction of the road at the driver, degrees. */
  roadBearing: number;
  arrived: boolean;
}

export interface Prepared {
  route: Route;
  line: GeoJSON.Feature<GeoJSON.LineString>;
  totalKm: number;
  stepKm: number[]; // where each step's maneuver sits along the line
  arriveIdx: number[]; // step indexes of intermediate "arrive" steps
}

function prepare(route: Route): Prepared {
  const line: GeoJSON.Feature<GeoJSON.LineString> = { type: "Feature", properties: {}, geometry: route.geometry };
  const totalKm = length(line);
  // OSRM step distances add up to the route length, so cumulative sums give
  // each maneuver's position without re-projecting points.
  let acc = 0;
  const stepKm = route.steps.map((s) => {
    const at = acc;
    acc += s.distance / 1000;
    return Math.min(at, totalKm);
  });
  const arriveIdx = route.steps
    .map((s, i) => (s.type === "arrive" && i !== route.steps.length - 1 ? i : -1))
    .filter((i) => i >= 0);
  return { route, line, totalKm, stepKm, arriveIdx };
}

const SIM_SPEED_KMH: Record<TravelMode, number> = { car: 32, motorcycle: 30, cng: 26, bus: 22, train: 55, bike: 14, walk: 5 };
// Announce distances, per mode: [far, near, now] in metres.
const CUES: Record<TravelMode, [number, number, number]> = {
  car: [600, 180, 35],
  motorcycle: [500, 150, 30],
  cng: [450, 140, 30],
  bus: [600, 200, 40],
  train: [2000, 600, 150],
  bike: [250, 80, 20],
  walk: [120, 40, 12],
};

const EMPTY_FC: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

/** The stretch of route around the next maneuver, as a line plus an arrowhead point. */
function turnArrow(p: Prepared, stepIndex: number, doneKm: number, distToStep: number): GeoJSON.FeatureCollection {
  const step = p.route.steps[stepIndex];
  // Only real turns get the arrow, not "keep straight on a road with a new name".
  const turning =
    !!step &&
    !["arrive", "depart", "new name", "continue", "notification"].includes(step.type) &&
    !(step.modifier === "straight" && step.type !== "roundabout" && step.type !== "rotary");
  if (!turning || distToStep > 260) return EMPTY_FC;
  const at = p.stepKm[stepIndex];
  const from = Math.max(doneKm, at - 0.035);
  const to = Math.min(p.totalKm, at + 0.028);
  if (to - from < 0.01) return EMPTY_FC;
  const seg = lineSliceAlong(p.line, from, to);
  const c = seg.geometry.coordinates;
  if (c.length < 2) return EMPTY_FC;
  const tip = c[c.length - 1];
  const back = along(p.line, Math.max(from, to - 0.004)).geometry.coordinates;
  // The line stops a little short so the arrowhead sits on its end.
  const body = lineSliceAlong(p.line, from, Math.max(from + 0.005, to - 0.006));
  return {
    type: "FeatureCollection",
    features: [
      { type: "Feature", properties: {}, geometry: body.geometry },
      { type: "Feature", properties: { bearing: bearing(back, tip) }, geometry: { type: "Point", coordinates: tip } },
    ],
  };
}

export function instructionFor(lang: Lang, p: Prepared, i: number): string {
  const step: RouteStep | undefined = p.route.steps[i];
  if (!step) return translate(lang, "m_arrive");
  const stop = p.arriveIdx.indexOf(i);
  return describeStep(lang, step, i, p.route.steps, stop >= 0 ? stop + 1 : undefined);
}

/** An angle in degrees as -180..180. */
const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

// Car in the lower part of the screen, road ahead filling the rest.
const chasePadding = () => ({ top: window.innerHeight * 0.5, bottom: 0, left: 0, right: 0 });

export function useNavigation() {
  const nav = useAppStore((s) => s.nav);
  const route = useAppStore((s) => s.routes[s.activeRoute]);
  const mode = useAppStore((s) => s.mode);
  const userLocation = useAppStore((s) => s.userLocation);
  const prepared = useMemo(() => (route ? prepare(route) : null), [route]);

  const following = useAppStore((s) => s.navFollow);
  const setFollowing = useAppStore((s) => s.setNavFollow);
  const [simSpeed, setSimSpeed] = useState(4);
  const simSpeedRef = useRef(simSpeed);
  useEffect(() => {
    simSpeedRef.current = simSpeed;
  }, [simSpeed]);

  const camTarget = useRef<{ center: [number, number]; bearing: number; pitch: number; zoom: number } | null>(null);
  /** A finger, mouse or key is moving the map right now. */
  const gesture = useRef(false);
  /** The driver's zoom offset already inside camTarget. */
  const appliedDz = useRef(0);
  /** The driver's turn (degrees from the road direction) already inside camTarget. */
  const appliedRot = useRef(0);
  const spoken = useRef(new Set<string>());
  const offCount = useRef(0);
  const rerouting = useRef(false);

  // ---- position source: simulation or real GPS ----
  useEffect(() => {
    if (!nav.active || !prepared) return;
    spoken.current.clear();
    offCount.current = 0;
    rerouting.current = false;

    if (!nav.simulate) {
      locateMe({ fly: false }).then((u) => {
        if (!u) {
          const s = useAppStore.getState();
          s.showToast(translate(s.lang, "needLocation"));
          s.stopNav();
        }
      });
      return;
    }

    let km = 0;
    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      const dt = (now - last) / 3_600_000; // hours
      last = now;
      km = Math.min(prepared.totalKm, km + SIM_SPEED_KMH[mode] * simSpeedRef.current * dt);
      const here = along(prepared.line, km).geometry.coordinates;
      const ahead = along(prepared.line, Math.min(prepared.totalKm, km + 0.02)).geometry.coordinates;
      useAppStore.getState().setUserLocation({
        lng: here[0],
        lat: here[1],
        accuracy: 5,
        heading: km < prepared.totalKm ? bearing(here, ahead) : null,
        time: Date.now(),
      });
    };
    const id = setInterval(tick, 250);
    return () => {
      clearInterval(id);
      useAppStore.getState().setUserLocation(null);
    };
    // A reroute or route switch during a demo restarts it; that's fine.
  }, [nav.active, nav.simulate, prepared, mode]);

  // Traffic lights along the route (from OSM), shown in the navigation view.
  useEffect(() => {
    if (!nav.active || !prepared) return;
    const [w, so, e, n] = bbox(prepared.line);
    if ((n - so) * (e - w) > 0.25) return;
    const ctrl = new AbortController();
    const q = new URLSearchParams({ s: String(so), w: String(w), n: String(n), e: String(e) });
    // Public OSM servers are often busy: try again once after a short wait.
    const get = (): Promise<{ points?: [number, number][] }> =>
      fetch(`/api/signals?${q}`, { signal: ctrl.signal }).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
    get()
      .catch((e) => (ctrl.signal.aborted ? Promise.reject(e) : new Promise((ok) => setTimeout(ok, 5000)).then(get)))
      .then((d: { points?: [number, number][] }) => {
        // Big junctions have a light on every arm: keep one per junction on our way.
        const kept: [number, number][] = [];
        for (const p of d.points ?? []) {
          if (pointToLineDistance(p, prepared.line, { units: "meters" }) > 45) continue;
          if (kept.some((k) => distance(k, p, { units: "meters" }) < 60)) continue;
          kept.push(p);
          if (kept.length >= 300) break;
        }
        setSignals(getMap(), kept);
      })
      .catch(() => {});
    return () => {
      ctrl.abort();
      setSignals(getMap(), []);
    };
  }, [nav.active, prepared]);

  // The driver's own hands on the map, on any device (touch, mouse, trackpad, keys):
  // - moving the map away: the camera stops following (Re-centre brings it back);
  // - zooming, tilting or turning: it keeps following, at the new zoom, tilt and direction.
  // While a gesture is under way the camera never pulls against it.
  useEffect(() => {
    const map = getMap();
    if (!map || !nav.active) return;
    let startBearing: number | null = null;
    let idle: ReturnType<typeof setTimeout> | undefined;
    const busy = (on: boolean) => {
      clearTimeout(idle);
      if (on) gesture.current = true;
      else idle = setTimeout(() => (gesture.current = false), 700);
    };
    const user = (e: { originalEvent?: unknown }) => !!e.originalEvent;
    const onDrag = (e: { originalEvent?: unknown }) => {
      if (!user(e)) return;
      busy(true);
      setFollowing(false);
    };
    // Remember where a zoom, tilt or turn by hand began...
    const onStart = (e: { originalEvent?: unknown }) => {
      if (!user(e)) return;
      busy(true);
      startBearing ??= map.getBearing();
    };
    // ...and once the map comes to rest (end events of a wheel zoom carry no
    // input event, so wait for the move to end), keep it as the chase camera.
    const onRest = () => {
      if (startBearing === null || fingers.size) return;
      startBearing = null;
      busy(false);
      const s = useAppStore.getState();
      if (!s.navFollow) return;
      const t = camTarget.current;
      const base = t ? t.zoom - appliedDz.current : map.getZoom();
      const dz = Math.max(-5, Math.min(2, map.getZoom() - base));
      const pitch = Math.round(Math.max(0, Math.min(75, map.getPitch())));
      // Turned by hand: keep that much turn relative to the road. A pinch always
      // turns the map a little, so a few degrees count as none.
      const road = t ? t.bearing - appliedRot.current : map.getBearing();
      let rot = wrap(map.getBearing() - road);
      if (Math.abs(rot) < 6) rot = 0;
      // Keep the camera target in step, so nothing pulls the view back.
      if (t) camTarget.current = { ...t, zoom: base + dz, pitch, bearing: road + rot };
      appliedDz.current = dz;
      appliedRot.current = rot;
      s.setNavCam({ dz, pitch, rot });
    };
    const onDragEnd = (e: { originalEvent?: unknown }) => user(e) && busy(false);
    // Any camera move cancels a gesture still being recognised, so hold the camera
    // from the moment a finger or button goes down (or the wheel turns).
    const box = map.getCanvasContainer();
    const fingers: Set<number> = new Set();
    const down = (e: PointerEvent) => {
      fingers.add(e.pointerId);
      busy(true);
    };
    const up = (e: PointerEvent) => {
      if (!fingers.delete(e.pointerId)) return;
      if (fingers.size) return;
      busy(false);
      if (startBearing !== null && !map.isMoving()) onRest();
    };
    const wheel = () => {
      busy(true);
      startBearing ??= map.getBearing();
      busy(false);
    };
    box.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    box.addEventListener("wheel", wheel, { passive: true });
    map.on("dragstart", onDrag);
    map.on("dragend", onDragEnd);
    for (const k of ["zoomstart", "pitchstart", "rotatestart"] as const) map.on(k, onStart);
    map.on("moveend", onRest);
    return () => {
      clearTimeout(idle);
      gesture.current = false;
      box.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      box.removeEventListener("wheel", wheel);
      map.off("dragstart", onDrag);
      map.off("dragend", onDragEnd);
      for (const k of ["zoomstart", "pitchstart", "rotatestart"] as const) map.off(k, onStart);
      map.off("moveend", onRest);
    };
  }, [nav.active, setFollowing]);

  // The zoom/tilt buttons (or a gesture) changed the chase camera: show it now.
  const navCam = useAppStore((s) => s.navCam);
  useEffect(() => {
    const t = camTarget.current;
    if (!nav.active || !following || !t || gesture.current) return;
    const base = t.zoom - appliedDz.current;
    const road = t.bearing - appliedRot.current;
    appliedDz.current = navCam.dz;
    appliedRot.current = navCam.rot;
    camTarget.current = { ...t, zoom: base + navCam.dz, pitch: navCam.pitch, bearing: road + navCam.rot };
    getMap()?.easeTo({ ...camTarget.current, padding: chasePadding(), duration: 400 });
  }, [navCam, nav.active, following]);

  // Keep the screen on while navigating (phones dim and lock otherwise).
  useEffect(() => {
    if (!nav.active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock
        .request("screen")
        .then((l) => {
          if (cancelled) l.release().catch(() => {});
          else lock = l;
        })
        .catch(() => {});
    };
    acquire();
    // The lock is dropped when the tab is hidden; take it again on return.
    document.addEventListener("visibilitychange", acquire);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", acquire);
      lock?.release().catch(() => {});
    };
  }, [nav.active]);

  // Standing still sends no new GPS fixes, so if anything else moved the camera
  // (a route fit, the sheet closing) it would stay off the car. Put it back.
  useEffect(() => {
    if (!nav.active || !following) return;
    const id = setInterval(() => {
      const map = getMap();
      const t = camTarget.current;
      if (!map || !t || map.isMoving() || gesture.current) return;
      const p = map.project(t.center);
      const want = map.project(map.getCenter());
      const pad = chasePadding();
      const off =
        Math.hypot(p.x - want.x, p.y - want.y) > 24 ||
        Math.abs((map.getPadding().top ?? 0) - pad.top) > 20 ||
        Math.abs(map.getZoom() - t.zoom) > 0.4 ||
        Math.abs(map.getPitch() - t.pitch) > 8;
      if (off) {
        map.easeTo({ ...t, padding: pad, duration: 800 });
      }
    }, 1200);
    return () => clearInterval(id);
  }, [nav.active, following]);

  // Leaving navigation: hush, and drop the chase camera's offset and steep tilt.
  const wasActive = useRef(false);
  useEffect(() => {
    if (nav.active) {
      wasActive.current = true;
      return;
    }
    stopSpeaking();
    if (!wasActive.current) return;
    wasActive.current = false;
    const map = getMap();
    map?.easeTo({ padding: { top: 0, bottom: 0, left: 0, right: 0 }, pitch: Math.min(map.getPitch(), 50), duration: 700 });
  }, [nav.active]);

  const progress = useMemo<(NavProgress & { doneKm: number }) | null>(() => {
    if (!nav.active || !prepared || !userLocation) return null;
    const pt: [number, number] = [userLocation.lng, userLocation.lat];
    const snap = nearestPointOnLine(prepared.line, pt);
    const doneKm = snap.properties.lineDistance ?? 0;
    const offM = (snap.properties.pointDistance ?? 0) * 1000;
    let stepIndex = prepared.stepKm.findIndex((k) => k > doneKm + 0.008);
    if (stepIndex === -1) stepIndex = prepared.route.steps.length - 1;
    const remainingM = Math.max(0, (prepared.totalKm - doneKm) * 1000);
    const a = along(prepared.line, doneKm).geometry.coordinates;
    const b = along(prepared.line, Math.min(prepared.totalKm, doneKm + 0.03)).geometry.coordinates;
    const roadBearing = a[0] === b[0] && a[1] === b[1] ? 0 : bearing(a, b);
    // Map-match: within this distance the car rides on the route line, like in car nav apps.
    const snapM = nav.simulate ? Infinity : Math.max(40, Math.min(userLocation.accuracy, 90));
    return {
      doneKm,
      snapped: offM <= snapM ? (snap.geometry.coordinates as [number, number]) : null,
      roadBearing,
      stepIndex,
      distToStep: Math.max(0, (prepared.stepKm[stepIndex] - doneKm) * 1000),
      remainingM,
      remainingS: prepared.route.duration * (remainingM / 1000 / prepared.totalKm || 0),
      etaMs: userLocation.time + prepared.route.duration * (remainingM / 1000 / prepared.totalKm || 0) * 1000,
      arrived: remainingM < 25,
      // Off-route needs a decent GPS fix that is clearly away from the line.
      offRoute: !nav.simulate && offM > Math.max(45, userLocation.accuracy) && userLocation.accuracy < 60,
    };
  }, [nav.active, nav.simulate, prepared, userLocation]);

  // ---- camera, voice, reroute on every position update ----
  useEffect(() => {
    if (!progress || !prepared || !userLocation) return;
    const s = useAppStore.getState();
    const { doneKm, stepIndex, distToStep, arrived, offRoute, snapped, roadBearing } = progress;
    // On a train trip you walk to the station, ride, then walk again.
    const vehicle = s.mode === "train" && prepared.route.steps[stepIndex]?.type !== "alight" ? "walk" : null;
    if (vehicle !== s.navVehicle) useAppStore.setState({ navVehicle: vehicle });
    const pt: [number, number] = snapped ?? [userLocation.lng, userLocation.lat];
    offCount.current = offRoute ? offCount.current + 1 : 0;

    // The car: on the road when matched, facing along it; otherwise the raw GPS fix.
    const gpsHeading = userLocation.heading;
    const prev = s.navPose?.heading ?? roadBearing;
    const heading = snapped ? roadBearing : gpsHeading ?? prev;
    useAppStore.setState({ navPose: { lng: pt[0], lat: pt[1], heading } });

    // Camera: look ahead along the route.
    if (following && !gesture.current) {
      // Look the way the car faces, so it always points up the screen.
      const brg = arrived ? getMap()?.getBearing() ?? 0 : heading;
      // Chase camera: low and behind the car, looking down the road.
      const cam = s.navCam;
      appliedDz.current = cam.dz;
      appliedRot.current = cam.rot;
      camTarget.current = {
        center: pt,
        bearing: brg + cam.rot,
        pitch: cam.pitch,
        zoom: (mode === "walk" ? 19.8 : distToStep < 150 ? 19.6 : 19.2) + cam.dz,
      };
      getMap()?.easeTo({
        ...camTarget.current,
        duration: nav.simulate ? 260 : 900,
        easing: (x) => x,
        padding: chasePadding(),
      });
    }
    // Grey out the part of the route already driven.
    const map = getMap();
    if (map?.getLayer("am-route-line")) {
      const done = doneKm / prepared.totalKm;
      map.setPaintProperty("am-route-line", "line-gradient", navRibbonGradient(done, prepared.totalKm));
      // Nothing of the route stays behind the car, as in car-nav apps.
      map.setPaintProperty("am-route-casing", "line-gradient", navRibbonMask(done, "rgba(219,234,254,0.9)"));
      map.setPaintProperty("am-route-glow", "line-gradient", navRibbonMask(done, "#38bdf8"));
    }
    // A big white arrow over the next turn, once it is close.
    if (map) {
      setTurnArrow(map, turnArrow(prepared, stepIndex, doneKm, distToStep));
      // Chevrons only on the road still ahead.
      setRouteAhead(map, doneKm < prepared.totalKm - 0.005 ? lineSliceAlong(prepared.line, doneKm, prepared.totalKm) : null);
    }

    // Voice
    if (s.voiceOn) {
      const vLang = spokenLang(s.lang);
      const say = (key: string, text: string) => {
        if (spoken.current.has(key)) return;
        spoken.current.add(key);
        speak(text, vLang);
        haptic(35);
      };
      if (arrived) {
        say("arrived", translate(vLang, "arrived"));
      } else if (spoken.current.size === 0) {
        say("start", translate(vLang, "v_start", { instr: instructionFor(vLang, prepared, stepIndex) }));
        // Don't immediately repeat the first maneuver's far cue.
        spoken.current.add(`${stepIndex}:far`);
      } else {
        const [far, near, now] = CUES[mode];
        const instr = instructionFor(vLang, prepared, stepIndex);
        if (distToStep <= now) say(`${stepIndex}:now`, translate(vLang, "v_now", { instr }));
        else if (distToStep <= near) {
          say(`${stepIndex}:near`, translate(vLang, "v_in", { d: spokenDistance(vLang, distToStep), instr }));
        } else if (distToStep <= far && distToStep > near * 1.6) {
          say(`${stepIndex}:far`, translate(vLang, "v_in", { d: spokenDistance(vLang, distToStep), instr }));
        }
      }
    }

    // Reroute from where we are to the stops we haven't reached yet.
    if (offCount.current >= 3 && !rerouting.current) {
      rerouting.current = true;
      offCount.current = 0;
      const passedStops = prepared.arriveIdx.filter((i) => prepared.stepKm[i] <= doneKm).length;
      const rest = (s.waypoints.slice(1).filter(Boolean) as Place[]).slice(passedStops);
      s.showToast(translate(s.lang, "rerouting"));
      if (s.voiceOn) speak(translate(spokenLang(s.lang), "rerouting"), spokenLang(s.lang));
      useAppStore.setState({ waypoints: [myLocationPlace(userLocation), ...rest] });
    }
  }, [progress, prepared, userLocation, following, mode, nav.simulate]);

  // ---- outside the app: saved trip, ongoing notification, GPS restart ----
  const waypoints = useAppStore((s) => s.waypoints);
  const realNav = nav.active && !nav.simulate;
  const navTrip = useAppStore((s) => s.navTrip);
  useEffect(() => {
    if (realNav) saveNavSession(waypoints, mode, navTrip);
  }, [realNav, waypoints, mode, navTrip]);
  // Only when a trip ends: on first load a saved trip is still waiting to resume.
  const hadTrip = useRef(false);
  useEffect(() => {
    if (nav.active) {
      hadTrip.current = true;
      return;
    }
    if (!hadTrip.current) return;
    hadTrip.current = false;
    clearNavSession();
    void closeNavNotification();
  }, [nav.active]);

  // The next turn in the notification shade, refreshed on each new step and as
  // the distance changes (but not more than every few seconds).
  const lastNote = useRef({ key: "", at: 0 });
  useEffect(() => {
    if (!realNav || !prepared || !progress) return;
    const lang = useAppStore.getState().lang;
    const title = progress.arrived
      ? translate(lang, "arrived")
      : `${formatDistance(lang, progress.distToStep)} · ${instructionFor(lang, prepared, progress.stepIndex)}`;
    const eta = new Date(progress.etaMs).toLocaleTimeString(lang === "bn" ? "bn-BD" : "en-US", { hour: "numeric", minute: "2-digit" });
    const body = `${formatDuration(lang, progress.remainingS)} · ${formatDistance(lang, progress.remainingM)} ${translate(lang, "remaining")} · ${translate(lang, "arrivalAt", { time: eta })}`;
    const now = Date.now();
    const key = `${progress.stepIndex}|${title}`;
    const newStep = !lastNote.current.key.startsWith(`${progress.stepIndex}|`);
    if (key === lastNote.current.key || (!newStep && now - lastNote.current.at < 4000)) return;
    lastNote.current = { key, at: now };
    void showNavNotification(title, body, translate(lang, "endTrip"));
  }, [realNav, prepared, progress]);

  // Back in the app (or screen on again): the phone paused GPS meanwhile, so
  // start it again if no fresh fix arrives straight away.
  useEffect(() => {
    if (!realNav) return;
    const onShow = () => {
      if (document.visibilityState !== "visible") return;
      const u = useAppStore.getState().userLocation;
      if (!u || Date.now() - u.time > 8000) void restartLocationWatch();
    };
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("pageshow", onShow);
    return () => {
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("pageshow", onShow);
    };
  }, [realNav]);

  // Distance actually travelled (GPS jumps and standing still don't count).
  const lastPt = useRef<[number, number] | null>(null);
  useEffect(() => {
    if (!nav.active) {
      lastPt.current = null;
      return;
    }
    if (!userLocation || userLocation.accuracy > 60) return;
    const pt: [number, number] = [userLocation.lng, userLocation.lat];
    const prev = lastPt.current;
    if (!prev) {
      lastPt.current = pt;
      return;
    }
    const d = distance(prev, pt, { units: "meters" });
    if (d < 8) return;
    lastPt.current = pt;
    if (d > 500) return;
    const trip = useAppStore.getState().navTrip;
    if (trip) useAppStore.setState({ navTrip: { ...trip, traveledM: trip.traveledM + d } });
  }, [nav.active, userLocation]);

  // Arrived: end navigation and show the trip summary.
  const arrivedOnce = useRef(false);
  useEffect(() => {
    if (!nav.active) {
      arrivedOnce.current = false;
      return;
    }
    if (!progress?.arrived || arrivedOnce.current || !prepared) return;
    arrivedOnce.current = true;
    const s = useAppStore.getState();
    const now = Date.now();
    const wp = s.waypoints.filter(Boolean) as Place[];
    const to = wp[wp.length - 1];
    const trip = s.navTrip;
    const from = trip?.origin ?? wp[0];
    if (!to || !from) return;
    const startedAt = trip?.startedAt ?? now - prepared.route.duration * 1000;
    const record: TripRecord = {
      id: `trip-${now.toString(36)}`,
      from,
      to,
      stops: wp.slice(1, -1).filter((p) => !p.isMyLocation),
      mode,
      startedAt,
      arrivedAt: now,
      distanceM: Math.round(trip && trip.traveledM > 0.5 * prepared.route.distance ? trip.traveledM : prepared.route.distance),
      durationS: Math.max(60, Math.round((now - startedAt) / 1000)),
    };
    // Let "you have arrived" be heard, then close navigation and show the card.
    setTimeout(() => {
      if (!useAppStore.getState().nav.active) return;
      useAppStore.getState().stopNav();
      useAppStore.setState({ arrival: record });
    }, 1500);
  }, [nav.active, progress?.arrived, prepared, mode]);

  // A fresh route arrived (after a reroute): allow rerouting again.
  useEffect(() => {
    rerouting.current = false;
  }, [prepared]);

  const speedKmh = !nav.active
    ? null
    : nav.simulate
      ? SIM_SPEED_KMH[mode]
      : userLocation?.speed != null
        ? Math.round(userLocation.speed * 3.6)
        : null;

  return { prepared, progress, following, setFollowing, simSpeed, setSimSpeed, speedKmh };
}
