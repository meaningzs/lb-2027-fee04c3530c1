const CACHE_NAME = "lifeboard-pwa-v35";
const CORE_SHELL = [
  "./",
  "./index.html",
  "./widget.html",
  "./manifest.webmanifest",
  "./widget.webmanifest",
  "./icon.svg",
  "./css/tokens.css",
  "./css/base.css",
  "./css/layout.css",
  "./css/components.css",
  "./css/themes.css",
  "./css/responsive.css",
  "./js/config.js",
  "./js/utils.js",
  "./js/validation.js",
  "./js/storage.js",
  "./js/state.js",
  "./js/data-registry.js",
  "./js/masterplan-parser.js",
  "./js/dedup-reconciler.js",
  "./js/sync-state.js",
  "./js/api.js",
  "./js/unified-client.js",
  "./js/sync.js",
  "./js/today-engine.js",
  "./js/productivity-engine.js",
  "./js/quick-add-catalog.js",
  "./js/router.js",
  "./js/app.js",
  "./components/toast.js",
  "./components/modal.js",
  "./components/overlay.js",
  "./components/cards.js",
  "./components/forms.js",
  "./components/calendar.js",
  "./components/charts.js",
  "./components/kanban.js",
  "./components/quick-add.js",
  "./components/search-overlay.js",
  "./components/right-panel.js",
  "./components/navigation.js",
  "./components/sync-status.js",
  "./modules/registry.js",
  "./modules/today/index.js",
  "./modules/me/index.js",
  "./modules/mandalart/index.js",
  "./modules/insights/index.js",
  "./modules/yearbook/index.js",
  "./modules/reflection/index.js",
  "./modules/vision/index.js",
  "./modules/office/index.js",
  "./modules/productivity/index.js",
  "./modules/planner/index.js",
  "./modules/manage/index.js",
  "./modules/settings/index.js",
];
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

  // HTML 문서 및 JS/CSS 모듈: 온라인이면 최신판, 오프라인이면 캐시 반환 (Network-First)
  if (
    event.request.mode === "navigate" ||
    url.pathname.endsWith(".html") ||
    url.pathname.endsWith(".js") ||
    url.pathname.endsWith(".css")
  ) {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(event.request);
        if (fresh && fresh.ok) {
          const cache = await caches.open(CACHE_NAME);
          cache.put(event.request, fresh.clone());
        }
        return fresh;
      } catch {
        return (await caches.match(event.request)) || (await caches.match("./index.html"));
      }
    })());
    return;
  }

  // 아이콘·매니페스트: 캐시 우선 (Cache-First)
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
