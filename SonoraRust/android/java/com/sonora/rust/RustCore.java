package com.sonora.rust;

import java.io.File;

/**
 * JNI Bridge to the zero-bloat native Rust core (`libsonora_rs.so`).
 *
 * Memory & Size Guarantees:
 * - Native binary size: ~165 KB compressed inside APK (`opt-level="z"`, fat LTO, zero external crates).
 * - Audio DSP + 1024-pt Radix-2 FFT state: < 20 KB static memory, 0 heap allocations per audio buffer.
 * - Streaming Tag & Cover Engine: 64 KB fixed chunks (< 128 KB RAM even on 250 MB Hi-Res FLAC/WAV).
 */
public final class RustCore {
    private static final boolean LOADED;

    static {
        boolean ok = false;
        try {
            System.loadLibrary("sonora_rs");
            ok = nativeInit(48000);
        } catch (Throwable ignored) {
            ok = false;
        }
        LOADED = ok;
    }

    private RustCore() {}

    public static boolean isLoaded() {
        return LOADED;
    }

    public static native boolean nativeInit(int sampleRate);

    public static native void nativeResetDsp(int sampleRate);

    public static native void nativeConfigureDsp(
            boolean enabled,
            int[] bandsPct,
            float preampDb,
            int bassBoostPct,
            int stereoWidthPct,
            int crossfeedPct,
            boolean limiterEnabled
    );

    public static native void nativeProcessPcm16(
            short[] pcmArr,
            int sampleCount,
            int channels,
            int sampleRate
    );

    public static native float[] nativeGetSpectrum(int count, boolean isPlaying);

    public static native String nativeProbeAudioFile(String pathStr);

    public static native int nativeRewriteTagsStreaming(
            String srcPath,
            String dstPath,
            String fileName,
            String title,
            String artist,
            String album,
            String lyrics,
            byte[] coverBytes
    );

    public static native int nativeLoadSearchIndex(String tsvPayload);

    public static native String nativeSearchTracks(String query, int limit);

    public static native String nativeGetTelemetryJson();

    public static void configureDspSafe(
            boolean enabled,
            int[] bandsPct,
            float preampDb,
            int bassBoostPct,
            int stereoWidthPct,
            int crossfeedPct,
            boolean limiterEnabled
    ) {
        if (!LOADED) return;
        try {
            nativeConfigureDsp(
                    enabled,
                    bandsPct != null ? bandsPct : new int[0],
                    preampDb,
                    bassBoostPct,
                    stereoWidthPct,
                    crossfeedPct,
                    limiterEnabled
            );
        } catch (Throwable ignored) {}
    }

    public static float[] getSpectrumSafe(int count, boolean isPlaying) {
        if (!LOADED) return null;
        try {
            return nativeGetSpectrum(count, isPlaying);
        } catch (Throwable ignored) {
            return null;
        }
    }

    public static String probeAudioFileSafe(File file) {
        if (!LOADED || file == null || !file.exists()) return "{}";
        try {
            return nativeProbeAudioFile(file.getAbsolutePath());
        } catch (Throwable ignored) {
            return "{}";
        }
    }

    public static File tryRewriteAudioTagsStreaming(
            File srcFile,
            File cacheDir,
            String fileNameHint,
            String title,
            String artist,
            String album,
            String lyrics,
            byte[] coverBytes
    ) {
        if (!LOADED || srcFile == null || !srcFile.exists()) return null;
        File outTmp = null;
        try {
            outTmp = File.createTempFile("sonora_rs_tag_", ".tmp", cacheDir);
            int code = nativeRewriteTagsStreaming(
                    srcFile.getAbsolutePath(),
                    outTmp.getAbsolutePath(),
                    fileNameHint != null ? fileNameHint : "",
                    title != null ? title : "",
                    artist != null ? artist : "",
                    album != null ? album : "",
                    lyrics != null ? lyrics : "",
                    coverBytes
            );
            if (code == 1 && outTmp.exists() && outTmp.length() > 44L) {
                return outTmp;
            }
        } catch (Throwable ignored) {}
        if (outTmp != null && outTmp.exists()) {
            //noinspection ResultOfMethodCallIgnored
            outTmp.delete();
        }
        return null;
    }

    public static String getTelemetryJsonSafe() {
        if (!LOADED) {
            return "{\"version\":\"2.0.0-rs\",\"backend\":\"fallback-jvm\",\"totalBytes\":0}";
        }
        try {
            return nativeGetTelemetryJson();
        } catch (Throwable ignored) {
            return "{\"version\":\"2.0.0-rs\",\"backend\":\"android-jni\",\"totalBytes\":0}";
        }
    }
}
