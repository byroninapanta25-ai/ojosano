package ec.ojosano.app;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Entrega a WhatsApp, correo, etc. la foto que se va a compartir
 * (solo lectura, solo archivos de cache/compartir/ y solo con permiso temporal).
 */
public class Archivos extends ContentProvider {

    public static final String AUTORIDAD = "ec.ojosano.app.archivos";

    private File archivo(Uri uri) throws FileNotFoundException {
        String nombre = uri.getLastPathSegment();
        if (nombre == null || nombre.contains("/") || nombre.contains("..")) {
            throw new FileNotFoundException();
        }
        File f = new File(new File(getContext().getCacheDir(), "compartir"), nombre);
        if (!f.exists()) throw new FileNotFoundException();
        return f;
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String modo) throws FileNotFoundException {
        return ParcelFileDescriptor.open(archivo(uri), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public String getType(Uri uri) {
        return tipo(uri.getLastPathSegment());
    }

    /** Tipo de archivo según la extensión (fotos .jpg o el .zip del registro de ojos). */
    static String tipo(String nombre) {
        if (nombre != null && nombre.toLowerCase(java.util.Locale.ROOT).endsWith(".zip")) {
            return "application/zip";
        }
        return "image/jpeg";
    }

    @Override
    public Cursor query(Uri uri, String[] columnas, String seleccion, String[] args, String orden) {
        try {
            File f = archivo(uri);
            MatrixCursor cursor = new MatrixCursor(
                    new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
            cursor.addRow(new Object[] {f.getName(), f.length()});
            return cursor;
        } catch (FileNotFoundException e) {
            return null;
        }
    }

    @Override
    public Uri insert(Uri uri, ContentValues valores) {
        return null;
    }

    @Override
    public int update(Uri uri, ContentValues valores, String seleccion, String[] args) {
        return 0;
    }

    @Override
    public int delete(Uri uri, String seleccion, String[] args) {
        return 0;
    }
}
