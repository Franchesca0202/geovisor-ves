/* ==========================================================
   MAIN.JS — Panel de control del geovisor
   ----------------------------------------------------------
   OBJETIVO: Conectar el panel con el mapa: elegir la variable
   (Ts, niveles ICU, NDVI, NDBI), el periodo (2019 … 2026 o el
   compuesto), el detalle a 10 m, la opacidad y la cortina para
   comparar dos años. La leyenda se dibuja con las mismas
   rampas de color de config.js (no necesita servidor).
   ========================================================== */

const estado = { variable: CONFIG.variables[0], periodo: CONFIG.ultimo, res10: false, st: false, comparar: false };
let capaActual = null, capaDerecha = null;

// ---------- Construir el panel ----------
document.getElementById('variables').innerHTML = CONFIG.variables.map((v, i) =>
  `<label class="opcion"><input type="radio" name="variable" value="${v.id}" ${i === 0 ? 'checked' : ''}> ${v.nombre}</label>`
).join('');

['anio-izq', 'anio-der'].forEach((id, k) => {
  document.getElementById(id).innerHTML = CONFIG.periodos.slice(0, CONFIG.ultimo)
    .map((p, i) => `<option value="${i}" ${(k === 0 && i === 0) || (k === 1 && i === CONFIG.ultimo - 1) ? 'selected' : ''}>${p.id}</option>`)
    .join('');
});

// ---------- Dibujar capas según el estado ----------
// Capa ST_B10 de un periodo: compuesto (ves_stb10) o verano (ves_stb10_AAAA)
function capaSTde(indicePeriodo) {
  const c = indicePeriodo === CONFIG.ultimo ? CONFIG.capaST : CONFIG.capaST + '_' + CONFIG.periodos[indicePeriodo].id;
  return window.CAPAS[c] ? c : null;
}

function nombreCapa(indicePeriodo) {
  const ultimo = CONFIG.periodos.length - 1;
  if (usaST() && capaSTde(indicePeriodo)) return capaSTde(indicePeriodo);
  if (estado.res10 && indicePeriodo === ultimo) return CONFIG.capa10m;
  return CONFIG.periodos[indicePeriodo].capa;
}

// ST_B10 solo tiene temperatura y niveles de ICU, y solo para el compuesto
function usaST() {
  return estado.st && !!window.CAPAS[CONFIG.capaST] && ['ts', 'icu'].includes(estado.variable.id);
}

function opacidad() {
  return document.getElementById('opacidad').value / 100;
}

function actualizar() {
  if (capaActual) map.removeLayer(capaActual);
  if (capaDerecha) map.removeLayer(capaDerecha);
  capaActual = capaDerecha = null;
  desactivarCortina();

  const est = estado.variable.id;
  const etiquetas = document.getElementById('etiquetas-cortina');

  if (estado.comparar) {
    const i = +document.getElementById('anio-izq').value;
    const d = +document.getElementById('anio-der').value;
    const ci = usaST() && capaSTde(i) ? capaSTde(i) : CONFIG.periodos[i].capa;
    const cd = usaST() && capaSTde(d) ? capaSTde(d) : CONFIG.periodos[d].capa;
    capaActual = capaImagen(ci, est, 'izq').setOpacity(opacidad()).addTo(map);
    capaDerecha = capaImagen(cd, est, 'der').setOpacity(opacidad()).addTo(map);
    activarCortina();
    etiquetas.hidden = false;
    document.getElementById('et-izq').textContent = CONFIG.periodos[i].id;
    document.getElementById('et-der').textContent = CONFIG.periodos[d].id;
  } else {
    capaActual = capaImagen(nombreCapa(estado.periodo), est, 'izq').setOpacity(opacidad()).addTo(map);
    etiquetas.hidden = true;
  }

  // Indicador de carga y avisos
  const st = document.getElementById('estado');
  st.textContent = 'Cargando capa…';
  capaActual.on('load', () => { st.textContent = 'Listo'; });
  capaActual.on('error', () => { st.textContent = 'No se pudo cargar la capa: revisa la carpeta data'; });

  const capaVista = nombreCapa(estado.periodo);
  const es10 = capaVista === CONFIG.capa10m && !estado.comparar;
  const esST = capaVista.startsWith(CONFIG.capaST) && !estado.comparar;
  document.getElementById('anio-texto').textContent = estado.comparar ? 'Comparando'
    : CONFIG.periodos[estado.periodo].id + (esST ? ' · ST_B10' : es10 ? ' · 10 m' : ' · 30 m');
  const notaST = document.getElementById('nota-st');
  notaST.hidden = !estado.st || esST || estado.comparar;
  notaST.textContent = !['ts', 'icu'].includes(estado.variable.id)
    ? 'ST_B10 solo tiene temperatura y niveles de isla de calor.'
    : 'No hay ST_B10 para este periodo (exporta V_ST_B10_' + CONFIG.periodos[estado.periodo].id + ' con el script V).';
  document.getElementById('nota-10m').hidden = !(estado.res10 && estado.periodo !== CONFIG.ultimo);
  leyenda();
}

function leyenda() {
  const v = estado.variable;
  let html = `<p class="nombre-var">${v.nombre}</p>`;
  if (v.tipo === 'clases') {
    html += CONFIG.nivelesICU.map((n, i) =>
      `<div class="clase"><span style="background:${CONFIG.coloresICU[i]}"></span>${n}</div>`).join('');
  } else {
    const a = v.rampa[0][0], b = v.rampa[v.rampa.length - 1][0];
    const paradas = v.rampa.map(([q, c]) => `${c} ${((q - a) / (b - a) * 100).toFixed(1)}%`).join(', ');
    html += `<div class="rampa" style="background:linear-gradient(to right, ${paradas})"></div>`;
    if (v.escalaPorPeriodo) {
      html += '<div class="rampa-etq"><span>Más fresco</span><span>Más cálido</span></div>';
      html += periodosVisibles().map(p => {
        const c = window.CAPAS[p.capa];
        const suf = p.capa === CONFIG.capa10m ? ' (10 m)' : p.capa.startsWith(CONFIG.capaST) ? ' (ST_B10)' : '';
        return `<div class="rango"><b>${p.id}${suf}:</b> ${c.ts_min.toFixed(1)} – ${c.ts_max.toFixed(1)} °C</div>`;
      }).join('');
      html += periodosVisibles().some(p => p.capa.startsWith(CONFIG.capaST))
        ? '<p class="nota-leyenda">ST_B10 (con corrección atmosférica) usa una escala común de 36 a 50 °C: sus colores sí se comparan entre veranos.</p>'
        : '<p class="nota-leyenda">Cada verano tiene su propia escala: el color indica qué tan cálida es una zona dentro de ese verano.</p>';
    } else {
      html += `<div class="rampa-etq">${v.etiquetas.map(t => `<span>${t}</span>`).join('')}</div>`;
    }
  }
  document.getElementById('leyenda').innerHTML = html;
}

// Periodos que se ven en el mapa (uno, o dos con la cortina)
function periodosVisibles() {
  if (estado.comparar) {
    return [+document.getElementById('anio-izq').value, +document.getElementById('anio-der').value]
      .map(i => ({ id: CONFIG.periodos[i].id, capa: usaST() && capaSTde(i) ? capaSTde(i) : CONFIG.periodos[i].capa }));
  }
  return [{ id: CONFIG.periodos[estado.periodo].id, capa: nombreCapa(estado.periodo) }];
}

// ---------- Eventos ----------
document.getElementById('variables').addEventListener('change', e => {
  estado.variable = CONFIG.variables.find(v => v.id === e.target.value);
  actualizar();
});
document.getElementById('anio').addEventListener('input', e => {
  estado.periodo = +e.target.value;
  actualizar();
});
document.getElementById('res10').addEventListener('change', e => {
  estado.res10 = e.target.checked;
  actualizar();
});
document.getElementById('st').addEventListener('change', e => {
  estado.st = e.target.checked;
  actualizar();
});
document.getElementById('comparar').addEventListener('change', e => {
  estado.comparar = e.target.checked;
  document.getElementById('fila-comparar').classList.toggle('activa', estado.comparar);
  actualizar();
});
['anio-izq', 'anio-der'].forEach(id =>
  document.getElementById(id).addEventListener('change', () => { if (estado.comparar) actualizar(); }));
document.getElementById('opacidad').addEventListener('input', () => {
  [capaActual, capaDerecha].forEach(c => c && c.setOpacity(opacidad()));
});

// ---------- Inicio ----------
// Sin compuesto a 30 m, el compuesto ya es la capa de 10 m: se oculta la casilla
if (!HAY_COMPUESTO_30M) {
  document.getElementById('res10').closest('label').hidden = true;
  document.querySelector('.marcas span:last-child').textContent = 'Compuesto (10 m)';
}
if (!window.CAPAS[CONFIG.capaST]) document.getElementById('chk-st').hidden = true;
actualizar();
