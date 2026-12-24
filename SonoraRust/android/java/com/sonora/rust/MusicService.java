package com.sonora.rust;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.content.res.AssetFileDescriptor;
import android.database.ContentObserver;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.media.MediaDescription;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.PlaybackParams;
import android.media.audiofx.BassBoost;
import android.media.audiofx.Equalizer;
import android.media.audiofx.LoudnessEnhancer;
import android.media.browse.MediaBrowser;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Binder;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.Settings;
import android.service.media.MediaBrowserService;
import android.system.Os;
import android.system.OsConstants;
import android.util.Base64;
import android.view.KeyEvent;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

public class MusicService extends MediaBrowserService {

    private static volatile MusicService activeInstance = null;
    private static final String MEDIA_ROOT_ID = "sonora_media_root";

    public static MusicService getActiveInstance() {
        return activeInstance;
    }

    public static final String ACTION_TOGGLE = "com.sonora.rust.ACTION_TOGGLE";
    public static final String ACTION_NEXT = "com.sonora.rust.ACTION_NEXT";
    public static final String ACTION_PREV = "com.sonora.rust.ACTION_PREV";
    public static final String ACTION_NOTIF_FAV = "com.sonora.rust.ACTION_NOTIF_FAV";
    public static final String ACTION_NOTIF_SHUFFLE = "com.sonora.rust.ACTION_NOTIF_SHUFFLE";
    public static final String ACTION_NOTIF_REPEAT = "com.sonora.rust.ACTION_NOTIF_REPEAT";
    public static final String ACTION_EXIT_APP = "com.sonora.rust.ACTION_EXIT_APP";
    public static final String ACTION_MEDIA_BUTTON_WAKE = "com.sonora.rust.ACTION_MEDIA_BUTTON_WAKE";

    private static final String CHANNEL_ID = "sonora_playback_channel";
    private static final int NOTIF_ID = 2026;

    public interface StateListener {
        void onServiceEvent(String eventType);
    }

    public class LocalBinder extends Binder {
        public MusicService getService() {
            return MusicService.this;
        }
    }

    private final IBinder binder = new LocalBinder();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private HybridRustPlayer mediaPlayer;
    private int sharedAudioSessionId = 0;
    private Equalizer equalizer;
    private BassBoost bassBoost;
    private LoudnessEnhancer loudnessEnhancer;
    private MediaSession mediaSession;
    private AudioManager audioManager;
    private AudioFocusRequest focusRequest;

    private final List<TrackItem> queue = new ArrayList<>();
    private int currentIndex = -1;
    private boolean isPrepared = false;
    private String repeatMode = "all";
    private boolean isQueueShuffled = false;
    private final List<String> preShuffleQueueIds = new ArrayList<>();
    private long lastWidgetProgressPushElapsedMs = 0L;
    private long lastWidgetDisplayedSec = -1L;
    private int lastWidgetPermille = -1;
    private long pendingColdResumePosMs = 0L;
    private long lastKnownPositionMs = 0L;
    private volatile long pendingSeekTargetMs = -1L;
    private volatile long pendingSeekUntilElapsedMs = 0L;
    private String activeSeekableSourceUri = "";
    private boolean restartOnPrevThreshold = true;
    private float playbackSpeed = 1.0f;
    private float volume = 1.0f;
    private int volumeBoostPercent = 0; // 0 .. 100 (+boost)
    private int skipStepMs = 15000;
    private int trackGapMs = 1500; // 1.5s smooth silence transition between tracks
    private boolean isTrackGapPending = false;
    private boolean isTailDrainPending = false;
    private long lastTailDrainDurationMs = 0L;
    private PowerManager.WakeLock gapWakeLock = null;

    private boolean eqEnabled = false;
    private int[] eqBandsPercent = new int[]{0, 0, 0, 0, 0, 0, 0, 0, 0, 0};
    private int bassBoostPercent = 0;
    private float preampDb = 0.0f;
    private int stereoWidthPercent = 100;
    private int crossfeedPercent = 0;
    private boolean limiterEnabled = true;

    private long sleepDeadlineMs = 0L;
    private boolean stopAtTrackEnd = false;
    private long abStartMs = -1L;
    private long abEndMs = -1L;

    private StateListener listener;
    private boolean isForegroundStarted = false;
    private boolean resumeOnFocusGain = false;
    private boolean noisyReceiverRegistered = false;

    // Background-safe listening stats (works even when screen is off)
    private static final String STATS_PREFS = "sonora_native_stats";
    private final Map<String, Long> pendingListenMs = new HashMap<>();
    private final Map<String, Integer> pendingPlayCounts = new HashMap<>();
    private String activeStatTrackId = "";
    private long lastStatTickElapsedMs = 0L;
    private boolean currentLoadCounted = false;
    private int statPersistTickCounter = 0;

    // Auto-pause when system media volume (STREAM_MUSIC) is lowered down to 0,
    // and auto-resume when system media volume returns to >= 1.
    // (Does NOT trigger on the built-in in-app slider, which uses mediaPlayer.setVolume())
    private static final String ACTION_VOLUME_CHANGED = "android.media.VOLUME_CHANGED_ACTION";
    private static final String ACTION_STREAM_MUTE_CHANGED = "android.media.STREAM_MUTE_CHANGED_ACTION";
    private static final String EXTRA_VOLUME_STREAM_TYPE = "android.media.EXTRA_VOLUME_STREAM_TYPE";
    private int lastMusicStreamVolume = -1;
    private boolean pausedByZeroVolume = false;
    private boolean volumeWatchersRegistered = false;

    // Wired (Jack 3.5mm / USB-C) & Wireless (Bluetooth A2DP / TWS / BLE Audio) headphone state
    private boolean hpAutoPause = true;
    private boolean hpAutoResume = false;
    private boolean hpButtonsEnabled = true;
    private boolean hpMultiClick = true;
    private final Set<Integer> knownHeadphoneDeviceIds = new HashSet<>();
    private boolean deviceWatcherReady = false;
    private int headsetClickCount = 0;
    private int lastHeadsetSingleKeyCode = KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE;
    private long lastHandledMediaKeyDownTime = -1L;
    private long lastHandledMediaKeyElapsedMs = 0L;
    private int lastHandledMediaKeyCode = -1;
    private int lastDownObservedCode = -1;
    private long lastDownObservedElapsedMs = 0L;

    // Bluetooth A2DP / AVRCP real-time session & notification state synchronization
    private volatile boolean desiredPlaying = false;
    private long desiredPlayingSinceElapsedMs = 0L;
    private boolean lastReportedSessionPlaying = false;
    private boolean lastNotifiedPlayingIcon = false;
    private long lastSessionStatePushElapsedMs = 0L;
    private long lastSilentClaimElapsedMs = 0L;
    private boolean dynamicMediaButtonReceiverRegistered = false;

    // Live headphone / case button diagnostic telemetry (visible in Settings -> Sound)
    private static volatile String diagLastSignalLabel = "";
    private static volatile String diagLastSignalSource = "";
    private static volatile String diagLastSignalTime = "";
    private static volatile int diagSignalCount = 0;

    private final Runnable headsetClickRunnable = new Runnable() {
        @Override
        public void run() {
            int clicks;
            synchronized (MusicService.this) {
                clicks = headsetClickCount;
                headsetClickCount = 0;
            }
            if (clicks <= 0) return;
            restorePersistedQueueIfNeeded();
            if (clicks == 1) {
                // Always smart-toggle on 1x tap so Bluetooth headsets with inverted AVRCP
                // PLAY/PAUSE state (like A9 Pro ANC TWS & LCD case) work reliably every time
                togglePlayback();
            } else if (clicks == 2) {
                skipToNext(true);
            } else if (clicks == 3) {
                skipToPrevTrackDirect();
            } else {
                skipByMs(skipStepMs);
            }
        }
    };

    private final Runnable autoResumeHeadphoneRunnable = new Runnable() {
        @Override
        public void run() {
            synchronized (MusicService.this) {
                if (!hpAutoResume || isPlaying() || !hasAnyHeadphoneConnected()) {
                    return;
                }
                if (restorePersistedQueueIfNeeded() && !queue.isEmpty()) {
                    resumePlaybackWithSoftFade();
                    notifyWeb("headphone_connected_resumed");
                }
            }
        }
    };

    private final AudioDeviceCallback audioDeviceCallback = new AudioDeviceCallback() {
        @Override
        public void onAudioDevicesAdded(AudioDeviceInfo[] addedDevices) {
            if (addedDevices == null || addedDevices.length == 0) return;
            boolean newlyConnectedHeadphone = false;
            synchronized (MusicService.this) {
                for (AudioDeviceInfo dev : addedDevices) {
                    if (dev == null || !dev.isSink()) continue;
                    if (isHeadphoneOutputDevice(dev)) {
                        boolean wasNew = knownHeadphoneDeviceIds.add(dev.getId());
                        if (wasNew && deviceWatcherReady) {
                            newlyConnectedHeadphone = true;
                        }
                    }
                }
            }
            if (!deviceWatcherReady) return;
            if (newlyConnectedHeadphone) {
                activateMediaSessionForForeground();
                mainHandler.removeCallbacks(autoResumeHeadphoneRunnable);
                if (hpAutoResume && !isPlaying()) {
                    mainHandler.postDelayed(autoResumeHeadphoneRunnable, 350L);
                } else {
                    notifyWeb("headphone_connected");
                }
            }
            notifyWeb("audio_devices_changed");
        }

        @Override
        public void onAudioDevicesRemoved(AudioDeviceInfo[] removedDevices) {
            if (removedDevices == null || removedDevices.length == 0) return;
            boolean removedHeadphone = false;
            synchronized (MusicService.this) {
                // Prevent auto-resume on speaker if headphones/Bluetooth disconnected while paused at 0
                pausedByZeroVolume = false;
                for (AudioDeviceInfo dev : removedDevices) {
                    if (dev == null) continue;
                    if (knownHeadphoneDeviceIds.remove(dev.getId()) || isHeadphoneOutputDevice(dev)) {
                        removedHeadphone = true;
                    }
                }
            }
            mainHandler.removeCallbacks(autoResumeHeadphoneRunnable);
            if (removedHeadphone) {
                if (hpAutoPause && isPlaying()) {
                    pausePlayback();
                    notifyWeb("headphone_disconnected_paused");
                } else {
                    notifyWeb("headphone_disconnected");
                }
            }
            notifyWeb("audio_devices_changed");
        }
    };

    private final BroadcastReceiver headphoneRouteReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent == null) return;
            mainHandler.postDelayed(() -> notifyWeb("audio_devices_changed"), 180L);
        }
    };

    private final BroadcastReceiver systemVolumeReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent == null) return;
            String action = intent.getAction();
            if (ACTION_VOLUME_CHANGED.equals(action) || ACTION_STREAM_MUTE_CHANGED.equals(action)) {
                int streamType = intent.getIntExtra(EXTRA_VOLUME_STREAM_TYPE, AudioManager.STREAM_MUSIC);
                if (streamType == AudioManager.STREAM_MUSIC) {
                    checkSystemVolumeZeroPause();
                }
            }
        }
    };

    private final ContentObserver systemVolumeObserver = new ContentObserver(mainHandler) {
        @Override
        public void onChange(boolean selfChange) {
            super.onChange(selfChange);
            checkSystemVolumeZeroPause();
        }
    };

    private final BroadcastReceiver noisyReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) {
                mainHandler.removeCallbacks(autoResumeHeadphoneRunnable);
                if (hpAutoPause && isPlaying()) {
                    pausePlayback();
                    notifyWeb("headphone_disconnected_paused");
                }
                notifyWeb("audio_devices_changed");
            }
        }
    };

    private final Runnable tickRunnable = new Runnable() {
        @Override
        public void run() {
            try {
                checkSystemVolumeZeroPause();
                flushPlaybackStats((++statPersistTickCounter % 24) == 0, false);
                if (sleepDeadlineMs > 0L && System.currentTimeMillis() >= sleepDeadlineMs) {
                    sleepDeadlineMs = 0L;
                    pausePlayback();
                    notifyWeb("sleep_triggered");
                }
                long tickNow = SystemClock.elapsedRealtime();
                boolean actualHwPlaying = isMediaActuallyPlaying();
                if (desiredPlaying && isPrepared && mediaPlayer != null
                        && !actualHwPlaying && !isTrackGapPending && !isTailDrainPending) {
                    if (desiredPlayingSinceElapsedMs > 0L && (tickNow - desiredPlayingSinceElapsedMs) > 1500L) {
                        desiredPlaying = false;
                        updateSessionAndNotification();
                        notifyWeb("state_changed");
                    }
                }
                boolean effectivePlaying = isPlaying();
                if (effectivePlaying != lastReportedSessionPlaying
                        || (effectivePlaying && (tickNow - lastSessionStatePushElapsedMs >= 2000L))) {
                    updatePlaybackStateOnly();
                    if ((isForegroundStarted || !queue.isEmpty()) && effectivePlaying != lastNotifiedPlayingIcon) {
                        publishMediaNotificationSafe();
                    }
                }
                if (mediaPlayer != null && isPrepared && actualHwPlaying) {
                    int pos = (int) getPositionMs();
                    if (abStartMs >= 0 && abEndMs > abStartMs + 500) {
                        if (pos >= abEndMs) {
                            performAccurateSeek(mediaPlayer, abStartMs);
                            pos = (int) abStartMs;
                        }
                    }
                    long dur = getDurationMs();
                    long curSec = Math.max(0L, pos) / 1000L;
                    int permille = dur > 0L ? (int) ((Math.max(0L, pos) * 1000L) / dur) : 0;
                    long nowElapsed = SystemClock.elapsedRealtime();
                    boolean secChanged = (curSec != lastWidgetDisplayedSec);
                    boolean barMoved = (Math.abs(permille - lastWidgetPermille) >= 4
                            && (nowElapsed - lastWidgetProgressPushElapsedMs >= 450L));
                    if (secChanged || barMoved) {
                        lastWidgetDisplayedSec = curSec;
                        lastWidgetPermille = permille;
                        lastWidgetProgressPushElapsedMs = nowElapsed;
                        lastKnownPositionMs = Math.max(0L, pos);
                        if (SonoraWidgetProvider.hasAnyActiveWidgets(getApplicationContext())) {
                            SonoraWidgetProvider.updateWidgetsProgressSmooth(
                                    getApplicationContext(),
                                    pos,
                                    dur
                            );
                        }
                        if (secChanged) {
                            persistWidgetPlaybackState(false);
                        }
                    }
                }
            } catch (Exception ignored) {}
            mainHandler.postDelayed(this, 250);
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        activeInstance = this;
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (audioManager != null) {
            try {
                sharedAudioSessionId = audioManager.generateAudioSessionId();
                if (sharedAudioSessionId == AudioManager.ERROR) {
                    sharedAudioSessionId = 0;
                }
            } catch (Throwable ignored) {
                sharedAudioSessionId = 0;
            }
        }
        loadPersistedNativeStats();
        loadWidgetModesFromPrefs();
        if (sharedAudioSessionId > 0) {
            setupAudioEffects(sharedAudioSessionId);
        }
        restoreSavedQueueSnapshotFromPrefs();
        createNotificationChannel();
        initAudioFocus();
        initMediaSession();
        updateMediaSessionMetadata();
        updatePlaybackStateOnly();
        registerSystemVolumeWatchers();
        if (!queue.isEmpty()) {
            publishMediaNotificationSafe();
        }
        claimSystemMediaButtonSessionAsync();
        mainHandler.postDelayed(tickRunnable, 250);
    }

    @Override
    public MediaSession.Token getSessionToken() {
        return mediaSession != null ? mediaSession.getSessionToken() : super.getSessionToken();
    }

    public synchronized void activateMediaSessionForForeground() {
        if (mediaSession != null) {
            try {
                mediaSession.setActive(true);
            } catch (Exception ignored) {}
        }
        if (queue.isEmpty()) {
            restoreSavedQueueSnapshotFromPrefs();
        }
        updateMediaSessionMetadata();
        updatePlaybackStateOnly();
        if (!queue.isEmpty()) {
            publishMediaNotificationSafe();
        }
        claimSystemMediaButtonSessionAsync();
    }

    /**
     * Publishes or refreshes the Notification.MediaStyle card even when paused (Musicolet-style),
     * so Xiaomi HyperOS MiPlay / Control Center Media Hub & Bluetooth AvrcpTargetService
     * bind SonoraMediaSession immediately without waiting for manual screen Play.
     */
    private void publishMediaNotificationSafe() {
        try {
            if (currentIndex < 0 || currentIndex >= queue.size()) return;
            Notification n = buildNotification();
            if (n == null) return;
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.notify(NOTIF_ID, n);
            }
        } catch (Throwable ignored) {}
    }

    /**
     * Android 8–16 MediaSessionStack ranks mMediaButtonSession strictly by
     * AudioPlayerStateMonitor.getSortedAudioPlaybackClientUids() (UIDs that actually ran
     * an active USAGE_MEDIA AudioTrack/MediaPlayer), ignoring requestAudioFocus alone.
     * Playing 30ms of digital-zero PCM (0.0f gain) registers Sonora's UID at index 0 of
     * AudioPlayerStateMonitor and releases immediately so Bluetooth A2DP is NOT held open.
     */
    public void claimSystemMediaButtonSessionAsync() {
        long now = SystemClock.elapsedRealtime();
        synchronized (this) {
            if (isPlaying()) return;
            if (now - lastSilentClaimElapsedMs < 2500L) return;
            lastSilentClaimElapsedMs = now;
        }
        try {
            if (audioManager != null && audioManager.isMusicActive()) {
                return;
            }
            if (audioManager != null && focusRequest != null && hasAnyHeadphoneConnected()) {
                audioManager.requestAudioFocus(focusRequest);
            }
        } catch (Throwable ignored) {}

        Thread primer = new Thread(() -> {
            AudioTrack silentTrack = null;
            try {
                int sampleRate = 48000;
                int frames = (sampleRate * 30) / 1000; // 30ms = 1440 mono 16-bit frames
                byte[] zeroPcm = new byte[frames * 2];
                AudioAttributes attrs = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build();
                AudioFormat fmt = new AudioFormat.Builder()
                        .setSampleRate(sampleRate)
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build();
                silentTrack = new AudioTrack(
                        attrs,
                        fmt,
                        zeroPcm.length,
                        AudioTrack.MODE_STATIC,
                        AudioManager.AUDIO_SESSION_ID_GENERATE
                );
                silentTrack.write(zeroPcm, 0, zeroPcm.length);
                silentTrack.setVolume(0.0f);
                silentTrack.play();
                Thread.sleep(38L);
                silentTrack.stop();
            } catch (Throwable ignored) {
            } finally {
                if (silentTrack != null) {
                    try { silentTrack.release(); } catch (Throwable ignored) {}
                }
            }
            mainHandler.post(() -> {
                synchronized (MusicService.this) {
                    if (mediaSession != null) {
                        try { mediaSession.setActive(true); } catch (Exception ignored) {}
                    }
                    updatePlaybackStateOnly();
                }
            });
        }, "SonoraMediaSessionPrimer");
        primer.setDaemon(true);
        primer.start();
    }

    private synchronized void restoreSavedQueueSnapshotFromPrefs() {
        if (!queue.isEmpty()) return;
        try {
            SharedPreferences sp = getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, MODE_PRIVATE);
            String rawQ = sp.getString("queueJson", "");
            if (rawQ == null || rawQ.isEmpty()) return;
            JSONArray arr = new JSONArray(rawQ);
            List<TrackItem> restored = new ArrayList<>();
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o != null) restored.add(TrackItem.fromJson(o));
            }
            if (!restored.isEmpty()) {
                queue.addAll(restored);
                String savedId = sp.getString("curId", "");
                int matchedIdx = -1;
                if (savedId != null && !savedId.isEmpty()) {
                    for (int i = 0; i < queue.size(); i++) {
                        TrackItem ti = queue.get(i);
                        if (ti != null && savedId.equals(ti.id)) {
                            matchedIdx = i;
                            break;
                        }
                    }
                }
                int savedIdx = sp.getInt("queueIndex", 0);
                currentIndex = (matchedIdx >= 0)
                        ? matchedIdx
                        : Math.max(0, Math.min(savedIdx, queue.size() - 1));
                pendingColdResumePosMs = Math.max(0L, sp.getLong("curPositionMs", 0L));
                lastKnownPositionMs = pendingColdResumePosMs;
            }
        } catch (Exception ignored) {}
    }

    private synchronized void loadPersistedNativeStats() {
        try {
            SharedPreferences sp = getSharedPreferences(STATS_PREFS, MODE_PRIVATE);
            String rawMs = sp.getString("listenMs", "");
            if (rawMs != null && !rawMs.isEmpty()) {
                JSONObject o = new JSONObject(rawMs);
                Iterator<String> keys = o.keys();
                while (keys.hasNext()) {
                    String k = keys.next();
                    long v = o.optLong(k, 0L);
                    if (v > 0L) pendingListenMs.put(k, v);
                }
            }
            String rawCnt = sp.getString("playCounts", "");
            if (rawCnt != null && !rawCnt.isEmpty()) {
                JSONObject o = new JSONObject(rawCnt);
                Iterator<String> keys = o.keys();
                while (keys.hasNext()) {
                    String k = keys.next();
                    int v = o.optInt(k, 0);
                    if (v > 0) pendingPlayCounts.put(k, v);
                }
            }
        } catch (Exception ignored) {}
    }

    private synchronized void savePersistedNativeStats(boolean syncCommit) {
        try {
            SharedPreferences sp = getSharedPreferences(STATS_PREFS, MODE_PRIVATE);
            JSONObject msObj = new JSONObject();
            for (Map.Entry<String, Long> e : pendingListenMs.entrySet()) {
                if (e.getValue() != null && e.getValue() > 0L) {
                    msObj.put(e.getKey(), e.getValue());
                }
            }
            JSONObject cntObj = new JSONObject();
            for (Map.Entry<String, Integer> e : pendingPlayCounts.entrySet()) {
                if (e.getValue() != null && e.getValue() > 0) {
                    cntObj.put(e.getKey(), e.getValue());
                }
            }
            SharedPreferences.Editor ed = sp.edit()
                    .putString("listenMs", msObj.toString())
                    .putString("playCounts", cntObj.toString());
            if (syncCommit) {
                ed.commit();
            } else {
                ed.apply();
            }
        } catch (Exception ignored) {}
    }

    private synchronized boolean isMediaActuallyPlaying() {
        try {
            return mediaPlayer != null && isPrepared && mediaPlayer.isPlaying();
        } catch (Exception e) {
            return false;
        }
    }

    private synchronized void flushPlaybackStats(boolean persistToDisk, boolean syncCommit) {
        long now = SystemClock.elapsedRealtime();
        boolean playingNow = isMediaActuallyPlaying();
        String curId = (currentIndex >= 0 && currentIndex < queue.size())
                ? queue.get(currentIndex).id : "";

        if (lastStatTickElapsedMs > 0L && !activeStatTrackId.isEmpty()) {
            long delta = now - lastStatTickElapsedMs;
            if (delta > 0L && delta <= 10_000L) {
                long prev = pendingListenMs.containsKey(activeStatTrackId)
                        ? pendingListenMs.get(activeStatTrackId) : 0L;
                pendingListenMs.put(activeStatTrackId, prev + delta);
            }
        }

        if (playingNow && curId != null && !curId.isEmpty()) {
            activeStatTrackId = curId;
            lastStatTickElapsedMs = now;
            if (!currentLoadCounted) {
                currentLoadCounted = true;
                int prevCnt = pendingPlayCounts.containsKey(curId)
                        ? pendingPlayCounts.get(curId) : 0;
                pendingPlayCounts.put(curId, prevCnt + 1);
                persistToDisk = true;
            }
        } else {
            lastStatTickElapsedMs = 0L;
            activeStatTrackId = "";
        }

        if (persistToDisk) {
            savePersistedNativeStats(syncCommit);
        }
    }

    public synchronized JSONObject drainPlaybackStatsJson() {
        flushPlaybackStats(false, false);
        JSONObject root = new JSONObject();
        try {
            JSONObject msObj = new JSONObject();
            for (Map.Entry<String, Long> e : pendingListenMs.entrySet()) {
                if (e.getValue() != null && e.getValue() > 0L) {
                    msObj.put(e.getKey(), e.getValue());
                }
            }
            JSONObject cntObj = new JSONObject();
            for (Map.Entry<String, Integer> e : pendingPlayCounts.entrySet()) {
                if (e.getValue() != null && e.getValue() > 0) {
                    cntObj.put(e.getKey(), e.getValue());
                }
            }
            root.put("listenMs", msObj);
            root.put("playCounts", cntObj);
            pendingListenMs.clear();
            pendingPlayCounts.clear();
            getSharedPreferences(STATS_PREFS, MODE_PRIVATE).edit().clear().apply();
        } catch (Exception ignored) {}
        return root;
    }

    public void setListener(StateListener l) {
        this.listener = l;
    }

    private void notifyWeb(String event) {
        if (listener != null) {
            listener.onServiceEvent(event);
        }
    }

    private void createNotificationChannel() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "Воспроизведение музыки",
                NotificationManager.IMPORTANCE_LOW
        );
        ch.setDescription("Управление офлайн-плеером Sonora в шторке уведомлений");
        ch.setShowBadge(false);
        nm.createNotificationChannel(ch);
    }

    private String getControllerCallerPackage() {
        if (mediaSession == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            return "";
        }
        try {
            String pkg = mediaSession.getCurrentControllerInfo().getPackageName();
            return pkg != null ? pkg : "";
        } catch (Throwable ignored) {
            return "";
        }
    }

    private boolean isSystemUiShadeCaller(String pkg) {
        if (pkg == null || pkg.isEmpty()) return false;
        String low = pkg.toLowerCase(Locale.US);
        return low.contains("systemui")
                || low.contains("miui.notification")
                || low.contains("launcher");
    }

    public static void recordHeadsetSignalStatic(Context ctx, String label, String source) {
        String timeStr = new SimpleDateFormat("HH:mm:ss", Locale.US).format(new Date());
        diagLastSignalLabel = label != null ? label : "";
        diagLastSignalSource = source != null ? source : "";
        diagLastSignalTime = timeStr;
        diagSignalCount++;
        if (ctx != null) {
            try {
                ctx.getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, Context.MODE_PRIVATE)
                        .edit()
                        .putString("hp_last_sig_label", diagLastSignalLabel)
                        .putString("hp_last_sig_source", diagLastSignalSource)
                        .putString("hp_last_sig_time", diagLastSignalTime)
                        .putInt("hp_sig_count", diagSignalCount)
                        .apply();
            } catch (Throwable ignored) {}
        }
        MusicService active = activeInstance;
        if (active != null) {
            active.mainHandler.post(() -> active.notifyWeb("headset_button_event"));
        }
    }

    private void recordHeadsetSignal(String label, String source) {
        recordHeadsetSignalStatic(getApplicationContext(), label, source);
    }

    @SuppressWarnings("deprecation")
    private void initMediaSession() {
        mediaSession = new MediaSession(this, "SonoraMediaSession");
        try {
            setSessionToken(mediaSession.getSessionToken());
        } catch (Exception ignored) {}
        try {
            mediaSession.setFlags(
                    MediaSession.FLAG_HANDLES_MEDIA_BUTTONS
                            | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS
                            | (1 << 2) // FLAG_HANDLES_QUEUE_COMMANDS for AVRCP 1.4-1.6 browsing/case screens
            );
        } catch (Exception ignored) {}
        try {
            AudioAttributes sessionAttrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build();
            mediaSession.setPlaybackToLocal(sessionAttrs);
        } catch (Exception ignored) {}
        try {
            Intent launchIntent = new Intent(this, MainActivity.class);
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int actFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                actFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent sessionActivityPi = PendingIntent.getActivity(this, 2028, launchIntent, actFlags);
            mediaSession.setSessionActivity(sessionActivityPi);
        } catch (Exception ignored) {}

        ComponentName mbrComponent = new ComponentName(this, MediaButtonIntentReceiver.class);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                mediaSession.setMediaButtonBroadcastReceiver(mbrComponent);
            } else {
                Intent mbIntent = new Intent(Intent.ACTION_MEDIA_BUTTON);
                mbIntent.setComponent(mbrComponent);
                PendingIntent mbPi = PendingIntent.getBroadcast(
                        this, 2027, mbIntent, PendingIntent.FLAG_UPDATE_CURRENT
                );
                mediaSession.setMediaButtonReceiver(mbPi);
            }
        } catch (Throwable t) {
            try {
                Intent mbIntent = new Intent(Intent.ACTION_MEDIA_BUTTON);
                mbIntent.setComponent(mbrComponent);
                int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    piFlags |= PendingIntent.FLAG_MUTABLE;
                }
                PendingIntent mbPi = PendingIntent.getBroadcast(this, 2027, mbIntent, piFlags);
                mediaSession.setMediaButtonReceiver(mbPi);
            } catch (Throwable ignored) {}
        }
        try {
            if (audioManager != null) {
                audioManager.registerMediaButtonEventReceiver(mbrComponent);
            }
        } catch (Throwable ignored) {}

        mediaSession.setCallback(new MediaSession.Callback() {
            @Override
            public boolean onMediaButtonEvent(Intent mediaButtonIntent) {
                if (mediaButtonIntent != null) {
                    KeyEvent ev = null;
                    try {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            ev = mediaButtonIntent.getParcelableExtra(Intent.EXTRA_KEY_EVENT, KeyEvent.class);
                        } else {
                            ev = mediaButtonIntent.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
                        }
                    } catch (Exception ignored) {}
                    if (ev != null) {
                        String caller = getControllerCallerPackage();
                        if (!hpButtonsEnabled) {
                            recordHeadsetSignal(
                                    describeKeyCodeShort(resolveEffectiveMediaKeyCode(ev)) + " (выкл)",
                                    caller.isEmpty() ? "AVRCP" : caller
                            );
                            return true;
                        }
                        if (dispatchHardwareMediaKeyEvent(ev, caller.isEmpty() ? "AVRCP" : caller)) {
                            return true;
                        }
                    }
                }
                return super.onMediaButtonEvent(mediaButtonIntent);
            }

            @Override
            public void onPrepare() {
                restorePersistedQueueIfNeeded();
                updateSessionAndNotification();
            }

            @Override
            public void onPlay() {
                String caller = getControllerCallerPackage();
                if (isSystemUiShadeCaller(caller)) {
                    restorePersistedQueueIfNeeded();
                    resumePlayback();
                    return;
                }
                if (!hpButtonsEnabled) {
                    recordHeadsetSignal("PLAY (выкл)", caller.isEmpty() ? "AVRCP" : caller);
                    return;
                }
                recordHeadsetSignal("AVRCP PLAY", caller.isEmpty() ? "Bluetooth" : caller);
                enqueueHeadsetTapGesture(KeyEvent.KEYCODE_MEDIA_PLAY);
            }

            @Override
            public void onPause() {
                String caller = getControllerCallerPackage();
                if (isSystemUiShadeCaller(caller)) {
                    pausePlayback();
                    return;
                }
                if (!hpButtonsEnabled) {
                    recordHeadsetSignal("PAUSE (выкл)", caller.isEmpty() ? "AVRCP" : caller);
                    return;
                }
                recordHeadsetSignal("AVRCP PAUSE", caller.isEmpty() ? "Bluetooth" : caller);
                enqueueHeadsetTapGesture(KeyEvent.KEYCODE_MEDIA_PAUSE);
            }

            @Override
            public void onSkipToNext() {
                String caller = getControllerCallerPackage();
                if (!isSystemUiShadeCaller(caller)) {
                    if (!hpButtonsEnabled) return;
                    recordHeadsetSignal("NEXT ⏭", caller.isEmpty() ? "Bluetooth" : caller);
                }
                cancelPendingHeadsetClicks();
                restorePersistedQueueIfNeeded();
                skipToNext(true);
            }

            @Override
            public void onSkipToPrevious() {
                String caller = getControllerCallerPackage();
                if (!isSystemUiShadeCaller(caller)) {
                    if (!hpButtonsEnabled) return;
                    recordHeadsetSignal("PREV ⏮", caller.isEmpty() ? "Bluetooth" : caller);
                    cancelPendingHeadsetClicks();
                    restorePersistedQueueIfNeeded();
                    skipToPrevTrackDirect();
                    return;
                }
                cancelPendingHeadsetClicks();
                restorePersistedQueueIfNeeded();
                skipToPrev();
            }

            @Override
            public void onSkipToQueueItem(long id) {
                cancelPendingHeadsetClicks();
                restorePersistedQueueIfNeeded();
                int idx = (int) id;
                if (idx >= 0 && idx < queue.size()) {
                    playIndex(idx);
                }
            }

            @Override
            public void onPlayFromMediaId(String mediaId, Bundle extras) {
                cancelPendingHeadsetClicks();
                restorePersistedQueueIfNeeded();
                if (mediaId != null && !mediaId.isEmpty()) {
                    synchronized (MusicService.this) {
                        for (int i = 0; i < queue.size(); i++) {
                            TrackItem t = queue.get(i);
                            if (t != null && (mediaId.equals(t.id) || mediaId.equals("track_" + i))) {
                                playIndex(i);
                                return;
                            }
                        }
                    }
                }
                resumePlayback();
            }

            @Override
            public void onPlayFromSearch(String query, Bundle extras) {
                cancelPendingHeadsetClicks();
                restorePersistedQueueIfNeeded();
                if (query != null && !query.trim().isEmpty()) {
                    String qLow = query.trim().toLowerCase(Locale.ROOT);
                    synchronized (MusicService.this) {
                        for (int i = 0; i < queue.size(); i++) {
                            TrackItem t = queue.get(i);
                            if (t == null) continue;
                            String hay = ((t.title != null ? t.title : "") + " "
                                    + (t.artist != null ? t.artist : "")).toLowerCase(Locale.ROOT);
                            if (hay.contains(qLow)) {
                                playIndex(i);
                                return;
                            }
                        }
                    }
                }
                resumePlayback();
            }

            @Override
            public void onSeekTo(long pos) {
                seekToMs(pos);
            }

            @Override
            public void onFastForward() {
                recordHeadsetSignal("FAST_FWD ⏩", "Bluetooth");
                skipByMs(skipStepMs);
            }

            @Override
            public void onRewind() {
                recordHeadsetSignal("REWIND ⏪", "Bluetooth");
                skipByMs(-skipStepMs);
            }

            @Override
            public void onStop() {
                String caller = getControllerCallerPackage();
                if (!isSystemUiShadeCaller(caller)) {
                    recordHeadsetSignal("STOP ⏹", caller.isEmpty() ? "Bluetooth" : caller);
                    pausePlayback();
                    return;
                }
                shutdownAndExitApp();
            }

            @Override
            public void onCustomAction(String action, Bundle extras) {
                if (ACTION_EXIT_APP.equals(action)) {
                    shutdownAndExitApp();
                } else if (ACTION_NOTIF_FAV.equals(action)) {
                    SonoraWidgetProvider.toggleFavoriteFromWidget(getApplicationContext());
                } else if (ACTION_NOTIF_SHUFFLE.equals(action)) {
                    toggleWidgetShuffle();
                    SonoraWidgetProvider.updateAllWidgets(getApplicationContext());
                } else if (ACTION_NOTIF_REPEAT.equals(action)) {
                    cycleRepeatFromShade();
                }
            }
        }, mainHandler);
        mediaSession.setActive(true);
    }

    private void initAudioFocus() {
        AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build();
        focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(attrs)
                .setAcceptsDelayedFocusGain(true)
                .setOnAudioFocusChangeListener(focusChange -> {
                    switch (focusChange) {
                        case AudioManager.AUDIOFOCUS_LOSS:
                            resumeOnFocusGain = false;
                            pausePlayback();
                            break;
                        case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT:
                            if (isPlaying()) {
                                resumeOnFocusGain = true;
                                pausePlayback();
                            }
                            break;
                        case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK:
                            if (mediaPlayer != null && isPrepared) {
                                float duckVol = volume * 0.25f;
                                mediaPlayer.setVolume(duckVol, duckVol);
                            }
                            break;
                        case AudioManager.AUDIOFOCUS_GAIN:
                            if (mediaPlayer != null && isPrepared) {
                                mediaPlayer.setVolume(volume, volume);
                            }
                            if (resumeOnFocusGain) {
                                resumeOnFocusGain = false;
                                resumePlayback();
                            }
                            break;
                    }
                })
                .build();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && intent.getAction() != null) {
            String act = intent.getAction();
            if (act.startsWith("com.sonora.rust.WIDGET_")) {
                handleWidgetCommandFromStart(act);
                return START_STICKY;
            }
            if (ACTION_MEDIA_BUTTON_WAKE.equals(act) || Intent.ACTION_MEDIA_BUTTON.equals(act)) {
                handleMediaButtonWakeIntent(intent);
                return START_STICKY;
            }
            switch (act) {
                case ACTION_TOGGLE:
                    togglePlayback();
                    break;
                case ACTION_NEXT:
                    skipToNext(true);
                    break;
                case ACTION_PREV:
                    skipToPrev();
                    break;
                case ACTION_NOTIF_FAV:
                    SonoraWidgetProvider.toggleFavoriteFromWidget(getApplicationContext());
                    break;
                case ACTION_NOTIF_SHUFFLE:
                    toggleWidgetShuffle();
                    SonoraWidgetProvider.updateAllWidgets(getApplicationContext());
                    break;
                case ACTION_NOTIF_REPEAT:
                    cycleRepeatFromShade();
                    break;
                case ACTION_EXIT_APP:
                    shutdownAndExitApp();
                    return START_NOT_STICKY;
            }
        }
        return START_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        if (intent != null && MediaBrowserService.SERVICE_INTERFACE.equals(intent.getAction())) {
            return super.onBind(intent);
        }
        if (Binder.getCallingUid() != android.os.Process.myUid()) {
            return super.onBind(intent);
        }
        return binder;
    }

    @Override
    public BrowserRoot onGetRoot(String clientPackageName, int clientUid, Bundle rootHints) {
        Bundle extras = new Bundle();
        extras.putBoolean("android.media.browse.CONTENT_STYLE_SUPPORTED", true);
        return new BrowserRoot(MEDIA_ROOT_ID, extras);
    }

    @Override
    public void onLoadChildren(String parentId, Result<List<MediaBrowser.MediaItem>> result) {
        List<MediaBrowser.MediaItem> items = new ArrayList<>();
        synchronized (this) {
            if (queue.isEmpty()) {
                restoreSavedQueueSnapshotFromPrefs();
            }
            int limit = Math.min(queue.size(), 100);
            for (int i = 0; i < limit; i++) {
                TrackItem t = queue.get(i);
                if (t == null) continue;
                String mediaId = (t.id != null && !t.id.isEmpty()) ? t.id : ("track_" + i);
                String safeTitle = (t.title != null && !t.title.isEmpty()) ? t.title : ("Трек " + (i + 1));
                String safeArtist = (t.artist != null && !t.artist.isEmpty()) ? t.artist : "Sonora";
                MediaDescription desc = new MediaDescription.Builder()
                        .setMediaId(mediaId)
                        .setTitle(safeTitle)
                        .setSubtitle(safeArtist)
                        .setDescription(t.album != null ? t.album : "")
                        .build();
                items.add(new MediaBrowser.MediaItem(desc, MediaBrowser.MediaItem.FLAG_PLAYABLE));
            }
        }
        result.sendResult(items);
    }

    /**
     * Runs AFTER the hardware AudioFlinger Deep Buffer + Bluetooth A2DP sink buffer
     * (420ms speaker / 780ms Bluetooth) has completely finished playing the final frames
     * of a completed track, preventing MediaPlayer.reset()/seekTo(0) from flushing & cutting
     * off the last 0.5–0.9 seconds of audio.
     */
    private final Runnable tailDrainRunnable = new Runnable() {
        @Override
        public void run() {
            synchronized (MusicService.this) {
                if (!isTailDrainPending) return;
                isTailDrainPending = false;
                long drainedMs = Math.max(0L, lastTailDrainDurationMs);

                if (stopAtTrackEnd) {
                    stopAtTrackEnd = false;
                    releaseGapWakeLock();
                    pausePlayback();
                    seekToMs(0);
                    notifyWeb("sleep_triggered");
                    return;
                }

                if ("one".equals(repeatMode)) {
                    currentLoadCounted = false;
                    seekToMs(0);
                    long remGap = trackGapMs > 0 ? Math.max(80L, trackGapMs - (drainedMs / 2L)) : 0L;
                    if (remGap > 0L) {
                        isTrackGapPending = true;
                        acquireGapWakeLock(remGap + 1000L);
                        updateSessionAndNotification();
                        notifyWeb("state_changed");
                        mainHandler.postDelayed(gapStartRunnable, remGap);
                    } else {
                        releaseGapWakeLock();
                        resumePlaybackWithSoftFade();
                        flushPlaybackStats(true, false);
                    }
                    return;
                }

                if (queue.isEmpty()) {
                    releaseGapWakeLock();
                    return;
                }

                int nextIdx = -1;
                if (currentIndex + 1 < queue.size()) {
                    nextIdx = currentIndex + 1;
                } else if ("all".equals(repeatMode)) {
                    nextIdx = 0;
                }

                if (nextIdx >= 0) {
                    pendingColdResumePosMs = 0L;
                    lastKnownPositionMs = 0L;
                    currentIndex = nextIdx;
                    long remGap = trackGapMs > 0 ? Math.max(120L, trackGapMs - (drainedMs / 2L)) : 0L;
                    if (remGap > 0L) {
                        isTrackGapPending = true;
                        acquireGapWakeLock(remGap + 1200L);
                        loadCurrentTrack(false);
                        mainHandler.postDelayed(gapStartRunnable, remGap);
                    } else {
                        releaseGapWakeLock();
                        loadCurrentTrack(true);
                    }
                } else {
                    releaseGapWakeLock();
                    pausePlayback();
                    seekToMs(0);
                    notifyWeb("queue_ended");
                }
            }
        }
    };

    private final Runnable gapStartRunnable = new Runnable() {
        @Override
        public void run() {
            synchronized (MusicService.this) {
                if (!isTrackGapPending) return;
                isTrackGapPending = false;
                releaseGapWakeLock();
                resumePlaybackWithSoftFade();
            }
        }
    };

    private synchronized void acquireGapWakeLock(long timeoutMs) {
        try {
            if (gapWakeLock == null) {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    gapWakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Sonora:TrackGapLock");
                    gapWakeLock.setReferenceCounted(false);
                }
            }
            if (gapWakeLock != null) {
                gapWakeLock.acquire(timeoutMs);
            }
        } catch (Exception ignored) {}
    }

    private synchronized void releaseGapWakeLock() {
        try {
            if (gapWakeLock != null && gapWakeLock.isHeld()) {
                gapWakeLock.release();
            }
        } catch (Exception ignored) {}
    }

    private synchronized void cancelTrackGap() {
        isTailDrainPending = false;
        isTrackGapPending = false;
        mainHandler.removeCallbacks(tailDrainRunnable);
        mainHandler.removeCallbacks(gapStartRunnable);
        releaseGapWakeLock();
    }

    private synchronized void resumePlaybackWithSoftFade() {
        if (mediaPlayer == null) {
            if (currentIndex >= 0 && currentIndex < queue.size()) {
                loadCurrentTrack(true);
            }
            return;
        }
        if (isPrepared && !mediaPlayer.isPlaying()) {
            // Soft 140ms micro-fade-in so automatic track transitions never pop or startle
            final float targetVol = this.volume;
            try {
                mediaPlayer.setVolume(targetVol * 0.18f, targetVol * 0.18f);
            } catch (Exception ignored) {}
            requestFocusAndStart();
            mainHandler.postDelayed(() -> {
                synchronized (MusicService.this) {
                    if (mediaPlayer != null && isPrepared) {
                        float v = MusicService.this.volume * 0.58f;
                        try { mediaPlayer.setVolume(v, v); } catch (Exception ignored) {}
                    }
                }
            }, 65L);
            mainHandler.postDelayed(() -> {
                synchronized (MusicService.this) {
                    if (mediaPlayer != null && isPrepared) {
                        float v = MusicService.this.volume;
                        try { mediaPlayer.setVolume(v, v); } catch (Exception ignored) {}
                    }
                }
            }, 140L);
        }
    }

    public synchronized void setQueue(List<TrackItem> newQueue, int index, boolean autoPlay) {
        setQueue(newQueue, index, autoPlay, 0L);
    }

    public synchronized void setQueue(
            List<TrackItem> newQueue,
            int index,
            boolean autoPlay,
            long initialPosMs
    ) {
        pausedByZeroVolume = false;
        cancelTrackGap();
        queue.clear();
        if (newQueue != null) {
            queue.addAll(newQueue);
        }
        if (queue.isEmpty()) {
            currentIndex = -1;
            pendingColdResumePosMs = 0L;
            lastKnownPositionMs = 0L;
            pendingSeekTargetMs = -1L;
            pendingSeekUntilElapsedMs = 0L;
            releaseMediaPlayer();
            cleanupSeekableCacheFile();
            persistWidgetQueueSnapshot();
            SonoraWidgetProvider.updateAllWidgets(getApplicationContext());
            return;
        }
        currentIndex = Math.max(0, Math.min(index, queue.size() - 1));
        pendingColdResumePosMs = Math.max(0L, initialPosMs);
        lastKnownPositionMs = pendingColdResumePosMs;
        loadCurrentTrack(autoPlay);
        persistWidgetQueueSnapshot();
    }

    public synchronized void playIndex(int index) {
        pausedByZeroVolume = false;
        cancelTrackGap();
        if (index < 0 || index >= queue.size()) return;
        pendingColdResumePosMs = 0L;
        lastKnownPositionMs = 0L;
        pendingSeekTargetMs = -1L;
        pendingSeekUntilElapsedMs = 0L;
        currentIndex = index;
        loadCurrentTrack(true);
    }

    private void cleanupSeekableCacheFile() {
        activeSeekableSourceUri = "";
        try {
            File cacheFile = new File(getCacheDir(), "sonora_seekable_active.m4a");
            if (cacheFile.exists()) {
                //noinspection ResultOfMethodCallIgnored
                cacheFile.delete();
            }
        } catch (Throwable ignored) {}
    }

    private void performAccurateSeek(HybridRustPlayer mp, long targetMs) {
        if (mp == null) return;
        long safeTarget = Math.max(0L, targetMs);
        pendingSeekTargetMs = safeTarget;
        pendingSeekUntilElapsedMs = SystemClock.elapsedRealtime() + 650L;
        lastKnownPositionMs = safeTarget;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                mp.seekTo(safeTarget, MediaPlayer.SEEK_CLOSEST);
                return;
            } catch (Throwable ignored) {}
        }
        try {
            mp.seekTo((int) safeTarget);
        } catch (Throwable ignored) {}
    }

    private void prepareDataSourceWithSeekRepair(HybridRustPlayer mp, String uriStr) throws Exception {
        if (uriStr == null || uriStr.isEmpty()) return;
        if (uriStr.startsWith("asset:///")) {
            cleanupSeekableCacheFile();
            String relPath = uriStr.substring("asset:///".length());
            AssetFileDescriptor afd = getAssets().openFd(relPath);
            mp.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
            afd.close();
            return;
        }

        Uri parsedUri = Uri.parse(uriStr);
        mp.setFallbackUri(getApplicationContext(), parsedUri);
        File seekCache = new File(getCacheDir(), "sonora_seekable_active.m4a");
        if (uriStr.equals(activeSeekableSourceUri) && seekCache.exists() && seekCache.length() > 512L) {
            try (FileInputStream fis = new FileInputStream(seekCache)) {
                mp.setDataSource(fis.getFD());
                return;
            } catch (Throwable ignored) {}
        }

        boolean dataSourceSet = false;
        ParcelFileDescriptor pfd = null;
        try {
            if ("file".equalsIgnoreCase(parsedUri.getScheme()) && parsedUri.getPath() != null) {
                File localFile = new File(parsedUri.getPath());
                if (localFile.exists()) {
                    pfd = ParcelFileDescriptor.open(localFile, ParcelFileDescriptor.MODE_READ_ONLY);
                }
            } else if (parsedUri.getScheme() == null) {
                File localFile = new File(uriStr);
                if (localFile.exists()) {
                    pfd = ParcelFileDescriptor.open(localFile, ParcelFileDescriptor.MODE_READ_ONLY);
                }
            } else if ("content".equalsIgnoreCase(parsedUri.getScheme())) {
                pfd = getContentResolver().openFileDescriptor(parsedUri, "r");
            }

            if (pfd != null) {
                if (OnlineAudioManager.isFragmentedMp4Descriptor(pfd.getFileDescriptor())) {
                    if (OnlineAudioManager.remuxDescriptorToSeekableM4a(pfd.getFileDescriptor(), seekCache)
                            && seekCache.exists()
                            && seekCache.length() > 512L) {
                        activeSeekableSourceUri = uriStr;
                        try (FileInputStream fis = new FileInputStream(seekCache)) {
                            mp.setDataSource(fis.getFD());
                            dataSourceSet = true;
                        }
                    }
                }
                if (!dataSourceSet) {
                    cleanupSeekableCacheFile();
                    try {
                        Os.lseek(pfd.getFileDescriptor(), 0L, OsConstants.SEEK_SET);
                    } catch (Throwable ignored) {}
                    mp.setDataSource(pfd.getFileDescriptor());
                    dataSourceSet = true;
                }
            }
        } catch (Throwable ignored) {
        } finally {
            if (pfd != null) {
                try { pfd.close(); } catch (Throwable ignored) {}
            }
        }

        if (!dataSourceSet) {
            cleanupSeekableCacheFile();
            mp.setDataSource(getApplicationContext(), parsedUri);
        }
    }

    private synchronized void loadCurrentTrack(final boolean autoPlay) {
        pausedByZeroVolume = false;
        flushPlaybackStats(true, false);
        currentLoadCounted = false;
        lastStatTickElapsedMs = 0L;
        activeStatTrackId = "";
        pendingSeekTargetMs = -1L;
        pendingSeekUntilElapsedMs = 0L;

        if (currentIndex < 0 || currentIndex >= queue.size()) return;
        final TrackItem item = queue.get(currentIndex);
        abStartMs = -1L;
        abEndMs = -1L;

        releaseMediaPlayer();
        isPrepared = false;
        desiredPlaying = autoPlay;
        desiredPlayingSinceElapsedMs = autoPlay ? SystemClock.elapsedRealtime() : 0L;

        try {
            mediaPlayer = new HybridRustPlayer();
            mediaPlayer.setWakeMode(getApplicationContext(), PowerManager.PARTIAL_WAKE_LOCK);
            mediaPlayer.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build());
            if (sharedAudioSessionId > 0) {
                try {
                    mediaPlayer.setAudioSessionId(sharedAudioSessionId);
                } catch (Throwable ignored) {}
            }

            if (item.uri != null) {
                prepareDataSourceWithSeekRepair(mediaPlayer, item.uri);
            }

            mediaPlayer.setOnSeekCompleteListener(mp -> {
                synchronized (MusicService.this) {
                    long target = pendingSeekTargetMs;
                    pendingSeekUntilElapsedMs = 0L;
                    pendingSeekTargetMs = -1L;
                    try {
                        if (isPrepared && mp == mediaPlayer) {
                            long cur = Math.max(0L, mp.getCurrentPosition());
                            if (cur > 0L || target <= 250L) {
                                lastKnownPositionMs = cur;
                            }
                        }
                    } catch (Exception ignored) {}
                    updatePlaybackStateOnly();
                }
                notifyWeb("seek_changed");
            });

            mediaPlayer.setOnPreparedListener(mp -> {
                isPrepared = true;
                if (item.durationMs <= 0) {
                    item.durationMs = mp.getDuration();
                }
                if (pendingColdResumePosMs > 200L) {
                    long dur = item.durationMs > 0 ? item.durationMs : mp.getDuration();
                    long targetSeek = pendingColdResumePosMs;
                    if (dur > 2500L && targetSeek >= dur - 400L) {
                        targetSeek = Math.max(0L, dur - 1200L);
                    }
                    pendingColdResumePosMs = 0L;
                    performAccurateSeek(mp, targetSeek);
                }
                if (sharedAudioSessionId <= 0 || equalizer == null || loudnessEnhancer == null) {
                    setupAudioEffects(mp.getAudioSessionId());
                } else {
                    applyAudioEffects();
                    applyLoudnessBoost();
                }
                mp.setVolume(volume, volume);
                if (autoPlay) {
                    requestFocusAndStart();
                } else {
                    persistWidgetPlaybackState(false);
                    updateSessionAndNotification();
                    publishMediaNotificationSafe();
                    notifyWeb("track_loaded");
                }
            });

            mediaPlayer.setOnCompletionListener(mp -> {
                synchronized (MusicService.this) {
                    if (mp != mediaPlayer) return;
                    flushPlaybackStats(true, false);
                    mainHandler.removeCallbacks(tailDrainRunnable);
                    mainHandler.removeCallbacks(gapStartRunnable);
                    isTrackGapPending = false;

                    // Keep MediaPlayer untouched in PlaybackCompleted state until AudioFlinger
                    // Deep Buffer + Bluetooth A2DP sink buffer (780ms BT / 420ms speaker) have
                    // completely finished playing the final frames of the song!
                    long drainMs = hasActiveBluetoothOutput() ? 780L : 420L;
                    lastTailDrainDurationMs = drainMs;
                    isTailDrainPending = true;
                    acquireGapWakeLock(drainMs + Math.max(0, trackGapMs) + 1500L);
                    mainHandler.postDelayed(tailDrainRunnable, drainMs);
                }
            });

            mediaPlayer.setOnErrorListener((mp, what, extra) -> {
                desiredPlaying = false;
                desiredPlayingSinceElapsedMs = 0L;
                isPrepared = false;
                updatePlaybackStateOnly();
                notifyWeb("playback_error");
                return true;
            });

            mediaPlayer.prepareAsync();
        } catch (Exception e) {
            desiredPlaying = false;
            desiredPlayingSinceElapsedMs = 0L;
            isPrepared = false;
            notifyWeb("playback_error");
        }
    }

    private void requestFocusAndStart() {
        if (mediaPlayer == null || !isPrepared) return;
        desiredPlaying = true;
        desiredPlayingSinceElapsedMs = SystemClock.elapsedRealtime();
        if (audioManager != null && focusRequest != null) {
            audioManager.requestAudioFocus(focusRequest);
        }
        registerNoisyReceiver();
        applyPlaybackSpeed(true);
        if (!mediaPlayer.isPlaying()) {
            mediaPlayer.start();
        }
        flushPlaybackStats(true, false);
        startOrUpdateForeground();
        notifyWeb("state_changed");
        mainHandler.postDelayed(this::updatePlaybackStateOnly, 180L);
    }

    private void applyPlaybackSpeed(boolean forcePlay) {
        if (mediaPlayer == null || !isPrepared) return;
        try {
            if (forcePlay || mediaPlayer.isPlaying() || Math.abs(playbackSpeed - 1.0f) > 0.01f) {
                boolean wasPlaying = mediaPlayer.isPlaying();
                PlaybackParams params = mediaPlayer.getPlaybackParams();
                params.setSpeed(playbackSpeed);
                mediaPlayer.setPlaybackParams(params);
                if (!forcePlay && !wasPlaying) {
                    mediaPlayer.pause();
                }
            }
        } catch (Exception ignored) {}
    }

    private void setupAudioEffects(int sessionId) {
        releaseAudioEffects();
        if (sessionId <= 0) return;
        try {
            equalizer = new Equalizer(0, sessionId);
            bassBoost = new BassBoost(0, sessionId);
        } catch (Exception ignored) {}
        try {
            loudnessEnhancer = new LoudnessEnhancer(sessionId);
        } catch (Exception ignored) {}
        applyAudioEffects();
        applyLoudnessBoost();
    }

    private void applyLoudnessBoost() {
        try {
            if (loudnessEnhancer != null) {
                // Keep enabled on sharedAudioSessionId (0 mB = 1.000x unity pass-through when boost == 0)
                // so Android AudioPolicyManager uses clean software MediaCodec PCM instead of vendor
                // compressed DSP OffloadThread (which truncates VBR MP3/M4A track endings).
                int gainMb = volumeBoostPercent > 0 ? Math.min(1600, volumeBoostPercent * 14) : 0;
                loudnessEnhancer.setTargetGain(gainMb);
                loudnessEnhancer.setEnabled(true);
            }
        } catch (Exception ignored) {}
    }

    private void applyAudioEffects() {
        // 1. Configure Native Rust Zero-Alloc Studio DSP (10-band Parametric EQ + Exciter + Widener + Crossfeed + Limiter)
        RustCore.configureDspSafe(
                eqEnabled,
                eqBandsPercent,
                preampDb,
                bassBoostPercent,
                stereoWidthPercent,
                crossfeedPercent,
                limiterEnabled
        );

        boolean rustActive = mediaPlayer != null && mediaPlayer.isUsingRustEngine();
        try {
            if (equalizer != null) {
                if (rustActive) {
                    equalizer.setEnabled(false);
                } else {
                    equalizer.setEnabled(eqEnabled);
                    short bands = equalizer.getNumberOfBands();
                    short[] range = equalizer.getBandLevelRange();
                    if (range != null && range.length == 2) {
                        int minMb = range[0];
                        int maxMb = range[1];
                        int count = Math.min(bands, eqBandsPercent.length);
                        for (short b = 0; b < count; b++) {
                            int srcIdx = eqBandsPercent.length >= 10 ? Math.min(9, b * 2) : b;
                            int pct = Math.max(-100, Math.min(100, eqBandsPercent[srcIdx]));
                            short level = (pct >= 0)
                                    ? (short) ((pct / 100.0f) * maxMb)
                                    : (short) ((-pct / 100.0f) * minMb);
                            equalizer.setBandLevel(b, level);
                        }
                    }
                }
            }
            if (bassBoost != null) {
                boolean bbOn = !rustActive && eqEnabled && bassBoostPercent > 0;
                bassBoost.setEnabled(bbOn);
                if (bbOn && bassBoost.getStrengthSupported()) {
                    short strength = (short) Math.max(0, Math.min(1000, bassBoostPercent * 10));
                    bassBoost.setStrength(strength);
                }
            }
        } catch (Exception ignored) {}
    }

    public synchronized void resumePlayback() {
        pausedByZeroVolume = false;
        cancelTrackGap();
        if (mediaPlayer == null) {
            if (currentIndex >= 0 && currentIndex < queue.size()) {
                loadCurrentTrack(true);
            }
            return;
        }
        if (isPrepared && !mediaPlayer.isPlaying()) {
            requestFocusAndStart();
        }
    }

    public synchronized void pausePlayback() {
        pausedByZeroVolume = false;
        desiredPlaying = false;
        desiredPlayingSinceElapsedMs = 0L;
        cancelTrackGap();
        flushPlaybackStats(true, false);
        if (mediaPlayer != null && isPrepared) {
            try {
                lastKnownPositionMs = Math.max(0L, mediaPlayer.getCurrentPosition());
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.pause();
                }
            } catch (Exception ignored) {}
        }
        lastStatTickElapsedMs = 0L;
        activeStatTrackId = "";
        unregisterNoisyReceiver();
        persistWidgetPlaybackState(true);
        updateSessionAndNotification();
        publishMediaNotificationSafe();
        notifyWeb("state_changed");
    }

    public synchronized void togglePlayback() {
        if (isPlaying()) {
            pausePlayback();
        } else {
            resumePlayback();
        }
    }

    public synchronized void skipToNext(boolean manual) {
        cancelTrackGap();
        if (queue.isEmpty()) return;
        int nextIdx = -1;
        if (currentIndex + 1 < queue.size()) {
            nextIdx = currentIndex + 1;
        } else if ("all".equals(repeatMode) || manual) {
            nextIdx = 0;
        }

        if (nextIdx >= 0) {
            pendingColdResumePosMs = 0L;
            lastKnownPositionMs = 0L;
            currentIndex = nextIdx;
            if (!manual && trackGapMs > 0) {
                // Natural track end -> load next track at 00:00 and wait trackGapMs (default 1.5s) of calm silence!
                isTrackGapPending = true;
                acquireGapWakeLock(trackGapMs + 1200L);
                loadCurrentTrack(false);
                mainHandler.postDelayed(gapStartRunnable, trackGapMs);
            } else {
                loadCurrentTrack(true);
            }
        } else {
            pausePlayback();
            seekToMs(0);
            notifyWeb("queue_ended");
        }
    }

    public synchronized void skipToPrev() {
        cancelTrackGap();
        if (queue.isEmpty()) return;
        if (restartOnPrevThreshold && getPositionMs() > 3500) {
            seekToMs(0);
            return;
        }
        skipToPrevTrackDirect();
    }

    public synchronized void skipToPrevTrackDirect() {
        cancelTrackGap();
        if (queue.isEmpty()) return;
        pendingColdResumePosMs = 0L;
        lastKnownPositionMs = 0L;
        if (currentIndex - 1 >= 0) {
            currentIndex--;
        } else {
            currentIndex = queue.size() - 1;
        }
        loadCurrentTrack(true);
    }

    public synchronized void seekToMs(long ms) {
        boolean wasDrainingTail = isTailDrainPending;
        if (wasDrainingTail) {
            cancelTrackGap();
        }
        if (mediaPlayer != null && isPrepared) {
            try {
                pendingColdResumePosMs = 0L;
                long dur = getDurationMs();
                long target = Math.max(0L, dur > 0 ? Math.min(ms, dur) : ms);
                performAccurateSeek(mediaPlayer, target);
                if (wasDrainingTail && target < Math.max(0L, dur - 300L)) {
                    requestFocusAndStart();
                }
                lastWidgetDisplayedSec = -1L;
                lastWidgetPermille = -10;
                updatePlaybackStateOnly();
                persistWidgetPlaybackState(false);
                if (SonoraWidgetProvider.hasAnyActiveWidgets(getApplicationContext())) {
                    SonoraWidgetProvider.updateWidgetsProgressSmooth(getApplicationContext(), target, dur);
                }
                notifyWeb("seek_changed");
            } catch (Exception ignored) {}
        } else if (!queue.isEmpty()) {
            long dur = getDurationMs();
            pendingColdResumePosMs = Math.max(0L, dur > 0 ? Math.min(ms, dur) : ms);
            lastKnownPositionMs = pendingColdResumePosMs;
            persistWidgetPlaybackState(false);
            if (SonoraWidgetProvider.hasAnyActiveWidgets(getApplicationContext())) {
                SonoraWidgetProvider.updateWidgetsProgressSmooth(getApplicationContext(), pendingColdResumePosMs, dur);
            }
            notifyWeb("seek_changed");
        }
    }

    public synchronized void skipByMs(long deltaMs) {
        seekToMs(getPositionMs() + deltaMs);
    }

    public synchronized void setRepeatMode(String mode) {
        if ("one".equals(mode) || "all".equals(mode) || "off".equals(mode)) {
            this.repeatMode = mode;
            getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, MODE_PRIVATE)
                    .edit()
                    .putString("repeatMode", mode)
                    .apply();
            SonoraWidgetProvider.updateAllWidgets(getApplicationContext());
        }
    }

    public synchronized void setRestartOnPrev(boolean enabled) {
        this.restartOnPrevThreshold = enabled;
    }

    public synchronized void setSkipStepSec(int sec) {
        int clamped = Math.max(3, Math.min(120, sec));
        this.skipStepMs = clamped * 1000;
        getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, MODE_PRIVATE)
                .edit()
                .putInt("skipStepSec", clamped)
                .apply();
    }

    public synchronized void setTrackGapMs(int ms) {
        this.trackGapMs = Math.max(0, Math.min(5000, ms));
    }

    public synchronized void setPlaybackSpeed(float speed) {
        this.playbackSpeed = Math.max(0.5f, Math.min(2.0f, speed));
        if (mediaPlayer != null && isPrepared && mediaPlayer.isPlaying()) {
            applyPlaybackSpeed(false);
            updatePlaybackStateOnly();
        }
    }

    public synchronized void setVolumeLevel(float vol) {
        this.volume = Math.max(0.0f, Math.min(1.0f, vol));
        if (mediaPlayer != null && isPrepared) {
            mediaPlayer.setVolume(this.volume, this.volume);
        }
    }

    public synchronized void setExtendedVolume(float linearGain, int boostPct) {
        this.volume = Math.max(0.0f, Math.min(1.0f, linearGain));
        this.volumeBoostPercent = Math.max(0, Math.min(100, boostPct));
        if (mediaPlayer != null && isPrepared) {
            mediaPlayer.setVolume(this.volume, this.volume);
        }
        applyLoudnessBoost();
    }

    public synchronized void setEqualizerSettings(boolean enabled, int[] bandsPct, int bassPct) {
        this.eqEnabled = enabled;
        if (bandsPct != null && bandsPct.length > 0) {
            this.eqBandsPercent = bandsPct.clone();
        }
        this.bassBoostPercent = bassPct;
        applyAudioEffects();
    }

    public synchronized void setRustStudioDspSettings(
            boolean enabled,
            int[] bandsPct,
            float preampDbVal,
            int bassPct,
            int stereoWidthPct,
            int crossfeedPct,
            boolean limiterOn
    ) {
        this.eqEnabled = enabled;
        if (bandsPct != null && bandsPct.length > 0) {
            this.eqBandsPercent = bandsPct.clone();
        }
        this.preampDb = Math.max(-12.0f, Math.min(12.0f, preampDbVal));
        this.bassBoostPercent = Math.max(0, Math.min(100, bassPct));
        this.stereoWidthPercent = Math.max(40, Math.min(200, stereoWidthPct));
        this.crossfeedPercent = Math.max(0, Math.min(100, crossfeedPct));
        this.limiterEnabled = limiterOn;
        applyAudioEffects();
    }

    public synchronized void setSleepTimer(int minutes, boolean atTrackEnd) {
        this.stopAtTrackEnd = atTrackEnd;
        this.sleepDeadlineMs = minutes > 0
                ? System.currentTimeMillis() + (minutes * 60_000L)
                : 0L;
    }

    public synchronized void setAbLoop(long startMs, long endMs) {
        this.abStartMs = startMs;
        this.abEndMs = endMs;
    }

    public synchronized boolean isPlaying() {
        return isTailDrainPending || isTrackGapPending || desiredPlaying || isMediaActuallyPlaying();
    }

    public synchronized long getPositionMs() {
        try {
            if (pendingSeekTargetMs >= 0L && SystemClock.elapsedRealtime() < pendingSeekUntilElapsedMs) {
                return pendingSeekTargetMs;
            }
            if (mediaPlayer != null && isPrepared) {
                long cur = Math.max(0L, mediaPlayer.getCurrentPosition());
                if (cur > 0L || mediaPlayer.isPlaying()) {
                    lastKnownPositionMs = cur;
                    return cur;
                }
                if (lastKnownPositionMs > 0L) {
                    return lastKnownPositionMs;
                }
                return 0L;
            }
            if (pendingColdResumePosMs > 0L) {
                return pendingColdResumePosMs;
            }
            return Math.max(0L, lastKnownPositionMs);
        } catch (Exception e) {
            return Math.max(0L, lastKnownPositionMs);
        }
    }

    public synchronized long getDurationMs() {
        try {
            if (mediaPlayer != null && isPrepared) {
                int d = mediaPlayer.getDuration();
                if (d > 0) return d;
            }
            if (currentIndex >= 0 && currentIndex < queue.size()) {
                return queue.get(currentIndex).durationMs;
            }
        } catch (Exception ignored) {}
        return 0L;
    }

    public synchronized String getFastTickJsonString() {
        String tid = "";
        int qLen = queue.size();
        if (currentIndex >= 0 && currentIndex < qLen) {
            TrackItem curTi = queue.get(currentIndex);
            if (curTi != null && curTi.id != null) {
                tid = curTi.id;
            }
        }
        long remSec = 0L;
        if (sleepDeadlineMs > 0L) {
            remSec = Math.max(0L, (sleepDeadlineMs - System.currentTimeMillis()) / 1000L);
        }
        StringBuilder sb = new StringBuilder(140);
        sb.append("{\"playing\":").append(isPlaying())
          .append(",\"positionMs\":").append(getPositionMs())
          .append(",\"durationMs\":").append(getDurationMs())
          .append(",\"index\":").append(currentIndex)
          .append(",\"qLen\":").append(qLen)
          .append(",\"trackId\":").append(JSONObject.quote(tid))
          .append(",\"sleepRemainingSec\":").append(remSec)
          .append(",\"stopAtTrackEnd\":").append(stopAtTrackEnd)
          .append(",\"abStartMs\":").append(abStartMs)
          .append(",\"abEndMs\":").append(abEndMs)
          .append('}');
        return sb.toString();
    }

    public synchronized JSONObject getStateJson() {
        JSONObject o = new JSONObject();
        try {
            o.put("playing", isPlaying());
            o.put("positionMs", getPositionMs());
            o.put("durationMs", getDurationMs());
            o.put("index", currentIndex);
            o.put("repeatMode", repeatMode);
            o.put("shuffled", isQueueShuffled);
            o.put("speed", playbackSpeed);
            if (currentIndex >= 0 && currentIndex < queue.size()) {
                TrackItem curTi = queue.get(currentIndex);
                o.put("trackId", curTi.id);
                o.put("currentTrack", curTi.toJson());
            } else {
                o.put("trackId", "");
            }
            JSONArray qIds = new JSONArray();
            for (TrackItem ti : queue) {
                if (ti != null && ti.id != null) qIds.put(ti.id);
            }
            o.put("queueIds", qIds);
            long remSec = 0L;
            if (sleepDeadlineMs > 0L) {
                remSec = Math.max(0L, (sleepDeadlineMs - System.currentTimeMillis()) / 1000L);
            }
            o.put("sleepRemainingSec", remSec);
            o.put("stopAtTrackEnd", stopAtTrackEnd);
            o.put("abStartMs", abStartMs);
            o.put("abEndMs", abEndMs);
            o.put("audioOutput", getAudioOutputStateJson());
        } catch (Exception ignored) {}
        return o;
    }

    public synchronized int getQueueSize() {
        return queue.size();
    }

    public synchronized JSONArray getFullQueueJson() {
        JSONArray arr = new JSONArray();
        for (TrackItem ti : queue) {
            if (ti != null) arr.put(ti.toJson());
        }
        return arr;
    }

    public synchronized boolean reorderQueueByIds(JSONArray idsArr, int newIndex) {
        try {
            if (idsArr == null || idsArr.length() == 0 || queue.isEmpty()) {
                return false;
            }
            if (idsArr.length() != queue.size()) {
                return false;
            }
            String activeId = (currentIndex >= 0 && currentIndex < queue.size())
                    ? queue.get(currentIndex).id : "";

            Map<String, TrackItem> byId = new HashMap<>(queue.size() * 2);
            for (TrackItem item : queue) {
                if (item != null && item.id != null) {
                    byId.put(item.id, item);
                }
            }

            List<TrackItem> reordered = new ArrayList<>(idsArr.length());
            for (int i = 0; i < idsArr.length(); i++) {
                String id = idsArr.optString(i, "");
                TrackItem found = byId.get(id);
                if (found == null) {
                    return false;
                }
                reordered.add(found);
            }

            queue.clear();
            queue.addAll(reordered);

            if (!activeId.isEmpty()) {
                int resolvedIdx = -1;
                if (newIndex >= 0 && newIndex < queue.size()
                        && activeId.equals(queue.get(newIndex).id)) {
                    resolvedIdx = newIndex;
                } else {
                    for (int i = 0; i < queue.size(); i++) {
                        if (activeId.equals(queue.get(i).id)) {
                            resolvedIdx = i;
                            break;
                        }
                    }
                }
                if (resolvedIdx >= 0) {
                    currentIndex = resolvedIdx;
                } else if (newIndex >= 0 && newIndex < queue.size()) {
                    currentIndex = newIndex;
                }
            } else if (newIndex >= 0 && newIndex < queue.size()) {
                currentIndex = newIndex;
            }

            persistWidgetQueueSnapshot();
            updateSessionAndNotification();
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public synchronized void syncQueueMetadata(JSONArray arr, int newIndex) {
        try {
            List<TrackItem> updated = new ArrayList<>();
            for (int i = 0; i < arr.length(); i++) {
                updated.add(TrackItem.fromJson(arr.getJSONObject(i)));
            }
            queue.clear();
            queue.addAll(updated);
            if (queue.isEmpty()) {
                currentIndex = -1;
                releaseMediaPlayer();
                persistWidgetQueueSnapshot();
                SonoraWidgetProvider.updateAllWidgets(getApplicationContext());
                return;
            }
            if (newIndex >= 0 && newIndex < queue.size()) {
                currentIndex = newIndex;
            } else {
                currentIndex = Math.min(currentIndex, queue.size() - 1);
            }
            persistWidgetQueueSnapshot();
            updateSessionAndNotification();
        } catch (Exception ignored) {}
    }

    public synchronized void updateTrackMetadataById(
            String trackId,
            String title,
            String artist,
            String album,
            String artUrl
    ) {
        if (trackId == null || trackId.isEmpty()) return;
        boolean touchedCurrent = false;
        for (int i = 0; i < queue.size(); i++) {
            TrackItem item = queue.get(i);
            if (item != null && trackId.equals(item.id)) {
                if (title != null && !title.isEmpty()) item.title = title;
                if (artist != null && !artist.isEmpty()) item.artist = artist;
                if (album != null && !album.isEmpty()) item.album = album;
                if (artUrl != null) item.artUrl = artUrl;
                if (i == currentIndex) touchedCurrent = true;
            }
        }
        if (touchedCurrent) {
            persistWidgetQueueSnapshot();
            updateSessionAndNotification();
        }
    }

    /**
     * Temporarily releases MediaPlayer file handle if the track being rewritten on disk
     * is the active track, returning {1, wasPlaying, positionMs} so it can seamlessly resume.
     */
    public synchronized long[] suspendActiveTrackForFileRewrite(String trackId, String uriStr) {
        if (currentIndex < 0 || currentIndex >= queue.size()) return null;
        TrackItem cur = queue.get(currentIndex);
        if (cur == null) return null;
        boolean matchId = trackId != null && !trackId.isEmpty() && trackId.equals(cur.id);
        boolean matchUri = uriStr != null && !uriStr.isEmpty() && uriStr.equals(cur.uri);
        if (!matchId && !matchUri) return null;
        long wasPlaying = isPlaying() ? 1L : 0L;
        long posMs = Math.max(0L, getPositionMs());
        cancelTrackGap();
        releaseMediaPlayer();
        cleanupSeekableCacheFile();
        return new long[]{1L, wasPlaying, posMs};
    }

    public synchronized void resumeActiveTrackAfterFileRewrite(boolean autoPlay, long posMs) {
        if (currentIndex < 0 || currentIndex >= queue.size()) return;
        pendingColdResumePosMs = Math.max(0L, posMs);
        lastKnownPositionMs = pendingColdResumePosMs;
        loadCurrentTrack(autoPlay);
        persistWidgetQueueSnapshot();
        updateSessionAndNotification();
    }

    private void startOrUpdateForeground() {
        Notification notification = buildNotification();
        if (notification == null) return;
        try {
            if (!isForegroundStarted) {
                Intent selfIntent = new Intent(this, MusicService.class);
                startService(selfIntent);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
                } else {
                    startForeground(NOTIF_ID, notification);
                }
                isForegroundStarted = true;
            } else {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) nm.notify(NOTIF_ID, notification);
            }
        } catch (Exception ignored) {}
        updateMediaSessionMetadata();
        updatePlaybackStateOnly();
        persistWidgetPlaybackState();
        SonoraWidgetProvider.updateAllWidgets(getApplicationContext());
    }

    private void updateSessionAndNotification() {
        updateMediaSessionMetadata();
        updatePlaybackStateOnly();
        if (isForegroundStarted || !queue.isEmpty()) {
            publishMediaNotificationSafe();
        }
        try {
            notifyChildrenChanged(MEDIA_ROOT_ID);
        } catch (Throwable ignored) {}
        persistWidgetPlaybackState();
        SonoraWidgetProvider.updateAllWidgets(getApplicationContext());
    }

    private void updateMediaSessionMetadata() {
        if (mediaSession == null || currentIndex < 0 || currentIndex >= queue.size()) return;
        TrackItem t = queue.get(currentIndex);
        if (t == null) return;
        String mediaId = (t.id != null && !t.id.isEmpty()) ? t.id : ("track_" + currentIndex);
        String safeTitle = (t.title != null && !t.title.isEmpty()) ? t.title : "Sonora";
        String safeArtist = (t.artist != null && !t.artist.isEmpty()) ? t.artist : "Неизвестный исполнитель";
        String safeAlbum = (t.album != null) ? t.album : "";

        // Sync MediaSession queue BEFORE setMetadata so AOSP Bluetooth MediaPlayerWrapper.isMetadataSynced()
        // sees matching QueueItem(queueId == currentIndex, title, subtitle, mediaId) immediately!
        try {
            int total = queue.size();
            int start = Math.max(0, currentIndex - 20);
            int end = Math.min(total, start + 60);
            if (end - start < 60 && start > 0) {
                start = Math.max(0, end - 60);
            }
            List<MediaSession.QueueItem> sessionQueue = new ArrayList<>(end - start);
            for (int i = start; i < end; i++) {
                TrackItem qi = queue.get(i);
                if (qi == null) continue;
                String qMediaId = (qi.id != null && !qi.id.isEmpty()) ? qi.id : ("track_" + i);
                String qTitle = (qi.title != null && !qi.title.isEmpty()) ? qi.title : "Sonora";
                String qArtist = (qi.artist != null && !qi.artist.isEmpty()) ? qi.artist : "Неизвестный исполнитель";
                String qAlbum = (qi.album != null) ? qi.album : "";
                MediaDescription desc = new MediaDescription.Builder()
                        .setMediaId(qMediaId)
                        .setTitle(qTitle)
                        .setSubtitle(qArtist)
                        .setDescription(qAlbum)
                        .build();
                sessionQueue.add(new MediaSession.QueueItem(desc, (long) i));
            }
            mediaSession.setQueueTitle("Sonora");
            mediaSession.setQueue(sessionQueue);
        } catch (Throwable ignored) {}

        MediaMetadata.Builder mb = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_MEDIA_ID, mediaId)
                .putString(MediaMetadata.METADATA_KEY_TITLE, safeTitle)
                .putString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE, safeTitle)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, safeArtist)
                .putString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST, safeArtist)
                .putString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE, safeArtist)
                .putString(MediaMetadata.METADATA_KEY_ALBUM, safeAlbum)
                .putString(MediaMetadata.METADATA_KEY_DISPLAY_DESCRIPTION, safeAlbum)
                .putLong(MediaMetadata.METADATA_KEY_DURATION, Math.max(0L, getDurationMs()))
                .putLong(MediaMetadata.METADATA_KEY_TRACK_NUMBER, (long) (currentIndex + 1))
                .putLong(MediaMetadata.METADATA_KEY_NUM_TRACKS, (long) queue.size());

        Bitmap cover = loadNotificationArt(t);
        if (cover != null) {
            mb.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, cover);
            mb.putBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON, cover);
        }
        mediaSession.setMetadata(mb.build());
    }

    private boolean isCurrentTrackFavorite() {
        try {
            if (currentIndex < 0 || currentIndex >= queue.size()) return false;
            TrackItem t = queue.get(currentIndex);
            if (t == null || t.id == null || t.id.isEmpty()) return false;
            SharedPreferences sp = getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, MODE_PRIVATE);
            String raw = sp.getString("favIdsJson", "");
            if (raw == null || raw.isEmpty()) return false;
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                if (t.id.equals(arr.optString(i, ""))) return true;
            }
        } catch (Exception ignored) {}
        return false;
    }

    private synchronized void cycleRepeatFromShade() {
        String next = "all".equals(repeatMode)
                ? "one"
                : ("one".equals(repeatMode) ? "off" : "all");
        setRepeatMode(next);
        updateSessionAndNotification();
        notifyWeb("repeat_changed");
    }

    public synchronized void refreshNotificationOnly() {
        updatePlaybackStateOnly();
        if (isForegroundStarted) {
            Notification n = buildNotification();
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && n != null) {
                try { nm.notify(NOTIF_ID, n); } catch (Exception ignored) {}
            }
        }
    }

    private void updatePlaybackStateOnly() {
        if (mediaSession == null) return;
        boolean playing = isPlaying();
        lastReportedSessionPlaying = playing;
        lastSessionStatePushElapsedMs = SystemClock.elapsedRealtime();
        boolean isFav = isCurrentTrackFavorite();
        long actions = PlaybackState.ACTION_PLAY
                | PlaybackState.ACTION_PAUSE
                | PlaybackState.ACTION_PLAY_PAUSE
                | PlaybackState.ACTION_SKIP_TO_NEXT
                | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                | PlaybackState.ACTION_SKIP_TO_QUEUE_ITEM
                | PlaybackState.ACTION_PLAY_FROM_MEDIA_ID
                | PlaybackState.ACTION_PLAY_FROM_SEARCH
                | PlaybackState.ACTION_PREPARE
                | PlaybackState.ACTION_SEEK_TO
                | PlaybackState.ACTION_FAST_FORWARD
                | PlaybackState.ACTION_REWIND
                | PlaybackState.ACTION_STOP;

        boolean isEn = "en".equalsIgnoreCase(
                getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, Context.MODE_PRIVATE)
                        .getString("app_lang", "ru")
        );

        // Widget-matched controls in Android 11-15 / MIUI / HyperOS system media shade:
        // Slot 1 (left of Prev): Favorite ♥ | Center: Prev, Play/Pause, Next | Slot 2 (right of Next): Shuffle ⇄
        // Plus Repeat ↻ and Close ✕ in extended/overflow actions.
        PlaybackState.CustomAction favAction = new PlaybackState.CustomAction.Builder(
                ACTION_NOTIF_FAV,
                isFav
                        ? (isEn ? "Remove from Favorites" : "Убрать из избранного")
                        : (isEn ? "Add to Favorites" : "В избранное"),
                isFav ? R.drawable.ic_notif_fav_on : R.drawable.ic_notif_fav_off
        ).build();

        PlaybackState.CustomAction shuffleAction = new PlaybackState.CustomAction.Builder(
                ACTION_NOTIF_SHUFFLE,
                isQueueShuffled
                        ? (isEn ? "Shuffled" : "Перемешано")
                        : (isEn ? "Shuffle" : "Перемешать"),
                isQueueShuffled ? R.drawable.ic_notif_shuffle_on : R.drawable.ic_notif_shuffle_off
        ).build();

        int repIcon = "one".equals(repeatMode)
                ? R.drawable.ic_notif_repeat_one
                : ("all".equals(repeatMode) ? R.drawable.ic_notif_repeat_all : R.drawable.ic_notif_repeat_off);
        String repLabel = isEn
                ? ("one".equals(repeatMode) ? "Repeat track" : ("all".equals(repeatMode) ? "Repeat all" : "Repeat off"))
                : ("one".equals(repeatMode) ? "Повтор трека" : ("all".equals(repeatMode) ? "Повтор всех" : "Без повтора"));
        PlaybackState.CustomAction repeatAction = new PlaybackState.CustomAction.Builder(
                ACTION_NOTIF_REPEAT,
                repLabel,
                repIcon
        ).build();

        PlaybackState.CustomAction closeAction = new PlaybackState.CustomAction.Builder(
                ACTION_EXIT_APP,
                isEn ? "Close & exit" : "Закрыть и выйти",
                R.drawable.ic_notif_close
        ).build();

        long activeQueueId = (currentIndex >= 0 && currentIndex < queue.size())
                ? (long) currentIndex
                : MediaSession.QueueItem.UNKNOWN_ID;

        PlaybackState state = new PlaybackState.Builder()
                .setActions(actions)
                .setActiveQueueItemId(activeQueueId)
                .addCustomAction(favAction)
                .addCustomAction(shuffleAction)
                .addCustomAction(repeatAction)
                .addCustomAction(closeAction)
                .setState(
                        playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                        getPositionMs(),
                        playing ? playbackSpeed : 0f
                )
                .build();
        mediaSession.setPlaybackState(state);
    }

    private Bitmap loadNotificationArt(TrackItem t) {
        return loadTrackArtStatic(getApplicationContext(), t);
    }

    public static Bitmap loadTrackArtStatic(Context context, TrackItem t) {
        if (context == null || t == null) return null;
        if ("__none__".equals(t.artUrl)) return null;
        try {
            // 0. Custom cover file saved in app internal storage (/custom_art/<fileName>)
            if (t.artUrl != null && t.artUrl.contains("/custom_art/")) {
                int idx = t.artUrl.lastIndexOf("/custom_art/");
                String filePart = t.artUrl.substring(idx + "/custom_art/".length());
                int qIdx = filePart.indexOf('?');
                if (qIdx >= 0) filePart = filePart.substring(0, qIdx);
                filePart = new File(filePart).getName();
                File coverFile = new File(new File(context.getFilesDir(), "covers"), filePart);
                if (coverFile.exists() && coverFile.isFile()) {
                    Bitmap bmp = BitmapFactory.decodeFile(coverFile.getAbsolutePath());
                    if (bmp != null) return bmp;
                }
            }
            // 1. Custom base64 cover set by user
            if (t.artUrl != null && t.artUrl.startsWith("data:image/")) {
                int comma = t.artUrl.indexOf(',');
                if (comma > 0) {
                    byte[] decoded = Base64.decode(t.artUrl.substring(comma + 1), Base64.DEFAULT);
                    return BitmapFactory.decodeByteArray(decoded, 0, decoded.length);
                }
            }
            // 2. Bundled starter cover image
            if (t.artUrl != null && t.artUrl.startsWith("img/")) {
                InputStream is = context.getAssets().open("www/" + t.artUrl);
                Bitmap bmp = BitmapFactory.decodeStream(is);
                is.close();
                if (bmp != null) return bmp;
            }
            // 3. Embedded ID3 / FLAC / MediaStore album cover
            byte[] raw = MediaScanner.loadCoverArtBytes(context, t.uri, t.albumId);
            if (raw != null && raw.length > 0) {
                return BitmapFactory.decodeByteArray(raw, 0, raw.length);
            }
        } catch (Exception ignored) {}
        try {
            return BitmapFactory.decodeResource(context.getResources(), R.mipmap.ic_launcher);
        } catch (Exception e) {
            return null;
        }
    }

    private Notification buildNotification() {
        if (currentIndex < 0 || currentIndex >= queue.size()) return null;
        TrackItem t = queue.get(currentIndex);
        boolean playing = isPlaying();
        lastNotifiedPlayingIcon = playing;
        boolean isFav = isCurrentTrackFavorite();

        Intent openApp = new Intent(this, MainActivity.class);
        openApp.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentPi = PendingIntent.getActivity(
                this, 10, openApp, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        PendingIntent favPi = buildServicePendingIntent(ACTION_NOTIF_FAV, 15);
        PendingIntent prevPi = buildServicePendingIntent(ACTION_PREV, 11);
        PendingIntent togglePi = buildServicePendingIntent(ACTION_TOGGLE, 12);
        PendingIntent nextPi = buildServicePendingIntent(ACTION_NEXT, 13);
        PendingIntent shufflePi = buildServicePendingIntent(ACTION_NOTIF_SHUFFLE, 16);
        PendingIntent exitPi = buildServicePendingIntent(ACTION_EXIT_APP, 14);

        // Widget-matched 5-button layout in expanded shade (Fav, Prev, Play/Pause, Next, Shuffle)
        // and Prev / Play/Pause / Next in compact shade!
        Notification.MediaStyle style = new Notification.MediaStyle()
                .setMediaSession(mediaSession.getSessionToken())
                .setShowActionsInCompactView(1, 2, 3);

        boolean isEn = "en".equalsIgnoreCase(
                getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, Context.MODE_PRIVATE)
                        .getString("app_lang", "ru")
        );

        String repBadge = isEn
                ? ("one".equals(repeatMode) ? "Repeat 1" : ("all".equals(repeatMode) ? "Repeat all" : "No repeat"))
                : ("one".equals(repeatMode) ? "Повтор 1" : ("all".equals(repeatMode) ? "Повтор всех" : "Без повтора"));
        String shufBadge = isQueueShuffled ? (isEn ? " • Shuffled" : " • Перемешано") : "";
        String subLine = (t.album != null && !t.album.trim().isEmpty())
                ? (t.album + " • " + repBadge + shufBadge)
                : (repBadge + shufBadge);

        Notification.Builder nb = new Notification.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_music)
                .setContentTitle(t.title)
                .setContentText(t.artist)
                .setSubText(subLine)
                .setContentIntent(contentPi)
                .setDeleteIntent(exitPi)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(playing)
                .setOnlyAlertOnce(true)
                .setColorized(true)
                .setStyle(style)
                .addAction(new Notification.Action.Builder(
                        isFav ? R.drawable.ic_notif_fav_on : R.drawable.ic_notif_fav_off,
                        isFav
                                ? (isEn ? "Favorited" : "В избранном")
                                : (isEn ? "Favorite" : "В избранное"),
                        favPi).build())
                .addAction(new Notification.Action.Builder(
                        R.drawable.ic_notif_prev, isEn ? "Prev" : "Назад", prevPi).build())
                .addAction(new Notification.Action.Builder(
                        playing ? R.drawable.ic_notif_pause : R.drawable.ic_notif_play,
                        playing ? (isEn ? "Pause" : "Пауза") : (isEn ? "Play" : "Играть"),
                        togglePi).build())
                .addAction(new Notification.Action.Builder(
                        R.drawable.ic_notif_next, isEn ? "Next" : "Далее", nextPi).build())
                .addAction(new Notification.Action.Builder(
                        isQueueShuffled ? R.drawable.ic_notif_shuffle_on : R.drawable.ic_notif_shuffle_off,
                        isQueueShuffled
                                ? (isEn ? "Shuffled" : "Перемешано")
                                : (isEn ? "Shuffle" : "Перемешать"),
                        shufflePi).build());

        Bitmap cover = loadNotificationArt(t);
        if (cover != null) {
            nb.setLargeIcon(cover);
        }
        return nb.build();
    }

    private PendingIntent buildServicePendingIntent(String action, int reqCode) {
        Intent i = new Intent(this, MusicService.class);
        i.setAction(action);
        return PendingIntent.getService(
                this, reqCode, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    /**
     * Stops music immediately, synchronously commits exact playback position to disk,
     * clears notification shade, closes MainActivity task, and shuts down app.
     */
    public synchronized void shutdownAndExitApp() {
        long finalPos = getPositionMs();
        pendingColdResumePosMs = finalPos;
        lastKnownPositionMs = finalPos;
        persistWidgetPlaybackState(true);
        flushPlaybackStats(true, true);
        unregisterNoisyReceiver();
        releaseMediaPlayer();
        if (audioManager != null && focusRequest != null) {
            try { audioManager.abandonAudioFocusRequest(focusRequest); } catch (Exception ignored) {}
        }
        if (mediaSession != null) {
            try {
                PlaybackState stopped = new PlaybackState.Builder()
                        .setState(PlaybackState.STATE_STOPPED, finalPos, 0f)
                        .build();
                mediaSession.setPlaybackState(stopped);
                mediaSession.setActive(false);
            } catch (Exception ignored) {}
        }
        try {
            stopForeground(true);
        } catch (Exception ignored) {}
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            try { nm.cancel(NOTIF_ID); } catch (Exception ignored) {}
        }
        isForegroundStarted = false;
        SonoraWidgetProvider.updateAllWidgets(getApplicationContext());

        notifyWeb("exit_app");
        stopSelf();

        mainHandler.postDelayed(() -> {
            android.os.Process.killProcess(android.os.Process.myPid());
            System.exit(0);
        }, 180);
    }

    public synchronized void flushStateSynchronously() {
        long pos = getPositionMs();
        if (!isPlaying() && pos > 0L) {
            pendingColdResumePosMs = pos;
        }
        lastKnownPositionMs = pos;
        persistWidgetPlaybackState(true);
        flushPlaybackStats(true, true);
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        synchronized (this) {
            long pos = getPositionMs();
            lastKnownPositionMs = pos;
            if (!isPlaying()) {
                pendingColdResumePosMs = pos;
            }
            persistWidgetPlaybackState(true);
            flushPlaybackStats(true, true);
        }
        SonoraWidgetProvider.updateAllWidgets(getApplicationContext());
        super.onTaskRemoved(rootIntent);
    }

    private int getEffectiveMusicStreamVolume() {
        if (audioManager == null) return 0;
        try {
            int cur = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    && audioManager.isStreamMute(AudioManager.STREAM_MUSIC)) {
                return 0;
            }
            return Math.max(0, cur);
        } catch (Exception e) {
            return 0;
        }
    }

    public synchronized void checkSystemVolumeZeroPause() {
        if (audioManager == null) return;
        int effectiveVol = getEffectiveMusicStreamVolume();
        if (lastMusicStreamVolume < 0) {
            lastMusicStreamVolume = effectiveVol;
            return;
        }
        int prevVol = lastMusicStreamVolume;
        lastMusicStreamVolume = effectiveVol;

        if (prevVol > 0 && effectiveVol == 0) {
            if (isPlaying()) {
                pausePlayback();
                pausedByZeroVolume = true;
                notifyWeb("system_volume_zero_paused");
            } else {
                pausedByZeroVolume = false;
                notifyWeb("system_volume_zero_idle");
            }
        } else if (prevVol == 0 && effectiveVol >= 1) {
            if (pausedByZeroVolume) {
                pausedByZeroVolume = false;
                if (!isPlaying()) {
                    resumePlaybackWithSoftFade();
                }
                notifyWeb("system_volume_resumed");
            } else {
                notifyWeb("system_volume_restored_idle");
            }
        }
    }

    private final BroadcastReceiver dynamicMediaButtonReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent == null || !Intent.ACTION_MEDIA_BUTTON.equals(intent.getAction())) return;
            KeyEvent event = null;
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    event = intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT, KeyEvent.class);
                } else {
                    event = intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
                }
            } catch (Exception ignored) {}
            if (event != null && dispatchHardwareMediaKeyEvent(event, "Broadcast")) {
                if (isOrderedBroadcast()) {
                    try { abortBroadcast(); } catch (Exception ignored) {}
                }
            }
        }
    };

    private void registerSystemVolumeWatchers() {
        if (volumeWatchersRegistered) return;
        lastMusicStreamVolume = getEffectiveMusicStreamVolume();
        try {
            IntentFilter mbFilter = new IntentFilter(Intent.ACTION_MEDIA_BUTTON);
            mbFilter.setPriority(2147483647);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(dynamicMediaButtonReceiver, mbFilter, Context.RECEIVER_EXPORTED);
            } else {
                registerReceiver(dynamicMediaButtonReceiver, mbFilter);
            }
            dynamicMediaButtonReceiverRegistered = true;
        } catch (Exception ignored) {}
        try {
            IntentFilter vf = new IntentFilter();
            vf.addAction(ACTION_VOLUME_CHANGED);
            vf.addAction(ACTION_STREAM_MUTE_CHANGED);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(systemVolumeReceiver, vf, Context.RECEIVER_EXPORTED);
            } else {
                registerReceiver(systemVolumeReceiver, vf);
            }
        } catch (Exception ignored) {}
        try {
            getContentResolver().registerContentObserver(
                    Settings.System.CONTENT_URI,
                    true,
                    systemVolumeObserver
            );
        } catch (Exception ignored) {}
        try {
            if (audioManager != null) {
                seedKnownHeadphoneDevices();
                deviceWatcherReady = false;
                audioManager.registerAudioDeviceCallback(audioDeviceCallback, mainHandler);
                mainHandler.post(() -> deviceWatcherReady = true);
            }
        } catch (Exception ignored) {}
        try {
            IntentFilter hf = new IntentFilter();
            hf.addAction(Intent.ACTION_HEADSET_PLUG);
            hf.addAction("android.bluetooth.a2dp.profile.action.CONNECTION_STATE_CHANGED");
            hf.addAction("android.bluetooth.headset.profile.action.CONNECTION_STATE_CHANGED");
            hf.addAction(BluetoothAdapter.ACTION_STATE_CHANGED);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(headphoneRouteReceiver, hf, Context.RECEIVER_EXPORTED);
            } else {
                registerReceiver(headphoneRouteReceiver, hf);
            }
        } catch (Exception ignored) {}
        volumeWatchersRegistered = true;
    }

    private void unregisterSystemVolumeWatchers() {
        if (!volumeWatchersRegistered) return;
        deviceWatcherReady = false;
        if (dynamicMediaButtonReceiverRegistered) {
            try {
                unregisterReceiver(dynamicMediaButtonReceiver);
            } catch (Exception ignored) {}
            dynamicMediaButtonReceiverRegistered = false;
        }
        try {
            unregisterReceiver(systemVolumeReceiver);
        } catch (Exception ignored) {}
        try {
            unregisterReceiver(headphoneRouteReceiver);
        } catch (Exception ignored) {}
        try {
            getContentResolver().unregisterContentObserver(systemVolumeObserver);
        } catch (Exception ignored) {}
        try {
            if (audioManager != null) {
                audioManager.unregisterAudioDeviceCallback(audioDeviceCallback);
            }
        } catch (Exception ignored) {}
        volumeWatchersRegistered = false;
    }

    private void registerNoisyReceiver() {
        if (noisyReceiverRegistered) return;
        try {
            IntentFilter filter = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(noisyReceiver, filter, Context.RECEIVER_EXPORTED);
            } else {
                registerReceiver(noisyReceiver, filter);
            }
            noisyReceiverRegistered = true;
        } catch (Exception ignored) {}
    }

    private void unregisterNoisyReceiver() {
        if (!noisyReceiverRegistered) return;
        try {
            unregisterReceiver(noisyReceiver);
        } catch (Exception ignored) {}
        noisyReceiverRegistered = false;
    }

    private void releaseAudioEffects() {
        if (loudnessEnhancer != null) {
            try { loudnessEnhancer.release(); } catch (Exception ignored) {}
            loudnessEnhancer = null;
        }
        if (equalizer != null) {
            try { equalizer.release(); } catch (Exception ignored) {}
            equalizer = null;
        }
        if (bassBoost != null) {
            try { bassBoost.release(); } catch (Exception ignored) {}
            bassBoost = null;
        }
    }

    private void releaseMediaPlayer() {
        desiredPlaying = false;
        desiredPlayingSinceElapsedMs = 0L;
        if (sharedAudioSessionId <= 0) {
            releaseAudioEffects();
        }
        if (mediaPlayer != null) {
            try {
                mediaPlayer.reset();
                mediaPlayer.release();
            } catch (Exception ignored) {}
            mediaPlayer = null;
        }
        isPrepared = false;
    }

    // ==================== HOME SCREEN WIDGET INTEGRATION & COLD-START RESTORE ====================

    public synchronized TrackItem getCurrentTrackForWidget() {
        if (currentIndex >= 0 && currentIndex < queue.size()) {
            return queue.get(currentIndex);
        }
        return null;
    }

    public synchronized String getRepeatModeForWidget() {
        return repeatMode != null ? repeatMode : "all";
    }

    public synchronized boolean isShuffledForWidget() {
        return isQueueShuffled;
    }

    public Bitmap loadCoverForWidget(TrackItem item) {
        return loadTrackArtStatic(getApplicationContext(), item);
    }

    public void notifyWidgetFavoriteChanged() {
        refreshNotificationOnly();
        notifyWeb("widget_favorite_changed");
    }

    public synchronized void setWidgetShuffleFromWeb(boolean shuffled, JSONArray preShuffleIdsArr) {
        this.isQueueShuffled = shuffled;
        this.preShuffleQueueIds.clear();
        if (preShuffleIdsArr != null) {
            for (int i = 0; i < preShuffleIdsArr.length(); i++) {
                String id = preShuffleIdsArr.optString(i, "");
                if (!id.isEmpty()) this.preShuffleQueueIds.add(id);
            }
        }
        persistWidgetQueueSnapshot();
        refreshNotificationOnly();
        SonoraWidgetProvider.updateAllWidgets(getApplicationContext());
    }

    private synchronized void loadWidgetModesFromPrefs() {
        try {
            SharedPreferences sp = getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, MODE_PRIVATE);
            String rep = sp.getString("repeatMode", "all");
            if ("one".equals(rep) || "all".equals(rep) || "off".equals(rep)) {
                this.repeatMode = rep;
            }
            this.isQueueShuffled = sp.getBoolean("isShuffled", false);
            this.skipStepMs = Math.max(3, Math.min(120, sp.getInt("skipStepSec", 15))) * 1000;
            this.hpAutoPause = sp.getBoolean("hp_auto_pause", true);
            this.hpAutoResume = sp.getBoolean("hp_auto_resume", false);
            this.hpButtonsEnabled = sp.getBoolean("hp_buttons_enabled", true);
            this.hpMultiClick = sp.getBoolean("hp_multi_click", true);
            String rawPre = sp.getString("preShuffleIdsJson", "");
            if (rawPre != null && !rawPre.isEmpty()) {
                JSONArray arr = new JSONArray(rawPre);
                preShuffleQueueIds.clear();
                for (int i = 0; i < arr.length(); i++) {
                    String id = arr.optString(i, "");
                    if (!id.isEmpty()) preShuffleQueueIds.add(id);
                }
            }
        } catch (Exception ignored) {}
    }

    private synchronized void persistWidgetQueueSnapshot() {
        try {
            SharedPreferences sp = getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, MODE_PRIVATE);
            SharedPreferences.Editor ed = sp.edit();
            JSONArray qArr = new JSONArray();
            int total = queue.size();
            int limit = Math.min(total, 260);
            int start = 0;
            if (total > limit && currentIndex > limit / 2) {
                start = Math.min(total - limit, currentIndex - limit / 2);
            }
            int savedCurIdx = 0;
            for (int i = start; i < start + limit; i++) {
                TrackItem ti = queue.get(i);
                if (ti == null) continue;
                if (i == currentIndex) savedCurIdx = qArr.length();
                JSONObject jo = ti.toJson();
                if (i != currentIndex && ti.artUrl != null && ti.artUrl.startsWith("data:image/")) {
                    jo.put("artUrl", "");
                }
                qArr.put(jo);
            }
            JSONArray preArr = new JSONArray();
            for (String id : preShuffleQueueIds) {
                preArr.put(id);
            }
            ed.putString("queueJson", qArr.toString());
            ed.putInt("queueIndex", savedCurIdx);
            ed.putBoolean("isShuffled", isQueueShuffled);
            ed.putString("preShuffleIdsJson", preArr.toString());
            ed.putString("repeatMode", repeatMode);
            if (currentIndex >= 0 && currentIndex < queue.size()) {
                TrackItem cur = queue.get(currentIndex);
                ed.putString("curId", cur.id != null ? cur.id : "");
                ed.putString("curTitle", cur.title != null ? cur.title : "");
                ed.putString("curArtist", cur.artist != null ? cur.artist : "");
                ed.putString("curAlbum", cur.album != null ? cur.album : "");
                ed.putString("curUri", cur.uri != null ? cur.uri : "");
                ed.putString("curArtUrl", cur.artUrl != null ? cur.artUrl : "");
                ed.putLong("curAlbumId", cur.albumId);
                ed.putLong("curDurationMs", getDurationMs());
                ed.putLong("curPositionMs", getPositionMs());
            }
            ed.apply();
        } catch (Exception ignored) {}
    }

    private synchronized void persistWidgetPlaybackState() {
        persistWidgetPlaybackState(false);
    }

    private synchronized void persistWidgetPlaybackState(boolean syncCommit) {
        try {
            if (currentIndex < 0 || currentIndex >= queue.size()) return;
            TrackItem cur = queue.get(currentIndex);
            long pos = getPositionMs();
            SharedPreferences.Editor ed = getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, MODE_PRIVATE)
                    .edit()
                    .putString("curId", cur.id != null ? cur.id : "")
                    .putString("curTitle", cur.title != null ? cur.title : "")
                    .putString("curArtist", cur.artist != null ? cur.artist : "")
                    .putString("curAlbum", cur.album != null ? cur.album : "")
                    .putString("curUri", cur.uri != null ? cur.uri : "")
                    .putString("curArtUrl", cur.artUrl != null ? cur.artUrl : "")
                    .putLong("curAlbumId", cur.albumId)
                    .putLong("curDurationMs", getDurationMs())
                    .putLong("curPositionMs", pos)
                    .putLong("savedAtEpochMs", System.currentTimeMillis())
                    .putString("repeatMode", repeatMode)
                    .putBoolean("isShuffled", isQueueShuffled);
            if (syncCommit) {
                ed.commit();
            } else {
                ed.apply();
            }
        } catch (Exception ignored) {}
    }

    private synchronized boolean restorePersistedQueueIfNeeded() {
        if (!queue.isEmpty()) return true;
        loadWidgetModesFromPrefs();
        try {
            SharedPreferences sp = getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, MODE_PRIVATE);
            String rawQ = sp.getString("queueJson", "");
            int savedIdx = sp.getInt("queueIndex", 0);
            if (rawQ != null && !rawQ.isEmpty()) {
                JSONArray arr = new JSONArray(rawQ);
                for (int i = 0; i < arr.length(); i++) {
                    TrackItem ti = TrackItem.fromJson(arr.getJSONObject(i));
                    if (ti != null && ti.uri != null && !ti.uri.isEmpty()) {
                        queue.add(ti);
                    }
                }
                if (!queue.isEmpty()) {
                    String savedId = sp.getString("curId", "");
                    int matchedIdx = -1;
                    if (savedId != null && !savedId.isEmpty()) {
                        for (int i = 0; i < queue.size(); i++) {
                            TrackItem ti = queue.get(i);
                            if (ti != null && savedId.equals(ti.id)) {
                                matchedIdx = i;
                                break;
                            }
                        }
                    }
                    currentIndex = (matchedIdx >= 0)
                            ? matchedIdx
                            : Math.max(0, Math.min(savedIdx, queue.size() - 1));
                    long savedPos = Math.max(0L, sp.getLong("curPositionMs", 0L));
                    if (savedPos > 200L) {
                        pendingColdResumePosMs = savedPos;
                        lastKnownPositionMs = savedPos;
                    }
                    return true;
                }
            }
        } catch (Exception ignored) {}

        // Fallback if user tapped Play on widget before ever opening Sonora
        try {
            List<TrackItem> scanned = MediaScanner.scanMediaStore(getApplicationContext());
            if (scanned != null && !scanned.isEmpty()) {
                queue.addAll(scanned);
                currentIndex = 0;
                persistWidgetQueueSnapshot();
                return true;
            }
        } catch (Exception ignored) {}
        return !queue.isEmpty();
    }

    private void handleWidgetCommandFromStart(String action) {
        synchronized (this) {
            restorePersistedQueueIfNeeded();
            if (!isForegroundStarted) {
                Notification n = buildNotification();
                if (n == null) {
                    n = new Notification.Builder(this, CHANNEL_ID)
                            .setSmallIcon(R.drawable.ic_stat_music)
                            .setContentTitle("Sonora")
                            .setContentText("Готов к воспроизведению")
                            .setVisibility(Notification.VISIBILITY_PUBLIC)
                            .build();
                }
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
                    } else {
                        startForeground(NOTIF_ID, n);
                    }
                    isForegroundStarted = true;
                } catch (Exception ignored) {}
            }
        }
        handleWidgetCommand(action);
        if (!isPlaying() && queue.isEmpty()) {
            try { stopForeground(true); } catch (Exception ignored) {}
            isForegroundStarted = false;
            stopSelf();
        }
    }

    public synchronized void handleWidgetCommand(String action) {
        if (action == null) return;
        restorePersistedQueueIfNeeded();

        switch (action) {
            case SonoraWidgetProvider.ACTION_WIDGET_TOGGLE:
                togglePlayback();
                break;
            case SonoraWidgetProvider.ACTION_WIDGET_NEXT:
                skipToNext(true);
                break;
            case SonoraWidgetProvider.ACTION_WIDGET_PREV:
                skipToPrev();
                break;
            case SonoraWidgetProvider.ACTION_WIDGET_REW:
                skipByMs(-skipStepMs);
                break;
            case SonoraWidgetProvider.ACTION_WIDGET_FF:
                skipByMs(skipStepMs);
                break;
            case SonoraWidgetProvider.ACTION_WIDGET_REPEAT: {
                String next = "all".equals(repeatMode)
                        ? "one"
                        : ("one".equals(repeatMode) ? "off" : "all");
                setRepeatMode(next);
                notifyWeb("repeat_changed");
                break;
            }
            case SonoraWidgetProvider.ACTION_WIDGET_SHUFFLE:
                toggleWidgetShuffle();
                break;
        }
        SonoraWidgetProvider.updateAllWidgets(getApplicationContext());
    }

    private synchronized void toggleWidgetShuffle() {
        if (queue.size() <= 1) return;
        if (!isQueueShuffled) {
            preShuffleQueueIds.clear();
            for (TrackItem ti : queue) {
                if (ti != null && ti.id != null) preShuffleQueueIds.add(ti.id);
            }
            TrackItem cur = (currentIndex >= 0 && currentIndex < queue.size())
                    ? queue.get(currentIndex)
                    : queue.get(0);
            List<TrackItem> others = new ArrayList<>();
            for (int i = 0; i < queue.size(); i++) {
                if (i != currentIndex) others.add(queue.get(i));
            }
            Collections.shuffle(others);
            queue.clear();
            queue.add(cur);
            queue.addAll(others);
            currentIndex = 0;
            isQueueShuffled = true;
        } else {
            String curId = (currentIndex >= 0 && currentIndex < queue.size())
                    ? queue.get(currentIndex).id
                    : "";
            Map<String, TrackItem> byId = new HashMap<>();
            for (TrackItem ti : queue) {
                if (ti != null && ti.id != null) byId.put(ti.id, ti);
            }
            List<TrackItem> restored = new ArrayList<>();
            for (String id : preShuffleQueueIds) {
                TrackItem found = byId.remove(id);
                if (found != null) restored.add(found);
            }
            restored.addAll(byId.values());
            if (!restored.isEmpty()) {
                queue.clear();
                queue.addAll(restored);
                int idx = 0;
                for (int i = 0; i < queue.size(); i++) {
                    if (curId != null && curId.equals(queue.get(i).id)) {
                        idx = i;
                        break;
                    }
                }
                currentIndex = idx;
            }
            isQueueShuffled = false;
            preShuffleQueueIds.clear();
        }
        persistWidgetQueueSnapshot();
        updateSessionAndNotification();
        notifyWeb("widget_shuffle_changed");
    }

    public synchronized void setHeadphonePrefs(
            boolean autoPause,
            boolean autoResume,
            boolean buttonsEnabled,
            boolean multiClick
    ) {
        this.hpAutoPause = autoPause;
        this.hpAutoResume = autoResume;
        this.hpButtonsEnabled = buttonsEnabled;
        this.hpMultiClick = multiClick;
        try {
            getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, MODE_PRIVATE)
                    .edit()
                    .putBoolean("hp_auto_pause", autoPause)
                    .putBoolean("hp_auto_resume", autoResume)
                    .putBoolean("hp_buttons_enabled", buttonsEnabled)
                    .putBoolean("hp_multi_click", multiClick)
                    .apply();
        } catch (Exception ignored) {}
        notifyWeb("audio_devices_changed");
    }

    private void handleMediaButtonWakeIntent(Intent intent) {
        synchronized (this) {
            restorePersistedQueueIfNeeded();
            if (!isForegroundStarted) {
                Notification n = buildNotification();
                if (n == null) {
                    n = new Notification.Builder(this, CHANNEL_ID)
                            .setSmallIcon(R.drawable.ic_stat_music)
                            .setContentTitle("Sonora")
                            .setContentText("Управление с гарнитуры")
                            .setVisibility(Notification.VISIBILITY_PUBLIC)
                            .build();
                }
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
                    } else {
                        startForeground(NOTIF_ID, n);
                    }
                    isForegroundStarted = true;
                } catch (Exception ignored) {}
            }
        }
        KeyEvent ev = null;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                ev = intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT, KeyEvent.class);
            } else {
                ev = intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
            }
        } catch (Exception ignored) {}
        if (ev != null) {
            dispatchHardwareMediaKeyEvent(ev, "WakeIntent");
        }
        if (!isPlaying() && queue.isEmpty()) {
            try { stopForeground(true); } catch (Exception ignored) {}
            isForegroundStarted = false;
            stopSelf();
        }
    }

    private synchronized void cancelPendingHeadsetClicks() {
        headsetClickCount = 0;
        mainHandler.removeCallbacks(headsetClickRunnable);
    }

    public void enqueueHeadsetTapGesture(final int keyCode) {
        mainHandler.post(() -> {
            if (!hpMultiClick) {
                restorePersistedQueueIfNeeded();
                togglePlayback();
                return;
            }
            int curClicks;
            synchronized (MusicService.this) {
                headsetClickCount = Math.min(4, headsetClickCount + 1);
                lastHeadsetSingleKeyCode = keyCode;
                curClicks = headsetClickCount;
            }
            mainHandler.removeCallbacks(headsetClickRunnable);
            if (curClicks >= 4) {
                mainHandler.post(headsetClickRunnable);
            } else {
                // 320ms window balances crisp single-tap response & TWS Bluetooth 2x/3x/4x gestures
                mainHandler.postDelayed(headsetClickRunnable, 320L);
            }
        });
    }

    /**
     * Resolves both standard Android KEYCODE_MEDIA_* codes AND Linux AVRCP.kl / Bluetooth HID
     * scancodes (e.g. scancode 164 = KEY_PLAYPAUSE which AOSP's AVRCP.kl omits, arriving as
     * KEYCODE_UNKNOWN = 0 on several MediaTek/Xiaomi/Unisoc Bluetooth stacks).
     */
    public static int resolveEffectiveMediaKeyCode(KeyEvent ev) {
        if (ev == null) return KeyEvent.KEYCODE_UNKNOWN;
        int code = ev.getKeyCode();
        if (isSupportedHardwareMediaKey(code)) {
            return code;
        }
        if (code == KeyEvent.KEYCODE_UNKNOWN) {
            switch (ev.getScanCode()) {
                case 164: // KEY_PLAYPAUSE
                    return KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE;
                case 200: // KEY_PLAYCD
                case 207: // KEY_PLAY
                    return KeyEvent.KEYCODE_MEDIA_PLAY;
                case 201: // KEY_PAUSECD
                case 119: // KEY_PAUSE
                    return KeyEvent.KEYCODE_MEDIA_PAUSE;
                case 163: // KEY_NEXTSONG
                    return KeyEvent.KEYCODE_MEDIA_NEXT;
                case 165: // KEY_PREVIOUSSONG
                    return KeyEvent.KEYCODE_MEDIA_PREVIOUS;
                case 166: // KEY_STOPCD
                case 128: // KEY_STOP
                    return KeyEvent.KEYCODE_MEDIA_STOP;
                case 168: // KEY_REWIND
                    return KeyEvent.KEYCODE_MEDIA_REWIND;
                case 208: // KEY_FASTFORWARD
                    return KeyEvent.KEYCODE_MEDIA_FAST_FORWARD;
                case 226: // KEY_MEDIA (Headset Hook)
                    return KeyEvent.KEYCODE_HEADSETHOOK;
            }
        }
        return code;
    }

    public static String describeKeyCodeShort(int code) {
        switch (code) {
            case KeyEvent.KEYCODE_HEADSETHOOK:
                return "HEADSET_HOOK (⏯)";
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
                return "PLAY_PAUSE (⏯)";
            case KeyEvent.KEYCODE_MEDIA_PLAY:
                return "MEDIA_PLAY (▶)";
            case KeyEvent.KEYCODE_MEDIA_PAUSE:
                return "MEDIA_PAUSE (⏸)";
            case KeyEvent.KEYCODE_MEDIA_NEXT:
            case KeyEvent.KEYCODE_MEDIA_SKIP_FORWARD:
                return "MEDIA_NEXT (⏭)";
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS:
            case KeyEvent.KEYCODE_MEDIA_SKIP_BACKWARD:
                return "MEDIA_PREV (⏮)";
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD:
            case KeyEvent.KEYCODE_MEDIA_STEP_FORWARD:
                return "FAST_FORWARD (⏩)";
            case KeyEvent.KEYCODE_MEDIA_REWIND:
            case KeyEvent.KEYCODE_MEDIA_STEP_BACKWARD:
                return "REWIND (⏪)";
            case KeyEvent.KEYCODE_MEDIA_STOP:
                return "MEDIA_STOP (⏹)";
            case KeyEvent.KEYCODE_MUSIC:
                return "KEYCODE_MUSIC (🎵)";
            default:
                return KeyEvent.keyCodeToString(code);
        }
    }

    public static boolean isSupportedHardwareMediaKey(int code) {
        return code == KeyEvent.KEYCODE_HEADSETHOOK
                || code == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
                || code == KeyEvent.KEYCODE_MEDIA_PLAY
                || code == KeyEvent.KEYCODE_MEDIA_PAUSE
                || code == KeyEvent.KEYCODE_MEDIA_NEXT
                || code == KeyEvent.KEYCODE_MEDIA_PREVIOUS
                || code == KeyEvent.KEYCODE_MEDIA_SKIP_FORWARD
                || code == KeyEvent.KEYCODE_MEDIA_SKIP_BACKWARD
                || code == KeyEvent.KEYCODE_MEDIA_FAST_FORWARD
                || code == KeyEvent.KEYCODE_MEDIA_REWIND
                || code == KeyEvent.KEYCODE_MEDIA_STEP_FORWARD
                || code == KeyEvent.KEYCODE_MEDIA_STEP_BACKWARD
                || code == KeyEvent.KEYCODE_MEDIA_STOP
                || code == KeyEvent.KEYCODE_MUSIC;
    }

    public boolean dispatchHardwareMediaKeyEvent(KeyEvent ev) {
        return dispatchHardwareMediaKeyEvent(ev, "Headset");
    }

    public boolean dispatchHardwareMediaKeyEvent(KeyEvent ev, String sourceTag) {
        if (ev == null) return false;
        final int code = resolveEffectiveMediaKeyCode(ev);
        if (!isSupportedHardwareMediaKey(code)) return false;
        if (!hpButtonsEnabled) {
            recordHeadsetSignal(describeKeyCodeShort(code) + " (выкл)", sourceTag);
            return true;
        }

        int action = ev.getAction();
        long nowElapsed = SystemClock.elapsedRealtime();

        if (action == KeyEvent.ACTION_DOWN) {
            if (ev.getRepeatCount() > 0) {
                return true;
            }
            synchronized (this) {
                lastDownObservedCode = code;
                lastDownObservedElapsedMs = nowElapsed;
            }
        } else if (action == KeyEvent.ACTION_UP) {
            if ((ev.getFlags() & KeyEvent.FLAG_CANCELED) != 0) {
                return true;
            }
            // If a matching ACTION_DOWN was already handled within 1.5s, ignore normal release.
            // Otherwise (MIUI/HyperOS voice-assistant hook or Bluetooth HID device that suppresses
            // ACTION_DOWN and only forwards ACTION_UP on release), process this orphan ACTION_UP!
            synchronized (this) {
                if (lastDownObservedCode == code && (nowElapsed - lastDownObservedElapsedMs) < 1500L) {
                    return true;
                }
            }
        } else {
            return true;
        }

        // Deduplicate if Activity.dispatchKeyEvent, BroadcastReceiver, and MediaSession deliver the same event
        long downTime = ev.getDownTime();
        synchronized (this) {
            if ((downTime > 0L && downTime == lastHandledMediaKeyDownTime && code == lastHandledMediaKeyCode)
                    || (nowElapsed - lastHandledMediaKeyElapsedMs < 65L && code == lastHandledMediaKeyCode)) {
                return true;
            }
            lastHandledMediaKeyDownTime = downTime;
            lastHandledMediaKeyElapsedMs = nowElapsed;
            lastHandledMediaKeyCode = code;
        }

        recordHeadsetSignal(describeKeyCodeShort(code), sourceTag);

        mainHandler.post(() -> {
            switch (code) {
                case KeyEvent.KEYCODE_MEDIA_STOP:
                    cancelPendingHeadsetClicks();
                    pausePlayback();
                    break;
                case KeyEvent.KEYCODE_MEDIA_NEXT:
                case KeyEvent.KEYCODE_MEDIA_SKIP_FORWARD:
                    cancelPendingHeadsetClicks();
                    restorePersistedQueueIfNeeded();
                    skipToNext(true);
                    break;
                case KeyEvent.KEYCODE_MEDIA_PREVIOUS:
                case KeyEvent.KEYCODE_MEDIA_SKIP_BACKWARD:
                    cancelPendingHeadsetClicks();
                    restorePersistedQueueIfNeeded();
                    skipToPrevTrackDirect();
                    break;
                case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD:
                case KeyEvent.KEYCODE_MEDIA_STEP_FORWARD:
                    cancelPendingHeadsetClicks();
                    skipByMs(skipStepMs);
                    break;
                case KeyEvent.KEYCODE_MEDIA_REWIND:
                case KeyEvent.KEYCODE_MEDIA_STEP_BACKWARD:
                    cancelPendingHeadsetClicks();
                    skipByMs(-skipStepMs);
                    break;
                case KeyEvent.KEYCODE_HEADSETHOOK:
                case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
                case KeyEvent.KEYCODE_MEDIA_PLAY:
                case KeyEvent.KEYCODE_MEDIA_PAUSE:
                case KeyEvent.KEYCODE_MUSIC:
                    enqueueHeadsetTapGesture(code);
                    break;
            }
        });
        return true;
    }

    private synchronized void seedKnownHeadphoneDevices() {
        knownHeadphoneDeviceIds.clear();
        if (audioManager == null) return;
        try {
            AudioDeviceInfo[] outs = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
            if (outs != null) {
                for (AudioDeviceInfo dev : outs) {
                    if (dev != null && dev.isSink() && isHeadphoneOutputDevice(dev)) {
                        knownHeadphoneDeviceIds.add(dev.getId());
                    }
                }
            }
        } catch (Exception ignored) {}
    }

    private synchronized boolean hasAnyHeadphoneConnected() {
        if (audioManager == null) return false;
        try {
            AudioDeviceInfo[] outs = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
            if (outs != null) {
                for (AudioDeviceInfo dev : outs) {
                    if (dev != null && dev.isSink() && isHeadphoneOutputDevice(dev)) {
                        return true;
                    }
                }
            }
        } catch (Exception ignored) {}
        return false;
    }

    private synchronized boolean hasActiveBluetoothOutput() {
        if (audioManager == null) return false;
        try {
            AudioDeviceInfo[] outs = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
            if (outs != null) {
                for (AudioDeviceInfo dev : outs) {
                    if (dev != null && dev.isSink() && isBluetoothOutputType(dev.getType())) {
                        return true;
                    }
                }
            }
        } catch (Exception ignored) {}
        return false;
    }

    public static boolean isWiredOutputType(int type) {
        return type == AudioDeviceInfo.TYPE_WIRED_HEADSET
                || type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                || type == AudioDeviceInfo.TYPE_USB_HEADSET
                || type == AudioDeviceInfo.TYPE_USB_DEVICE
                || type == AudioDeviceInfo.TYPE_USB_ACCESSORY
                || type == AudioDeviceInfo.TYPE_LINE_ANALOG
                || type == AudioDeviceInfo.TYPE_LINE_DIGITAL
                || type == AudioDeviceInfo.TYPE_AUX_LINE;
    }

    public static boolean isBluetoothOutputType(int type) {
        return type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP
                || type == AudioDeviceInfo.TYPE_BLE_HEADSET
                || type == AudioDeviceInfo.TYPE_BLE_SPEAKER
                || type == AudioDeviceInfo.TYPE_BLE_BROADCAST
                || type == AudioDeviceInfo.TYPE_HEARING_AID;
    }

    public static boolean isHeadphoneOutputDevice(AudioDeviceInfo dev) {
        if (dev == null) return false;
        int type = dev.getType();
        return isWiredOutputType(type) || isBluetoothOutputType(type);
    }

    private static boolean isGenericPhoneModelName(String raw) {
        if (raw == null) return true;
        String s = raw.trim();
        if (s.isEmpty()) return true;
        return s.equalsIgnoreCase(Build.MODEL)
                || s.equalsIgnoreCase(Build.DEVICE)
                || s.equalsIgnoreCase(Build.PRODUCT)
                || s.equalsIgnoreCase(Build.MANUFACTURER + " " + Build.MODEL)
                || s.equalsIgnoreCase("Phone")
                || s.equalsIgnoreCase("Android");
    }

    private static String resolveCleanDeviceLabel(
            AudioDeviceInfo dev,
            Map<String, String> btAliasesByAddr,
            boolean isEn
    ) {
        int type = dev.getType();
        String prod = "";
        try {
            CharSequence cs = dev.getProductName();
            if (cs != null) prod = cs.toString().trim();
        } catch (Exception ignored) {}

        if (isBluetoothOutputType(type) && btAliasesByAddr != null && !btAliasesByAddr.isEmpty()) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    String addr = dev.getAddress();
                    if (addr != null && btAliasesByAddr.containsKey(addr.toUpperCase())) {
                        String alias = btAliasesByAddr.get(addr.toUpperCase());
                        if (alias != null && !alias.trim().isEmpty()) {
                            return alias.trim();
                        }
                    }
                }
            } catch (Exception ignored) {}
        }

        if (!isGenericPhoneModelName(prod)) {
            return prod;
        }

        switch (type) {
            case AudioDeviceInfo.TYPE_WIRED_HEADSET:
                return isEn ? "Wired Headset (3.5mm)" : "Проводная гарнитура (3.5 мм)";
            case AudioDeviceInfo.TYPE_WIRED_HEADPHONES:
                return isEn ? "Wired Headphones (3.5mm)" : "Проводные наушники (3.5 мм)";
            case AudioDeviceInfo.TYPE_USB_HEADSET:
            case AudioDeviceInfo.TYPE_USB_DEVICE:
            case AudioDeviceInfo.TYPE_USB_ACCESSORY:
                return isEn ? "USB-C Headphones / DAC" : "Наушники USB-C / ЦАП";
            case AudioDeviceInfo.TYPE_LINE_ANALOG:
            case AudioDeviceInfo.TYPE_LINE_DIGITAL:
            case AudioDeviceInfo.TYPE_AUX_LINE:
                return isEn ? "AUX / Line Out" : "Линейный выход (AUX)";
            case AudioDeviceInfo.TYPE_BLUETOOTH_A2DP:
                return isEn ? "Bluetooth Headphones" : "Bluetooth-наушники";
            case AudioDeviceInfo.TYPE_BLE_HEADSET:
            case AudioDeviceInfo.TYPE_BLE_SPEAKER:
            case AudioDeviceInfo.TYPE_BLE_BROADCAST:
                return isEn ? "Bluetooth LE Audio" : "Наушники Bluetooth LE";
            case AudioDeviceInfo.TYPE_HEARING_AID:
                return isEn ? "Wireless Hearing Aid" : "Беспроводной аудиомодуль";
            default:
                return isEn ? "Phone Speaker" : "Динамик телефона";
        }
    }

    public synchronized JSONObject getAudioOutputStateJson() {
        return buildAudioOutputStateJson(getApplicationContext(), audioManager);
    }

    public static JSONObject buildAudioOutputStateJson(Context context, AudioManager am) {
        JSONObject out = new JSONObject();
        if (context == null) return out;
        SharedPreferences sp = context.getSharedPreferences(
                SonoraWidgetProvider.WIDGET_PREFS,
                Context.MODE_PRIVATE
        );
        boolean isEn = "en".equalsIgnoreCase(sp.getString("app_lang", "ru"));
        boolean autoPause = sp.getBoolean("hp_auto_pause", true);
        boolean autoResume = sp.getBoolean("hp_auto_resume", false);
        boolean buttonsEnabled = sp.getBoolean("hp_buttons_enabled", true);
        boolean multiClick = sp.getBoolean("hp_multi_click", true);

        boolean btPermGranted = Build.VERSION.SDK_INT < Build.VERSION_CODES.S
                || context.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)
                == PackageManager.PERMISSION_GRANTED;
        boolean btAdapterEnabled = false;
        Map<String, String> btAliasesByAddr = new HashMap<>();

        try {
            BluetoothManager bm = (BluetoothManager) context.getSystemService(Context.BLUETOOTH_SERVICE);
            BluetoothAdapter adapter = bm != null ? bm.getAdapter() : BluetoothAdapter.getDefaultAdapter();
            if (adapter != null) {
                btAdapterEnabled = adapter.isEnabled();
                if (btPermGranted && btAdapterEnabled) {
                    Set<BluetoothDevice> bonded = adapter.getBondedDevices();
                    if (bonded != null) {
                        for (BluetoothDevice bd : bonded) {
                            if (bd == null) continue;
                            String addr = bd.getAddress();
                            String label = null;
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                                try { label = bd.getAlias(); } catch (Throwable ignored) {}
                            }
                            if (label == null || label.trim().isEmpty()) {
                                label = bd.getName();
                            }
                            if (addr != null && label != null && !label.trim().isEmpty()) {
                                btAliasesByAddr.put(addr.toUpperCase(), label.trim());
                            }
                        }
                    }
                }
            }
        } catch (Throwable ignored) {}

        boolean wiredConnected = false;
        String wiredName = "";
        String wiredSubtype = "";
        boolean btConnected = false;
        String btName = "";
        String btSubtype = "";
        JSONArray devicesArr = new JSONArray();

        try {
            if (am == null) {
                am = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
            }
            if (am != null) {
                AudioDeviceInfo[] outs = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
                if (outs != null) {
                    Set<String> seenKeys = new HashSet<>();
                    for (AudioDeviceInfo dev : outs) {
                        if (dev == null || !dev.isSink()) continue;
                        int t = dev.getType();
                        String category;
                        String subtype;
                        if (isBluetoothOutputType(t)) {
                            category = "bluetooth";
                            subtype = (t == AudioDeviceInfo.TYPE_BLE_HEADSET
                                    || t == AudioDeviceInfo.TYPE_BLE_SPEAKER
                                    || t == AudioDeviceInfo.TYPE_BLE_BROADCAST)
                                    ? "ble_audio" : "a2dp";
                        } else if (isWiredOutputType(t)) {
                            category = "wired";
                            subtype = (t == AudioDeviceInfo.TYPE_USB_HEADSET
                                    || t == AudioDeviceInfo.TYPE_USB_DEVICE
                                    || t == AudioDeviceInfo.TYPE_USB_ACCESSORY)
                                    ? "usb" : "jack";
                        } else if (t == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                            category = "speaker";
                            subtype = "builtin";
                        } else {
                            continue;
                        }

                        String label = resolveCleanDeviceLabel(dev, btAliasesByAddr, isEn);
                        String dedupKey = category + ":" + label;
                        if (!seenKeys.add(dedupKey)) continue;

                        if ("bluetooth".equals(category) && !btConnected) {
                            btConnected = true;
                            btName = label;
                            btSubtype = subtype;
                        } else if ("wired".equals(category) && !wiredConnected) {
                            wiredConnected = true;
                            wiredName = label;
                            wiredSubtype = subtype;
                        }

                        JSONObject dObj = new JSONObject();
                        dObj.put("id", dev.getId());
                        dObj.put("type", category);
                        dObj.put("subtype", subtype);
                        dObj.put("name", label);
                        devicesArr.put(dObj);
                    }
                }
            }
        } catch (Exception ignored) {}

        String activeType;
        String activeName;
        String activeKindLabel;
        if (btConnected) {
            activeType = "bluetooth";
            activeName = btName;
            activeKindLabel = "ble_audio".equals(btSubtype) ? "Bluetooth LE Audio" : "Bluetooth A2DP";
        } else if (wiredConnected) {
            activeType = "wired";
            activeName = wiredName;
            activeKindLabel = "usb".equals(wiredSubtype)
                    ? (isEn ? "USB-C Digital Audio" : "Цифровой USB-C")
                    : (isEn ? "Wired 3.5mm / AUX" : "Проводной 3.5 мм");
        } else {
            activeType = "speaker";
            activeName = isEn ? "Phone Speaker" : "Динамик телефона";
            activeKindLabel = isEn ? "Built-in Output" : "Встроенный динамик";
        }

        try {
            for (int i = 0; i < devicesArr.length(); i++) {
                JSONObject d = devicesArr.optJSONObject(i);
                if (d != null) {
                    boolean isAct = activeType.equals(d.optString("type"))
                            && activeName.equals(d.optString("name"));
                    d.put("active", isAct);
                }
            }
            out.put("activeType", activeType);
            out.put("activeName", activeName);
            out.put("activeKindLabel", activeKindLabel);
            out.put("wiredConnected", wiredConnected);
            out.put("wiredName", wiredName);
            out.put("bluetoothConnected", btConnected);
            out.put("bluetoothName", btName);
            out.put("btPermissionGranted", btPermGranted);
            out.put("btNeedsRuntimePerm", Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !btPermGranted);
            out.put("btEnabled", btAdapterEnabled);
            out.put("devices", devicesArr);
            out.put("autoPauseOnDisconnect", autoPause);
            out.put("autoResumeOnConnect", autoResume);
            out.put("headsetButtonsEnabled", buttonsEnabled);
            out.put("multiClickEnabled", multiClick);
            String sigLbl = !diagLastSignalLabel.isEmpty()
                    ? diagLastSignalLabel
                    : sp.getString("hp_last_sig_label", "");
            String sigSrc = !diagLastSignalSource.isEmpty()
                    ? diagLastSignalSource
                    : sp.getString("hp_last_sig_source", "");
            String sigTime = !diagLastSignalTime.isEmpty()
                    ? diagLastSignalTime
                    : sp.getString("hp_last_sig_time", "");
            int sigCnt = diagSignalCount > 0
                    ? diagSignalCount
                    : sp.getInt("hp_sig_count", 0);
            out.put("lastSignalLabel", sigLbl);
            out.put("lastSignalSource", sigSrc);
            out.put("lastSignalTime", sigTime);
            out.put("signalCount", sigCnt);
        } catch (Exception ignored) {}

        return out;
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        persistWidgetPlaybackState(true);
        cancelTrackGap();
        flushPlaybackStats(true, true);
        mainHandler.removeCallbacksAndMessages(null);
        unregisterSystemVolumeWatchers();
        unregisterNoisyReceiver();
        releaseMediaPlayer();
        releaseAudioEffects();
        cleanupSeekableCacheFile();
        try {
            if (audioManager != null) {
                audioManager.unregisterMediaButtonEventReceiver(
                        new ComponentName(this, MediaButtonIntentReceiver.class)
                );
            }
        } catch (Throwable ignored) {}
        if (mediaSession != null) {
            try {
                mediaSession.setActive(false);
                mediaSession.release();
            } catch (Exception ignored) {}
        }
        if (audioManager != null && focusRequest != null) {
            try { audioManager.abandonAudioFocusRequest(focusRequest); } catch (Exception ignored) {}
        }
        super.onDestroy();
    }
}
