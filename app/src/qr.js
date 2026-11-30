// =====================================================================
// qr.js — Código QR para descargar la app (funciona sin internet).
// =====================================================================

import QRCode from 'qrcode';

// Dónde se descarga la app (APK de Android e IPA de iPhone).
export const URL_DESCARGA = 'https://github.com/byroninapanta25-ai/ojosano/releases';

export async function dibujarQR(canvas, url = URL_DESCARGA) {
  await QRCode.toCanvas(canvas, url, {
    width: 220,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#0a3d3d', light: '#ffffff' },
  });
}
