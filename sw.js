const CACHE_NAME = "heimburg-mitteilungen-v12";
const APP_SHELL = ["./", "./index.html", "./manifest.json", "./icon.svg", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("heimburg-mitteilungen-") && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.includes("/rest/") || url.pathname.includes("/auth/") || url.pathname.includes("/storage/") || url.pathname.includes("/functions/")) return;
  event.respondWith(fetch(request).then(response => {
    if (response.ok && (url.pathname.endsWith("/") || /\.(html|json|svg)$/.test(url.pathname))) {
      const copy = response.clone(); caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
    }
    return response;
  }).catch(() => caches.match(request).then(cached => cached || caches.match("./index.html"))));
});


self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data ? event.data.text() : "" }; }
  const title = data.title || "Heimburg Mitteilungen";
  const options = {
    body: data.body || "Es gibt eine neue Information im Redaktionsportal.",
    icon: "./icon-192.png",
    badge: "./icon-192.png",
    tag: data.tag || "heimburg-mitteilung",
    renotify: true,
    data: { url: data.url || "https://appfabrik.github.io/heimburg-mitteilungen/admin/" }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = event.notification.data && event.notification.data.url
    ? event.notification.data.url
    : "https://appfabrik.github.io/heimburg-mitteilungen/admin/";
  event.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const client of list) {
      if ("focus" in client && client.url.startsWith("https://appfabrik.github.io/heimburg-mitteilungen/")) {
        return client.focus().then(() => client.navigate(target));
      }
    }
    return clients.openWindow(target);
  }));
});
