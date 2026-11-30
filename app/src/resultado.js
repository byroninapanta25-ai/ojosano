// =====================================================================
// resultado.js — Convierte las probabilidades en un semáforo.
//
// Reglas de la especificación (umbral 70 %):
//   VERDE    → "normal" ≥ 70 %
//   ROJO     → "catarata" u "ojo_rojo" ≥ 70 %
//   AMARILLO → ninguna clase llega al 70 % (foto no concluyente)
// =====================================================================

export const UMBRAL = 0.7;

// Clases que, si superan el umbral, recomiendan consulta.
const CLASES_CON_SIGNOS = ['catarata', 'ojo_rojo'];

/**
 * @param {Object} probabilidades  ej. { normal: 0.1, catarata: 0.85, ojo_rojo: 0.05 }
 * @returns {{ color: 'verde'|'amarillo'|'rojo', clase: string, confianza: number }}
 */
export function calcularSemaforo(probabilidades) {
  // Buscamos la clase con mayor probabilidad.
  let clase = null;
  let confianza = -1;
  for (const [nombre, p] of Object.entries(probabilidades)) {
    if (p > confianza) {
      clase = nombre;
      confianza = p;
    }
  }

  let color = 'amarillo';
  if (confianza >= UMBRAL) {
    if (clase === 'normal') color = 'verde';
    else if (CLASES_CON_SIGNOS.includes(clase)) color = 'rojo';
  }

  return { color, clase, confianza };
}
