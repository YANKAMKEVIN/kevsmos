// Service worker de Kevsmos : l'appli marche sans réseau, sous un ciel de campagne.
// - À l'installation, tous les fichiers de l'appli sont mis en cache (liste FILES, vérifiée par un test unitaire).
// - Ensuite, réseau d'abord (pour recevoir les mises à jour), cache si le réseau manque ou tarde plus de 3 s.
// - Les autres sites (orbites CelesTrak, polices) ne passent pas par ici : l'appli garde déjà les orbites
//   dans localStorage (src/tle.js), et les polices du système prennent le relais hors ligne.
// Changer VERSION (= package.json) renouvelle le cache.
const VERSION = '1.4.1';
const CACHE = 'kevsmos-' + VERSION;
const TIMEOUT_MS = 3000;
const FILES = [
  './',
  'index.html',
  'style.css',
  'manifest.webmanifest',
  'icons/icone-192.png',
  'icons/icone-512.png',
  'icons/icone-masquable-512.png',
  'icons/apple-touch-icon.png',
  'lib/three.module.min.js',
  'lib/astronomy.module.min.js',
  'lib/satellite.module.min.js',
  'data/sky.json',
  'data/histoires.js',
  'src/art.js',
  'src/astro.js',
  'src/camera.js',
  'src/catalog.js',
  'src/controls.js',
  'src/focus.js',
  'src/labels.js',
  'src/loop.js',
  'src/main.js',
  'src/panels.js',
  'src/pick.js',
  'src/places.js',
  'src/pwa.js',
  'src/sats.js',
  'src/save.js',
  'src/scene.js',
  'src/search.js',
  'src/searchCore.js',
  'src/state.js',
  'src/timebar.js',
  'src/tle.js',
  'src/util.js',
  'src/shaders/ciel.js',
  'src/shaders/disques.js',
  'src/shaders/points.js',
  'art/titre.webp',
  'art/soleil.webp',
  'art/lune.webp',
  'art/mercure.webp',
  'art/venus.webp',
  'art/mars.webp',
  'art/jupiter.webp',
  'art/saturne.webp',
  'art/uranus.webp',
  'art/neptune.webp',
  'art/iss.webp',
  'art/etoile.webp',
  'art/nebuleuse.webp',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches
      .keys()
      .then(keys =>
        Promise.all(keys.filter(k => k.startsWith('kevsmos-') && k !== CACHE).map(k => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

/** Réseau d'abord, avec un délai ; la réponse fraîche remplace celle du cache. */
async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  const fromNet = fetch(req).then(res => {
    if (res.status === 200) cache.put(req, res.clone()).catch(() => {});
    return res;
  });
  fromNet.catch(() => {}); // hors ligne : pas d'erreur non traitée si le cache répond
  const late = new Promise(res => setTimeout(() => res(null), TIMEOUT_MS));
  try {
    const res = await Promise.race([fromNet, late]);
    if (res) return res;
  } catch {
    /* hors ligne : on prend le cache */
  }
  const cached =
    (await cache.match(req, { ignoreSearch: true })) ||
    (req.mode === 'navigate' ? await cache.match('index.html') : undefined);
  return cached || fromNet;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(networkFirst(req));
});
