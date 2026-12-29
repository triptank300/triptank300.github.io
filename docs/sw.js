'use strict';
/* Modo offline: tudo é servido do aparelho. Só arquivos do próprio app; consultas ao mapa nunca passam por aqui. */
const CACHE = 'tank300-397267109a32', ARQ = ["./", "css/app.css", "icones/180.png", "icones/192.png", "icones/512.png", "icones/mask.png", "js/app.js", "js/base.js", "js/cofre.js", "js/config.js", "js/motor.js", "js/rota.js", "js/telas.js", "manifest.webmanifest"];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQ.map(u => new Request(u, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('tank300-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'atualizar') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })) || fetch(e.request)));
});
