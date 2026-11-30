// =====================================================================
// compartir.js — Envía la(s) foto(s) y el resultado al especialista.
//
// Es la ÚNICA salida de datos de la app, y solo ocurre si la persona
// toca "Enviar al especialista" (o descarga las fotos del modo voluntarios).
//
// 0. Dentro de la app de Android o iPhone: menú de compartir del sistema.
// 1. Si el navegador lo permite, usa la Web Share API (WhatsApp, correo…).
// 2. Si no, descarga el archivo y copia el texto al portapapeles.
// =====================================================================

import { TEXTOS } from './textos.js';

const COLORES = { verde: '#1f9d55', amarillo: '#c98f00', rojo: '#d23c3c' };

/**
 * Une las fotos de los ojos en una sola imagen, con su resultado debajo.
 * Así se comparte un solo archivo, que funciona en todos los celulares.
 * @param ojos  lista de { foto: <canvas>, nombre: 'Ojo derecho', etiqueta, color }
 */
export function componerImagen(ojos) {
  const lado = 224;
  const margen = 16;
  const alto = lado + 70;
  const c = document.createElement('canvas');
  c.width = ojos.length * lado + (ojos.length + 1) * margen;
  c.height = alto + margen * 2;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  ojos.forEach((o, i) => {
    const x = margen + i * (lado + margen);
    ctx.drawImage(o.foto, x, margen, lado, lado);
    ctx.fillStyle = COLORES[o.color] ?? '#333';
    ctx.fillRect(x, margen + lado, lado, 6);
    ctx.fillStyle = '#1b2624';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(o.nombre, x + lado / 2, margen + lado + 30);
    ctx.fillStyle = COLORES[o.color] ?? '#333';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText(o.etiqueta, x + lado / 2, margen + lado + 54);
  });
  return c;
}

function canvasABlob(canvas) {
  return new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.92));
}

function blobABase64(blob) {
  return new Promise((resolver) => {
    const lector = new FileReader();
    lector.onload = () => resolver(String(lector.result).split(',')[1]);
    lector.readAsDataURL(blob);
  });
}

/**
 * Comparte un archivo con el mejor método disponible.
 * @returns un mensaje para mostrar en pantalla, o null si se compartió bien
 */
export async function compartirArchivo(blob, nombre, texto, titulo) {
  // 0) Apps de Android / iPhone: puente nativo (el WebView no trae Web Share).
  if (window.OjoSanoAndroid) {
    window.OjoSanoAndroid.compartir(await blobABase64(blob), nombre, texto, titulo);
    return null;
  }

  const archivo = new File([blob], nombre, { type: blob.type });

  // 1) Web Share API con archivo
  if (navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], title: titulo, text: texto });
      return null;
    } catch (error) {
      // La persona cerró el menú de compartir: no es un error.
      if (error.name === 'AbortError') return TEXTOS.compartir.cancelado;
      // Cualquier otro problema: seguimos con el respaldo.
    }
  }

  // 2) Respaldo: descargar el archivo y copiar el texto.
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000);

  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    // Si no se puede copiar, al menos el archivo ya se descargó.
  }
  return TEXTOS.compartir.descargado;
}

/**
 * Comparte el resultado de uno o dos ojos.
 * @param ojos  lista de { foto, nombre, etiqueta, color, clase, confianza }
 */
export async function compartirResultado(ojos) {
  const ahora = new Date();
  const fecha = ahora.toLocaleString('es-EC', { dateStyle: 'medium', timeStyle: 'short' });
  const texto = TEXTOS.compartir.mensajeOjos({
    fecha,
    lineas: ojos.map((o) => ({
      ojo: o.nombre,
      etiqueta: o.etiqueta,
      clase: TEXTOS.clases[o.clase] ?? o.clase,
      confianza: Math.round(o.confianza * 100),
    })),
  });
  // Nombre de archivo sin datos personales, solo la fecha.
  const sello = ahora.toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const blob = await canvasABlob(componerImagen(ojos));
  return compartirArchivo(blob, `ojosano-${sello}.jpg`, texto, TEXTOS.compartir.titulo);
}
