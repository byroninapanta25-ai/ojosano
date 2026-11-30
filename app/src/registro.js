// =====================================================================
// registro.js — Registro de los ojos analizados, guardado SOLO en este celular.
//
// - De CADA ojo analizado se guarda: fecha, qué ojo, resultado (color, clase,
//   confianza) y si era un ojo. Sin nombres ni datos personales.
// - La FOTO se guarda solo si la persona marcó el permiso en el aviso.
// - "Descargar" arma un .zip con las fotos en carpetas por etiqueta y un
//   registro.csv con todas las filas, listo para:
//       python ml/pipeline.py --propias registro_ojosano.zip
// =====================================================================

import { crearZip } from './zip.js';

const BASE = 'ojosano-registro';
const TABLA = 'ojos';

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

function canvasABytes(canvas) {
  return new Promise((r) =>
    canvas.toBlob(async (blob) => r(new Uint8Array(await blob.arrayBuffer())), 'image/jpeg', 0.92)
  );
}

/**
 * Guarda un ojo en el registro.
 * @param datos  { persona, ojo, color, clase, confianza, motivo, etiqueta, demo }
 * @param foto   <canvas> o null (sin permiso no se guarda la foto)
 */
export async function guardarOjo(datos, foto = null) {
  const bytes = foto ? await canvasABytes(foto) : null;
  await operar('readwrite', (t) => t.add({ ...datos, fecha: new Date().toISOString(), bytes }));
}

/** Todas las filas, de la más nueva a la más vieja. */
export async function leerRegistro() {
  try {
    const filas = (await operar('readonly', (t) => t.getAll())) ?? [];
    return filas.reverse();
  } catch {
    return [];
  }
}

export async function borrarRegistro() {
  await operar('readwrite', (t) => t.clear());
}

/** Resumen para la pantalla de inicio: personas y colores de HOY. */
export function resumenDeHoy(filas) {
  const hoy = new Date().toLocaleDateString('en-CA');
  const deHoy = filas.filter((f) => !f.demo && new Date(f.fecha).toLocaleDateString('en-CA') === hoy);
  // El color de cada persona es el más serio de sus ojos.
  const GRAVEDAD = { verde: 0, amarillo: 1, rojo: 2 };
  const porPersona = new Map();
  for (const f of deHoy) {
    const antes = porPersona.get(f.persona);
    if (!antes || GRAVEDAD[f.color] > GRAVEDAD[antes]) porPersona.set(f.persona, f.color);
  }
  const r = { personas: porPersona.size, verde: 0, amarillo: 0, rojo: 0 };
  for (const color of porPersona.values()) r[color]++;
  return r;
}

/** Arma el .zip: fotos (las que tienen permiso) en carpetas por etiqueta + registro.csv. */
export async function crearZipRegistro() {
  const filas = ((await operar('readonly', (t) => t.getAll())) ?? []).filter((f) => !f.demo);
  const archivos = [];
  const csv = ['id,persona,fecha,ojo,color,clase_app,confianza_app,motivo,etiqueta,foto'];
  let fotos = 0;
  for (const f of filas) {
    let nombre = '';
    if (f.bytes) {
      nombre = `${f.etiqueta || 'sin_etiqueta'}/ojosano_${String(f.id).padStart(5, '0')}.jpg`;
      archivos.push({ nombre, datos: f.bytes });
      fotos++;
    }
    csv.push(
      [f.id, f.persona, f.fecha, f.ojo, f.color, f.clase, f.confianza?.toFixed(4), f.motivo ?? '', f.etiqueta || 'sin_etiqueta', nombre].join(',')
    );
  }
  archivos.push({ nombre: 'registro.csv', datos: new TextEncoder().encode(csv.join('\n') + '\n') });
  return { blob: crearZip(archivos), filas: filas.length, fotos };
}
