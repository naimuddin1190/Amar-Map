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
- Nearby: restaurants, hospitals, pharmacies, ATMs, fuel, mosques, schools, hotels, parking, EV charging
- Directions: car, motorbike, cycle and walking; up to 8 stops; alternative routes; drag pins to adjust
- Live GPS location (button on the right)
- Works on phones (bottom bar + bottom sheet)

## Added in Phase 2

- Bangladesh highlight: glowing green border with a red pulse, the rest of the world dimmed; opening flight from the whole country into Dhaka (Layers panel to turn off)
- Turn-by-turn navigation: camera follows you, next-turn banner, remaining time/distance and arrival time, automatic reroute when you leave the route
- Voice guidance in Bangla (English if the device has no Bangla voice)
- Demo drive: plays a route without GPS (1×, 4×, 10×)
- Measure: distance, and land area in bigha, katha, decimal, acre, hectare, sq ft
- Saved places (kept in the browser; moves to the account in Phase 3)
- Installable app (PWA); recently viewed map areas work with a weak connection

## Mobile and navigation polish

- Phone layout: draggable bottom sheet (peek, half, full), large touch targets, safe areas for notches
- Navigation: car stays on the route (map-matched GPS), low buildings and a wide route ribbon while driving, screen kept awake
- "How far can I go": 10/20/30-minute areas (5/10/15 walking) around any place, from the place card

## Accounts (Phase 3)

- Sign in with Google (one tap), email + password (sign-up form with email verification) or an emailed sign-in link. The map works without signing in.
- Profile: upload, change or remove a photo (shrunk to a small JPEG in Firestore), edit name, set or change password.
- Saved places sync to the account (merged with the ones already on the device).
- Share live location: a link anyone can open to see you move, with destination and arrival time when you have a route; ends after 15 min, 1 h or 4 h, or when you stop it.
- Setup: put the Firebase web config in `.env.local` (see `.env.example`), turn on Google, Email/Password and Phone in Authentication, create Firestore, and publish `firestore.rules`. Add your live domain under Authentication → Settings → Authorized domains.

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
| valhalla1.openstreetmap.de | "How far can I go" areas | Self-host Valhalla with the same extract |
| photon.komoot.io / Nominatim | Search | Self-host Photon or Nominatim for Bangladesh |
| Overpass mirrors | Nearby | Slow (10–15 s at busy times); load POIs into our own database |

Known limits: OSRM has no live traffic, so drive times in Dhaka are optimistic;
road names in directions come from OSM and are often in Bangla even in English mode.

## Roadmap

1. **Phase 1 (done):** foundation, map, search, nearby, directions, i18n
2. **Phase 2 (done):** turn-by-turn navigation with Bangla voice, measure (bigha/katha), saved places, PWA, Bangladesh highlight
3. **Phase 3:** Firebase login (phone OTP / Google / email), family live location, trip share
4. **Phase 4:** reviews/photos, trip planner, bus tracking, parking/EV, isochrone, geofencing, offline maps
5. **Phase 5:** lane-level 3D navigation, AR walking, voice assistant, admin panel

Map data © OpenStreetMap contributors.
