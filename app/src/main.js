// =====================================================================
// main.js — Navegación entre pantallas y el flujo de la app.
//
// Flujo lineal:  inicio → aviso → captura (o demo) → resultado → compartir
//
// Privacidad: la foto vive solo en memoria (variable fotoActual) y se
// borra al volver al inicio. No se guarda nada en el celular.
// =====================================================================

import './estilos.css';
import { registerSW } from 'virtual:pwa-register';
import { TEXTOS } from './textos.js';
import { cargarModelo, predecir, infoModelo } from './modelo.js';
import {
  encenderCamara,
  apagarCamara,
  capturarDesdeVideo,
  capturarDesdeArchivo,
  capturarDesdeUrl,
} from './camara.js';
import { calcularSemaforo } from './resultado.js';
import { analizarCuadro, reiniciarGuia } from './guia.js';
import { compartirResultado } from './compartir.js';

// ---------- Estado de la app ----------
const estado = {
  modeloListo: false,
  modoDemo: false,
  fotoActual: null, // <canvas> 224×224 de la última foto
  resultadoActual: null, // { color, clase, confianza }
};

const $ = (id) => document.getElementById(id);
const video = $('video');

// ---------- Textos: se llenan desde textos.js ----------
function obtenerTexto(ruta) {
  return ruta.split('.').reduce((obj, clave) => obj?.[clave], TEXTOS);
}
function aplicarTextos() {
  document.querySelectorAll('[data-t]').forEach((el) => {
    const texto = obtenerTexto(el.dataset.t);
    if (typeof texto === 'string') el.textContent = texto;
  });
  $('consejos').innerHTML = '';
  TEXTOS.captura.consejos.forEach((c) => {
    const li = document.createElement('li');
    li.textContent = c;
    $('consejos').appendChild(li);
  });
}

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
function irA(nombre) {
  document.querySelectorAll('.pantalla').forEach((p) => p.classList.remove('activa'));
  $(`pantalla-${nombre}`).classList.add('activa');
  window.scrollTo(0, 0);

  // La cámara solo está encendida en la pantalla de captura.
  if (nombre !== 'captura') {
    detenerGuia();
    apagarCamara(video);
  }

  if (nombre === 'inicio') {
    // Se descarta la foto y el aviso se debe aceptar de nuevo en cada uso.
    estado.fotoActual = null;
    estado.resultadoActual = null;
    $('chk-entiendo').checked = false;
    $('btn-continuar').disabled = true;
  }
  if (nombre === 'captura') iniciarCaptura();
  if (nombre === 'demo') mostrarGaleriaDemo();
  if (nombre === 'acerca') mostrarAcerca();
}

document.querySelectorAll('[data-ir]').forEach((boton) => {
  boton.addEventListener('click', () => irA(boton.dataset.ir));
});

// ---------- 1. Inicio: cargar el modelo en segundo plano ----------
async function prepararModelo() {
  try {
    const info = await cargarModelo();
    estado.modeloListo = true;
    $('estado-modelo').classList.add('listo');
    $('estado-texto').textContent = TEXTOS.inicio.listo;
    $('btn-empezar').disabled = false;
    if (info.prueba) $('banner-prueba').hidden = false;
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
  $('btn-continuar').disabled = !e.target.checked;
});
$('btn-continuar').addEventListener('click', () => {
  if (!$('chk-entiendo').checked) return;
  irA(estado.modoDemo ? 'demo' : 'captura');
});

// ---------- 3. Captura con guía en vivo ----------
// Preferencias de esta persona (se recuerdan solo en este navegador).
function leerPreferencia(clave, porDefecto) {
  try {
    const v = localStorage.getItem(`ojosano.${clave}`);
    return v === null ? porDefecto : v === 'true';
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

const guia = {
  frontal: leerPreferencia('frontal', true), // para tomarse la foto uno mismo
  voz: leerPreferencia('voz', true),
  temporizador: null,
  listoDesde: 0, // desde cuándo todo está bien
  cuenta: 0, // 3, 2, 1 (0 = sin cuenta)
  ultimoCambioCuenta: 0,
  ultimaClave: '',
  ultimaVoz: 0,
  inicio: 0,
  ocupado: false,
};

const MS_ANTES_DE_CONTAR = 600; // todo bien durante este tiempo → empieza la cuenta
const MS_POR_NUMERO = 700; // duración de cada número de la cuenta 3-2-1

function actualizarBotonesGuia() {
  $('btn-camara').textContent = guia.frontal ? TEXTOS.captura.camaraFrontal : TEXTOS.captura.camaraTrasera;
  $('btn-voz').textContent = guia.voz ? TEXTOS.captura.vozSi : TEXTOS.captura.vozNo;
  $('btn-voz').setAttribute('aria-pressed', String(guia.voz));
  video.classList.toggle('espejo', guia.frontal); // la selfie se ve como un espejo
}

function hablar(texto, forzar = false) {
  const android = window.OjoSanoAndroid; // existe solo dentro del APK de Android
  if (!guia.voz || !(android || 'speechSynthesis' in window)) return;
  const ahora = Date.now();
  if (!forzar && ahora - guia.ultimaVoz < 2500) return; // no repetir demasiado seguido
  guia.ultimaVoz = ahora;
  if (android) {
    android.hablar(texto); // voz del sistema Android (el WebView no trae voz)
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
  $('mensaje-guia').textContent = TEXTOS.guia.esperando;
  actualizarBotonesGuia();
  detenerGuia();
  try {
    await encenderCamara(video, guia.frontal);
    $('btn-disparo').disabled = false;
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

function tomarFoto(automatica) {
  if (!video.videoWidth) return;
  guia.ocupado = true;
  detenerGuia();
  pitido();
  if (automatica) hablar(TEXTOS.guia.tomada, true);
  analizar(capturarDesdeVideo(video));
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

$('input-galeria').addEventListener('change', async (e) => {
  const archivo = e.target.files?.[0];
  e.target.value = ''; // permite elegir la misma foto otra vez
  if (!archivo) return;
  analizar(await capturarDesdeArchivo(archivo));
});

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
    boton.addEventListener('click', async () => analizar(await capturarDesdeUrl(url), foto));
    galeria.appendChild(boton);
  });
}

// ---------- 4. Analizar y mostrar el resultado ----------
// fotoDemo (opcional): datos de la foto de demo, para la prueba de paridad.
async function analizar(canvas, fotoDemo = null) {
  if (!estado.modeloListo) return;
  $('analizando').hidden = false;
  try {
    const { probabilidades, ms } = await predecir(canvas);
    estado.fotoActual = canvas;
    estado.resultadoActual = calcularSemaforo(probabilidades);
    mostrarResultado(probabilidades, ms);
    mostrarParidad(fotoDemo);
    irA('resultado');
  } catch (error) {
    console.error(error);
    mostrarToast(TEXTOS.inicio.errorModelo);
  } finally {
    $('analizando').hidden = true;
  }
}

function mostrarResultado(probabilidades, ms) {
  const { color } = estado.resultadoActual;
  const etiquetas = {
    verde: TEXTOS.resultado.etiquetaVerde,
    amarillo: TEXTOS.resultado.etiquetaAmarillo,
    rojo: TEXTOS.resultado.etiquetaRojo,
  };

  $('semaforo').dataset.color = color;
  $('semaforo').setAttribute('aria-label', etiquetas[color]);
  $('etiqueta-resultado').textContent = etiquetas[color];
  $('etiqueta-resultado').dataset.color = color;
  $('texto-resultado').textContent = TEXTOS.resultado[color];
  $('tiempo').textContent = TEXTOS.resultado.tiempo(ms);

  // Foto analizada
  const ctx = $('foto-resultado').getContext('2d');
  ctx.drawImage(estado.fotoActual, 0, 0);

  // Barras de confianza por clase
  const barras = $('barras');
  barras.innerHTML = '';
  infoModelo().clases.forEach((clase) => {
    const porcentaje = Math.round(probabilidades[clase] * 100);
    const fila = document.createElement('div');
    fila.className = 'barra';
    fila.dataset.clase = clase;
    fila.innerHTML = `
      <span class="barra-nombre"></span>
      <span class="barra-pista"><span class="barra-relleno" style="width:${porcentaje}%"></span></span>
      <span class="barra-valor">${porcentaje} %</span>`;
    fila.querySelector('.barra-nombre').textContent = TEXTOS.clases[clase] ?? clase;
    barras.appendChild(fila);
  });

  // 5. Compartir: solo en amarillo o rojo
  $('btn-compartir').hidden = color === 'verde';
  $('mensaje-compartir').hidden = true;
}

// Prueba de paridad (solo modo demo): ¿el navegador da la misma clase que Python?
function mostrarParidad(fotoDemo) {
  const el = $('paridad');
  if (!fotoDemo?.clase_python) {
    el.hidden = true;
    return;
  }
  const navegador = estado.resultadoActual.clase;
  el.textContent = TEXTOS.demo.paridad(fotoDemo.clase_python, navegador);
  el.dataset.ok = String(navegador === fotoDemo.clase_python);
  el.hidden = false;
}

$('btn-repetir').addEventListener('click', () => {
  estado.fotoActual = null;
  irA(estado.modoDemo ? 'demo' : 'captura');
});

// ---------- 5. Compartir ----------
$('btn-compartir').addEventListener('click', async () => {
  if (!estado.fotoActual) return;
  const mensaje = await compartirResultado(estado.fotoActual, estado.resultadoActual);
  if (mensaje) {
    $('mensaje-compartir').textContent = mensaje;
    $('mensaje-compartir').hidden = false;
  }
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
  const ul = $('equipo');
  ul.innerHTML = '';
  TEXTOS.acerca.equipo.forEach((n) => {
    const li = document.createElement('li');
    li.textContent = n;
    ul.appendChild(li);
  });
}

// ---------- Arranque ----------
aplicarTextos();
prepararModelo();

// Service worker: deja la app lista para usarse sin internet.
registerSW({
  immediate: true,
  onOfflineReady() {
    mostrarToast(TEXTOS.offline.listo);
  },
});
