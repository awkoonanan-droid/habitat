// ShowUp service worker: makes the app installable and shows push notifications.
// Pushes carry no payload: on a push we fetch the next queued message from the server and show it.
const SHELL = "habitat-shell-v8";
self.addEventListener("install", e => { e.waitUntil(caches.open(SHELL).then(c => c.addAll(["/", "/style.css", "/game.js", "/icon-192.png"]))); self.skipWaiting(); });
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.pathname.startsWith("/api/") || u.pathname === "/__token") return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(SHELL).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
self.addEventListener("push", e => e.waitUntil((async () => {
  let title = "ShowUp", body = "Something new in your village!", url = "/";
  try {
    const c = await caches.open("showup-auth"), r = await c.match("/__token"), tok = r ? await r.text() : "";
    if (tok) { const res = await fetch("/api/notify/next", { headers: { Authorization: "Bearer " + tok } }); const j = await res.json(); if (j.title) { title = j.title; body = j.body || ""; url = j.url || "/"; } }
  } catch (err) {}
  await self.registration.showNotification(title, { body, icon: "/icon-192.png", badge: "/icon-192.png", data: { url }, tag: "showup-" + Date.now() });
})()));
self.addEventListener("notificationclick", e => {
  e.notification.close(); const url = (e.notification.data && e.notification.data.url) || "/";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(ws => { for (const w of ws) if ("focus" in w) { w.navigate(url).catch(() => {}); return w.focus(); } return self.clients.openWindow(url); }));
});
