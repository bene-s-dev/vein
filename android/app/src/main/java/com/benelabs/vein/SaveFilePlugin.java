package com.benelabs.vein;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "SaveFile")
public class SaveFilePlugin extends Plugin {

    private static final int MAX_IMPORT_BYTES = 10 * 1024 * 1024; // 10 MB Schutzlimit
    private String pendingSaveContent = null;
    private String pendingSaveFilename = null;

    @PluginMethod
    public void saveToDownloads(PluginCall call) {
        String rawFilename = call.getString("filename", "vein-save.vein");
        String content = call.getString("content");
        if (content == null || content.isEmpty()) {
            call.reject("Kein Spielstand-Inhalt zum Speichern vorhanden.");
            return;
        }
        String filename = sanitizeFilename(rawFilename);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                ContentResolver resolver = getContext().getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
                values.put(MediaStore.Downloads.MIME_TYPE, "application/octet-stream");
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                values.put(MediaStore.Downloads.IS_PENDING, 1);

                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) {
                    call.reject("Datei konnte im Downloads-Ordner nicht angelegt werden.");
                    return;
                }

                try (OutputStream os = resolver.openOutputStream(uri)) {
                    if (os == null) {
                        resolver.delete(uri, null, null);
                        call.reject("Ausgabestream für Downloads-Datei konnte nicht geöffnet werden.");
                        return;
                    }
                    os.write(content.getBytes(StandardCharsets.UTF_8));
                    os.flush();
                } catch (Exception writeErr) {
                    try {
                        resolver.delete(uri, null, null);
                    } catch (Exception ignored) { }
                    call.reject("Fehler beim Schreiben der Spielstand-Datei: " + writeErr.getMessage());
                    return;
                }

                ContentValues doneValues = new ContentValues();
                doneValues.put(MediaStore.Downloads.IS_PENDING, 0);
                resolver.update(uri, doneValues, null, null);

                String actualName = queryDisplayName(resolver, uri, filename);
                JSObject ret = new JSObject();
                ret.put("saved", true);
                ret.put("filename", actualName);
                ret.put("location", "Downloads/" + actualName);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Speichern fehlgeschlagen: " + e.getMessage());
            }
            return;
        }

        // Fallback für Android < 10 (API < 29): System-Speicherdialog (SAF, ohne Storage-Permission)
        pendingSaveContent = content;
        pendingSaveFilename = filename;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/octet-stream");
        intent.putExtra(Intent.EXTRA_TITLE, filename);
        startActivityForResult(call, intent, "handleCreateDocumentResult");
    }

    @ActivityCallback
    private void handleCreateDocumentResult(PluginCall call, ActivityResult result) {
        String content = pendingSaveContent;
        String fallbackName = pendingSaveFilename != null ? pendingSaveFilename : "vein-save.vein";
        pendingSaveContent = null;
        pendingSaveFilename = null;

        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject ret = new JSObject();
            ret.put("saved", false);
            ret.put("cancelled", true);
            ret.put("filename", fallbackName);
            call.resolve(ret);
            return;
        }

        if (content == null) {
            call.reject("Spielstand-Inhalt ging beim Speichern verloren.");
            return;
        }

        Uri uri = result.getData().getData();
        try {
            ContentResolver resolver = getContext().getContentResolver();
            try (OutputStream os = resolver.openOutputStream(uri)) {
                if (os == null) {
                    call.reject("Zieldatei konnte nicht zum Schreiben geöffnet werden.");
                    return;
                }
                os.write(content.getBytes(StandardCharsets.UTF_8));
                os.flush();
            }
            String actualName = queryDisplayName(resolver, uri, fallbackName);
            JSObject ret = new JSObject();
            ret.put("saved", true);
            ret.put("filename", actualName);
            ret.put("location", actualName);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Speichern fehlgeschlagen: " + e.getMessage());
        }
    }

    @PluginMethod
    public void pickSaveFile(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                Uri downloadsUri = Uri.parse("content://com.android.externalstorage.documents/document/primary:Download");
                intent.putExtra(DocumentsContract.EXTRA_INITIAL_URI, downloadsUri);
            } catch (Exception ignored) { }
        }
        startActivityForResult(call, intent, "handleOpenDocumentResult");
    }

    @ActivityCallback
    private void handleOpenDocumentResult(PluginCall call, ActivityResult result) {
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject ret = new JSObject();
            ret.put("cancelled", true);
            ret.put("content", "");
            call.resolve(ret);
            return;
        }

        Uri uri = result.getData().getData();
        ContentResolver resolver = getContext().getContentResolver();
        try (InputStream is = resolver.openInputStream(uri)) {
            if (is == null) {
                call.reject("Datei konnte nicht gelesen werden.");
                return;
            }
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int total = 0;
            int read;
            while ((read = is.read(chunk)) != -1) {
                total += read;
                if (total > MAX_IMPORT_BYTES) {
                    call.reject("Datei ist zu groß für einen VEIN-Spielstand.");
                    return;
                }
                buffer.write(chunk, 0, read);
            }
            String content = buffer.toString(StandardCharsets.UTF_8.name());
            String name = queryDisplayName(resolver, uri, "vein-save.vein");
            JSObject ret = new JSObject();
            ret.put("cancelled", false);
            ret.put("filename", name);
            ret.put("content", content);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Datei konnte nicht eingelesen werden: " + e.getMessage());
        }
    }

    private String sanitizeFilename(String name) {
        if (name == null || name.trim().isEmpty()) return "vein-save.vein";
        String clean = name.trim().replaceAll("[^a-zA-Z0-9._-]", "_");
        return clean.isEmpty() ? "vein-save.vein" : clean;
    }

    private String queryDisplayName(ContentResolver resolver, Uri uri, String fallback) {
        try (Cursor cursor = resolver.query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    String name = cursor.getString(idx);
                    if (name != null && !name.trim().isEmpty()) return name;
                }
            }
        } catch (Exception ignored) { }
        return fallback;
    }
}
