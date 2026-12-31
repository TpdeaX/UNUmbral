// Service Worker para funcionamiento 100% offline con actualización en segundo plano y notificaciones PWA
const CACHE_NAME = "unumbral-tpdeax-v10";
const RED_MAX_MS = 2500; // con señal débil, la copia guardada responde sin hacer esperar
const ASSETS = [
  "./",
  "./index.html",
  "./estilos.css",
  "./app.js",
  "./manifest.json",
  "./icon-64.png",
  "./icon-192.png",
  "./icon-512.png",
  "./icon.png",
  "./favicon.svg",
  "./favicon.ico",
  "./apple-touch-icon.png",
  "./lib/dexie.min.js",
  "./lib/ecosistema.js",
  "./lib/cloudSession.js",
  "./lib/supabaseSync.js",
  "./lib/plataforma.js",
  "./lib/ajustes.js",
  "./lib/planificador.js",
  "./lib/notificaciones.js",
  "./lib/miHorario2026II.js",
  "./lib/icsExport.js",
  "./lib/feriadosPeru.js",
  "./lib/asistencia.js",
  "./lib/prioridad.js",
  "./lib/rendimiento.js",
  "./lib/huecos.js",
  "./lib/focusTimer.js",
  "./lib/qrcode.min.js",
  "./lib/jsqr.min.js",
  "./lib/pako.min.js",
  "./lib/qr.js",
  "./lib/deeplink.js",
  "./lib/views/mallaView.js",
  "./lib/mallaCurricular2024.js",
  "./lib/mallaParser.js",
  "./lib/customControls.js",
  "./lib/spotlightTour.js"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((k) => {
          // Solo las copias propias: las otras apps del ecosistema viven en la misma dirección.
          // `umbral-` y `uniflow-` son nombres antiguos de esta misma app.
          if (/^(unumbral|umbral|uniflow)-/.test(k) && k !== CACHE_NAME) return caches.delete(k);
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  // Solo lo de esta app: las demás del ecosistema comparten dominio.
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  const red = fetch(e.request).then((response) => {
    if (response && response.status === 200) {
      const copy = response.clone();
      caches.open(CACHE_NAME).then((cache) => cache.put(e.request, copy));
    }
    return response;
  });
  e.waitUntil(red.then(() => {}, () => {})); // la copia se actualiza aunque ya se haya respondido

  e.respondWith((async () => {
    let temporizador;
    const limite = new Promise((resolve) => { temporizador = setTimeout(resolve, RED_MAX_MS); });
    try {
      const aTiempo = await Promise.race([red, limite]);
      if (aTiempo) return aTiempo;
    } catch (_) {
      // sin red: se usa la copia
    } finally {
      clearTimeout(temporizador);
    }
    const cache = await caches.open(CACHE_NAME);
    const copia = (await cache.match(e.request))
      || (e.request.mode === "navigate" ? await cache.match("./index.html") : undefined);
    return copia || red; // sin copia, se sigue esperando a la red
  })());
});

self.addEventListener("notificationclick", (e) => {
  const notif = e.notification;
  const extra = notif?.data || {};
  const action = e.action || "";
  notif.close();

  const vista = extra.tipo === "tarea" ? "tareas" : "hoy";

  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (clientList) => {
      for (const client of clientList) {
        // Solo ventanas de esta app, no de otra del mismo dominio.
        if (client.url.startsWith(self.registration.scope) && "focus" in client) {
          await client.focus();
          client.postMessage({
            type: "UNUMBRAL_NOTIF_ACTION",
            action,
            extra,
            title: notif.title,
            body: notif.body
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(`./?ver=${vista}`);
      }
    })
  );
});
