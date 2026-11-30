"""
pipeline.py — Hace TODO el proceso de los cuadernos 01, 02 y 03 con un solo comando,
sin Google Colab (en cualquier computadora con Python 3.10+).

    pip install -r requirements.txt
    python pipeline.py --dataset ruta/al/dataset.zip      # o una carpeta ya descomprimida

Pasos:
  1. Datos: solo originales (sin SMOTE), sin duplicados (phash ≤ 5), partición 70/15/15 semilla 42.
  2. Entrenamiento: MobileNetV2 + Dense(3), fase 1 y fase 2.
  3. Evaluación UNA vez en test/ (y en data/propias/ si hay fotos), Grad-CAM, exportación a TF.js,
     9 fotos de demo con la clase de Python (paridad), y copia todo a app/public/.

La revisión manual de fotos (retinas, dibujos, marcas de agua) NO se automatiza: usa el
cuaderno 01 para mirarlas y pon los nombres de archivo a quitar en ml/quitar.txt (uno por línea).
"""

import os

os.environ.setdefault('TF_USE_LEGACY_KERAS', '1')  # Keras 2, antes de importar tensorflow
os.environ.setdefault('TF_CPP_MIN_LOG_LEVEL', '2')

import argparse
import json
import shutil
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd

AQUI = Path(__file__).resolve().parent
DATA = AQUI / 'data'
MODELS = AQUI / 'models'
RESULTADOS = AQUI / 'resultados'
APP_PUBLIC = AQUI.parent / 'app' / 'public'
CLASES = ['normal', 'catarata', 'ojo_rojo']  # ESTE ORDEN no se cambia nunca
SEMILLA = 42
TAM = 224
EXT = {'.jpg', '.jpeg', '.png', '.bmp', '.webp'}
CLASE_POR_CARPETA = {'normal': 'normal', 'cataract': 'catarata', 'conjunctivitis': 'ojo_rojo'}
PALABRAS_DESCARTE = ['smote', 'augment', 'aument', 'synthetic']  # Uveitis y Eyelid quedan fuera solas: no son clase


# ---------------------------------------------------------------- 1. DATOS
def descomprimir(origen: Path) -> Path:
    if origen.is_dir():
        return origen
    raw = DATA / 'raw'
    if not raw.exists():
        print('Descomprimiendo', origen)
        with zipfile.ZipFile(origen) as z:
            z.extractall(raw)
    # zips dentro del zip
    for interno in list(raw.rglob('*.zip')):
        destino = interno.with_suffix('')
        if not destino.exists():
            with zipfile.ZipFile(interno) as z:
                z.extractall(destino)
    return raw


def preparar_datos(raw: Path):
    import imagehash
    from PIL import Image
    from sklearn.model_selection import train_test_split

    print('\n== 1. Datos ==')
    for carpeta, _, archivos in os.walk(raw):
        n = sum(Path(a).suffix.lower() in EXT for a in archivos)
        if n:
            print(f'{n:5d} imágenes  →  {Path(carpeta).relative_to(raw)}')

    filas = []
    for ruta in raw.rglob('*'):
        if ruta.suffix.lower() not in EXT:
            continue
        # Miramos las CARPETAS (no la raíz del zip, cuyo nombre menciona todas las enfermedades).
        carpetas = [p.lower() for p in ruta.relative_to(raw).parts[:-1]]
        # La clase sale de la carpeta que contiene la foto (Normal, Cataract, Conjunctivitis).
        # OJO: la raíz del zip se llama "...SMOTE Validation", por eso solo miramos esta carpeta
        # y las que estén DENTRO de una carpeta de clase (por ejemplo "Cataract/SMOTE").
        carpeta = carpetas[-1] if carpetas else ''
        if any(palabra in carpeta for palabra in PALABRAS_DESCARTE):
            continue
        clase = next((c for palabra, c in CLASE_POR_CARPETA.items() if palabra in carpeta), None)
        if clase:
            filas.append({'ruta': str(ruta), 'clase': clase})
    df = pd.DataFrame(filas)
    print('Originales por clase:\n', df['clase'].value_counts().to_string())

    quitar_txt = AQUI / 'quitar.txt'
    if quitar_txt.exists():
        quitar = {l.strip() for l in quitar_txt.read_text().splitlines() if l.strip()}
        df = df[~df['ruta'].map(lambda r: Path(r).name in quitar)].reset_index(drop=True)
        print('Quitadas por revisión manual:', len(quitar))

    hashes = []
    for r in df['ruta']:
        try:
            with Image.open(r) as im:
                hashes.append(imagehash.phash(im.convert('RGB')))
        except Exception as e:
            print('No se pudo abrir', r, e)
            hashes.append(None)
    df['hash'] = hashes
    df = df.dropna(subset=['hash']).reset_index(drop=True)

    quitar, conflictos = set(), 0
    for i in range(len(df)):
        if i in quitar:
            continue
        for j in range(i + 1, len(df)):
            if j not in quitar and df.at[i, 'hash'] - df.at[j, 'hash'] <= 5:
                quitar.add(j)
                conflictos += df.at[i, 'clase'] != df.at[j, 'clase']
    df = df.drop(index=list(quitar)).reset_index(drop=True)
    print(f'Casi duplicados quitados: {len(quitar)} (con clase distinta: {conflictos})')
    print('Después de quitar duplicados:\n', df['clase'].value_counts().to_string())

    train, resto = train_test_split(df, test_size=0.30, stratify=df['clase'], random_state=SEMILLA)
    val, test = train_test_split(resto, test_size=0.50, stratify=resto['clase'], random_state=SEMILLA)

    split = DATA / 'split'
    if split.exists():
        shutil.rmtree(split)
    filas = []
    for nombre, parte in [('train', train), ('val', val), ('test', test)]:
        for _, f in parte.iterrows():
            original = Path(f['ruta'])
            # nombre único: algunas carpetas repiten nombres de archivo
            destino = split / nombre / f['clase'] / f"{len(filas):05d}_{original.name}"
            destino.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(original, destino)
            filas.append({'particion': nombre, 'clase': f['clase'], 'archivo': str(destino.relative_to(split)),
                          'original': str(original.relative_to(raw)), 'phash': str(f['hash'])})
    manifest = pd.DataFrame(filas)
    manifest.to_csv(split / 'manifest.csv', index=False)
    print(pd.crosstab(manifest['clase'], manifest['particion']).to_string())

    # Sin fuga de datos
    assert (manifest.groupby('original')['particion'].nunique() == 1).all()
    assert (manifest.groupby('phash')['particion'].nunique() == 1).all()
    h_train = [imagehash.hex_to_hash(h) for h in manifest.query("particion == 'train'")['phash']]
    cerca = sum(any(imagehash.hex_to_hash(h) - t <= 5 for t in h_train)
                for h in manifest.query("particion == 'test'")['phash'])
    assert cerca == 0, f'{cerca} fotos de prueba se parecen demasiado a fotos de entrenamiento'
    print('✓ Sin fuga de datos entre particiones')
    (DATA / 'propias' / 'normal').mkdir(parents=True, exist_ok=True)
    return manifest


# ---------------------------------------------------------------- 2. ENTRENAMIENTO
def entrenar(epocas1=15, epocas2=10, fase2=True):
    import tensorflow as tf
    import tf_keras as keras

    print('\n== 2. Entrenamiento ==')
    split = DATA / 'split'

    def cargar(nombre, mezclar):
        return keras.utils.image_dataset_from_directory(
            split / nombre, labels='inferred', label_mode='categorical', class_names=CLASES,
            image_size=(TAM, TAM), batch_size=32, shuffle=mezclar, seed=SEMILLA)

    tf.keras.utils.set_random_seed(SEMILLA)
    ds_train, ds_val = cargar('train', True), cargar('val', False)
    aumento = keras.Sequential([
        keras.layers.RandomFlip('horizontal'),
        keras.layers.RandomRotation(10 / 360),
        keras.layers.RandomZoom(0.10),
        keras.layers.RandomBrightness(0.20, value_range=(0, 255)),
        keras.layers.RandomContrast(0.20),
    ], name='aumento')
    AUTOTUNE = tf.data.AUTOTUNE
    ds_train_aum = ds_train.map(lambda x, y: (aumento(x, training=True), y),
                                num_parallel_calls=AUTOTUNE).prefetch(AUTOTUNE)
    ds_val = ds_val.cache().prefetch(AUTOTUNE)

    conteos = np.array([len(list((split / 'train' / c).glob('*'))) for c in CLASES])
    pesos_clase = {i: conteos.sum() / (len(CLASES) * n) for i, n in enumerate(conteos)}

    base = keras.applications.MobileNetV2(input_shape=(TAM, TAM, 3), include_top=False, weights='imagenet')
    base.trainable = False
    entrada = keras.Input(shape=(TAM, TAM, 3), name='imagen')
    x = keras.layers.Rescaling(1 / 127.5, offset=-1, name='preprocesado')(entrada)
    x = base(x, training=False)
    x = keras.layers.GlobalAveragePooling2D(name='gap')(x)
    x = keras.layers.Dropout(0.3, name='dropout')(x)
    salida = keras.layers.Dense(len(CLASES), activation='softmax', name='clases')(x)
    modelo = keras.Model(entrada, salida, name='ojosano')

    parada = keras.callbacks.EarlyStopping(monitor='val_loss', patience=3, restore_best_weights=True)
    modelo.compile(optimizer=keras.optimizers.Adam(1e-3), loss='categorical_crossentropy', metrics=['accuracy'])
    h1 = modelo.fit(ds_train_aum, validation_data=ds_val, epochs=epocas1, class_weight=pesos_clase,
                    callbacks=[parada], verbose=2)
    h2 = None
    if fase2:
        base.trainable = True
        for capa in base.layers[:-30]:
            capa.trainable = False
        for capa in base.layers:
            if isinstance(capa, keras.layers.BatchNormalization):
                capa.trainable = False
        modelo.compile(optimizer=keras.optimizers.Adam(1e-5), loss='categorical_crossentropy', metrics=['accuracy'])
        h2 = modelo.fit(ds_train_aum, validation_data=ds_val, epochs=epocas2, class_weight=pesos_clase,
                        callbacks=[parada], verbose=2)

    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    h = {k: h1.history[k] + (h2.history[k] if h2 else []) for k in h1.history}
    fig, ax = plt.subplots(1, 2, figsize=(12, 4))
    for i, m in enumerate(['loss', 'accuracy']):
        ax[i].plot(h[m], label='entrenamiento')
        ax[i].plot(h['val_' + m], label='validación')
        ax[i].axvline(len(h1.history['loss']) - 0.5, ls='--', c='gray')
        ax[i].set_title(m); ax[i].set_xlabel('época'); ax[i].legend()
    RESULTADOS.mkdir(parents=True, exist_ok=True)
    plt.savefig(RESULTADOS / 'curvas_entrenamiento.png', dpi=150, bbox_inches='tight')
    plt.close()

    MODELS.mkdir(parents=True, exist_ok=True)
    modelo.save(MODELS / 'ojosano_v1.keras')
    modelo.save(MODELS / 'ojosano_v1.h5')
    return modelo


# ---------------------------------------------------------------- 3. EVALUACIÓN Y EXPORTACIÓN
def exportar_tfjs(modelo, carpeta, tam_shard=4 * 1024 * 1024):
    """Guarda model.json + group1-shardXofN.bin en formato layers-model de TensorFlow.js."""
    import tf_keras as keras
    carpeta = Path(carpeta)
    carpeta.mkdir(parents=True, exist_ok=True)
    specs, datos = [], []
    for w in modelo.weights:
        arr = w.numpy().astype('float32')
        specs.append({'name': w.name.split(':')[0], 'shape': list(arr.shape), 'dtype': 'float32'})
        datos.append(arr.tobytes())
    todo = b''.join(datos)
    n = max(1, -(-len(todo) // tam_shard))
    rutas = []
    for i in range(n):
        nombre = f'group1-shard{i + 1}of{n}.bin'
        (carpeta / nombre).write_bytes(todo[i * tam_shard:(i + 1) * tam_shard])
        rutas.append(nombre)
    (carpeta / 'model.json').write_text(json.dumps({
        'format': 'layers-model',
        'generatedBy': f'tf_keras {keras.__version__}',
        'convertedBy': 'OjoSano exportar_tfjs',
        'modelTopology': {'keras_version': keras.__version__, 'backend': 'tensorflow',
                          'model_config': json.loads(modelo.to_json())},
        'weightsManifest': [{'paths': rutas, 'weights': specs}],
    }))


def evaluar_y_exportar(copiar_a_app=True):
    import tensorflow as tf
    import tf_keras as keras
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    from PIL import Image
    from sklearn.metrics import classification_report, confusion_matrix, ConfusionMatrixDisplay

    print('\n== 3. Evaluación (una sola vez en test/) ==')
    modelo = keras.models.load_model(MODELS / 'ojosano_v1.h5')
    ds_test = keras.utils.image_dataset_from_directory(
        DATA / 'split' / 'test', label_mode='int', class_names=CLASES, image_size=(TAM, TAM),
        batch_size=32, shuffle=False)
    rutas = ds_test.file_paths
    y_real = np.concatenate([y.numpy() for _, y in ds_test])
    probs = modelo.predict(ds_test, verbose=0)
    y_pred = probs.argmax(1)

    print(classification_report(y_real, y_pred, target_names=CLASES, digits=3))
    rep = classification_report(y_real, y_pred, target_names=CLASES, digits=3, output_dict=True)
    pd.DataFrame(rep).T.to_csv(RESULTADOS / 'reporte_test.csv')
    cm = confusion_matrix(y_real, y_pred)
    ConfusionMatrixDisplay(cm, display_labels=CLASES).plot(cmap='Blues')
    plt.title('Matriz de confusión (test)')
    plt.savefig(RESULTADOS / 'matriz_confusion_test.png', dpi=150, bbox_inches='tight')
    plt.close()
    print('Matriz de confusión:\n', cm)

    errores = np.where(y_real != y_pred)[0]
    if len(errores):
        plt.figure(figsize=(12, 9))
        for k, i in enumerate(errores[:12]):
            plt.subplot(3, 4, k + 1)
            plt.imshow(Image.open(rutas[i]).convert('RGB'))
            plt.title(f'real {CLASES[y_real[i]]}\npred {CLASES[y_pred[i]]} {probs[i].max():.0%}', fontsize=8)
            plt.axis('off')
        plt.tight_layout(); plt.savefig(RESULTADOS / 'ejemplos_errores.png', dpi=150); plt.close()

    especificidad = None
    propias = sorted((DATA / 'propias' / 'normal').glob('*'))
    if propias:
        x = np.stack([np.array(Image.open(p).convert('RGB').resize((TAM, TAM))) for p in propias]).astype('float32')
        especificidad = float((modelo.predict(x, verbose=0).argmax(1) == 0).mean())
        print(f'Normal bien clasificado en fotos propias: {especificidad:.1%}')

    # Grad-CAM
    base = modelo.get_layer('mobilenetv2_1.00_224')
    pre = modelo.get_layer('preprocesado')
    mapa_modelo = keras.Model(base.input, [base.get_layer('Conv_1').output, base.output])
    cabeza = [modelo.get_layer(n) for n in ('gap', 'dropout', 'clases')]

    def gradcam(img):
        x = tf.convert_to_tensor(img[None].astype('float32'))
        with tf.GradientTape() as cinta:
            mapas, y = mapa_modelo(pre(x))
            cinta.watch(mapas)
            for capa in cabeza:
                y = capa(y)
            clase = tf.argmax(y[0])
            puntaje = y[:, clase]
        grad = cinta.gradient(puntaje, mapas)
        cam = tf.nn.relu(tf.reduce_sum(mapas[0] * tf.reduce_mean(grad, axis=(0, 1, 2)), -1)).numpy()
        cam = cam / (cam.max() + 1e-8)
        return np.array(Image.fromarray(np.uint8(cam * 255)).resize((TAM, TAM))) / 255, int(clase), float(y[0, clase])

    rng = np.random.default_rng(SEMILLA)
    plt.figure(figsize=(12, 12))
    k = 0
    for c in range(len(CLASES)):
        idx = np.where(y_real == c)[0]
        for i in rng.choice(idx, min(3, len(idx)), replace=False):
            img = np.array(Image.open(rutas[i]).convert('RGB').resize((TAM, TAM)))
            cam, pred, p = gradcam(img)
            k += 1
            plt.subplot(3, 3, k)
            plt.imshow(img); plt.imshow(cam, cmap='jet', alpha=0.4)
            plt.title(f'real {CLASES[c]} · pred {CLASES[pred]} {p:.0%}', fontsize=9); plt.axis('off')
    plt.tight_layout(); plt.savefig(RESULTADOS / 'gradcam.png', dpi=150); plt.close()

    # Exportación
    export = AQUI / 'export_tfjs'
    if export.exists():
        shutil.rmtree(export)
    model_dir, demo_dir = export / 'model', export / 'demo'
    exportar_tfjs(modelo, model_dir)
    r = lambda v: None if v is None else round(float(v), 4)
    labels = {
        'clases': CLASES, 'version': 'ojosano_v1', 'preprocesado': '0_255',
        'metricas': {
            'exactitud': r(rep['accuracy']),
            'sensibilidad_catarata': r(rep['catarata']['recall']),
            'sensibilidad_ojo_rojo': r(rep['ojo_rojo']['recall']),
            'especificidad_propias': r(especificidad),
        },
        'prueba': False,
    }
    (model_dir / 'labels.json').write_text(json.dumps(labels, indent=2, ensure_ascii=False) + '\n')
    print(f"Tamaño del modelo: {sum(f.stat().st_size for f in model_dir.iterdir()) / 1e6:.1f} MB")

    # Fotos de demo + paridad
    demo_dir.mkdir(parents=True)
    lista = []
    for c in range(len(CLASES)):
        cand = sorted([i for i in np.where(y_real == c)[0] if y_pred[i] == c], key=lambda i: -probs[i].max())[:3]
        if len(cand) < 3:
            cand += [i for i in np.where(y_real == c)[0] if i not in cand][:3 - len(cand)]
        for n, i in enumerate(cand, 1):
            im = Image.open(rutas[i]).convert('RGB')
            lado = min(im.size)
            izq, arr = (im.width - lado) // 2, (im.height - lado) // 2
            im = im.crop((izq, arr, izq + lado, arr + lado)).resize((448, 448), Image.LANCZOS)
            nombre = f'{CLASES[c]}_{n}.jpg'
            im.save(demo_dir / nombre, quality=92)
            im = Image.open(demo_dir / nombre)  # releemos el JPG, igual que hará el navegador
            x = np.array(im.resize((TAM, TAM), Image.BILINEAR), dtype='float32')[None]
            pp = modelo.predict(x, verbose=0)[0]
            lista.append({'archivo': nombre, 'clase': CLASES[c], 'original': Path(rutas[i]).name.split('_', 1)[-1],
                          'clase_python': CLASES[int(pp.argmax())], 'confianza_python': round(float(pp.max()), 4)})
    (demo_dir / 'demo.json').write_text(json.dumps(lista, indent=2, ensure_ascii=False) + '\n')

    if copiar_a_app:
        destino_model = APP_PUBLIC / 'model'
        for f in destino_model.glob('*'):
            if f.suffix in ('.json', '.bin'):
                f.unlink()
        for f in model_dir.iterdir():
            shutil.copy2(f, destino_model / f.name)
        for f in demo_dir.iterdir():
            shutil.copy2(f, APP_PUBLIC / 'demo' / f.name)
        print('✓ Modelo y fotos de demo copiados a app/public/')
    print(json.dumps(labels, indent=2, ensure_ascii=False))
    return labels


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description='OjoSano: datos → entrenamiento → exportación')
    ap.add_argument('--dataset', help='.zip de Mendeley o carpeta descomprimida')
    ap.add_argument('--solo', choices=['datos', 'entrenar', 'exportar'], help='hacer solo un paso')
    ap.add_argument('--epocas1', type=int, default=15)
    ap.add_argument('--epocas2', type=int, default=10)
    ap.add_argument('--sin-fase2', action='store_true')
    a = ap.parse_args()
    if a.solo in (None, 'datos'):
        if not a.dataset:
            ap.error('falta --dataset')
        preparar_datos(descomprimir(Path(a.dataset)))
    if a.solo in (None, 'entrenar'):
        entrenar(a.epocas1, a.epocas2, not a.sin_fase2)
    if a.solo in (None, 'exportar'):
        evaluar_y_exportar()
