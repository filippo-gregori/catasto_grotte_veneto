// Menu "App" per le mappe Leaflet: installazione come app web (PWA) e download dell'APK Android.
// Uso: addAppMenuControl(map);
// Il menu non compare se la pagina gira gia' come app (APK o PWA installata).
(function () {
    var APK_URL = 'download/CatastoGrotteVeneto.apk';
    var deferredPrompt = null;

    window.addEventListener('beforeinstallprompt', function (e) {
        e.preventDefault();
        deferredPrompt = e;
    });

    function isInstalledApp() {
        return location.hostname === 'appassets.androidplatform.net' ||
            (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
            window.navigator.standalone === true;
    }

    window.addAppMenuControl = function (map) {
        if (isInstalledApp()) return;

        var Ctl = L.Control.extend({
            options: { position: 'topleft' },
            onAdd: function () {
                var box = L.DomUtil.create('div', 'leaflet-control');
                var bar = L.DomUtil.create('div', 'leaflet-bar', box);
                var btn = L.DomUtil.create('a', '', bar);
                btn.href = '#';
                btn.title = "Scarica o installa l'app";
                btn.setAttribute('role', 'button');
                btn.setAttribute('aria-label', "Scarica o installa l'app");
                btn.innerHTML = '&#128242;';
                btn.style.cssText = 'font-size:18px;line-height:30px;text-align:center;width:30px;height:30px;text-decoration:none;';

                var panel = L.DomUtil.create('div', '', box);
                panel.style.cssText = 'display:none;position:absolute;left:38px;top:0;width:230px;background:#fff;' +
                    'border-radius:5px;box-shadow:0 2px 6px rgba(0,0,0,.35);padding:10px 12px;font:13px/1.4 Arial,sans-serif;color:#222;z-index:1200;';
                panel.innerHTML =
                    '<div style="font-weight:bold;margin-bottom:8px;">App Catasto Grotte Veneto</div>' +
                    '<a href="#" id="app-install" style="display:block;padding:8px;margin-bottom:6px;background:#2a5934;color:#fff;border-radius:4px;text-decoration:none;text-align:center;">Installa come app (web)</a>' +
                    '<div id="app-install-help" style="display:none;margin:0 0 8px;font-size:12px;color:#444;"></div>' +
                    '<a href="' + APK_URL + '" download id="app-apk" style="display:block;padding:8px;background:#fff;color:#2a5934;border:1px solid #2a5934;border-radius:4px;text-decoration:none;text-align:center;">Scarica APK Android (~6 MB)</a>' +
                    '<div style="margin-top:8px;font-size:11px;color:#666;">Entrambe funzionano anche offline. Per l\'APK serve consentire l\'installazione da fonti sconosciute.</div>';

                L.DomEvent.disableClickPropagation(box);
                L.DomEvent.disableScrollPropagation(box);

                L.DomEvent.on(btn, 'click', function (e) {
                    L.DomEvent.preventDefault(e);
                    panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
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
