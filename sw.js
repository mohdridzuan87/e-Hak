/* Offline cache for e-Hak. Bump VERSION when files change. */
var VERSION = "ehak-v11";
var FILES = ["./", "index.html", "style.css", "app.js", "models.js", "vendor/jspdf.umd.min.js", "vendor/inter-pdf.js", "vendor/signature-pdf.js", "vendor/inter-var-latin.woff2",
  "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png"];

self.addEventListener("install", function (e) {
  /* cache: "reload" so a fresh install never copies a stale file out of the browser's 10-minute HTTP cache */
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return c.addAll(FILES.map(function (u) { return new Request(u, { cache: "reload" }); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  /* "no-cache" = always revalidate with the server (GitHub Pages sends max-age=600), so edits show up on the next open */
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(function (res) {
    var copy = res.clone();
    caches.open(VERSION).then(function (c) { c.put(e.request, copy); });
    return res;
  }).catch(function () {
    return caches.match(e.request, { ignoreSearch: true }).then(function (hit) { return hit || caches.match("index.html"); });
  }));
});
