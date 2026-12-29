// Menu "App" per le mappe Leaflet: installazione come app web (PWA) e stato dell'uso offline.
// Uso: addAppMenuControl(map);
// Il menu non compare se la pagina gira gia' come app installata.
(function () {
    var deferredPrompt = null;

    window.addEventListener('beforeinstallprompt', function (e) {
        e.preventDefault();
        deferredPrompt = e;
    });

    function isInstalledApp() {
        return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
            window.navigator.standalone === true;
    }

    // Chiede al browser di non cancellare i dati offline quando lo spazio scarseggia
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();

    window.addAppMenuControl = function (map) {
        if (isInstalledApp()) return;

        var Ctl = L.Control.extend({
            options: { position: 'topleft' },
            onAdd: function () {
                var box = L.DomUtil.create('div', 'leaflet-control');
                var bar = L.DomUtil.create('div', 'leaflet-bar', box);
                var btn = L.DomUtil.create('a', '', bar);
                btn.href = '#';
                btn.title = "Installa l'app";
                btn.setAttribute('role', 'button');
                btn.setAttribute('aria-label', "Installa l'app");
                btn.innerHTML = '&#128242;';
                btn.style.cssText = 'font-size:18px;line-height:30px;text-align:center;width:30px;height:30px;text-decoration:none;';

                var panel = L.DomUtil.create('div', '', box);
                panel.style.cssText = 'display:none;position:absolute;left:38px;top:0;width:230px;background:#fff;' +
                    'border-radius:5px;box-shadow:0 2px 6px rgba(0,0,0,.35);padding:10px 12px;font:13px/1.4 Arial,sans-serif;color:#222;z-index:1200;';
                panel.innerHTML =
                    '<div style="font-weight:bold;margin-bottom:8px;">App Catasto Grotte Veneto</div>' +
                    '<a href="#" id="app-install" style="display:block;padding:8px;margin-bottom:6px;background:#2a5934;color:#fff;border-radius:4px;text-decoration:none;text-align:center;">Installa come app</a>' +
                    '<div id="app-install-help" style="display:none;margin:0 0 8px;font-size:12px;color:#444;"></div>' +
                    '<div id="app-offline" style="font-size:12px;color:#666;">Preparazione uso offline&hellip;</div>';

                L.DomEvent.disableClickPropagation(box);
                L.DomEvent.disableScrollPropagation(box);

                var status = panel.querySelector('#app-offline');
                function refreshStatus() {
                    if (!('serviceWorker' in navigator)) {
                        status.textContent = 'Questo browser non supporta l\'uso offline.';
                        return;
                    }
                    navigator.serviceWorker.ready.then(function () {
                        status.innerHTML = '&#10003; Pronta per l\'uso offline: mappa, grotte e posizione GPS. Lo sfondo cartografico offline c\'\u00e8 solo per le zone gi\u00e0 visitate.';
                        status.style.color = '#2a5934';
                    });
                }

                L.DomEvent.on(btn, 'click', function (e) {
                    L.DomEvent.preventDefault(e);
                    var open = panel.style.display === 'none';
                    panel.style.display = open ? 'block' : 'none';
                    if (open) refreshStatus();
                });

                var help = panel.querySelector('#app-install-help');
                L.DomEvent.on(panel.querySelector('#app-install'), 'click', function (e) {
                    L.DomEvent.preventDefault(e);
                    if (deferredPrompt) {
                        deferredPrompt.prompt();
                        deferredPrompt = null;
                        panel.style.display = 'none';
                        return;
                    }
                    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
                    help.textContent = ios
                        ? 'Su iPhone/iPad: tocca Condividi e poi "Aggiungi a Home".'
                        : 'Dal menu del browser (tre puntini) scegli "Installa app" o "Aggiungi a schermata Home".';
                    help.style.display = 'block';
                });

                map.on('click', function () { panel.style.display = 'none'; });
                return box;
            }
        });
        new Ctl().addTo(map);
    };
})();
