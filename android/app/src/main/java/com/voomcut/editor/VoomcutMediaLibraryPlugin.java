package com.voomcut.editor;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Size;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

@CapacitorPlugin(
    name = "VoomcutMediaLibrary",
    permissions = {
        @Permission(
            alias = "mediaImages",
            strings = {Manifest.permission.READ_MEDIA_IMAGES}
        ),
        @Permission(
            alias = "mediaVideo",
            strings = {Manifest.permission.READ_MEDIA_VIDEO}
        ),
        @Permission(
            alias = "legacyStorage",
            strings = {Manifest.permission.READ_EXTERNAL_STORAGE}
        )
    }
)
public class VoomcutMediaLibraryPlugin extends Plugin {

    private boolean hasMediaPermissions() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return getPermissionState("mediaImages") == PermissionState.GRANTED
                || getPermissionState("mediaVideo") == PermissionState.GRANTED;
        }
        return getPermissionState("legacyStorage") == PermissionState.GRANTED;
    }

    @PluginMethod
    public void requestPermissions(PluginCall call) {
        if (hasMediaPermissions()) {
            JSObject out = new JSObject();
            out.put("granted", true);
            out.put("status", "granted");
            call.resolve(out);
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            requestPermissionForAliases(new String[]{"mediaImages", "mediaVideo"}, call, "onMediaPermissionResult");
        } else {
            requestPermissionForAlias("legacyStorage", call, "onMediaPermissionResult");
        }
    }

    @PermissionCallback
    private void onMediaPermissionResult(PluginCall call) {
        boolean granted = hasMediaPermissions();
        JSObject out = new JSObject();
        out.put("granted", granted);
        out.put("status", granted ? "granted" : "denied");
        if (!granted) {
            out.put("message", "Allow Photos & Videos access for VoomCut in your device Settings.");
        }
        call.resolve(out);
    }

    private String encodeThumbnailDataUrl(ContentResolver resolver, Uri contentUri, long mediaId, boolean isVideo) {
        Bitmap bitmap = null;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                bitmap = resolver.loadThumbnail(contentUri, new Size(280, 280), null);
            } else if (isVideo) {
                bitmap = MediaStore.Video.Thumbnails.getThumbnail(
                    resolver,
                    mediaId,
                    MediaStore.Video.Thumbnails.MINI_KIND,
                    null
                );
            } else {
                bitmap = MediaStore.Images.Thumbnails.getThumbnail(
                    resolver,
                    mediaId,
                    MediaStore.Images.Thumbnails.MINI_KIND,
                    null
                );
            }
        } catch (Exception ignored) {
            bitmap = null;
        }

        if (bitmap == null) return null;

        try {
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.JPEG, 74, baos);
            String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
            return "data:image/jpeg;base64," + b64;
        } catch (Exception ignored) {
            return null;
        } finally {
            bitmap.recycle();
        }
    }

    private void queryMediaStore(
        ContentResolver resolver,
        boolean isVideo,
        List<JSObject> target,
        int maxPerKind
    ) {
        Uri collection = isVideo
            ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI
            : MediaStore.Images.Media.EXTERNAL_CONTENT_URI;

        String[] projection = isVideo
            ? new String[]{
                MediaStore.Video.Media._ID,
                MediaStore.Video.Media.DISPLAY_NAME,
                MediaStore.Video.Media.DATE_MODIFIED,
                MediaStore.Video.Media.DURATION,
                MediaStore.Video.Media.WIDTH,
                MediaStore.Video.Media.HEIGHT,
                MediaStore.Video.Media.MIME_TYPE
            }
            : new String[]{
                MediaStore.Images.Media._ID,
                MediaStore.Images.Media.DISPLAY_NAME,
                MediaStore.Images.Media.DATE_MODIFIED,
                MediaStore.Images.Media.WIDTH,
                MediaStore.Images.Media.HEIGHT,
                MediaStore.Images.Media.MIME_TYPE
            };

        String sortOrder = MediaStore.MediaColumns.DATE_MODIFIED + " DESC";
        Cursor cursor = null;

        try {
            cursor = resolver.query(collection, projection, null, null, sortOrder);
            if (cursor == null) return;

            int idCol = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns._ID);
            int nameCol = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.DISPLAY_NAME);
            int dateCol = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.DATE_MODIFIED);
            int widthCol = cursor.getColumnIndex(MediaStore.MediaColumns.WIDTH);
            int heightCol = cursor.getColumnIndex(MediaStore.MediaColumns.HEIGHT);
            int mimeCol = cursor.getColumnIndex(MediaStore.MediaColumns.MIME_TYPE);
            int durationCol = isVideo ? cursor.getColumnIndex(MediaStore.Video.Media.DURATION) : -1;

            int count = 0;
            while (cursor.moveToNext() && count < maxPerKind) {
                long id = cursor.getLong(idCol);
                String name = cursor.getString(nameCol);
                long dateModSec = cursor.getLong(dateCol);
                long durationMs = (durationCol >= 0) ? cursor.getLong(durationCol) : 5000L;
                int width = (widthCol >= 0) ? cursor.getInt(widthCol) : 0;
                int height = (heightCol >= 0) ? cursor.getInt(heightCol) : 0;
                String mime = (mimeCol >= 0) ? cursor.getString(mimeCol) : (isVideo ? "video/mp4" : "image/jpeg");

                Uri uri = ContentUris.withAppendedId(collection, id);
                String thumbDataUrl = encodeThumbnailDataUrl(resolver, uri, id, isVideo);

                JSObject item = new JSObject();
                item.put("id", (isVideo ? "vid_" : "img_") + id);
                item.put("name", name != null ? name : (isVideo ? "video_" + id + ".mp4" : "photo_" + id + ".jpg"));
                item.put("kind", isVideo ? "video" : "image");
                item.put("duration", Math.max(0.5, durationMs / 1000.0));
                item.put("timestamp", dateModSec > 0 ? dateModSec * 1000L : System.currentTimeMillis());
                if (width > 0) item.put("width", width);
                if (height > 0) item.put("height", height);
                item.put("mimeType", mime);
                item.put("uri", uri.toString());
                if (thumbDataUrl != null) {
                    item.put("thumbDataUrl", thumbDataUrl);
                }

                target.add(item);
                count++;
            }
        } catch (Exception ignored) {
            // Continue gracefully if one collection is inaccessible
        } finally {
            if (cursor != null) {
                cursor.close();
            }
        }
    }

    @PluginMethod
    public void getMediaList(PluginCall call) {
        if (!hasMediaPermissions()) {
            JSObject out = new JSObject();
            out.put("items", new JSArray());
            out.put("hasMore", false);
            call.resolve(out);
            return;
        }

        final String kind = call.getString("kind", "all");
        final int limit = Math.min(240, Math.max(12, call.getInt("limit", 120)));

        getBridge().execute(() -> {
            ContentResolver resolver = getContext().getContentResolver();
            List<JSObject> combined = new ArrayList<>();

            if (!"image".equals(kind)) {
                queryMediaStore(resolver, true, combined, limit);
            }
            if (!"video".equals(kind)) {
                queryMediaStore(resolver, false, combined, limit);
            }

            Collections.sort(combined, new Comparator<JSObject>() {
                @Override
                public int compare(JSObject a, JSObject b) {
                    long ta = a.optLong("timestamp", 0L);
                    long tb = b.optLong("timestamp", 0L);
                    return Long.compare(tb, ta);
                }
            });

            JSArray array = new JSArray();
            int end = Math.min(limit, combined.size());
            for (int i = 0; i < end; i++) {
                array.put(combined.get(i));
            }

            JSObject out = new JSObject();
            out.put("items", array);
            out.put("total", combined.size());
            out.put("hasMore", combined.size() > end);
            call.resolve(out);
        });
    }

    @PluginMethod
    public void resolveMediaFile(PluginCall call) {
        final String uriStr = call.getString("uri");
        final String name = call.getString("name", "media_file");
        final String mimeType = call.getString("mimeType", "application/octet-stream");

        if (uriStr == null || uriStr.isEmpty()) {
            call.reject("Missing media URI.");
            return;
        }

        getBridge().execute(() -> {
            InputStream in = null;
            FileOutputStream out = null;
            try {
                Uri contentUri = Uri.parse(uriStr);
                String safeName = name.replaceAll("[^a-zA-Z0-9._-]", "_");
                File cacheDir = new File(getContext().getCacheDir(), "voomcut_picker");
                if (!cacheDir.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    cacheDir.mkdirs();
                }
                File tempFile = new File(cacheDir, System.currentTimeMillis() + "_" + safeName);

                in = getContext().getContentResolver().openInputStream(contentUri);
                if (in == null) {
                    call.reject("Unable to open selected media.");
                    return;
                }
                out = new FileOutputStream(tempFile);
                byte[] buffer = new byte[16 * 1024];
                int read;
                while ((read = in.read(buffer)) != -1) {
                    out.write(buffer, 0, read);
                }
                out.flush();

                JSObject res = new JSObject();
                res.put("filePath", tempFile.getAbsolutePath());
                res.put("name", name);
                res.put("mimeType", mimeType);
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Unable to prepare selected media.");
            } finally {
                try { if (in != null) in.close(); } catch (Exception ignored) {}
                try { if (out != null) out.close(); } catch (Exception ignored) {}
            }
        });
    }
}
