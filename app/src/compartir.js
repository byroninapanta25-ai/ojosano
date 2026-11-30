// =====================================================================
// compartir.js — Envía la foto recortada y el resultado al especialista.
//
// Es la ÚNICA salida de datos de la app, y solo ocurre si la persona
// toca "Enviar al especialista".
//
// 1. Si el celular lo permite, usa la Web Share API (abre WhatsApp, correo…).
// 2. Si no, descarga la imagen y copia el texto al portapapeles.
// =====================================================================

import { TEXTOS } from './textos.js';

/** Convierte el <canvas> en un archivo JPG. */
function canvasAArchivo(canvas, nombre) {
  return new Promise((resolver) => {
    canvas.toBlob(
      (blob) => resolver(new File([blob], nombre, { type: 'image/jpeg' })),
      'image/jpeg',
      0.92
    );
  });
}

/**
 * @param canvas     foto recortada (224 × 224)
 * @param resultado  { clase, confianza }
 * @returns un mensaje para mostrar en pantalla, o null si se compartió bien
 */
export async function compartirResultado(canvas, resultado) {
  const ahora = new Date();
  const fecha = ahora.toLocaleString('es-EC', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const texto = TEXTOS.compartir.mensaje({
    fecha,
    clase: TEXTOS.clases[resultado.clase] ?? resultado.clase,
    confianza: Math.round(resultado.confianza * 100),
  });

  // Nombre de archivo sin datos personales, solo la fecha.
  const sello = ahora.toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const archivo = await canvasAArchivo(canvas, `ojosano-${sello}.jpg`);

  // 0) Dentro del APK de Android: menú de compartir del sistema.
  if (window.OjoSanoAndroid) {
    const base64 = canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
    window.OjoSanoAndroid.compartir(base64, archivo.name, texto, TEXTOS.compartir.titulo);
    return null;
  }

  // 1) Web Share API con archivo
  if (navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({
        files: [archivo],
        title: TEXTOS.compartir.titulo,
        text: texto,
      });
      return null;
    } catch (error) {
      // La persona cerró el menú de compartir: no es un error.
      if (error.name === 'AbortError') return TEXTOS.compartir.cancelado;
      // Cualquier otro problema: seguimos con el respaldo.
    }
  }

  // 2) Respaldo: descargar la imagen y copiar el texto.
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = archivo.name;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000);

  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    // Si no se puede copiar, al menos la imagen ya se descargó.
  }
  return TEXTOS.compartir.descargado;
}
