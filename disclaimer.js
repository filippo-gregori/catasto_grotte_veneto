// Licenza e disclaimer dei dati del Catasto Grotte del Veneto.
// Testo tratto da https://www.catastogrotteveneto.it/Geoportale
// Nelle pagine delle mappe (script con data-gate) mostra una schermata da accettare prima dell'uso dei dati;
// l'accettazione resta salvata su questo dispositivo. Nella pagina dei credits il testo e' solo consultabile.
(function () {
    var gate = document.currentScript && document.currentScript.hasAttribute('data-gate');
    var KEY = 'catasto-disclaimer-accettato-v1';          // cambiare il numero per richiedere una nuova accettazione

    var HTML =
        '<h3>Licenza</h3>' +
        '<p>I dati geografici e accessori relativi alle cavit\u00E0 carsiche del Veneto sono rilasciati con la licenza IODL v2.0 ' +
        '(Italia Open Data License v.2, <a href="https://www.dati.gov.it/content/italian-open-data-license-v20" target="_blank" rel="noopener">https://www.dati.gov.it/content/italian-open-data-license-v20</a>).</p>' +
        '<p>Con questa licenza sei libero di:</p>' +
        '<ul>' +
        '<li>riprodurre, distribuire al pubblico, concedere in locazione, presentare e dimostrare in pubblico, comunicare al pubblico, mettere a disposizione del pubblico inclusa, trasmettere e ritrasmettere in qualunque modo, eseguire, recitare, rappresentare, includere in opere collettive e/o composte pubblicare, estrarre e reimpiegare le Informazioni;</li>' +
        '<li>creare un Lavoro derivato ed esercitare sul Lavoro derivato i diritti di cui al punto precedente, per esempio attraverso la combinazione con altre informazioni (mashup).</li>' +
        '</ul>' +
        '<p>A condizione di:</p>' +
        '<ul>' +
        '<li>indicare la fonte delle Informazioni e il nome del Licenziante, includendo, se possibile, una copia di questa licenza o un collegamento (link) ad essa.</li>' +
        '<li>non riutilizzare le Informazioni in un modo che suggerisca che abbiano carattere di ufficialit\u00E0 o che il Licenziante approvi l\u2019uso che fai delle Informazioni;</li>' +
        '<li>prendere ogni misura ragionevole affinch\u00E9 gli usi innanzi consentiti non traggano in inganno altri soggetti e le Informazioni medesime non vengano travisate.</li>' +
        '</ul>' +
        '<h3>Approssimazione dei dati</h3>' +
        '<p>Le coordinate di localizzazione della cavit\u00E0 hanno un\u2019accuratezza variabile. I dati acquisiti con GPS hanno un\u2019accuratezza di posizionamento buona, solitamente migliore di 15 m. In questo caso la cavit\u00E0, oltre al numero catastale, \u00E8 individuata anche dal numero della placchetta metallica GPS 0000 affissa all\u2019ingresso.</p>' +
        '<p>I dati di posizionamento storici non GPS, invece, sono molto meno accurati a causa delle tecniche utilizzate: coordinate ottenute dalla lettura delle carte topografiche, da traguardi con bussola, dall\u2019uso dell\u2019altimetro, ecc.. Un\u2019analisi a campione su 1369 cavit\u00E0 non riposizionate, ha consentito di appurare che lo scostamento orizzontale minimo \u00E8 1 m, mentre quello massimo di 56383m, con un valore medio di 447 m ed una mediana di 66 m (deviazione standard 2706.64). Il valore di scostamento pi\u00F9 diffuso \u00E8 34 m. Il 25% dei dati \u00E8 entro i 32 m ed il 75% entro i 144 m.</p>' +
        '<p>L\u2019analisi relativa all\u2019errore di quota ha evidenziato un valore minimo di 0 m ed uno scostamento massimo di 1806 m. La media dell\u2019errore verticale \u00E8 di 33.8 m, mentre la mediana \u00E8 di 11 m (deviazione standard 131.64 m). Il 25% dei dati ha un errore di soli 4 m, mentre il 75% \u00E8 entro i 25 m di errore verticale.</p>' +
        '<p>Pertanto, le coordinate delle cavit\u00E0 carsiche acquisite senza metodi di posizionamento satellitare vanno prese solamente come indicative e vanno sempre verificate con un GPS.</p>' +
        '<p>Il Catasto delle Grotte del Veneto e la Federazione Speleologica Veneta declinano la responsabilit\u00E0 per un uso improprio di questi dati e invitano sempre ad una verifica sul terreno della localizzazione delle cavit\u00E0 carsiche a catasto.</p>';

    window.CATASTO_DISCLAIMER_HTML = HTML;

    // Attribuzione dei dati nel riquadro in basso a destra della mappa (richiesta dalla licenza)
    window.addDataAttribution = function (map) {
        map.attributionControl.addAttribution(
            'Dati: <a href="credits.html">Catasto Grotte Veneto &middot; FSV</a> (IODL v2.0)');
    };

    function accettato() {
        try { return !!localStorage.getItem(KEY); } catch (e) { return false; }
    }

    function mostra() {
        var ov = document.createElement('div');
        ov.setAttribute('role', 'dialog');
        ov.setAttribute('aria-modal', 'true');
        ov.setAttribute('aria-label', 'Licenza e disclaimer dei dati');
        ov.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(20,30,22,.82);display:flex;align-items:center;justify-content:center;padding:10px;box-sizing:border-box;';
        ov.innerHTML =
            '<div style="background:#fff;color:#222;max-width:680px;width:100%;max-height:100%;display:flex;flex-direction:column;border-radius:10px;overflow:hidden;font:14px/1.5 Arial,sans-serif;box-shadow:0 4px 24px rgba(0,0,0,.5);">' +
              '<div style="padding:14px 18px 10px;border-bottom:1px solid #ddd;">' +
                '<div style="font-weight:bold;font-size:16px;color:#2a5934;">IMPORTANTE: LEGGERE PRIMA DI ACCEDERE AI DATI</div>' +
                '<div style="font-size:12px;color:#666;">IMPORTANT: READ BEFORE ACCESSING THE DATA &middot; Catasto Grotte &ndash; Geoportale WISH</div>' +
              '</div>' +
              '<div class="disclaimer-testo" style="padding:4px 18px 10px;overflow-y:auto;-webkit-overflow-scrolling:touch;">' + HTML + '</div>' +
              '<div style="padding:12px 18px;border-top:1px solid #ddd;display:flex;gap:10px;flex-wrap:wrap;">' +
                '<button id="disclaimer-ok" style="flex:1 1 200px;padding:12px;font-size:15px;font-weight:bold;color:#fff;background:#2a5934;border:0;border-radius:6px;cursor:pointer;">Ho letto e accetto</button>' +
                '<a href="https://www.catastogrotteveneto.it/" style="flex:0 1 auto;padding:12px;font-size:14px;color:#666;text-align:center;align-self:center;">Non accetto</a>' +
              '</div>' +
            '</div>';
        var st = document.createElement('style');
        st.textContent = '.disclaimer-testo h3{font-size:14px;color:#2a5934;margin:14px 0 4px;text-transform:uppercase}' +
            '.disclaimer-testo p,.disclaimer-testo ul{margin:6px 0}.disclaimer-testo ul{padding-left:20px}.disclaimer-testo a{color:#2c5aa0;word-break:break-all}';
        document.head.appendChild(st);
        document.body.appendChild(ov);
        document.getElementById('disclaimer-ok').addEventListener('click', function () {
            try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {}
            ov.parentNode.removeChild(ov);
        });
    }

    if (gate && !accettato()) {
        if (document.body) mostra(); else document.addEventListener('DOMContentLoaded', mostra);
    }
})();
