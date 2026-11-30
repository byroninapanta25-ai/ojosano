// =====================================================================
// calor.js — Dibuja el "mapa de calor": dónde miró la IA para decidir.
//
// El modelo resume la foto en una cuadrícula de 7 × 7 zonas. Para la clase
// ganadora, cada zona tiene un peso (0 = no importó, 1 = lo que más pesó).
// Aquí se pinta encima de la foto: transparente → amarillo → rojo.
// =====================================================================

/** Color para un valor 0..1: [r, g, b, alfa]. */
function colorCalor(v) {
  if (v < 0.25) return [0, 0, 0, 0];
  const t = (v - 0.25) / 0.75;
  const r = 255;
  const g = Math.round(230 * (1 - t));
  const b = 0;
  const alfa = Math.round(70 + 120 * t);
  return [r, g, b, alfa];
}

/**
 * @param destino  <canvas> donde se dibuja (se usa su tamaño)
 * @param foto     <canvas> con la foto analizada
 * @param calor    Float32Array lado × lado con valores 0..1 (o null: solo la foto)
 * @param lado     tamaño de la cuadrícula (7)
 */
export function dibujarFoto(destino, foto, calor = null, lado = 7) {
  const ctx = destino.getContext('2d');
  ctx.clearRect(0, 0, destino.width, destino.height);
  ctx.drawImage(foto, 0, 0, destino.width, destino.height);
  if (!calor) return;

  const mini = document.createElement('canvas');
  mini.width = lado;
  mini.height = lado;
  const mctx = mini.getContext('2d');
  const img = mctx.createImageData(lado, lado);
  for (let i = 0; i < lado * lado; i++) {
    const [r, g, b, a] = colorCalor(calor[i]);
    img.data.set([r, g, b, a], i * 4);
  }
  mctx.putImageData(img, 0, 0);

  // Al agrandar la cuadrícula con suavizado, las zonas se ven como manchas suaves.
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(mini, 0, 0, destino.width, destino.height);
}
