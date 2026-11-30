// =====================================================================
// feria.js — Contador del modo feria y código QR para descargar la app.
//
// El contador guarda SOLO números (cuántas personas y de qué color salió),
// nunca fotos ni datos personales, y se pone en cero cada día.
// =====================================================================

import QRCode from 'qrcode';

// Dónde se descarga la app (APK de Android e IPA de iPhone).
export const URL_DESCARGA = 'https://github.com/byroninapanta25-ai/ojosano/releases';

const CLAVE = 'ojosano.feria.contador';
const hoy = () => new Date().toLocaleDateString('en-CA'); // AAAA-MM-DD

export function leerContador() {
  const vacio = { fecha: hoy(), personas: 0, verde: 0, amarillo: 0, rojo: 0 };
  try {
    const c = JSON.parse(localStorage.getItem(CLAVE));
    return c?.fecha === hoy() ? { ...vacio, ...c } : vacio;
  } catch {
    return vacio;
  }
}

export function sumarPersona(color) {
  const c = leerContador();
  c.personas++;
  if (color in c) c[color]++;
  try {
    localStorage.setItem(CLAVE, JSON.stringify(c));
  } catch {
    /* sin almacenamiento: el contador no se guarda */
  }
  return c;
}

export function reiniciarContador() {
  try {
    localStorage.removeItem(CLAVE);
  } catch {
    /* nada que borrar */
  }
}

/** Dibuja el QR en un <canvas> (funciona sin internet). */
export async function dibujarQR(canvas, url = URL_DESCARGA) {
  await QRCode.toCanvas(canvas, url, {
    width: 220,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#0a3d3d', light: '#ffffff' },
  });
}
