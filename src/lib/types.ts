export type Lang = "bn" | "en";
export type ThemeMode = "dark" | "light";
export type Basemap = "auto" | "satellite" | "streets" | "light" | "dark";
export type TravelMode = "car" | "motorcycle" | "cng" | "bus" | "train" | "bike" | "walk";
export type PanelId = "explore" | "directions" | "layers" | "measure" | "saved";
export type MeasureKind = "distance" | "area";

/** [lng, lat] like GeoJSON. */
export type LngLat = [number, number];

export interface Place {
  id: string;
  name: string;
  /** Second line: area, city, etc. */
  address?: string;
  lng: number;
  lat: number;
  /** OSM category, e.g. "amenity:hospital". */
  category?: string;
  /** Marks a place that is the user's own GPS position. */
  isMyLocation?: boolean;
}

export interface RouteStep {
  type: string;
  modifier?: string;
  road: string;
  /** Bangla name of the road or station, when known. */
  roadBn?: string;
  distance: number;
  duration: number;
  exit?: number;
  location: LngLat;
  /** Turn lanes at this maneuver, when OSM has them (rare in Bangladesh so far). */
  lanes?: { indications: string[]; valid: boolean }[];
}

export interface Route {
  distance: number; // metres
  duration: number; // seconds
  summary: string;
  geometry: GeoJSON.LineString;
  steps: RouteStep[];
}

export type NearbyCategory =
  | "restaurant"
  | "hospital"
  | "pharmacy"
  | "atm"
  | "fuel"
  | "mosque"
  | "school"
  | "hotel"
  | "parking"
  | "ev";

/** A finished trip, kept when a signed-in user saves it after arriving. */
export interface TripRecord {
  id: string;
  from: Place;
  to: Place;
  /** Stops on the way, in order. */
  stops: Place[];
  mode: TravelMode;
  startedAt: number;
  arrivedAt: number;
  distanceM: number;
  durationS: number;
}

/** The trip being navigated: where it began and how far has been travelled. */
export interface NavTrip {
  origin: Place;
  startedAt: number;
  traveledM: number;
}
