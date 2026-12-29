// Pulsante "Salva questa zona offline" per mappe Leaflet.
// Scarica i tile dello sfondo (livelli attualmente visibili) attorno al centro della mappa,
// da zoom 10 a 15 su un'area di almeno 20 x 20 km, cosi' restano disponibili senza rete.
// Per rispetto delle regole di OpenStreetMap il numero di tile per salvataggio e' limitato.
// Uso: addOfflineAreaControl(map);  (richiede il service worker attivo: sw.js)
(function () {
    var MIN_ZOOM = 10, MAX_ZOOM = 15;
    var MIN_HALF_KM = 10;      // mezza larghezza minima dell'area (km)
    var MAX_TILES = 600;       // tetto per salvataggio: se superato si riduce lo zoom massimo
    var KB_PER_TILE = 20;      // stima per la dimensione

    function lon2x(lon, z) { return Math.floor((lon + 180) / 360 * Math.pow(2, z)); }
    function lat2y(lat, z) {
        var r = lat * Math.PI / 180;
        return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * Math.pow(2, z));
    }

    function tileLayers(map) {
        var out = [];
        map.eachLayer(function (l) {
            if (l instanceof L.TileLayer && l._url && !(l instanceof L.TileLayer.WMS)) out.push(l);
        });
        return out;
    }

    function areaBounds(map) {
        var c = map.getCenter(), v = map.getBounds();
        var halfLat = Math.max((v.getNorth() - v.getSouth()) / 2 * 1.3, MIN_HALF_KM / 111.32);
        var halfLon = Math.max((v.getEast() - v.getWest()) / 2 * 1.3,
            MIN_HALF_KM / (111.32 * Math.cos(c.lat * Math.PI / 180)));
        return { n: Math.min(c.lat + halfLat, 85), s: Math.max(c.lat - halfLat, -85), w: c.lng - halfLon, e: c.lng + halfLon };
    }

    // Elenco dei tile (x, y, z) da scaricare per un'area e un intervallo di zoom
    function listTiles(b, zmax) {
        var out = [];
        for (var z = MIN_ZOOM; z <= zmax; z++) {
            var x0 = lon2x(b.w, z), x1 = lon2x(b.e, z), y0 = lat2y(b.n, z), y1 = lat2y(b.s, z);
            for (var x = x0; x <= x1; x++) for (var y = y0; y <= y1; y++) out.push({ x: x, y: y, z: z });
        }
        return out;
    }

    function plan(map) {
        var layers = tileLayers(map);
        var b = areaBounds(map);
        var zmax = MAX_ZOOM, tiles;
        // un tile e' lo stesso per ogni livello: il conteggio totale tiene conto del numero di livelli
        while (true) {
            tiles = listTiles(b, zmax);
            if (tiles.length * layers.length <= MAX_TILES || zmax <= MIN_ZOOM) break;
            zmax--;
        }
        return { layers: layers, tiles: tiles, zmax: zmax, total: tiles.length * layers.length,
                 mb: Math.max(1, Math.round(tiles.length * layers.length * KB_PER_TILE / 1024)) };
    }

    function tileUrl(layer, t) {
        var sub = layer.options.subdomains;
        var s = typeof sub === 'string' ? sub.charAt(Math.abs(t.x + t.y) % sub.length) : sub[Math.abs(t.x + t.y) % sub.length];
        return L.Util.template(layer._url, { s: s, x: t.x, y: t.y, z: t.z, r: '' });
    }

    async function download(p, onProgress, state) {
        var jobs = [];
        p.layers.forEach(function (l) { p.tiles.forEach(function (t) { jobs.push(tileUrl(l, t)); }); });
        var done = 0, failed = 0, next = 0;
        async function worker() {
            while (next < jobs.length && !state.cancel) {
                var url = jobs[next++];
                try {
                    var r = await fetch(url, { mode: 'cors', credentials: 'omit' });
                    if (!r.ok) failed++;
                } catch (e) { failed++; }
                done++;
                onProgress(done, jobs.length, failed);
                await new Promise(function (res) { setTimeout(res, 40); }); // senza martellare il server
            }
        }
        await Promise.all([worker(), worker(), worker()]);
        return { done: done, failed: failed, total: jobs.length, cancelled: state.cancel };
    }

    window.addOfflineAreaControl = function (map) {
        var Ctl = L.Control.extend({
            options: { position: 'topleft' },
            onAdd: function () {
                var box = L.DomUtil.create('div', 'leaflet-control');
                var bar = L.DomUtil.create('div', 'leaflet-bar', box);
                var btn = L.DomUtil.create('a', '', bar);
                btn.href = '#';
                btn.title = 'Salva questa zona offline';
                btn.setAttribute('role', 'button');
                btn.setAttribute('aria-label', 'Salva questa zona offline');
                btn.innerHTML = '&#128190;';
                btn.style.cssText = 'font-size:18px;line-height:30px;text-align:center;width:30px;height:30px;text-decoration:none;';

                var panel = L.DomUtil.create('div', '', box);
                panel.style.cssText = 'display:none;position:absolute;left:38px;top:0;width:240px;background:#fff;' +
                    'border-radius:5px;box-shadow:0 2px 6px rgba(0,0,0,.35);padding:10px 12px;font:13px/1.4 Arial,sans-serif;color:#222;z-index:1200;';
                L.DomEvent.disableClickPropagation(box);
                L.DomEvent.disableScrollPropagation(box);

                var state = { cancel: false, running: false };
                var btnCss = 'display:block;padding:8px;border-radius:4px;text-decoration:none;text-align:center;margin-top:6px;';

                function show(html) { panel.innerHTML = html; }
                function bind(id, fn) {
                    var el = panel.querySelector('#' + id);
                    if (el) L.DomEvent.on(el, 'click', function (e) { L.DomEvent.preventDefault(e); fn(); });
                }

                function showPlan() {
                    if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) {
                        show('<b>Salva zona offline</b><div style="margin-top:6px;">L\'uso offline non \u00e8 ancora attivo. Ricarica la pagina una volta e riprova.</div>');
                        return;
                    }
                    var p = plan(map);
                    var z = p.zmax < MAX_ZOOM ? ' (zoom ridotto a ' + p.zmax + ' per limitare i download)' : '';
                    show('<b>Salva zona offline</b>' +
                        '<div style="margin:6px 0;">Verranno salvati circa <b>' + p.total + '</b> tile di sfondo (~' + p.mb + ' MB) ' +
                        'attorno al centro della mappa, in un\'area di almeno 20 \u00d7 20 km' + z + '.</div>' +
                        '<a href="#" id="oa-go" style="' + btnCss + 'background:#2a5934;color:#fff;">Scarica</a>' +
                        '<a href="#" id="oa-no" style="' + btnCss + 'border:1px solid #999;color:#333;">Annulla</a>');
                    bind('oa-no', function () { panel.style.display = 'none'; });
                    bind('oa-go', function () { start(p); });
                }

                function start(p) {
                    state.cancel = false; state.running = true;
                    show('<b>Salvataggio in corso&hellip;</b><div id="oa-prog" style="margin:6px 0;">0 / ' + p.total + '</div>' +
                        '<div style="height:6px;background:#ddd;border-radius:3px;"><div id="oa-bar" style="height:6px;width:0;background:#2a5934;border-radius:3px;"></div></div>' +
                        '<a href="#" id="oa-stop" style="' + btnCss + 'border:1px solid #999;color:#333;">Interrompi</a>');
                    bind('oa-stop', function () { state.cancel = true; });
                    download(p, function (d, t, f) {
                        var pr = panel.querySelector('#oa-prog'), bar = panel.querySelector('#oa-bar');
                        if (pr) pr.textContent = d + ' / ' + t + (f ? ' (' + f + ' non scaricati)' : '');
                        if (bar) bar.style.width = Math.round(d / t * 100) + '%';
                    }).then(function (r) {
                        state.running = false;
                        var ok = r.done - r.failed;
                        show('<b>' + (r.cancelled ? 'Interrotto' : (r.failed ? 'Completato con errori' : 'Zona salvata \u2713')) + '</b>' +
                            '<div style="margin:6px 0;">' + ok + ' tile salvati' + (r.failed ? ', ' + r.failed + ' non disponibili' : '') +
                            '. Questa zona \u00e8 ora disponibile anche senza rete.</div>' +
                            '<a href="#" id="oa-ok" style="' + btnCss + 'background:#2a5934;color:#fff;">Chiudi</a>');
                        bind('oa-ok', function () { panel.style.display = 'none'; });
                    });
                }

                L.DomEvent.on(btn, 'click', function (e) {
                    L.DomEvent.preventDefault(e);
                    if (panel.style.display === 'block') { if (!state.running) panel.style.display = 'none'; return; }
                    panel.style.display = 'block';
                    if (!state.running) showPlan();
                });
                map.on('click', function () { if (!state.running) panel.style.display = 'none'; });
                return box;
            }
        });
        new Ctl().addTo(map);
    };
    window.__offlineArea = { plan: plan, download: download };
})();
