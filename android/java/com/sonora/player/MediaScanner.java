package com.sonora.player;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadataRetriever;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.util.LruCache;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.UnsupportedEncodingException;
import java.net.URLEncoder;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

public class MediaScanner {

    private static final byte[] EMPTY_MARKER = new byte[0];

    // Compact in-memory cover caches (3 MB full covers + 2.5 MB 160px list thumbnails)
    private static final LruCache<String, byte[]> ART_CACHE = new LruCache<String, byte[]>(3 * 1024 * 1024) {
        @Override
        protected int sizeOf(String key, byte[] value) {
            return Math.max(1, value.length);
        }
    };

    private static final LruCache<String, byte[]> THUMB_CACHE = new LruCache<String, byte[]>(2560 * 1024) {
        @Override
        protected int sizeOf(String key, byte[] value) {
            return Math.max(1, value.length);
        }
    };

    public static void trimCaches() {
        try {
            ART_CACHE.evictAll();
            THUMB_CACHE.evictAll();
        } catch (Throwable ignored) {}
    }

    private static final String[] AUDIO_EXTS = {
        ".mp3", ".flac", ".wav", ".m4a", ".aac", ".ogg", ".opus", ".webm", ".wma", ".alac"
    };

    private static void collectRecentPublicAudioFiles(File dir, List<String> out, int depth) {
        if (dir == null || !dir.exists() || !dir.isDirectory() || depth > 2 || out.size() >= 80) {
            return;
        }
        try {
            File nomedia = new File(dir, ".nomedia");
            if (nomedia.exists() && depth > 0) return;
            File[] children = dir.listFiles();
            if (children == null) return;
            long recentCutoff = System.currentTimeMillis() - (45L * 24L * 3600L * 1000L);
            for (File f : children) {
                if (out.size() >= 80) break;
                String name = f.getName();
                if (name == null || name.startsWith(".")) continue;
                if (f.isDirectory()) {
                    collectRecentPublicAudioFiles(f, out, depth + 1);
                } else if (f.isFile() && f.length() >= 16384L && isAudioMimeOrName(null, name)) {
                    if (f.lastModified() >= recentCutoff || out.size() < 40) {
                        out.add(f.getAbsolutePath());
                    }
                }
            }
        } catch (Throwable ignored) {}
    }

    private static void triggerQuickPublicFolderIndexing(Context context) {
        try {
            List<String> paths = new ArrayList<>();
            collectRecentPublicAudioFiles(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MUSIC), paths, 0);
            collectRecentPublicAudioFiles(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), paths, 0);
            collectRecentPublicAudioFiles(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PODCASTS), paths, 0);
            File extRoot = Environment.getExternalStorageDirectory();
            if (extRoot != null) {
                collectRecentPublicAudioFiles(new File(extRoot, "Telegram/Telegram Audio"), paths, 0);
                collectRecentPublicAudioFiles(new File(extRoot, "Android/media/org.telegram.messenger/Telegram/Telegram Audio"), paths, 0);
            }
            if (paths.isEmpty()) return;
            final CountDownLatch latch = new CountDownLatch(paths.size());
            MediaScannerConnection.scanFile(
                    context,
                    paths.toArray(new String[0]),
                    null,
                    (path, uri) -> latch.countDown()
            );
            latch.await(1200, TimeUnit.MILLISECONDS);
        } catch (Throwable ignored) {}
    }

    public static List<TrackItem> scanMediaStore(Context context) {
        triggerQuickPublicFolderIndexing(context);

        List<TrackItem> list = new ArrayList<>();
        Set<Long> seenIds = new HashSet<>();
        ContentResolver cr = context.getContentResolver();

        List<Uri> collections = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            try {
                Set<String> volNames = MediaStore.getExternalVolumeNames(context);
                if (volNames != null && !volNames.isEmpty()) {
                    for (String vn : volNames) {
                        if (vn != null && !vn.isEmpty()) {
                            collections.add(MediaStore.Audio.Media.getContentUri(vn));
                        }
                    }
                }
            } catch (Throwable ignored) {}
        }
        if (collections.isEmpty()) {
            collections.add((Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q)
                    ? MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL)
                    : MediaStore.Audio.Media.EXTERNAL_CONTENT_URI);
        }

        List<String> projList = new ArrayList<>();
        projList.add(MediaStore.Audio.Media._ID);
        projList.add(MediaStore.Audio.Media.TITLE);
        projList.add(MediaStore.Audio.Media.ARTIST);
        projList.add(MediaStore.Audio.Media.ALBUM);
        projList.add(MediaStore.Audio.Media.DURATION);
        projList.add(MediaStore.Audio.Media.SIZE);
        projList.add(MediaStore.Audio.Media.DATE_ADDED);
        projList.add(MediaStore.Audio.Media.DATE_MODIFIED);
        projList.add(MediaStore.Audio.Media.ALBUM_ID);
        projList.add(MediaStore.Audio.Media.DISPLAY_NAME);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            projList.add(MediaStore.Audio.Media.RELATIVE_PATH);
        } else {
            projList.add(MediaStore.Audio.Media.DATA);
        }

        // Include tracks where Android MediaStore left DURATION as NULL or 0 (common for Telegram, browser downloads, VBR MP3s, .opus/.ogg)
        String selection = "(" + MediaStore.Audio.Media.DURATION + " IS NULL OR "
                + MediaStore.Audio.Media.DURATION + " <= 0 OR "
                + MediaStore.Audio.Media.DURATION + " >= 1500)";
        String sortOrder = MediaStore.Audio.Media.TITLE + " COLLATE NOCASE ASC";
        int zeroDurProbed = 0;

        for (Uri collection : collections) {
            Cursor c = null;
            try {
                c = cr.query(collection, projList.toArray(new String[0]), selection, null, sortOrder);
                if (c != null) {
                    int idCol = c.getColumnIndexOrThrow(MediaStore.Audio.Media._ID);
                    int titleCol = c.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE);
                    int artistCol = c.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST);
                    int albumCol = c.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM);
                    int durCol = c.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION);
                    int sizeCol = c.getColumnIndexOrThrow(MediaStore.Audio.Media.SIZE);
                    int dateCol = c.getColumnIndexOrThrow(MediaStore.Audio.Media.DATE_ADDED);
                    int modCol = c.getColumnIndexOrThrow(MediaStore.Audio.Media.DATE_MODIFIED);
                    int albumIdCol = c.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM_ID);
                    int nameCol = c.getColumnIndexOrThrow(MediaStore.Audio.Media.DISPLAY_NAME);
                    int pathCol = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q)
                            ? c.getColumnIndex(MediaStore.Audio.Media.RELATIVE_PATH)
                            : c.getColumnIndex(MediaStore.Audio.Media.DATA);

                    while (c.moveToNext()) {
                        long id = c.getLong(idCol);
                        if (!seenIds.add(id)) continue;

                        Uri trackUri = ContentUris.withAppendedId(collection, id);
                        String displayName = c.getString(nameCol);
                        String rawTitle = c.getString(titleCol);
                        String rawArtist = c.getString(artistCol);
                        String rawAlbum = c.getString(albumCol);
                        long dur = c.isNull(durCol) ? 0L : c.getLong(durCol);
                        long size = c.isNull(sizeCol) ? 0L : c.getLong(sizeCol);
                        long dateAdded = c.isNull(dateCol) ? 0L : c.getLong(dateCol);
                        long dateMod = c.isNull(modCol) ? 0L : c.getLong(modCol);
                        long albumId = c.isNull(albumIdCol) ? -1L : c.getLong(albumIdCol);
                        String rawPath = pathCol >= 0 ? c.getString(pathCol) : "";

                        // Skip tiny UI click sound effects when MediaStore duration is unknown
                        if (dur <= 0L && size > 0L && size < 16384L) {
                            continue;
                        }
                        if (dur <= 0L && zeroDurProbed < 50) {
                            zeroDurProbed++;
                            MediaMetadataRetriever mmr = new MediaMetadataRetriever();
                            try {
                                mmr.setDataSource(context, trackUri);
                                String dStr = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
                                if (dStr != null) {
                                    dur = Long.parseLong(dStr);
                                }
                            } catch (Throwable ignored) {
                            } finally {
                                try { mmr.release(); } catch (Throwable ignored) {}
                            }
                            if (dur > 0L && dur < 1500L) {
                                continue;
                            }
                        }

                        TrackItem t = new TrackItem();
                        t.id = "ms_" + id;
                        t.uri = trackUri.toString();
                        t.fileName = displayName != null ? displayName.trim() : "";
                        t.title = cleanTitle(rawTitle, displayName);
                        t.artist = cleanArtist(rawArtist);
                        t.album = cleanAlbum(rawAlbum);
                        t.folder = extractFolderName(rawPath);
                        t.durationMs = Math.max(0L, dur);
                        t.sizeBytes = size;
                        t.dateAdded = dateAdded > 0 ? dateAdded : dateMod;
                        t.albumId = albumId;
                        t.artUrl = buildArtUrl(t.uri, albumId);
                        t.isBundled = false;
                        list.add(t);
                    }
                }
            } catch (Exception ignored) {
            } finally {
                if (c != null) c.close();
            }
        }
        return list;
    }

    public static void putCoverArtCache(String uriStr, long albumId, byte[] jpegBytes) {
        if (uriStr == null || uriStr.isEmpty() || jpegBytes == null || jpegBytes.length == 0) {
            return;
        }
        byte[] norm = normalizeCoverBytes(jpegBytes);
        byte[] store = (norm != null && norm.length > 0) ? norm : jpegBytes;
        ART_CACHE.put(uriStr + "|" + albumId, store);
        THUMB_CACHE.remove(uriStr + "|" + albumId);
        if (albumId != -1L) {
            ART_CACHE.put(uriStr + "|-1", store);
            THUMB_CACHE.remove(uriStr + "|-1");
        }
    }

    public static void invalidateCoverArtCache(String uriStr, long albumId) {
        if (uriStr == null || uriStr.isEmpty()) return;
        String[] keys = new String[]{
                uriStr + "|" + albumId,
                uriStr + "|-1",
                uriStr + "|0"
        };
        for (String k : keys) {
            ART_CACHE.remove(k);
            THUMB_CACHE.remove(k);
        }
    }

    public static TrackItem inspectUri(Context context, Uri uri, String folderHint) {
        if (uri == null) return null;
        TrackItem t = new TrackItem();
        String uriStr = uri.toString();
        long parsedMediaId = -1L;
        if ("media".equalsIgnoreCase(uri.getAuthority())) {
            try {
                parsedMediaId = ContentUris.parseId(uri);
            } catch (Exception ignored) {}
        }
        t.id = parsedMediaId >= 0L
                ? ("ms_" + parsedMediaId)
                : ("saf_" + Integer.toHexString(uriStr.hashCode()));
        t.uri = uriStr;
        t.folder = (folderHint != null && !folderHint.isEmpty()) ? folderHint : "Выбранные файлы";
        t.dateAdded = System.currentTimeMillis() / 1000L;
        t.albumId = -1L;
        t.isBundled = false;

        String fileName = null;
        long fileSize = 0L;
        Cursor c = null;
        try {
            c = context.getContentResolver().query(uri, null, null, null, null);
            if (c != null && c.moveToFirst()) {
                int nameIdx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                int sizeIdx = c.getColumnIndex(OpenableColumns.SIZE);
                int modIdx = c.getColumnIndex(DocumentsContract.Document.COLUMN_LAST_MODIFIED);
                if (nameIdx >= 0) fileName = c.getString(nameIdx);
                if (sizeIdx >= 0 && !c.isNull(sizeIdx)) fileSize = c.getLong(sizeIdx);
                if (modIdx >= 0 && !c.isNull(modIdx)) {
                    long modMs = c.getLong(modIdx);
                    if (modMs > 0) t.dateAdded = modMs / 1000L;
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (c != null) c.close();
        }
        t.sizeBytes = fileSize;

        String metaTitle = null;
        String metaArtist = null;
        String metaAlbum = null;
        long metaDur = 0L;

        MediaMetadataRetriever mmr = new MediaMetadataRetriever();
        try {
            mmr.setDataSource(context, uri);
            metaTitle = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE);
            metaArtist = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST);
            metaAlbum = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUM);
            String durStr = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            if (durStr != null) {
                metaDur = Long.parseLong(durStr);
            }
        } catch (Exception ignored) {
        } finally {
            try { mmr.release(); } catch (Exception ignored) {}
        }

        String fallbackSeg = fileName != null ? fileName : extractCleanSegmentFileName(uri);
        t.fileName = fallbackSeg != null ? fallbackSeg.trim() : "";
        t.title = cleanTitle(metaTitle, fallbackSeg);
        t.artist = cleanArtist(metaArtist);
        t.album = cleanAlbum(metaAlbum);
        t.durationMs = metaDur;
        t.artUrl = buildArtUrl(t.uri, -1L);
        String embLyr = extractEmbeddedLyrics(context, t.uri);
        if (embLyr != null && !embLyr.isEmpty()) {
            t.lyrics = embLyr;
            t.lyricsSource = "Теги файла";
        }
        return t;
    }

    private static String extractCleanSegmentFileName(Uri uri) {
        if (uri == null) return "";
        String seg = uri.getLastPathSegment();
        if (seg == null) return "";
        int slash = seg.lastIndexOf('/');
        if (slash >= 0 && slash < seg.length() - 1) seg = seg.substring(slash + 1);
        int colon = seg.lastIndexOf(':');
        if (colon >= 0 && colon < seg.length() - 1) seg = seg.substring(colon + 1);
        return seg;
    }

    public static List<TrackItem> scanTreeUri(Context context, Uri treeUri) {
        List<TrackItem> results = new ArrayList<>();
        if (treeUri == null) return results;
        try {
            String rootDocId = DocumentsContract.getTreeDocumentId(treeUri);
            String folderName = extractTreeFolderLabel(rootDocId);
            scanDocFolderRecursive(context, treeUri, rootDocId, folderName, results, 0);
        } catch (Exception ignored) {}
        return results;
    }

    private static void scanDocFolderRecursive(
            Context context,
            Uri treeUri,
            String parentDocId,
            String folderLabel,
            List<TrackItem> out,
            int depth
    ) {
        if (depth > 4 || out.size() >= 1500) return;
        Uri childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, parentDocId);
        String[] projection = new String[]{
                DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                DocumentsContract.Document.COLUMN_MIME_TYPE,
                DocumentsContract.Document.COLUMN_LAST_MODIFIED
        };
        Cursor c = null;
        try {
            c = context.getContentResolver().query(childrenUri, projection, null, null, null);
            if (c == null) return;
            while (c.moveToNext()) {
                String docId = c.getString(0);
                String name = c.getString(1);
                String mime = c.getString(2);
                long lastModMs = c.isNull(3) ? 0L : c.getLong(3);
                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) {
                    String subLabel = (name != null && !name.isEmpty()) ? name : folderLabel;
                    scanDocFolderRecursive(context, treeUri, docId, subLabel, out, depth + 1);
                } else if (isAudioMimeOrName(mime, name)) {
                    Uri fileUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
                    TrackItem item = inspectUri(context, fileUri, folderLabel);
                    if (item != null) {
                        if (lastModMs > 0) item.dateAdded = lastModMs / 1000L;
                        out.add(item);
                    }
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (c != null) c.close();
        }
    }

    /**
     * Moves selected audio tracks into the chosen SAF destination folder via Android Explorer.
     */
    public static JSONObject moveTracksToTreeFolder(Context context, List<String> srcUris, Uri targetTreeUri) {
        JSONObject result = new JSONObject();
        JSONArray movedArr = new JSONArray();
        String rootDocId = DocumentsContract.getTreeDocumentId(targetTreeUri);
        String folderName = extractTreeFolderLabel(rootDocId);
        Uri targetParentDocUri = DocumentsContract.buildDocumentUriUsingTree(targetTreeUri, rootDocId);
        ContentResolver cr = context.getContentResolver();

        for (String srcStr : srcUris) {
            if (srcStr == null || srcStr.startsWith("asset:///")) continue;
            try {
                Uri srcUri = Uri.parse(srcStr);
                String fileName = queryDisplayName(cr, srcUri);
                String mime = cr.getType(srcUri);
                if (mime == null || !mime.startsWith("audio/")) {
                    mime = guessAudioMime(fileName);
                }
                if (fileName == null || fileName.isEmpty()) {
                    fileName = "track_" + System.currentTimeMillis() + ".mp3";
                }

                Uri destUri = DocumentsContract.createDocument(cr, targetParentDocUri, mime, fileName);
                if (destUri == null) continue;

                InputStream in = null;
                OutputStream out = null;
                boolean copied = false;
                try {
                    in = cr.openInputStream(srcUri);
                    out = cr.openOutputStream(destUri);
                    if (in != null && out != null) {
                        byte[] buf = new byte[16384];
                        int n;
                        while ((n = in.read(buf)) != -1) {
                            out.write(buf, 0, n);
                        }
                        out.flush();
                        copied = true;
                    }
                } finally {
                    if (in != null) try { in.close(); } catch (Exception ignored) {}
                    if (out != null) try { out.close(); } catch (Exception ignored) {}
                }

                if (copied) {
                    // Attempt removing source document after successful copy
                    try {
                        if (DocumentsContract.isDocumentUri(context, srcUri)) {
                            DocumentsContract.deleteDocument(cr, srcUri);
                        } else {
                            cr.delete(srcUri, null, null);
                        }
                    } catch (Exception ignored) {}

                    TrackItem newItem = inspectUri(context, destUri, folderName);
                    if (newItem != null) {
                        JSONObject entry = new JSONObject();
                        entry.put("oldUri", srcStr);
                        entry.put("newTrack", newItem.toJson());
                        movedArr.put(entry);
                    }
                }
            } catch (Exception ignored) {}
        }

        try {
            result.put("folderName", folderName);
            result.put("moved", movedArr);
        } catch (Exception ignored) {}
        return result;
    }

    /**
     * Deletes SAF/writable URIs directly and returns MediaStore URIs requiring Android 11+ system dialog.
     */
    public static List<Uri> tryDirectDeleteAndCollectMediaStorePending(Context context, List<String> uriStrings) {
        List<Uri> pendingMediaStore = new ArrayList<>();
        ContentResolver cr = context.getContentResolver();
        for (String s : uriStrings) {
            if (s == null || s.isEmpty() || s.startsWith("asset:///")) continue;
            Uri u = Uri.parse(s);
            boolean deleted = false;
            try {
                if ("file".equalsIgnoreCase(u.getScheme()) && u.getPath() != null) {
                    java.io.File f = new java.io.File(u.getPath());
                    if (f.exists()) {
                        deleted = f.delete();
                    }
                } else if (DocumentsContract.isDocumentUri(context, u)) {
                    deleted = DocumentsContract.deleteDocument(cr, u);
                } else {
                    int rows = cr.delete(u, null, null);
                    deleted = rows > 0;
                }
            } catch (SecurityException se) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && "media".equals(u.getAuthority())) {
                    pendingMediaStore.add(u);
                    continue;
                }
            } catch (Exception ignored) {}

            if (!deleted && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && "media".equals(u.getAuthority())) {
                pendingMediaStore.add(u);
            }
        }
        return pendingMediaStore;
    }

    private static String queryDisplayName(ContentResolver cr, Uri uri) {
        Cursor c = null;
        try {
            c = cr.query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null);
            if (c != null && c.moveToFirst() && !c.isNull(0)) {
                return c.getString(0);
            }
        } catch (Exception ignored) {
        } finally {
            if (c != null) c.close();
        }
        return uri.getLastPathSegment();
    }

    private static String guessAudioMime(String name) {
        if (name == null) return "audio/mpeg";
        String l = name.toLowerCase(Locale.ROOT);
        if (l.endsWith(".flac")) return "audio/flac";
        if (l.endsWith(".wav")) return "audio/wav";
        if (l.endsWith(".m4a") || l.endsWith(".aac")) return "audio/mp4";
        if (l.endsWith(".ogg") || l.endsWith(".opus")) return "audio/ogg";
        return "audio/mpeg";
    }

    private static boolean isAudioMimeOrName(String mime, String name) {
        if (mime != null && mime.startsWith("audio/")) return true;
        if (name == null) return false;
        String lower = name.toLowerCase(Locale.ROOT);
        for (String ext : AUDIO_EXTS) {
            if (lower.endsWith(ext)) return true;
        }
        return false;
    }

    public static boolean hasDirectEmbeddedCover(Context context, String uriStr, long albumId) {
        if (uriStr == null || uriStr.isEmpty()) return false;
        ART_CACHE.remove(uriStr + "|" + albumId);
        ART_CACHE.remove(uriStr + "|-1");
        byte[] bytes = loadCoverArtBytes(context, uriStr, -1L);
        if (bytes != null && bytes.length > 0 && albumId != -1L) {
            ART_CACHE.put(uriStr + "|" + albumId, bytes);
        }
        return bytes != null && bytes.length > 0;
    }

    public static byte[] loadCoverArtThumbnailBytes(Context context, String uriStr, long albumId) {
        if (uriStr == null || uriStr.isEmpty()) return null;
        String cacheKey = uriStr + "|" + albumId;
        byte[] cachedThumb = THUMB_CACHE.get(cacheKey);
        if (cachedThumb != null) {
            return cachedThumb == EMPTY_MARKER ? null : cachedThumb;
        }
        byte[] full = loadCoverArtBytes(context, uriStr, albumId);
        if (full == null || full.length == 0) {
            THUMB_CACHE.put(cacheKey, EMPTY_MARKER);
            return null;
        }
        byte[] thumb = scaleImageBytesToMaxDim(full, 160, 80);
        if (thumb != null && thumb.length > 0) {
            THUMB_CACHE.put(cacheKey, thumb);
            return thumb;
        }
        return full;
    }

    public static byte[] loadCoverArtBytes(Context context, String uriStr, long albumId) {
        if (uriStr == null || uriStr.isEmpty()) return null;
        String cacheKey = uriStr + "|" + albumId;
        byte[] cached = ART_CACHE.get(cacheKey);
        if (cached != null) {
            return cached == EMPTY_MARKER ? null : cached;
        }

        byte[] raw = null;

        // 0. If artUrl or uri points to bundled asset image
        if (uriStr.startsWith("asset:///")) {
            String rel = uriStr.substring("asset:///".length());
            InputStream is = null;
            try {
                is = context.getAssets().open(rel);
                raw = readAllBytes(is);
            } catch (Exception ignored) {
            } finally {
                if (is != null) try { is.close(); } catch (Exception ignored) {}
            }
        }

        // 1. Track's OWN embedded picture FIRST (prevents shared albumId from overriding per-song covers!)
        if ((raw == null || raw.length == 0) && (uriStr.startsWith("content://") || uriStr.startsWith("file://"))) {
            MediaMetadataRetriever mmr = new MediaMetadataRetriever();
            try {
                mmr.setDataSource(context, Uri.parse(uriStr));
                raw = mmr.getEmbeddedPicture();
            } catch (Exception ignored) {
            } finally {
                try { mmr.release(); } catch (Exception ignored) {}
            }
        }

        // 2. Direct binary container parser (recovers fMP4 SoundCloud/YouTube Music 'covr', ID3 'APIC', FLAC 'PICTURE'
        //    even when Android's MediaMetadataRetriever returns null on fragmented MP4s!)
        if ((raw == null || raw.length == 0) && (uriStr.startsWith("content://") || uriStr.startsWith("file://"))) {
            raw = extractEmbeddedCoverDirect(context, Uri.parse(uriStr));
        }

        // 3. Fallback to MediaStore shared albumart URI only if the file itself had no embedded picture
        if ((raw == null || raw.length == 0) && albumId > 0) {
            Uri sArtUri = Uri.parse("content://media/external/audio/albumart");
            Uri albumArtUri = ContentUris.withAppendedId(sArtUri, albumId);
            InputStream is = null;
            try {
                is = context.getContentResolver().openInputStream(albumArtUri);
                if (is != null) {
                    raw = readAllBytes(is);
                }
            } catch (Exception ignored) {
            } finally {
                if (is != null) try { is.close(); } catch (Exception ignored) {}
            }
        }

        byte[] normalized = normalizeCoverBytes(raw);
        if (normalized != null && normalized.length > 0) {
            ART_CACHE.put(cacheKey, normalized);
            return normalized;
        } else {
            ART_CACHE.put(cacheKey, EMPTY_MARKER);
            return null;
        }
    }

    /**
     * Fast seekable binary cover reader for M4A/MP4/fMP4 ('moov->udta->meta->ilst->covr->data'),
     * MP3 ('ID3v2 APIC/PIC'), and FLAC ('METADATA_BLOCK_PICTURE').
     */
    public static byte[] extractEmbeddedCoverDirect(Context context, Uri uri) {
        if (context == null || uri == null) return null;
        try (ParcelFileDescriptor pfd = context.getContentResolver().openFileDescriptor(uri, "r")) {
            if (pfd == null) return null;
            try (FileInputStream fis = new FileInputStream(pfd.getFileDescriptor());
                 FileChannel ch = fis.getChannel()) {
                long fileSize = ch.size();
                if (fileSize < 32L) return null;

                byte[] magic = readAt(ch, 0L, 12);
                if (magic == null || magic.length < 12) return null;

                // A. ID3v2 (.mp3)
                if (magic[0] == 'I' && magic[1] == 'D' && magic[2] == '3') {
                    byte[] apic = parseId3v2Cover(ch, fileSize, magic);
                    if (apic != null && apic.length > 32) return apic;
                }

                // B. FLAC ('fLaC')
                if (magic[0] == 'f' && magic[1] == 'L' && magic[2] == 'a' && magic[3] == 'C') {
                    byte[] flacPic = parseFlacCover(ch, fileSize);
                    if (flacPic != null && flacPic.length > 32) return flacPic;
                }

                // C. MP4 / M4A / fMP4 ('ftyp' / 'moov' / 'styp' / 'wide' / 'free')
                String box4 = new String(magic, 4, 4, StandardCharsets.ISO_8859_1);
                if ("ftyp".equals(box4) || "moov".equals(box4) || "styp".equals(box4)
                        || "free".equals(box4) || "skip".equals(box4) || "mdat".equals(box4)) {
                    byte[] mp4Cov = parseMp4Covr(ch, 0L, fileSize, 0);
                    if (mp4Cov != null && mp4Cov.length > 32) return mp4Cov;
                }

                // D. Ogg Vorbis / Opus ('OggS' -> METADATA_BLOCK_PICTURE)
                if (magic[0] == 'O' && magic[1] == 'g' && magic[2] == 'g' && magic[3] == 'S') {
                    byte[] oggPic = parseOggCover(ch, fileSize);
                    if (oggPic != null && oggPic.length > 32) return oggPic;
                }

                // E. WAV ('RIFF'....'WAVE' -> 'id3 ' / 'ID3 ' chunk)
                if (magic[0] == 'R' && magic[1] == 'I' && magic[2] == 'F' && magic[3] == 'F'
                        && magic[8] == 'W' && magic[9] == 'A' && magic[10] == 'V' && magic[11] == 'E') {
                    byte[] wavPic = parseWavId3Cover(ch, fileSize);
                    if (wavPic != null && wavPic.length > 32) return wavPic;
                }
            }
        } catch (Throwable ignored) {}
        return null;
    }

    private static byte[] readAt(FileChannel ch, long offset, int len) throws Exception {
        if (offset < 0L || len <= 0) return null;
        byte[] out = new byte[len];
        ByteBuffer bb = ByteBuffer.wrap(out);
        long pos = offset;
        while (bb.hasRemaining()) {
            int n = ch.read(bb, pos);
            if (n <= 0) break;
            pos += n;
        }
        if (bb.position() == 0) return null;
        if (bb.position() < len) {
            byte[] trimmed = new byte[bb.position()];
            System.arraycopy(out, 0, trimmed, 0, bb.position());
            return trimmed;
        }
        return out;
    }

    private static byte[] parseMp4Covr(FileChannel ch, long start, long end, int depth) throws Exception {
        if (depth > 6 || start >= end) return null;
        long pos = start;
        while (pos + 8L <= end) {
            byte[] hdr = readAt(ch, pos, 16);
            if (hdr == null || hdr.length < 8) break;
            long boxSize = ((hdr[0] & 0xFFL) << 24)
                    | ((hdr[1] & 0xFFL) << 16)
                    | ((hdr[2] & 0xFFL) << 8)
                    | (hdr[3] & 0xFFL);
            String type = new String(hdr, 4, 4, StandardCharsets.ISO_8859_1);
            int hdrLen = 8;
            if (boxSize == 1L) {
                if (hdr.length < 16) break;
                boxSize = ByteBuffer.wrap(hdr, 8, 8).getLong();
                hdrLen = 16;
            } else if (boxSize == 0L) {
                boxSize = end - pos;
            }
            if (boxSize < hdrLen || pos + boxSize > end) break;
            long boxEnd = pos + boxSize;

            if ("moov".equals(type) || "udta".equals(type) || "ilst".equals(type)) {
                byte[] hit = parseMp4Covr(ch, pos + hdrLen, boxEnd, depth + 1);
                if (hit != null) return hit;
            } else if ("meta".equals(type)) {
                // ISO FullBox 'meta' has 4-byte version/flags; QuickTime 'meta' may start children immediately at +8
                long childStart = pos + hdrLen + 4L;
                if (pos + hdrLen + 8L <= boxEnd) {
                    byte[] probe = readAt(ch, pos + hdrLen, 8);
                    if (probe != null && probe.length == 8) {
                        String possibleFourCc = new String(probe, 4, 4, StandardCharsets.ISO_8859_1);
                        if ("hdlr".equals(possibleFourCc) || "ilst".equals(possibleFourCc) || "keys".equals(possibleFourCc)) {
                            childStart = pos + hdrLen;
                        }
                    }
                }
                if (childStart < boxEnd) {
                    byte[] hit = parseMp4Covr(ch, childStart, boxEnd, depth + 1);
                    if (hit != null) return hit;
                }
            } else if ("covr".equals(type)) {
                long cPos = pos + hdrLen;
                long payloadLen = boxEnd - cPos;
                if (payloadLen > 16L && payloadLen <= 12 * 1024 * 1024L) {
                    byte[] covBytes = readAt(ch, cPos, (int) payloadLen);
                    if (covBytes != null && covBytes.length > 16) {
                        // Standard iTunes 'data' child atom: [4:len]['data'][4:type][4:locale][image bytes...]
                        String subType = new String(covBytes, 4, 4, StandardCharsets.ISO_8859_1);
                        if ("data".equals(subType)) {
                            int dLen = ((covBytes[0] & 0xFF) << 24)
                                    | ((covBytes[1] & 0xFF) << 16)
                                    | ((covBytes[2] & 0xFF) << 8)
                                    | (covBytes[3] & 0xFF);
                            int imgLen = Math.min(covBytes.length - 16, dLen - 16);
                            if (imgLen > 32) {
                                byte[] img = new byte[imgLen];
                                System.arraycopy(covBytes, 16, img, 0, imgLen);
                                return img;
                            }
                        }
                        int imgOff = findImageMagicOffset(covBytes, 64);
                        if (imgOff >= 0 && covBytes.length - imgOff > 32) {
                            byte[] img = new byte[covBytes.length - imgOff];
                            System.arraycopy(covBytes, imgOff, img, 0, img.length);
                            return img;
                        }
                    }
                }
            }
            pos = boxEnd;
        }
        return null;
    }

    private static byte[] parseId3v2Cover(FileChannel ch, long fileSize, byte[] hdr12) throws Exception {
        int ver = hdr12[3] & 0xFF;
        int flags = hdr12[5] & 0xFF;
        int tagSize = ((hdr12[6] & 0x7F) << 21)
                | ((hdr12[7] & 0x7F) << 14)
                | ((hdr12[8] & 0x7F) << 7)
                | (hdr12[9] & 0x7F);
        if (tagSize <= 16 || tagSize > 12 * 1024 * 1024 || 10L + tagSize > fileSize) return null;

        byte[] tag = readAt(ch, 10L, tagSize);
        if (tag == null) return null;
        int p = 0;
        if ((flags & 0x40) != 0 && tag.length >= 4) {
            int extSz = (ver == 4)
                    ? (((tag[0] & 0x7F) << 21) | ((tag[1] & 0x7F) << 14) | ((tag[2] & 0x7F) << 7) | (tag[3] & 0x7F))
                    : (((tag[0] & 0xFF) << 24) | ((tag[1] & 0xFF) << 16) | ((tag[2] & 0xFF) << 8) | (tag[3] & 0xFF));
            if (extSz > 0 && extSz < tag.length) p += (ver == 3 ? 4 + extSz : extSz);
        }

        if (ver == 2) {
            while (p + 6 <= tag.length) {
                if (tag[p] == 0) break;
                String id3 = new String(tag, p, 3, StandardCharsets.ISO_8859_1);
                int fSize = ((tag[p + 3] & 0xFF) << 16) | ((tag[p + 4] & 0xFF) << 8) | (tag[p + 5] & 0xFF);
                p += 6;
                if (fSize <= 0 || p + fSize > tag.length) break;
                if ("PIC".equals(id3) && fSize > 16) {
                    int off = findImageMagicOffset(tag, p, Math.min(p + fSize, p + 128));
                    if (off >= p) {
                        int len = (p + fSize) - off;
                        byte[] img = new byte[len];
                        System.arraycopy(tag, off, img, 0, len);
                        return img;
                    }
                }
                p += fSize;
            }
            return null;
        }

        while (p + 10 <= tag.length) {
            if (tag[p] == 0) break;
            String id4 = new String(tag, p, 4, StandardCharsets.ISO_8859_1);
            int fSize;
            if (ver == 4) {
                fSize = ((tag[p + 4] & 0x7F) << 21)
                        | ((tag[p + 5] & 0x7F) << 14)
                        | ((tag[p + 6] & 0x7F) << 7)
                        | (tag[p + 7] & 0x7F);
                if (p + 10 + fSize > tag.length) {
                    fSize = ((tag[p + 4] & 0xFF) << 24)
                            | ((tag[p + 5] & 0xFF) << 16)
                            | ((tag[p + 6] & 0xFF) << 8)
                            | (tag[p + 7] & 0xFF);
                }
            } else {
                fSize = ((tag[p + 4] & 0xFF) << 24)
                        | ((tag[p + 5] & 0xFF) << 16)
                        | ((tag[p + 6] & 0xFF) << 8)
                        | (tag[p + 7] & 0xFF);
            }
            p += 10;
            if (fSize <= 0 || p + fSize > tag.length) break;
            if ("APIC".equals(id4) && fSize > 16) {
                int off = findImageMagicOffset(tag, p, Math.min(p + fSize, p + 256));
                if (off >= p && (p + fSize - off) > 32) {
                    int len = (p + fSize) - off;
                    byte[] img = new byte[len];
                    System.arraycopy(tag, off, img, 0, len);
                    return img;
                }
            }
            p += fSize;
        }
        return null;
    }

    private static byte[] parseFlacCover(FileChannel ch, long fileSize) throws Exception {
        long pos = 4L;
        while (pos + 4L <= fileSize) {
            byte[] bh = readAt(ch, pos, 4);
            if (bh == null || bh.length < 4) break;
            boolean isLast = (bh[0] & 0x80) != 0;
            int bType = bh[0] & 0x7F;
            int bLen = ((bh[1] & 0xFF) << 16) | ((bh[2] & 0xFF) << 8) | (bh[3] & 0xFF);
            pos += 4L;
            if (bLen < 0 || pos + bLen > fileSize) break;
            if (bType == 6 && bLen > 32 && bLen <= 12 * 1024 * 1024) {
                byte[] block = readAt(ch, pos, bLen);
                if (block != null && block.length > 32) {
                    ByteBuffer bb = ByteBuffer.wrap(block);
                    bb.getInt(); // picType
                    int mimeLen = bb.getInt();
                    if (mimeLen >= 0 && mimeLen < 128 && bb.remaining() > mimeLen + 20) {
                        bb.position(bb.position() + mimeLen);
                        int descLen = bb.getInt();
                        if (descLen >= 0 && bb.remaining() >= descLen + 20) {
                            bb.position(bb.position() + descLen + 16);
                            int dataLen = bb.getInt();
                            if (dataLen > 32 && dataLen <= bb.remaining()) {
                                byte[] img = new byte[dataLen];
                                bb.get(img);
                                return img;
                            }
                        }
                    }
                    int off = findImageMagicOffset(block, 0, Math.min(block.length, 256));
                    if (off >= 0 && block.length - off > 32) {
                        byte[] img = new byte[block.length - off];
                        System.arraycopy(block, off, img, 0, img.length);
                        return img;
                    }
                }
            }
            pos += bLen;
            if (isLast) break;
        }
        return null;
    }

    private static byte[] decodeFlacPictureBlockBytes(byte[] block) {
        if (block == null || block.length <= 32) return null;
        try {
            ByteBuffer bb = ByteBuffer.wrap(block);
            bb.getInt(); // picType
            int mimeLen = bb.getInt();
            if (mimeLen >= 0 && mimeLen < 128 && bb.remaining() > mimeLen + 20) {
                bb.position(bb.position() + mimeLen);
                int descLen = bb.getInt();
                if (descLen >= 0 && bb.remaining() >= descLen + 20) {
                    bb.position(bb.position() + descLen + 16);
                    int dataLen = bb.getInt();
                    if (dataLen > 32 && dataLen <= bb.remaining()) {
                        byte[] img = new byte[dataLen];
                        bb.get(img);
                        return img;
                    }
                }
            }
        } catch (Throwable ignored) {}
        int off = findImageMagicOffset(block, 0, Math.min(block.length, 256));
        if (off >= 0 && block.length - off > 32) {
            byte[] img = new byte[block.length - off];
            System.arraycopy(block, off, img, 0, img.length);
            return img;
        }
        return null;
    }

    private static byte[] parseOggCover(FileChannel ch, long fileSize) throws Exception {
        long pos = 0L;
        int pageIdx = 0;
        ByteArrayOutputStream commentPacket = new ByteArrayOutputStream(8192);
        boolean collectingComment = false;

        while (pos + 27L <= fileSize && pageIdx < 64) {
            byte[] hdr = readAt(ch, pos, 27);
            if (hdr == null || hdr.length < 27
                    || hdr[0] != 'O' || hdr[1] != 'g' || hdr[2] != 'g' || hdr[3] != 'S') {
                break;
            }
            int numSegs = hdr[26] & 0xFF;
            if (pos + 27L + numSegs > fileSize) break;
            byte[] segTable = numSegs > 0 ? readAt(ch, pos + 27L, numSegs) : new byte[0];
            if (segTable == null || segTable.length < numSegs) break;

            int bodyLen = 0;
            for (int i = 0; i < numSegs; i++) bodyLen += (segTable[i] & 0xFF);
            long bodyPos = pos + 27L + numSegs;
            if (bodyPos + bodyLen > fileSize) break;

            if (pageIdx >= 1) {
                if (!collectingComment && pageIdx == 1) {
                    collectingComment = true;
                }
                if (collectingComment && bodyLen > 0) {
                    if (commentPacket.size() + bodyLen > 12 * 1024 * 1024) break;
                    byte[] body = readAt(ch, bodyPos, bodyLen);
                    if (body == null) break;
                    int segCursor = 0;
                    boolean packetFinished = false;
                    for (int i = 0; i < numSegs; i++) {
                        int sLen = segTable[i] & 0xFF;
                        if (segCursor + sLen <= body.length) {
                            commentPacket.write(body, segCursor, sLen);
                        }
                        segCursor += sLen;
                        if (sLen < 255) {
                            packetFinished = true;
                            break;
                        }
                    }
                    if (packetFinished) break;
                }
            }
            pos = bodyPos + bodyLen;
            pageIdx++;
        }

        byte[] pkt = commentPacket.toByteArray();
        if (pkt.length < 16) return null;
        int offset = -1;
        if (pkt.length >= 15 && pkt[0] == 0x03 && pkt[1] == 'v' && pkt[2] == 'o'
                && pkt[3] == 'r' && pkt[4] == 'b' && pkt[5] == 'i' && pkt[6] == 's') {
            offset = 7;
        } else if (pkt.length >= 16 && pkt[0] == 'O' && pkt[1] == 'p' && pkt[2] == 'u'
                && pkt[3] == 's' && pkt[4] == 'T' && pkt[5] == 'a' && pkt[6] == 'g' && pkt[7] == 's') {
            offset = 8;
        }
        if (offset < 0 || offset + 4 > pkt.length) return null;

        ByteBuffer le = ByteBuffer.wrap(pkt).order(java.nio.ByteOrder.LITTLE_ENDIAN);
        le.position(offset);
        int vendorLen = le.getInt();
        if (vendorLen < 0 || le.remaining() < vendorLen + 4) return null;
        le.position(le.position() + vendorLen);
        int count = le.getInt();
        for (int i = 0; i < count && i < 256 && le.remaining() >= 4; i++) {
            int cLen = le.getInt();
            if (cLen < 0 || cLen > le.remaining()) break;
            int start = le.position();
            le.position(start + cLen);
            if (cLen > 23) {
                String prefix = new String(pkt, start, 23, StandardCharsets.US_ASCII);
                if ("METADATA_BLOCK_PICTURE=".equalsIgnoreCase(prefix)) {
                    String b64 = new String(pkt, start + 23, cLen - 23, StandardCharsets.US_ASCII).trim();
                    byte[] block = Base64.decode(b64, Base64.DEFAULT);
                    byte[] img = decodeFlacPictureBlockBytes(block);
                    if (img != null && img.length > 32) return img;
                }
            }
        }
        return null;
    }

    private static byte[] parseWavId3Cover(FileChannel ch, long fileSize) throws Exception {
        long pos = 12L;
        while (pos + 8L <= fileSize) {
            byte[] chdr = readAt(ch, pos, 8);
            if (chdr == null || chdr.length < 8) break;
            String cid = new String(chdr, 0, 4, StandardCharsets.ISO_8859_1);
            long cSize = (chdr[4] & 0xFFL)
                    | ((chdr[5] & 0xFFL) << 8)
                    | ((chdr[6] & 0xFFL) << 16)
                    | ((chdr[7] & 0xFFL) << 24);
            long dataStart = pos + 8L;
            if (cSize < 0 || dataStart + cSize > fileSize) break;
            if (("id3 ".equalsIgnoreCase(cid) || "ID32".equalsIgnoreCase(cid)) && cSize > 32 && cSize <= 14 * 1024 * 1024) {
                byte[] id3 = readAt(ch, dataStart, (int) cSize);
                if (id3 != null && id3.length > 16 && id3[0] == 'I' && id3[1] == 'D' && id3[2] == '3') {
                    int ver = id3[3] & 0xFF;
                    int flags = id3[5] & 0xFF;
                    int p = 10;
                    if ((flags & 0x40) != 0 && p + 4 <= id3.length) {
                        int extSz = ((id3[p] & 0x7F) << 21) | ((id3[p + 1] & 0x7F) << 14)
                                | ((id3[p + 2] & 0x7F) << 7) | (id3[p + 3] & 0x7F);
                        p += (ver == 3 ? 4 + extSz : extSz);
                    }
                    while (p + 10 <= id3.length && id3[p] != 0) {
                        String fid = new String(id3, p, 4, StandardCharsets.ISO_8859_1);
                        int fSize = ver == 4
                                ? (((id3[p + 4] & 0x7F) << 21) | ((id3[p + 5] & 0x7F) << 14)
                                        | ((id3[p + 6] & 0x7F) << 7) | (id3[p + 7] & 0x7F))
                                : (((id3[p + 4] & 0xFF) << 24) | ((id3[p + 5] & 0xFF) << 16)
                                        | ((id3[p + 6] & 0xFF) << 8) | (id3[p + 7] & 0xFF));
                        p += 10;
                        if (fSize <= 0 || p + fSize > id3.length) break;
                        if ("APIC".equals(fid) && fSize > 16) {
                            int off = findImageMagicOffset(id3, p, Math.min(p + fSize, p + 256));
                            if (off >= p && (p + fSize - off) > 32) {
                                byte[] img = new byte[(p + fSize) - off];
                                System.arraycopy(id3, off, img, 0, img.length);
                                return img;
                            }
                        }
                        p += fSize;
                    }
                }
            }
            pos = dataStart + cSize + ((cSize & 1L) != 0 ? 1L : 0L);
        }
        return null;
    }

    /**
     * Reads embedded lyrics (LRC or plain text) from ID3v2 USLT/TXXX, MP4/M4A ©lyr, or FLAC Vorbis LYRICS.
     */
    public static String extractEmbeddedLyrics(Context context, String uriStr) {
        if (uriStr == null || uriStr.isEmpty()) return "";
        if (!uriStr.startsWith("content://") && !uriStr.startsWith("file://")) return "";
        try (ParcelFileDescriptor pfd = context.getContentResolver().openFileDescriptor(Uri.parse(uriStr), "r")) {
            if (pfd == null) return "";
            try (FileInputStream fis = new FileInputStream(pfd.getFileDescriptor());
                 FileChannel ch = fis.getChannel()) {
                long fileSize = ch.size();
                if (fileSize < 16L) return "";
                byte[] magic = readAt(ch, 0L, 12);
                if (magic == null || magic.length < 12) return "";

                if (magic[0] == 'I' && magic[1] == 'D' && magic[2] == '3') {
                    String id3Lyr = parseId3v2Lyrics(ch, fileSize, magic);
                    if (id3Lyr != null && !id3Lyr.trim().isEmpty()) return id3Lyr.trim();
                }

                if (magic[0] == 'f' && magic[1] == 'L' && magic[2] == 'a' && magic[3] == 'C') {
                    String flacLyr = parseFlacLyrics(ch, fileSize);
                    if (flacLyr != null && !flacLyr.trim().isEmpty()) return flacLyr.trim();
                }

                String box4 = new String(magic, 4, 4, StandardCharsets.ISO_8859_1);
                if ("ftyp".equals(box4) || "moov".equals(box4) || "styp".equals(box4)
                        || "free".equals(box4) || "skip".equals(box4) || "mdat".equals(box4)) {
                    String mp4Lyr = parseMp4Lyrics(ch, 0L, fileSize, 0);
                    if (mp4Lyr != null && !mp4Lyr.trim().isEmpty()) return mp4Lyr.trim();
                }
            }
        } catch (Throwable ignored) {}
        return "";
    }

    private static String parseId3v2Lyrics(FileChannel ch, long fileSize, byte[] hdr12) throws Exception {
        int ver = hdr12[3] & 0xFF;
        int flags = hdr12[5] & 0xFF;
        int tagSize = ((hdr12[6] & 0x7F) << 21)
                | ((hdr12[7] & 0x7F) << 14)
                | ((hdr12[8] & 0x7F) << 7)
                | (hdr12[9] & 0x7F);
        if (tagSize <= 10 || tagSize > 12 * 1024 * 1024 || 10L + tagSize > fileSize) return null;
        byte[] tag = readAt(ch, 10L, tagSize);
        if (tag == null) return null;
        int p = 0;
        if ((flags & 0x40) != 0 && tag.length >= 4) {
            int extSz = (ver == 4)
                    ? (((tag[0] & 0x7F) << 21) | ((tag[1] & 0x7F) << 14) | ((tag[2] & 0x7F) << 7) | (tag[3] & 0x7F))
                    : (((tag[0] & 0xFF) << 24) | ((tag[1] & 0xFF) << 16) | ((tag[2] & 0xFF) << 8) | (tag[3] & 0xFF));
            if (extSz > 0 && extSz < tag.length) p += (ver == 3 ? 4 + extSz : extSz);
        }
        if (ver < 3) return null;

        String fallbackTxxx = null;
        while (p + 10 <= tag.length) {
            if (tag[p] == 0) break;
            String id4 = new String(tag, p, 4, StandardCharsets.ISO_8859_1);
            int fSize;
            if (ver == 4) {
                fSize = ((tag[p + 4] & 0x7F) << 21)
                        | ((tag[p + 5] & 0x7F) << 14)
                        | ((tag[p + 6] & 0x7F) << 7)
                        | (tag[p + 7] & 0x7F);
                if (p + 10 + fSize > tag.length) {
                    fSize = ((tag[p + 4] & 0xFF) << 24)
                            | ((tag[p + 5] & 0xFF) << 16)
                            | ((tag[p + 6] & 0xFF) << 8)
                            | (tag[p + 7] & 0xFF);
                }
            } else {
                fSize = ((tag[p + 4] & 0xFF) << 24)
                        | ((tag[p + 5] & 0xFF) << 16)
                        | ((tag[p + 6] & 0xFF) << 8)
                        | (tag[p + 7] & 0xFF);
            }
            p += 10;
            if (fSize <= 0 || p + fSize > tag.length) break;

            if ("USLT".equals(id4) && fSize > 4 && fSize <= 512 * 1024) {
                int enc = tag[p] & 0xFF;
                int cur = p + 4; // skip 1-byte encoding + 3-byte language
                int end = p + fSize;
                cur = skipId3NullTerminated(tag, cur, end, enc);
                if (cur < end) {
                    String txt = decodeId3String(tag, cur, end - cur, enc);
                    if (txt != null && !txt.trim().isEmpty()) return txt.trim();
                }
            } else if ("TXXX".equals(id4) && fSize > 4 && fSize <= 512 * 1024 && fallbackTxxx == null) {
                int enc = tag[p] & 0xFF;
                int cur = p + 1;
                int end = p + fSize;
                int descEnd = findId3TerminatorPos(tag, cur, end, enc);
                String desc = decodeId3String(tag, cur, Math.max(0, descEnd - cur), enc);
                int valStart = skipId3NullTerminated(tag, cur, end, enc);
                if (desc != null && valStart < end) {
                    String dl = desc.trim().toLowerCase(Locale.US);
                    if (dl.contains("lyric")) {
                        String val = decodeId3String(tag, valStart, end - valStart, enc);
                        if (val != null && !val.trim().isEmpty()) fallbackTxxx = val.trim();
                    }
                }
            }
            p += fSize;
        }
        return fallbackTxxx;
    }

    private static int findId3TerminatorPos(byte[] buf, int from, int end, int enc) {
        if (enc == 1 || enc == 2) {
            for (int i = from; i + 1 < end; i += 2) {
                if (buf[i] == 0 && buf[i + 1] == 0) return i;
            }
            return end;
        }
        for (int i = from; i < end; i++) {
            if (buf[i] == 0) return i;
        }
        return end;
    }

    private static int skipId3NullTerminated(byte[] buf, int from, int end, int enc) {
        if (enc == 1 || enc == 2) {
            for (int i = from; i + 1 < end; i += 2) {
                if (buf[i] == 0 && buf[i + 1] == 0) return i + 2;
            }
            return end;
        }
        for (int i = from; i < end; i++) {
            if (buf[i] == 0) return i + 1;
        }
        return end;
    }

    private static String decodeId3String(byte[] buf, int off, int len, int enc) {
        if (len <= 0 || off < 0 || off + len > buf.length) return "";
        try {
            if (enc == 1) {
                if (len >= 2 && (buf[off] & 0xFF) == 0xFF && (buf[off + 1] & 0xFF) == 0xFE) {
                    return new String(buf, off + 2, len - 2, StandardCharsets.UTF_16LE).replace("\u0000", "");
                }
                if (len >= 2 && (buf[off] & 0xFF) == 0xFE && (buf[off + 1] & 0xFF) == 0xFF) {
                    return new String(buf, off + 2, len - 2, StandardCharsets.UTF_16BE).replace("\u0000", "");
                }
                return new String(buf, off, len, StandardCharsets.UTF_16LE).replace("\u0000", "");
            }
            if (enc == 2) {
                return new String(buf, off, len, StandardCharsets.UTF_16BE).replace("\u0000", "");
            }
            if (enc == 3) {
                return new String(buf, off, len, StandardCharsets.UTF_8).replace("\u0000", "");
            }
            return new String(buf, off, len, StandardCharsets.ISO_8859_1).replace("\u0000", "");
        } catch (Exception e) {
            return "";
        }
    }

    private static String parseFlacLyrics(FileChannel ch, long fileSize) throws Exception {
        long pos = 4L;
        while (pos + 4L <= fileSize) {
            byte[] bh = readAt(ch, pos, 4);
            if (bh == null || bh.length < 4) break;
            boolean isLast = (bh[0] & 0x80) != 0;
            int bType = bh[0] & 0x7F;
            int bLen = ((bh[1] & 0xFF) << 16) | ((bh[2] & 0xFF) << 8) | (bh[3] & 0xFF);
            pos += 4L;
            if (bLen < 0 || pos + bLen > fileSize) break;
            if (bType == 4 && bLen > 8 && bLen <= 1024 * 1024) {
                byte[] block = readAt(ch, pos, bLen);
                if (block != null && block.length >= 8) {
                    ByteBuffer bb = ByteBuffer.wrap(block).order(java.nio.ByteOrder.LITTLE_ENDIAN);
                    int vendorLen = bb.getInt();
                    if (vendorLen >= 0 && vendorLen + 8 <= block.length) {
                        bb.position(4 + vendorLen);
                        int count = bb.getInt();
                        String bestSynced = null;
                        String bestPlain = null;
                        for (int i = 0; i < count && bb.remaining() >= 4; i++) {
                            int cLen = bb.getInt();
                            if (cLen < 0 || cLen > bb.remaining()) break;
                            byte[] cBytes = new byte[cLen];
                            bb.get(cBytes);
                            String kv = new String(cBytes, StandardCharsets.UTF_8);
                            int eq = kv.indexOf('=');
                            if (eq > 0) {
                                String k = kv.substring(0, eq).trim().toUpperCase(Locale.US);
                                String v = kv.substring(eq + 1).trim();
                                if (!v.isEmpty() && ("LYRICS".equals(k) || "UNSYNCEDLYRICS".equals(k) || "SYNCEDLYRICS".equals(k))) {
                                    if (v.contains("[0")) bestSynced = v;
                                    else if (bestPlain == null) bestPlain = v;
                                }
                            }
                        }
                        if (bestSynced != null) return bestSynced;
                        if (bestPlain != null) return bestPlain;
                    }
                }
            }
            pos += bLen;
            if (isLast) break;
        }
        return null;
    }

    private static String parseMp4Lyrics(FileChannel ch, long start, long end, int depth) throws Exception {
        if (depth > 6 || start >= end) return null;
        long pos = start;
        while (pos + 8L <= end) {
            byte[] hdr = readAt(ch, pos, 16);
            if (hdr == null || hdr.length < 8) break;
            long boxSize = ((hdr[0] & 0xFFL) << 24)
                    | ((hdr[1] & 0xFFL) << 16)
                    | ((hdr[2] & 0xFFL) << 8)
                    | (hdr[3] & 0xFFL);
            String type = new String(hdr, 4, 4, StandardCharsets.ISO_8859_1);
            int hdrLen = 8;
            if (boxSize == 1L) {
                if (hdr.length < 16) break;
                boxSize = ByteBuffer.wrap(hdr, 8, 8).getLong();
                hdrLen = 16;
            } else if (boxSize == 0L) {
                boxSize = end - pos;
            }
            if (boxSize < hdrLen || pos + boxSize > end) break;
            long boxEnd = pos + boxSize;

            if ("moov".equals(type) || "udta".equals(type) || "ilst".equals(type)) {
                String hit = parseMp4Lyrics(ch, pos + hdrLen, boxEnd, depth + 1);
                if (hit != null) return hit;
            } else if ("meta".equals(type)) {
                long childStart = pos + hdrLen + 4L;
                if (pos + hdrLen + 8L <= boxEnd) {
                    byte[] probe = readAt(ch, pos + hdrLen, 8);
                    if (probe != null && probe.length == 8) {
                        String possibleFourCc = new String(probe, 4, 4, StandardCharsets.ISO_8859_1);
                        if ("hdlr".equals(possibleFourCc) || "ilst".equals(possibleFourCc) || "keys".equals(possibleFourCc)) {
                            childStart = pos + hdrLen;
                        }
                    }
                }
                if (childStart < boxEnd) {
                    String hit = parseMp4Lyrics(ch, childStart, boxEnd, depth + 1);
                    if (hit != null) return hit;
                }
            } else if ("\u00A9lyr".equals(type)) {
                long cPos = pos + hdrLen;
                long payloadLen = boxEnd - cPos;
                if (payloadLen > 16L && payloadLen <= 512 * 1024L) {
                    byte[] lyrBytes = readAt(ch, cPos, (int) payloadLen);
                    if (lyrBytes != null && lyrBytes.length > 16) {
                        String subType = new String(lyrBytes, 4, 4, StandardCharsets.ISO_8859_1);
                        if ("data".equals(subType)) {
                            int dLen = ((lyrBytes[0] & 0xFF) << 24)
                                    | ((lyrBytes[1] & 0xFF) << 16)
                                    | ((lyrBytes[2] & 0xFF) << 8)
                                    | (lyrBytes[3] & 0xFF);
                            int txtLen = Math.min(lyrBytes.length - 16, dLen - 16);
                            if (txtLen > 0) {
                                return new String(lyrBytes, 16, txtLen, StandardCharsets.UTF_8).replace("\u0000", "").trim();
                            }
                        }
                    }
                }
            }
            pos = boxEnd;
        }
        return null;
    }

    private static int findImageMagicOffset(byte[] arr, int maxScan) {
        return findImageMagicOffset(arr, 0, Math.min(arr.length, maxScan));
    }

    private static int findImageMagicOffset(byte[] arr, int from, int to) {
        int limit = Math.min(arr.length - 4, to);
        for (int i = Math.max(0, from); i <= limit; i++) {
            // JPEG: FF D8 FF
            if ((arr[i] & 0xFF) == 0xFF && (arr[i + 1] & 0xFF) == 0xD8 && (arr[i + 2] & 0xFF) == 0xFF) {
                return i;
            }
            // PNG: 89 50 4E 47
            if ((arr[i] & 0xFF) == 0x89 && arr[i + 1] == 0x50 && arr[i + 2] == 0x4E && arr[i + 3] == 0x47) {
                return i;
            }
        }
        return -1;
    }

    /**
     * Safely decodes and downscales embedded covers (including 1000x1000+ JPEGs under 450 KB!)
     * to crisp <=640px JPEG so WebView never allocates multi-megabyte RGBA8888 GraphicBuffers per cover.
     */
    private static byte[] normalizeCoverBytes(byte[] raw) {
        return scaleImageBytesToMaxDim(raw, 640, 85);
    }

    public static byte[] scaleImageBytesToMaxDim(byte[] raw, int maxDim, int jpegQuality) {
        if (raw == null || raw.length == 0) return null;
        try {
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(raw, 0, raw.length, bounds);
            int w = bounds.outWidth;
            int h = bounds.outHeight;
            if (w <= 0 || h <= 0) return null;

            if (w <= maxDim && h <= maxDim && raw.length <= 220 * 1024) {
                return raw;
            }

            int sample = 1;
            while ((w / (sample * 2)) >= maxDim && (h / (sample * 2)) >= maxDim) {
                sample *= 2;
            }

            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = sample;
            opts.inPreferredConfig = Bitmap.Config.RGB_565;
            Bitmap bmp = BitmapFactory.decodeByteArray(raw, 0, raw.length, opts);
            if (bmp == null) return null;

            int bw = bmp.getWidth();
            int bh = bmp.getHeight();
            if (bw > maxDim || bh > maxDim) {
                float ratio = Math.min((float) maxDim / bw, (float) maxDim / bh);
                int nw = Math.max(1, Math.round(bw * ratio));
                int nh = Math.max(1, Math.round(bh * ratio));
                Bitmap scaled = Bitmap.createScaledBitmap(bmp, nw, nh, true);
                if (scaled != bmp) {
                    bmp.recycle();
                    bmp = scaled;
                }
            }

            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            bmp.compress(Bitmap.CompressFormat.JPEG, jpegQuality, bos);
            bmp.recycle();
            return bos.toByteArray();
        } catch (Throwable ignored) {
            return raw.length <= 512 * 1024 ? raw : null;
        }
    }

    private static byte[] readAllBytes(InputStream is) throws Exception {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = is.read(buf)) != -1) {
            bos.write(buf, 0, n);
        }
        return bos.toByteArray();
    }

    public static String buildArtUrl(String uriStr, long albumId) {
        try {
            return "https://appassets.sonora.local/art?uri="
                    + URLEncoder.encode(uriStr, "UTF-8")
                    + "&albumId=" + albumId;
        } catch (UnsupportedEncodingException e) {
            return "";
        }
    }

    public static String extractTreeFolderLabel(String docId) {
        if (docId == null) return "Папка";
        int colon = docId.indexOf(':');
        String sub = colon >= 0 ? docId.substring(colon + 1) : docId;
        int slash = sub.lastIndexOf('/');
        if (slash >= 0 && slash < sub.length() - 1) {
            return sub.substring(slash + 1);
        }
        return sub.isEmpty() ? "Папка" : sub;
    }

    private static String cleanTitle(String title, String fallbackName) {
        if (title != null && !title.trim().isEmpty() && !"<unknown>".equalsIgnoreCase(title.trim())) {
            return title.trim();
        }
        if (fallbackName != null && !fallbackName.trim().isEmpty()) {
            String s = fallbackName.trim();
            int slash = s.lastIndexOf('/');
            if (slash >= 0 && slash < s.length() - 1) s = s.substring(slash + 1);
            int dot = s.lastIndexOf('.');
            if (dot > 0) s = s.substring(0, dot);
            return s;
        }
        return "Аудиотрек";
    }

    private static String cleanArtist(String artist) {
        if (artist == null || artist.trim().isEmpty() || "<unknown>".equalsIgnoreCase(artist.trim())) {
            return "Неизвестный исполнитель";
        }
        return artist.trim();
    }

    private static String cleanAlbum(String album) {
        if (album == null || album.trim().isEmpty() || "<unknown>".equalsIgnoreCase(album.trim())) {
            return "Локальная медиатека";
        }
        return album.trim();
    }

    private static String extractFolderName(String rawPath) {
        if (rawPath == null || rawPath.isEmpty()) return "Музыка";
        String norm = rawPath.replace('\\', '/');
        if (norm.endsWith("/")) norm = norm.substring(0, norm.length() - 1);
        int lastDot = norm.lastIndexOf('.');
        int lastSlash = norm.lastIndexOf('/');
        if (lastDot > lastSlash && lastSlash > 0) {
            norm = norm.substring(0, lastSlash);
            lastSlash = norm.lastIndexOf('/');
        }
        if (lastSlash >= 0 && lastSlash < norm.length() - 1) {
            String folder = norm.substring(lastSlash + 1);
            if ("Sonora Downloads".equalsIgnoreCase(folder)) {
                return "Скачанные треки";
            }
            return folder;
        }
        if ("Sonora Downloads".equalsIgnoreCase(norm)) {
            return "Скачанные треки";
        }
        return norm.isEmpty() ? "Музыка" : norm;
    }
}
