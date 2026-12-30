// Ricerca grotte per le mappe Leaflet del catasto, con tolleranza ai refusi.
// Uso: addCaveSearchControl(map, markerClusterGroup, [{marker: <L.Marker>, p: <properties>}, ...]);
// Campi cercati: nome della cavita' (parole simili almeno al 75%: 1 - distanza / lunghezza; uno scambio di due lettere conta come 1 errore),
// numero di catasto e numero delle placchette GPS (numeri: uguali o iniziali, mai approssimati).
(function () {
    var SOGLIA = 0.75;       // somiglianza minima tra parole del nome
    var BLOCCO = 50;         // righe mostrate per volta nella lista

    function norm(s) {
        return String(s == null ? '' : s).toLowerCase()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, ' ').trim();
    }

    function soloCifre(s) { return /^[0-9]+$/.test(s); }
    function senzaZeri(s) { return s.replace(/^0+(?=.)/, ''); }

    // Distanza di Damerau-Levenshtein (inserimento, cancellazione, sostituzione, scambio di due lettere
    // adiacenti = 1 errore). Se supera max restituisce max + 1.
    function lev(a, b, max) {
        var la = a.length, lb = b.length, i, j;
        if (Math.abs(la - lb) > max) return max + 1;
        var d = [];
        for (i = 0; i <= la; i++) { d[i] = new Array(lb + 1); d[i][0] = i; }
        for (j = 0; j <= lb; j++) d[0][j] = j;
        for (i = 1; i <= la; i++) {
            for (j = 1; j <= lb; j++) {
                var c = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
                var v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
                if (i > 1 && j > 1 && a.charCodeAt(i - 1) === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === b.charCodeAt(j - 1)) {
                    v = Math.min(v, d[i - 2][j - 2] + 1);
                }
                d[i][j] = v;
            }
        }
        return Math.min(d[la][lb], max + 1);
    }

    function simile(a, b) {
        var maxLen = Math.max(a.length, b.length);
        var maxDist = Math.floor((1 - SOGLIA) * maxLen + 1e-9);
        var d = lev(a, b, maxDist);
        return d <= maxDist ? 1 - d / maxLen : 0;
    }

    // Somiglianza (0..1) tra la parola cercata q e la parola w della grotta
    function simParola(q, w) {
        if (q === w) return 1;
        if (soloCifre(q)) {                       // numeri: uguali o iniziali, mai approssimati
            if (!soloCifre(w)) return 0;
            if (q.length > 1 && q.charAt(0) === '0') {        // "0001": numero di catasto scritto per intero
                return w === q ? 1 : (w.indexOf(q) === 0 ? 0.85 : 0);
            }
            var a = senzaZeri(w);
            return a === q ? 1 : (a.indexOf(q) === 0 ? 0.8 : 0);
        }
        if (soloCifre(w)) return 0;
        if (w.indexOf(q) === 0) return q.length >= 2 ? 0.98 : 0.8;      // sto ancora scrivendo la parola
        if (q.length >= 3 && w.indexOf(q) > 0) return 0.85;             // contenuta nella parola
        return simile(q, w);
    }

    var PROVINCE = { v: 1, vr: 1, vi: 1, bl: 1, tv: 1, pd: 1, ro: 1, ve: 1 };   // sigle nel numero di catasto "0001 V VR"

    function numeri(testo) {
        return (String(testo == null ? '' : testo).match(/[0-9]+/g) || []);
    }

    function costruisciIndice(items) {
        return items.map(function (it) {
            var p = it.p;
            var nome = norm(p['Nome della']);
            var parole = nome ? nome.split(' ') : [];
            var codici = numeri(String(p['Numero Cat'] || '').split(' ')[0]);            // solo il numero, non la sigla
            ['Placchetta', 'Placchet_1', 'Placchet_2', 'Placchet_3', 'Placchet_4', 'Placchet_5'].forEach(function (k) {
                codici = codici.concat(numeri(p[k]));
            });
            return { it: it, parole: parole.concat(codici), nome: nome };
        });
    }

    function cerca(indice, testo) {
        var tokens = norm(testo).split(' ').filter(Boolean);
        var conNumero = tokens.some(soloCifre);
        tokens = tokens.filter(function (t) {                  // "GPS 0001", "0001 V VR": parole di contorno
            return t !== 'gps' && !(conNumero && PROVINCE[t]);
        });
        if (!tokens.length) return [];
        var out = [];
        indice.forEach(function (e) {
            var somma = 0;
            for (var i = 0; i < tokens.length; i++) {
                var best = 0;
                for (var k = 0; k < e.parole.length; k++) {
                    var s = simParola(tokens[i], e.parole[k]);
                    if (s > best) best = s;
                    if (best >= 0.98) break;
                }
                if (best <= 0) return;           // ogni parola cercata deve trovare corrispondenza
                somma += best;
            }
            var punteggio = somma / tokens.length;
            if (e.nome && e.nome.indexOf(tokens.join(' ')) === 0) punteggio += 0.05;
            out.push({ e: e, s: punteggio });
        });
        out.sort(function (a, b) { return b.s - a.s || a.e.nome.length - b.e.nome.length; });
        return out;
    }

    window.cavesearchCerca = function (items, testo) {          // per i test
        return cerca(costruisciIndice(items), testo).map(function (r) { return r.e.it; });
    };

    window.addCaveSearchControl = function (map, cluster, items) {
        var indice = null;                       // costruito alla prima apertura

        var Ctl = L.Control.extend({
            options: { position: 'topleft' },
            onAdd: function () {
                var box = L.DomUtil.create('div', 'leaflet-control');
                var bar = L.DomUtil.create('div', 'leaflet-bar', box);
                var btn = L.DomUtil.create('a', '', bar);
                btn.href = '#';
                btn.title = 'Cerca una grotta';
                btn.setAttribute('role', 'button');
                btn.setAttribute('aria-label', 'Cerca una grotta');
                btn.innerHTML = '&#128269;';
                btn.style.cssText = 'font-size:16px;line-height:30px;text-align:center;width:30px;height:30px;text-decoration:none;';

                var panel = L.DomUtil.create('div', '', box);
                panel.style.cssText = 'display:none;position:absolute;left:38px;top:0;width:min(290px,calc(100vw - 70px));' +
                    'background:#fff;border-radius:5px;box-shadow:0 2px 6px rgba(0,0,0,.35);padding:8px;' +
                    'font:13px/1.35 Arial,sans-serif;color:#222;z-index:1200;';
                var input = document.createElement('input');
                input.type = 'search';
                input.placeholder = 'Nome, n. catasto o placchetta GPS\u2026';
                input.setAttribute('autocomplete', 'off');
                input.setAttribute('autocorrect', 'off');
                input.setAttribute('autocapitalize', 'off');
                input.setAttribute('aria-label', 'Cerca una grotta');
                input.style.cssText = 'width:100%;box-sizing:border-box;padding:7px 8px;font-size:16px;border:1px solid #bbb;border-radius:4px;';
                var lista = document.createElement('div');
                lista.style.cssText = 'margin-top:6px;max-height:calc(100vh - 300px);min-height:0;overflow-y:auto;';
                var aiuto = document.createElement('div');
                aiuto.style.cssText = 'margin-top:6px;font-size:11px;color:#666;';
                aiuto.textContent = 'Nome anche con errori di scrittura (somiglianza almeno ' + Math.round(SOGLIA * 100) + '%), numero di catasto o placchetta GPS.';
                var barra = document.createElement('div');            // visibile quando la mappa e' filtrata
                barra.style.cssText = 'display:none;margin-top:6px;padding:7px 8px;background:#e8f2ea;border-radius:4px;font-size:12px;color:#1d4126;';
                var barraTesto = document.createElement('div');
                var barraBtn = document.createElement('div');
                barraBtn.textContent = 'Mostra di nuovo tutte le grotte';
                barraBtn.style.cssText = 'margin-top:6px;padding:7px 6px;text-align:center;color:#fff;background:#2a5934;border-radius:4px;cursor:pointer;font-size:13px;';
                barra.appendChild(barraTesto);
                barra.appendChild(barraBtn);
                panel.appendChild(input);
                panel.appendChild(barra);
                panel.appendChild(lista);
                panel.appendChild(aiuto);

                L.DomEvent.disableClickPropagation(box);
                L.DomEvent.disableScrollPropagation(box);

                var risultati = [];
                var filtro = 0;                                           // numero di grotte mostrate se la mappa e' filtrata
                var tutti = items.map(function (it) { return it.marker; });
                function chiudi() { panel.style.display = 'none'; input.blur(); }

                function aggiornaStato() {
                    btn.style.background = filtro ? '#2a5934' : '';
                    btn.style.color = filtro ? '#fff' : '';
                    barra.style.display = filtro ? 'block' : 'none';
                    barraTesto.textContent = 'Sulla mappa: solo ' + filtro.toLocaleString('it-IT') + (filtro === 1 ? ' grotta' : ' grotte') + ' della ricerca.';
                }

                function applicaFiltro() {
                    var trovati = risultati.map(function (r) { return r.e.it.marker; });
                    cluster.clearLayers();
                    cluster.addLayers(trovati);
                    filtro = trovati.length;
                    aggiornaStato();
                    chiudi();
                    var b = cluster.getBounds();
                    if (b.isValid()) map.fitBounds(b.pad(0.1), { maxZoom: 15 });
                }

                function togliFiltro() {
                    cluster.clearLayers();
                    cluster.addLayers(tutti);
                    filtro = 0;
                    aggiornaStato();
                }
                L.DomEvent.on(barraBtn, 'click', function (e) { L.DomEvent.stop(e); togliFiltro(); });

                function vai(it) {
                    if (filtro && !cluster.hasLayer(it.marker)) togliFiltro();
                    chiudi();
                    var ll = it.marker.getLatLng();
                    map.setView(ll, Math.max(map.getZoom(), 15), { animate: false });
                    cluster.zoomToShowLayer(it.marker, function () { it.marker.openPopup(); });
                }

                function mostra() {
                    lista.innerHTML = '';
                    var q = input.value.trim();
                    if (!q) { aiuto.style.display = ''; return; }
                    if (!indice) indice = costruisciIndice(items);
                    risultati = cerca(indice, q);
                    aiuto.style.display = risultati.length ? 'none' : '';
                    if (!risultati.length) { aiuto.textContent = 'Nessuna grotta trovata.'; return; }
                    var conteggio = document.createElement('div');
                    conteggio.style.cssText = 'font-size:12px;color:#2a5934;font-weight:bold;padding:2px 6px;';
                    conteggio.textContent = risultati.length === 1 ? '1 grotta trovata' : risultati.length.toLocaleString('it-IT') + ' grotte trovate';
                    lista.appendChild(conteggio);
                    var sulMappa = document.createElement('div');
                    sulMappa.textContent = 'Mostra ' + (risultati.length === 1 ? 'questa grotta' : 'tutte queste grotte') + ' sulla mappa';
                    sulMappa.style.cssText = 'margin:4px 0 6px;padding:8px 6px;text-align:center;color:#2a5934;border:1px solid #2a5934;border-radius:4px;cursor:pointer;font-size:13px;';
                    L.DomEvent.on(sulMappa, 'click', function (e) { L.DomEvent.stop(e); applicaFiltro(); });
                    lista.appendChild(sulMappa);
                    var altre = document.createElement('div');
                    altre.style.cssText = 'padding:9px 6px;text-align:center;color:#fff;background:#2a5934;border-radius:4px;margin-top:6px;cursor:pointer;';
                    var mostrate = 0;

                    function aggiungiBlocco() {
                        risultati.slice(mostrate, mostrate + BLOCCO).forEach(function (r) {
                            var p = r.e.it.p;
                            var riga = document.createElement('div');
                            riga.style.cssText = 'padding:7px 6px;border-top:1px solid #eee;cursor:pointer;';
                            var t = document.createElement('div');
                            t.style.fontWeight = 'bold';
                            t.textContent = p['Nome della'] || 'Senza nome';
                            var d = document.createElement('div');
                            d.style.cssText = 'font-size:12px;color:#555;';
                            var plac = [p['Placchetta'], p['Placchet_1'], p['Placchet_2'], p['Placchet_3'], p['Placchet_4'], p['Placchet_5']].filter(Boolean).join(', ');
                            d.textContent = [p['Numero Cat'], plac, p['Comune']].filter(Boolean).join(' \u00B7 ');
                            riga.appendChild(t);
                            riga.appendChild(d);
                            L.DomEvent.on(riga, 'click', function (e) { L.DomEvent.stop(e); vai(r.e.it); });
                            lista.insertBefore(riga, altre.parentNode ? altre : null);
                        });
                        mostrate = Math.min(mostrate + BLOCCO, risultati.length);
                        var restanti = risultati.length - mostrate;
                        if (restanti > 0) {
                            altre.textContent = 'Mostra altre ' + Math.min(BLOCCO, restanti) + ' (restano ' + restanti.toLocaleString('it-IT') + ')';
                            if (!altre.parentNode) lista.appendChild(altre);
                        } else if (altre.parentNode) {
                            altre.parentNode.removeChild(altre);
                        }
                    }
                    L.DomEvent.on(altre, 'click', function (e) { L.DomEvent.stop(e); aggiungiBlocco(); });
                    aggiungiBlocco();
                }

                var timer = null;
                input.addEventListener('input', function () {
                    aiuto.textContent = 'Nome anche con errori di scrittura (somiglianza almeno ' + Math.round(SOGLIA * 100) + '%), numero di catasto o placchetta GPS.';
                    clearTimeout(timer);
                    timer = setTimeout(mostra, 120);
                });
                input.addEventListener('keydown', function (e) {
                    if (e.key === 'Enter') { clearTimeout(timer); mostra(); if (risultati.length) vai(risultati[0].e.it); }
                    else if (e.key === 'Escape') chiudi();
                });

                L.DomEvent.on(btn, 'click', function (e) {
                    L.DomEvent.stop(e);
                    if (panel.style.display === 'block') { chiudi(); return; }
                    panel.style.display = 'block';
                    input.focus();
                });
                return box;
            }
        });
        new Ctl().addTo(map);
    };
})();
