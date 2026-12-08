# AmarMap · আমার ম্যাপ

A bilingual (Bangla / English) interactive map for Bangladesh, built with
Next.js, MapLibre GL, OpenFreeMap tiles and OSRM routing.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
```

Other scripts: `npm run build`, `npm run typecheck`, `npm run lint`.

Copy `.env.example` to `.env.local` to point at your own servers. Without it the
app uses free public services, which are fine for development only.

## What works now (Phase 1)

- Full-screen 2D / 3D map (tilted view, extruded buildings), dark "midnight" and light themes, 3D hill terrain
- Map labels, UI, numbers and turn instructions in Bangla or English
- Place search with type-ahead, Bangladesh first; also accepts coordinates like `23.78, 90.41`
- Click anywhere on the map to see the place, copy coordinates or share a link
- Nearby: restaurants, hospitals, pharmacies, ATMs, fuel, mosques, schools, hotels
- Directions: car, motorbike, cycle and walking; up to 8 stops; alternative routes; drag pins to adjust
- Live GPS location (button on the right)
- Works on phones (bottom bar + bottom sheet)

## Project layout

```
src/
  app/                 Next.js pages + API routes (proxy to OSM services, with caching)
    api/search         Photon type-ahead, Nominatim fallback
    api/reverse        Nominatim reverse geocoding
    api/nearby         Overpass (several mirrors, first answer wins)
    api/route          OSRM (car / bike / foot profiles)
  components/          UI: AppShell, TopBar, SideRail, panels/, map/
  lib/
    i18n/              Bangla + English text, number/distance/time formatting, turn instructions
    map/               Map styles, 3D buildings, terrain, label language
    geo/client.ts      Browser-side calls to our API routes
    store.ts           App state (zustand); preferences saved in the browser
```

## Before going live

The public services used by default have usage limits and no uptime promise:

| Service | Used for | For production |
| --- | --- | --- |
| OpenFreeMap | Map tiles | Free, OK to keep; or self-host PMTiles |
| routing.openstreetmap.de | Routing | Self-host OSRM with the Geofabrik Bangladesh extract |
| photon.komoot.io / Nominatim | Search | Self-host Photon or Nominatim for Bangladesh |
| Overpass mirrors | Nearby | Slow (10–15 s at busy times); load POIs into our own database |

Known limits: OSRM has no live traffic, so drive times in Dhaka are optimistic;
road names in directions come from OSM and are often in Bangla even in English mode.

## Roadmap

1. **Phase 1 (done):** foundation, map, search, nearby, directions, i18n
2. **Phase 2:** turn-by-turn navigation with Bangla voice, distance/area measure (bigha/katha), saved places, PWA
3. **Phase 3:** Firebase login (phone OTP / Google / email), family live location, trip share
4. **Phase 4:** reviews/photos, trip planner, bus tracking, parking/EV, isochrone, geofencing, offline maps
5. **Phase 5:** lane-level 3D navigation, AR walking, voice assistant, admin panel

Map data © OpenStreetMap contributors.
