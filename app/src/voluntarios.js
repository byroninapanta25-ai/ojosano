// =====================================================================
// voluntarios.js — Guarda fotos de voluntarios (con su permiso) para medir
// y mejorar el modelo con fotos reales de celular.
//
// - Las fotos se guardan SOLO en este celular (IndexedDB del navegador).
// - Sin nombres: cada foto tiene un número, la etiqueta y lo que dijo la app.
// - "Descargar" arma un .zip con carpetas por etiqueta y un datos.csv, listo
//   para:  python ml/pipeline.py --propias fotos_ojosano.zip
// =====================================================================

import { crearZip } from './zip.js';

const BASE = 'ojosano-voluntarios';
const TABLA = 'fotos';

function abrir() {
  return new Promise((resolver, rechazar) => {
    const pedido = indexedDB.open(BASE, 1);
    pedido.onupgradeneeded = () => {
      pedido.result.createObjectStore(TABLA, { keyPath: 'id', autoIncrement: true });
    };
    pedido.onsuccess = () => resolver(pedido.result);
    pedido.onerror = () => rechazar(pedido.error);
  });
}

async function operar(modo, accion) {
  const db = await abrir();
  return new Promise((resolver, rechazar) => {
    const tx = db.transaction(TABLA, modo);
    const pedido = accion(tx.objectStore(TABLA));
    tx.oncomplete = () => resolver(pedido?.result);
    tx.onerror = () => rechazar(tx.error);
  });
}

function canvasABlob(canvas) {
  return new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.92));
}

/**
 * @param canvas    foto (448 × 448 o 224 × 224)
 * @param datos     { etiqueta, ojo, prediccion, confianza, color }
 * @returns cuántas fotos hay guardadas
 */
export async function guardarFoto(canvas, datos) {
  const blob = await canvasABlob(canvas);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  await operar('readwrite', (t) => t.add({ ...datos, fecha: new Date().toISOString(), bytes }));
  return contarFotos();
}

export async function contarFotos() {
  try {
    return (await operar('readonly', (t) => t.count())) ?? 0;
  } catch {
    return 0;
  }
}

export async function borrarFotos() {
  await operar('readwrite', (t) => t.clear());
}

/** Arma el .zip con todas las fotos: carpeta por etiqueta + datos.csv. */
export async function crearZipFotos() {
  const fotos = (await operar('readonly', (t) => t.getAll())) ?? [];
  const archivos = [];
  const filas = ['archivo,etiqueta,ojo,prediccion_app,confianza_app,color_app,fecha'];
  for (const f of fotos) {
    const nombre = `${f.etiqueta}/ojosano_${String(f.id).padStart(4, '0')}.jpg`;
    archivos.push({ nombre, datos: f.bytes });
    filas.push(
      [nombre, f.etiqueta, f.ojo, f.prediccion, f.confianza?.toFixed(4), f.color, f.fecha].join(',')
    );
  }
  archivos.push({ nombre: 'datos.csv', datos: new TextEncoder().encode(filas.join('\n') + '\n') });
  return { blob: crearZip(archivos), cantidad: fotos.length };
}
