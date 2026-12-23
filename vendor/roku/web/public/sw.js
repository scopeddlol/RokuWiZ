// GoKu service worker. The build replaces the two placeholders below.
// The app shell opens from cache, so launching is instant and works with no
// connection. Device state and commands always go to the network.
const VERSION = "__VERSION__";
const SHELL = ["__SHELL__"];
const SHELL_CACHE = `goku-shell-${VERSION}`;
const ART_CACHE = "goku-art-1";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: "reload" })))),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("goku-") && key !== SHELL_CACHE && key !== ART_CACHE) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

// The page asks for this when the person taps "Update".
self.addEventListener("message", (event) => {
  if (event.data === "update") self.skipWaiting();
});

async function artwork(event) {
  const cache = await caches.open(ART_CACHE);
  const hit = await cache.match(event.request);
  const fresh = fetch(event.request).then((response) => {
    if (response.ok) return cache.put(event.request, response.clone()).then(() => response);
    return response;
  });
  if (!hit) return fresh;
  event.waitUntil(fresh.catch(() => {}));
  return hit;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(caches.match("/", { cacheName: SHELL_CACHE }).then((hit) => hit || fetch(request)));
  } else if (url.pathname.startsWith("/api/icon/") || url.pathname.startsWith("/icons/brands/")) {
    event.respondWith(artwork(event));
  } else if (!url.pathname.startsWith("/api/")) {
    event.respondWith(caches.match(request, { cacheName: SHELL_CACHE }).then((hit) => hit || fetch(request)));
  }
});
