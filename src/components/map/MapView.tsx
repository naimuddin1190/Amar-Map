"use client";

import { useEffect, useRef, useState } from "react";
import maplibregl, {
  type GeoJSONSource,
  type Map as MLMap,
  type MapMouseEvent,
} from "maplibre-gl";
import { createCarLayer, type CarLayer } from "@/lib/map/car3d";
import { along, bbox, circle, length } from "@turf/turf";
import { useAppStore } from "@/lib/store";
import { fitBounds as fitBoundsClear, setMapInstance } from "@/lib/map/instance";
import { mapPadding } from "@/lib/ui/viewport";
import { REACH_COLORS } from "@/lib/reach";
import {
  applyBuildings3d,
  setBuildingsNavMode,
  applyLabelLanguage,
  applyMidnightTint,
  ROUTE_GRADIENT,
  applyCountryHighlight,
  animateCountryPulse,
  applyTerrain,
  isDarkStyle,
  isSatelliteStyle,
  isOpenFreeMap,
  applySatellite,
  tintBuildingsForSatellite,
  styleUrl,
} from "@/lib/map/styles";
import { addFlyovers } from "@/lib/map/flyovers";
import { complexTextRequest, installComplexText } from "@/lib/map/complexText";
import { applyNavTheme, ensureAheadChevrons, ensureTurnArrow, isNavStyle } from "@/lib/map/navStyle";
import { BD_BOUNDS, DHAKA, reverseGeocode } from "@/lib/geo/client";
import { formatDuration, translate } from "@/lib/i18n";
import type { LngLat, Place } from "@/lib/types";
import { lastKnownLocation, locateMe } from "@/lib/hooks";
import { measureFeatures } from "../panels/MeasurePanel";

import bangladesh from "@/data/bangladesh.json";

const DHAKA_VIEW = (tilt: boolean) => ({ center: DHAKA, zoom: 12.5, pitch: tilt ? 50 : 0, bearing: tilt ? -12 : 0 });

// This module only loads in the browser (ssr: false).
const INITIAL_HASH = typeof window !== "undefined" ? window.location.hash : "";

const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

function el(className: string, html = ""): HTMLDivElement {
  const d = document.createElement("div");
  d.className = className;
  d.innerHTML = html;
  return d;
}

const PIN_SVG =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="10" r="3"/><path d="M12 21.7C17.3 17 20 13 20 10a8 8 0 1 0-16 0c0 3 2.7 7 8 11.7z"/></svg>';

/** Padding so fitted content is not hidden behind the side panel / bottom sheet. */
function fitPadding() {
  return mapPadding();
}

function ensureOverlayLayers(map: MLMap, dark: boolean) {
  if (!map.getSource("am-reach")) {
    map.addSource("am-reach", { type: "geojson", data: EMPTY });
    const color: maplibregl.ExpressionSpecification = [
      "match",
      ["get", "ring"],
      0,
      REACH_COLORS[0],
      1,
      REACH_COLORS[1],
      REACH_COLORS[2],
    ];
    map.addLayer({
      id: "am-reach-fill",
      type: "fill",
      source: "am-reach",
      paint: { "fill-color": color, "fill-opacity": dark ? 0.16 : 0.2 },
    });
    map.addLayer({
      id: "am-reach-line",
      type: "line",
      source: "am-reach",
      layout: { "line-join": "round" },
      paint: { "line-color": color, "line-width": 2.2, "line-opacity": 0.9 },
    });
  }
  if (!map.getSource("am-accuracy")) {
    map.addSource("am-accuracy", { type: "geojson", data: EMPTY });
    map.addLayer({
      id: "am-accuracy",
      type: "fill",
      source: "am-accuracy",
      paint: { "fill-color": "#3b82f6", "fill-opacity": 0.12 },
    });
  }
  if (!map.getSource("am-measure")) {
    map.addSource("am-measure", { type: "geojson", data: EMPTY });
    map.addLayer({
      id: "am-measure-fill",
      type: "fill",
      source: "am-measure",
      filter: ["==", ["geometry-type"], "Polygon"],
      paint: { "fill-color": "#f59e0b", "fill-opacity": 0.22 },
    });
    map.addLayer({
      id: "am-measure-line",
      type: "line",
      source: "am-measure",
      filter: ["==", ["geometry-type"], "LineString"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#f59e0b", "line-width": 3, "line-dasharray": [2, 1.2] },
    });
  }
  if (!map.getSource("am-routes")) {
    map.addSource("am-routes", { type: "geojson", data: EMPTY, lineMetrics: true });
    map.addLayer({
      id: "am-route-alt",
      type: "line",
      source: "am-routes",
      filter: ["==", ["get", "active"], false],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": dark ? "#5b6b8c" : "#94a3b8",
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 4, 16, 9],
        "line-opacity": 0.85,
      },
    });
    map.addLayer({
      id: "am-route-casing",
      type: "line",
      source: "am-routes",
      filter: ["==", ["get", "active"], true],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": dark ? "#0a1a3a" : "#1e3a8a",
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 8, 16, 15, 18, 24, 20, 34],
        "line-opacity": 0.9,
      },
    });
    map.addLayer({
      id: "am-route-glow",
      type: "line",
      source: "am-routes",
      filter: ["==", ["get", "active"], true],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "#3b82f6",
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 14, 16, 26, 18, 40, 20, 56],
        "line-blur": 12,
        "line-opacity": dark ? 0.45 : 0.25,
      },
    });
    map.addLayer({
      id: "am-route-line",
      type: "line",
      source: "am-routes",
      filter: ["==", ["get", "active"], true],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 5, 16, 10, 18, 17, 20, 26],
        "line-gradient": ROUTE_GRADIENT,
      },
    });
  }
  if (!map.hasImage("am-chevron")) map.addImage("am-chevron", chevronImage(), { pixelRatio: 2 });
  if (!map.getLayer("am-route-arrows")) {
    map.addLayer({
      id: "am-route-arrows",
      type: "symbol",
      source: "am-routes",
      filter: ["==", ["get", "active"], true],
      layout: {
        visibility: "none",
        "symbol-placement": "line",
        "symbol-spacing": ["interpolate", ["linear"], ["zoom"], 14, 60, 19, 110],
        "icon-image": "am-chevron",
        "icon-size": ["interpolate", ["linear"], ["zoom"], 14, 0.5, 19, 1.1],
        "icon-rotation-alignment": "map",
        "icon-pitch-alignment": "map",
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
      },
      paint: { "icon-opacity": 0.9 },
    });
  }
}

/** White chevron pointing along the line (drawn once on a canvas). */
function chevronImage(): ImageData {
  const size = 48;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  g.strokeStyle = "rgba(255,255,255,0.95)";
  g.lineWidth = 7;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(16, 10);
  g.lineTo(32, 24);
  g.lineTo(16, 38);
  g.stroke();
  return g.getImageData(0, 0, size, size);
}

export default function MapView() {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const styleReady = useRef(false);
  const currentStyle = useRef<string>("");
  const [styleTick, setStyleTick] = useState(0);
  const [mapReady, setMapReady] = useState(false);

  const lang = useAppStore((s) => s.lang);
  const theme = useAppStore((s) => s.theme);
  const basemap = useAppStore((s) => s.basemap);
  const buildings3d = useAppStore((s) => s.buildings3d);
  const satBuildings = useAppStore((s) => s.satBuildings);
  const terrain = useAppStore((s) => s.terrain);
  const routes = useAppStore((s) => s.routes);
  const activeRoute = useAppStore((s) => s.activeRoute);
  const waypoints = useAppStore((s) => s.waypoints);
  const selectedPlace = useAppStore((s) => s.selectedPlace);
  const results = useAppStore((s) => s.results);
  const userLocation = useAppStore((s) => s.userLocation);
  const navPose = useAppStore((s) => s.navPose);
  const panel = useAppStore((s) => s.panel);
  const bdHighlight = useAppStore((s) => s.bdHighlight);
  const navigating = useAppStore((s) => s.nav.active);
  const mode = useAppStore((s) => s.mode);
  const navVehicle = useAppStore((s) => s.navVehicle);
  const travelMode = navVehicle ?? mode;

  const dark = navigating || isDarkStyle(basemap, theme);
  const url = styleUrl(basemap, theme, navigating);

  // ---- create the map once ----
  useEffect(() => {
    if (!container.current) return;
    const s = useAppStore.getState();
    const initialUrl = styleUrl(s.basemap, s.theme);
    currentStyle.current = initialUrl;
    // A shared link (#map=zoom/lat/lng/...) decides the starting view; otherwise the
    // user's own location (last fix right away, then a fresh GPS fix), else Dhaka.
    // React StrictMode mounts twice in dev and MapLibre clears the hash when the
    // first map is removed, so restore the link the page was opened with.
    if (!/[#&]map=/.test(window.location.hash) && /[#&]map=/.test(INITIAL_HASH)) {
      history.replaceState(history.state, "", INITIAL_HASH);
    }
    // Judge by the address the page was opened with: in dev the first (StrictMode) map
    // already wrote its own view into the hash.
    const fromHash = /[#&]map=/.test(INITIAL_HASH);
    const last = fromHash ? null : lastKnownLocation();
    const playIntro = !fromHash && !last && !sessionStorage.getItem("am-intro");
    const lastView = last ? { ...DHAKA_VIEW(s.buildings3d), center: [last.lng, last.lat] as LngLat, zoom: 15 } : null;
    installComplexText();
    const map = new maplibregl.Map({
      container: container.current,
      transformRequest: complexTextRequest,
      style: initialUrl,
      // First visit in a session opens on all of Bangladesh, then flies to Dhaka.
      ...(fromHash
        ? {}
        : lastView ?? (playIntro ? { bounds: BD_BOUNDS, fitBoundsOptions: { padding: 40 } } : DHAKA_VIEW(s.buildings3d))),
      maxPitch: 75,
      attributionControl: false,
      hash: "map",
    });
    mapRef.current = map;
    setMapInstance(map);

    map.on("style.load", () => {
      styleReady.current = true;
      setStyleTick((t) => t + 1);
    });
    map.once("load", () => setMapReady(true));
    // Ask for GPS straight away (not after every tile has loaded, which can take a
    // while on a slow phone) and fly there; Dhaka only if there is no fix at all.
    if (!fromHash) {
      if (playIntro) sessionStorage.setItem("am-intro", "1");
      const started = performance.now();
      locateMe({ fly: false, quiet: true }).then((u) => {
        if (mapRef.current !== map) return;
        const tilt = useAppStore.getState().buildings3d;
        // Let the country view show for a moment on a first visit before flying in.
        const wait = playIntro ? Math.max(0, 1400 - (performance.now() - started)) : 0;
        setTimeout(() => {
          if (mapRef.current !== map) return;
          if (u) {
            map.flyTo({
              ...DHAKA_VIEW(tilt),
              center: [u.lng, u.lat],
              zoom: 16,
              padding: mapPadding(),
              duration: playIntro ? 4200 : 1600,
              curve: 1.5,
              essential: true,
            });
          } else if (!last) {
            map.flyTo({ ...DHAKA_VIEW(tilt), duration: playIntro ? 5200 : 1200, curve: 1.5, essential: true });
          }
        }, wait);
      });
    }
    const stopPulse = animateCountryPulse(map);

    map.on("click", "am-route-alt", (e) => {
      const i = e.features?.[0]?.properties?.i;
      if (typeof i === "number") useAppStore.getState().setActiveRoute(i);
    });
    map.on("mouseenter", "am-route-alt", () => (map.getCanvas().style.cursor = "pointer"));
    map.on("mouseleave", "am-route-alt", () => (map.getCanvas().style.cursor = ""));

    map.on("click", (e: MapMouseEvent) => onMapClick(map, e));

    return () => {
      stopPulse();
      setMapInstance(null);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // ---- switch base style ----
  useEffect(() => {
    const map = mapRef.current;
    if (!map || currentStyle.current === url) return;
    currentStyle.current = url;
    styleReady.current = false;
    map.setStyle(url);
  }, [url]);

  // ---- overlays that live inside the style (re-applied after each style load) ----
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady.current) return;
    applyLabelLanguage(map, lang);
  }, [styleTick, lang]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady.current) return;
    // Our navy look is tuned for OpenFreeMap's dark style; Barikoi's dark has its own.
    if (currentStyle.current.endsWith("/dark") && isOpenFreeMap(map)) applyMidnightTint(map);
  }, [styleTick]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady.current) return;
    const sat = isSatelliteStyle(currentStyle.current);
    if (sat) applySatellite(map);
    applyTerrain(map, terrain, dark);
    // On the satellite photo the roofs are already there: blocks only if asked for.
    applyBuildings3d(map, buildings3d && (!sat || satBuildings), dark);
    if (sat) tintBuildingsForSatellite(map);
    const nav = isNavStyle(currentStyle.current);
    if (nav) applyNavTheme(map);
    addFlyovers(map, nav ? "nav" : sat ? "satellite" : dark ? "dark" : "light");
    ensureOverlayLayers(map, dark);
  }, [styleTick, buildings3d, satBuildings, terrain, dark]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady.current) return;
    applyCountryHighlight(map, bdHighlight && !navigating, dark, bangladesh as GeoJSON.Feature<GeoJSON.MultiPolygon>);
  }, [styleTick, bdHighlight, navigating, dark]);

  // Tilt the camera when 3D is switched.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const want3d = buildings3d || terrain;
    map.easeTo({ pitch: want3d ? 55 : 0, bearing: want3d ? map.getBearing() || -12 : 0, duration: 900 });
  }, [buildings3d, terrain, mapReady]);

  // ---- routes ----
  const routeBubbles = useRef<maplibregl.Marker[]>([]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady.current) return;
    ensureOverlayLayers(map, dark);
    const fc: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      // Draw alternatives first so the active one sits on top.
      // While driving only the chosen route is drawn, without time bubbles.
      features: routes
        .map((r, i) => ({ type: "Feature" as const, geometry: r.geometry, properties: { i, active: i === activeRoute } }))
        .filter((f) => !navigating || f.properties.active)
        .sort((a, b) => Number(a.properties.active) - Number(b.properties.active)),
    };
    (map.getSource("am-routes") as GeoJSONSource).setData(fc);

    routeBubbles.current.forEach((m) => m.remove());
    routeBubbles.current = (navigating ? [] : routes).map((r, i) => {
      const feat = { type: "Feature" as const, geometry: r.geometry, properties: {} };
      // Spread labels along each route so they don't sit on top of each other.
      const pt = along(feat, length(feat) * ([0.5, 0.28, 0.72, 0.4][i] ?? 0.5));
      const b = el(
        `am-route-bubble ${i === activeRoute ? "is-active" : ""}`,
        `<b>${formatDuration(lang, r.duration)}</b>`,
      );
      b.onclick = (ev) => {
        ev.stopPropagation();
        useAppStore.getState().setActiveRoute(i);
      };
      return new maplibregl.Marker({ element: b, anchor: "bottom" })
        .setLngLat(pt.geometry.coordinates as [number, number])
        .addTo(map);
    });
  }, [routes, activeRoute, styleTick, dark, lang, navigating]);

  // Fit the camera to a fresh set of routes.
  useEffect(() => {
    const map = mapRef.current;
    // While navigating, the camera follows the driver instead (e.g. after a reroute).
    if (!map || !routes.length || useAppStore.getState().nav.active) return;
    const [w, s, e, n] = bbox({ type: "Feature", geometry: routes[0].geometry, properties: {} });
    fitBoundsClear(
      [
        [w, s],
        [e, n],
      ],
      { padding: fitPadding(), maxZoom: 16, duration: 900 },
    );
  }, [routes]);

  // ---- waypoint markers ----
  const wpMarkers = useRef<maplibregl.Marker[]>([]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    wpMarkers.current.forEach((m) => m.remove());
    const last = waypoints.length - 1;
    wpMarkers.current = waypoints.flatMap((w, i) => {
      if (!w || w.isMyLocation) return [];
      const kind = i === 0 ? "start" : i === last ? "end" : "via";
      const label = kind === "via" ? String.fromCharCode(64 + i) : "";
      const head = `<div class="am-wp am-wp-${kind}">${label ? `<span>${label}</span>` : PIN_SVG}</div>`;
      const m = new maplibregl.Marker({ element: el("am-pin", head), anchor: "bottom", draggable: true })
        .setLngLat([w.lng, w.lat])
        .addTo(map);
      m.on("dragend", async () => {
        const { lng, lat } = m.getLngLat();
        const s = useAppStore.getState();
        s.setWaypoint(i, { id: `pin:${lat},${lng}`, name: translate(s.lang, "droppedPin"), lng, lat });
        const p = await reverseGeocode(lng, lat, s.lang).catch(() => null);
        if (p) useAppStore.getState().setWaypoint(i, { ...p, lng, lat });
      });
      return [m];
    });
  }, [waypoints]);

  // Centre on a single chosen waypoint when there's no route yet.
  useEffect(() => {
    const filled = waypoints.filter(Boolean) as Place[];
    if (filled.length === 1 && !filled[0].isMyLocation) {
      mapRef.current?.flyTo({ center: [filled[0].lng, filled[0].lat], zoom: Math.max(mapRef.current.getZoom(), 14), padding: mapPadding() });
    }
  }, [waypoints]);

  // ---- selected place ----
  const selMarker = useRef<maplibregl.Marker | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    selMarker.current?.remove();
    selMarker.current = null;
    if (selectedPlace && panel === "explore") {
      selMarker.current = new maplibregl.Marker({ element: el("am-pin", `<div class="am-sel">${PIN_SVG}</div>`), anchor: "bottom" })
        .setLngLat([selectedPlace.lng, selectedPlace.lat])
        .addTo(map);
    }
  }, [selectedPlace, panel]);

  // ---- nearby results ----
  const resMarkers = useRef<maplibregl.Marker[]>([]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    resMarkers.current.forEach((m) => m.remove());
    if (panel !== "explore") {
      resMarkers.current = [];
      return;
    }
    resMarkers.current = results.map((p) => {
      const d = el(`am-poi am-poi-${p.category ?? "x"}`, "");
      d.title = p.name;
      d.onclick = (ev) => {
        ev.stopPropagation();
        useAppStore.getState().selectPlace(p);
      };
      return new maplibregl.Marker({ element: d }).setLngLat([p.lng, p.lat]).addTo(map);
    });
  }, [results, panel]);

  // ---- measure tool ----
  const measureKind = useAppStore((s) => s.measureKind);
  const measurePoints = useAppStore((s) => s.measurePoints);
  const measureVisible = panel === "measure";
  const measureMarkers = useRef<maplibregl.Marker[]>([]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady.current) return;
    ensureOverlayLayers(map, dark);
    const { line, polygon } = measureFeatures(measureKind, measurePoints);
    const features = measureVisible ? [polygon, line].filter((f) => !!f) : [];
    (map.getSource("am-measure") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: features as GeoJSON.Feature[],
    });
  }, [measureKind, measurePoints, measureVisible, styleTick, dark]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    measureMarkers.current.forEach((m) => m.remove());
    measureMarkers.current = measureVisible
      ? measurePoints.map((p, i) => {
          const m = new maplibregl.Marker({ element: el("am-vertex"), draggable: true }).setLngLat(p).addTo(map);
          m.on("drag", () => {
            const { lng, lat } = m.getLngLat();
            useAppStore.getState().moveMeasurePoint(i, [lng, lat]);
          });
          return m;
        })
      : [];
    // Rebuild only when the number of points changes, so dragging stays smooth.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measurePoints.length, measureVisible]);

  // ---- "how far can I go" rings ----
  const reachData = useAppStore((s) => s.reach?.data ?? null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady.current) return;
    ensureOverlayLayers(map, dark);
    (map.getSource("am-reach") as GeoJSONSource).setData(reachData ?? EMPTY);
  }, [reachData, styleTick, dark]);

  // ---- someone's shared live location ----
  const watching = useAppStore((s) => s.watching);
  const friendMarker = useRef<maplibregl.Marker | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!watching) {
      friendMarker.current?.remove();
      friendMarker.current = null;
      return;
    }
    const ended = !watching.active || watching.expiresAt < Date.now();
    if (!friendMarker.current) {
      friendMarker.current = new maplibregl.Marker({ element: el("am-friend") }).setLngLat([watching.lng, watching.lat]).addTo(map);
    } else {
      friendMarker.current.setLngLat([watching.lng, watching.lat]);
    }
    const node = friendMarker.current.getElement();
    node.textContent = (watching.name || "?").trim().charAt(0).toUpperCase();
    node.classList.toggle("ended", ended);
    node.title = watching.name;
  }, [watching]);

  // ---- user location ----
  const userMarker = useRef<maplibregl.Marker | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!userLocation) {
      userMarker.current?.remove();
      userMarker.current = null;
      return;
    }
    if (!userMarker.current) {
      userMarker.current = new maplibregl.Marker({ element: el("am-me", '<i class="am-me-cone"></i><i class="am-me-dot"></i>') })
        .setLngLat([userLocation.lng, userLocation.lat])
        .addTo(map);
    } else {
      userMarker.current.setLngLat([userLocation.lng, userLocation.lat]);
    }
    // While navigating, the 3D car stands in for the blue dot.
    userMarker.current.getElement().style.visibility = navigating ? "hidden" : "visible";
    const cone = userMarker.current.getElement().querySelector<HTMLElement>(".am-me-cone");
    if (cone) {
      cone.style.display = userLocation.heading === null ? "none" : "block";
      cone.style.transform = `rotate(${userLocation.heading ?? 0}deg)`;
    }
    if (styleReady.current) {
      ensureOverlayLayers(map, dark);
      const acc = Math.min(userLocation.accuracy, 2000);
      (map.getSource("am-accuracy") as GeoJSONSource).setData(
        navigating ? EMPTY : circle([userLocation.lng, userLocation.lat], acc / 1000, { steps: 48 }),
      );
    }
  }, [userLocation, styleTick, dark, navigating]);

  // ---- 3D car, compass ring and route arrows while navigating ----
  const carLayer = useRef<CarLayer | null>(null);
  const ring = useRef<maplibregl.Marker | null>(null);
  const letters = useRef<maplibregl.Marker[]>([]);
  useEffect(() => {
    const map = mapRef.current;
    if (!navigating) {
      // Drop the car and ring even while the normal map style is still loading back.
      if (map && styleReady.current) {
        if (map.getLayer("am-car")) map.removeLayer("am-car");
        if (map.getLayer("am-route-arrows")) map.setLayoutProperty("am-route-arrows", "visibility", "none");
        if (map.getLayer("am-route-line")) map.setPaintProperty("am-route-line", "line-gradient", ROUTE_GRADIENT);
        setBuildingsNavMode(map, false, dark);
      }
      carLayer.current = null;
      ring.current?.remove();
      ring.current = null;
      letters.current.forEach((m) => m.remove());
      letters.current = [];
      return;
    }
    if (!map || !styleReady.current) return;
    ensureOverlayLayers(map, dark);
    setBuildingsNavMode(map, true, dark);
    // Route ribbon: light edges and a soft cyan glow, like a lit lane.
    map.setPaintProperty("am-route-casing", "line-color", "#dbeafe");
    map.setPaintProperty("am-route-casing", "line-opacity", 0.9);
    map.setPaintProperty("am-route-glow", "line-color", "#38bdf8");
    // About one lane wide, at the close-up driving zoom.
    const lane = (k: number): maplibregl.ExpressionSpecification => ["interpolate", ["exponential", 2], ["zoom"], 14, 3 * k, 19.5, 30 * k, 21, 85 * k];
    map.setPaintProperty("am-route-line", "line-width", lane(1));
    map.setPaintProperty("am-route-casing", "line-width", lane(1.25));
    map.setPaintProperty("am-route-glow", "line-width", lane(2));
    ensureAheadChevrons(map);
    ensureTurnArrow(map);
    for (const id of ["am-ahead-arrows", "am-turn-casing", "am-turn-line", "am-turn-head"]) map.moveLayer(id);
    carLayer.current ??= createCarLayer(
      "am-car",
      (lng, lat) => {
        ring.current?.setLngLat([lng, lat]);
        placeCompassLetters(map, letters.current, lng, lat);
      },
      useAppStore.getState().mode,
    );
    if (!map.getLayer("am-car")) map.addLayer(carLayer.current);
    else map.moveLayer("am-car");
    // The route's own chevrons stay off; am-ahead-arrows draws them only ahead of the car.
    map.setLayoutProperty("am-route-arrows", "visibility", "none");
    if (!ring.current) {
      ring.current = new maplibregl.Marker({
        element: el("am-ring", compassRingSvg()),
        pitchAlignment: "map",
        rotationAlignment: "map",
      })
        .setLngLat(map.getCenter())
        .addTo(map);
    }
    if (!letters.current.length) {
      const names = lang === "bn" ? ["উ", "পূ", "দ", "প"] : ["N", "E", "S", "W"];
      letters.current = names.map((n, i) =>
        new maplibregl.Marker({ element: el(i === 0 ? "am-compass am-compass-n" : "am-compass", n) })
          .setLngLat(map.getCenter())
          .addTo(map),
      );
    }
  }, [navigating, styleTick, dark, lang]);

  // Compass letters follow the language.
  useEffect(() => {
    letters.current.forEach((m) => m.remove());
    letters.current = [];
  }, [lang]);

  // Car, motorbike, bicycle or a walker, matching the travel mode.
  useEffect(() => {
    if (navigating) carLayer.current?.setKind(travelMode);
  }, [travelMode, navigating, styleTick]);

  useEffect(() => {
    if (!navigating || !navPose || !carLayer.current) return;
    carLayer.current.setPose(navPose.lng, navPose.lat, navPose.heading);
    if (!ring.current?.getElement().dataset.placed) {
      ring.current?.setLngLat([navPose.lng, navPose.lat]);
      if (ring.current) ring.current.getElement().dataset.placed = "1";
    }
  }, [navPose, navigating, styleTick]);

  // MapLibre sets position:relative on its container, so it lives inside an absolute wrapper.
  return (
    <div className="absolute inset-0">
      <div ref={container} className="h-full w-full" aria-label="map" role="application" />
    </div>
  );
}

/** Puts the four direction letters around the car, upright, just outside the ring. */
function placeCompassLetters(map: MLMap, marks: maplibregl.Marker[], lng: number, lat: number) {
  if (marks.length !== 4) return;
  const mpp = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** map.getZoom());
  const r = 94 * mpp; // metres: on the ring (radius 54 of 132 in a 230 px marker)
  const dLat = r / 111320;
  const dLng = r / (111320 * Math.cos((lat * Math.PI) / 180));
  marks[0].setLngLat([lng, lat + dLat]);
  marks[1].setLngLat([lng + dLng, lat]);
  marks[2].setLngLat([lng, lat - dLat]);
  marks[3].setLngLat([lng - dLng, lat]);
}

/** Soft halo under the car; lies flat on the map. */
function compassRingSvg() {
  return `<svg width="230" height="230" viewBox="0 0 132 132">
<defs><radialGradient id="amh" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#7dd3fc" stop-opacity=".22"/><stop offset=".55" stop-color="#7dd3fc" stop-opacity=".06"/><stop offset="1" stop-color="#7dd3fc" stop-opacity="0"/></radialGradient></defs>
<circle cx="66" cy="66" r="64" fill="url(#amh)"/>
<circle cx="66" cy="66" r="54" fill="none" stroke="rgba(226,232,240,.75)" stroke-width="1.1"/>
</svg>`;
}

/** Map click: pick a point (directions) or inspect a place (explore). */
async function onMapClick(map: MLMap, e: MapMouseEvent) {
  if (map.getLayer("am-route-alt") && map.queryRenderedFeatures(e.point, { layers: ["am-route-alt"] }).length) return;
  const s = useAppStore.getState();
  const { lng, lat } = e.lngLat;
  if (s.nav.active) return;
  if (s.panel === "measure" && s.panelOpen) {
    s.addMeasurePoint([lng, lat]);
    return;
  }

  // If the user clicked a labelled POI, use its name right away.
  const labelled = map
    .queryRenderedFeatures([
      [e.point.x - 6, e.point.y - 6],
      [e.point.x + 6, e.point.y + 6],
    ])
    .find((f) => f.layer.type === "symbol" && f.properties && (f.properties.name || f.properties["name:bn"]));
  const props = labelled?.properties ?? {};
  const poiName: string | undefined =
    s.lang === "bn" ? props["name:bn"] ?? props.name : props["name:en"] ?? props["name:latin"] ?? props.name;

  const quick: Place = {
    id: `pin:${lat.toFixed(5)},${lng.toFixed(5)}`,
    name: poiName ?? translate(s.lang, "droppedPin"),
    lng,
    lat,
  };

  if (s.panel === "directions") {
    s.fillNextWaypoint(quick);
    const idx = useAppStore.getState().waypoints.findIndex((w) => w?.id === quick.id);
    if (!poiName) {
      const p = await reverseGeocode(lng, lat, s.lang).catch(() => null);
      if (p && idx >= 0 && useAppStore.getState().waypoints[idx]?.id === quick.id) {
        useAppStore.getState().setWaypoint(idx, { ...p, lng, lat });
      }
    }
    return;
  }

  s.selectPlace(quick);
  const p = await reverseGeocode(lng, lat, s.lang).catch(() => null);
  if (p && useAppStore.getState().selectedPlace?.id === quick.id) {
    useAppStore.getState().selectPlace({
      ...p,
      id: quick.id,
      name: poiName ?? (p.name || translate(s.lang, "droppedPin")),
      address: poiName && p.name && p.name !== poiName ? [p.name, p.address].filter(Boolean).join(", ") : p.address,
      lng,
      lat,
    });
  }
}
