import { idiomaActual, t } from '../../i18n';
import type { ConfigTeselas } from '../../utils/mapa';

// Página HTML del mapa de búsqueda (F2.09) que se carga en un WebView: Leaflet (incluido en la
// app, sin CDN) + teselas de OpenStreetMap, sin clave de ningún proveedor. Pinta ZONAS
// aproximadas (círculos de RADIO_ZONA_M o, de lejos, un punto), nunca chinchetas, como la web.
//
// Mensajes (JSON):
//   app → página  window.dl.recibir({ tipo: 'zonas', puntos, encuadre, cerca, encuadrar, sede? })
//                 window.dl.recibir({ tipo: 'seleccion', id })
//                 window.dl.recibir({ tipo: 'ubicacion', punto, zona })   (modo chincheta, F2.12)
//   página → app  { tipo: 'listo' } · { tipo: 'movido', bbox } (solo movimientos del usuario)
//                 { tipo: 'seleccion', id | null } · { tipo: 'enlace', url } · { tipo: 'error', mensaje }
//                 { tipo: 'punto', lat, lng }   (modo chincheta: chincheta soltada o toque en el mapa)
// Modo chincheta (F2.12, «Mis alojamientos»): la posición EXACTA del alojamiento, que solo ve su
// anfitrión, con una chincheta arrastrable, y la zona pública guardada como círculo discontinuo.
// Modo exactos (F4.09, eventos): la sede de un evento es pública y real, así que cada resultado
// es un punto en su sitio a cualquier zoom (sin círculos de zona aproximada).
// Sede (F4.10, detalle del evento): `sede` en el mensaje 'zonas' pinta una chincheta fija (no se
// puede tocar) en la sede del evento, que es pública, junto a las zonas aproximadas de los
// alojamientos cercanos; entra en el encuadre como un punto más.
// Los textos de los anuncios no se pintan en la página (la tarjeta del seleccionado la dibuja la
// app), así que nunca entra HTML con datos de usuarios. Los textos propios del mapa (botones de
// zoom, chinchetas) llegan ya traducidos en `C.textos` (F9.11).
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
  // Modo chincheta (F2.12): mensajes 'ubicacion' y 'punto' en vez de zonas y selección.
  chincheta?: boolean;
  zoomChincheta?: number;
  // Puntos exactos (F4.09, sede de los eventos) en lugar de zonas aproximadas.
  exactos?: boolean;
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
(function () { // i18n-ignorar (código de la página; sus textos visibles van en C.textos)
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
  var conChincheta = Boolean(C.chincheta);
  function normLng(x) { return ((((x + 180) % 360) + 360) % 360) - 180; }
  function r6(x) { return Number(x.toFixed(6)); }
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
  L.control.zoom({ position: 'topright', zoomInTitle: C.textos.acercar, zoomOutTitle: C.textos.alejar }).addTo(mapa);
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
    var r = function (x) { return Number(x.toFixed(5)); };
    if (e - o >= 360) { o = -180; e = 180; } else { o = normLng(o); e = normLng(e); if (e === -180) e = 180; }
    if (o === e) return null;
    return [r(o), r(Math.max(-90, s)), r(e), r(Math.min(90, n))].join(',');
  }
  mapa.on('moveend', function () {
    var bbox = bboxVisible();
    visto = bbox || '';
    if (!programado && bbox) enviar({ tipo: 'movido', bbox: bbox });
  });
  mapa.on('click', function (e) {
    if (fijo) return;
    if (conChincheta) enviarPunto(e.latlng);
    else seleccionar(null, true);
  });
  window.addEventListener('resize', function () {
    // Con la chincheta se mantiene el centro (el teclado del buscador encoge y estira el mapa).
    porCodigo(function () { mapa.invalidateSize({ pan: conChincheta, animate: false }); });
    if (pendiente) encuadrar(ultimo, true);
    if (ubicacionPendiente) centrarUbicacion(true);
  });

  // ---- Modo chincheta (F2.12) ----
  // La chincheta no se mueve sola: la página avisa del punto y la app lo devuelve en 'ubicacion'.
  // Si el punto que llega es el que mandó la página (arrastre o toque), el mapa no se mueve; si
  // llega de fuera (buscador, «mi ubicación»), se centra y se acerca.
  var marca = null;
  var zonaPublica = null;
  var enviado = null;
  var ubicacion = null;
  var ubicacionPendiente = false;
  var primeraUbicacion = true;
  function enviarPunto(ll) {
    enviado = { lat: r6(ll.lat), lng: r6(normLng(ll.lng)) };
    enviar({ tipo: 'punto', lat: enviado.lat, lng: enviado.lng });
  }
  function centrarUbicacion(forzar) {
    var tam = mapa.getSize();
    if (!tam.x || !tam.y) { ubicacionPendiente = true; return; }
    ubicacionPendiente = false;
    var m = ubicacion;
    if (!m) return;
    var p = m.punto || m.zona;
    if (!p) {
      if (forzar) porCodigo(function () { mapa.setView(C.vista.centro, C.vista.zoom, { animate: false }); });
      return;
    }
    if (!forzar && !m.punto) return;
    porCodigo(function () {
      mapa.setView([p.lat, p.lng], m.punto ? Math.max(mapa.getZoom(), C.zoomChincheta) : 14, { animate: false });
    });
  }
  function ponerUbicacion(m) {
    var p = m.punto || null;
    var propio = Boolean(p && enviado && Math.abs(enviado.lat - p.lat) < 1e-6 && Math.abs(enviado.lng - p.lng) < 1e-6);
    enviado = null;
    if (!p) {
      if (marca) { marca.remove(); marca = null; }
    } else if (!marca) {
      marca = L.marker([p.lat, p.lng], {
        draggable: !fijo, autoPan: true, keyboard: false, interactive: !fijo,
        title: C.textos.posicionExacta, alt: C.textos.posicionExactaAlt,
        icon: L.divIcon({ className: 'dl-chincheta', html: '<span></span>', iconSize: [30, 42], iconAnchor: [15, 40] })
      });
      marca.on('dragend', function () { enviarPunto(marca.getLatLng()); });
      marca.addTo(mapa);
    } else {
      marca.setLatLng([p.lat, p.lng]);
    }
    if (zonaPublica) { zonaPublica.remove(); zonaPublica = null; }
    if (m.zona) {
      zonaPublica = L.circle([m.zona.lat, m.zona.lng], {
        radius: C.radioZonaM, color: C.colores.borde, weight: 2, dashArray: '6 6',
        fillColor: C.colores.relleno, fillOpacity: 0.2, interactive: false
      }).addTo(mapa);
    }
    ubicacion = { punto: p, zona: m.zona || null };
    var primera = primeraUbicacion;
    primeraUbicacion = false;
    if (primera) centrarUbicacion(true);
    else if (p && !propio) centrarUbicacion(false);
  }

  var capa = L.layerGroup().addTo(mapa);
  var tu = null;
  var zonas = {};
  var puntos = [];
  var seleccionado = null;
  var cerca = null;
  var sede = null;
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

  // De cerca, círculos de RADIO_ZONA_M; de lejos, un punto de tamaño fijo (también zona). Con
  // puntos exactos (sedes de eventos), siempre el punto.
  var deCerca = null;
  function pintar(forzar) {
    var ahora = !C.exactos && mapa.getZoom() >= C.zoomZonas;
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
        if (m.sede) { lats.push(m.sede.lat); lngs.push(m.sede.lng); }
        mapa.fitBounds([[Math.min.apply(null, lats), Math.min.apply(null, lngs)], [Math.max.apply(null, lats), Math.max.apply(null, lngs)]],
          { animate: false, padding: [40, 40], maxZoom: 14 });
      } else if (m.sede) {
        mapa.setView([m.sede.lat, m.sede.lng], 15, { animate: false });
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
        if (sede) { sede.remove(); sede = null; }
        if (m.sede) {
          sede = L.marker([m.sede.lat, m.sede.lng], {
            interactive: false, keyboard: false, alt: C.textos.sede,
            icon: L.divIcon({ className: 'dl-chincheta dl-sede', html: '<span></span>', iconSize: [30, 42], iconAnchor: [15, 40] })
          }).addTo(mapa);
        }
        if (seleccionado && !puntos.some(function (p) { return p.id === seleccionado; })) seleccionado = null;
        if (m.encuadrar) encuadrar(m, false);
        pintar(true);
      } else if (m.tipo === 'seleccion') {
        seleccionar(m.id || null, false);
      } else if (m.tipo === 'ubicacion' && conChincheta) {
        ponerUbicacion(m);
      }
    }
  };
  enviar({ tipo: 'listo' });
})();
`;

// Color para el CSS de la página (solo #RRGGBB o #RGB; si no, el verde de la marca).
const colorCss = (c: string): string => (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(c) ? c : '#8BC34A');

export function paginaMapa(o: OpcionesPagina): string {
  const config = {
    teselas: o.teselas,
    radioZonaM: o.radioZonaM,
    zoomZonas: o.zoomZonas,
    vista: o.vistaInicial,
    colores: o.colores,
    estatico: Boolean(o.estatico),
    chincheta: Boolean(o.chincheta),
    zoomChincheta: o.zoomChincheta ?? 16,
    exactos: Boolean(o.exactos),
    textos: {
      acercar: t('Acercar'),
      alejar: t('Alejar'),
      posicionExacta: t('Posición exacta (solo la ves tú)'),
      posicionExactaAlt: t('Posición exacta del alojamiento'),
      sede: t('Sede del evento'),
    },
  };
  const etiqueta = (o.etiqueta || t('Mapa de los alojamientos encontrados (zonas aproximadas)'))
    .replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return `<!DOCTYPE html>
<html lang="${idiomaActual()}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>${o.leafletCss.replace(/<\/style/gi, '<\\/style')}</style>
<style>
html, body, #mapa { margin: 0; padding: 0; width: 100%; height: 100%; background: #E8EBE4; }
.leaflet-control-attribution { font-size: 11px; }
.leaflet-touch .leaflet-bar a { width: 36px; height: 36px; line-height: 36px; }
.dl-chincheta { background: none; border: 0; }
.dl-chincheta span {
  position: relative; display: block; width: 30px; height: 30px; margin: 0 auto; border-radius: 50% 50% 50% 0;
  transform: rotate(-45deg); background: ${colorCss(o.colores.relleno)}; border: 3px solid #FFFFFF; box-shadow: 0 4px 10px rgba(0,0,0,0.45);
}
.dl-sede span { background: ${colorCss(o.colores.bordeActivo)}; }
.dl-chincheta span::after { content: ""; position: absolute; inset: 8px; border-radius: 50%; background: #FFFFFF; }
</style>
</head>
<body>
<div id="mapa" role="region" aria-label="${etiqueta}"></div>
<script>${o.leafletJs.replace(/<\/script/gi, '<\\/script')}</script>
<script>var C = ${jsonEnScript(config)};${SCRIPT}</script>
</body>
</html>`;
}
