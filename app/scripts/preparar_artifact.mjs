// Prepara dist-artifact/ para publicarla como página de claude.ai:
// esas páginas no sirven archivos .bin, así que los pesos del modelo se pasan a texto base64.
// Uso: ARTIFACT=1 npx vite build && node scripts/preparar_artifact.mjs
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
const dir = new URL('../dist-artifact/model/', import.meta.url);
const modelo = JSON.parse(readFileSync(new URL('model.json', dir)));
modelo.weightsManifest[0].paths = modelo.weightsManifest[0].paths.map((p) => {
  const nuevo = p.replace(/\.bin$/, '.b64.txt');
  writeFileSync(new URL(nuevo, dir), readFileSync(new URL(p, dir)).toString('base64'));
  unlinkSync(new URL(p, dir));
  return nuevo;
});
writeFileSync(new URL('model.json', dir), JSON.stringify(modelo));
const labels = JSON.parse(readFileSync(new URL('labels.json', dir)));
labels.pesos_base64 = true;
writeFileSync(new URL('labels.json', dir), JSON.stringify(labels, null, 2) + '\n');
console.log('Pesos convertidos a base64:', modelo.weightsManifest[0].paths.join(', '));
