/* AmarMap service worker: makes the app installable and keeps recently
   viewed map areas available with a weak or no connection. */
const VERSION = "v1";
const SHELL = `am-shell-${VERSION}`;
const STATIC = `am-static-${VERSION}`;
const TILES = `am-tiles-${VERSION}`;
const MAX_TILES = 3000;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(["/", "/manifest.webmanifest", "/icons/icon-192.png"])));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.endsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function trimCache(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

// The navigation notification: tap to come back to the app, or end the trip.
self.addEventListener("notificationclick", (event) => {
  const stop = event.action === "stop-nav";
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const client = list.find((c) => new URL(c.url).origin === self.location.origin);
      if (stop) {
        if (client) client.postMessage({ type: "am-stop-nav" });
        else return self.clients.openWindow("/?endtrip=1");
        return;
      }
      if (client) return client.focus();
      return self.clients.openWindow("/");
    }),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Our API answers change; always go to the network.
  if (url.origin === self.location.origin && url.pathname.startsWith("/api/")) return;

  // Page loads: network first, cached shell when offline.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put("/", copy));
          return res;
        })
        .catch(() => caches.match("/").then((r) => r || Response.error())),
    );
    return;
  }

  // Hashed build files never change: cache first.
  if (url.origin === self.location.origin && url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone();
            caches.open(STATIC).then((c) => c.put(req, copy));
            return res;
          }),
      ),
    );
    return;
  }

  // Map tiles, styles, fonts, sprites and terrain: serve cached, refresh in background.
  if (url.hostname === "tiles.openfreemap.org" || url.hostname === "s3.amazonaws.com" || url.hostname.endsWith("tiles.bmapsbd.com")) {
    event.respondWith(
      caches.open(TILES).then(async (cache) => {
        const hit = await cache.match(req);
        const fresh = fetch(req)
          .then((res) => {
            if (res.ok) {
              cache.put(req, res.clone());
              trimCache(TILES, MAX_TILES);
            }
            return res;
          })
          .catch(() => hit || Response.error());
        return hit || fresh;
      }),
    );
  }
});
