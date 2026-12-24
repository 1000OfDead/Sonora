package com.sonora.rust;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaPlayer;
import android.media.PlaybackParams;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.os.PowerManager;
import android.system.Os;
import android.system.OsConstants;

import java.io.FileDescriptor;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Low-RAM Streaming PCM Player powered by Native Rust Studio DSP (`libsonora_rs.so`).
 *
 * Key guarantees:
 * 1. Synchronously duplicates incoming FileDescriptors via `ParcelFileDescriptor.dup(fd)` inside
 *    `setDataSource(...)` (matching native Android `MediaPlayer` semantics when callers close their
 *    `ParcelFileDescriptor`/`AssetFileDescriptor`/`FileInputStream` immediately after `setDataSource`).
 * 2. Supports both compressed codecs (`MP3`, `FLAC`, `AAC`/`M4A`, `Ogg`/`Opus`) via `MediaCodec`
 *    AND uncompressed `"audio/raw"` (`WAV`) directly from `MediaExtractor`, handling 8-bit, 16-bit,
 *    24-bit packed, 32-bit int, and 32-bit float PCM in a single reusable `short[8192]` buffer.
 * 3. Pre-rolls the first PCM frame before firing `onPrepared`, seamlessly falling back to Android
 *    `MediaPlayer` if any vendor codec/container rejects extraction.
 */
public class HybridRustPlayer {

    private static final int ENCODING_PCM_24BIT_PACKED_COMPAT = 21;
    private static final int ENCODING_PCM_32BIT_COMPAT = 22;

    public interface OnPreparedListener {
        void onPrepared(HybridRustPlayer mp);
    }

    public interface OnCompletionListener {
        void onCompletion(HybridRustPlayer mp);
    }

    public interface OnSeekCompleteListener {
        void onSeekComplete(HybridRustPlayer mp);
    }

    public interface OnErrorListener {
        boolean onError(HybridRustPlayer mp, int what, int extra);
    }

    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private Context wakeContext;
    private int wakeModeFlags = 0;
    private PowerManager.WakeLock wakeLock;
    private AudioAttributes audioAttributes = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build();
    private int audioSessionId = AudioManager.AUDIO_SESSION_ID_GENERATE;

    private OnPreparedListener onPreparedListener;
    private OnCompletionListener onCompletionListener;
    private OnSeekCompleteListener onSeekCompleteListener;
    private OnErrorListener onErrorListener;

    // Duplicated FD + optional fallback Context/Uri owned for the lifetime of this player instance
    private int sourceKind = 0; // 1=fd, 2=fd+offset+len, 3=context+uri
    private ParcelFileDescriptor ownedPfd;
    private FileDescriptor srcFd;
    private long srcOffset = 0L;
    private long srcLength = -1L;
    private Context srcContext;
    private Uri srcUri;

    // Fallback MediaPlayer when RustCore isn't loaded or exotic stream isn't extractable
    private MediaPlayer fallbackMp;
    private volatile boolean usingFallback = false;

    // Rust Streaming PCM state
    private Thread decodeThread;
    private final Object playLock = new Object();
    private final AtomicBoolean stopRequested = new AtomicBoolean(false);
    private final AtomicBoolean playing = new AtomicBoolean(false);
    private final AtomicBoolean prepared = new AtomicBoolean(false);
    private final AtomicLong pendingSeekUs = new AtomicLong(-1L);
    private volatile long currentPosUs = 0L;
    private volatile long durationUs = 0L;
    private volatile float volLeft = 1.0f;
    private volatile float volRight = 1.0f;
    private volatile float speed = 1.0f;
    private volatile boolean customSpeedApplied = false;
    private volatile AudioTrack audioTrack;

    public void setWakeMode(Context context, int mode) {
        this.wakeContext = context != null ? context.getApplicationContext() : null;
        this.wakeModeFlags = mode;
    }

    public void setAudioAttributes(AudioAttributes attributes) {
        if (attributes != null) {
            this.audioAttributes = attributes;
        }
    }

    public void setAudioSessionId(int sessionId) {
        if (sessionId > 0) {
            this.audioSessionId = sessionId;
        }
    }

    public int getAudioSessionId() {
        if (usingFallback && fallbackMp != null) {
            try {
                return fallbackMp.getAudioSessionId();
            } catch (Throwable ignored) {}
        }
        AudioTrack at = this.audioTrack;
        if (at != null) {
            try {
                return at.getAudioSessionId();
            } catch (Throwable ignored) {}
        }
        return audioSessionId > 0 ? audioSessionId : 0;
    }

    public void setFallbackUri(Context context, Uri uri) {
        if (context != null) {
            this.srcContext = context.getApplicationContext();
        }
        if (uri != null) {
            this.srcUri = uri;
        }
    }

    public void setDataSource(FileDescriptor fd) throws IOException {
        closeOwnedFd();
        if (fd != null) {
            this.ownedPfd = ParcelFileDescriptor.dup(fd);
            this.srcFd = this.ownedPfd.getFileDescriptor();
            this.srcOffset = 0L;
            this.srcLength = -1L;
            this.sourceKind = 1;
        }
    }

    public void setDataSource(FileDescriptor fd, long offset, long length) throws IOException {
        closeOwnedFd();
        if (fd != null) {
            this.ownedPfd = ParcelFileDescriptor.dup(fd);
            this.srcFd = this.ownedPfd.getFileDescriptor();
            this.srcOffset = Math.max(0L, offset);
            this.srcLength = length;
            this.sourceKind = 2;
        }
    }

    public void setDataSource(Context context, Uri uri) {
        closeOwnedFd();
        this.sourceKind = 3;
        this.srcContext = context != null ? context.getApplicationContext() : null;
        this.srcUri = uri;
    }

    private void closeOwnedFd() {
        srcFd = null;
        if (ownedPfd != null) {
            try {
                ownedPfd.close();
            } catch (Throwable ignored) {}
            ownedPfd = null;
        }
    }

    private void rewindOwnedFd() {
        FileDescriptor fd = ownedPfd != null ? ownedPfd.getFileDescriptor() : srcFd;
        if (fd != null && (sourceKind == 1 || sourceKind == 2)) {
            try {
                Os.lseek(fd, srcOffset, OsConstants.SEEK_SET);
            } catch (Throwable ignored) {}
        }
    }

    public void setOnPreparedListener(OnPreparedListener l) {
        this.onPreparedListener = l;
    }

    public void setOnCompletionListener(OnCompletionListener l) {
        this.onCompletionListener = l;
    }

    public void setOnSeekCompleteListener(OnSeekCompleteListener l) {
        this.onSeekCompleteListener = l;
    }

    public void setOnErrorListener(OnErrorListener l) {
        this.onErrorListener = l;
    }

    public boolean isUsingRustEngine() {
        return RustCore.isLoaded() && !usingFallback;
    }

    public void prepareAsync() {
        if (!RustCore.isLoaded()) {
            startFallbackMediaPlayer();
            return;
        }
        stopDecodeThread();
        stopRequested.set(false);
        playing.set(false);
        prepared.set(false);
        pendingSeekUs.set(-1L);
        currentPosUs = 0L;
        durationUs = 0L;
        usingFallback = false;

        decodeThread = new Thread(this::runRustDecodeLoop, "SonoraRust-PCM");
        decodeThread.setPriority(Thread.MAX_PRIORITY - 1);
        decodeThread.start();
    }

    private void configureExtractorSource(MediaExtractor extractor) throws Exception {
        rewindOwnedFd();
        FileDescriptor activeFd = ownedPfd != null ? ownedPfd.getFileDescriptor() : srcFd;
        if (sourceKind == 1 && activeFd != null && activeFd.valid()) {
            extractor.setDataSource(activeFd);
            return;
        }
        if (sourceKind == 2 && activeFd != null && activeFd.valid()) {
            if (srcLength >= 0L) {
                extractor.setDataSource(activeFd, srcOffset, srcLength);
            } else {
                extractor.setDataSource(activeFd);
            }
            return;
        }
        if (srcContext != null && srcUri != null) {
            extractor.setDataSource(srcContext, srcUri, null);
            return;
        }
        throw new IllegalStateException("No valid audio data source");
    }

    private void startFallbackMediaPlayer() {
        usingFallback = true;
        try {
            if (fallbackMp != null) {
                try { fallbackMp.release(); } catch (Throwable ignored) {}
            }
            fallbackMp = new MediaPlayer();
            if (wakeContext != null && wakeModeFlags != 0) {
                fallbackMp.setWakeMode(wakeContext, wakeModeFlags);
            }
            fallbackMp.setAudioAttributes(audioAttributes);
            if (audioSessionId > 0) {
                try {
                    fallbackMp.setAudioSessionId(audioSessionId);
                } catch (Throwable ignored) {}
            }

            rewindOwnedFd();
            FileDescriptor activeFd = ownedPfd != null ? ownedPfd.getFileDescriptor() : srcFd;
            boolean fdConfigured = false;
            if (sourceKind == 1 && activeFd != null && activeFd.valid()) {
                try {
                    fallbackMp.setDataSource(activeFd);
                    fdConfigured = true;
                } catch (Throwable ignored) {}
            } else if (sourceKind == 2 && activeFd != null && activeFd.valid()) {
                try {
                    if (srcLength >= 0L) {
                        fallbackMp.setDataSource(activeFd, srcOffset, srcLength);
                    } else {
                        fallbackMp.setDataSource(activeFd);
                    }
                    fdConfigured = true;
                } catch (Throwable ignored) {}
            }
            if (!fdConfigured && srcContext != null && srcUri != null) {
                fallbackMp.setDataSource(srcContext, srcUri);
                fdConfigured = true;
            }
            if (!fdConfigured) {
                throw new IllegalStateException("Fallback MediaPlayer could not configure data source");
            }

            fallbackMp.setOnPreparedListener(mp -> {
                prepared.set(true);
                if (onPreparedListener != null) onPreparedListener.onPrepared(HybridRustPlayer.this);
            });
            fallbackMp.setOnCompletionListener(mp -> {
                if (onCompletionListener != null) onCompletionListener.onCompletion(HybridRustPlayer.this);
            });
            fallbackMp.setOnSeekCompleteListener(mp -> {
                if (onSeekCompleteListener != null) onSeekCompleteListener.onSeekComplete(HybridRustPlayer.this);
            });
            fallbackMp.setOnErrorListener((mp, w, ex) ->
                    onErrorListener != null && onErrorListener.onError(HybridRustPlayer.this, w, ex));
            fallbackMp.prepareAsync();
        } catch (Throwable err) {
            mainHandler.post(() -> {
                if (onErrorListener != null) {
                    onErrorListener.onError(HybridRustPlayer.this, 1, -1);
                }
            });
        }
    }

    private void runRustDecodeLoop() {
        MediaExtractor extractor = null;
        MediaCodec codec = null;
        AudioTrack track = null;
        try {
            extractor = new MediaExtractor();
            configureExtractorSource(extractor);

            int audioTrackIdx = -1;
            MediaFormat selectedFormat = null;
            String selectedMime = null;
            int trackCount = extractor.getTrackCount();
            for (int i = 0; i < trackCount; i++) {
                MediaFormat fmt = extractor.getTrackFormat(i);
                String mime = fmt.getString(MediaFormat.KEY_MIME);
                if (mime != null && mime.startsWith("audio/")) {
                    audioTrackIdx = i;
                    selectedFormat = fmt;
                    selectedMime = mime;
                    break;
                }
            }

            if (audioTrackIdx < 0 || selectedFormat == null || selectedMime == null) {
                throw new IllegalStateException("No audio track found");
            }

            extractor.selectTrack(audioTrackIdx);
            if (selectedFormat.containsKey(MediaFormat.KEY_DURATION)) {
                durationUs = Math.max(0L, selectedFormat.getLong(MediaFormat.KEY_DURATION));
            }
            int curSampleRate = selectedFormat.containsKey(MediaFormat.KEY_SAMPLE_RATE)
                    ? selectedFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                    : 44100;
            int rawChannels = selectedFormat.containsKey(MediaFormat.KEY_CHANNEL_COUNT)
                    ? Math.max(1, selectedFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT))
                    : 2;
            int curChannels = Math.max(1, Math.min(2, rawChannels));
            int outPcmEncoding = AudioFormat.ENCODING_PCM_16BIT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N
                    && selectedFormat.containsKey(MediaFormat.KEY_PCM_ENCODING)) {
                outPcmEncoding = selectedFormat.getInteger(MediaFormat.KEY_PCM_ENCODING);
            }

            final boolean isRawPcm = "audio/raw".equalsIgnoreCase(selectedMime);
            ByteBuffer rawReadBuf = isRawPcm ? ByteBuffer.allocateDirect(16384) : null;

            // Reusable fixed-size 8192-short PCM buffer (ZERO per-frame heap allocations!)
            short[] pcmShortBuf = new short[8192];
            int prerollSamples = 0;
            boolean inputEos = false;
            boolean outputEos = false;
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();

            if (!isRawPcm) {
                codec = MediaCodec.createDecoderByType(selectedMime);
                boolean configured = false;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    try {
                        MediaFormat reqFmt = extractor.getTrackFormat(audioTrackIdx);
                        reqFmt.setInteger(MediaFormat.KEY_PCM_ENCODING, AudioFormat.ENCODING_PCM_16BIT);
                        codec.configure(reqFmt, null, null, 0);
                        configured = true;
                    } catch (Throwable ignored) {
                        try { codec.release(); } catch (Throwable ignored2) {}
                        codec = MediaCodec.createDecoderByType(selectedMime);
                    }
                }
                if (!configured) {
                    MediaFormat cleanFmt = extractor.getTrackFormat(audioTrackIdx);
                    codec.configure(cleanFmt, null, null, 0);
                }
                codec.start();

                // Pre-roll up to 1st decoded PCM frame so output sampleRate/channels/encoding are known
                // and any broken codec fails BEFORE prepared=true (triggering seamless MediaPlayer fallback!)
                int prerollSteps = 0;
                while (!stopRequested.get() && prerollSamples == 0 && !outputEos && prerollSteps < 120) {
                    prerollSteps++;
                    if (!inputEos) {
                        int inIdx = codec.dequeueInputBuffer(10_000L);
                        if (inIdx >= 0) {
                            ByteBuffer inBuf = codec.getInputBuffer(inIdx);
                            if (inBuf != null) {
                                inBuf.clear();
                                int readBytes = extractor.readSampleData(inBuf, 0);
                                if (readBytes < 0) {
                                    codec.queueInputBuffer(inIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                                    inputEos = true;
                                } else {
                                    long ptsUs = Math.max(0L, extractor.getSampleTime());
                                    codec.queueInputBuffer(inIdx, 0, readBytes, ptsUs, 0);
                                    extractor.advance();
                                }
                            }
                        }
                    }

                    int outIdx = codec.dequeueOutputBuffer(info, 10_000L);
                    if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                        MediaFormat newFmt = codec.getOutputFormat();
                        if (newFmt.containsKey(MediaFormat.KEY_SAMPLE_RATE)) {
                            curSampleRate = newFmt.getInteger(MediaFormat.KEY_SAMPLE_RATE);
                        }
                        if (newFmt.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
                            rawChannels = Math.max(1, newFmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT));
                            curChannels = Math.max(1, Math.min(2, rawChannels));
                        }
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N
                                && newFmt.containsKey(MediaFormat.KEY_PCM_ENCODING)) {
                            outPcmEncoding = newFmt.getInteger(MediaFormat.KEY_PCM_ENCODING);
                        }
                    } else if (outIdx >= 0) {
                        ByteBuffer outBuf = codec.getOutputBuffer(outIdx);
                        if (outBuf != null && info.size > 0) {
                            outBuf.position(info.offset);
                            outBuf.limit(info.offset + info.size);
                            outBuf.order(ByteOrder.LITTLE_ENDIAN);
                            prerollSamples = extractPcm16IntoReusableBuffer(
                                    outBuf, info.size, outPcmEncoding, rawChannels, curChannels, pcmShortBuf);
                            currentPosUs = Math.max(0L, info.presentationTimeUs);
                        }
                        codec.releaseOutputBuffer(outIdx, false);
                        if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
                            outputEos = true;
                        }
                    }
                }
            }

            track = createAudioTrack(curSampleRate, curChannels);
            this.audioTrack = track;
            this.audioSessionId = track.getAudioSessionId();
            applyVolumeAndSpeedToTrack(track);
            RustCore.nativeResetDsp(curSampleRate);

            prepared.set(true);
            mainHandler.post(() -> {
                if (!stopRequested.get() && onPreparedListener != null) {
                    onPreparedListener.onPrepared(HybridRustPlayer.this);
                }
            });

            boolean completionNotified = false;

            while (!stopRequested.get()) {
                // 1. Handle pause cleanly without busy-waiting
                if (!playing.get() && pendingSeekUs.get() < 0L) {
                    if (track.getPlayState() == AudioTrack.PLAYSTATE_PLAYING) {
                        try { track.pause(); } catch (Throwable ignored) {}
                    }
                    releaseWakeLock();
                    synchronized (playLock) {
                        if (!stopRequested.get() && !playing.get() && pendingSeekUs.get() < 0L) {
                            playLock.wait(250L);
                        }
                    }
                    continue;
                }

                // 2. Handle sample-accurate seek request
                long seekTargetUs = pendingSeekUs.getAndSet(-1L);
                if (seekTargetUs >= 0L) {
                    prerollSamples = 0;
                    extractor.seekTo(seekTargetUs, MediaExtractor.SEEK_TO_CLOSEST_SYNC);
                    if (codec != null) {
                        codec.flush();
                    }
                    try {
                        track.pause();
                        track.flush();
                        if (playing.get()) {
                            track.play();
                        }
                    } catch (Throwable ignored) {}
                    RustCore.nativeResetDsp(curSampleRate);
                    currentPosUs = seekTargetUs;
                    inputEos = false;
                    outputEos = false;
                    completionNotified = false;
                    mainHandler.post(() -> {
                        if (!stopRequested.get() && onSeekCompleteListener != null) {
                            onSeekCompleteListener.onSeekComplete(HybridRustPlayer.this);
                        }
                    });
                }

                if (playing.get() && track.getPlayState() != AudioTrack.PLAYSTATE_PLAYING) {
                    acquireWakeLock();
                    applyVolumeAndSpeedToTrack(track);
                    try { track.play(); } catch (Throwable ignored) {}
                }

                // 3. Flush pre-rolled first PCM frame if present
                if (prerollSamples > 0 && playing.get()) {
                    RustCore.nativeProcessPcm16(pcmShortBuf, prerollSamples, curChannels, curSampleRate);
                    writeSamplesToTrack(track, pcmShortBuf, prerollSamples);
                    prerollSamples = 0;
                    continue;
                }

                // 4A. Uncompressed WAV / raw PCM path
                if (isRawPcm && rawReadBuf != null) {
                    if (!outputEos) {
                        rawReadBuf.clear();
                        int readBytes = extractor.readSampleData(rawReadBuf, 0);
                        if (readBytes < 0) {
                            outputEos = true;
                        } else {
                            long ptsUs = extractor.getSampleTime();
                            if (ptsUs >= 0L) currentPosUs = ptsUs;
                            rawReadBuf.position(0);
                            rawReadBuf.limit(readBytes);
                            rawReadBuf.order(ByteOrder.LITTLE_ENDIAN);
                            int shortCount = extractPcm16IntoReusableBuffer(
                                    rawReadBuf, readBytes, outPcmEncoding, rawChannels, curChannels, pcmShortBuf);
                            if (shortCount > 0) {
                                RustCore.nativeProcessPcm16(pcmShortBuf, shortCount, curChannels, curSampleRate);
                                writeSamplesToTrack(track, pcmShortBuf, shortCount);
                            }
                            extractor.advance();
                        }
                    }
                } else if (codec != null) {
                    // 4B. Compressed MediaCodec path (MP3, FLAC, M4A/AAC, Ogg/Opus)
                    if (!inputEos) {
                        int inIdx = codec.dequeueInputBuffer(8000L);
                        if (inIdx >= 0) {
                            ByteBuffer inBuf = codec.getInputBuffer(inIdx);
                            if (inBuf != null) {
                                inBuf.clear();
                                int readBytes = extractor.readSampleData(inBuf, 0);
                                if (readBytes < 0) {
                                    codec.queueInputBuffer(inIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                                    inputEos = true;
                                } else {
                                    long ptsUs = Math.max(0L, extractor.getSampleTime());
                                    codec.queueInputBuffer(inIdx, 0, readBytes, ptsUs, 0);
                                    extractor.advance();
                                }
                            }
                        }
                    }

                    int outIdx = codec.dequeueOutputBuffer(info, 8000L);
                    if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                        MediaFormat newFmt = codec.getOutputFormat();
                        int newSr = newFmt.containsKey(MediaFormat.KEY_SAMPLE_RATE)
                                ? newFmt.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                                : curSampleRate;
                        int newRawCh = newFmt.containsKey(MediaFormat.KEY_CHANNEL_COUNT)
                                ? Math.max(1, newFmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT))
                                : rawChannels;
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N
                                && newFmt.containsKey(MediaFormat.KEY_PCM_ENCODING)) {
                            outPcmEncoding = newFmt.getInteger(MediaFormat.KEY_PCM_ENCODING);
                        }
                        rawChannels = newRawCh;
                        int clampedCh = Math.max(1, Math.min(2, newRawCh));
                        if (newSr != curSampleRate || clampedCh != curChannels) {
                            curSampleRate = newSr;
                            curChannels = clampedCh;
                            try {
                                track.stop();
                                track.release();
                            } catch (Throwable ignored) {}
                            track = createAudioTrack(curSampleRate, curChannels);
                            this.audioTrack = track;
                            applyVolumeAndSpeedToTrack(track);
                            if (playing.get()) {
                                track.play();
                            }
                        }
                    } else if (outIdx >= 0) {
                        ByteBuffer outBuf = codec.getOutputBuffer(outIdx);
                        if (outBuf != null && info.size > 0) {
                            outBuf.position(info.offset);
                            outBuf.limit(info.offset + info.size);
                            outBuf.order(ByteOrder.LITTLE_ENDIAN);
                            int shortCount = extractPcm16IntoReusableBuffer(
                                    outBuf, info.size, outPcmEncoding, rawChannels, curChannels, pcmShortBuf);
                            if (shortCount > 0) {
                                currentPosUs = Math.max(0L, info.presentationTimeUs);
                                RustCore.nativeProcessPcm16(pcmShortBuf, shortCount, curChannels, curSampleRate);
                                writeSamplesToTrack(track, pcmShortBuf, shortCount);
                            }
                        }
                        codec.releaseOutputBuffer(outIdx, false);
                        if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
                            outputEos = true;
                        }
                    }
                }

                // 5. Handle end-of-stream cleanly (fires onCompletion strictly once)
                if (outputEos) {
                    playing.set(false);
                    releaseWakeLock();
                    if (!completionNotified && !stopRequested.get()) {
                        completionNotified = true;
                        try { track.stop(); } catch (Throwable ignored) {}
                        mainHandler.post(() -> {
                            if (!stopRequested.get() && onCompletionListener != null) {
                                onCompletionListener.onCompletion(HybridRustPlayer.this);
                            }
                        });
                    }
                    synchronized (playLock) {
                        if (!stopRequested.get() && !playing.get() && pendingSeekUs.get() < 0L) {
                            playLock.wait(500L);
                        }
                    }
                }
            }
        } catch (Throwable decodeErr) {
            if (!stopRequested.get() && !prepared.get()) {
                mainHandler.post(() -> {
                    if (!stopRequested.get()) {
                        startFallbackMediaPlayer();
                    }
                });
            } else if (!stopRequested.get()) {
                mainHandler.post(() -> {
                    if (onErrorListener != null) {
                        onErrorListener.onError(HybridRustPlayer.this, 1, -1010);
                    }
                });
            }
        } finally {
            releaseWakeLock();
            if (track != null) {
                try { track.stop(); } catch (Throwable ignored) {}
                try { track.release(); } catch (Throwable ignored) {}
            }
            this.audioTrack = null;
            if (codec != null) {
                try { codec.stop(); } catch (Throwable ignored) {}
                try { codec.release(); } catch (Throwable ignored) {}
            }
            if (extractor != null) {
                try { extractor.release(); } catch (Throwable ignored) {}
            }
        }
    }

    private void writeSamplesToTrack(AudioTrack track, short[] pcmShortBuf, int shortCount) {
        int written = 0;
        while (written < shortCount && !stopRequested.get() && pendingSeekUs.get() < 0L) {
            if (!playing.get()) break;
            int w = track.write(pcmShortBuf, written, shortCount - written, AudioTrack.WRITE_BLOCKING);
            if (w <= 0) break;
            written += w;
        }
    }

    private AudioTrack createAudioTrack(int sampleRate, int channels) {
        int safeSr = Math.max(8000, Math.min(192000, sampleRate));
        int chMask = channels == 1 ? AudioFormat.CHANNEL_OUT_MONO : AudioFormat.CHANNEL_OUT_STEREO;
        int minBuf = AudioTrack.getMinBufferSize(safeSr, chMask, AudioFormat.ENCODING_PCM_16BIT);
        int bufBytes = minBuf > 0 ? Math.max(minBuf * 2, 16384) : 32768;
        AudioFormat fmt = new AudioFormat.Builder()
                .setSampleRate(safeSr)
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setChannelMask(chMask)
                .build();
        try {
            AudioTrack.Builder builder = new AudioTrack.Builder()
                    .setAudioAttributes(audioAttributes)
                    .setAudioFormat(fmt)
                    .setBufferSizeInBytes(bufBytes)
                    .setTransferMode(AudioTrack.MODE_STREAM);
            if (audioSessionId > 0) {
                builder.setSessionId(audioSessionId);
            }
            return builder.build();
        } catch (Throwable firstErr) {
            return new AudioTrack.Builder()
                    .setAudioAttributes(audioAttributes)
                    .setAudioFormat(fmt)
                    .setBufferSizeInBytes(bufBytes)
                    .setTransferMode(AudioTrack.MODE_STREAM)
                    .build();
        }
    }

    private static int extractPcm16IntoReusableBuffer(
            ByteBuffer src,
            int byteSize,
            int pcmEncoding,
            int rawChannels,
            int outChannels,
            short[] dst
    ) {
        int maxOut = dst.length;
        if (rawChannels <= 0) rawChannels = 1;

        if (pcmEncoding == AudioFormat.ENCODING_PCM_FLOAT) {
            int floats = byteSize / 4;
            int frames = floats / rawChannels;
            int outIdx = 0;
            for (int f = 0; f < frames && outIdx + outChannels <= maxOut; f++) {
                float l = src.getFloat();
                float r = rawChannels >= 2 ? src.getFloat() : l;
                for (int c = 2; c < rawChannels; c++) src.getFloat();
                dst[outIdx++] = (short) Math.max(-32768, Math.min(32767, Math.round(l * 32767.0f)));
                if (outChannels >= 2) {
                    dst[outIdx++] = (short) Math.max(-32768, Math.min(32767, Math.round(r * 32767.0f)));
                }
            }
            return outIdx;
        }

        if (pcmEncoding == ENCODING_PCM_24BIT_PACKED_COMPAT) {
            int samples24 = byteSize / 3;
            int frames = samples24 / rawChannels;
            int outIdx = 0;
            for (int f = 0; f < frames && outIdx + outChannels <= maxOut; f++) {
                src.get(); // LSB
                int midL = src.get() & 0xFF;
                int hiL = src.get(); // signed MSB
                short sL = (short) ((hiL << 8) | midL);
                short sR = sL;
                if (rawChannels >= 2) {
                    src.get();
                    int midR = src.get() & 0xFF;
                    int hiR = src.get();
                    sR = (short) ((hiR << 8) | midR);
                }
                for (int c = 2; c < rawChannels; c++) { src.get(); src.get(); src.get(); }
                dst[outIdx++] = sL;
                if (outChannels >= 2) dst[outIdx++] = sR;
            }
            return outIdx;
        }

        if (pcmEncoding == ENCODING_PCM_32BIT_COMPAT) {
            int ints = byteSize / 4;
            int frames = ints / rawChannels;
            int outIdx = 0;
            for (int f = 0; f < frames && outIdx + outChannels <= maxOut; f++) {
                short sL = (short) (src.getInt() >> 16);
                short sR = rawChannels >= 2 ? (short) (src.getInt() >> 16) : sL;
                for (int c = 2; c < rawChannels; c++) src.getInt();
                dst[outIdx++] = sL;
                if (outChannels >= 2) dst[outIdx++] = sR;
            }
            return outIdx;
        }

        if (pcmEncoding == AudioFormat.ENCODING_PCM_8BIT) {
            int frames = byteSize / rawChannels;
            int outIdx = 0;
            for (int f = 0; f < frames && outIdx + outChannels <= maxOut; f++) {
                short sL = (short) (((src.get() & 0xFF) - 128) << 8);
                short sR = rawChannels >= 2 ? (short) (((src.get() & 0xFF) - 128) << 8) : sL;
                for (int c = 2; c < rawChannels; c++) src.get();
                dst[outIdx++] = sL;
                if (outChannels >= 2) dst[outIdx++] = sR;
            }
            return outIdx;
        }

        // Standard ENCODING_PCM_16BIT
        int shorts = byteSize / 2;
        if (rawChannels == outChannels && shorts <= maxOut) {
            src.asShortBuffer().get(dst, 0, shorts);
            return shorts;
        }
        int frames = shorts / rawChannels;
        int outIdx = 0;
        for (int f = 0; f < frames && outIdx + outChannels <= maxOut; f++) {
            short sL = src.getShort();
            short sR = rawChannels >= 2 ? src.getShort() : sL;
            for (int c = 2; c < rawChannels; c++) src.getShort();
            dst[outIdx++] = sL;
            if (outChannels >= 2) dst[outIdx++] = sR;
        }
        return outIdx;
    }

    private void applyVolumeAndSpeedToTrack(AudioTrack track) {
        if (track == null) return;
        try {
            float monoGain = 0.5f * (volLeft + volRight);
            track.setVolume(Math.max(0.0f, Math.min(1.0f, monoGain)));
        } catch (Throwable ignored) {}
        if (Math.abs(speed - 1.0f) > 0.01f || customSpeedApplied) {
            try {
                PlaybackParams pp = new PlaybackParams();
                pp.setSpeed(Math.max(0.25f, Math.min(3.0f, speed)));
                pp.setPitch(1.0f);
                track.setPlaybackParams(pp);
                customSpeedApplied = Math.abs(speed - 1.0f) > 0.01f;
            } catch (Throwable ignored) {}
        }
    }

    public void start() {
        if (usingFallback && fallbackMp != null) {
            fallbackMp.start();
            return;
        }
        if (!prepared.get()) return;
        if (durationUs > 0 && currentPosUs >= durationUs - 50_000L && !playing.get()) {
            pendingSeekUs.set(0L);
        }
        playing.set(true);
        synchronized (playLock) {
            playLock.notifyAll();
        }
    }

    public void pause() {
        if (usingFallback && fallbackMp != null) {
            fallbackMp.pause();
            return;
        }
        playing.set(false);
        AudioTrack at = this.audioTrack;
        if (at != null) {
            try { at.pause(); } catch (Throwable ignored) {}
        }
        releaseWakeLock();
        synchronized (playLock) {
            playLock.notifyAll();
        }
    }

    public boolean isPlaying() {
        if (usingFallback && fallbackMp != null) {
            try { return fallbackMp.isPlaying(); } catch (Throwable ignored) { return false; }
        }
        return prepared.get() && playing.get();
    }

    public int getCurrentPosition() {
        if (usingFallback && fallbackMp != null) {
            try { return fallbackMp.getCurrentPosition(); } catch (Throwable ignored) { return 0; }
        }
        long pending = pendingSeekUs.get();
        long us = pending >= 0L ? pending : currentPosUs;
        return (int) Math.max(0L, us / 1000L);
    }

    public int getDuration() {
        if (usingFallback && fallbackMp != null) {
            try { return fallbackMp.getDuration(); } catch (Throwable ignored) { return 0; }
        }
        return (int) Math.max(0L, durationUs / 1000L);
    }

    public void seekTo(long msec, int mode) {
        if (usingFallback && fallbackMp != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                fallbackMp.seekTo(msec, mode);
            } else {
                fallbackMp.seekTo((int) msec);
            }
            return;
        }
        seekTo((int) msec);
    }

    public void seekTo(int msec) {
        if (usingFallback && fallbackMp != null) {
            fallbackMp.seekTo(msec);
            return;
        }
        long clampedMs = Math.max(0L, msec);
        pendingSeekUs.set(clampedMs * 1000L);
        currentPosUs = clampedMs * 1000L;
        synchronized (playLock) {
            playLock.notifyAll();
        }
    }

    public void setVolume(float leftVolume, float rightVolume) {
        this.volLeft = leftVolume;
        this.volRight = rightVolume;
        if (usingFallback && fallbackMp != null) {
            try { fallbackMp.setVolume(leftVolume, rightVolume); } catch (Throwable ignored) {}
            return;
        }
        AudioTrack at = this.audioTrack;
        if (at != null) {
            try {
                at.setVolume(Math.max(0.0f, Math.min(1.0f, 0.5f * (leftVolume + rightVolume))));
            } catch (Throwable ignored) {}
        }
    }

    public PlaybackParams getPlaybackParams() {
        if (usingFallback && fallbackMp != null) {
            return fallbackMp.getPlaybackParams();
        }
        PlaybackParams pp = new PlaybackParams();
        pp.setSpeed(speed);
        pp.setPitch(1.0f);
        return pp;
    }

    public void setPlaybackParams(PlaybackParams params) {
        float newSpeed = this.speed;
        if (params != null) {
            try {
                newSpeed = Math.max(0.25f, Math.min(3.0f, params.getSpeed()));
            } catch (Throwable ignored) {}
        }
        this.speed = newSpeed;

        if (usingFallback && fallbackMp != null) {
            fallbackMp.setPlaybackParams(params);
            return;
        }

        AudioTrack at = this.audioTrack;
        if (at != null && (Math.abs(newSpeed - 1.0f) > 0.01f || customSpeedApplied)) {
            try {
                boolean wasPlaying = playing.get();
                PlaybackParams clean = new PlaybackParams();
                clean.setSpeed(newSpeed);
                clean.setPitch(1.0f);
                at.setPlaybackParams(clean);
                customSpeedApplied = Math.abs(newSpeed - 1.0f) > 0.01f;
                if (!wasPlaying && at.getPlayState() == AudioTrack.PLAYSTATE_PLAYING) {
                    at.pause();
                }
            } catch (Throwable ignored) {}
        }
    }

    public void reset() {
        stopDecodeThread();
        if (fallbackMp != null) {
            try { fallbackMp.reset(); } catch (Throwable ignored) {}
        }
        closeOwnedFd();
    }

    public void release() {
        stopDecodeThread();
        if (fallbackMp != null) {
            try { fallbackMp.release(); } catch (Throwable ignored) {}
            fallbackMp = null;
        }
        closeOwnedFd();
        releaseWakeLock();
    }

    private void stopDecodeThread() {
        stopRequested.set(true);
        playing.set(false);
        prepared.set(false);
        AudioTrack at = this.audioTrack;
        if (at != null) {
            try { at.pause(); } catch (Throwable ignored) {}
            try { at.flush(); } catch (Throwable ignored) {}
        }
        synchronized (playLock) {
            playLock.notifyAll();
        }
        Thread t = this.decodeThread;
        this.decodeThread = null;
        if (t != null && t != Thread.currentThread()) {
            try { t.join(400L); } catch (InterruptedException ignored) {}
        }
    }

    private synchronized void acquireWakeLock() {
        if (wakeContext == null || wakeModeFlags == 0) return;
        try {
            if (wakeLock == null) {
                PowerManager pm = (PowerManager) wakeContext.getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    wakeLock = pm.newWakeLock(wakeModeFlags, "SonoraRust:PcmWake");
                    wakeLock.setReferenceCounted(false);
                }
            }
            if (wakeLock != null && !wakeLock.isHeld()) {
                wakeLock.acquire(4 * 60 * 60 * 1000L);
            }
        } catch (Throwable ignored) {}
    }

    private synchronized void releaseWakeLock() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Throwable ignored) {}
    }
}
