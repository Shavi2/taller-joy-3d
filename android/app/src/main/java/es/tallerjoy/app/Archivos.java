package es.tallerjoy.app;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.util.List;

/**
 * Presta a otra app el archivo que se comparte, con su nombre de verdad.
 * No está abierto a nadie: Android solo deja leerlo a la app que se elija en el menú de compartir.
 */
public class Archivos extends ContentProvider {

    private static final String AUTORIDAD = "es.tallerjoy.app.archivos";

    static File carpeta(Context c) {
        return new File(c.getCacheDir(), "compartir");
    }

    static Uri direccion(File f) {
        return new Uri.Builder().scheme("content").authority(AUTORIDAD).appendPath(f.getName()).build();
    }

    private File archivo(Uri u) throws FileNotFoundException {
        List<String> p = u.getPathSegments();
        // Un nombre suelto, para que nadie pueda salir de la carpeta
        if (p.size() != 1 || p.get(0).contains("/") || p.get(0).startsWith(".")) throw new FileNotFoundException(String.valueOf(u));
        return new File(carpeta(getContext()), p.get(0));
    }

    @Override
    public ParcelFileDescriptor openFile(Uri u, String modo) throws FileNotFoundException {
        if (!"r".equals(modo)) throw new FileNotFoundException("solo lectura");
        return ParcelFileDescriptor.open(archivo(u), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri u, String[] columnas, String donde, String[] valores, String orden) {
        File f;
        try {
            f = archivo(u);
        } catch (FileNotFoundException e) {
            return null;
        }
        String[] c = columnas != null ? columnas : new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        Object[] fila = new Object[c.length];
        for (int i = 0; i < c.length; i++) {
            if (OpenableColumns.DISPLAY_NAME.equals(c[i])) fila[i] = f.getName();
            else if (OpenableColumns.SIZE.equals(c[i])) fila[i] = f.length();
        }
        MatrixCursor m = new MatrixCursor(c, 1);
        m.addRow(fila);
        return m;
    }

    @Override
    public String getType(Uri u) {
        return MainActivity.formato(String.valueOf(u.getLastPathSegment()));
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public Uri insert(Uri u, ContentValues v) {
        throw new UnsupportedOperationException();
    }

    @Override
    public int delete(Uri u, String donde, String[] valores) {
        throw new UnsupportedOperationException();
    }

    @Override
    public int update(Uri u, ContentValues v, String donde, String[] valores) {
        throw new UnsupportedOperationException();
    }
}
