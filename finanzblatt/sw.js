// Finanzblatt · Service Worker: App offline verfügbar, Push-Nachrichten anzeigen.
const VERSION = "fb-1";
const SCHALE = ["./", "index.html", "app.css", "app.js", "schluessel.js", "manifest.webmanifest", "icon-192.png", "badge.png"];

self.addEventListener("install", (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SCHALE))); self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== VERSION).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
// App-Schale: erst Netz (immer aktuell), sonst Cache. Daten (raw.githubusercontent) gehen direkt ans Netz.
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const k = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, k)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("index.html"))));
});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { titel: e.data && e.data.text() }; }
  e.waitUntil((async () => {
    await self.registration.showNotification(d.titel || "Finanzblatt", {
      body: d.text || "", icon: "icon-192.png", badge: "badge.png", tag: d.id || "fb", renotify: true,
      data: { url: d.url || "" },
    });
    if (self.navigator.setAppBadge) self.navigator.setAppBadge().catch(() => {});
    for (const c of await self.clients.matchAll({ type: "window" })) c.postMessage({ art: "push", id: d.id });
  })());
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const ziel = e.notification.data && e.notification.data.url;
  e.waitUntil((async () => {
    const fenster = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (ziel) return self.clients.openWindow(ziel);
    if (fenster[0]) return fenster[0].focus();
    return self.clients.openWindow("./");
  })());
});
