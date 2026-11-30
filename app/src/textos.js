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

export const TEXTOS = {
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
  },

  prueba: {
    banner:
      'MODELO DE PRUEBA: los resultados son aleatorios. Reemplázalo por el modelo entrenado antes de la feria.',
  },

  offline: {
    listo: 'OjoSano ya funciona sin internet en este celular.',
  },
};
