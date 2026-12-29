// Pulsante "La mia posizione" per mappe Leaflet.
// Uso: addGeolocateControl(map);  (richiede HTTPS e il permesso di posizione del browser)
function addGeolocateControl(map) {
    var layer = L.layerGroup().addTo(map);
    var active = false;
    var firstFix = true;
    var button;

    function stop() {
        map.stopLocate();
        layer.clearLayers();
        active = false;
        button.style.background = '';
        button.style.color = '';
    }

    function start() {
        if (!navigator.geolocation) {
            alert('Questo dispositivo non supporta la geolocalizzazione.');
            return;
        }
        firstFix = true;
        active = true;
        button.style.background = '#0a4fa3';
        button.style.color = '#fff';
        map.locate({ watch: true, enableHighAccuracy: true, setView: false, maximumAge: 10000 });
    }

    map.on('locationfound', function(e) {
        layer.clearLayers();
        var acc = Math.round(e.accuracy);
        L.circle(e.latlng, { radius: e.accuracy, color: '#0a4fa3', weight: 1, fillOpacity: 0.12 }).addTo(layer);
        var popup = '<b>La tua posizione</b><br>' + e.latlng.lat.toFixed(5) + '°N ' + e.latlng.lng.toFixed(5) + '°E' +
            '<br>Precisione: ±' + acc + ' m' +
            (e.altitude != null ? '<br>Quota GPS: ' + Math.round(e.altitude) + ' m' : '');
        var marker = L.circleMarker(e.latlng, {
            radius: 8, color: '#fff', weight: 2, fillColor: '#0a4fa3', fillOpacity: 1
        }).addTo(layer).bindPopup(popup);
        if (firstFix) {
            firstFix = false;
            map.setView(e.latlng, Math.max(map.getZoom(), 15));
        }
    });

    map.on('locationerror', function(e) {
        stop();
        alert(e.code === 1
            ? 'Permesso di posizione negato. Abilitalo nelle impostazioni del browser per questo sito.'
            : 'Impossibile determinare la posizione. Riprova all\'aperto o con il GPS attivo.');
    });

    var ctl = L.control({ position: 'topleft' });
    ctl.onAdd = function() {
        var box = L.DomUtil.create('div', 'leaflet-bar leaflet-control');
        button = L.DomUtil.create('a', '', box);
        button.href = '#';
        button.title = 'La mia posizione';
        button.setAttribute('role', 'button');
        button.setAttribute('aria-label', 'La mia posizione');
        button.style.cssText = 'font-size:20px;line-height:30px;text-align:center;cursor:pointer;';
        button.innerHTML = '&#9678;';
        L.DomEvent.disableClickPropagation(box);
        L.DomEvent.on(button, 'click', function(ev) {
            L.DomEvent.preventDefault(ev);
            active ? stop() : start();
        });
        return box;
    };
    ctl.addTo(map);
}
