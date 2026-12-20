"use strict";

const CACHE_NAME = "darts-score-v9";
const APP_FILES = ["./", "./index.html", "./camera-scoring.js", "./manifest.webmanifest", "./icon.svg", "./apple-touch-icon.png"];

self.addEventListener("install", event => {
  const requests = APP_FILES.map(file => new Request(file, { cache: "reload" }));
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(requests)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(key => key.startsWith("darts-score-") && key !== CACHE_NAME).map(key => caches.delete(key))
    ))
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request, { cache: "no-cache" }).then(response => {
      if (!response.ok) return response;
      return caches.open(CACHE_NAME)
        .then(cache => cache.put(event.request, response.clone()))
        .then(() => response, error => {
          console.error("De bijgewerkte app kon niet in de cache worden opgeslagen.", error);
          return response;
        });
    }).catch(async error => {
      const cached = await caches.match(event.request);
      if (cached) return cached;
      throw error;
    })
  );
});
