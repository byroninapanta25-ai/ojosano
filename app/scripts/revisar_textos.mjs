// =====================================================================
// revisar_textos.mjs — Revisa que ningún texto presente el resultado como
// diagnóstico. Busca en src/textos.js (y en index.html por si acaso).
//
// Se permite "diagnóstico" SOLO cuando se niega ("no da diagnósticos",
// "no es un diagnóstico", "tamizaje, no de diagnóstico"), porque así lo
// dicen los textos obligatorios.
//
// Uso:  npm run revisar-textos
// =====================================================================

import { readFileSync } from 'node:fs';

const ARCHIVOS = ['src/textos.js', 'index.html'];

// Frases prohibidas siempre.
const PROHIBIDAS = [/usted tiene/i, /\btienes (una |un )?(catarata|conjuntivitis|enfermedad|infecci)/i, /diagnosticad/i];

// "diagnóstico" está permitido solo si va precedido de una negación cercana.
const NEGACION = /\b(no|ni|nunca)\b[^.\n]{0,25}$/i;

let problemas = 0;
for (const archivo of ARCHIVOS) {
  const lineas = readFileSync(new URL(`../${archivo}`, import.meta.url), 'utf8').split('\n');
  lineas.forEach((linea, i) => {
    // Los comentarios de código no los ve la persona usuaria.
    const texto = linea.replace(/\/\/.*$/, '').replace(/<!--.*?-->/g, '');
    for (const patron of PROHIBIDAS) {
      if (patron.test(texto)) {
        console.log(`✗ ${archivo}:${i + 1}  frase prohibida: ${texto.trim()}`);
        problemas++;
      }
    }
    for (const m of texto.matchAll(/diagn[oó]stic/gi)) {
      const antes = texto.slice(0, m.index);
      if (!NEGACION.test(antes)) {
        console.log(`✗ ${archivo}:${i + 1}  "diagnóstico" sin negación: ${texto.trim()}`);
        problemas++;
      }
    }
  });
}

if (problemas) {
  console.log(`\n${problemas} problema(s). Corrige los textos antes de publicar.`);
  process.exit(1);
}
console.log('✓ Textos revisados: ninguno presenta el resultado como diagnóstico.');
