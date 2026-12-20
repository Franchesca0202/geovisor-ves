/* ==========================================================
   CONFIG.JS — Configuración del geovisor portable
   ----------------------------------------------------------
   OBJETIVO: Reunir en un solo lugar las capas, variables,
   rampas de color y niveles de ICU. Esta versión NO usa
   GeoServer: las capas son imágenes PNG (data/img) generadas
   por build.py a partir de los GeoTIFF de Google Earth Engine,
   y los valores para la consulta están en data/valores.
   Las rampas son las mismas de los estilos SLD de GeoServer; en la
   Ts, la rampa se estira al rango de cada periodo (percentiles 2–98),
   porque la Ts estimada no es comparable entre años.

   Bandas de los GeoTIFF de origen:
     E1 (30 m): 1 TS | 2 ICU_z | 3 ICU_clase | 4 NDVI | 5 SAVI | 6 NDBI | 7 NDWI
     E2 (10 m): 1 TS | 2 ICU_z | 3 ICU_clase | 4 NDVI | 5 NDBI
   ========================================================== */

// Si falta el compuesto a 30 m, el compuesto se muestra con la capa de 10 m
const HAY_COMPUESTO_30M = !!window.CAPAS.ves_2019_2026;

const CONFIG = {
  centro: [-12.215, -76.94],
  zoom: 13,

  periodos: [
    { id: '2019', capa: 'ves_2019' },
    { id: '2020', capa: 'ves_2020' },
    { id: '2021', capa: 'ves_2021' },
    { id: '2022', capa: 'ves_2022' },
    { id: '2023', capa: 'ves_2023' },
    { id: '2024', capa: 'ves_2024' },
    { id: '2025', capa: 'ves_2025' },
    { id: '2026', capa: 'ves_2026' },
    { id: '2019–2026', capa: HAY_COMPUESTO_30M ? 'ves_2019_2026' : 'ves_10m' }
  ],
  capa10m: 'ves_10m',
  capaST: 'ves_stb10',        // producto oficial ST_B10 (USGS), solo compuesto
  get ultimo() { return this.periodos.length - 1; },   // índice del compuesto

  variables: [
    { id: 'ts',   nombre: 'Temperatura superficial (°C)', tipo: 'rampa',
      rampa: [[26, '#313695'], [26.75, '#4575b4'], [27.5, '#74add1'], [28.25, '#abd9e9'], [29, '#fee090'],
              [29.75, '#fdae61'], [30.5, '#f46d43'], [31.25, '#d73027'], [32, '#a50026']],
      escalaPorPeriodo: true },   // cada periodo usa su propio rango (percentiles 2–98, ver data/capas.js)
    { id: 'icu',  nombre: 'Niveles de isla de calor', tipo: 'clases' },
    { id: 'ndvi', nombre: 'NDVI (vegetación)', tipo: 'rampa',
      rampa: [[0, '#a6611a'], [0.1, '#dfc27d'], [0.2, '#f5f5f5'], [0.3, '#80cdc1'], [0.5, '#018571']],
      etiquetas: ['≤ 0.0', '0.2', '≥ 0.5'] },
    { id: 'ndbi', nombre: 'NDBI (área construida)', tipo: 'rampa',
      rampa: [[-0.3, '#1a9641'], [-0.15, '#a6d96a'], [0, '#ffffbf'], [0.15, '#fdae61'], [0.3, '#d7191c']],
      etiquetas: ['≤ −0.3', '0.0', '≥ 0.3'] }
  ],

  nivelesICU: ['Muy baja', 'Baja', 'Media', 'Alta', 'Muy alta'],
  coloresICU: ['#2c7bb6', '#abd9e9', '#ffffbf', '#fdae61', '#d7191c'],
  cortesZ: [-1.5, -0.5, 0.5, 1.5]     // límites de los 5 niveles de ICU
};
