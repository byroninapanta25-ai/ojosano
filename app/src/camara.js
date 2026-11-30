// =====================================================================
// camara.js — Abre la cámara (frontal o trasera) y recorta la foto al círculo guía.
//
// Se usa solo lo que trae el navegador (sin librerías):
//   getUserMedia → video en vivo
//   <canvas>     → recortar y reducir la imagen a 224 × 224 px
//
// Importante: la cámara solo funciona en páginas con HTTPS (o en localhost).
// =====================================================================

import { TAMANO } from './modelo.js';

// El círculo guía ocupa este porcentaje del lado del recuadro de la cámara.
// Si cambias el tamaño del círculo en estilos.css (--circulo), cambia esto también.
export const PROPORCION_CIRCULO = 0.7;

let flujo = null; // el MediaStream de la cámara

/**
 * Enciende la cámara y la muestra en el <video>.
 * @param frontal  true = cámara de selfie (para tomarse la foto uno mismo), false = trasera
 */
export async function encenderCamara(video, frontal = false) {
  apagarCamara(video);
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Este navegador no permite usar la cámara');
  }
  flujo = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: { ideal: frontal ? 'user' : 'environment' },
      width: { ideal: 1280 },
      height: { ideal: 1280 },
    },
  });
  video.srcObject = flujo;
  await video.play();
}

/** Apaga la cámara (la luz de la cámara del celular se apaga). */
export function apagarCamara(video) {
  if (flujo) {
    flujo.getTracks().forEach((pista) => pista.stop());
    flujo = null;
  }
  if (video) video.srcObject = null;
}

/**
 * Recorta un cuadrado centrado de una imagen o video y lo dibuja a 224 × 224.
 * @param fuente      <video>, <img> o <canvas>
 * @param ancho/alto  tamaño real de la fuente en píxeles
 * @param proporcion  qué parte del lado más corto se toma (1 = todo)
 * @returns un <canvas> de 224 × 224 px
 */
function recortarCentro(fuente, ancho, alto, proporcion) {
  const lado = Math.min(ancho, alto) * proporcion;
  const x = (ancho - lado) / 2;
  const y = (alto - lado) / 2;

  const canvas = document.createElement('canvas');
  canvas.width = TAMANO;
  canvas.height = TAMANO;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(fuente, x, y, lado, lado, 0, 0, TAMANO, TAMANO);
  return canvas;
}

/**
 * Toma la foto del video. El recuadro de la cámara en pantalla muestra el
 * cuadrado central del video (object-fit: cover) y el círculo está centrado,
 * así que basta recortar el centro con la proporción del círculo.
 */
export function capturarDesdeVideo(video) {
  return recortarCentro(
    video,
    video.videoWidth,
    video.videoHeight,
    PROPORCION_CIRCULO
  );
}

/**
 * Lee una foto elegida de la galería (un File) y recorta su centro.
 * Aquí se toma el cuadrado central completo, porque no hubo círculo guía.
 */
export async function capturarDesdeArchivo(archivo) {
  const imagen = await cargarImagen(URL.createObjectURL(archivo));
  URL.revokeObjectURL(imagen.src);
  return recortarCentro(imagen, imagen.naturalWidth, imagen.naturalHeight, 1);
}

/** Carga una imagen desde una URL (también se usa en el modo demo). */
export function cargarImagen(url) {
  return new Promise((resolver, rechazar) => {
    const img = new Image();
    img.onload = () => resolver(img);
    img.onerror = () => rechazar(new Error(`No se pudo abrir ${url}`));
    img.src = url;
  });
}

/** Para las fotos de demo: recorta el centro completo de una URL. */
export async function capturarDesdeUrl(url) {
  const imagen = await cargarImagen(url);
  return recortarCentro(imagen, imagen.naturalWidth, imagen.naturalHeight, 1);
}
