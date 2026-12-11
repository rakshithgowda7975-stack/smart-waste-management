const CACHE_NAME = "ecopulse-v13";
const NETWORK_FIRST_PATHS = new Set([
  "/",
  "/index.html",
  "/app.js",
  "/styles.css",
  "/howitworks3d.js",
  "/intro.js",
  "/push-config.js",
  "/manifest.json"
]);
const ASSETS = [
  "/",
  "/index.html",
  "/styles.css",
  "/app.js",
  "/howitworks3d.js",
  "/intro.js",
  "/push-config.js",
  "/vendor/three/three.module.min.js",
  "/vendor/three/OrbitControls.js",
  "/vendor/three/BufferGeometryUtils.js",
  "/manifest.json",
  "/icon.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-maskable-192.png",
  "/icon-maskable-512.png",
  "/apple-touch-icon.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((k) => {
          if (k !== CACHE_NAME) return caches.delete(k);
        })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;

  if (NETWORK_FIRST_PATHS.has(url.pathname) || e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request, { cache: "no-cache" })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(e.request, copy));
          }
          return res;
        })
        .catch(() => caches.match(e.request).then((cached) => cached || caches.match("/index.html")))
    );
    return;
  }

  e.respondWith(
    caches.match(e.request).then((res) => res || fetch(e.request).catch(() => caches.match("/index.html")))
  );
});

function buildNotificationFromPayload(raw) {
  const data = (raw && raw.data) ? raw.data : (raw || {});
  const notif = (raw && raw.notification) ? raw.notification : {};
  const binId = String(data.binId || "BIN-101");
  const binName = String(data.binName || binId);
  const fillPercent = data.fillPercent !== undefined ? String(data.fillPercent) : "";
  const title = notif.title || raw.title || (fillPercent
    ? `EcoPulse Alert: ${binId} at ${fillPercent}%`
    : `EcoPulse Alert: ${binId} Full`);
  const body = notif.body || raw.body || (fillPercent
    ? `${binName} (${binId}) reached ${fillPercent}% capacity and needs pickup.`
    : `${binName} (${binId}) reached its full threshold.`);
  const tag = String(data.tag || raw.tag || `ecopulse-full-${binId}`);
  const targetUrl = String(data.url || (raw.fcmOptions && raw.fcmOptions.link) || `/?bin=${encodeURIComponent(binId)}`);

  return {
    title,
    options: {
      body,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag,
      renotify: false,
      requireInteraction: true,
      vibrate: [180, 80, 180],
      data: {
        binId,
        url: targetUrl
      }
    }
  };
}

// Background Web Push / FCM message handler (works when app is closed, minimized, or phone locked)
self.addEventListener("push", (e) => {
  let payload = {};
  try {
    payload = e.data ? e.data.json() : {};
  } catch (err) {
    payload = { body: e.data ? e.data.text() : "A smart bin reached its full threshold." };
  }

  const built = buildNotificationFromPayload(payload);
  e.waitUntil(
    self.registration.showNotification(built.title, built.options)
  );
});

// Fallback message channel for foreground/minimized local notifications without exposing backend keys
self.addEventListener("message", (e) => {
  if (!e.data || e.data.type !== "SHOW_BIN_NOTIFICATION") return;
  const built = buildNotificationFromPayload(e.data.payload);
  e.waitUntil(
    self.registration.showNotification(built.title, built.options)
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const notifData = e.notification.data || {};
  const binId = notifData.binId || "BIN-101";
  const targetPath = notifData.url || `/?bin=${encodeURIComponent(binId)}`;
  const targetFullUrl = new URL(targetPath, self.location.origin).href;

  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          client.postMessage({ type: "OPEN_BIN", binId });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetFullUrl);
      }
    })
  );
});
