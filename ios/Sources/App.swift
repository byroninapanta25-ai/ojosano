import UIKit
import WebKit
import AVFoundation

// OjoSano para iPhone: una pantalla con un WKWebView que abre la app web
// (www/index.html = el mismo OjoSano.html de un solo archivo).
// Todo funciona sin internet; nada sale del teléfono salvo que la persona
// toque "Enviar al especialista".

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let w = UIWindow(frame: UIScreen.main.bounds)
        w.rootViewController = WebViewController()
        w.makeKeyAndVisible()
        window = w
        return true
    }
}

/// Sirve la carpeta "www" en ojosano://app/... (contexto seguro: deja usar la cámara).
final class EsquemaLocal: NSObject, WKURLSchemeHandler {
    let raiz: URL = Bundle.main.resourceURL!.appendingPathComponent("www")

    func webView(_ webView: WKWebView, start tarea: WKURLSchemeTask) {
        guard let url = tarea.request.url else { return }
        var ruta = url.path
        if ruta.isEmpty || ruta == "/" { ruta = "/index.html" }
        if ruta.contains("..") {
            tarea.didFailWithError(NSError(domain: "OjoSano", code: 403))
            return
        }
        let archivo = raiz.appendingPathComponent(String(ruta.dropFirst()))
        guard let datos = try? Data(contentsOf: archivo) else {
            tarea.didFailWithError(NSError(domain: "OjoSano", code: 404))
            return
        }
        let cabeceras = [
            "Content-Type": EsquemaLocal.tipo(archivo.pathExtension.lowercased()),
            "Content-Length": String(datos.count),
            "Cache-Control": "no-cache",
            "Access-Control-Allow-Origin": "*",
        ]
        let respuesta = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: cabeceras)!
        tarea.didReceive(respuesta)
        tarea.didReceive(datos)
        tarea.didFinish()
    }

    func webView(_ webView: WKWebView, stop tarea: WKURLSchemeTask) {}

    static func tipo(_ ext: String) -> String {
        switch ext {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "svg": return "image/svg+xml"
        case "txt": return "text/plain; charset=utf-8"
        default: return "application/octet-stream"
        }
    }
}

final class WebViewController: UIViewController, WKUIDelegate, WKNavigationDelegate, WKScriptMessageHandler {
    var web: WKWebView!
    let voz = AVSpeechSynthesizer()

    override func loadView() {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(EsquemaLocal(), forURLScheme: "ojosano")
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []

        // Mismo puente que en Android: la página llama a window.OjoSanoAndroid.hablar() y .compartir().
        let ucc = WKUserContentController()
        let puente = """
        window.OjoSanoAndroid = {
          hablar: function (t) { window.webkit.messageHandlers.ojo.postMessage({ k: 'hablar', t: String(t) }); },
          compartir: function (b, n, t, ti) { window.webkit.messageHandlers.ojo.postMessage({ k: 'compartir', b: b, n: n, t: t, ti: ti }); }
        };
        """
        ucc.addUserScript(WKUserScript(source: puente, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        // Si algo falla al arrancar, se muestra el error en pantalla (para poder corregirlo).
        let errores = """
        (function () {
          function mostrar(m) {
            try {
              var d = document.getElementById('__err');
              if (!d) {
                d = document.createElement('pre'); d.id = '__err';
                d.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;background:#b00020;color:#fff;font:12px monospace;padding:8px;white-space:pre-wrap;border-radius:8px;max-height:40vh;overflow:auto';
                (document.body || document.documentElement).appendChild(d);
              }
              d.textContent += m + '\\n';
            } catch (e) {}
          }
          window.addEventListener('error', function (e) {
            mostrar('Error: ' + (e.message || e.type) + ' ' + (e.filename || (e.target && (e.target.src || e.target.href)) || '') + ':' + (e.lineno || ''));
          }, true);
          window.addEventListener('unhandledrejection', function (e) {
            var r = e.reason; mostrar('Promesa: ' + (r && (r.stack || r.message) || r));
          });
          setTimeout(function () {
            var b = document.getElementById('btn-empezar');
            if (b && !b.textContent) mostrar('La app no arranco (sin textos despues de 8 s).');
          }, 8000);
        })();
        """
        ucc.addUserScript(WKUserScript(source: errores, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        ucc.add(self, name: "ojo")
        config.userContentController = ucc

        web = WKWebView(frame: .zero, configuration: config)
        web.uiDelegate = self
        web.navigationDelegate = self
        web.scrollView.contentInsetAdjustmentBehavior = .automatic
        web.isOpaque = false
        web.backgroundColor = UIColor { rasgos in
            rasgos.userInterfaceStyle == .dark
                ? UIColor(red: 0.06, green: 0.08, blue: 0.08, alpha: 1)
                : UIColor(red: 0.96, green: 0.97, blue: 0.96, alpha: 1)
        }
        view = web
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
        web.load(URLRequest(url: URL(string: "ojosano://app/index.html")!))
    }

    // Da permiso de cámara a la página (iOS ya pidió el permiso del sistema).
    @available(iOS 15.0, *)
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(.grant)
    }

    // Enlaces externos (por ejemplo el DOI del dataset) se abren en Safari.
    func webView(_ webView: WKWebView, decidePolicyFor accion: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let u = accion.request.url, !["ojosano", "about", "blob", "data"].contains(u.scheme ?? "") {
            UIApplication.shared.open(u)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func userContentController(_ ucc: WKUserContentController, didReceive mensaje: WKScriptMessage) {
        guard let m = mensaje.body as? [String: Any], let k = m["k"] as? String else { return }
        switch k {
        case "hablar":
            guard let t = m["t"] as? String else { return }
            voz.stopSpeaking(at: .immediate)
            let frase = AVSpeechUtterance(string: t)
            frase.voice = WebViewController.mejorVozEspanol()
            frase.rate = AVSpeechUtteranceDefaultSpeechRate * 1.02
            voz.speak(frase)
        case "compartir":
            guard let b = m["b"] as? String,
                  let datos = Data(base64Encoded: b, options: .ignoreUnknownCharacters) else { return }
            let texto = (m["t"] as? String) ?? ""
            var elementos: [Any] = []
            if let foto = UIImage(data: datos) {
                elementos = [foto, texto]
            } else {
                // Otros archivos (el .zip del registro de ojos): se comparten como archivo.
                let nombre = ((m["n"] as? String) ?? "ojosano.zip")
                    .components(separatedBy: CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "._-")).inverted)
                    .joined(separator: "_")
                let url = FileManager.default.temporaryDirectory.appendingPathComponent(nombre)
                guard (try? datos.write(to: url, options: .atomic)) != nil else { return }
                elementos = [url]
            }
            let compartir = UIActivityViewController(activityItems: elementos, applicationActivities: nil)
            compartir.popoverPresentationController?.sourceView = view
            compartir.popoverPresentationController?.sourceRect =
                CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            present(compartir, animated: true)
        default:
            break
        }
    }

    // Prefiere una voz en español de buena calidad y con acento latino.
    static func mejorVozEspanol() -> AVSpeechSynthesisVoice? {
        var mejor: AVSpeechSynthesisVoice?
        var puntos = -1
        for v in AVSpeechSynthesisVoice.speechVoices() where v.language.hasPrefix("es") {
            var p = v.quality == .enhanced ? 50 : 0
            if #available(iOS 16.0, *), v.quality == .premium { p = 80 }
            if ["es-MX", "es-US", "es-419", "es-CO"].contains(v.language) { p += 25 }
            else if v.language == "es-ES" { p += 10 }
            if p > puntos { puntos = p; mejor = v }
        }
        return mejor ?? AVSpeechSynthesisVoice(language: "es-MX")
    }
}
