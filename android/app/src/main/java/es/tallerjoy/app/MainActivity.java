package es.tallerjoy.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.res.Configuration;
import android.database.Cursor;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/**
 * Enseña la página de la app, que va dentro del APK, y le presta lo que un navegador no le daría aquí:
 * guardar en Descargas, compartir, abrir archivos de otras apps y el botón Atrás.
 */
public class MainActivity extends Activity {

    private static final String TAG = "TallerJOY";
    /** Dirección reservada por Google para esto: nunca sale a internet. */
    private static final String HOST = "appassets.androidplatform.net";
    /** Donde empieza el selector de archivos: es adonde van los modelos que se bajan de internet. */
    private static final Uri DESCARGAS = DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", "primary:Download");
    private static final int ELEGIR = 1;
    private static final int ELEGIR_IMAGEN = 2;
    private static final int CREAR = 3;
    private static final String ULTIMO = "ultimo";
    /** Versión del motor web (Android System WebView) desde la que la página se ve bien. */
    private static final int MOTOR = 108;

    private WebView web;
    private boolean lista;                          // la página ya puede recibir archivos
    private ValueCallback<Uri[]> eligiendo;         // la página espera a que se elija un archivo
    private final List<Uri> entrantes = Collections.synchronizedList(new ArrayList<>()); // abiertos desde otra app
    private int entregados;
    private final List<String> pendientes = new ArrayList<>(); // avisos para la página, mientras se abre
    private volatile File ultimo;                   // último archivo que ha preparado la página: se guarda y se comparte
    private boolean preguntar;                      // Android pregunta dónde guardar, en vez de ir a Descargas

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        boolean pruebas = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        WebView.setWebContentsDebuggingEnabled(pruebas);
        preguntar = Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || pruebas && getIntent().getBooleanExtra("preguntar", false);
        crearWeb();
        if (estado == null) {
            recoger(getIntent());
            avisarSiEsViejo();
        } else if (estado.getString(ULTIMO) != null) {
            ultimo = new File(estado.getString(ULTIMO));
        }
    }

    /**
     * Con poca memoria, Android cierra la app mientras se elige dónde guardar o qué abrir, y la vuelve a abrir al terminar:
     * hay que acordarse de qué archivo era.
     */
    @Override
    protected void onSaveInstanceState(Bundle estado) {
        super.onSaveInstanceState(estado);
        if (ultimo != null) estado.putString(ULTIMO, ultimo.getPath());
    }

    private void avisarSiEsViejo() {
        PackageInfo motor = WebView.getCurrentWebViewPackage();
        try {
            if (motor == null || Integer.parseInt(motor.versionName.split("\\.")[0]) >= MOTOR) return;
        } catch (NumberFormatException e) {
            return;
        }
        new AlertDialog.Builder(this)
                .setTitle("Falta una actualización")
                .setMessage("Este móvil tiene un motor web antiguo y Taller JOY puede verse mal. Se actualiza gratis desde Play Store.")
                .setPositiveButton("Actualizar", (d, w) -> abrir(new Intent(Intent.ACTION_VIEW,
                        Uri.parse("https://play.google.com/store/apps/details?id=" + motor.packageName)), "No encuentro Play Store."))
                .setNegativeButton("Seguir así", null)
                .show();
    }

    private void crearWeb() {
        lista = false;
        eligiendo = null; // si había una página esperando un archivo, ya no está
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true); // «Mis modelos» y el diseño a medias
        s.setAllowFileAccess(false);
        s.setTextZoom(100);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setWebViewClient(new Pagina());
        web.setWebChromeClient(new Ventana());
        web.addJavascriptInterface(new Puente(), "TallerAndroid");
        setContentView(web);
        vestir();
        web.loadUrl("https://" + HOST + "/index.html");
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        vestir();
    }

    /** Los bordes de la pantalla, del color de la página, también si el modo oscuro cambia con la app abierta. */
    private void vestir() {
        int papel = getColor(R.color.papel);
        boolean noche = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        getWindow().setBackgroundDrawable(new ColorDrawable(papel));
        getWindow().setStatusBarColor(papel);
        getWindow().setNavigationBarColor(papel);
        web.setBackgroundColor(papel);
        View v = getWindow().getDecorView();
        int iconosOscuros = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        int antes = v.getSystemUiVisibility();
        v.setSystemUiVisibility(noche ? antes & ~iconosOscuros : antes | iconosOscuros);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        recoger(intent);
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("!!(window.App && App.atras && App.atras())", v -> {
            if (!"true".equals(v)) moveTaskToBack(true);
        });
    }

    /* ── Archivos que llegan de otra app ── */

    private void recoger(Intent i) {
        if (i == null || i.getAction() == null) return;
        List<Uri> nuevos = new ArrayList<>();
        switch (i.getAction()) {
            case Intent.ACTION_VIEW:
                if (i.getData() != null) nuevos.add(i.getData());
                break;
            case Intent.ACTION_SEND: {
                Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM);
                if (u != null) nuevos.add(u);
                break;
            }
            case Intent.ACTION_SEND_MULTIPLE: {
                List<Uri> l = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                if (l != null) nuevos.addAll(l);
                break;
            }
            default:
                return;
        }
        for (Uri u : nuevos) if (ContentResolver.SCHEME_CONTENT.equals(u.getScheme())) entrantes.add(u);
        entregar();
    }

    private void entregar() {
        if (!lista || entregados >= entrantes.size()) return;
        JSONArray l = new JSONArray();
        try {
            for (; entregados < entrantes.size(); entregados++) {
                l.put(new JSONObject().put("url", "/abrir/" + entregados).put("name", nombre(entrantes.get(entregados))));
            }
        } catch (JSONException e) {
            Log.e(TAG, "archivo entrante", e);
        }
        web.evaluateJavascript("App.recibir(" + l + ")", null);
    }

    /** Avisa a la página, o lo deja para cuando termine de abrirse. */
    private void decir(String js) {
        if (lista) web.evaluateJavascript(js, null);
        else pendientes.add(js);
    }

    private String nombre(Uri u) {
        try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0);
        } catch (RuntimeException e) {
            Log.w(TAG, "sin nombre: " + u, e);
        }
        String n = u.getLastPathSegment();
        return n == null ? "modelo.stl" : n;
    }

    /* ── La página ── */

    private class Pagina extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            if (!HOST.equals(r.getUrl().getHost())) return null;
            String p = String.valueOf(r.getUrl().getPath());
            try {
                if (p.startsWith("/abrir/")) {
                    InputStream i = getContentResolver().openInputStream(entrantes.get(Integer.parseInt(p.substring(7))));
                    if (i == null) throw new IOException("vacío");
                    return respuesta(200, "OK", "application/octet-stream", i);
                }
                return respuesta(200, "OK", tipo(p), getAssets().open(p.substring(1)));
            } catch (IOException | RuntimeException e) {
                Log.w(TAG, "no está: " + p, e);
                return respuesta(404, "Not Found", "text/plain", new ByteArrayInputStream(new byte[0]));
            }
        }

        private WebResourceResponse respuesta(int codigo, String motivo, String tipo, InputStream datos) {
            return new WebResourceResponse(tipo, tipo.startsWith("text/") ? "utf-8" : null, codigo, motivo,
                    Collections.singletonMap("Cache-Control", "no-cache"), datos);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (HOST.equals(r.getUrl().getHost())) return false;
            abrir(new Intent(Intent.ACTION_VIEW, r.getUrl()), "No hay ningún navegador para abrir esa web.");
            return true;
        }

        @Override
        public void onPageFinished(WebView v, String url) {
            lista = true;
            entregar();
            for (String js : pendientes) web.evaluateJavascript(js, null);
            pendientes.clear();
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            Log.e(TAG, "la página se ha cerrado " + (d.didCrash() ? "por un fallo" : "por falta de memoria") + "; vuelve a abrirse con lo guardado");
            ((ViewGroup) v.getParent()).removeView(v);
            v.destroy();
            crearWeb();
            return true;
        }
    }

    private static String tipo(String ruta) {
        switch (ruta.substring(ruta.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT)) {
            case "html": return "text/html";
            case "css": return "text/css";
            case "js": return "text/javascript";
            case "txt": return "text/plain";
            case "webp": return "image/webp";
            case "woff2": return "font/woff2";
            default: return "application/octet-stream";
        }
    }

    private void abrir(Intent i, String fallo) {
        try {
            startActivity(i);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, fallo, Toast.LENGTH_LONG).show();
        }
    }

    private class Ventana extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> respuesta, FileChooserParams p) {
            if (eligiendo != null) eligiendo.onReceiveValue(null);
            eligiendo = respuesta;
            boolean imagen = false;
            for (String t : p.getAcceptTypes()) if (t.startsWith("image/")) imagen = true;
            Intent i = imagen
                    ? new Intent(Intent.ACTION_GET_CONTENT).setType("image/*")
                    : new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*") // los móviles no reconocen .stl ni .3mf como tipo
                    .putExtra(DocumentsContract.EXTRA_INITIAL_URI, DESCARGAS);
            i.addCategory(Intent.CATEGORY_OPENABLE)
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            try {
                startActivityForResult(i, imagen ? ELEGIR_IMAGEN : ELEGIR);
                return true;
            } catch (ActivityNotFoundException e) {
                eligiendo = null;
                return false;
            }
        }

        @Override
        public boolean onConsoleMessage(ConsoleMessage m) {
            Log.println(m.messageLevel() == ConsoleMessage.MessageLevel.ERROR ? Log.ERROR : Log.INFO, TAG,
                    m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
            return true;
        }
    }

    @Override
    protected void onActivityResult(int que, int resultado, Intent datos) {
        super.onActivityResult(que, resultado, datos);
        boolean bien = resultado == RESULT_OK && datos != null;
        if (que == ELEGIR || que == ELEGIR_IMAGEN) {
            List<Uri> l = new ArrayList<>();
            ClipData c = bien ? datos.getClipData() : null;
            if (c != null) for (int i = 0; i < c.getItemCount(); i++) l.add(c.getItemAt(i).getUri());
            else if (bien && datos.getData() != null) l.add(datos.getData());
            if (eligiendo != null) {
                eligiendo.onReceiveValue(l.isEmpty() ? null : l.toArray(new Uri[0]));
                eligiendo = null;
            } else if (que == ELEGIR) { // la página que lo pidió ya no está: se abre como si llegara de otra app
                entrantes.addAll(l);
                entregar();
            } else if (!l.isEmpty()) {
                Toast.makeText(this, "Elige otra vez la imagen.", Toast.LENGTH_LONG).show();
            }
        } else if (que == CREAR && bien && datos.getData() != null) {
            Uri u = datos.getData();
            try {
                try (OutputStream o = getContentResolver().openOutputStream(u)) {
                    copiar(ultimo, o);
                }
                decir("App.guardado(" + JSONObject.quote(nombre(u)) + ")");
            } catch (IOException | RuntimeException e) {
                Log.e(TAG, "al guardar", e);
                Toast.makeText(this, "No se ha podido guardar.", Toast.LENGTH_LONG).show();
            }
        }
    }

    private static void copiar(File de, OutputStream a) throws IOException {
        if (a == null) throw new IOException("sin destino");
        try (InputStream i = new FileInputStream(de)) {
            byte[] b = new byte[65536];
            for (int n; (n = i.read(b)) > 0; ) a.write(b, 0, n);
        }
    }

    static String formato(String nombre) {
        return nombre.toLowerCase(Locale.ROOT).endsWith(".zip") ? "application/zip" : "application/octet-stream";
    }

    /** Lo que la página puede pedir: ver enAndroid() en nube.js. */
    private class Puente {
        private OutputStream out;

        @JavascriptInterface
        public synchronized void empezar() throws IOException {
            if (out != null) out.close();
            File carpeta = Archivos.carpeta(MainActivity.this);
            if (!carpeta.isDirectory() && !carpeta.mkdirs()) throw new IOException("sin sitio");
            out = new FileOutputStream(new File(carpeta, ".a-medias"));
        }

        @JavascriptInterface
        public synchronized void trozo(String base64) throws IOException {
            out.write(Base64.decode(base64, Base64.DEFAULT));
        }

        /** Devuelve el nombre con el que ha quedado, «?» si Android está preguntando dónde, o nada si falla. */
        @JavascriptInterface
        public synchronized String guardar(String nombre) throws IOException {
            out.close();
            out = null;
            File carpeta = Archivos.carpeta(MainActivity.this), medias = new File(carpeta, ".a-medias");
            File f = new File(carpeta, nombre.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]|^\\.+", " ").trim());
            long ayer = System.currentTimeMillis() - 24 * 3600 * 1000L; // los de hoy pueden estar aún leyéndose en otra app
            File[] antes = carpeta.listFiles();
            if (antes != null) for (File a : antes) if (a.lastModified() < ayer && !a.delete()) Log.w(TAG, "no se borra " + a);
            if (!medias.renameTo(f)) return null;
            ultimo = f;
            if (!preguntar) return enDescargas(f);
            runOnUiThread(() -> {
                try {
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                            .addCategory(Intent.CATEGORY_OPENABLE)
                            .setType(formato(f.getName()))
                            .putExtra(Intent.EXTRA_TITLE, f.getName()), CREAR);
                } catch (ActivityNotFoundException e) {
                    Toast.makeText(MainActivity.this, "No se ha podido guardar.", Toast.LENGTH_LONG).show();
                }
            });
            return "?";
        }

        @JavascriptInterface
        public void compartir() {
            File f = ultimo;
            if (f == null || !f.exists()) return;
            runOnUiThread(() -> {
                Uri u = Archivos.direccion(f);
                Intent i = new Intent(Intent.ACTION_SEND)
                        .setType(formato(f.getName()))
                        .putExtra(Intent.EXTRA_STREAM, u)
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                i.setClipData(ClipData.newRawUri(f.getName(), u));
                Intent menu = Intent.createChooser(i, null);
                menu.putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, new ComponentName[]{getComponentName()}); // no a sí misma
                abrir(menu, "No hay ninguna app para compartirlo.");
            });
        }

        private String enDescargas(File f) {
            ContentResolver r = getContentResolver();
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, f.getName());
            v.put(MediaStore.MediaColumns.MIME_TYPE, formato(f.getName()));
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Taller JOY");
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri u = null;
            try {
                u = r.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (u == null) throw new IOException("Descargas no responde");
                try (OutputStream o = r.openOutputStream(u)) {
                    copiar(f, o);
                }
                v.clear();
                v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                r.update(u, v, null, null);
                return nombre(u);
            } catch (IOException | RuntimeException e) {
                Log.e(TAG, "al guardar en Descargas", e);
                if (u != null) r.delete(u, null, null);
                return null;
            }
        }
    }
}
