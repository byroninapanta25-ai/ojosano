// =====================================================================
// textos.js — TODOS los textos que ve la persona usuaria, en un solo lugar.
//
// Regla fija del proyecto: OjoSano es TAMIZAJE, NUNCA diagnóstico.
// - Ningún texto puede afirmar que la persona tiene una enfermedad.
// - No usar "usted tiene" ni presentar el resultado como diagnóstico.
// - Los textos marcados como OBLIGATORIOS no se cambian sin revisión del tutor.
//
// Para revisar los textos automáticamente:  npm run revisar-textos
// =====================================================================

import { QU } from './textos_kichwa.js';

export const ES = {
  app: {
    nombre: 'OjoSano',
    lema: 'Tamizaje ocular con inteligencia artificial',
  },

  inicio: {
    descripcion:
      'OjoSano toma una foto de tu ojo y la analiza aquí mismo, en tu celular, para buscar signos visibles de catarata u ojo rojo. Si ve algo, te recomienda acudir a un especialista.',
    privacidad: 'Tu foto no sale del celular a menos que tú decidas compartirla.',
    cargando: 'Preparando el analizador…',
    listo: 'Listo para empezar',
    errorModelo:
      'No se pudo cargar el analizador. Revisa tu conexión y vuelve a abrir la app.',
    botonEmpezar: 'Empezar',
    acercaDe: 'Acerca de OjoSano',
    demoActivado: 'Modo demo activado',
    demoDesactivado: 'Modo demo desactivado',
  },

  aviso: {
    titulo: 'Antes de empezar',
    // OBLIGATORIO (no cambiar sin revisión del tutor)
    textoObligatorio:
      'OjoSano es un proyecto escolar de tamizaje. No da diagnósticos ni reemplaza a un oftalmólogo u optometrista.',
    detalle:
      'El resultado es solo una orientación. Si tienes dolor, molestias o cambios en tu visión, acude a un especialista aunque la app no muestre signos.',
    casilla: 'Entiendo',
    botonContinuar: 'Continuar',
    botonDosOjos: 'Revisar los dos ojos',
    botonUnOjo: 'Solo un ojo',
  },

  ojos: {
    derecho: 'Ojo derecho',
    izquierdo: 'Ojo izquierdo',
    demo: 'Foto de demo',
    galeria: 'Foto de la galería',
    paso: (ojo, n, total) => (total > 1 ? `${ojo} · ${n} de ${total}` : ojo),
    // Pausa entre un ojo y el otro (también se lee en voz alta).
    siguiente: (listo, siguiente) => `${listo} listo. Ahora el ${siguiente.toLowerCase()}.`,
    saltar: 'Terminar con un solo ojo',
    consejoDerecho: 'Mira la cámara con tu ojo derecho y tápate el izquierdo con la mano.',
    consejoIzquierdo: 'Ahora mira la cámara con tu ojo izquierdo y tápate el derecho.',
  },

  captura: {
    titulo: 'Toma la foto',
    comoTitulo: 'Cómo tomarte la foto',
    consejos: [
      'Ponte frente a una ventana o una luz, sin flash.',
      'Sostén el celular a unos 10 a 15 cm del ojo.',
      'Abre bien el ojo y míralo dentro del círculo.',
      'Quédate quieto: la foto se toma sola cuando todo está bien.',
    ],
    botonDisparo: 'Tomar foto ahora',
    botonGaleria: 'Subir foto de la galería',
    cambiarCamara: 'Cambiar cámara',
    camaraFrontal: 'Cámara: frontal (selfie)',
    camaraTrasera: 'Cámara: trasera',
    vozSi: 'Voz: sí',
    vozNo: 'Voz: no',
    linternaSi: 'Linterna: sí',
    linternaNo: 'Linterna: no',
    analizandoVarias: 'Analizando varias fotos…',
    sinCamara:
      'No pudimos abrir la cámara aquí. Toca "Subir foto de la galería": en el celular también te deja tomar la foto con la cámara.',
    analizando: 'Analizando…',
    volver: 'Volver al inicio',
  },

  // Mensajes de la guía en vivo (guia.js). Cortos: se leen en voz alta.
  guia: {
    esperando: 'Encendiendo la cámara…',
    oscuro: 'Busca más luz',
    brillo: 'Demasiada luz: evita el flash o el sol directo',
    sinOjo: 'Pon tu ojo dentro del círculo',
    centrar: 'Centra el ojo en el círculo',
    acercar: 'Acerca un poco el celular',
    alejar: 'Aleja un poco el celular',
    abrir: 'Abre bien el ojo',
    quieto: 'Quédate quieto',
    enfoque: 'Está borroso: mantén el celular quieto',
    listo: '¡Perfecto! No te muevas',
    tomada: 'Foto tomada',
    ayudaManual: '¿No se toma sola? Usa el botón "Tomar foto ahora".',
    // Etiquetas de los indicadores
    chipLuz: 'Luz',
    chipCentrado: 'Centrado',
    chipDistancia: 'Distancia',
    chipAbierto: 'Ojo abierto',
    chipEnfoque: 'Enfoque',
  },

  demo: {
    titulo: 'Modo demo',
    descripcion:
      'Fotos del conjunto de prueba del dataset público (Bitto y Ahmed, 2024, CC BY 4.0). Toca una para analizarla.',
    vacio:
      'Todavía no hay fotos de demo. Copia las 9 fotos y el archivo demo.json en app/public/demo/.',
    // Prueba de paridad: compara la clase de Python (cuaderno 03) con la del navegador.
    paridad: (python, navegador) =>
      python === navegador
        ? `Paridad ✓ Python y navegador coinciden (${python}).`
        : `Paridad ✗ Python: ${python} · navegador: ${navegador}.`,
  },

  resultado: {
    titulo: 'Resultado del tamizaje',
    // OBLIGATORIOS (no cambiar sin revisión del tutor)
    verde:
      'No se observan signos visibles en esta foto. Esto no reemplaza un control visual periódico.',
    amarillo:
      'No pudimos analizar bien la foto. Intenta de nuevo con mejor luz o consulta a un especialista.',
    rojo: 'Se observan signos que conviene revisar. Te recomendamos acudir a un oftalmólogo.',

    // Motivos de "Foto no concluyente" (se muestran debajo del texto obligatorio).
    motivos: {
      noOjo: 'La foto no parece un ojo. Acerca el celular y pon el ojo dentro del círculo.',
      dudoso: 'El analizador cambió de opinión entre las fotos. Repite la foto con buena luz y sin moverte.',
      baja: 'El analizador no está seguro con esta foto. Repite la foto con buena luz.',
    },
    resumenTitulo: 'Resumen',
    porOjo: 'Resultado por ojo',
    verCalor: 'Ver dónde miró la IA',
    ocultarCalor: 'Ver la foto sin colores',
    explicaCalor:
      'Las zonas rojas y amarillas son las que más pesaron en el análisis. Si están fuera del ojo, la foto no es confiable.',
    tiempoVarias: (vistas, ms) =>
      vistas === 1
        ? `Se analizó 1 imagen aquí mismo, en tu celular, en ${ms} ms.`
        : `Se analizaron ${vistas} imágenes aquí mismo, en tu celular, en ${ms} ms.`,
    volviendo: (s) => `Volviendo a la presentación en ${s} s`,
    etiquetaVerde: 'Sin signos visibles',
    etiquetaAmarillo: 'Foto no concluyente',
    etiquetaRojo: 'Conviene revisar',
    confianza: 'Confianza del modelo por clase',
    tiempo: (ms) => `Análisis hecho en tu celular en ${ms} ms`,
    botonRepetir: 'Tomar otra foto',
    botonCompartir: 'Enviar al especialista',
    botonInicio: 'Volver al inicio',
  },

  // Nombres de las clases tal como se muestran en pantalla.
  // La clave debe coincidir con el orden guardado en public/model/labels.json.
  clases: {
    normal: 'Normal',
    catarata: 'Signos de catarata',
    ojo_rojo: 'Signos de ojo rojo',
  },

  compartir: {
    // Texto que acompaña a la foto cuando se comparte.
    mensaje: ({ fecha, clase, confianza }) =>
      `OjoSano (proyecto escolar de tamizaje, no es un diagnóstico)\n` +
      `Fecha: ${fecha}\n` +
      `Resultado del tamizaje: ${clase} (confianza ${confianza} %)\n` +
      `Solicito una revisión por un especialista.`,
    // Con uno o dos ojos: una línea por ojo.
    mensajeOjos: ({ fecha, lineas }) =>
      `OjoSano (proyecto escolar de tamizaje, no es un diagnóstico)\n` +
      `Fecha: ${fecha}\n` +
      lineas.map((l) => `${l.ojo}: ${l.etiqueta} (${l.clase}, confianza ${l.confianza} %)`).join('\n') +
      `\nSolicito una revisión por un especialista.`,
    titulo: 'Foto de OjoSano para revisión',
    descargado:
      'Tu navegador no permite compartir directamente. Descargamos la foto: envíala por WhatsApp o correo junto con el texto copiado.',
    copiado: 'Texto copiado al portapapeles.',
    cancelado: 'No se compartió nada.',
  },

  acerca: {
    titulo: 'Acerca de OjoSano',
    proposito:
      'OjoSano es un proyecto escolar para la feria de Salcedo, Ecuador. Es una herramienta de tamizaje, no de diagnóstico.',
    modelo: 'Modelo',
    version: 'Versión',
    exactitud: 'Exactitud en el conjunto de prueba',
    sensCatarata: 'Sensibilidad para catarata',
    sensOjoRojo: 'Sensibilidad para ojo rojo',
    especificidad: 'Normal bien clasificado en fotos propias de celular',
    sinMedir: 'aún no medido',
    dataset:
      'Datos: "Image Dataset on Eye Diseases Classification", Mendeley Data v2 (Bitto y Ahmed, 2024), DOI 10.17632/n9zp473wfw.2, licencia CC BY 4.0.',
    privacidad:
      'Privacidad: el análisis ocurre en tu celular. La app no guarda fotos, no usa analítica ni cookies de seguimiento y no pide datos personales.',
    equipoTitulo: 'Equipo',
    // TODO (equipo): poner los nombres reales del equipo.
    equipo: ['Estudiante 1', 'Estudiante 2', 'Estudiante 3'],
    tutor: 'Tutor: Paulo Navas',
    // TODO (equipo): poner el nombre del especialista cuando dé su aval.
    aval: 'Aval del especialista: pendiente',
    codigo: 'Código bajo licencia MIT.',
    cerrar: 'Cerrar',
    herramientas: 'Herramientas para la feria',
    botonFeria: 'Modo feria (presentación)',
    botonVoluntarios: 'Modo voluntarios (fotos para mejorar el modelo)',
    detector: 'Detector de "¿es un ojo?"',
    detectorSi: 'activo',
    detectorNo: 'no instalado',
    traduccion: 'Traducción al kichwa: borrador, pendiente de revisión por una persona hablante.',
  },

  idioma: {
    etiqueta: 'Idioma',
    es: 'Español',
    qu: 'Kichwa',
  },

  feria: {
    titulo: 'OjoSano',
    lema: 'Revisa tus ojos con inteligencia artificial',
    pasos: [
      ['📷', 'Toma una foto de tu ojo', 'La app te guía con voz y la foto se toma sola.'],
      ['🧠', 'La IA la analiza', 'En el mismo celular, sin internet, en menos de un segundo.'],
      ['🚦', 'Mira el semáforo', 'Verde, amarillo o rojo, y te dice si conviene ir al especialista.'],
    ],
    contador: 'Personas revisadas hoy',
    verdes: 'sin signos',
    amarillos: 'repetir foto',
    rojos: 'conviene revisar',
    descarga: 'Descarga la app',
    descargaNota: 'Escanea con la cámara del celular',
    botonEmpezar: 'Empezar',
    salir: 'Salir del modo feria',
    reiniciar: 'Poner el contador en cero',
    reiniciado: 'Contador en cero.',
    activado: 'Modo feria activado',
    desactivado: 'Modo feria desactivado',
    aviso: 'Proyecto escolar de tamizaje. No da diagnósticos.',
  },

  voluntarios: {
    titulo: 'Modo voluntarios',
    descripcion:
      'Sirve para juntar fotos reales de celular y medir (y mejorar) el modelo. Las fotos se guardan solo en este celular hasta que las descargues.',
    reglas: [
      'Pide permiso a cada persona. Si es menor de edad, también a su representante.',
      'No escribas nombres: cada foto se guarda solo con un número.',
      'Elige qué ojo es según lo que sabe la persona, no según la app.',
    ],
    consentimiento: 'La persona (y su representante, si es menor) aceptó que su foto se use para mejorar OjoSano.',
    etiquetaTitulo: '¿Cómo es este ojo?',
    etiquetas: {
      normal: 'Sano (sin problemas conocidos)',
      catarata: 'Catarata confirmada por un médico',
      ojo_rojo: 'Ojo rojo en este momento',
    },
    guardadas: (n) => (n === 1 ? '1 foto guardada' : `${n} fotos guardadas`),
    botonTomar: 'Tomar fotos',
    botonDescargar: 'Descargar fotos (.zip)',
    botonBorrar: 'Borrar todas las fotos',
    confirmarBorrar: 'Toca otra vez para borrar todas las fotos.',
    borradas: 'Fotos borradas.',
    guardada: (n) => `Foto guardada para mejorar el modelo (${n}).`,
    sinFotos: 'Todavía no hay fotos guardadas.',
    activo: 'Modo voluntarios',
    salir: 'Salir del modo voluntarios',
    compartirTitulo: 'Fotos de voluntarios de OjoSano',
    compartirTexto: 'Fotos de voluntarios para medir el modelo de OjoSano (con consentimiento).',
  },

  prueba: {
    banner:
      'MODELO DE PRUEBA: los resultados son aleatorios. Reemplázalo por el modelo entrenado antes de la feria.',
  },

  offline: {
    listo: 'OjoSano ya funciona sin internet en este celular.',
  },
};

// ---------------------------------------------------------------------
// Idiomas: el español es la base. Otros idiomas (textos_kichwa.js) solo
// traen lo que está traducido; lo que falta se muestra en español.
// ---------------------------------------------------------------------

const IDIOMAS = { es: ES, qu: QU };
let idiomaActual = 'es';

export function cambiarIdioma(codigo) {
  idiomaActual = IDIOMAS[codigo] ? codigo : 'es';
  document.documentElement.lang = idiomaActual === 'qu' ? 'qu' : 'es';
}
export function idioma() {
  return idiomaActual;
}

function buscar(obj, ruta) {
  return ruta.reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

// TEXTOS.seccion.clave devuelve el texto del idioma elegido (o el español).
function proxy(ruta) {
  return new Proxy(
    {},
    {
      get(_, clave) {
        if (typeof clave === 'symbol') return undefined;
        const r = [...ruta, clave];
        const base = buscar(ES, r);
        const traducido = idiomaActual === 'es' ? undefined : buscar(IDIOMAS[idiomaActual], r);
        const valor = traducido ?? base;
        if (valor && typeof valor === 'object' && !Array.isArray(valor)) return proxy(r);
        return valor;
      },
    }
  );
}

export const TEXTOS = proxy([]);
