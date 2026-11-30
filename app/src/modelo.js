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
  // Submodelo: imagen → (mapa 7 × 7 × 1280, huellas 1280). predict() es más rápido
  // que ir capa por capa.
  let sub = null;
  try {
    const gap = capa('gap');
    sub = tf.model({ inputs: modelo.inputs, outputs: [gap.input, gap.output] });
  } catch (e) {
    console.warn('Sin submodelo, se usa el camino lento', e);
  }
  piezas = { reescalado: capa('preprocesado'), base, W, b, sub };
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
 * Analiza un ojo de forma "adaptativa":
 *  - Primero la foto tal cual. Si el resultado es claro (≥ 90 % y el detector
 *    está seguro), listo: es lo más rápido.
 *  - Si no es claro, analiza también la segunda foto en espejo y promedia.
 *    Si las dos no opinan lo mismo, la foto se marca como dudosa (amarillo).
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
export async function analizarFotos(fotos, { forzarDos = false } = {}) {
  if (!modelo) throw new Error('El modelo todavía no está cargado');
  const inicio = performance.now();
  const clases = info.clases;

  // 1ª vista: la foto tal cual. Si el resultado es claro, no hace falta más (rápido).
  const primera = await pasada(fotos[0], true);
  const vistas = [primera];
  const clara = (v) =>
    Math.max(...v.probs) >= SEGURIDAD && (v.esOjo === null || v.esOjo >= 0.9 || v.esOjo <= 0.1);

  // 2ª vista solo si la primera no es clara: la siguiente foto (o la misma) en espejo.
  if (forzarDos || !clara(primera)) {
    vistas.push(await pasada(espejo(fotos[1] ?? fotos[0]), false));
  }

  const promedio = clases.map((_, j) => vistas.reduce((s, v) => s + v.probs[j], 0) / vistas.length);
  const ganadora = promedio.indexOf(Math.max(...promedio));
  const acuerdo =
    vistas.filter((v) => v.probs.indexOf(Math.max(...v.probs)) === ganadora).length / vistas.length;
  const esOjo = detectorOjo ? vistas.reduce((s, v) => s + v.esOjo, 0) / vistas.length : null;

  // Mapa de calor (CAM) de la primera foto: los 1280 mapas pesados por cuánto aportan a la clase ganadora.
  const calorT = tf.tidy(() => {
    const cam = primera.mapa.mul(W_(ganadora)).sum(2).relu();
    return cam.div(cam.max().add(1e-6));
  });
  const ladoCalor = calorT.shape[0];
  const calor = await calorT.data();
  tf.dispose([calorT, primera.mapa]);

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

// Si la clase ganadora llega a este valor en la 1ª vista, no se analiza la 2ª.
const SEGURIDAD = 0.9;

/** Columna de pesos de una clase, con forma [1, 1, 1280] para multiplicar el mapa. */
function W_(clase) {
  const { W } = obtenerPiezas();
  return W.slice([0, clase], [-1, 1]).reshape([1, 1, -1]);
}

/**
 * Pasa UNA imagen por el modelo. Devuelve probabilidades, "¿es ojo?" y,
 * si conMapa, el mapa 7 × 7 × 1280 (tensor: hay que liberarlo después).
 */
async function pasada(canvas, conMapa) {
  const { reescalado, base, W, b, sub } = obtenerPiezas();
  const [probsT, mapaT] = tf.tidy(() => {
    let x = tf.browser.fromPixels(canvas).toFloat().expandDims(0);
    if (info.preprocesado === 'menos1_1') x = x.div(127.5).sub(1);
    let mapa, huellas;
    if (sub) {
      [mapa, huellas] = sub.predict(x); // [1, 7, 7, 1280] y [1, 1280]
    } else {
      mapa = base.apply(reescalado ? reescalado.apply(x) : x);
      huellas = mapa.mean([1, 2]); // (= capa "gap")
    }
    const probs = tf.softmax(huellas.matMul(W).add(b)).squeeze([0]);
    const ojo = detectorOjo ? tf.sigmoid(huellas.matMul(detectorOjo.w).add(detectorOjo.b)).reshape([1]) : tf.zeros([1]);
    // Todo en un solo tensor para leerlo de la GPU de una vez (cada lectura cuesta tiempo).
    return [tf.concat([probs, ojo]), conMapa ? mapa.squeeze([0]) : null];
  });
  const datos = await probsT.data();
  probsT.dispose();
  const n = info.clases.length;
  return {
    probs: Array.from(datos.slice(0, n)),
    esOjo: detectorOjo ? datos[n] : null,
    mapa: mapaT,
  };
}

/**
 * "Calentamiento": la primera vez que se usa, la tarjeta gráfica tarda en
 * preparar sus programas. Se hace con imágenes vacías del MISMO tamaño que
 * las reales (1 imagen), justo después de cargar,
 * mientras la persona lee el aviso. Así la foto real se analiza rápido.
 */
let calentado = null;
export function calentarModelo() {
  if (!calentado) {
    const vacia = document.createElement('canvas');
    vacia.width = TAMANO;
    vacia.height = TAMANO;
    calentado = analizarFotos([vacia], { forzarDos: true }).catch(() => null);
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
