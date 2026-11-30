// =====================================================================
// main.js — Navegación entre pantallas y el flujo de la app.
//
// Flujo:  inicio (o presentación del modo feria) → aviso
//         → captura del ojo derecho → captura del ojo izquierdo → resultado
//         (o "Solo un ojo"; en modo demo se elige una foto de la galería)
//
// Privacidad: las fotos viven solo en memoria y se borran al volver al
// inicio. Solo el modo voluntarios guarda fotos, con permiso, en el celular.
// =====================================================================

import './estilos.css';
import { registerSW } from 'virtual:pwa-register';
import { TEXTOS, cambiarIdioma, idioma } from './textos.js';
import { cargarModelo, calentarModelo, analizarFotos, infoModelo, umbralOjo } from './modelo.js';
import {
  encenderCamara,
  apagarCamara,
  capturarVariasDesdeVideo,
  capturarGrandeDesdeVideo,
  capturarDesdeArchivo,
  capturarDesdeUrl,
  acercar,
  linternaDisponible,
  ponerLinterna,
} from './camara.js';
import { calcularSemaforo, colorResumen } from './resultado.js';
import { analizarCuadro, reiniciarGuia } from './guia.js';
import { compartirResultado, compartirArchivo } from './compartir.js';
import { dibujarFoto } from './calor.js';
import { leerContador, sumarPersona, reiniciarContador, dibujarQR } from './feria.js';
import { guardarFoto, contarFotos, borrarFotos, crearZipFotos } from './voluntarios.js';

// ---------- Estado de la app ----------
const estado = {
  modeloListo: false,
  modoDemo: false,
  modoFeria: false,
  modoVoluntarios: false,
  ojos: ['derecho', 'izquierdo'], // qué ojos se revisan en esta ronda
  indiceOjo: 0, // cuál se está fotografiando
  resultados: [], // [{ ojo, fotos, analisis, semaforo }]
};

const $ = (id) => document.getElementById(id);
const video = $('video');
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Preferencias (se recuerdan solo en este celular) ----------
function leerPreferencia(clave, porDefecto) {
  try {
    const v = localStorage.getItem(`ojosano.${clave}`);
    if (v === null) return porDefecto;
    return v === 'true' ? true : v === 'false' ? false : v;
  } catch {
    return porDefecto;
  }
}
function guardarPreferencia(clave, valor) {
  try {
    localStorage.setItem(`ojosano.${clave}`, String(valor));
  } catch {
    /* sin almacenamiento: no pasa nada */
  }
}

// ---------- Textos: se llenan desde textos.js ----------
function obtenerTexto(ruta) {
  return ruta.split('.').reduce((obj, clave) => obj?.[clave], TEXTOS);
}
function llenarLista(id, elementos, crear) {
  const lista = $(id);
  lista.innerHTML = '';
  elementos.forEach((e) => lista.appendChild(crear(e)));
}
function aplicarTextos() {
  document.querySelectorAll('[data-t]').forEach((el) => {
    const texto = obtenerTexto(el.dataset.t);
    if (typeof texto === 'string') el.textContent = texto;
  });
  document.querySelectorAll('[data-t-aria]').forEach((el) => {
    el.setAttribute('aria-label', obtenerTexto(el.dataset.tAria) ?? '');
  });
  llenarLista('consejos', TEXTOS.captura.consejos, (c) => {
    const li = document.createElement('li');
    li.textContent = c;
    return li;
  });
  llenarLista('voluntarios-reglas', TEXTOS.voluntarios.reglas, (c) => {
    const li = document.createElement('li');
    li.textContent = c;
    return li;
  });
  llenarLista('feria-pasos', TEXTOS.feria.pasos, ([icono, titulo, detalle]) => {
    const li = document.createElement('li');
    li.innerHTML = '<span class="paso-icono" aria-hidden="true"></span><div><b></b><span></span></div>';
    li.querySelector('.paso-icono').textContent = icono;
    li.querySelector('b').textContent = titulo;
    li.querySelector('div span').textContent = detalle;
    return li;
  });
  document.querySelectorAll('[data-idioma]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.idioma === idioma()));
  });
  $('nota-traduccion').hidden = idioma() !== 'qu';
  $('estado-texto').textContent = estado.modeloListo ? TEXTOS.inicio.listo : TEXTOS.inicio.cargando;
  actualizarBotonesGuia();
  actualizarBanner();
}

document.querySelectorAll('[data-idioma]').forEach((b) => {
  b.addEventListener('click', () => {
    cambiarIdioma(b.dataset.idioma);
    guardarPreferencia('idioma', b.dataset.idioma);
    aplicarTextos();
  });
});

// ---------- Mensajes cortos (toast) ----------
let temporizadorToast;
function mostrarToast(texto) {
  const toast = $('toast');
  toast.textContent = texto;
  toast.hidden = false;
  clearTimeout(temporizadorToast);
  temporizadorToast = setTimeout(() => (toast.hidden = true), 3000);
}

// ---------- Navegación ----------
let pantallaActual = 'inicio';
function irA(nombre) {
  // En modo feria, "inicio" es la pantalla de presentación.
  if (nombre === 'inicio' && estado.modoFeria) nombre = 'feria';
  if (nombre === 'inicio' && estado.modoVoluntarios) nombre = 'voluntarios';
  pantallaActual = nombre;
  document.querySelectorAll('.pantalla').forEach((p) => p.classList.remove('activa'));
  $(`pantalla-${nombre}`).classList.add('activa');
  window.scrollTo(0, 0);
  detenerRegreso();

  // La cámara solo está encendida en la pantalla de captura.
  if (nombre !== 'captura') {
    detenerGuia();
    apagarCamara(video);
  }

  if (['inicio', 'feria', 'voluntarios'].includes(nombre)) {
    // Se descartan las fotos y el aviso se debe aceptar de nuevo en cada uso.
    estado.resultados = [];
    $('chk-entiendo').checked = false;
    $('btn-dos-ojos').disabled = true;
    $('btn-un-ojo').disabled = true;
  }
  if (nombre === 'captura') iniciarCaptura();
  if (nombre === 'demo') mostrarGaleriaDemo();
  if (nombre === 'acerca') mostrarAcerca();
  if (nombre === 'feria') mostrarFeria();
  if (nombre === 'voluntarios') mostrarVoluntarios();
}

document.querySelectorAll('[data-ir]').forEach((boton) => {
  boton.addEventListener('click', () => irA(boton.dataset.ir));
});

// Banner arriba cuando hay un modo especial activo.
function actualizarBanner() {
  const modo = estado.modoVoluntarios ? 'voluntarios' : null;
  $('banner-modo').hidden = !modo;
  if (modo) {
    $('banner-modo-texto').textContent = TEXTOS.voluntarios.activo;
    $('btn-salir-modo').textContent = TEXTOS.voluntarios.salir;
  }
}
$('btn-salir-modo').addEventListener('click', () => {
  estado.modoVoluntarios = false;
  actualizarBanner();
  irA('inicio');
});

// ---------- 1. Inicio: cargar el modelo en segundo plano ----------
async function prepararModelo() {
  try {
    const info = await cargarModelo();
    estado.modeloListo = true;
    $('estado-modelo').classList.add('listo');
    $('estado-texto').textContent = TEXTOS.inicio.listo;
    $('btn-empezar').disabled = false;
    $('btn-feria-empezar').disabled = false;
    if (info.prueba) $('banner-prueba').hidden = false;
    // El "calentamiento" (preparar la tarjeta gráfica) sigue mientras la persona lee el aviso.
    calentarModelo();
  } catch (error) {
    console.error(error);
    $('estado-modelo').classList.add('error');
    $('estado-texto').textContent = TEXTOS.inicio.errorModelo;
  }
}

$('btn-empezar').addEventListener('click', () => irA('aviso'));
$('btn-acerca').addEventListener('click', () => irA('acerca'));

// Acceso oculto al modo demo: tocar 5 veces el logo en menos de 3 segundos.
let toquesLogo = [];
$('logo').addEventListener('click', () => {
  const ahora = Date.now();
  toquesLogo = toquesLogo.filter((t) => ahora - t < 3000);
  toquesLogo.push(ahora);
  if (toquesLogo.length >= 5) {
    toquesLogo = [];
    estado.modoDemo = !estado.modoDemo;
    document.body.classList.toggle('demo', estado.modoDemo);
    mostrarToast(estado.modoDemo ? TEXTOS.inicio.demoActivado : TEXTOS.inicio.demoDesactivado);
  }
});

// ---------- 2. Aviso: no se avanza sin marcar "Entiendo" ----------
$('chk-entiendo').addEventListener('change', (e) => {
  $('btn-dos-ojos').disabled = !e.target.checked;
  $('btn-un-ojo').disabled = !e.target.checked;
});
function empezarRonda(ojos) {
  if (!$('chk-entiendo').checked) return;
  reintentoHecho = false;
  estado.ojos = ojos;
  estado.indiceOjo = 0;
  estado.resultados = [];
  irA(estado.modoDemo ? 'demo' : 'captura');
}
$('btn-dos-ojos').addEventListener('click', () => empezarRonda(['derecho', 'izquierdo']));
$('btn-un-ojo').addEventListener('click', () => empezarRonda(['derecho']));

// ---------- 3. Captura con guía en vivo ----------
const guia = {
  frontal: leerPreferencia('frontal', true), // para tomarse la foto uno mismo
  voz: leerPreferencia('voz', true),
  linterna: false,
  temporizador: null,
  listoDesde: 0, // desde cuándo todo está bien
  cuenta: 0, // 3, 2, 1 (0 = sin cuenta)
  ultimoCambioCuenta: 0,
  ultimaClave: '',
  ultimaVoz: 0,
  inicio: 0,
  ocupado: false,
};

const MS_ANTES_DE_CONTAR = 500; // todo bien durante este tiempo → empieza la cuenta
const MS_POR_NUMERO = 650; // duración de cada número de la cuenta 3-2-1

function nombreOjo(ojo) {
  return TEXTOS.ojos[ojo] ?? ojo;
}

function actualizarBotonesGuia() {
  $('btn-camara').textContent = guia.frontal ? TEXTOS.captura.camaraFrontal : TEXTOS.captura.camaraTrasera;
  $('btn-voz').textContent = guia.voz ? TEXTOS.captura.vozSi : TEXTOS.captura.vozNo;
  $('btn-voz').setAttribute('aria-pressed', String(guia.voz));
  $('btn-linterna').textContent = guia.linterna ? TEXTOS.captura.linternaSi : TEXTOS.captura.linternaNo;
  $('btn-linterna').setAttribute('aria-pressed', String(guia.linterna));
  video.classList.toggle('espejo', guia.frontal); // la selfie se ve como un espejo
}

function actualizarCabeceraCaptura() {
  const ojo = estado.ojos[estado.indiceOjo];
  const total = estado.ojos.length;
  $('titulo-captura').textContent = TEXTOS.ojos.paso(nombreOjo(ojo), estado.indiceOjo + 1, total);
  $('consejo-ojo').textContent = ojo === 'izquierdo' ? TEXTOS.ojos.consejoIzquierdo : TEXTOS.ojos.consejoDerecho;
  llenarLista('progreso-ojos', estado.ojos, (o) => {
    const li = document.createElement('li');
    const i = estado.ojos.indexOf(o);
    li.dataset.estado = i < estado.indiceOjo ? 'hecho' : i === estado.indiceOjo ? 'actual' : 'pendiente';
    const r = estado.resultados[i];
    if (r) li.dataset.color = r.semaforo.color;
    return li;
  });
  $('progreso-ojos').hidden = total < 2;
  // Con dos ojos, el segundo se puede saltar.
  $('btn-saltar').hidden = !(total > 1 && estado.indiceOjo > 0);
}

function hablar(texto, forzar = false) {
  const android = window.OjoSanoAndroid; // existe solo dentro de las apps de Android/iPhone
  if (!guia.voz || !(android || 'speechSynthesis' in window)) return;
  const ahora = Date.now();
  if (!forzar && ahora - guia.ultimaVoz < 2500) return; // no repetir demasiado seguido
  guia.ultimaVoz = ahora;
  if (android) {
    android.hablar(texto); // voz del sistema (el WebView no trae voz)
    return;
  }
  speechSynthesis.cancel();
  const frase = new SpeechSynthesisUtterance(texto);
  frase.lang = 'es-ES';
  frase.rate = 1.05;
  speechSynthesis.speak(frase);
}

function pitido() {
  try {
    const audio = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audio.createOscillator();
    osc.frequency.value = 880;
    osc.connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + 0.12);
  } catch {
    /* sin sonido */
  }
  navigator.vibrate?.(120);
}

async function iniciarCaptura() {
  $('sin-camara').hidden = true;
  $('btn-disparo').disabled = true;
  $('ayuda-manual').hidden = true;
  $('btn-linterna').hidden = true;
  $('transicion').hidden = true;
  $('mensaje-guia').textContent = TEXTOS.guia.esperando;
  guia.linterna = false;
  actualizarBotonesGuia();
  actualizarCabeceraCaptura();
  detenerGuia();
  try {
    await encenderCamara(video, guia.frontal);
    if (pantallaActual !== 'captura') return apagarCamara(video);
    $('btn-disparo').disabled = false;
    $('btn-linterna').hidden = !linternaDisponible();
    iniciarGuia();
  } catch (error) {
    console.warn('Cámara no disponible:', error);
    $('sin-camara').hidden = false;
    $('mensaje-guia').textContent = '';
  }
}

function iniciarGuia() {
  reiniciarGuia();
  Object.assign(guia, { listoDesde: 0, cuenta: 0, ultimaClave: '', inicio: Date.now(), ocupado: false });
  guia.temporizador = setInterval(pasoGuia, 150);
}

function detenerGuia() {
  clearInterval(guia.temporizador);
  guia.temporizador = null;
  guia.cuenta = 0;
  $('cuenta').hidden = true;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

function pasoGuia() {
  if (guia.ocupado || !video.videoWidth) return;
  const ahora = Date.now();
  const r = analizarCuadro(video);
  window.__guiaValores = r.valores; // para ajustar umbrales desde la consola

  // Indicadores (chips)
  document.querySelectorAll('#chips li').forEach((li) => {
    li.dataset.ok = String(Boolean(r.checks[li.dataset.check]));
  });

  // Mensaje y color del círculo
  const clave = guia.cuenta ? 'listo' : r.clave;
  $('mensaje-guia').textContent = TEXTOS.guia[clave];
  $('visor').dataset.estado = r.listo ? 'listo' : 'mal';
  if (clave !== guia.ultimaClave) {
    hablar(TEXTOS.guia[clave], clave === 'listo');
    guia.ultimaClave = clave;
  }

  // Después de 20 s sin lograrlo, recordar el botón manual.
  if (ahora - guia.inicio > 20000) $('ayuda-manual').hidden = false;

  // Cuenta regresiva y disparo automático
  if (!r.listo) {
    guia.listoDesde = 0;
    if (guia.cuenta) {
      guia.cuenta = 0;
      $('cuenta').hidden = true;
    }
    return;
  }
  if (!guia.listoDesde) guia.listoDesde = ahora;
  if (!guia.cuenta && ahora - guia.listoDesde >= MS_ANTES_DE_CONTAR) {
    guia.cuenta = 3;
    guia.ultimoCambioCuenta = ahora;
  } else if (guia.cuenta && ahora - guia.ultimoCambioCuenta >= MS_POR_NUMERO) {
    guia.cuenta--;
    guia.ultimoCambioCuenta = ahora;
    if (guia.cuenta === 0) {
      tomarFoto(true);
      return;
    }
  }
  $('cuenta').hidden = !guia.cuenta;
  $('cuenta').textContent = guia.cuenta || '';
}

async function tomarFoto(automatica) {
  if (!video.videoWidth || guia.ocupado) return;
  guia.ocupado = true;
  $('btn-disparo').disabled = true;
  detenerGuia();
  pitido();
  if (automatica) hablar(TEXTOS.guia.tomada, true);
  $('analizando').hidden = false;
  // Para el modo voluntarios se guarda además una foto más grande.
  const grande = estado.modoVoluntarios ? capturarGrandeDesdeVideo(video) : null;
  // Dos cuadros seguidos (el segundo se analiza en espejo): resultado estable y rápido.
  const fotos = await capturarVariasDesdeVideo(video, 2, 120);
  if (guia.linterna) ponerLinterna(false);
  apagarCamara(video);
  await procesarOjo(fotos, { grande });
}

$('btn-disparo').addEventListener('click', () => tomarFoto(false));

$('btn-camara').addEventListener('click', () => {
  guia.frontal = !guia.frontal;
  guardarPreferencia('frontal', guia.frontal);
  iniciarCaptura();
});

$('btn-voz').addEventListener('click', () => {
  guia.voz = !guia.voz;
  guardarPreferencia('voz', guia.voz);
  actualizarBotonesGuia();
  if (!guia.voz && 'speechSynthesis' in window) speechSynthesis.cancel();
});

$('btn-linterna').addEventListener('click', async () => {
  const quiere = !guia.linterna;
  if (await ponerLinterna(quiere)) {
    guia.linterna = quiere;
    actualizarBotonesGuia();
  }
});

$('btn-saltar').addEventListener('click', () => {
  estado.ojos = estado.ojos.slice(0, estado.resultados.length);
  irA('resultado');
  mostrarResultado();
});

$('input-galeria').addEventListener('change', async (e) => {
  const archivo = e.target.files?.[0];
  e.target.value = ''; // permite elegir la misma foto otra vez
  if (!archivo) return;
  detenerGuia();
  guia.ocupado = true;
  $('btn-disparo').disabled = true;
  $('analizando').hidden = false;
  const foto = await capturarDesdeArchivo(archivo);
  apagarCamara(video);
  // Sin video: la foto y una versión un poco más cerca (en espejo).
  await procesarOjo([foto, acercar(foto)], { grande: estado.modoVoluntarios ? foto : null });
});

// ---------- Analizar un ojo y pasar al siguiente ----------
let reintentoHecho = false; // ya se repitió una foto que no parecía un ojo
async function procesarOjo(fotos, { grande = null, fotoDemo = null } = {}) {
  if (!estado.modeloListo) return;
  $('analizando').hidden = false;
  try {
    const analisis = await analizarFotos(fotos);
    const semaforo = calcularSemaforo(analisis, { umbralOjo: umbralOjo() });
    const ojo = fotoDemo ? 'demo' : estado.ojos[estado.indiceOjo];
    estado.resultados[estado.indiceOjo] = { ojo, fotos, analisis, semaforo, fotoDemo };

    $('analizando').hidden = true;

    // Si no parece un ojo, se repite la foto del MISMO ojo una vez antes de seguir.
    if (!fotoDemo && semaforo.motivo === 'noOjo' && !reintentoHecho) {
      reintentoHecho = true;
      estado.resultados.length = estado.indiceOjo;
      mostrarToast(TEXTOS.resultado.motivos.noOjo);
      hablar(TEXTOS.guia.sinOjo, true);
      if (pantallaActual === 'captura') iniciarCaptura();
      return;
    }
    reintentoHecho = false;

    if (estado.modoVoluntarios) await guardarVoluntario(grande ?? fotos[0], ojo, semaforo);

    const quedan = !fotoDemo && estado.indiceOjo < estado.ojos.length - 1;
    if (quedan) {
      await mostrarTransicion(ojo, estado.ojos[estado.indiceOjo + 1]);
      estado.indiceOjo++;
      if (pantallaActual === 'captura') iniciarCaptura();
      return;
    }
    if (!estado.modoDemo && !estado.modoVoluntarios && estado.modoFeria) {
      sumarPersona(colorResumen(estado.resultados.map((r) => r.semaforo)));
    }
    irA('resultado');
    mostrarResultado();
  } catch (error) {
    console.error(error);
    mostrarToast(TEXTOS.inicio.errorModelo);
    if (pantallaActual === 'captura') iniciarCaptura();
  } finally {
    $('analizando').hidden = true;
  }
}

/** Pausa corta entre el primer y el segundo ojo, con voz. */
async function mostrarTransicion(listo, siguiente) {
  const texto = TEXTOS.ojos.siguiente(nombreOjo(listo), nombreOjo(siguiente));
  $('transicion-texto').textContent = texto;
  $('transicion').hidden = false;
  hablar(texto, true);
  await esperar(1800);
  $('transicion').hidden = true;
}

// ---------- Modo demo ----------
let fotosDemo = null;
async function mostrarGaleriaDemo() {
  const galeria = $('galeria-demo');
  if (!fotosDemo && window.__OJOSANO__) {
    fotosDemo = window.__OJOSANO__.demo; // versión de un solo archivo HTML
  }
  if (!fotosDemo) {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}demo/demo.json`);
      fotosDemo = r.ok ? await r.json() : [];
    } catch {
      fotosDemo = [];
    }
  }
  galeria.innerHTML = '';
  $('demo-vacio').hidden = fotosDemo.length > 0;
  fotosDemo.forEach((foto) => {
    const url = foto.dataUrl ?? `${import.meta.env.BASE_URL}demo/${foto.archivo}`;
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'foto-demo';
    boton.innerHTML = `<img src="${url}" alt="" loading="lazy" /><span></span>`;
    boton.querySelector('span').textContent = TEXTOS.clases[foto.clase] ?? foto.clase;
    boton.addEventListener('click', async () => {
      estado.indiceOjo = 0;
      estado.resultados = [];
      boton.classList.add('cargando');
      const c = await capturarDesdeUrl(url);
      await procesarOjo([c, acercar(c)], { fotoDemo: foto });
      boton.classList.remove('cargando');
    });
    galeria.appendChild(boton);
  });
}

// ---------- 4. Mostrar el resultado ----------
const ETIQUETAS = () => ({
  verde: TEXTOS.resultado.etiquetaVerde,
  amarillo: TEXTOS.resultado.etiquetaAmarillo,
  rojo: TEXTOS.resultado.etiquetaRojo,
});

function mostrarResultado() {
  const resultados = estado.resultados.filter(Boolean);
  if (!resultados.length) return irA('inicio');
  const color = colorResumen(resultados.map((r) => r.semaforo));
  const etiquetas = ETIQUETAS();

  // Resumen (texto obligatorio según el color más serio)
  $('tarjeta-resumen').dataset.color = color;
  $('semaforo').dataset.color = '';
  requestAnimationFrame(() => ($('semaforo').dataset.color = color)); // se "enciende" la luz
  $('semaforo').setAttribute('aria-label', etiquetas[color]);
  $('etiqueta-resultado').textContent = etiquetas[color];
  $('etiqueta-resultado').dataset.color = color;
  $('texto-resultado').textContent = TEXTOS.resultado[color];

  // Una tarjeta por ojo
  const contenedor = $('ojos-resultado');
  contenedor.innerHTML = '';
  resultados.forEach((r) => contenedor.appendChild(crearTarjetaOjo(r)));
  $('titulo-por-ojo').hidden = false;

  const vistas = resultados.reduce((n, r) => n + r.analisis.vistas, 0);
  const ms = resultados.reduce((n, r) => n + r.analisis.ms, 0);
  $('tiempo').textContent = TEXTOS.resultado.tiempoVarias(vistas, ms);

  mostrarParidad(resultados[0]);

  // 5. Compartir: solo si algún ojo salió amarillo o rojo (y era de verdad una foto de ojo)
  $('btn-compartir').hidden = !resultados.some(
    (r) => r.semaforo.color !== 'verde' && r.semaforo.motivo !== 'noOjo'
  );
  $('mensaje-compartir').hidden = true;

  if (estado.modoFeria) programarRegreso();
}

function crearTarjetaOjo(r) {
  const nodo = $('plantilla-ojo').content.firstElementChild.cloneNode(true);
  const { color, motivo } = r.semaforo;
  nodo.dataset.color = color;
  nodo.querySelector('.ojo-nombre').textContent = r.fotoDemo ? TEXTOS.ojos.demo : nombreOjo(r.ojo);
  nodo.querySelector('.ojo-etiqueta').textContent = ETIQUETAS()[color];

  // Foto con mapa de calor (se ve primero el mapa; un toque muestra la foto limpia).
  // Si no parece un ojo, no se muestran porcentajes ni mapa: no tendrían sentido.
  const noOjo = motivo === 'noOjo';
  const lienzo = nodo.querySelector('canvas');
  const boton = nodo.querySelector('.boton-calor');
  boton.hidden = noOjo;
  let conCalor = !noOjo;
  const pintar = () => {
    dibujarFoto(lienzo, r.fotos[0], conCalor ? r.analisis.calor : null, r.analisis.ladoCalor);
    boton.textContent = conCalor ? TEXTOS.resultado.ocultarCalor : TEXTOS.resultado.verCalor;
    boton.setAttribute('aria-pressed', String(conCalor));
  };
  boton.addEventListener('click', () => {
    conCalor = !conCalor;
    pintar();
  });
  lienzo.addEventListener('click', () => boton.click());
  pintar();

  // Barras de confianza por clase
  const barras = nodo.querySelector('.barras');
  if (noOjo) barras.hidden = true;
  else infoModelo().clases.forEach((clase) => {
    const porcentaje = Math.round(r.analisis.probabilidades[clase] * 100);
    const fila = document.createElement('div');
    fila.className = 'barra';
    fila.dataset.clase = clase;
    fila.innerHTML = `
      <span class="barra-nombre"></span>
      <span class="barra-valor">${porcentaje} %</span>
      <span class="barra-pista"><span class="barra-relleno"></span></span>`;
    fila.querySelector('.barra-nombre').textContent = TEXTOS.clases[clase] ?? clase;
    barras.appendChild(fila);
    // La barra crece con una animación corta.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => (fila.querySelector('.barra-relleno').style.width = `${porcentaje}%`))
    );
  });

  if (motivo) {
    const p = nodo.querySelector('.ojo-motivo');
    p.textContent = TEXTOS.resultado.motivos[motivo];
    p.hidden = false;
  }
  return nodo;
}

// Prueba de paridad (solo modo demo): ¿el navegador da la misma clase que Python?
function mostrarParidad(r) {
  const el = $('paridad');
  const fotoDemo = r?.fotoDemo;
  if (!fotoDemo?.clase_python) {
    el.hidden = true;
    return;
  }
  const navegador = r.semaforo.clase;
  el.textContent = TEXTOS.demo.paridad(fotoDemo.clase_python, navegador);
  el.dataset.ok = String(navegador === fotoDemo.clase_python);
  el.hidden = false;
}

$('btn-repetir').addEventListener('click', () => {
  detenerRegreso();
  estado.indiceOjo = 0;
  estado.resultados = [];
  if (estado.ojos.length < 1) estado.ojos = ['derecho'];
  irA(estado.modoDemo ? 'demo' : 'captura');
});
$('btn-resultado-inicio').addEventListener('click', () => irA('inicio'));

// ---------- 5. Compartir ----------
$('btn-compartir').addEventListener('click', async () => {
  const resultados = estado.resultados.filter(Boolean);
  if (!resultados.length) return;
  detenerRegreso();
  const etiquetas = ETIQUETAS();
  const mensaje = await compartirResultado(
    resultados.map((r) => ({
      foto: r.fotos[0],
      nombre: r.fotoDemo ? TEXTOS.ojos.demo : nombreOjo(r.ojo),
      etiqueta: etiquetas[r.semaforo.color],
      color: r.semaforo.color,
      clase: r.semaforo.clase,
      confianza: r.semaforo.confianza,
    }))
  );
  if (mensaje) {
    $('mensaje-compartir').textContent = mensaje;
    $('mensaje-compartir').hidden = false;
  }
});

// ---------- Modo feria ----------
// En la feria, después de un rato sin tocar la pantalla de resultado,
// la app vuelve sola a la presentación (y borra las fotos).
const MS_REGRESO = 45000;
const regreso = { temporizador: null, fin: 0 };
function programarRegreso() {
  detenerRegreso();
  regreso.fin = Date.now() + MS_REGRESO;
  regreso.temporizador = setInterval(() => {
    const faltan = Math.ceil((regreso.fin - Date.now()) / 1000);
    $('volviendo').hidden = faltan > 15;
    $('volviendo').textContent = TEXTOS.resultado.volviendo(Math.max(faltan, 0));
    if (faltan <= 0) irA('inicio');
  }, 500);
}
function detenerRegreso() {
  clearInterval(regreso.temporizador);
  regreso.temporizador = null;
  $('volviendo').hidden = true;
}
// Cualquier toque en el resultado reinicia la espera.
$('pantalla-resultado').addEventListener('pointerdown', () => {
  if (estado.modoFeria && regreso.temporizador) programarRegreso();
});

let qrDibujado = false;
function mostrarFeria() {
  const c = leerContador();
  $('feria-personas').textContent = c.personas;
  $('feria-verde').textContent = c.verde;
  $('feria-amarillo').textContent = c.amarillo;
  $('feria-rojo').textContent = c.rojo;
  if (!qrDibujado) {
    dibujarQR($('qr'))
      .then(() => (qrDibujado = true))
      .catch(() => ($('qr').hidden = true));
  }
}
function activarFeria(activo) {
  estado.modoFeria = activo;
  guardarPreferencia('feria', activo);
  document.body.classList.toggle('feria', activo);
  mostrarToast(activo ? TEXTOS.feria.activado : TEXTOS.feria.desactivado);
  irA('inicio');
}
$('btn-ir-feria').addEventListener('click', () => activarFeria(true));
$('btn-feria-salir').addEventListener('click', () => activarFeria(false));
$('btn-feria-empezar').addEventListener('click', () => irA('aviso'));
$('btn-feria-reiniciar').addEventListener('click', () => {
  reiniciarContador();
  mostrarFeria();
  mostrarToast(TEXTOS.feria.reiniciado);
});

// ---------- Modo voluntarios ----------
async function mostrarVoluntarios() {
  $('chk-consentimiento').checked = false;
  $('btn-vol-tomar').disabled = true;
  $('mensaje-vol').hidden = true;
  borrarPendiente = false;
  $('voluntarios-cuenta').textContent = TEXTOS.voluntarios.guardadas(await contarFotos());
}
function etiquetaVoluntario() {
  return document.querySelector('input[name="etiqueta-vol"]:checked')?.value ?? 'normal';
}
async function guardarVoluntario(foto, ojo, semaforo) {
  try {
    const n = await guardarFoto(foto, {
      etiqueta: etiquetaVoluntario(),
      ojo,
      prediccion: semaforo.clase,
      confianza: semaforo.confianza,
      color: semaforo.color,
    });
    mostrarToast(TEXTOS.voluntarios.guardada(n));
  } catch (error) {
    console.error('No se pudo guardar la foto de voluntario', error);
  }
}
$('btn-ir-voluntarios').addEventListener('click', () => {
  estado.modoVoluntarios = true;
  actualizarBanner();
  irA('voluntarios');
});
$('btn-vol-salir').addEventListener('click', () => {
  estado.modoVoluntarios = false;
  actualizarBanner();
  irA('inicio');
});
$('chk-consentimiento').addEventListener('change', (e) => {
  $('btn-vol-tomar').disabled = !e.target.checked;
});
$('btn-vol-tomar').addEventListener('click', () => {
  if (!$('chk-consentimiento').checked) return;
  // Los voluntarios también ven el aviso obligatorio antes de la foto.
  irA('aviso');
});
$('btn-vol-descargar').addEventListener('click', async () => {
  const { blob, cantidad } = await crearZipFotos();
  if (!cantidad) {
    $('mensaje-vol').textContent = TEXTOS.voluntarios.sinFotos;
    $('mensaje-vol').hidden = false;
    return;
  }
  const sello = new Date().toISOString().slice(0, 10);
  const mensaje = await compartirArchivo(
    blob,
    `fotos_ojosano_${sello}.zip`,
    TEXTOS.voluntarios.compartirTexto,
    TEXTOS.voluntarios.compartirTitulo
  );
  if (mensaje) {
    $('mensaje-vol').textContent = mensaje;
    $('mensaje-vol').hidden = false;
  }
});
let borrarPendiente = false;
$('btn-vol-borrar').addEventListener('click', async () => {
  if (!borrarPendiente) {
    borrarPendiente = true;
    mostrarToast(TEXTOS.voluntarios.confirmarBorrar);
    setTimeout(() => (borrarPendiente = false), 4000);
    return;
  }
  borrarPendiente = false;
  await borrarFotos();
  mostrarToast(TEXTOS.voluntarios.borradas);
  mostrarVoluntarios();
});

// ---------- Acerca de ----------
function mostrarAcerca() {
  const info = infoModelo();
  const m = info?.metricas ?? {};
  const pct = (v) => (typeof v === 'number' ? `${(v * 100).toFixed(1)} %` : TEXTOS.acerca.sinMedir);
  const filas = [
    [TEXTOS.acerca.version, info?.version ?? '—'],
    [TEXTOS.acerca.exactitud, pct(m.exactitud)],
    [TEXTOS.acerca.sensCatarata, pct(m.sensibilidad_catarata)],
    [TEXTOS.acerca.sensOjoRojo, pct(m.sensibilidad_ojo_rojo)],
    [TEXTOS.acerca.especificidad, pct(m.especificidad_propias)],
    [TEXTOS.acerca.detector, umbralOjo() === null ? TEXTOS.acerca.detectorNo : TEXTOS.acerca.detectorSi],
  ];
  const dl = $('metricas');
  dl.innerHTML = '';
  filas.forEach(([nombre, valor]) => {
    const dt = document.createElement('dt');
    dt.textContent = nombre;
    const dd = document.createElement('dd');
    dd.textContent = valor;
    dl.append(dt, dd);
  });
  llenarLista('equipo', TEXTOS.acerca.equipo, (n) => {
    const li = document.createElement('li');
    li.textContent = n;
    return li;
  });
}

// ---------- Arranque ----------
cambiarIdioma(leerPreferencia('idioma', 'es'));
estado.modoFeria = leerPreferencia('feria', false) === true;
document.body.classList.toggle('feria', estado.modoFeria);
aplicarTextos();
$('btn-feria-empezar').disabled = true;
if (estado.modoFeria) irA('feria');
prepararModelo();

// Service worker: deja la app lista para usarse sin internet.
registerSW({
  immediate: true,
  onOfflineReady() {
    mostrarToast(TEXTOS.offline.listo);
  },
});
