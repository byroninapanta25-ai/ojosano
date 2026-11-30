// Configuración de Vite y de la PWA (funciona sin internet tras la primera carga).
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// En GitHub Pages la app vive en https://USUARIO.github.io/ojosano/
// La GitHub Action define BASE=/ojosano/. En local se usa "/".
const base = process.env.BASE || '/';
// ARTIFACT=1 crea una versión para publicar como página de claude.ai
// (rutas relativas y sin service worker, que ahí no está permitido).
const artifact = process.env.ARTIFACT === '1';

export default defineConfig({
  base: artifact ? './' : base,
  build: {
    outDir: artifact ? 'dist-artifact' : 'dist',
    chunkSizeWarningLimit: 2000, // TensorFlow.js es grande; es normal
  },
  plugins: [
    VitePWA({
      disable: artifact,
      registerType: 'autoUpdate',
      includeAssets: ['icons/icono.svg', 'icons/icono-192.png'],
      manifest: {
        name: 'OjoSano: tamizaje ocular',
        short_name: 'OjoSano',
        description: 'Proyecto escolar de tamizaje ocular con IA. No da diagnósticos.',
        lang: 'es',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f5f7f6',
        theme_color: '#0f6e6e',
        icons: [
          { src: 'icons/icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Guardamos en el celular la app, el modelo (json + .bin) y las fotos de demo,
        // para que todo funcione sin internet en la feria.
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,jpeg,json,bin,txt}'],
        // El modelo puede pesar hasta ~15 MB; subimos el límite por archivo.
        maximumFileSizeToCacheInBytes: 30 * 1024 * 1024,
      },
    }),
  ],
});
