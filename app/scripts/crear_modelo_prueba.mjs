// =====================================================================
// crear_modelo_prueba.mjs — Crea un MODELO DE PRUEBA con pesos aleatorios.
//
// Sirve SOLO para probar la app (pantallas, cámara, semáforo, compartir)
// antes de tener el modelo entrenado en Colab. Sus resultados son al azar,
// y la app muestra un aviso amarillo mientras se use (labels.json → "prueba": true).
//
// Uso:  npm run modelo-prueba
// El cuaderno 03_evaluacion.ipynb reemplaza estos archivos por el modelo real.
// =====================================================================

import * as tf from '@tensorflow/tfjs';
import { mkdirSync, writeFileSync } from 'node:fs';

const CARPETA = new URL('../public/model/', import.meta.url);
mkdirSync(CARPETA, { recursive: true });

// Modelo muy pequeño con la misma entrada y salida que el real:
// [224, 224, 3] con píxeles 0..255  →  3 probabilidades.
const modelo = tf.sequential({
  layers: [
    tf.layers.rescaling({ inputShape: [224, 224, 3], scale: 1 / 127.5, offset: -1 }),
    tf.layers.conv2d({ filters: 8, kernelSize: 7, strides: 4, activation: 'relu' }),
    tf.layers.globalAveragePooling2d({}),
    tf.layers.dense({ units: 3, activation: 'softmax' }),
  ],
});

await modelo.save(
  tf.io.withSaveHandler(async (artefactos) => {
    const pesos = 'group1-shard1of1.bin';
    writeFileSync(new URL(pesos, CARPETA), Buffer.from(artefactos.weightData));
    writeFileSync(
      new URL('model.json', CARPETA),
      JSON.stringify({
        format: 'layers-model',
        generatedBy: 'crear_modelo_prueba.mjs',
        modelTopology: artefactos.modelTopology,
        weightsManifest: [{ paths: [pesos], weights: artefactos.weightSpecs }],
      })
    );
    return { modelArtifactsInfo: { dateSaved: new Date(), modelTopologyType: 'JSON' } };
  })
);

writeFileSync(
  new URL('labels.json', CARPETA),
  JSON.stringify(
    {
      clases: ['normal', 'catarata', 'ojo_rojo'],
      version: 'modelo-de-prueba',
      preprocesado: '0_255',
      metricas: {},
      prueba: true,
    },
    null,
    2
  ) + '\n'
);

console.log('Modelo de prueba creado en public/model/ (resultados aleatorios).');
