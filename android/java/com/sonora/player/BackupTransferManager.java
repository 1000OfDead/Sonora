package com.sonora.player;

import android.content.Context;
import android.net.Uri;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.zip.Deflater;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/**
 * Low-RAM Streaming Universal Backup & Cover-Pack Engine (Sonora <-> SonoraRust).
 *
 * Uses a fixed 32 KB streaming buffer over Android SAF streams (`ContentResolver.openOutputStream` /
 * `openInputStream`), supporting:
 * 1. Optional full audio track archiving (`tracks/...`) without loading audio files into JVM heap.
 * 2. Deduplicated cover-pack archiving (`covers/<sha1>.jpg`) OR standalone human-readable image ZIP
 *    (`Обложки треков/Исполнитель - Название.jpg` + `Обложки плейлистов/...`).
 * 3. Smart multi-fingerprint track matching across Sonora & SonoraRust (`id`, `uri`, `fileName`,
 *    `title + artist`, `stem`, `title + duration`) and selective cover filling ONLY for tracks
 *    that do not yet have covers on the target player (`missing_only` mode).
 */
public final class BackupTransferManager {

    private static final String MANIFEST_ENTRY_NAME = "sonora_backup_manifest.json";
    private static final String VIRTUAL_HOST = "appassets.sonora.local";
    private static final int STREAM_BUF_SIZE = 32768; // 32 KB streaming chunk

    public interface ProgressListener {
        void onProgress(String stage, int done, int total, String detail);
    }

    private BackupTransferManager() {}

    public static JSONObject exportBackupToUri(
            Context context,
            Uri destUri,
            String payloadJsonStr,
            ProgressListener progress
    ) throws Exception {
        JSONObject payload = new JSONObject(payloadJsonStr != null ? payloadJsonStr : "{}");
        JSONObject opts = payload.optJSONObject("options");
        if (opts == null) opts = new JSONObject();

        String coverMode = opts.optString("coverMode", "all"); // 'all' | 'custom_only' | 'standalone_images' | 'none'
        boolean includeAudioFiles = opts.optBoolean("includeAudioFiles", false);
        boolean includeSettings = opts.optBoolean("includeSettings", true);
        boolean includeLibraryMeta = opts.optBoolean("includeLibraryMeta", true);
        boolean includeStats = opts.optBoolean("includeStats", true);

        JSONArray tracksCatalog = payload.optJSONArray("tracksCatalog");
        if (tracksCatalog == null) tracksCatalog = new JSONArray();

        JSONObject libraryMeta = payload.optJSONObject("libraryMeta");
        JSONArray playlists = libraryMeta != null ? libraryMeta.optJSONArray("playlists") : null;

        int totalSteps = tracksCatalog.length()
                + (includeAudioFiles ? tracksCatalog.length() : 0)
                + (playlists != null ? playlists.length() : 0)
                + 1;
        int doneSteps = 0;

        int coversExported = 0;
        int uniqueCoverBlobs = 0;
        int audioFilesExported = 0;

        Set<String> writtenZipEntries = new HashSet<>();
        Map<String, String> sha1ToEntryName = new HashMap<>();
        byte[] streamBuf = new byte[STREAM_BUF_SIZE];

        try (OutputStream rawOut = context.getContentResolver().openOutputStream(destUri, "w")) {
            if (rawOut == null) {
                throw new IllegalStateException("Не удалось открыть файл для записи резервной копии");
            }
            try (ZipOutputStream zos = new ZipOutputStream(new BufferedOutputStream(rawOut, STREAM_BUF_SIZE))) {
                // Fast level-1 compression because JPEG/MP3/FLAC/M4A are already compressed
                zos.setLevel(Deflater.BEST_SPEED);

                // 1. Export track covers (if enabled)
                if (!"none".equalsIgnoreCase(coverMode)) {
                    for (int i = 0; i < tracksCatalog.length(); i++) {
                        JSONObject tr = tracksCatalog.optJSONObject(i);
                        doneSteps++;
                        if (tr == null) continue;

                        if (progress != null && (i % 5 == 0 || i + 1 == tracksCatalog.length())) {
                            progress.onProgress("covers", doneSteps, totalSteps, tr.optString("title", "Обложка"));
                        }

                        String customArt = tr.optString("customArtUrl", "");
                        String artUrl = !customArt.isEmpty() ? customArt : tr.optString("artUrl", "");
                        boolean isCustomFile = artUrl.contains("/custom_art/") || artUrl.startsWith("data:image/");

                        if ("custom_only".equalsIgnoreCase(coverMode) && !isCustomFile) {
                            continue;
                        }

                        byte[] coverBytes = loadCoverBytesForTrack(context, tr, artUrl);
                        if (coverBytes == null || coverBytes.length < 32) {
                            continue;
                        }

                        String sha1 = sha1Hex(coverBytes);
                        String ext = detectImageExt(coverBytes);
                        String entryName;

                        if ("standalone_images".equalsIgnoreCase(coverMode)) {
                            String artist = sanitizeFilePart(tr.optString("editArtist", tr.optString("artist", "")));
                            String title = sanitizeFilePart(tr.optString("editTitle", tr.optString("title", "")));
                            String baseLabel = (!artist.isEmpty() && !artist.equalsIgnoreCase("Неизвестный исполнитель"))
                                    ? (artist + " - " + (title.isEmpty() ? "Track" : title))
                                    : (title.isEmpty() ? ("Track_" + (i + 1)) : title);
                            entryName = uniqueZipPath(writtenZipEntries, "Обложки треков/" + baseLabel, ext);
                            writeBytesEntry(zos, entryName, coverBytes);
                            uniqueCoverBlobs++;
                        } else {
                            entryName = sha1ToEntryName.get(sha1);
                            if (entryName == null) {
                                entryName = "covers/" + sha1 + ext;
                                if (writtenZipEntries.add(entryName)) {
                                    writeBytesEntry(zos, entryName, coverBytes);
                                    uniqueCoverBlobs++;
                                }
                                sha1ToEntryName.put(sha1, entryName);
                            }
                        }

                        tr.put("coverEntry", entryName);
                        tr.put("coverSha1", sha1);
                        coversExported++;
                    }
                } else {
                    doneSteps += tracksCatalog.length();
                }

                // 2. Export playlist covers (if playlists included or standalone_images mode)
                if (playlists != null && (includeLibraryMeta || "standalone_images".equalsIgnoreCase(coverMode))) {
                    for (int i = 0; i < playlists.length(); i++) {
                        JSONObject pl = playlists.optJSONObject(i);
                        doneSteps++;
                        if (pl == null) continue;
                        String plCover = pl.optString("artUrl", pl.optString("cover", ""));
                        if (plCover.isEmpty()) continue;

                        byte[] coverBytes = loadCoverBytesFromArtUrlOnly(context, plCover);
                        if (coverBytes == null || coverBytes.length < 32) continue;

                        String sha1 = sha1Hex(coverBytes);
                        String ext = detectImageExt(coverBytes);
                        String entryName;
                        if ("standalone_images".equalsIgnoreCase(coverMode)) {
                            String plName = sanitizeFilePart(pl.optString("name", "Плейлист_" + (i + 1)));
                            entryName = uniqueZipPath(writtenZipEntries, "Обложки плейлистов/" + plName, ext);
                            writeBytesEntry(zos, entryName, coverBytes);
                            uniqueCoverBlobs++;
                        } else {
                            entryName = sha1ToEntryName.get(sha1);
                            if (entryName == null) {
                                entryName = "covers/" + sha1 + ext;
                                if (writtenZipEntries.add(entryName)) {
                                    writeBytesEntry(zos, entryName, coverBytes);
                                    uniqueCoverBlobs++;
                                }
                                sha1ToEntryName.put(sha1, entryName);
                            }
                        }
                        pl.put("coverEntry", entryName);
                    }
                }

                // 3. Optional streaming export of actual audio files (32 KB chunks -> zero heap spike!)
                if (includeAudioFiles) {
                    for (int i = 0; i < tracksCatalog.length(); i++) {
                        JSONObject tr = tracksCatalog.optJSONObject(i);
                        doneSteps++;
                        if (tr == null) continue;
                        if (progress != null) {
                            progress.onProgress("audio", doneSteps, totalSteps, tr.optString("title", "Аудиофайл"));
                        }

                        String uriStr = tr.optString("safUri", "");
                        if (uriStr.isEmpty()) uriStr = tr.optString("uri", "");
                        if (uriStr.isEmpty() || uriStr.startsWith("asset:///")) continue;

                        String origFileName = tr.optString("fileName", "");
                        if (origFileName.isEmpty()) {
                            origFileName = guessAudioFileName(tr, uriStr, i);
                        }
                        String safeAudioName = sanitizeAudioFileName(origFileName, i);
                        String audioEntry = uniqueZipPathRaw(writtenZipEntries, "tracks/" + safeAudioName);

                        if (streamAudioUriToZip(context, uriStr, zos, audioEntry, streamBuf)) {
                            tr.put("audioEntry", audioEntry);
                            audioFilesExported++;
                        }
                    }
                }

                // 4. Build clean manifest and write sonora_backup_manifest.json
                JSONObject manifest = new JSONObject();
                manifest.put("format", "sonora-universal-backup");
                manifest.put("schemaVersion", 2);
                manifest.put("sourceEdition", payload.optString("sourceEdition", "sonora"));
                manifest.put("sourceVersion", payload.optString("sourceVersion", ""));
                manifest.put("exportedAt", payload.optString("exportedAt", ""));
                manifest.put("exportMode", payload.optString("exportMode", "full_migration"));
                manifest.put("options", opts);
                manifest.put("tracksCatalog", tracksCatalog);
                if (includeSettings && payload.has("settings")) {
                    manifest.put("settings", payload.optJSONObject("settings"));
                }
                if (includeLibraryMeta && libraryMeta != null) {
                    manifest.put("libraryMeta", libraryMeta);
                }
                if (includeStats && payload.has("stats")) {
                    manifest.put("stats", payload.optJSONObject("stats"));
                }

                byte[] manifestBytes = manifest.toString().getBytes(StandardCharsets.UTF_8);
                writeBytesEntry(zos, MANIFEST_ENTRY_NAME, manifestBytes);
                zos.finish();
            }
        }

        if (progress != null) {
            progress.onProgress("done", totalSteps, totalSteps, "Готово");
        }

        JSONObject res = new JSONObject();
        res.put("ok", true);
        res.put("tracksCount", tracksCatalog.length());
        res.put("coversExported", coversExported);
        res.put("uniqueCoversCount", uniqueCoverBlobs);
        res.put("audioFilesExported", audioFilesExported);
        res.put("coverMode", coverMode);
        return res;
    }

    public static JSONObject importBackupFromUri(
            Context context,
            Uri srcUri,
            String importOptsJsonStr,
            ProgressListener progress
    ) throws Exception {
        JSONObject opts = new JSONObject(importOptsJsonStr != null ? importOptsJsonStr : "{}");
        String coverImportMode = opts.optString("coverImportMode", "missing_only"); // 'missing_only' | 'all' | 'none'
        boolean importStats = opts.optBoolean("importStats", true);
        boolean importLibraryMeta = opts.optBoolean("importLibraryMeta", true);
        boolean importSettings = opts.optBoolean("importSettings", true);
        boolean importAudioFiles = opts.optBoolean("importAudioFiles", true);

        JSONArray existingTracksArr = opts.optJSONArray("existingTracks");
        if (existingTracksArr == null) existingTracksArr = new JSONArray();

        // Peek first bytes to detect whether srcUri is a ZIP archive or a plain JSON backup
        boolean isZip = false;
        try (InputStream peekIn = context.getContentResolver().openInputStream(srcUri)) {
            if (peekIn == null) {
                throw new IllegalStateException("Не удалось открыть выбранный файл для импорта");
            }
            byte[] magic = new byte[4];
            int n = peekIn.read(magic);
            if (n >= 2 && magic[0] == 'P' && magic[1] == 'K') {
                isZip = true;
            }
        }

        if (!isZip) {
            // Plain JSON backup file
            String rawJson;
            try (InputStream in = context.getContentResolver().openInputStream(srcUri)) {
                rawJson = new String(readStreamBounded(in, 25 * 1024 * 1024), StandardCharsets.UTF_8);
            }
            JSONObject manifest = new JSONObject(rawJson);
            return buildFinalImportResult(
                    context,
                    manifest,
                    existingTracksArr,
                    new HashMap<>(),
                    new HashMap<>(),
                    new ArrayList<>(),
                    coverImportMode,
                    importStats,
                    importLibraryMeta,
                    importSettings
            );
        }

        // Pass 1 over ZIP: read sonora_backup_manifest.json (or list plain image entries if raw image ZIP)
        JSONObject manifest = null;
        List<String> looseImageEntries = new ArrayList<>();
        try (InputStream rawIn = context.getContentResolver().openInputStream(srcUri);
             ZipInputStream zis = new ZipInputStream(new BufferedInputStream(rawIn, STREAM_BUF_SIZE))) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                if (entry.isDirectory()) continue;
                String name = entry.getName();
                if (MANIFEST_ENTRY_NAME.equals(name) || name.endsWith("/" + MANIFEST_ENTRY_NAME)) {
                    byte[] mBytes = readStreamBounded(zis, 32 * 1024 * 1024);
                    manifest = new JSONObject(new String(mBytes, StandardCharsets.UTF_8));
                } else if (isImageEntryName(name)) {
                    looseImageEntries.add(name);
                }
                zis.closeEntry();
            }
        }

        // Support importing even a plain ZIP folder of cover images without manifest!
        if (manifest == null && !looseImageEntries.isEmpty()) {
            manifest = synthesizeManifestFromLooseImages(looseImageEntries);
        }
        if (manifest == null) {
            throw new IllegalArgumentException("В выбранном архиве не найдены данные резервной копии или обложек Sonora");
        }

        // Build O(1) lookup tables over target player's existing library
        TargetTrackIndex targetIndex = new TargetTrackIndex(existingTracksArr);
        JSONArray backupCatalog = manifest.optJSONArray("tracksCatalog");
        if (backupCatalog == null) backupCatalog = new JSONArray();

        Map<String, JSONObject> matchedTargetByBackupId = new HashMap<>();
        Set<String> neededCoverEntries = new HashSet<>();
        Map<String, List<String>> targetTrackIdsWaitingForCoverEntry = new HashMap<>();
        Map<String, JSONObject> unmatchedAudioEntryToBackupTrack = new HashMap<>();

        for (int i = 0; i < backupCatalog.length(); i++) {
            JSONObject bTr = backupCatalog.optJSONObject(i);
            if (bTr == null) continue;
            String bId = bTr.optString("id", "b_" + i);
            JSONObject matchedTarget = targetIndex.findBestMatch(bTr);

            if (matchedTarget != null) {
                matchedTargetByBackupId.put(bId, matchedTarget);
                String coverEntry = bTr.optString("coverEntry", "");
                if (!coverEntry.isEmpty() && !"none".equalsIgnoreCase(coverImportMode)) {
                    boolean shouldApply = "all".equalsIgnoreCase(coverImportMode)
                            || !doesTargetTrackActuallyHaveCover(context, matchedTarget);
                    if (shouldApply) {
                        neededCoverEntries.add(coverEntry);
                        String tId = matchedTarget.optString("id", "");
                        if (!tId.isEmpty()) {
                            List<String> list = targetTrackIdsWaitingForCoverEntry.get(coverEntry);
                            if (list == null) {
                                list = new ArrayList<>();
                                targetTrackIdsWaitingForCoverEntry.put(coverEntry, list);
                            }
                            list.add(tId);
                        }
                    }
                }
            } else {
                // Track is not in target player's library yet — import its audio file if bundled & enabled!
                String audioEntry = bTr.optString("audioEntry", "");
                if (importAudioFiles && !audioEntry.isEmpty()) {
                    unmatchedAudioEntryToBackupTrack.put(audioEntry, bTr);
                    String coverEntry = bTr.optString("coverEntry", "");
                    if (!coverEntry.isEmpty() && !"none".equalsIgnoreCase(coverImportMode)) {
                        neededCoverEntries.add(coverEntry);
                    }
                }
            }
        }

        // Also collect needed playlist cover entries
        JSONObject libMeta = manifest.optJSONObject("libraryMeta");
        JSONArray playlists = libMeta != null ? libMeta.optJSONArray("playlists") : null;
        if (importLibraryMeta && playlists != null) {
            for (int i = 0; i < playlists.length(); i++) {
                JSONObject pl = playlists.optJSONObject(i);
                if (pl == null) continue;
                String ce = pl.optString("coverEntry", "");
                if (!ce.isEmpty()) neededCoverEntries.add(ce);
            }
        }

        // Pass 2 over ZIP: stream ONLY needed covers and missing audio files to disk (32 KB buffer!)
        Map<String, String> extractedCoverEntryToVirtualUrl = new HashMap<>();
        List<JSONObject> newlyImportedTracks = new ArrayList<>();
        Map<String, String> newlyImportedIdByBackupId = new HashMap<>();

        if (!neededCoverEntries.isEmpty() || !unmatchedAudioEntryToBackupTrack.isEmpty()) {
            File coversDir = new File(context.getFilesDir(), "covers");
            if (!coversDir.exists()) {
                //noinspection ResultOfMethodCallIgnored
                coversDir.mkdirs();
            }
            File importedAudioDir = new File(context.getFilesDir(), "imported_audio");
            if (!unmatchedAudioEntryToBackupTrack.isEmpty() && !importedAudioDir.exists()) {
                //noinspection ResultOfMethodCallIgnored
                importedAudioDir.mkdirs();
            }

            int totalExtract = neededCoverEntries.size() + unmatchedAudioEntryToBackupTrack.size();
            int doneExtract = 0;
            byte[] streamBuf = new byte[STREAM_BUF_SIZE];

            try (InputStream rawIn = context.getContentResolver().openInputStream(srcUri);
                 ZipInputStream zis = new ZipInputStream(new BufferedInputStream(rawIn, STREAM_BUF_SIZE))) {
                ZipEntry entry;
                while ((entry = zis.getNextEntry()) != null) {
                    if (entry.isDirectory()) continue;
                    String entryName = entry.getName();

                    if (neededCoverEntries.contains(entryName)) {
                        doneExtract++;
                        if (progress != null) {
                            progress.onProgress("import_covers", doneExtract, totalExtract, "Импорт обложек");
                        }
                        byte[] imgBytes = readStreamBounded(zis, 12 * 1024 * 1024);
                        if (imgBytes.length >= 32) {
                            String sha1 = sha1Hex(imgBytes);
                            String ext = detectImageExt(imgBytes);
                            String outName = "cover_imp_" + sha1.substring(0, 16) + ext;
                            File outFile = new File(coversDir, outName);
                            if (!outFile.exists() || outFile.length() == 0L) {
                                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                                    fos.write(imgBytes);
                                    fos.flush();
                                }
                            }
                            extractedCoverEntryToVirtualUrl.put(
                                    entryName,
                                    "https://" + VIRTUAL_HOST + "/custom_art/" + outName
                            );
                        }
                    } else if (unmatchedAudioEntryToBackupTrack.containsKey(entryName)) {
                        doneExtract++;
                        JSONObject bTr = unmatchedAudioEntryToBackupTrack.get(entryName);
                        if (progress != null && bTr != null) {
                            progress.onProgress("import_audio", doneExtract, totalExtract, bTr.optString("title", "Импорт трека"));
                        }
                        String baseName = new File(entryName).getName();
                        String cleanName = sanitizeAudioFileName(baseName, doneExtract);
                        File outAudio = new File(importedAudioDir, System.currentTimeMillis() + "_" + cleanName);
                        long totalWritten = 0L;
                        try (OutputStream fos = new BufferedOutputStream(new FileOutputStream(outAudio), STREAM_BUF_SIZE)) {
                            int n;
                            while ((n = zis.read(streamBuf)) != -1) {
                                fos.write(streamBuf, 0, n);
                                totalWritten += n;
                            }
                            fos.flush();
                        }

                        if (totalWritten > 128L && bTr != null) {
                            Uri fileUri = Uri.fromFile(outAudio);
                            TrackItem inspected = MediaScanner.inspectUri(context, fileUri, bTr.optString("folder", "Импорт"));
                            String newId = "imp_" + sha1Hex((outAudio.getAbsolutePath() + ":" + totalWritten).getBytes(StandardCharsets.UTF_8)).substring(0, 14);
                            JSONObject newTrackJson = inspected != null ? inspected.toJson() : new JSONObject();
                            newTrackJson.put("id", newId);
                            newTrackJson.put("uri", fileUri.toString());
                            newTrackJson.put("fileName", cleanName);
                            newTrackJson.put("title", bTr.optString("title", newTrackJson.optString("title", "Трек")));
                            newTrackJson.put("artist", bTr.optString("artist", newTrackJson.optString("artist", "Неизвестный исполнитель")));
                            newTrackJson.put("album", bTr.optString("album", newTrackJson.optString("album", "Импорт")));
                            newTrackJson.put("folder", bTr.optString("folder", "Импорт"));
                            if (bTr.optLong("durationMs", 0L) > 0L && newTrackJson.optLong("durationMs", 0L) <= 0L) {
                                newTrackJson.put("durationMs", bTr.optLong("durationMs", 0L));
                            }
                            newTrackJson.put("sizeBytes", totalWritten);
                            newTrackJson.put("dateAdded", System.currentTimeMillis() / 1000L);
                            newTrackJson.put("artUrl", MediaScanner.buildArtUrl(fileUri.toString(), -1L));
                            newTrackJson.put("_backupCoverEntry", bTr.optString("coverEntry", ""));

                            newlyImportedTracks.add(newTrackJson);
                            newlyImportedIdByBackupId.put(bTr.optString("id", ""), newId);
                        } else {
                            //noinspection ResultOfMethodCallIgnored
                            outAudio.delete();
                        }
                    }
                    zis.closeEntry();
                }
            }
        }

        // Attach extracted cover URLs to newly imported audio tracks too
        for (JSONObject nt : newlyImportedTracks) {
            String ce = nt.optString("_backupCoverEntry", "");
            nt.remove("_backupCoverEntry");
            if (!ce.isEmpty() && extractedCoverEntryToVirtualUrl.containsKey(ce)) {
                nt.put("artUrl", extractedCoverEntryToVirtualUrl.get(ce));
            }
        }

        // Build map of targetTrackId -> new virtual cover URL
        Map<String, String> appliedCoversByTargetTrackId = new HashMap<>();
        for (Map.Entry<String, List<String>> e : targetTrackIdsWaitingForCoverEntry.entrySet()) {
            String virtualUrl = extractedCoverEntryToVirtualUrl.get(e.getKey());
            if (virtualUrl == null || virtualUrl.isEmpty()) continue;
            for (String targetId : e.getValue()) {
                appliedCoversByTargetTrackId.put(targetId, virtualUrl);
            }
        }
        // Also map covers for newly imported audio tracks
        for (JSONObject nt : newlyImportedTracks) {
            String art = nt.optString("artUrl", "");
            if (art.contains("/custom_art/")) {
                appliedCoversByTargetTrackId.put(nt.optString("id", ""), art);
            }
        }

        // Build final backupId -> targetId dictionary
        Map<String, String> finalIdMap = new HashMap<>();
        for (Map.Entry<String, JSONObject> e : matchedTargetByBackupId.entrySet()) {
            finalIdMap.put(e.getKey(), e.getValue().optString("id", ""));
        }
        finalIdMap.putAll(newlyImportedIdByBackupId);

        return buildFinalImportResult(
                context,
                manifest,
                existingTracksArr,
                finalIdMap,
                appliedCoversByTargetTrackId,
                newlyImportedTracks,
                coverImportMode,
                importStats,
                importLibraryMeta,
                importSettings,
                extractedCoverEntryToVirtualUrl
        );
    }

    private static JSONObject buildFinalImportResult(
            Context context,
            JSONObject manifest,
            JSONArray existingTracksArr,
            Map<String, String> precomputedIdMap,
            Map<String, String> appliedCoversByTargetId,
            List<JSONObject> newlyImportedTracks,
            String coverImportMode,
            boolean importStats,
            boolean importLibraryMeta,
            boolean importSettings
    ) throws Exception {
        return buildFinalImportResult(
                context,
                manifest,
                existingTracksArr,
                precomputedIdMap,
                appliedCoversByTargetId,
                newlyImportedTracks,
                coverImportMode,
                importStats,
                importLibraryMeta,
                importSettings,
                new HashMap<>()
        );
    }

    private static JSONObject buildFinalImportResult(
            Context context,
            JSONObject manifest,
            JSONArray existingTracksArr,
            Map<String, String> precomputedIdMap,
            Map<String, String> appliedCoversByTargetId,
            List<JSONObject> newlyImportedTracks,
            String coverImportMode,
            boolean importStats,
            boolean importLibraryMeta,
            boolean importSettings,
            Map<String, String> extractedCoverEntryToVirtualUrl
    ) throws Exception {
        Map<String, String> idMap = new HashMap<>(precomputedIdMap);
        if (idMap.isEmpty()) {
            TargetTrackIndex idx = new TargetTrackIndex(existingTracksArr);
            JSONArray cat = manifest.optJSONArray("tracksCatalog");
            if (cat != null) {
                for (int i = 0; i < cat.length(); i++) {
                    JSONObject bTr = cat.optJSONObject(i);
                    if (bTr == null) continue;
                    JSONObject match = idx.findBestMatch(bTr);
                    if (match != null) {
                        idMap.put(bTr.optString("id", ""), match.optString("id", ""));
                    }
                }
            }
        }

        JSONObject idMapJson = new JSONObject();
        for (Map.Entry<String, String> e : idMap.entrySet()) {
            if (e.getKey() != null && !e.getKey().isEmpty() && e.getValue() != null && !e.getValue().isEmpty()) {
                idMapJson.put(e.getKey(), e.getValue());
            }
        }

        JSONObject coversJson = new JSONObject();
        for (Map.Entry<String, String> e : appliedCoversByTargetId.entrySet()) {
            coversJson.put(e.getKey(), e.getValue());
        }

        // Resolve playlist cover entries if present
        JSONObject libMeta = manifest.optJSONObject("libraryMeta");
        if (importLibraryMeta && libMeta != null) {
            JSONArray playlists = libMeta.optJSONArray("playlists");
            if (playlists != null) {
                for (int i = 0; i < playlists.length(); i++) {
                    JSONObject pl = playlists.optJSONObject(i);
                    if (pl == null) continue;
                    String ce = pl.optString("coverEntry", "");
                    if (!ce.isEmpty() && extractedCoverEntryToVirtualUrl.containsKey(ce)) {
                        String vUrl = extractedCoverEntryToVirtualUrl.get(ce);
                        pl.put("artUrl", vUrl);
                        pl.put("cover", vUrl);
                    }
                }
            }
        }

        JSONArray importedTracksJson = new JSONArray();
        for (JSONObject nt : newlyImportedTracks) {
            importedTracksJson.put(nt);
        }

        JSONObject out = new JSONObject();
        out.put("ok", true);
        out.put("sourceEdition", manifest.optString("sourceEdition", "sonora"));
        out.put("sourceVersion", manifest.optString("sourceVersion", ""));
        out.put("matchedTracksCount", idMap.size());
        out.put("appliedCoversCount", appliedCoversByTargetId.size());
        out.put("importedAudioCount", newlyImportedTracks.size());
        out.put("coverImportMode", coverImportMode);
        out.put("idMap", idMapJson);
        out.put("appliedCovers", coversJson);
        out.put("importedAudioTracks", importedTracksJson);

        if (importSettings && manifest.has("settings")) {
            out.put("settings", manifest.optJSONObject("settings"));
        }
        if (importLibraryMeta && libMeta != null) {
            out.put("libraryMeta", libMeta);
        }
        if (importStats && manifest.has("stats")) {
            out.put("stats", manifest.optJSONObject("stats"));
        }
        return out;
    }

    /**
     * Checks whether a track on the target player ACTUALLY has a real cover image
     * (either an existing custom_art file in filesDir/covers OR real embedded audio artwork).
     */
    private static boolean doesTargetTrackActuallyHaveCover(Context context, JSONObject targetTrack) {
        String curArt = targetTrack.optString("currentArtUrl", "");
        if (curArt.contains("/custom_art/")) {
            int idx = curArt.indexOf("/custom_art/");
            String raw = curArt.substring(idx + "/custom_art/".length());
            int q = raw.indexOf('?');
            if (q >= 0) raw = raw.substring(0, q);
            File cf = new File(new File(context.getFilesDir(), "covers"), new File(raw).getName());
            if (cf.exists() && cf.length() > 32L) {
                return true;
            }
        }
        if (curArt.startsWith("data:image/") && curArt.length() > 64) {
            return true;
        }
        String uriStr = targetTrack.optString("safUri", "");
        if (uriStr.isEmpty()) uriStr = targetTrack.optString("uri", "");
        long albumId = targetTrack.optLong("albumId", -1L);
        if (!uriStr.isEmpty()) {
            byte[] thumb = MediaScanner.loadCoverArtThumbnailBytes(context, uriStr, albumId);
            return thumb != null && thumb.length > 16;
        }
        return false;
    }

    private static byte[] loadCoverBytesForTrack(Context context, JSONObject tr, String artUrl) {
        byte[] direct = loadCoverBytesFromArtUrlOnly(context, artUrl);
        if (direct != null && direct.length > 32) {
            return direct;
        }
        String uriStr = tr.optString("safUri", "");
        if (uriStr.isEmpty()) uriStr = tr.optString("uri", "");
        long albumId = tr.optLong("albumId", -1L);
        if (!uriStr.isEmpty()) {
            return MediaScanner.loadCoverArtBytes(context, uriStr, albumId);
        }
        return null;
    }

    private static byte[] loadCoverBytesFromArtUrlOnly(Context context, String artUrl) {
        if (artUrl == null || artUrl.isEmpty()) return null;
        try {
            if (artUrl.contains("/custom_art/")) {
                int idx = artUrl.indexOf("/custom_art/");
                String raw = artUrl.substring(idx + "/custom_art/".length());
                int q = raw.indexOf('?');
                if (q >= 0) raw = raw.substring(0, q);
                File f = new File(new File(context.getFilesDir(), "covers"), new File(raw).getName());
                if (f.exists() && f.isFile() && f.length() > 32L && f.length() < 15 * 1024 * 1024L) {
                    try (FileInputStream fis = new FileInputStream(f)) {
                        return readStreamBounded(fis, 15 * 1024 * 1024);
                    }
                }
            } else if (artUrl.startsWith("data:image/")) {
                int comma = artUrl.indexOf(',');
                if (comma > 0) {
                    return Base64.decode(artUrl.substring(comma + 1), Base64.DEFAULT);
                }
            }
        } catch (Throwable ignored) {}
        return null;
    }

    private static boolean streamAudioUriToZip(
            Context context,
            String uriStr,
            ZipOutputStream zos,
            String entryName,
            byte[] buf
    ) {
        InputStream in = null;
        try {
            Uri parsed = Uri.parse(uriStr);
            if ("file".equalsIgnoreCase(parsed.getScheme()) && parsed.getPath() != null) {
                File f = new File(parsed.getPath());
                if (f.exists() && f.isFile()) in = new FileInputStream(f);
            } else if (parsed.getScheme() == null) {
                File f = new File(uriStr);
                if (f.exists() && f.isFile()) in = new FileInputStream(f);
            } else {
                in = context.getContentResolver().openInputStream(parsed);
            }
            if (in == null) return false;

            ZipEntry ze = new ZipEntry(entryName);
            zos.putNextEntry(ze);
            int n;
            long written = 0L;
            while ((n = in.read(buf)) != -1) {
                zos.write(buf, 0, n);
                written += n;
            }
            zos.closeEntry();
            return written > 64L;
        } catch (Throwable err) {
            try { zos.closeEntry(); } catch (Throwable ignored) {}
            return false;
        } finally {
            if (in != null) {
                try { in.close(); } catch (Throwable ignored) {}
            }
        }
    }

    private static JSONObject synthesizeManifestFromLooseImages(List<String> imageEntries) throws Exception {
        JSONArray catalog = new JSONArray();
        for (int i = 0; i < imageEntries.size(); i++) {
            String entry = imageEntries.get(i);
            String base = new File(entry).getName();
            int dot = base.lastIndexOf('.');
            String stem = dot > 0 ? base.substring(0, dot) : base;
            String artist = "";
            String title = stem;
            int sep = stem.indexOf(" - ");
            if (sep > 0) {
                artist = stem.substring(0, sep).trim();
                title = stem.substring(sep + 3).trim();
            }
            JSONObject item = new JSONObject();
            item.put("id", "img_" + i);
            item.put("fileName", stem);
            item.put("title", title);
            item.put("artist", artist);
            item.put("coverEntry", entry);
            catalog.put(item);
        }
        JSONObject m = new JSONObject();
        m.put("format", "sonora-loose-covers");
        m.put("schemaVersion", 2);
        m.put("tracksCatalog", catalog);
        return m;
    }

    private static final class TargetTrackIndex {
        private final Map<String, JSONObject> byId = new HashMap<>();
        private final Map<String, JSONObject> byUri = new HashMap<>();
        private final Map<String, JSONObject> byFileName = new HashMap<>();
        private final Map<String, JSONObject> byStem = new HashMap<>();
        private final Map<String, JSONObject> byTitleArtist = new HashMap<>();
        private final Map<String, JSONObject> byTitleDur = new HashMap<>();

        TargetTrackIndex(JSONArray arr) {
            for (int i = 0; i < arr.length(); i++) {
                JSONObject t = arr.optJSONObject(i);
                if (t == null) continue;
                String id = t.optString("id", "");
                if (!id.isEmpty()) byId.put(id, t);

                String uri = t.optString("uri", "");
                if (!uri.isEmpty()) byUri.put(uri, t);

                String fn = normalizeKey(extractFileName(t));
                if (!fn.isEmpty()) {
                    byFileName.putIfAbsent(fn, t);
                    String stem = stripExt(fn);
                    if (!stem.isEmpty()) byStem.putIfAbsent(stem, t);
                }

                addTitleArtistKeys(t, t.optString("title", ""), t.optString("artist", ""));
                addTitleArtistKeys(t, t.optString("editTitle", ""), t.optString("editArtist", ""));
            }
        }

        private void addTitleArtistKeys(JSONObject t, String title, String artist) {
            String nt = normalizeKey(title);
            String na = normalizeKey(artist);
            if (!nt.isEmpty()) {
                if (!na.isEmpty()) {
                    byTitleArtist.putIfAbsent(nt + "|" + na, t);
                }
                long durSec = Math.round(t.optLong("durationMs", 0L) / 2000.0); // 2-sec bucket
                if (durSec > 0L) {
                    byTitleDur.putIfAbsent(nt + "#" + durSec, t);
                }
            }
        }

        JSONObject findBestMatch(JSONObject bTr) {
            String bId = bTr.optString("id", "");
            if (!bId.isEmpty() && byId.containsKey(bId)) return byId.get(bId);

            String bUri = bTr.optString("uri", "");
            if (!bUri.isEmpty() && byUri.containsKey(bUri)) return byUri.get(bUri);

            String bFn = normalizeKey(extractFileName(bTr));
            if (!bFn.isEmpty() && byFileName.containsKey(bFn)) return byFileName.get(bFn);

            String[] titles = new String[]{bTr.optString("title", ""), bTr.optString("editTitle", "")};
            String[] artists = new String[]{bTr.optString("artist", ""), bTr.optString("editArtist", "")};
            for (String ti : titles) {
                String nt = normalizeKey(ti);
                if (nt.isEmpty()) continue;
                for (String ar : artists) {
                    String na = normalizeKey(ar);
                    if (!na.isEmpty()) {
                        JSONObject m = byTitleArtist.get(nt + "|" + na);
                        if (m != null) return m;
                    }
                }
            }

            if (!bFn.isEmpty()) {
                String stem = stripExt(bFn);
                if (!stem.isEmpty() && byStem.containsKey(stem)) return byStem.get(stem);
            }

            long durBucket = Math.round(bTr.optLong("durationMs", 0L) / 2000.0);
            if (durBucket > 0L) {
                for (String ti : titles) {
                    String nt = normalizeKey(ti);
                    if (nt.isEmpty()) continue;
                    for (long d = durBucket - 1; d <= durBucket + 1; d++) {
                        JSONObject m = byTitleDur.get(nt + "#" + d);
                        if (m != null) return m;
                    }
                }
            }
            return null;
        }
    }

    private static String extractFileName(JSONObject t) {
        String fn = t.optString("fileName", "").trim();
        if (!fn.isEmpty()) return fn;
        String u = t.optString("uri", "");
        if (u.isEmpty()) return "";
        try {
            String dec = Uri.decode(u);
            int slash = Math.max(dec.lastIndexOf('/'), dec.lastIndexOf(':'));
            return slash >= 0 ? dec.substring(slash + 1) : dec;
        } catch (Throwable ignored) {
            return "";
        }
    }

    private static String stripExt(String fn) {
        int dot = fn.lastIndexOf('.');
        return dot > 0 ? fn.substring(0, dot).trim() : fn;
    }

    private static String normalizeKey(String s) {
        if (s == null) return "";
        return s.trim()
                .toLowerCase(Locale.ROOT)
                .replace('ё', 'е')
                .replaceAll("\\s+", " ");
    }

    private static void writeBytesEntry(ZipOutputStream zos, String entryName, byte[] data) throws Exception {
        ZipEntry ze = new ZipEntry(entryName);
        zos.putNextEntry(ze);
        zos.write(data);
        zos.closeEntry();
    }

    private static byte[] readStreamBounded(InputStream in, int maxBytes) throws Exception {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        int total = 0;
        while ((n = in.read(buf)) != -1) {
            total += n;
            if (total > maxBytes) {
                throw new IllegalStateException("Превышен допустимый размер элемента архива");
            }
            bos.write(buf, 0, n);
        }
        return bos.toByteArray();
    }

    private static String sha1Hex(byte[] bytes) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            byte[] dig = md.digest(bytes);
            StringBuilder sb = new StringBuilder(dig.length * 2);
            for (byte b : dig) {
                sb.append(String.format(Locale.US, "%02x", b & 0xFF));
            }
            return sb.toString();
        } catch (Throwable e) {
            return String.valueOf(bytes.length) + "_" + System.nanoTime();
        }
    }

    private static String detectImageExt(byte[] bytes) {
        if (bytes.length >= 8
                && (bytes[0] & 0xFF) == 0x89
                && bytes[1] == 'P'
                && bytes[2] == 'N'
                && bytes[3] == 'G') {
            return ".png";
        }
        if (bytes.length >= 12
                && bytes[0] == 'R'
                && bytes[1] == 'I'
                && bytes[2] == 'F'
                && bytes[3] == 'F'
                && bytes[8] == 'W'
                && bytes[9] == 'E'
                && bytes[10] == 'B'
                && bytes[11] == 'P') {
            return ".webp";
        }
        return ".jpg";
    }

    private static boolean isImageEntryName(String name) {
        String l = name.toLowerCase(Locale.ROOT);
        return l.endsWith(".jpg") || l.endsWith(".jpeg") || l.endsWith(".png") || l.endsWith(".webp");
    }

    private static String sanitizeFilePart(String raw) {
        if (raw == null) return "";
        String cleaned = raw.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", " ")
                .replaceAll("\\s+", " ")
                .trim();
        if (cleaned.length() > 80) cleaned = cleaned.substring(0, 80).trim();
        return cleaned;
    }

    private static String guessAudioFileName(JSONObject tr, String uriStr, int idx) {
        String ext = ".mp3";
        String lower = uriStr.toLowerCase(Locale.ROOT);
        if (lower.contains(".flac")) ext = ".flac";
        else if (lower.contains(".wav")) ext = ".wav";
        else if (lower.contains(".m4a") || lower.contains(".mp4")) ext = ".m4a";
        else if (lower.contains(".ogg") || lower.contains(".opus")) ext = ".ogg";
        String title = sanitizeFilePart(tr.optString("title", "track_" + (idx + 1)));
        String artist = sanitizeFilePart(tr.optString("artist", ""));
        return (!artist.isEmpty() ? artist + " - " + title : title) + ext;
    }

    private static String sanitizeAudioFileName(String rawName, int idx) {
        String base = new File(rawName).getName();
        int dot = base.lastIndexOf('.');
        String stem = dot > 0 ? sanitizeFilePart(base.substring(0, dot)) : sanitizeFilePart(base);
        String ext = dot > 0 ? base.substring(dot).replaceAll("[^.a-zA-Z0-9]", "") : ".mp3";
        if (stem.isEmpty()) stem = "track_" + (idx + 1);
        if (ext.length() < 2 || ext.length() > 6) ext = ".mp3";
        return stem + ext;
    }

    private static String uniqueZipPath(Set<String> used, String prefixNoExt, String ext) {
        String candidate = prefixNoExt + ext;
        int n = 2;
        while (!used.add(candidate)) {
            candidate = prefixNoExt + " (" + n + ")" + ext;
            n++;
        }
        return candidate;
    }

    private static String uniqueZipPathRaw(Set<String> used, String fullCandidate) {
        if (used.add(fullCandidate)) return fullCandidate;
        int dot = fullCandidate.lastIndexOf('.');
        String pre = dot > 0 ? fullCandidate.substring(0, dot) : fullCandidate;
        String ext = dot > 0 ? fullCandidate.substring(dot) : "";
        int n = 2;
        while (true) {
            String c = pre + "_" + n + ext;
            if (used.add(c)) return c;
            n++;
        }
    }
}
