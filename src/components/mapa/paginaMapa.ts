import type { ConfigTeselas } from '../../utils/mapa';

// Página HTML del mapa de búsqueda (F2.09) que se carga en un WebView: Leaflet (incluido en la
// app, sin CDN) + teselas de OpenStreetMap, sin clave de ningún proveedor. Pinta ZONAS
// aproximadas (círculos de RADIO_ZONA_M o, de lejos, un punto), nunca chinchetas, como la web.
//
// Mensajes (JSON):
//   app → página  window.dl.recibir({ tipo: 'zonas', puntos, encuadre, cerca, encuadrar })
//                 window.dl.recibir({ tipo: 'seleccion', id })
//   página → app  { tipo: 'listo' } · { tipo: 'movido', bbox } (solo movimientos del usuario)
//                 { tipo: 'seleccion', id | null } · { tipo: 'enlace', url } · { tipo: 'error', mensaje }
// Los textos de los anuncios no se pintan en la página (la tarjeta del seleccionado la dibuja la
// app), así que nunca entra HTML con datos de usuarios.
//
// Sin dependencias de React Native: se prueba con `npm test` pasando un Leaflet de mentira.

export type OpcionesPagina = {
  leafletJs: string;
  leafletCss: string;
  teselas: ConfigTeselas;
  radioZonaM: number;
  zoomZonas: number;
  vistaInicial: { centro: [number, number]; zoom: number };
  colores: { relleno: string; borde: string; bordeActivo: string; tu: string };
  // Mapa fijo (detalle del alojamiento, F2.10): sin arrastrar ni pellizcar, para que no se coma el
  // desplazamiento de la pantalla; solo los botones de zoom. Las zonas no se pueden seleccionar.
  estatico?: boolean;
  // Descripción del mapa para lectores de pantalla.
  etiqueta?: string;
};

// JSON seguro dentro de <script>: sin «<» (evita un </script> en la atribución) ni los separadores
// de línea U+2028/2029.
export const jsonEnScript = (valor: unknown): string =>
  JSON.stringify(valor)
    .split('<').join('\\u003c')
    .split(String.fromCharCode(0x2028)).join('\\u2028')
    .split(String.fromCharCode(0x2029)).join('\\u2029');

// Código de la página (ES5, sin plantillas: va dentro de un texto). Usa `C` (la configuración).
const SCRIPT = `
(function () {
  function enviar(m) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(m));
  }
  window.onerror = function (msg) { enviar({ tipo: 'error', mensaje: String(msg) }); };

  // Enlaces (atribución de OSM): los abre la app en el navegador, nunca dentro del mapa.
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a') : null;
    if (!a) return;
    e.preventDefault();
    if (/^https:\\/\\//.test(a.href)) enviar({ tipo: 'enlace', url: a.href });
  }, true);

  var fijo = Boolean(C.estatico);
  var mapa = L.map('mapa', {
    zoomControl: false,
    worldCopyJump: true,
    dragging: !fijo,
    touchZoom: !fijo,
    doubleClickZoom: !fijo,
    boxZoom: !fijo,
    keyboard: !fijo,
    preferCanvas: true,
    renderer: L.canvas({ tolerance: 12 })
  });
  L.control.zoom({ position: 'topright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(mapa);
  mapa.attributionControl.setPrefix(false);
  L.tileLayer(C.teselas.url, { attribution: C.teselas.atribucion, maxZoom: C.teselas.maxZoom }).addTo(mapa);

  // Los movimientos hechos por código (encuadres, cambios de tamaño) no son del usuario: sin
  // animación, Leaflet lanza moveend en el acto y se sabe que no hay que avisar.
  var programado = false;
  function porCodigo(fn) {
    programado = true;
    try { fn(); } finally { programado = false; }
  }
  porCodigo(function () { mapa.setView(C.vista.centro, C.vista.zoom, { animate: false }); });

  var visto = '';
  function bboxVisible() {
    var b = mapa.getBounds();
    var o = b.getWest(), s = b.getSouth(), e = b.getEast(), n = b.getNorth();
    if (!(n > s)) return null;
    var norm = function (x) { return ((((x + 180) % 360) + 360) % 360) - 180; };
    var r = function (x) { return Number(x.toFixed(5)); };
    if (e - o >= 360) { o = -180; e = 180; } else { o = norm(o); e = norm(e); if (e === -180) e = 180; }
    if (o === e) return null;
    return [r(o), r(Math.max(-90, s)), r(e), r(Math.min(90, n))].join(',');
  }
  mapa.on('moveend', function () {
    var bbox = bboxVisible();
    visto = bbox || '';
    if (!programado && bbox) enviar({ tipo: 'movido', bbox: bbox });
  });
  mapa.on('click', function () { if (!fijo) seleccionar(null, true); });
  window.addEventListener('resize', function () {
    porCodigo(function () { mapa.invalidateSize({ pan: false }); });
    if (pendiente) encuadrar(ultimo, true);
  });

  var capa = L.layerGroup().addTo(mapa);
  var tu = null;
  var zonas = {};
  var puntos = [];
  var seleccionado = null;
  var cerca = null;
  var estilo = { color: C.colores.borde, weight: 2, fillColor: C.colores.relleno, fillOpacity: 0.35 };
  var estiloActivo = { color: C.colores.bordeActivo, weight: 3, fillColor: C.colores.relleno, fillOpacity: 0.7 };

  function estilar() {
    Object.keys(zonas).forEach(function (id) {
      var z = zonas[id];
      var activo = id === seleccionado;
      z.setStyle(activo ? estiloActivo : estilo);
      if (!(z instanceof L.Circle)) z.setRadius(activo ? 12 : 9);
      if (activo) z.bringToFront();
    });
  }

  function seleccionar(id, avisar) {
    seleccionado = id;
    estilar();
    if (avisar) enviar({ tipo: 'seleccion', id: id });
  }

  // De cerca, círculos de RADIO_ZONA_M; de lejos, un punto de tamaño fijo (también zona).
  var deCerca = null;
  function pintar(forzar) {
    var ahora = mapa.getZoom() >= C.zoomZonas;
    if (ahora === deCerca && !forzar) return;
    deCerca = ahora;
    capa.clearLayers();
    zonas = {};
    puntos.forEach(function (p) {
      var z = deCerca ? L.circle([p.lat, p.lng], { radius: C.radioZonaM, interactive: !fijo })
        : L.circleMarker([p.lat, p.lng], { interactive: !fijo });
      if (!fijo) z.on('click', function (e) {
        L.DomEvent.stopPropagation(e);
        seleccionar(p.id, true);
      });
      z.addTo(capa);
      zonas[p.id] = z;
    });
    estilar();
  }
  mapa.on('zoomend', function () { pintar(false); });

  // Encuadre de una búsqueda nueva: el rectángulo buscado, los resultados, el punto de «cerca
  // de mí» o la vista inicial. Con el WebView sin tamaño todavía, se deja pendiente.
  var pendiente = false;
  var ultimo = null;
  function encuadrar(m, forzar) {
    ultimo = m;
    var tam = mapa.getSize();
    if (!tam.x || !tam.y) { pendiente = true; return; }
    pendiente = false;
    if (!forzar && m.encuadre && m.encuadre === visto) return;
    porCodigo(function () {
      if (m.encuadre) {
        var b = m.encuadre.split(',').map(Number);
        var este = b[2] < b[0] ? b[2] + 360 : b[2];
        mapa.fitBounds([[b[1], b[0]], [b[3], este]], { animate: false });
      } else if (m.puntos.length) {
        var lats = m.puntos.map(function (p) { return p.lat; });
        var lngs = m.puntos.map(function (p) { return p.lng; });
        if (m.cerca) { lats.push(m.cerca.lat); lngs.push(m.cerca.lng); }
        mapa.fitBounds([[Math.min.apply(null, lats), Math.min.apply(null, lngs)], [Math.max.apply(null, lats), Math.max.apply(null, lngs)]],
          { animate: false, padding: [40, 40], maxZoom: 14 });
      } else if (m.cerca) {
        mapa.setView([m.cerca.lat, m.cerca.lng], 12, { animate: false });
      } else {
        mapa.setView(C.vista.centro, C.vista.zoom, { animate: false });
      }
    });
  }

  window.dl = {
    recibir: function (m) {
      if (!m) return;
      if (m.tipo === 'zonas') {
        puntos = m.puntos || [];
        cerca = m.cerca || null;
        if (tu) { tu.remove(); tu = null; }
        if (cerca) {
          tu = L.circleMarker([cerca.lat, cerca.lng], {
            radius: 7, color: '#FFFFFF', weight: 3, fillColor: C.colores.tu, fillOpacity: 1, interactive: false
          }).addTo(mapa);
        }
        if (seleccionado && !puntos.some(function (p) { return p.id === seleccionado; })) seleccionado = null;
        if (m.encuadrar) encuadrar(m, false);
        pintar(true);
      } else if (m.tipo === 'seleccion') {
        seleccionar(m.id || null, false);
      }
    }
  };
  enviar({ tipo: 'listo' });
})();
`;

export function paginaMapa(o: OpcionesPagina): string {
  const config = {
    teselas: o.teselas,
    radioZonaM: o.radioZonaM,
    zoomZonas: o.zoomZonas,
    vista: o.vistaInicial,
    colores: o.colores,
    estatico: Boolean(o.estatico),
  };
  const etiqueta = (o.etiqueta || 'Mapa de los alojamientos encontrados (zonas aproximadas)')
    .replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>${o.leafletCss.replace(/<\/style/gi, '<\\/style')}</style>
<style>
html, body, #mapa { margin: 0; padding: 0; width: 100%; height: 100%; background: #E8EBE4; }
.leaflet-control-attribution { font-size: 11px; }
.leaflet-touch .leaflet-bar a { width: 36px; height: 36px; line-height: 36px; }
</style>
</head>
<body>
<div id="mapa" role="region" aria-label="${etiqueta}"></div>
<script>${o.leafletJs.replace(/<\/script/gi, '<\\/script')}</script>
<script>var C = ${jsonEnScript(config)};${SCRIPT}</script>
</body>
</html>`;
}
