/* ==========================================================
   CONSULTA.JS — Consulta de un punto y gráfico de evolución
   ----------------------------------------------------------
   OBJETIVO: Al hacer clic, leer el valor del píxel en cada
   periodo (2019 … 2026 y compuesto) sin servidor. Los valores
   de Ts, puntaje z y NDVI de cada capa están en data/valores
   (generados por build.py) y se cargan solo la primera vez que
   se consulta. El nivel de ICU se obtiene del puntaje z con los
   mismos cortes de Google Earth Engine. La tabla muestra los
   valores y el gráfico muestra el puntaje z por verano (Chart.js).
   Se grafica z y no la Ts porque la Ts estimada no
   corrige la atmósfera y su sesgo cambia de un año a otro; z sí
   es comparable entre años.
   ========================================================== */

let grafico = null;
const rejillas = {};                      // capa -> { w, h, x0, y0, res, datos: Int16Array }

// Carga el archivo de valores de una capa con una etiqueta <script>
// (así funciona también al abrir index.html con doble clic)
function cargarValores(capa) {
  if (rejillas[capa]) return Promise.resolve(rejillas[capa]);
  return new Promise(resolve => {
    const s = document.createElement('script');
    s.src = `data/valores/${capa}.js`;
    s.onload = () => {
      const v = window.VALORES[capa];
      const bin = atob(v.b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      rejillas[capa] = { w: v.w, h: v.h, x0: v.x0, y0: v.y0, res: v.res, datos: new Int16Array(bytes.buffer) };
      delete window.VALORES[capa];
      resolve(rejillas[capa]);
    };
    s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
}

// [Ts, z, nivel, NDVI] del píxel bajo el punto, o null si no hay dato
async function valoresPunto(capa, latlng) {
  if (!window.CAPAS[capa]) return null;
  const g = await cargarValores(capa);
  if (!g) return null;
  const p = L.Projection.SphericalMercator.project(latlng);
  const col = Math.floor((p.x - g.x0) / g.res);
  const fila = Math.floor((g.y0 - p.y) / g.res);
  if (col < 0 || fila < 0 || col >= g.w || fila >= g.h) return null;
  const n = g.w * g.h, i = fila * g.w + col;
  const ts = g.datos[i], z = g.datos[n + i], ndvi = g.datos[2 * n + i];
  if (ts === -32768 || z === -32768) return null;
  const zf = z / 1000;
  const nivel = 1 + CONFIG.cortesZ.filter(c => zf >= c).length;
  return [ts / 100, zf, nivel, ndvi === -32768 ? null : ndvi / 10000];
}

function texto(x, dec) {
  return (x === null || x === undefined || Number.isNaN(x)) ? '—' : x.toFixed(dec);
}

function filaTabla(etiqueta, v, clase, st) {
  const colST = st === undefined ? '' : `<td>${st ? texto(st[0], 1) + ' °C' : '—'}</td>`;
  if (!v) return `<tr class="${clase || ''}"><td>${etiqueta}</td><td>—</td><td>—</td><td>—</td><td>—</td>${colST}</tr>`;
  return `<tr class="${clase || ''}"><td>${etiqueta}</td><td>${texto(v[0], 1)} °C</td><td>${texto(v[1], 2)}</td>
    <td><span class="punto" style="background:${CONFIG.coloresICU[v[2] - 1]}"></span>${CONFIG.nivelesICU[v[2] - 1]}</td>
    <td>${texto(v[3], 2)}</td>${colST}</tr>`;
}

// Capa ST_B10 de cada periodo (compuesto o verano), si existe
function capaSTperiodo(i) {
  const c = i === CONFIG.ultimo ? CONFIG.capaST : CONFIG.capaST + '_' + CONFIG.periodos[i].id;
  return window.CAPAS[c] ? c : null;
}

async function consultarPunto(latlng) {
  const ficha = document.getElementById('ficha');
  const coord = document.getElementById('ficha-coord');
  ficha.hidden = false;
  coord.textContent = `Lat ${latlng.lat.toFixed(5)} · Lon ${latlng.lng.toFixed(5)} · consultando…`;

  const resultados = await Promise.all(CONFIG.periodos.map(p => valoresPunto(p.capa, latlng)));
  const v10 = HAY_COMPUESTO_30M ? await valoresPunto(CONFIG.capa10m, latlng) : null;
  const hayST = CONFIG.periodos.some((p, i) => capaSTperiodo(i));
  const vST = await Promise.all(CONFIG.periodos.map((p, i) => capaSTperiodo(i) ? valoresPunto(capaSTperiodo(i), latlng) : null));

  if (resultados.every(r => r === null)) {
    coord.textContent = `Lat ${latlng.lat.toFixed(5)} · Lon ${latlng.lng.toFixed(5)} · sin datos (fuera del distrito, agua o nubes)`;
    document.getElementById('ficha-tabla').innerHTML = '';
    if (grafico) { grafico.destroy(); grafico = null; }
    return;
  }
  coord.textContent = `Lat ${latlng.lat.toFixed(5)} · Lon ${latlng.lng.toFixed(5)}`;

  const filas = CONFIG.periodos.map((p, i) =>
    filaTabla(p.id + (p.capa === CONFIG.capa10m ? ' (10 m)' : ''), resultados[i], p.capa === CONFIG.capa10m ? 'fila-10m' : '',
      hayST ? vST[i] : undefined));
  if (v10) filas.push(filaTabla('10 m', v10, 'fila-10m', hayST ? null : undefined));
  document.getElementById('ficha-tabla').innerHTML =
    '<tr><th>Periodo</th><th>Ts</th><th>z</th><th>Nivel ICU</th><th>NDVI</th>' + (hayST ? '<th>ST_B10</th>' : '') + '</tr>' + filas.join('');

  // Gráfico: puntaje z de cada verano (sin el compuesto)
  const anios = CONFIG.periodos.slice(0, CONFIG.ultimo);
  const datos = anios.map((p, i) => resultados[i] ? Math.round(resultados[i][1] * 100) / 100 : null);
  const colores = anios.map((p, i) => resultados[i] ? CONFIG.coloresICU[resultados[i][2] - 1] : '#999');
  if (grafico) grafico.destroy();
  grafico = new Chart(document.getElementById('grafico'), {
    type: 'line',
    data: { labels: anios.map(p => p.id), datasets: [{
      label: 'Puntaje z', data: datos, borderColor: '#b2182b',
      pointBackgroundColor: colores, pointBorderColor: '#333', pointRadius: 6, spanGaps: true }] },
    options: { plugins: { legend: { display: false },
        title: { display: true, text: 'Intensidad de ICU (z) por verano · color = nivel' } },
      scales: { y: { suggestedMin: -2, suggestedMax: 2, title: { display: true, text: 'z (desviaciones estándar)' } } } }
  });
}

var marcador = null;
map.on('click', e => {
  if (marcador) map.removeLayer(marcador);
  marcador = L.circleMarker(e.latlng, { radius: 7, color: '#000', weight: 2, fillColor: '#fff', fillOpacity: 1 }).addTo(map);
  consultarPunto(e.latlng);
});

document.getElementById('cerrar-ficha').addEventListener('click', () => {
  document.getElementById('ficha').hidden = true;
  if (marcador) { map.removeLayer(marcador); marcador = null; }
});
