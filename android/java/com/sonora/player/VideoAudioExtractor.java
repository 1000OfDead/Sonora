package com.sonora.player;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaMetadataRetriever;
import android.media.MediaMuxer;
import android.net.Uri;
import android.os.Build;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileDescriptor;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.util.Locale;

/**
 * Native Android Video-to-Audio Extractor for Sonora:
 * - Reads directly from content:// FileDescriptor (never copies or stores the video itself)
 * - Generates 6 candidate cover frames + exact custom-timestamp frames via MediaMetadataRetriever
 * - Lossless zero-reencode stream copy for AAC/ALAC (.m4a) & MP3 (.mp3) + universal MediaCodec AAC
 *   fallback for WebM/MKV Opus, Vorbis, PCM, AMR, FLAC, etc.
 */
public final class VideoAudioExtractor {

    public interface ProgressCallback {
        void onProgress(String status, String stage, int percent, JSONObject trackJson);
    }

    private VideoAudioExtractor() {}

    public static void cleanTempFiles(Context ctx) {
        if (ctx == null) return;
        File[] dirs = new File[]{ctx.getCacheDir(), ctx.getExternalCacheDir()};
        for (File dir : dirs) {
            if (dir == null || !dir.exists()) continue;
            File[] files = dir.listFiles();
            if (files == null) continue;
            for (File f : files) {
                if (f == null || !f.isFile()) continue;
                String name = f.getName();
                if (name.startsWith("ve_tmp_") || name.endsWith(".tagged") || name.endsWith(".seekable.m4a")) {
                    //noinspection ResultOfMethodCallIgnored
                    f.delete();
                }
            }
        }
    }

    public static JSONObject inspectVideoAndFrames(Context ctx, Uri videoUri) {
        JSONObject out = new JSONObject();
        if (videoUri == null) {
            try {
                out.put("ok", false);
                out.put("error", "Видеофайл не выбран");
            } catch (Exception ignored) {}
            return out;
        }

        ContentResolver resolver = ctx.getContentResolver();
        String fileName = "video.mp4";
        long sizeBytes = 0L;
        try (Cursor c = resolver.query(videoUri, new String[]{
                OpenableColumns.DISPLAY_NAME,
                OpenableColumns.SIZE
        }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int nameIdx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                int sizeIdx = c.getColumnIndex(OpenableColumns.SIZE);
                if (nameIdx >= 0 && !c.isNull(nameIdx)) {
                    String n = c.getString(nameIdx);
                    if (n != null && !n.trim().isEmpty()) fileName = n.trim();
                }
                if (sizeIdx >= 0 && !c.isNull(sizeIdx)) {
                    sizeBytes = Math.max(0L, c.getLong(sizeIdx));
                }
            }
        } catch (Exception ignored) {}

        MediaMetadataRetriever retriever = new MediaMetadataRetriever();
        MediaExtractor extractor = new MediaExtractor();
        try (ParcelFileDescriptor pfd = resolver.openFileDescriptor(videoUri, "r")) {
            if (pfd == null) {
                out.put("ok", false);
                out.put("error", "Не удалось открыть выбранный видеофайл");
                return out;
            }
            FileDescriptor fd = pfd.getFileDescriptor();
            extractor.setDataSource(fd);

            int audioTrackIdx = -1;
            MediaFormat audioFormat = null;
            for (int i = 0; i < extractor.getTrackCount(); i++) {
                MediaFormat fmt = extractor.getTrackFormat(i);
                String mime = fmt.getString(MediaFormat.KEY_MIME);
                if (mime != null && mime.startsWith("audio/")) {
                    audioTrackIdx = i;
                    audioFormat = fmt;
                    break;
                }
            }

            if (audioTrackIdx < 0 || audioFormat == null) {
                out.put("ok", false);
                out.put("error", "В выбранном видео нет звуковой дорожки (видео без звука)");
                return out;
            }

            retriever.setDataSource(fd);

            long durationMs = 0L;
            String durStr = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            if (durStr != null) {
                try {
                    durationMs = Long.parseLong(durStr.trim());
                } catch (Exception ignored) {}
            }
            if (durationMs <= 0L && audioFormat.containsKey(MediaFormat.KEY_DURATION)) {
                durationMs = audioFormat.getLong(MediaFormat.KEY_DURATION) / 1000L;
            }

            int width = parseSafeInt(retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH));
            int height = parseSafeInt(retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT));

            String audioMime = audioFormat.getString(MediaFormat.KEY_MIME);
            int sampleRate = audioFormat.containsKey(MediaFormat.KEY_SAMPLE_RATE)
                    ? audioFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE) : 44100;
            int channels = audioFormat.containsKey(MediaFormat.KEY_CHANNEL_COUNT)
                    ? audioFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT) : 2;

            boolean isEn = isEnglishLocale(ctx);
            String codecBadge = describeAudioFormat(audioMime, sampleRate, channels, isEn);

            // Smart metadata suggestion from filename (and embedded tags if non-generic)
            String baseName = stripExtension(fileName, isEn);
            String suggestedArtist = "";
            String suggestedTitle = baseName;

            int dashIdx = baseName.indexOf(" - ");
            if (dashIdx < 0) dashIdx = baseName.indexOf(" — ");
            if (dashIdx < 0) dashIdx = baseName.indexOf(" – ");
            if (dashIdx > 0 && dashIdx + 3 < baseName.length()) {
                suggestedArtist = baseName.substring(0, dashIdx).trim();
                suggestedTitle = baseName.substring(dashIdx + 3).trim();
            } else {
                String embTitle = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE);
                if (suggestedTitle.matches("^[0-9a-fA-F]{20,}$")) {
                    // Replace cryptic Telegram/MIUI cache hash filenames with embedded title or clean placeholder
                    suggestedTitle = (embTitle != null && !embTitle.trim().isEmpty() && !embTitle.trim().matches("^[0-9a-fA-F]{20,}$"))
                            ? embTitle.trim()
                            : "";
                }
                String embArtist = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST);
                if (embArtist != null && !embArtist.trim().isEmpty()) {
                    suggestedArtist = embArtist.trim();
                }
            }
            if (suggestedTitle.isEmpty()) suggestedTitle = isEn ? "Audio from video" : "Аудио из видео";
            if (suggestedArtist.isEmpty()) suggestedArtist = isEn ? "Unknown Artist" : "Неизвестный исполнитель";

            // Extract 6 candidate frames across the video timeline
            JSONArray framesArr = new JSONArray();
            double[] ratios = new double[]{0.08, 0.24, 0.40, 0.56, 0.72, 0.88};
            long effDur = Math.max(durationMs, 1000L);
            String lastDataUrl = null;

            for (int i = 0; i < ratios.length; i++) {
                long tMs = Math.round(effDur * ratios[i]);
                String dataUrl = decodeScaledFrameDataUrl(retriever, tMs, false, 600, 86);
                if (dataUrl != null && dataUrl.equals(lastDataUrl) && durationMs > 2500L) {
                    // Short clip with sparse keyframes: fetch exact decoded frame so candidates differ
                    String exactUrl = decodeScaledFrameDataUrl(retriever, tMs, true, 600, 86);
                    if (exactUrl != null) dataUrl = exactUrl;
                }
                if (dataUrl != null) {
                    lastDataUrl = dataUrl;
                    JSONObject fObj = new JSONObject();
                    fObj.put("index", framesArr.length());
                    fObj.put("timeMs", tMs);
                    fObj.put("timeLabel", formatClockMs(tMs));
                    fObj.put("dataUrl", dataUrl);
                    framesArr.put(fObj);
                }
            }

            if (framesArr.length() == 0) {
                String fallbackFrame = decodeScaledFrameDataUrl(retriever, 0L, true, 600, 86);
                if (fallbackFrame != null) {
                    JSONObject fObj = new JSONObject();
                    fObj.put("index", 0);
                    fObj.put("timeMs", 0L);
                    fObj.put("timeLabel", "0:00");
                    fObj.put("dataUrl", fallbackFrame);
                    framesArr.put(fObj);
                }
            }

            out.put("ok", true);
            out.put("fileName", fileName);
            out.put("sizeBytes", sizeBytes);
            out.put("durationMs", durationMs);
            out.put("width", width);
            out.put("height", height);
            out.put("audioInfo", codecBadge);
            out.put("suggestedTitle", suggestedTitle);
            out.put("suggestedArtist", suggestedArtist);
            out.put("suggestedAlbum", isEn ? "From Video" : "Из видео");
            out.put("frames", framesArr);
            return out;
        } catch (Throwable t) {
            try {
                out.put("ok", false);
                out.put("error", "Ошибка чтения видео: " + (t.getMessage() != null ? t.getMessage() : "неподдерживаемый формат"));
            } catch (Exception ignored) {}
            return out;
        } finally {
            try { extractor.release(); } catch (Throwable ignored) {}
            try { retriever.release(); } catch (Throwable ignored) {}
        }
    }

    public static JSONObject extractSingleFrameAt(Context ctx, Uri videoUri, long timeMs) {
        JSONObject out = new JSONObject();
        if (videoUri == null) {
            try {
                out.put("ok", false);
                out.put("error", "Видео не выбрано");
            } catch (Exception ignored) {}
            return out;
        }
        MediaMetadataRetriever retriever = new MediaMetadataRetriever();
        try (ParcelFileDescriptor pfd = ctx.getContentResolver().openFileDescriptor(videoUri, "r")) {
            if (pfd == null) {
                out.put("ok", false);
                out.put("error", "Не удалось открыть видеофайл");
                return out;
            }
            retriever.setDataSource(pfd.getFileDescriptor());
            long clampedMs = Math.max(0L, timeMs);
            String dataUrl = decodeScaledFrameDataUrl(retriever, clampedMs, true, 720, 89);
            if (dataUrl == null) {
                out.put("ok", false);
                out.put("error", "Не удалось извлечь кадр на этой секунде");
                return out;
            }
            out.put("ok", true);
            out.put("timeMs", clampedMs);
            out.put("timeLabel", formatClockMs(clampedMs));
            out.put("dataUrl", dataUrl);
            return out;
        } catch (Throwable t) {
            try {
                out.put("ok", false);
                out.put("error", "Не удалось декодировать кадр");
            } catch (Exception ignored) {}
            return out;
        } finally {
            try { retriever.release(); } catch (Throwable ignored) {}
        }
    }

    public static void extractAudioOnly(
            Context ctx,
            OnlineAudioManager onlineManager,
            Uri videoUri,
            String title,
            String artist,
            String album,
            String coverDataUrl,
            ProgressCallback cb
    ) {
        if (videoUri == null) {
            cb.onProgress("error", "Сначала выберите видеофайл", 0, null);
            return;
        }

        File tempAudio = null;
        MediaExtractor probeExtractor = new MediaExtractor();
        try (ParcelFileDescriptor pfd = ctx.getContentResolver().openFileDescriptor(videoUri, "r")) {
            if (pfd == null) {
                cb.onProgress("error", "Не удалось открыть видеофайл", 0, null);
                return;
            }
            cb.onProgress("extracting", "Анализ аудиодорожки видео...", 6, null);

            FileDescriptor fd = pfd.getFileDescriptor();
            probeExtractor.setDataSource(fd);

            int audioTrackIdx = -1;
            MediaFormat audioFormat = null;
            for (int i = 0; i < probeExtractor.getTrackCount(); i++) {
                MediaFormat fmt = probeExtractor.getTrackFormat(i);
                String mime = fmt.getString(MediaFormat.KEY_MIME);
                if (mime != null && mime.startsWith("audio/")) {
                    audioTrackIdx = i;
                    audioFormat = fmt;
                    break;
                }
            }

            if (audioTrackIdx < 0 || audioFormat == null) {
                cb.onProgress("error", "В этом видео отсутствует звуковая дорожка", 0, null);
                return;
            }

            String srcMime = audioFormat.getString(MediaFormat.KEY_MIME);
            if (srcMime == null) srcMime = "";
            long durationUs = audioFormat.containsKey(MediaFormat.KEY_DURATION)
                    ? Math.max(0L, audioFormat.getLong(MediaFormat.KEY_DURATION))
                    : 0L;
            if (durationUs <= 0L) {
                MediaMetadataRetriever mmr = new MediaMetadataRetriever();
                try {
                    mmr.setDataSource(fd);
                    String d = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
                    if (d != null) durationUs = Long.parseLong(d.trim()) * 1000L;
                } catch (Throwable ignored) {
                } finally {
                    try { mmr.release(); } catch (Throwable ignored) {}
                }
            }
            long durationMs = durationUs / 1000L;
            probeExtractor.release();

            cleanTempFiles(ctx);
            File cacheDir = ctx.getCacheDir();
            String outExt = "m4a";
            boolean extractedOk = false;

            if (MediaFormat.MIMETYPE_AUDIO_AAC.equalsIgnoreCase(srcMime)
                    || "audio/alac".equalsIgnoreCase(srcMime)) {
                tempAudio = new File(cacheDir, "ve_tmp_" + System.currentTimeMillis() + ".m4a");
                outExt = "m4a";
                try {
                    muxAudioLosslessM4a(fd, audioTrackIdx, durationUs, tempAudio, cb);
                    if (tempAudio.exists() && tempAudio.length() > 128) {
                        extractedOk = true;
                    }
                } catch (Throwable ignoredFallback) {
                    //noinspection ResultOfMethodCallIgnored
                    tempAudio.delete();
                    extractedOk = false;
                }
            } else if (MediaFormat.MIMETYPE_AUDIO_MPEG.equalsIgnoreCase(srcMime)) {
                tempAudio = new File(cacheDir, "ve_tmp_" + System.currentTimeMillis() + ".mp3");
                outExt = "mp3";
                try {
                    dumpRawMp3Packets(fd, audioTrackIdx, durationUs, tempAudio, cb);
                    if (tempAudio.exists() && tempAudio.length() > 128) {
                        extractedOk = true;
                    }
                } catch (Throwable ignoredFallback) {
                    //noinspection ResultOfMethodCallIgnored
                    tempAudio.delete();
                    extractedOk = false;
                }
            }

            if (!extractedOk) {
                outExt = "m4a";
                tempAudio = new File(cacheDir, "ve_tmp_" + System.currentTimeMillis() + ".m4a");
                transcodeAudioToM4aAac(fd, audioTrackIdx, durationUs, tempAudio, cb);
            }

            cb.onProgress("saving", "Вшиваем обложку, теги и добавляем в Медиатеку...", 90, null);
            TrackItem savedItem = onlineManager.finalizeLocalExtractedAudio(
                    tempAudio,
                    outExt,
                    title,
                    artist,
                    album,
                    coverDataUrl,
                    durationMs
            );
            tempAudio = null; // finalizeLocalExtractedAudio cleans up workFile

            cb.onProgress(
                    "completed",
                    "Звук извлечён без видео и сохранён в «Медиатеку» (" + outExt.toUpperCase(Locale.US) + ")",
                    100,
                    savedItem.toJson()
            );
        } catch (Throwable t) {
            if (tempAudio != null && tempAudio.exists()) {
                //noinspection ResultOfMethodCallIgnored
                tempAudio.delete();
            }
            cb.onProgress(
                    "error",
                    "Не удалось извлечь звук: " + (t.getMessage() != null ? t.getMessage() : "ошибка кодека"),
                    0,
                    null
            );
        } finally {
            try { probeExtractor.release(); } catch (Throwable ignored) {}
            if (tempAudio != null && tempAudio.exists()) {
                //noinspection ResultOfMethodCallIgnored
                tempAudio.delete();
            }
            cleanTempFiles(ctx);
        }
    }

    private static void muxAudioLosslessM4a(
            FileDescriptor fd,
            int audioTrackIdx,
            long durationUs,
            File outFile,
            ProgressCallback cb
    ) throws IOException {
        MediaExtractor extractor = new MediaExtractor();
        MediaMuxer muxer = null;
        boolean muxerStarted = false;
        try {
            extractor.setDataSource(fd);
            MediaFormat fmt = extractor.getTrackFormat(audioTrackIdx);
            extractor.selectTrack(audioTrackIdx);

            muxer = new MediaMuxer(outFile.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
            int dstTrack = muxer.addTrack(fmt);
            muxer.start();
            muxerStarted = true;

            int maxBuf = fmt.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)
                    ? Math.max(65536, fmt.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE))
                    : 262144;
            ByteBuffer buf = ByteBuffer.allocateDirect(maxBuf);
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();

            long lastPtsUs = 0L;
            int lastReportedPct = 10;
            cb.onProgress("extracting", "Вырезаем чистый звук без перекодирования...", 10, null);

            while (true) {
                info.offset = 0;
                info.size = extractor.readSampleData(buf, 0);
                if (info.size < 0) break;

                long sampleTime = extractor.getSampleTime();
                if (sampleTime < lastPtsUs) {
                    sampleTime = lastPtsUs + 1L;
                }
                lastPtsUs = sampleTime;
                info.presentationTimeUs = sampleTime;
                // Every compressed audio frame (AAC / MP3 / ALAC) is independently random-access seekable;
                // marking all audio samples with BUFFER_FLAG_KEY_FRAME prevents MediaMuxer from writing a
                // restrictive single-entry stss=[1] table that would rewind MediaPlayer.seekTo() to 0:00.
                info.flags = MediaCodec.BUFFER_FLAG_KEY_FRAME;

                muxer.writeSampleData(dstTrack, buf, info);
                extractor.advance();

                if (durationUs > 0L) {
                    int pct = 10 + (int) Math.min(76L, (sampleTime * 76L) / durationUs);
                    if (pct >= lastReportedPct + 4) {
                        lastReportedPct = pct;
                        cb.onProgress("extracting", "Вырезаем чистый звук без потери качества... " + pct + "%", pct, null);
                    }
                }
            }
        } finally {
            if (muxer != null) {
                try {
                    if (muxerStarted) muxer.stop();
                } catch (Throwable ignored) {}
                try {
                    muxer.release();
                } catch (Throwable ignored) {}
            }
            try { extractor.release(); } catch (Throwable ignored) {}
        }
    }

    private static void dumpRawMp3Packets(
            FileDescriptor fd,
            int audioTrackIdx,
            long durationUs,
            File outFile,
            ProgressCallback cb
    ) throws IOException {
        MediaExtractor extractor = new MediaExtractor();
        try (FileOutputStream fos = new FileOutputStream(outFile)) {
            extractor.setDataSource(fd);
            extractor.selectTrack(audioTrackIdx);
            ByteBuffer buf = ByteBuffer.allocate(131072);
            byte[] arr = new byte[131072];
            int lastPct = 10;
            cb.onProgress("extracting", "Извлекаем оригинальную MP3-дорожку...", 10, null);
            while (true) {
                int n = extractor.readSampleData(buf, 0);
                if (n < 0) break;
                buf.position(0);
                buf.get(arr, 0, n);
                fos.write(arr, 0, n);
                long pts = extractor.getSampleTime();
                extractor.advance();
                if (durationUs > 0L && pts > 0L) {
                    int pct = 10 + (int) Math.min(76L, (pts * 76L) / durationUs);
                    if (pct >= lastPct + 4) {
                        lastPct = pct;
                        cb.onProgress("extracting", "Извлекаем оригинальную MP3-дорожку... " + pct + "%", pct, null);
                    }
                }
            }
            fos.flush();
        } finally {
            try { extractor.release(); } catch (Throwable ignored) {}
        }
    }

    private static void transcodeAudioToM4aAac(
            FileDescriptor fd,
            int audioTrackIdx,
            long durationUs,
            File outFile,
            ProgressCallback cb
    ) throws IOException {
        MediaExtractor extractor = new MediaExtractor();
        MediaCodec decoder = null;
        MediaCodec encoder = null;
        MediaMuxer muxer = null;
        boolean muxerStarted = false;

        try {
            extractor.setDataSource(fd);
            MediaFormat inFormat = extractor.getTrackFormat(audioTrackIdx);
            extractor.selectTrack(audioTrackIdx);

            String inMime = inFormat.getString(MediaFormat.KEY_MIME);
            if (inMime == null) throw new IOException("Неизвестный аудиокодек");

            int sampleRate = inFormat.containsKey(MediaFormat.KEY_SAMPLE_RATE)
                    ? inFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE) : 44100;
            int inChannels = inFormat.containsKey(MediaFormat.KEY_CHANNEL_COUNT)
                    ? inFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT) : 2;
            int outChannels = Math.max(1, Math.min(2, inChannels));
            if (outChannels != inChannels && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                inFormat.setInteger(MediaFormat.KEY_AAC_MAX_OUTPUT_CHANNEL_COUNT, 2);
            }

            decoder = MediaCodec.createDecoderByType(inMime);
            decoder.configure(inFormat, null, null, 0);
            decoder.start();

            MediaFormat encFormat = MediaFormat.createAudioFormat(
                    MediaFormat.MIMETYPE_AUDIO_AAC, sampleRate, outChannels
            );
            encFormat.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
            encFormat.setInteger(MediaFormat.KEY_BIT_RATE, 192000);
            encFormat.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 65536);

            encoder = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
            encoder.configure(encFormat, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
            encoder.start();

            muxer = new MediaMuxer(outFile.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
            final int[] muxState = new int[]{-1, 0}; // [0] = muxTrackIdx, [1] = started (0/1)
            final long[] ptsState = new long[]{0L};

            MediaCodec.BufferInfo decInfo = new MediaCodec.BufferInfo();
            MediaCodec.BufferInfo encInfo = new MediaCodec.BufferInfo();
            boolean extractorDone = false;
            boolean decoderDone = false;
            boolean encoderDone = false;
            int lastPct = 10;

            cb.onProgress("extracting", "Конвертация аудиодорожки в M4A AAC...", 10, null);

            while (!encoderDone) {
                if (!extractorDone) {
                    int inBufIdx = decoder.dequeueInputBuffer(5000);
                    if (inBufIdx >= 0) {
                        ByteBuffer inBuf = decoder.getInputBuffer(inBufIdx);
                        if (inBuf != null) {
                            int sz = extractor.readSampleData(inBuf, 0);
                            if (sz < 0) {
                                decoder.queueInputBuffer(inBufIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                                extractorDone = true;
                            } else {
                                long pts = Math.max(0L, extractor.getSampleTime());
                                decoder.queueInputBuffer(inBufIdx, 0, sz, pts, 0);
                                extractor.advance();
                            }
                        }
                    }
                }

                // Drain decoded PCM into AAC encoder
                boolean feedMoreFromDecoder = !decoderDone;
                while (feedMoreFromDecoder) {
                    int decOutIdx = decoder.dequeueOutputBuffer(decInfo, 3000);
                    if (decOutIdx == MediaCodec.INFO_TRY_AGAIN_LATER) {
                        feedMoreFromDecoder = false;
                    } else if (decOutIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                        // PCM output format updated
                    } else if (decOutIdx >= 0) {
                        ByteBuffer pcmBuf = decoder.getOutputBuffer(decOutIdx);
                        boolean isEos = (decInfo.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0;

                        if (pcmBuf != null && decInfo.size > 0) {
                            pcmBuf.position(decInfo.offset);
                            pcmBuf.limit(decInfo.offset + decInfo.size);
                            int remaining = decInfo.size;
                            long basePts = Math.max(0L, decInfo.presentationTimeUs);

                            while (remaining > 0) {
                                int encInIdx = encoder.dequeueInputBuffer(10000);
                                if (encInIdx < 0) {
                                    if (drainEncoderStep(encoder, encInfo, muxer, muxState, ptsState)) {
                                        encoderDone = true;
                                        break;
                                    }
                                    continue;
                                }
                                ByteBuffer encInBuf = encoder.getInputBuffer(encInIdx);
                                if (encInBuf == null) break;
                                int chunk = Math.min(remaining, encInBuf.remaining());
                                int oldLim = pcmBuf.limit();
                                pcmBuf.limit(pcmBuf.position() + chunk);
                                encInBuf.put(pcmBuf);
                                pcmBuf.limit(oldLim);
                                remaining -= chunk;

                                encoder.queueInputBuffer(
                                        encInIdx,
                                        0,
                                        chunk,
                                        basePts,
                                        (isEos && remaining == 0) ? MediaCodec.BUFFER_FLAG_END_OF_STREAM : 0
                                );
                            }
                        } else if (isEos) {
                            int encInIdx = -1;
                            for (int tries = 0; tries < 30 && encInIdx < 0; tries++) {
                                encInIdx = encoder.dequeueInputBuffer(10000);
                                if (encInIdx < 0) {
                                    drainEncoderStep(encoder, encInfo, muxer, muxState, ptsState);
                                }
                            }
                            if (encInIdx >= 0) {
                                encoder.queueInputBuffer(encInIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                            }
                        }

                        decoder.releaseOutputBuffer(decOutIdx, false);
                        if (isEos) {
                            decoderDone = true;
                            feedMoreFromDecoder = false;
                        }
                    }
                }

                // Drain AAC encoder into MediaMuxer
                if (drainEncoderStep(encoder, encInfo, muxer, muxState, ptsState)) {
                    encoderDone = true;
                }
                muxerStarted = (muxState[1] == 1);
                if (durationUs > 0L && ptsState[0] > 0L) {
                    int pct = 10 + (int) Math.min(76L, (ptsState[0] * 76L) / durationUs);
                    if (pct >= lastPct + 4) {
                        lastPct = pct;
                        cb.onProgress("extracting", "Конвертация звука в M4A AAC... " + pct + "%", pct, null);
                    }
                }
            }
            muxerStarted = (muxState[1] == 1);
        } finally {
            if (decoder != null) {
                try { decoder.stop(); } catch (Throwable ignored) {}
                try { decoder.release(); } catch (Throwable ignored) {}
            }
            if (encoder != null) {
                try { encoder.stop(); } catch (Throwable ignored) {}
                try { encoder.release(); } catch (Throwable ignored) {}
            }
            if (muxer != null) {
                try { if (muxerStarted) muxer.stop(); } catch (Throwable ignored) {}
                try { muxer.release(); } catch (Throwable ignored) {}
            }
            try { extractor.release(); } catch (Throwable ignored) {}
        }
    }

    private static boolean drainEncoderStep(
            MediaCodec encoder,
            MediaCodec.BufferInfo encInfo,
            MediaMuxer muxer,
            int[] muxState,
            long[] ptsState
    ) {
        while (true) {
            int encOutIdx = encoder.dequeueOutputBuffer(encInfo, 3000);
            if (encOutIdx == MediaCodec.INFO_TRY_AGAIN_LATER) {
                return false;
            } else if (encOutIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                if (muxState[1] == 0) {
                    muxState[0] = muxer.addTrack(encoder.getOutputFormat());
                    muxer.start();
                    muxState[1] = 1;
                }
            } else if (encOutIdx >= 0) {
                ByteBuffer encoded = encoder.getOutputBuffer(encOutIdx);
                if ((encInfo.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) {
                    encInfo.size = 0;
                }
                if (encoded != null && encInfo.size > 0 && muxState[1] == 1 && muxState[0] >= 0) {
                    if (encInfo.presentationTimeUs < ptsState[0]) {
                        encInfo.presentationTimeUs = ptsState[0] + 1L;
                    }
                    ptsState[0] = encInfo.presentationTimeUs;
                    encInfo.flags |= MediaCodec.BUFFER_FLAG_KEY_FRAME;
                    encoded.position(encInfo.offset);
                    encoded.limit(encInfo.offset + encInfo.size);
                    muxer.writeSampleData(muxState[0], encoded, encInfo);
                }
                encoder.releaseOutputBuffer(encOutIdx, false);
                if ((encInfo.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
                    return true;
                }
            }
        }
    }

    private static String decodeScaledFrameDataUrl(
            MediaMetadataRetriever retriever,
            long timeMs,
            boolean exactFrame,
            int maxDim,
            int jpegQuality
    ) {
        long timeUs = Math.max(0L, timeMs) * 1000L;
        int primaryOption = exactFrame
                ? MediaMetadataRetriever.OPTION_CLOSEST
                : MediaMetadataRetriever.OPTION_CLOSEST_SYNC;
        Bitmap bmp = null;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                bmp = retriever.getScaledFrameAtTime(timeUs, primaryOption, maxDim, maxDim);
            }
            if (bmp == null) {
                bmp = retriever.getFrameAtTime(timeUs, primaryOption);
            }
            if (bmp == null && exactFrame) {
                bmp = retriever.getFrameAtTime(timeUs, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
            }
            if (bmp == null) return null;

            Bitmap work = bmp;
            int w = bmp.getWidth();
            int h = bmp.getHeight();
            if (w > maxDim || h > maxDim) {
                float scale = Math.min((float) maxDim / w, (float) maxDim / h);
                work = Bitmap.createScaledBitmap(
                        bmp,
                        Math.max(1, Math.round(w * scale)),
                        Math.max(1, Math.round(h * scale)),
                        true
                );
            }
            ByteArrayOutputStream bos = new ByteArrayOutputStream(48 * 1024);
            work.compress(Bitmap.CompressFormat.JPEG, jpegQuality, bos);
            if (work != bmp) work.recycle();
            bmp.recycle();
            String b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
            return "data:image/jpeg;base64," + b64;
        } catch (Throwable t) {
            if (bmp != null) {
                try { bmp.recycle(); } catch (Throwable ignored) {}
            }
            return null;
        }
    }

    private static boolean isEnglishLocale(Context ctx) {
        if (ctx == null) return false;
        try {
            return "en".equalsIgnoreCase(
                    ctx.getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, Context.MODE_PRIVATE)
                            .getString("app_lang", "ru")
            );
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static String describeAudioFormat(String mime, int sampleRate, int channels, boolean isEn) {
        String codec = isEn ? "Audio" : "Аудио";
        if (mime != null) {
            String m = mime.toLowerCase(Locale.US);
            if (m.contains("mp4a") || m.contains("aac")) codec = "AAC";
            else if (m.contains("opus")) codec = "Opus";
            else if (m.contains("vorbis")) codec = "Vorbis";
            else if (m.contains("mpeg") || m.contains("mp3")) codec = "MP3";
            else if (m.contains("flac")) codec = "FLAC";
            else if (m.contains("alac")) codec = "ALAC";
            else if (m.contains("raw")) codec = "PCM";
        }
        String unit = isEn ? " kHz" : " кГц";
        String khz = (sampleRate % 1000 == 0)
                ? (sampleRate / 1000) + unit
                : String.format(Locale.US, "%.1f%s", sampleRate / 1000.0, unit);
        String ch = channels >= 2 ? (isEn ? "Stereo" : "Стерео") : (isEn ? "Mono" : "Моно");
        return codec + " • " + khz + " • " + ch;
    }

    private static String stripExtension(String fileName, boolean isEn) {
        if (fileName == null) return isEn ? "Audio from video" : "Аудио из видео";
        int dot = fileName.lastIndexOf('.');
        String s = (dot > 0) ? fileName.substring(0, dot).trim() : fileName.trim();
        if (s.equalsIgnoreCase("Аудио из видео") || s.equalsIgnoreCase("Audio from video")) {
            return isEn ? "Audio from video" : "Аудио из видео";
        }
        return s;
    }

    private static int parseSafeInt(String s) {
        if (s == null) return 0;
        try {
            return Integer.parseInt(s.trim());
        } catch (Exception e) {
            return 0;
        }
    }

    private static String formatClockMs(long ms) {
        long totalSec = Math.max(0L, ms / 1000L);
        long h = totalSec / 3600L;
        long m = (totalSec % 3600L) / 60L;
        long s = totalSec % 60L;
        if (h > 0L) {
            return String.format(Locale.US, "%d:%02d:%02d", h, m, s);
        }
        return String.format(Locale.US, "%d:%02d", m, s);
    }
}
