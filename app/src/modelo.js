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
  try {
    await tf.setBackend('webgl');
  } catch {
    await tf.setBackend('cpu');
  }
  await tf.ready();

  if (embebido) modelo = await cargarEmbebido(embebido);
  else if (info.pesos_base64) modelo = await cargarDesdeBase64();
  else modelo = await tf.loadLayersModel(`${RUTA}model.json`);

  // "Calentamiento": la primera predicción siempre es lenta porque el
  // navegador prepara la GPU. La hacemos ahora con una imagen vacía para
  // que la foto real se analice rápido.
  tf.tidy(() => modelo.predict(tf.zeros([1, TAMANO, TAMANO, 3])));

  return info;
}

/** Convierte texto base64 en bytes. */
function base64ABytes(texto) {
  return Uint8Array.from(atob(texto.trim()), (c) => c.charCodeAt(0));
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
 * Analiza un <canvas> de 224 × 224 px con la foto recortada.
 * Devuelve { probabilidades: {normal: 0.9, ...}, ms: tiempo en milisegundos }.
 */
export async function predecir(canvas) {
  if (!modelo) throw new Error('El modelo todavía no está cargado');
  const inicio = performance.now();

  const salida = tf.tidy(() => {
    // Convertimos los píxeles a un tensor [224, 224, 3] con valores 0..255.
    let x = tf.browser.fromPixels(canvas).toFloat();

    // Preprocesado: debe ser IGUAL al que se usó al entrenar.
    // - "0_255": el modelo de Colab trae su propia capa de reescalado,
    //   así que le pasamos los píxeles tal cual.
    // - "menos1_1": modelos que esperan valores entre -1 y 1
    //   (por ejemplo, el prototipo de Teachable Machine).
    if (info.preprocesado === 'menos1_1') {
      x = x.div(127.5).sub(1);
    }

    return modelo.predict(x.expandDims(0)); // [1, 3]
  });

  const valores = await salida.data();
  salida.dispose();

  const probabilidades = {};
  info.clases.forEach((clase, i) => {
    probabilidades[clase] = valores[i];
  });

  return { probabilidades, ms: Math.round(performance.now() - inicio) };
}

export function infoModelo() {
  return info;
}
