const CACHE = "mirocard2-v23";
// Build 1.0.2015. Keep the runtime cache stable between releases: changing
// this worker makes the browser check for an update without repeatedly
// throwing away the cache an installed PWA is currently using.

// A cold app launch on a mobile device is the highest-risk moment for the
// very first network request to fail outright — the radio can still be
// waking from doze/idle even though connectivity is fine a moment later.
// Falling straight back to the cached app shell on any single failure means
// an Android PWA relaunched after being evicted from memory can get stuck
// showing whatever version happened to be cached last time a fetch
// succeeded — sometimes many releases behind — even though the network is
// actually fine. One retry after a short delay avoids treating a transient
// hiccup as if it were real offline use.
function fetchWithRetry(request, retries = 1, delayMs = 400) {
  return fetch(new Request(request, { cache: "no-store" })).catch((err) => {
    if (retries <= 0) throw err;
    return new Promise((resolve) => setTimeout(resolve, delayMs))
      .then(() => fetchWithRetry(request, retries - 1, delayMs));
  });
}

self.addEventListener("install", () => {
  // Stay in the waiting phase until the app explicitly applies the update.
  // Otherwise a background service-worker update can trigger controllerchange
  // and reload the app while the user is navigating or inside a session.
});

self.addEventListener("message", (e) => {
  if (e.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

// What earlier versions of this worker kept: topic ZIPs and the whole app saved again as favicon.ico.
// A failure here must not stop the worker from taking over.
function removeUselessCopies() {
  return caches.open(CACHE)
    .then((cache) => cache.keys().then((requests) => Promise.all(requests.filter((request) => {
      const { pathname } = new URL(request.url);
      return (pathname.startsWith("/decks/") && pathname.endsWith(".zip")) || pathname === "/favicon.ico";
    }).map((request) => cache.delete(request)))))
    .catch(() => {});
}

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(removeUselessCopies)
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);

  // Administration is always online. Never cache its page or scripts, and
  // never overwrite the ordinary application's offline shell with admin.html.
  if (/^\/admin(?:\.html|\.css|(?:-[a-z]+)?\.js)$/.test(url.pathname)) return;
  // The pronunciation reviewer is a separate page, never the offline app shell.
  if (url.pathname === "/review.html" || url.pathname === "/review.js" || url.pathname === "/review.css" || url.pathname.startsWith("/review/")) return;
  if (/^\/(?:audio-review(?:\.html|\.css|-manifest\.json)|admin-audio-review\.js)$/.test(url.pathname)) return;

  // «Разряды числа» voice clips (the owner's recorded number names): served
  // from the cache at once, refreshed in the background — network-first meant a
  // round trip before every number on a slow connection, and silence offline.
  if (url.pathname.startsWith("/audio/place-value-numbers/")) {
    e.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const cached = await cache.match(e.request);
        const refresh = fetch(e.request).then((resp) => {
          if (resp.ok) cache.put(e.request, resp.clone());
          return resp;
        });
        if (cached) { refresh.catch(() => {}); return cached; }
        return refresh;
      })
    );
    return;
  }

  // Фото учеников — cache-first (контент-адресуемые, immutable)
  if (url.pathname.startsWith("/api/photos/")) {
    e.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const cached = await cache.match(e.request);
        if (cached) return cached;
        const resp = await fetch(e.request);
        if (resp.ok) cache.put(e.request, resp.clone());
        return resp;
      })
    );
    return;
  }

  // API — всегда сеть, без кеша
  if (url.pathname.startsWith("/api/")) return;

  // Topic ZIPs are never cached: the app unpacks them into IndexedDB and never reads the archive again. Keeping a
  // copy (of every version ever released) only filled the device and brought eviction closer (docs/storage-resilience-plan.md).
  if (url.pathname.startsWith("/decks/") && url.pathname.endsWith(".zip")) return;

  if (e.request.mode === "navigate" || url.pathname === "/" || url.pathname.endsWith(".html")) {
    e.respondWith(
      fetchWithRetry(e.request)
        .then((resp) => {
          if (resp.ok) {
            const cloned = resp.clone();
            caches.open(CACHE).then((cache) => cache.put("/", cloned));
          }
          return resp;
        })
        // Only this worker's cache may be used as the offline fallback.  A
        // global caches.match could resurrect the app shell from an older
        // service-worker version after a brief network interruption.
        .catch(() => caches.open(CACHE).then((cache) => cache.match("/").then((resp) => resp || cache.match(e.request))))
    );
    return;
  }

  // App shell — network-first с fallback на кеш
  e.respondWith(
    fetchWithRetry(e.request)
      .then((resp) => {
        // An unknown path is answered with the app page itself (8 MB) — that is not the asset asked for.
        const isPage = (resp.headers.get("content-type") ?? "").includes("text/html");
        if (resp.ok && e.request.method === "GET" && !isPage) {
          const cloned = resp.clone();
          caches.open(CACHE).then((c) => c.put(e.request, cloned));
        }
        return resp;
      })
      .catch(() => caches.open(CACHE).then((cache) => cache.match(e.request).then((resp) => resp || cache.match("/"))))
  );
});
