// =====================================================================
// modelo.js — Carga el modelo de TensorFlow.js y hace la predicción.
//
// Todo ocurre en el navegador: la imagen NUNCA se envía a un servidor.
//
// Archivos que se esperan en public/model/ (los crea el cuaderno 03):
//   model.json + group1-shard*.bin   → el modelo exportado
//   labels.json                      → orden de clases y datos del modelo
//
// Ejemplo de labels.json:
// {
//   "clases": ["normal", "catarata", "ojo_rojo"],
//   "version": "ojosano_v1",
//   "preprocesado": "0_255",          // "0_255" o "menos1_1" (ver abajo)
//   "metricas": { "exactitud": 0.88, ... },
//   "prueba": false
// }
// =====================================================================

import * as tf from '@tensorflow/tfjs';

// Carpeta del modelo. BASE_URL funciona igual en local y en GitHub Pages.
const RUTA = `${import.meta.env.BASE_URL}model/`;
export const TAMANO = 224; // el modelo recibe imágenes de 224 × 224 px

let modelo = null;
let info = null;

/**
 * Carga labels.json y el modelo. Se llama una vez al abrir la app.
 * Devuelve la información del modelo (clases, versión, métricas...).
 */
export async function cargarModelo() {
  if (modelo) return info;

  // Versión de un solo archivo HTML: el modelo viene incrustado en la página.
  const embebido = window.__OJOSANO__;
  if (embebido) {
    info = embebido.labels;
  } else {
    const respuesta = await fetch(`${RUTA}labels.json`);
    if (!respuesta.ok) throw new Error('No se encontró model/labels.json');
    info = await respuesta.json();
  }

  // Si WebGL (la tarjeta gráfica) no está disponible, se usa la CPU.
  tf.enableProdMode(); // sin revisiones extra de depuración: más rápido
  try {
    if (!(await tf.setBackend('webgl'))) throw new Error('sin WebGL');
    // Reutiliza los programas de la GPU aunque cambie el tamaño: menos esperas.
    tf.env().set('WEBGL_USE_SHAPES_UNIFORMS', true);
  } catch {
    await tf.setBackend('cpu');
  }
  await tf.ready();

  if (embebido) modelo = await cargarEmbebido(embebido);
  else if (info.pesos_base64) modelo = await cargarDesdeBase64();
  else modelo = await tf.loadLayersModel(`${RUTA}model.json`);

  await cargarDetector(embebido);

  return info;
}

/** Convierte texto base64 en bytes (con un bucle simple: rápido incluso en celulares). */
function base64ABytes(texto) {
  const binario = atob(texto.trim());
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return bytes;
}

/** Versión HTML de un solo archivo: topología y pesos (base64) vienen dentro de la página. */
function cargarEmbebido({ modelo: json, pesos }) {
  const bytes = base64ABytes(pesos);
  return tf.loadLayersModel(
    tf.io.fromMemory({
      modelTopology: json.modelTopology,
      weightSpecs: json.weightsManifest[0].weights,
      weightData: bytes.buffer,
    })
  );
}

/**
 * Algunos sitios (como las páginas de claude.ai) no sirven archivos .bin.
 * En ese caso los pesos se publican como texto base64 (.b64.txt) y aquí se decodifican.
 */
async function cargarDesdeBase64() {
  const json = await (await fetch(`${RUTA}model.json`)).json();
  const manifiesto = json.weightsManifest[0];
  const partes = await Promise.all(
    manifiesto.paths.map(async (ruta) => {
      const texto = await (await fetch(`${RUTA}${ruta}`)).text();
      return base64ABytes(texto);
    })
  );
  const total = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let pos = 0;
  for (const p of partes) {
    total.set(p, pos);
    pos += p.length;
  }
  return tf.loadLayersModel(
    tf.io.fromMemory({
      modelTopology: json.modelTopology,
      weightSpecs: manifiesto.weights,
      weightData: total.buffer,
    })
  );
}

/**
 * Prepara las piezas del modelo para analizar "por dentro" (una vez):
 *   imagen → reescalado → MobileNetV2 → mapa de 7 × 7 × 1280 → promedio → Dense(3)
 * Separarlas permite, con un solo cálculo, sacar las probabilidades, el mapa de
 * calor (dónde miró la IA) y las "huellas" de la foto para saber si es un ojo.
 */
let piezas = null;
function obtenerPiezas() {
  if (piezas) return piezas;
  const capa = (nombre) => modelo.layers.find((l) => l.name === nombre);
  const base = modelo.layers.find((l) => l.getClassName() === 'Functional' || l.getClassName() === 'Model');
  const densa = capa('clases') ?? modelo.layers[modelo.layers.length - 1];
  const [W, b] = densa.getWeights(); // W: [1280, 3], b: [3]
  piezas = { reescalado: capa('preprocesado'), base, W, b };
  return piezas;
}

/** Copia del canvas en espejo (izquierda ↔ derecha). */
function espejo(canvas) {
  const c = document.createElement('canvas');
  c.width = canvas.width;
  c.height = canvas.height;
  const ctx = c.getContext('2d');
  ctx.translate(c.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(canvas, 0, 0);
  return c;
}

/**
 * Analiza dos fotos del MISMO ojo (la segunda en espejo) en un solo cálculo
 * y promedia el resultado. Si el modelo opina lo mismo en las dos, el
 * resultado es estable; si cambia de opinión, la foto es dudosa.
 *
 * @param fotos  lista de <canvas> 224 × 224 (la primera es la que se muestra)
 * @returns {{
 *   probabilidades: {normal, catarata, ojo_rojo},   // promedio de todas las vistas
 *   acuerdo: number,      // fracción de vistas que eligen la misma clase que el promedio
 *   vistas: number,       // cuántas imágenes se analizaron
 *   calor: Float32Array,  // mapa 7 × 7 (0..1) de la primera foto para la clase ganadora
 *   ladoCalor: number,
 *   esOjo: number|null,   // 0..1 según el detector de ojos (null si no hay detector)
 *   ms: number
 * }}
 */
export async function analizarFotos(fotos) {
  if (!modelo) throw new Error('El modelo todavía no está cargado');
  const inicio = performance.now();
  const { reescalado, base, W, b } = obtenerPiezas();
  // Vistas: una foto normal y la siguiente en espejo (2 vistas = rápido y estable).
  // Con una sola foto, se usa ella misma y su espejo.
  const vistas = fotos.length === 1 ? [fotos[0], espejo(fotos[0])] : fotos.map((f, i) => (i % 2 ? espejo(f) : f));

  const [probsT, mapaT, huellasT] = tf.tidy(() => {
    let x = tf.stack(vistas.map((c) => tf.browser.fromPixels(c).toFloat()));
    if (info.preprocesado === 'menos1_1') x = x.div(127.5).sub(1);
    const mapa = base.apply(reescalado ? reescalado.apply(x) : x); // [N, 7, 7, 1280]
    const huellas = mapa.mean([1, 2]); // [N, 1280] (= capa "gap")
    const probs = tf.softmax(huellas.matMul(W).add(b)); // [N, 3]
    return [probs, mapa.slice([0], [1]).squeeze([0]), huellas];
  });

  const probs = await probsT.array();
  const clases = info.clases;
  const promedio = clases.map((_, j) => probs.reduce((s, p) => s + p[j], 0) / probs.length);
  const ganadora = promedio.indexOf(Math.max(...promedio));
  const acuerdo = probs.filter((p) => p.indexOf(Math.max(...p)) === ganadora).length / probs.length;

  // Mapa de calor (CAM): suma de los 1280 mapas pesados por cuánto aportan a la clase ganadora.
  const calorT = tf.tidy(() => {
    const cam = mapaT.mul(W.slice([0, ganadora], [-1, 1]).reshape([1, 1, -1])).sum(2).relu();
    return cam.div(cam.max().add(1e-6));
  });
  const ladoCalor = calorT.shape[0];
  const calor = await calorT.data();

  // ¿Es un ojo? Detector pequeño entrenado aparte (es_ojo.json): promedio de todas las vistas.
  let esOjo = null;
  if (detectorOjo) {
    const pT = tf.tidy(() =>
      tf.sigmoid(huellasT.matMul(detectorOjo.w).add(detectorOjo.b)).mean()
    );
    esOjo = (await pT.data())[0];
    pT.dispose();
  }

  tf.dispose([probsT, mapaT, huellasT, calorT]);

  const probabilidades = {};
  clases.forEach((c, i) => (probabilidades[c] = promedio[i]));
  return {
    probabilidades,
    acuerdo,
    vistas: vistas.length,
    calor,
    ladoCalor,
    esOjo,
    ms: Math.round(performance.now() - inicio),
  };
}

/**
 * "Calentamiento": la primera vez que se usa, la tarjeta gráfica tarda en
 * preparar sus programas. Se hace con imágenes vacías del MISMO tamaño que
 * las reales (2 vistas), justo después de cargar,
 * mientras la persona lee el aviso. Así la foto real se analiza rápido.
 */
let calentado = null;
export function calentarModelo() {
  if (!calentado) {
    const vacia = document.createElement('canvas');
    vacia.width = TAMANO;
    vacia.height = TAMANO;
    calentado = analizarFotos([vacia, vacia]).catch(() => null);
  }
  return calentado;
}

/**
 * Compatibilidad: analiza una sola foto (sin espejo) y devuelve las probabilidades.
 */
export async function predecir(canvas) {
  const r = await analizarFotos([canvas]);
  return { probabilidades: r.probabilidades, ms: r.ms };
}

// ---------- Detector "¿es un ojo?" ----------
// Regresión logística sobre las huellas (1280 números) que ya calcula el modelo.
// Se entrena con ml/pipeline.py (paso es_ojo) y se guarda en public/model/es_ojo.json.
let detectorOjo = null;
async function cargarDetector(embebido) {
  try {
    let datos = embebido?.esOjo ?? null;
    if (!datos && !embebido) {
      const r = await fetch(`${RUTA}es_ojo.json`);
      if (r.ok) datos = await r.json();
    }
    if (!datos?.w) return;
    detectorOjo = {
      w: tf.tensor2d(datos.w, [datos.w.length, 1]),
      b: tf.scalar(datos.b),
      umbral: datos.umbral ?? 0.5,
    };
  } catch {
    detectorOjo = null; // sin detector: se usa solo la revisión por reglas
  }
}

export function umbralOjo() {
  return detectorOjo?.umbral ?? null;
}

export function infoModelo() {
  return info;
}
