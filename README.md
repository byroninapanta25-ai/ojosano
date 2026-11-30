# OjoSano

**App web (PWA) de tamizaje ocular con inteligencia artificial**, hecha por estudiantes de colegio para la feria escolar de Salcedo, Ecuador.

> ⚠️ **OjoSano es un proyecto escolar de tamizaje. No da diagnósticos ni reemplaza a un oftalmólogo u optometrista.**

OjoSano toma una foto del ojo con la cámara del celular, la analiza **en el propio celular** (TensorFlow.js) y la clasifica en *normal*, *catarata* u *ojo rojo*. Muestra un semáforo y, si ve signos, recomienda consultar a un especialista y permite enviarle la foto.

- La foto **no sale del celular** salvo que la persona toque "Enviar al especialista".
- Sin servidor, sin cuentas, sin analítica, sin cookies de seguimiento.
- Funciona **sin internet** después de la primera carga.

---

## Estructura

```
ojosano/
├── README.md
├── LICENSE                    # MIT para el código
├── .gitignore                 # data/, modelos .keras/.h5, node_modules/
├── .github/workflows/publicar.yml   # publica la app en GitHub Pages
├── ml/                        # parte de Python (Google Colab)
│   ├── requirements.txt
│   ├── pipeline.py            # los 3 cuadernos en un solo comando
│   ├── notebooks/
│   │   ├── 01_datos.ipynb           # limpieza, duplicados, partición 70/15/15
│   │   ├── 02_entrenamiento.ipynb   # MobileNetV2 con transferencia de aprendizaje
│   │   └── 03_evaluacion.ipynb      # métricas, Grad-CAM, exportación a TF.js, demo
│   ├── data/                  # NO se sube (raw/, split/, propias/)
│   ├── models/                # NO se suben los .keras/.h5
│   └── resultados/            # matriz de confusión, curvas, reporte, Grad-CAM (sí se suben)
└── app/                       # la PWA
    ├── package.json
    ├── index.html             # las pantallas (los textos vienen de textos.js)
    ├── vite.config.js         # Vite + PWA (service worker y manifest)
    ├── public/
    │   ├── model/             # model.json + .bin + labels.json + es_ojo.json (detector)
    │   ├── demo/              # 9 fotos de demo + demo.json + ATRIBUCION.txt
    │   └── icons/
    ├── scripts/
    │   ├── crear_modelo_prueba.mjs  # modelo aleatorio para probar la app
    │   └── revisar_textos.mjs       # revisa que ningún texto sea un "diagnóstico"
    └── src/
        ├── main.js            # navegación entre pantallas
        ├── camara.js          # getUserMedia, círculo guía, recorte a 224 × 224
        ├── modelo.js          # carga y predicción con TensorFlow.js
        ├── resultado.js       # umbral 70 % y semáforo
        ├── compartir.js       # Web Share API con respaldo de descarga
        ├── guia.js            # guía en vivo (luz, distancia, enfoque) y disparo automático
        ├── calor.js           # mapa de calor "dónde miró la IA"
        ├── qr.js              # código QR para descargar la app
        ├── registro.js        # registro de ojos (IndexedDB) y exportación .zip
        ├── zip.js             # arma el .zip en el navegador
        ├── textos.js          # TODOS los textos en español (+ selector de idioma)
        ├── textos_kichwa.js   # borrador en kichwa (revisar con hablante)
        └── estilos.css
```

---

## La forma más fácil: un solo archivo HTML

`OjoSano.html` trae todo adentro (código, modelo y fotos de demo, 13,5 MB). Se abre con **doble clic** en Chrome o Edge, funciona **sin internet** y no hay que instalar nada. Para el celular, pásalo por WhatsApp, cable o Drive y ábrelo con Chrome; si la cámara en vivo no abre, el botón "Subir foto de la galería" deja tomar la foto con la cámara.

Para volver a crearlo después de entrenar un modelo nuevo: `cd app && npm install && npm run html`.

## Correr la app en tu computadora

Necesitas [Node.js](https://nodejs.org) 20 o más nuevo.

```bash
cd app
npm install
npm run dev
```

Abre la dirección que aparece (por ejemplo `http://localhost:5173`). La cámara funciona en `localhost`; para probar en el celular usa la versión publicada en GitHub Pages (la cámara exige HTTPS).

### El modelo de prueba

Mientras no exista el modelo entrenado, `app/public/model/` trae un **modelo de prueba con pesos aleatorios** (lo crea `npm run modelo-prueba`). Sirve para probar pantallas, cámara, semáforo y compartir. La app muestra una franja amarilla que dice **"MODELO DE PRUEBA"** mientras se use. **Reemplázalo antes de la feria.**

### Otros comandos

| Comando | Qué hace |
|---|---|
| `npm run build` | Crea la versión final en `app/dist/` |
| `npm run preview` | Sirve la versión final para probarla (incluye el modo sin internet) |
| `npm run revisar-textos` | Revisa que ningún texto diga "usted tiene" ni presente el resultado como diagnóstico |
| `npm run modelo-prueba` | Vuelve a crear el modelo aleatorio de prueba |

---

## Entrenar el modelo (Google Colab)

1. Sube la carpeta `ml/` a tu Google Drive como `MyDrive/ojosano/ml/`.
2. Abre los cuadernos en Colab, en orden. En cada uno: **Entorno de ejecución → Cambiar tipo de entorno → GPU**.
   - **01_datos**: descarga el dataset de Mendeley (a mano, botón *Download All*), usa solo las fotos **originales** (nunca las de SMOTE), quita duplicados con hash perceptual, revisión manual y partición 70/15/15 con semilla 42. Verifica que no haya fuga de datos.
   - **02_entrenamiento**: MobileNetV2 (ImageNet) + capa de 3 clases. Fase 1 con la base congelada, fase 2 opcional de ajuste fino. **No** evalúa en `test/`.
   - **03_evaluacion**: evalúa **una sola vez** en `test/` y en las fotos propias, guarda matriz de confusión, reporte, errores y Grad-CAM; exporta a TensorFlow.js con `labels.json` (métricas incluidas) y prepara las 9 fotos de demo.
3. Descarga el `.zip` que crea el cuaderno 03 y copia:
   - `model/*` → `app/public/model/` (reemplaza el modelo de prueba)
   - `demo/*` → `app/public/demo/`
   - las imágenes de resultados → `ml/resultados/`
4. Haz `git push`: la app se publica sola.

**Sin Colab (un solo comando):** `ml/pipeline.py` hace lo mismo que los tres cuadernos y copia el modelo y las fotos de demo a `app/public/`:

```bash
cd ml
pip install -r requirements.txt
python pipeline.py --dataset ruta/al/dataset-de-mendeley.zip
```

**Notas técnicas**

- La capa `Rescaling(1/127.5, offset=-1)` (igual a `mobilenet_v2.preprocess_input`) va **dentro** del modelo. La app le pasa los píxeles tal cual (0 a 255), así Python y el navegador preprocesan igual.
- Los cuadernos usan Keras 2 (`tf_keras`, con `TF_USE_LEGACY_KERAS=1`) y el cuaderno 03 escribe el formato de TensorFlow.js con una función propia (`exportar_tfjs`) en lugar del paquete `tensorflowjs`, que hoy no se instala bien junto a las versiones recientes de TensorFlow. Se comprobó que las probabilidades son idénticas en Python y en el navegador.
- **Prueba de paridad**: en el modo demo, debajo del resultado aparece "Paridad ✓" si el navegador da la misma clase que Python (guardada en `demo.json`). Meta: 9 de 9.

**Respaldo con Teachable Machine**: exporta el modelo como *TensorFlow.js*, copia `model.json` y `weights.bin` a `app/public/model/` y crea un `labels.json` con las clases **en el mismo orden** que en Teachable Machine y `"preprocesado": "menos1_1"`:

```json
{ "clases": ["normal", "catarata", "ojo_rojo"], "version": "teachable-machine", "preprocesado": "menos1_1", "metricas": {}, "prueba": false }
```

---

## Publicar en GitHub Pages

1. Crea el repositorio `ojosano` en GitHub y sube este proyecto.
2. En GitHub: **Settings → Pages → Source: GitHub Actions**.
3. Cada `push` a `main` corre `.github/workflows/publicar.yml`: instala, revisa los textos, construye y publica en `https://TU-USUARIO.github.io/ojosano/`.
4. Para la feria, haz un código QR con esa dirección.

---

## Cómo funciona la app

1. **Inicio**: carga el modelo en segundo plano; "Empezar" se activa cuando está listo. Arriba a la derecha se elige el idioma (**Español / Kichwa**).
2. **Aviso**: texto de tamizaje y casilla "Entiendo". No se avanza sin marcarla, y se pide **en cada uso**. Luego se elige **"Revisar los dos ojos"** (recomendado) o **"Solo un ojo"**.
3. **Captura** (primero el ojo derecho, luego el izquierdo): círculo guía con voz y disparo automático. En la cámara trasera aparece el botón **Linterna** si el celular lo permite (Android; el iPhone no deja usarla desde una app web). También se puede subir una foto de la galería.
4. **Análisis** (todo en el celular):
   - Se toman **2 cuadros seguidos**. Se analiza el primero; si el resultado es claro (≥ 90 % y el detector está seguro) termina ahí, tan rápido como antes. Si no, analiza también el segundo **en espejo**, promedia, y si no están de acuerdo la foto se marca como dudosa. En las 225 fotos de prueba, 201 (89 %) se resolvieron con una sola imagen.
   - Un **detector "¿es un ojo?"** (`public/model/es_ojo.json`) revisa que la foto sea de verdad un ojo. Sin él, el modelo de 3 clases siempre elige una clase, aunque le muestres una mano.
   - La tarjeta gráfica se "calienta" mientras la persona lee el aviso, así la foto real se analiza rápido.
5. **Resultado** (umbral 70 %): un **resumen** con el semáforo (toma el color más serio de los dos ojos) y una **tarjeta por ojo** con su foto, las barras de confianza y el **mapa de calor** ("dónde miró la IA"; un toque en la foto lo quita o lo pone).
   - 🟢 **Verde**: "normal" ≥ 70 %.
   - 🟡 **Amarillo**: la foto no es confiable. Debajo dice el motivo: no parece un ojo, el analizador cambió de opinión entre las vistas, o ninguna clase llega al 70 %.
   - 🔴 **Rojo**: "catarata" u "ojo rojo" ≥ 70 %; recomienda consulta.
6. **Compartir** (solo si algún ojo sale amarillo o rojo): una sola imagen con las fotos de los dos ojos y su resultado, más un texto con fecha, clase y confianza.

**Un solo modo**: la pantalla de inicio sirve también como presentación para la feria: los 3 pasos, el **contador de personas revisadas hoy** (con sus colores) y un **código QR** para descargar la app (página de Releases; se cambia en `app/src/qr.js`). Después de 45 s sin tocar el resultado, la app vuelve sola al inicio y borra las fotos de la memoria.

**Registro de ojos** (tocar el contador, o Acerca de → *Registro de ojos*): cada ojo analizado queda anotado **solo en ese celular**, sin nombres: fecha, qué ojo, color, clase y confianza. La **foto** se guarda únicamente si la persona marca, en el aviso, *"Acepto que se guarden las fotos de mis ojos"* (y su representante si es menor); ahí también puede decir qué sabe de sus ojos (sanos / catarata diagnosticada / ojo rojo / no sabe), que sirve de etiqueta. *Descargar registro (.zip)* entrega las fotos en carpetas por etiqueta (`normal/`, `catarata/`, `ojo_rojo/`, `sin_etiqueta/`) y un `registro.csv` con todas las filas. Ese zip va directo al pipeline (ver abajo).

**Modo demo** (para la exposición): toca **5 veces el logo** en la pantalla de inicio. Después de aceptar el aviso aparece la galería de 9 fotos del dataset en lugar de la cámara. Toca 5 veces otra vez para desactivarlo.

**Kichwa**: `app/src/textos_kichwa.js` es un **borrador** hecho con ayuda de IA. Debe revisarlo una persona hablante antes de la feria (sobre todo los textos obligatorios). Lo que no está traducido se muestra en español.

**Acerca de**: versión del modelo, métricas reales (desde `labels.json`), si el detector de ojos está activo, dataset y licencia, equipo y aval del especialista. Los nombres se editan en `app/src/textos.js` (busca `TODO`).

### Medir y mejorar con el registro de ojos

```bash
cd ml
# Solo medir el modelo actual con las fotos del zip (no entrena nada):
python pipeline.py --solo propias --propias registro_ojosano_2026-12-01.zip
# Reentrenar usando el 70 % de esas fotos (el otro 30 % queda para medir):
python pipeline.py --dataset dataset-de-mendeley.zip --propias registro_ojosano.zip --entrenar-con-propias \
                   --negativas carpeta_imagenette
```

`--negativas` entrena también el detector "¿es un ojo?" con fotos que no son ojos (por ejemplo [Imagenette](https://github.com/fastai/imagenette), 160 px). Después: `cd app && npm run html` para el HTML único, y `git push` para que se armen el APK y la IPA.

---

## Resultados del modelo (ojosano_v1)

Entrenado el 2026-11-25 con el dataset de Mendeley (solo originales: 649 normal, 544 catarata, 357 conjuntivitis; 54 casi duplicados quitados; 1.496 fotos finales, partición 70/15/15 con semilla 42). Evaluado **una sola vez** en `test/` (225 fotos):

| Métrica | Resultado | Meta |
|---|---|---|
| Exactitud | 97,3 % | ≥ 85 % |
| Sensibilidad catarata | 94,7 % (72 de 76) | ≥ 85 % |
| Sensibilidad ojo rojo | 96,2 % (50 de 52) | ≥ 85 % |
| Normal bien clasificado en fotos propias de celular | **aún no medido** | ≥ 80 % |
| Tamaño del modelo | 9,2 MB | ≤ 15 MB |
| Paridad Python y navegador | 9 de 9 | 9 de 9 |

Matriz de confusión, curvas, errores y Grad-CAM en `ml/resultados/`.

**Limitación importante (para el póster y la exposición):** las fotos "normales" del dataset son muy distintas de las otras (muchas en blanco y negro, recortes pequeños de fotos de stock), mientras que las de catarata y ojo rojo suelen ser fotos clínicas de cerca. Por eso el 100 % en "normal" probablemente es optimista: el modelo puede estar aprendiendo el *estilo* de la foto además del ojo. La prueba de verdad son las **fotos propias de celular de voluntarios** (`ml/data/propias/normal/`): hay que tomarlas y volver a correr `python pipeline.py --solo exportar` para medir y reportar esa cifra con honestidad.

## Privacidad

- La inferencia corre en el navegador; ninguna imagen se envía a un servidor.
- La foto vive solo en memoria y se descarta al volver al inicio.
- Fotos de voluntarios: solo para prueba, con consentimiento escrito firmado (y del representante si es menor), recortadas al ojo, con nombre codificado (V01, V02…) y **nunca** en el repositorio (`ml/data/` está en `.gitignore`).

## Datos y licencias

- Dataset: *Image Dataset on Eye Diseases Classification*, Mendeley Data v2. Bitto, A. K. y Ahmed, I. M. (2024). DOI [10.17632/n9zp473wfw.2](https://data.mendeley.com/datasets/n9zp473wfw/2). Licencia **CC BY 4.0**. Clases usadas: Normal, Cataract y Conjunctivitis (renombrada "ojo_rojo").
- Código: licencia MIT.

## App de Android (APK)

`android/` empaqueta la app web (en archivos separados, igual que la de iPhone: abre más
rápido que el HTML único porque el modelo se lee directo como archivo) dentro de una app Android (un WebView) que
funciona sin internet, pide el permiso de cámara, habla con la voz del sistema y comparte
la foto con el menú de Android (WhatsApp, correo…).

Para instalarla: copia `OjoSano.apk` al celular, ábrelo y acepta "Instalar apps de fuentes
desconocidas" si Android lo pide. Requiere Android 7.0 o superior.

La GitHub Action `android.yml` la arma sola en cada `push` a `main` (Releases → `apk-N`).

Método antiguo, a mano (Linux, sin Android Studio; usa el HTML único):

```bash
sudo apt install aapt apksigner zipalign dalvik-exchange
curl -L -o android/android-34.jar https://raw.githubusercontent.com/Sable/android-platforms/master/android-34/android.jar
cd app && npm run html && cd ..
VERSION_CODE=2 VERSION_NAME=1.1 bash android/construir.sh
```

La firma está en `android/firma/` (no se sube a git). **Guárdala**: sin el mismo
`ojosano.jks` y su clave, Android no deja actualizar la app instalada (habría que
desinstalarla primero). Sube `VERSION_CODE` en cada versión nueva.
