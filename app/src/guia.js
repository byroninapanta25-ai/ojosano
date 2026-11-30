// =====================================================================
// guia.js — Guía en vivo para tomar la foto del ojo y disparo automático.
//
// Varias veces por segundo mira la zona del círculo y revisa, con reglas
// sencillas (sin otra inteligencia artificial, sin internet):
//
//   1. LUZ       → brillo promedio y zonas quemadas (flash o sol directo)
//   2. OJO       → ¿hay un círculo oscuro (iris/pupila) cerca del centro?
//   3. DISTANCIA → tamaño del iris dentro del círculo (acércate / aléjate)
//   4. ABIERTO   → ¿hay parte blanca del ojo a los lados del iris?
//   5. ENFOQUE   → nitidez de los bordes (foto movida o borrosa)
//   6. QUIETO    → cuánto cambia la imagen entre un cuadro y el siguiente
//
// Si todo está bien durante un momento, empieza una cuenta 3-2-1 y toma la foto.
// Los umbrales están juntos en UMBRALES para ajustarlos con pruebas reales.
// =====================================================================

import { PROPORCION_CIRCULO } from './camara.js';

const LADO = 96; // analizamos una versión pequeña (96 × 96) para que sea rápido

export const UMBRALES = {
  luzMin: 60, // brillo promedio mínimo (0-255)
  luzMax: 205, // brillo promedio máximo
  quemadoMax: 0.12, // fracción máxima de píxeles casi blancos
  centradoMax: 0.2, // distancia máxima del iris al centro (fracción del lado)
  irisMin: 0.13, // radio mínimo del iris (fracción del lado) → si es menor: acércate
  irisMax: 0.33, // radio máximo → si es mayor: aléjate
  compactoMax: 1.25, // si lo oscuro está muy repartido, no es un iris (pelo, pestañas, fondo)
  contrasteBlanco: 25, // el blanco del ojo debe ser al menos así de más claro que el iris
  nitidezMin: 30, // nitidez mínima (varianza del laplaciano)
  movimientoMax: 9, // cambio promedio máximo entre cuadros
};

const lienzo = document.createElement('canvas');
lienzo.width = LADO;
lienzo.height = LADO;
const ctx = lienzo.getContext('2d', { willReadFrequently: true });
let anterior = null; // luminancia del cuadro anterior

/**
 * Analiza el cuadro actual del <video>.
 * @returns {{ listo: boolean, clave: string, checks: Object }}
 *   clave: qué mensaje mostrar (ver TEXTOS.guia), en orden de prioridad.
 */
export function analizarCuadro(video) {
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!w || !h) return { listo: false, clave: 'esperando', checks: {} };

  // Misma zona que se recorta al tomar la foto: el cuadrado del círculo guía.
  const lado = Math.min(w, h) * PROPORCION_CIRCULO;
  ctx.drawImage(video, (w - lado) / 2, (h - lado) / 2, lado, lado, 0, 0, LADO, LADO);
  return medir(true);
}

/**
 * Revisa una foto ya recortada (canvas 224 × 224) con las mismas reglas,
 * sin mirar el movimiento. Sirve para fotos de la galería y como segunda
 * opinión antes de mostrar el resultado.
 * @returns {{ pareceOjo: boolean, clave: string, checks: Object }}
 */
export function revisarFoto(canvas) {
  ctx.drawImage(canvas, 0, 0, canvas.width, canvas.height, 0, 0, LADO, LADO);
  const r = medir(false);
  return { pareceOjo: r.checks.ojo, clave: r.clave, checks: r.checks, valores: r.valores };
}

function medir(enVivo) {
  const { data } = ctx.getImageData(0, 0, LADO, LADO);

  // Luminancia de cada píxel, solo dentro del círculo.
  const lum = new Float32Array(LADO * LADO);
  const dentro = new Uint8Array(LADO * LADO);
  const c = LADO / 2;
  let n = 0;
  let suma = 0;
  let quemados = 0;
  const valores = [];
  for (let y = 0; y < LADO; y++) {
    for (let x = 0; x < LADO; x++) {
      const i = y * LADO + x;
      const l = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
      lum[i] = l;
      if ((x - c) ** 2 + (y - c) ** 2 <= c * c) {
        dentro[i] = 1;
        n++;
        suma += l;
        if (l > 245) quemados++;
        valores.push(l);
      }
    }
  }
  const brillo = suma / n;
  const fraccionQuemada = quemados / n;

  // ---- 1. Luz
  const luz = brillo >= UMBRALES.luzMin && brillo <= UMBRALES.luzMax && fraccionQuemada <= UMBRALES.quemadoMax;

  // ---- 2. Ojo: el 12 % de píxeles más oscuros debería formar un círculo compacto (iris/pupila)
  valores.sort((a, b) => a - b);
  const umbralOscuro = valores[Math.floor(valores.length * 0.12)];
  let sx = 0, sy = 0, k = 0, sumaOscuro = 0;
  for (let i = 0; i < lum.length; i++) {
    if (dentro[i] && lum[i] <= umbralOscuro) {
      sx += i % LADO;
      sy += Math.floor(i / LADO);
      sumaOscuro += lum[i];
      k++;
    }
  }
  const cx = sx / k;
  const cy = sy / k;
  let vx = 0, vy = 0;
  for (let i = 0; i < lum.length; i++) {
    if (dentro[i] && lum[i] <= umbralOscuro) {
      vx += (i % LADO - cx) ** 2;
      vy += (Math.floor(i / LADO) - cy) ** 2;
    }
  }
  const dispersion = Math.sqrt((vx + vy) / (2 * k)) / LADO; // qué tan repartido está lo oscuro
  const radio12 = Math.sqrt(k / Math.PI) / LADO; // radio que tendría si fuera un disco
  const distanciaCentro = Math.hypot(cx - c, cy - c) / LADO;
  // Un iris es compacto; pelo, pestañas o fondo oscuro quedan repartidos.
  const hayIris = dispersion / radio12 <= UMBRALES.compactoMax;
  const centrado = hayIris && distanciaCentro <= UMBRALES.centradoMax;

  // ---- 3. Distancia: medimos el iris "rellenando" la mancha oscura desde su centro
  const mediaOscuro = sumaOscuro / k;
  const mediana = valores[Math.floor(valores.length / 2)];
  const radio = radioMancha(lum, dentro, cx, cy, mediaOscuro + (mediana - mediaOscuro) * 0.5);
  let distancia = 'ok';
  if (radio < UMBRALES.irisMin) distancia = 'lejos';
  else if (radio > UMBRALES.irisMax) distancia = 'cerca';

  // ---- 4. Ojo abierto: zonas claras a la izquierda y derecha del iris
  const r = Math.max(radio, radio12) * LADO;
  const lado1 = promedioZona(lum, dentro, cx - 2.2 * r, cy, r * 0.6);
  const lado2 = promedioZona(lum, dentro, cx + 2.2 * r, cy, r * 0.6);
  const abierto =
    Math.max(lado1 ?? 0, lado2 ?? 0) - mediaOscuro >= UMBRALES.contrasteBlanco;

  // ---- 5. Enfoque: varianza del laplaciano (bordes nítidos = valor alto)
  let sl = 0, sl2 = 0, m = 0;
  for (let y = 1; y < LADO - 1; y++) {
    for (let x = 1; x < LADO - 1; x++) {
      const i = y * LADO + x;
      if (!dentro[i]) continue;
      const lap = 4 * lum[i] - lum[i - 1] - lum[i + 1] - lum[i - LADO] - lum[i + LADO];
      sl += lap;
      sl2 += lap * lap;
      m++;
    }
  }
  const nitidez = sl2 / m - (sl / m) ** 2;
  const enfocado = nitidez >= UMBRALES.nitidezMin;

  // ---- 6. Quieto: diferencia con el cuadro anterior
  let movimiento = 0;
  if (enVivo && anterior) {
    let d = 0;
    for (let i = 0; i < lum.length; i++) if (dentro[i]) d += Math.abs(lum[i] - anterior[i]);
    movimiento = d / n;
  }
  if (enVivo) anterior = lum;
  const quieto = movimiento <= UMBRALES.movimientoMax;

  const checks = { ojo: hayIris, luz, centrado, distancia: distancia === 'ok', abierto, enfocado, quieto };
  const valoresMedidos = { brillo, fraccionQuemada, radio, distanciaCentro, compacto: dispersion / radio12, nitidez, movimiento };

  // Mensaje según prioridad: lo más importante primero.
  let clave = 'listo';
  if (brillo < UMBRALES.luzMin) clave = 'oscuro';
  else if (brillo > UMBRALES.luzMax || fraccionQuemada > UMBRALES.quemadoMax) clave = 'brillo';
  else if (!hayIris) clave = 'sinOjo';
  else if (!centrado) clave = 'centrar';
  else if (distancia === 'lejos') clave = 'acercar';
  else if (distancia === 'cerca') clave = 'alejar';
  else if (!abierto) clave = 'abrir';
  else if (!quieto) clave = 'quieto';
  else if (!enfocado) clave = 'enfoque';

  return { listo: clave === 'listo', clave, checks, valores: valoresMedidos };
}

/**
 * Radio (fracción del lado) de la mancha oscura conectada que empieza en el punto más
 * oscuro cerca de (cx, cy): se "rellena" como el balde de pintura de un programa de dibujo.
 */
function radioMancha(lum, dentro, cx, cy, umbral) {
  let semilla = -1, minimo = Infinity;
  for (let y = Math.max(0, Math.round(cy) - 5); y <= Math.min(LADO - 1, Math.round(cy) + 5); y++) {
    for (let x = Math.max(0, Math.round(cx) - 5); x <= Math.min(LADO - 1, Math.round(cx) + 5); x++) {
      const i = y * LADO + x;
      if (dentro[i] && lum[i] < minimo) { minimo = lum[i]; semilla = i; }
    }
  }
  if (semilla < 0) return 0;
  const visto = new Uint8Array(LADO * LADO);
  const pila = [semilla];
  visto[semilla] = 1;
  let area = 0;
  while (pila.length) {
    const i = pila.pop();
    area++;
    const x = i % LADO;
    for (const j of [i - 1, i + 1, i - LADO, i + LADO]) {
      if (j < 0 || j >= LADO * LADO || visto[j] || !dentro[j]) continue;
      if ((j === i - 1 && x === 0) || (j === i + 1 && x === LADO - 1)) continue;
      if (lum[j] <= umbral) { visto[j] = 1; pila.push(j); }
    }
  }
  return Math.sqrt(area / Math.PI) / LADO;
}

/** Brillo promedio de un círculo pequeño (solo píxeles dentro del círculo guía). */
function promedioZona(lum, dentro, x0, y0, r) {
  let s = 0, n = 0;
  for (let y = Math.max(0, Math.floor(y0 - r)); y <= Math.min(LADO - 1, y0 + r); y++) {
    for (let x = Math.max(0, Math.floor(x0 - r)); x <= Math.min(LADO - 1, x0 + r); x++) {
      const i = y * LADO + x;
      if (dentro[i] && (x - x0) ** 2 + (y - y0) ** 2 <= r * r) {
        s += lum[i];
        n++;
      }
    }
  }
  return n > 3 ? s / n : null;
}

/** Olvida el cuadro anterior (al encender o cambiar de cámara). */
export function reiniciarGuia() {
  anterior = null;
}
