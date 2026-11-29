// Download Manager 3D service worker — makes the installed app work offline.
// Pages + JS/CSS are cached; API calls and media are never cached (videos live in the offline vault).
const CACHE = "dlm-shell-v2";
const PAGES = ["/", "/offline", "/library"];
const EXTRA = ["/manifest.webmanifest", "/pwa-icon/192", "/pwa-icon/512", "/icon", "/apple-icon"];

async function precache() {
  const cache = await caches.open(CACHE);
  const assets = new Set(EXTRA);
  for (const page of PAGES) {
    try {
      const res = await fetch(page, { cache: "no-store" });
      if (!res.ok) continue;
      const html = await res.clone().text();
      await cache.put(page, res);
      // Grab every JS/CSS/font chunk the page needs so it boots offline.
      for (const m of html.matchAll(/\/_next\/static\/[^"'\s)\\]+/g)) assets.add(m[0]);
    } catch {}
  }
  await Promise.all(
    [...assets].map((u) =>
      fetch(u)
        .then((r) => r.ok && cache.put(u, r))
        .catch(() => {}),
    ),
  );
}

self.addEventListener("install", (e) => {
  e.waitUntil(precache());
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener("message", (e) => {
  if (e.data === "refresh-cache") e.waitUntil(precache());
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  // Immutable build assets: cache first.
  if (url.pathname.startsWith("/_next/static/")) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Pages & everything else: network first, cache fallback when offline.
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && (req.mode === "navigate" || EXTRA.includes(url.pathname))) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req.mode === "navigate" ? url.pathname : req, copy));
        }
        return res;
      })
      .catch(async () => {
        const hit = (await caches.match(req)) || (await caches.match(url.pathname));
        if (hit) return hit;
        if (req.mode === "navigate") return (await caches.match("/offline")) || (await caches.match("/"));
        return Response.error();
      }),
  );
});
