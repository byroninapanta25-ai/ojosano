// =====================================================================
// resultado.js — Convierte el análisis en un semáforo.
//
// Reglas (umbral 70 %):
//   VERDE    → "normal" ≥ 70 %
//   ROJO     → "catarata" u "ojo_rojo" ≥ 70 %
//   AMARILLO → la foto no es confiable, por alguno de estos motivos:
//      noOjo   → la foto no parece un ojo (detector o reglas de la guía)
//      dudoso  → el modelo cambia de opinión entre las fotos y sus espejos
//      baja    → ninguna clase llega al 70 %
//
// Con los dos ojos, el resumen toma el color más serio: rojo > amarillo > verde.
// =====================================================================

export const UMBRAL = 0.7;
export const ACUERDO_MINIMO = 0.75; // con 2 vistas: las dos deben elegir la misma clase

// Clases que, si superan el umbral, recomiendan consulta.
const CLASES_CON_SIGNOS = ['catarata', 'ojo_rojo'];

/**
 * @param analisis  lo que devuelve analizarFotos() de modelo.js
 * @param opciones  { pareceOjo: boolean (reglas de la guía), umbralOjo: number|null }
 * @returns {{ color, clase, confianza, motivo: null|'noOjo'|'dudoso'|'baja' }}
 */
export function calcularSemaforo(analisis, opciones = {}) {
  const probabilidades = analisis.probabilidades ?? analisis;
  let clase = null;
  let confianza = -1;
  for (const [nombre, p] of Object.entries(probabilidades)) {
    if (p > confianza) {
      clase = nombre;
      confianza = p;
    }
  }

  // ¿Es un ojo? Si hay detector entrenado manda el detector; si no, las reglas de la guía.
  let esOjo = true;
  if (typeof analisis.esOjo === 'number' && typeof opciones.umbralOjo === 'number') {
    esOjo = analisis.esOjo >= opciones.umbralOjo;
  } else if (opciones.pareceOjo === false) {
    esOjo = false;
  }

  let motivo = null;
  if (!esOjo) motivo = 'noOjo';
  else if ((analisis.acuerdo ?? 1) < ACUERDO_MINIMO) motivo = 'dudoso';
  else if (confianza < UMBRAL) motivo = 'baja';

  let color = 'amarillo';
  if (!motivo) {
    if (clase === 'normal') color = 'verde';
    else if (CLASES_CON_SIGNOS.includes(clase)) color = 'rojo';
  }
  return { color, clase, confianza, motivo };
}

const GRAVEDAD = { verde: 0, amarillo: 1, rojo: 2 };

/** Color del resumen cuando se revisaron varios ojos: el más serio. */
export function colorResumen(resultados) {
  return resultados.reduce(
    (peor, r) => (GRAVEDAD[r.color] > GRAVEDAD[peor] ? r.color : peor),
    'verde'
  );
}
