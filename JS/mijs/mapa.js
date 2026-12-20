/* ==========================================================
   MAPA.JS — Mapa base y capas de resultados (Leaflet)
   ----------------------------------------------------------
   OBJETIVO: Crear el mapa de Villa El Salvador con mapas base
   (Leaflet Providers), minimapa de ubicación (Control.MiniMap),
   escala, el límite distrital y las capas de resultados. Cada
   capa es una imagen PNG en Web Mercator que se superpone con
   L.imageOverlay en su extensión exacta. También dibuja la
   cortina para comparar dos años lado a lado.
   ========================================================== */

const map = L.map('map', { zoomControl: true }).setView(CONFIG.centro, CONFIG.zoom);

// ---------- Mapas base ----------
const BASES = {
  'Satélite (Esri)': L.tileLayer.provider('Esri.WorldImagery'),
  'OpenStreetMap': L.tileLayer.provider('OpenStreetMap.Mapnik'),
  'Gris (Esri)': L.tileLayer.provider('Esri.WorldGrayCanvas')
};
BASES['Sin mapa base (sin internet)'] = L.layerGroup();
BASES['Satélite (Esri)'].addTo(map);

// Sin internet: el mapa base no carga, pero las capas del proyecto sí (van incluidas).
let erroresBase = 0;
BASES['Satélite (Esri)'].on('tileerror', () => {
  erroresBase++;
  if (erroresBase === 4) {
    const aviso = L.control({ position: 'topright' });
    aviso.onAdd = () => {
      const d = L.DomUtil.create('div', 'aviso-offline');
      d.style.cssText = 'background:#fff;padding:6px 10px;border-radius:6px;font:13px Arial;box-shadow:0 1px 4px rgba(0,0,0,.3);max-width:260px';
      d.innerHTML = '<b>Sin conexión a internet.</b> No se carga la imagen satelital de fondo; las capas del proyecto sí funcionan.';
      return d;
    };
    aviso.addTo(map);
  }
});

// Paneles: capa principal (izquierda), comparación (derecha) y límite
map.createPane('izq').style.zIndex = 410;
map.createPane('der').style.zIndex = 411;
map.createPane('limite').style.zIndex = 450;

// ---------- Capa de resultados (imagen PNG georreferenciada) ----------
// La extensión viene en metros EPSG:3857 (data/capas.js) y se pasa a lat/lon.
function limites(capa) {
  const c = window.CAPAS[capa];
  const sm = L.Projection.SphericalMercator;
  return L.latLngBounds(sm.unproject(L.point(c.x0, c.y1)), sm.unproject(L.point(c.x1, c.y0)));
}

function capaImagen(nombreCapa, variable, panel) {
  return L.imageOverlay(`data/img/${nombreCapa}_${variable}.png`, limites(nombreCapa), {
    pane: panel, className: 'capa-pixel', interactive: false,
    attribution: 'Resultados: Google Earth Engine (Landsat 8/9, Sentinel-2)'
  });
}

// ---------- Límite distrital ----------
const capaLimite = L.layerGroup([
  L.geoJSON(window.LIMITE, { pane: 'limite', interactive: false, style: { color: '#ffffff', weight: 4, fill: false } }),
  L.geoJSON(window.LIMITE, { pane: 'limite', interactive: false, style: { color: '#c8102e', weight: 2, dashArray: '6 3', fill: false } })
]).addTo(map);

L.control.layers(BASES, { 'Límite distrital': capaLimite }, { position: 'topleft' }).addTo(map);
L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);

// ---------- Minimapa de ubicación ----------
new L.Control.MiniMap(L.tileLayer.provider('OpenStreetMap.Mapnik'), {
  toggleDisplay: true, position: 'bottomright', width: 150, height: 150,
  zoomLevelFixed: 8, aimingRectOptions: { color: '#d7191c', weight: 2 },
  strings: { hideText: 'Ocultar ubicación', showText: 'Mostrar ubicación' }
}).addTo(map);

// ---------- Cortina de comparación ----------
// Se recorta el panel completo de cada lado (coordenadas de capa de Leaflet).
const cortina = document.getElementById('cortina');
let posCortina = 0.5;            // fracción del ancho del mapa
let cortinaActiva = false;

function recortar() {
  if (!cortinaActiva) return;
  const tam = map.getSize();
  const nw = map.containerPointToLayerPoint([0, 0]);
  const se = map.containerPointToLayerPoint(tam);
  const x = nw.x + tam.x * posCortina;
  map.getPane('izq').style.clip = `rect(${nw.y}px, ${x}px, ${se.y}px, ${nw.x}px)`;
  map.getPane('der').style.clip = `rect(${nw.y}px, ${se.x}px, ${se.y}px, ${x}px)`;
  cortina.style.left = (posCortina * 100) + '%';
}

function activarCortina() {
  cortinaActiva = true;
  cortina.hidden = false;
  recortar();
}

function desactivarCortina() {
  cortinaActiva = false;
  map.getPane('izq').style.clip = '';
  map.getPane('der').style.clip = '';
  cortina.hidden = true;
}

map.on('move zoom resize zoomend', recortar);

// Arrastrar el tirador de la cortina
(function () {
  let arrastrando = false;
  const mover = e => {
    if (!arrastrando) return;
    const r = map.getContainer().getBoundingClientRect();
    const x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    posCortina = Math.min(0.98, Math.max(0.02, x / r.width));
    recortar();
  };
  cortina.addEventListener('mousedown', e => { arrastrando = true; map.dragging.disable(); e.preventDefault(); });
  cortina.addEventListener('touchstart', () => { arrastrando = true; map.dragging.disable(); });
  window.addEventListener('mousemove', mover);
  window.addEventListener('touchmove', mover);
  const soltar = () => { if (arrastrando) { arrastrando = false; map.dragging.enable(); } };
  window.addEventListener('mouseup', soltar);
  window.addEventListener('touchend', soltar);
})();

// ---------- Coordenadas del cursor ----------
map.on('mousemove', e => {
  document.getElementById('coordenadas').textContent =
    `Lat ${e.latlng.lat.toFixed(5)} · Lon ${e.latlng.lng.toFixed(5)} · Zoom ${map.getZoom()}`;
});
