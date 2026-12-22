// Keeps a copy of the page on the device, so that it opens without a connection.
const SHELF = "naqi-1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith("naqi-") && k !== SHELF).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

const keep = async (request, response) => { if (response.ok) await (await caches.open(SHELF)).put(request, response.clone()); return response; };

self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  // The site first, so that a repaired version reaches everyone at once; the copy when there is no connection.
  e.respondWith(fetch(request).then((r) => keep(request, r)).catch(() => caches.open(SHELF).then((shelf) => shelf.match(request, { ignoreSearch: true })).then((hit) => hit || Promise.reject(new Error("offline")))));
});
