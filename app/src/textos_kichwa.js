// =====================================================================
// textos_kichwa.js — Textos en kichwa (Ecuador, kichwa unificado).
//
// ⚠️ BORRADOR hecho con ayuda de IA: debe revisarlo una persona que hable
// kichwa ANTES de la feria (sobre todo los textos OBLIGATORIOS).
// Lo que no está aquí se muestra en español (ver textos.js).
//
// Misma estructura que ES en textos.js. Para corregir: cambia solo el texto
// entre comillas, no las claves.
// =====================================================================

export const QU = {
  app: {
    lema: 'Ñawikunata yachaywan rikuna',
  },

  inicio: {
    descripcion:
      'OjoSano kanpak ñawimanta shuk fotota hapin, kay celularllapitak rikun, catarata, puka ñawi unkuy rikurikukta maskankapak. Imatapash rikukpika, ñawi hampikman rinata willan.',
    privacidad: 'Kanpak fotoka celularmanta mana llukshinchu, kikin munakpillami kachanki.',
    cargando: 'Rikukta allichikun…',
    listo: 'Kallarinkapak listo',
    errorModelo: 'Rikukta mana churay ushashkachu. Internetta rikupay, appta kutin paskapay.',
    botonEmpezar: 'Kallariy',
    acercaDe: 'OjoSanomanta',
  },

  aviso: {
    titulo: 'Manara kallarishpa',
    // OBLIGATORIO (revisar con hablante y con el tutor)
    textoObligatorio:
      'OjoSano yachakukkunapak tamizaje llamkaymi. Mana unkuyta riksichinchu, ñawi hampikta mana rantinchu.',
    detalle:
      'Kay tukuchika shuk yanapallami. Nanaykuna, mana alli rikushpa kakpika, ñawi hampikman riy, app imatapash mana rikuchikpipash.',
    casilla: 'Hamutani',
    botonContinuar: 'Katiy',
    botonDosOjos: 'Ishkay ñawita rikuna',
    botonUnOjo: 'Shuk ñawillata',
  },

  ojos: {
    derecho: 'Paña ñawi',
    izquierdo: 'Lluki ñawi',
    demo: 'Rikuchina foto',
    galeria: 'Galeriamanta foto',
    siguiente: (listo, siguiente) => `${listo} listo. Kunanka ${siguiente.toLowerCase()}.`,
    saltar: 'Shuk ñawillawan tukuchina',
    consejoDerecho: 'Paña ñawiwan camarata rikuy, lluki ñawita makiwan pakay.',
    consejoIzquierdo: 'Kunanka lluki ñawiwan camarata rikuy, paña ñawita pakay.',
  },

  captura: {
    titulo: 'Fotota hapiy',
    comoTitulo: 'Imashina fotota hapina',
    consejos: [
      'Shuk ventana ñawpakpi, achik ñawpakpi shayari, flash illak.',
      'Celularta ñawimanta 10 - 15 cm karupi hapiy.',
      'Ñawita alli paskay, muyu ukupi rikuy.',
      'Ama kuyuychu: tukuy alli kakpi, fotoka kikinllatak hapirin.',
    ],
    botonDisparo: 'Kunanllatak fotota hapiy',
    botonGaleria: 'Galeriamanta fotota churay',
    vozSi: 'Rimay: ari',
    vozNo: 'Rimay: mana',
    linternaSi: 'Achik: ari',
    linternaNo: 'Achik: mana',
    analizando: 'Rikukun…',
    analizandoVarias: 'Tawka fotokunata rikukun…',
    volver: 'Kallariman tikray',
  },

  guia: {
    esperando: 'Camarata paskakun…',
    oscuro: 'Ashtawan achikta maskay',
    brillo: 'Yapa achikmi: flashta, intita ama churaychu',
    sinOjo: 'Ñawita muyu ukupi churay',
    centrar: 'Ñawita muyu chawpipi churay',
    acercar: 'Celularta ashalla kuchuyachiy',
    alejar: 'Celularta ashalla karuyachiy',
    abrir: 'Ñawita alli paskay',
    quieto: 'Ama kuyuychu',
    enfoque: 'Mana sut rikurinchu: celularta ama kuyuchiychu',
    listo: '¡Alli! Ama kuyuychu',
    tomada: 'Foto hapirishkami',
    chipLuz: 'Achik',
    chipCentrado: 'Chawpipi',
    chipDistancia: 'Karuyay',
    chipAbierto: 'Paskashka ñawi',
    chipEnfoque: 'Sut',
  },

  resultado: {
    titulo: 'Tamizaje tukuchi',
    // OBLIGATORIOS (revisar con hablante y con el tutor)
    verde: 'Kay fotopika mana imapash unkuy rikurinchu. Chaymanta, ñawikunata rikuchinataka ama sakinkichu.',
    amarillo: 'Fotota mana alli rikuy ushashkanchikchu. Ashtawan achikwan kutin hapiy, mana kashpaka ñawi hampikman riy.',
    rojo: 'Rikunayuk unkuykunami rikurin. Ñawi hampikman rinata munanchik.',
    motivos: {
      noOjo: 'Kay fotoka mana ñawi shinachu rikurin. Celularta kuchuyachiy, ñawita muyu ukupi churay.',
      dudoso: 'Rikukka fotokunapi shuk shina mana nirkachu. Alli achikwan, mana kuyushpa kutin hapiy.',
      baja: 'Rikukka kay fotowanka mana allichu yachan. Alli achikwan kutin hapiy.',
    },
    resumenTitulo: 'Tukuchi',
    porOjo: 'Sapan ñawi tukuchi',
    verCalor: 'IA maypi rikushkata rikuy',
    ocultarCalor: 'Fotota tullpuykuna illak rikuy',
    etiquetaVerde: 'Mana unkuy rikurinchu',
    etiquetaAmarillo: 'Foto mana alli rikurinchu',
    etiquetaRojo: 'Rikuchinami kan',
    confianza: 'Rikukpak shunku sapan clasepi',
    botonRepetir: 'Shuk fotota hapiy',
    botonCompartir: 'Ñawi hampikman kachay',
    botonInicio: 'Kallariman tikray',
  },

  clases: {
    normal: 'Alli',
    catarata: 'Catarata rikurin',
    ojo_rojo: 'Puka ñawi rikurin',
  },

  idioma: {
    etiqueta: 'Shimi',
  },

  feria: {
    lema: 'Ñawikunata yachaywan rikuchiy',
    pasos: [
      ['📷', 'Ñawimanta fotota hapiy', 'App rimaywan yanapan, fotoka kikinllatak hapirin.'],
      ['🧠', 'IA rikun', 'Kikin celularpi, internet illak, shuk segundo ukupi.'],
      ['🚦', 'Semaforota rikuy', 'Waylla, karwa, puka: ñawi hampikman rinachu kan willan.'],
    ],
    contador: 'Kunan punchapi rikushka runakuna',
    verdes: 'mana unkuy',
    amarillos: 'kutin hapina',
    rojos: 'rikuchina',
    descarga: 'Appta uriyachiy',
    descargaNota: 'Celularpak camarawan rikuy',
    botonEmpezar: 'Kallariy',
    aviso: 'Yachakukkunapak tamizaje. Mana unkuyta riksichinchu.',
  },
};
