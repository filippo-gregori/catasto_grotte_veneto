// Service worker del Catasto Grotte Veneto: uso offline.
// Per forzare l'aggiornamento della cache dopo una modifica, incrementare VERSION.
const VERSION = 'v2';
const SHELL = 'catasto-shell-' + VERSION;
const TILES = 'catasto-tiles-v1';
const MAX_TILES = 600;

const PRECACHE = [
  './', 'index.html', 'Catasto_Grotte_Veneto.html', 'Catasto_Grotte_Placchette.html',
  'Buso_della_Rana.html', 'geojson_data.js', 'geolocate.js', 'appmenu.js', 'logofsv.png', 'rana_v2.png',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'lib/leaflet.js', 'lib/leaflet.css', 'lib/leaflet.markercluster.js',
  'lib/MarkerCluster.css', 'lib/MarkerCluster.Default.css',
  'lib/images/layers.png', 'lib/images/layers-2x.png', 'lib/images/marker-icon.png',
  'lib/images/marker-icon-2x.png', 'lib/images/marker-shadow.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('catasto-shell-') && k !== SHELL).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trimTiles(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_TILES; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Il download dell'APK non va messo in cache
  if (url.pathname.indexOf('/download/') !== -1) return;

  // Pagine e file del sito: dalla cache subito, aggiornamento in background
  if (url.origin === location.origin) {
    e.respondWith(
      caches.open(SHELL).then(async cache => {
        const hit = await cache.match(req, { ignoreSearch: true });
        const net = fetch(req).then(res => {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        }).catch(() => hit);
        return hit || net;
      })
    );
    return;
  }

  // Tile delle mappe: rete se possibile, altrimenti quelli gia' visti
  if (/tile\.openstreetmap\.org|tile\.opentopomap\.org/.test(url.hostname)) {
    e.respondWith(
      caches.open(TILES).then(async cache => {
        try {
          const res = await fetch(req);
          if (res && res.ok) { cache.put(req, res.clone()); trimTiles(cache); }
          return res;
        } catch (err) {
          const hit = await cache.match(req);
          return hit || Response.error();
        }
      })
    );
  }
  // Tutto il resto (es. servizi di quota): solo rete, nessuna cache
});
