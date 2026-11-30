package ec.ojosano.app;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.Locale;

/**
 * OjoSano para Android: una sola pantalla con un WebView que abre la app web
 * (assets/www/: la app web en archivos separados, la misma que usa el iPhone).
 *
 * - La página se sirve desde https://appassets.androidplatform.net/ para que el
 *   navegador la trate como "segura" y deje usar la cámara (getUserMedia).
 * - Todo funciona sin internet: nada sale del celular salvo que la persona
 *   toque "Enviar al especialista".
 * - La página llama a window.OjoSanoAndroid.hablar() y .compartir() porque el
 *   WebView no trae voz ni la Web Share API.
 */
public class MainActivity extends Activity {

    private static final String HOST = "appassets.androidplatform.net";
    private static final String INICIO = "https://" + HOST + "/index.html";
    private static final int PEDIR_CAMARA = 1;
    private static final int ELEGIR_ARCHIVO = 2;

    private WebView web;
    private PermissionRequest pedidoPendiente;
    private ValueCallback<Uri[]> archivoPendiente;
    private TextToSpeech voz;
    private boolean vozLista = false;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        getWindow().setStatusBarColor(0xff0f6e6e);

        web = new WebView(this);
        setContentView(web);

        WebSettings ajustes = web.getSettings();
        ajustes.setJavaScriptEnabled(true);
        ajustes.setDomStorageEnabled(true);
        ajustes.setMediaPlaybackRequiresUserGesture(false);
        ajustes.setAllowFileAccess(false);
        ajustes.setAllowContentAccess(false);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView vista, WebResourceRequest pedido) {
                Uri url = pedido.getUrl();
                if (!HOST.equals(url.getHost())) return null;
                return servirAsset(url.getPath());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView vista, WebResourceRequest pedido) {
                Uri url = pedido.getUrl();
                if (HOST.equals(url.getHost())) return false;
                // Enlaces externos (por ejemplo el DOI del dataset): navegador del sistema.
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, url));
                } catch (Exception e) {
                    // no hay navegador
                }
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest pedido) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        if (tieneCamara()) {
                            concederVideo(pedido);
                        } else {
                            pedidoPendiente = pedido;
                            requestPermissions(new String[] {Manifest.permission.CAMERA}, PEDIR_CAMARA);
                        }
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(WebView vista, ValueCallback<Uri[]> callback,
                                             FileChooserParams parametros) {
                if (archivoPendiente != null) archivoPendiente.onReceiveValue(null);
                archivoPendiente = callback;
                try {
                    startActivityForResult(parametros.createIntent(), ELEGIR_ARCHIVO);
                } catch (Exception e) {
                    archivoPendiente = null;
                    return false;
                }
                return true;
            }
        });

        web.addJavascriptInterface(new Puente(), "OjoSanoAndroid");

        voz = new TextToSpeech(this, new TextToSpeech.OnInitListener() {
            @Override
            public void onInit(int resultado) {
                if (resultado != TextToSpeech.SUCCESS) return;
                int idioma = voz.setLanguage(new Locale("es", "EC"));
                if (idioma < 0) idioma = voz.setLanguage(new Locale("es"));
                vozLista = idioma >= 0;
                voz.setSpeechRate(1.05f);
            }
        });

        if (estado != null) {
            web.restoreState(estado);
        } else {
            web.loadUrl(INICIO);
        }
    }

    /** Lee un archivo de assets/www/ y lo devuelve al WebView. */
    private WebResourceResponse servirAsset(String ruta) {
        if (ruta == null || ruta.equals("/") || ruta.isEmpty()) ruta = "/index.html";
        if (ruta.contains("..")) return null;
        try {
            InputStream datos = getAssets().open("www" + ruta);
            return new WebResourceResponse(tipo(ruta), tipo(ruta).startsWith("text") ? "utf-8" : null, datos);
        } catch (Exception e) {
            WebResourceResponse vacio = new WebResourceResponse("text/plain", "utf-8", null);
            vacio.setStatusCodeAndReasonPhrase(404, "No encontrado");
            return vacio;
        }
    }

    private static String tipo(String ruta) {
        String r = ruta.toLowerCase(Locale.ROOT);
        if (r.endsWith(".html")) return "text/html";
        if (r.endsWith(".js") || r.endsWith(".mjs")) return "text/javascript";
        if (r.endsWith(".css")) return "text/css";
        if (r.endsWith(".json")) return "application/json";
        if (r.endsWith(".png")) return "image/png";
        if (r.endsWith(".jpg") || r.endsWith(".jpeg")) return "image/jpeg";
        if (r.endsWith(".svg")) return "image/svg+xml";
        return "application/octet-stream";
    }

    private boolean tieneCamara() {
        // Antes de Android 6 los permisos se aceptan al instalar.
        if (android.os.Build.VERSION.SDK_INT < 23) return true;
        return checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
    }

    private static void concederVideo(PermissionRequest pedido) {
        for (String recurso : pedido.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(recurso)) {
                pedido.grant(new String[] {PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                return;
            }
        }
        pedido.deny();
    }

    @Override
    public void onRequestPermissionsResult(int codigo, String[] permisos, int[] resultados) {
        if (codigo != PEDIR_CAMARA || pedidoPendiente == null) return;
        if (tieneCamara()) concederVideo(pedidoPendiente);
        else pedidoPendiente.deny(); // la página muestra "Subir foto de la galería"
        pedidoPendiente = null;
    }

    @Override
    protected void onActivityResult(int codigo, int resultado, Intent datos) {
        if (codigo == ELEGIR_ARCHIVO && archivoPendiente != null) {
            archivoPendiente.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultado, datos));
            archivoPendiente = null;
            return;
        }
        super.onActivityResult(codigo, resultado, datos);
    }

    @Override
    protected void onSaveInstanceState(Bundle estado) {
        super.onSaveInstanceState(estado);
        web.saveState(estado);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (voz != null) voz.stop();
    }

    @Override
    protected void onDestroy() {
        if (voz != null) voz.shutdown();
        web.destroy();
        super.onDestroy();
    }

    /** Funciones que la página puede llamar como window.OjoSanoAndroid.xxx(). */
    private class Puente {
        @JavascriptInterface
        public void hablar(String texto) {
            if (vozLista && texto != null) {
                voz.speak(texto, TextToSpeech.QUEUE_FLUSH, null, "guia");
            }
        }

        @JavascriptInterface
        public void compartir(String base64, String nombre, final String texto, final String titulo) {
            try {
                // Solo letras, números, guiones y punto: nada de rutas.
                String limpio = nombre.replaceAll("[^A-Za-z0-9._-]", "_");
                File carpeta = new File(getCacheDir(), "compartir");
                carpeta.mkdirs();
                File[] viejos = carpeta.listFiles();
                if (viejos != null) for (File f : viejos) f.delete();
                File foto = new File(carpeta, limpio);
                FileOutputStream salida = new FileOutputStream(foto);
                salida.write(Base64.decode(base64, Base64.DEFAULT));
                salida.close();

                final Uri uri = Uri.parse("content://" + Archivos.AUTORIDAD + "/" + limpio);
                final String tipoArchivo = Archivos.tipo(limpio);
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        Intent enviar = new Intent(Intent.ACTION_SEND);
                        enviar.setType(tipoArchivo);
                        enviar.putExtra(Intent.EXTRA_STREAM, uri);
                        enviar.putExtra(Intent.EXTRA_TEXT, texto);
                        enviar.putExtra(Intent.EXTRA_SUBJECT, titulo);
                        enviar.setClipData(ClipData.newRawUri(titulo, uri));
                        enviar.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(Intent.createChooser(enviar, titulo));
                    }
                });
            } catch (Exception e) {
                // si falla, no se comparte nada
            }
        }
    }
}
