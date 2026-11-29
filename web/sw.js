// Minimal offline cache for the PWA shell. No camera/model data is cached here —
// MediaPipe's wasm/model files are fetched from jsdelivr/Google Storage and left to the
// browser's own HTTP cache, since re-vendoring a multi-megabyte model is out of scope.
const CACHE = "squats-shell-v1";
const SHELL = ["./", "./index.html", "./style.css", "./app.js", "./ledger.js", "./schedule.js", "./squatTracker.js", "./pose.js", "./manifest.webmanifest", "./icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return; // let CDN requests go straight to the network
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
