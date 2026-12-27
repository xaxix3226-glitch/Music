package com.coda.player;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.net.Uri;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Size;
import android.webkit.WebResourceResponse;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/** Reads the phone's music and writes files to Downloads. */
class Library {
    private final ContentResolver resolver;

    Library(Context context) {
        resolver = context.getContentResolver();
    }

    private static Uri uri(long id) {
        return ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id);
    }

    private static String text(Cursor c, int column) {
        String value = c.getString(column);
        return value == null ? "" : value;
    }

    String list() {
        String[] columns = {
            MediaStore.Audio.Media._ID, MediaStore.Audio.Media.DISPLAY_NAME, MediaStore.Audio.Media.TITLE,
            MediaStore.Audio.Media.ARTIST, MediaStore.Audio.Media.ALBUM, MediaStore.Audio.Media.DURATION,
            MediaStore.Audio.Media.SIZE, MediaStore.Audio.Media.DATE_ADDED, MediaStore.Audio.Media.DATE_MODIFIED,
            MediaStore.Audio.Media.YEAR, MediaStore.Audio.Media.RELATIVE_PATH, MediaStore.Audio.Media.ALBUM_ID,
        };
        String where = MediaStore.Audio.Media.IS_MUSIC + " != 0 OR " + MediaStore.Audio.Media.IS_PODCAST + " != 0";
        JSONArray songs = new JSONArray();
        Map<Long, Boolean> covers = new HashMap<>();
        try (Cursor c = resolver.query(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, columns, where, null,
                MediaStore.Audio.Media.DATE_ADDED + " DESC")) {
            while (c != null && c.moveToNext()) {
                long id = c.getLong(0);
                Boolean hasArt = covers.get(c.getLong(11));
                if (hasArt == null) {
                    hasArt = thumbnail(id, 64) != null;
                    covers.put(c.getLong(11), hasArt);
                }
                String folder = text(c, 10).replaceAll("/$", "");
                songs.put(new JSONObject()
                        .put("id", String.valueOf(id))
                        .put("fileName", text(c, 1))
                        .put("title", text(c, 2))
                        .put("artist", text(c, 3))
                        .put("album", text(c, 4))
                        .put("durationMs", c.getLong(5))
                        .put("size", c.getLong(6))
                        .put("addedMs", c.getLong(7) * 1000)
                        .put("modifiedMs", c.getLong(8) * 1000)
                        .put("year", c.getInt(9))
                        .put("folder", "/" + folder)
                        .put("hasArt", hasArt.booleanValue()));
            }
        } catch (JSONException | RuntimeException e) {
            return "[]";
        }
        return songs.toString();
    }

    Bitmap thumbnail(long id, int size) {
        try {
            return resolver.loadThumbnail(uri(id), new Size(size, size), null);
        } catch (IOException | RuntimeException e) {
            return null;
        }
    }

    WebResourceResponse audio(long id) throws IOException {
        InputStream in = resolver.openInputStream(uri(id));
        String type = resolver.getType(uri(id));
        return new WebResourceResponse(type == null ? "audio/mpeg" : type, null, in);
    }

    WebResourceResponse art(long id) throws IOException {
        Bitmap bitmap = thumbnail(id, 512);
        if (bitmap == null) throw new IOException("No artwork");
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        bitmap.compress(Bitmap.CompressFormat.JPEG, 88, out);
        return new WebResourceResponse("image/jpeg", null, new ByteArrayInputStream(out.toByteArray()));
    }

    Uri save(String name, String mimeType, String base64) {
        ContentValues values = new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME, name);
        values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
        Uri target = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (target == null) return null;
        try (OutputStream out = resolver.openOutputStream(target)) {
            if (out == null) return null;
            out.write(Base64.decode(base64, Base64.DEFAULT));
            return target;
        } catch (IOException | RuntimeException e) {
            resolver.delete(target, null, null);
            return null;
        }
    }
}
