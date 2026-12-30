// Service worker del Catasto Grotte Veneto: uso offline.
// Per forzare l'aggiornamento della cache dopo una modifica, incrementare VERSION.
const VERSION = 'v7';
const SHELL = 'catasto-shell-' + VERSION;
const TILES = 'catasto-tiles-v1';
const MAX_TILES = 3000;

const PRECACHE = [
  './', 'index.html', 'Catasto_Grotte_Veneto.html', 'Catasto_Grotte_Placchette.html',
  'Buso_della_Rana.html', 'geojson_data.js', 'geolocate.js', 'appmenu.js', 'offlinearea.js', 'cavesearch.js', 'credits.html', 'disclaimer.js', 'logofsv.png', 'rana_v2.png',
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

let puts = 0;
async function trimTiles(cache) {
  if (++puts % 100 !== 0) return; // controllo solo ogni tanto: keys() su migliaia di tile costa
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_TILES; i++) await cache.delete(keys[i]);
}

// I tile hanno sottodomini a/b/c: si usa una sola chiave di cache per evitare doppioni
function tileKey(url) {
  return new Request(url.replace(/^https:\/\/[abc]\.tile\./, 'https://tile.'));
}

// PNG trasparente 1x1 mostrato al posto dei tile mancanti quando si e' offline
const BLANK_TILE = Uint8Array.from(atob(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
), c => c.charCodeAt(0));
function blankTile() {
  return new Response(BLANK_TILE, { headers: { 'Content-Type': 'image/png' } });
}

// Sfondo OpenStreetMap di tutto il Veneto a bassa risoluzione (zoom 8-10, circa 70 tile),
// cosi' offline resta una base cartografica anche nelle zone mai visitate.
function lon2x(lon, z) { return Math.floor((lon + 180) / 360 * Math.pow(2, z)); }
function lat2y(lat, z) {
  const r = lat * Math.PI / 180;
  return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * Math.pow(2, z));
}
async function precacheRegion() {
  const cache = await caches.open(TILES);
  for (const z of [8, 9, 10]) {
    for (let x = lon2x(10.6, z); x <= lon2x(13.2, z); x++) {
      for (let y = lat2y(46.7, z); y <= lat2y(44.7, z); y++) {
        const url = 'https://tile.openstreetmap.org/' + z + '/' + x + '/' + y + '.png';
        const key = tileKey(url);
        if (await cache.match(key)) continue;
        try {
          const res = await fetch('https://a.tile.openstreetmap.org/' + z + '/' + x + '/' + y + '.png');
          if (res.ok) await cache.put(key, res);
        } catch (err) { return; } // niente rete: riprova alla prossima attivazione
      }
    }
  }
}

// La pagina chiede il precaricamento dello sfondo regionale senza bloccare l'attivazione
self.addEventListener('message', e => {
  if (e.data === 'precache-region') e.waitUntil(precacheRegion());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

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

  // Tile delle mappe: prima dalla cache (anche per risparmiare rete), altrimenti scaricati e salvati.
  // Le richieste delle immagini sono "no-cors" (risposta opaca, non salvabile): si rifa' la richiesta in CORS.
  if (/tile\.openstreetmap\.org|tile\.opentopomap\.org/.test(url.hostname)) {
    e.respondWith(
      caches.open(TILES).then(async cache => {
        const key = tileKey(req.url);
        const hit = await cache.match(key);
        if (hit) return hit;
        try {
          const res = await fetch(req.url, { mode: 'cors', credentials: 'omit' });
          if (res.ok) { cache.put(key, res.clone()); trimTiles(cache); }
          return res;
        } catch (err) {
          try { return await fetch(req); }   // server senza CORS: si mostra ma non si salva
          catch (err2) { return blankTile(); }
        }
      })
    );
  }
  // Tutto il resto (es. servizi di quota): solo rete, nessuna cache
});
