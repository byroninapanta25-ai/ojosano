// =====================================================================
// crear_html_unico.mjs — Crea OjoSano.html: UN SOLO ARCHIVO con todo adentro
// (código, estilos, modelo y fotos de demo). Se abre con doble clic, sin
// internet y sin instalar nada. También se puede pasar al celular.
//
// Uso:  npm run html
// =====================================================================

import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
execSync('npx vite build', { cwd: raiz, stdio: 'inherit', env: { ...process.env, ARTIFACT: '1' } });

const dist = new URL('../dist-artifact/', import.meta.url);
const pub = new URL('../public/', import.meta.url);
const leer = (u) => readFileSync(u);
const dataUrl = (u, tipo) => `data:${tipo};base64,${leer(u).toString('base64')}`;

// 1. Modelo y pesos (todos los .bin unidos en orden, en base64)
const modelo = JSON.parse(leer(new URL('model/model.json', pub)));
const pesos = Buffer.concat(modelo.weightsManifest[0].paths.map((p) => leer(new URL(`model/${p}`, pub))));
const labels = JSON.parse(leer(new URL('model/labels.json', pub)));
delete labels.pesos_base64;

// 2. Fotos de demo como data URI
const demo = JSON.parse(leer(new URL('demo/demo.json', pub))).map((f) => ({
  ...f,
  dataUrl: dataUrl(new URL(`demo/${f.archivo}`, pub), 'image/jpeg'),
}));

// 2b. Detector "¿es un ojo?" (si ya se entrenó)
const rutaEsOjo = new URL('model/es_ojo.json', pub);
const esOjo = existsSync(rutaEsOjo) ? JSON.parse(leer(rutaEsOjo)) : null;

const datos = { labels, modelo, pesos: pesos.toString('base64'), demo, esOjo };

// 3. Código y estilos de la app
const html = leer(new URL('index.html', dist)).toString();
const rutaJs = html.match(/<script type="module"[^>]*src="([^"]+)"/)[1];
const rutaCss = html.match(/<link rel="stylesheet"[^>]*href="([^"]+)"/)[1];
const js = leer(new URL(rutaJs, dist)).toString().replace(/<\/script/gi, '<\\/script');
const css = leer(new URL(rutaCss, dist)).toString();
const icono = dataUrl(new URL('icons/icono.svg', pub), 'image/svg+xml');

let salida = html
  .replace(/<script type="module"[^>]*><\/script>/, '')
  .replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`)
  .replace(/<link rel="apple-touch-icon"[^>]*>/, '')
  .replace(/\.\/icons\/icono\.svg/g, icono)
  .replace(/<!--[\s\S]*?-->/g, '');

// Los datos van antes del código; el JSON escapa "<" para no cerrar el <script>.
const jsonSeguro = JSON.stringify(datos).replace(/</g, '\\u003c');
// Se usa una función como reemplazo: así los "$" del código no se interpretan como patrones.
salida = salida.replace(
  '</body>',
  () => `<script>window.__OJOSANO__ = ${jsonSeguro};</script>\n<script type="module">${js}</script>\n</body>`
);

const destino = new URL('../OjoSano.html', raiz);
writeFileSync(destino, salida);
console.log(`Listo: OjoSano.html (${(salida.length / 1e6).toFixed(1)} MB)`);
