const CACHE_NAME = "lifeboard-pwa-v18";
const CORE_SHELL = ["./", "./index.html", "./widget.html", "./manifest.webmanifest", "./widget.webmanifest", "./icon.svg"];
const OPTIONAL_ASSETS = ["./icon-192.png", "./icon-512.png", "./icon-maskable-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(CORE_SHELL);
    await Promise.allSettled(OPTIONAL_ASSETS.map(async (url) => {
      const res = await fetch(url);
      if (res.ok) await cache.put(url, res);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return; // Apps Script 등 외부 API는 통과

  // HTML 문서: 온라인이면 최신판, 오프라인이면 캐시 반환
  if (event.request.mode === "navigate" || url.pathname.endsWith(".html")) {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(event.request);
        const cache = await caches.open(CACHE_NAME);
        cache.put(event.request, fresh.clone());
        return fresh;
      } catch {
        return (await caches.match(event.request)) || (await caches.match("./index.html"));
      }
    })());
    return;
  }

  // 아이콘·매니페스트: 캐시 우선
  event.respondWith((async () => {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    const net = await fetch(event.request);
    if (net.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(event.request, net.clone());
    }
    return net;
  })());
});
