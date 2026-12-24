package com.sonora.player;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.MediaCodec;
import android.media.MediaDataSource;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaMetadataRetriever;
import android.media.MediaMuxer;
import android.media.MediaPlayer;
import android.media.MediaScannerConnection;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.provider.MediaStore;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileDescriptor;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.math.BigInteger;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.BitSet;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.net.ssl.HttpsURLConnection;

/**
 * Multi-Source Safe Search, Pre-Listening Streamer & Audio Downloader for Sonora v1.9.0:
 * - Works in Russia WITHOUT VPN via Bandcamp (JSON API + bcbits stream), Internet Archive (MP3/FLAC),
 *   and Hitmotop / Hitmox (RU direct MP3 catalog)
 * - Full Android TUN / FakeIP VPN compatibility for SoundCloud (NekoBox, v2rayNG, Amnezia, Outline, etc.)
 * - Parallel unified search with fast per-source timeouts so blocked sources never stall results
 * - Universal HTTPS URL verifier & resolver (Bandcamp, Archive.org, Hitmotop, SoundCloud, or direct audio)
 * - Instant pre-listening (/sc-preview) with HTTP 206 Range support + fMP4 duration patching
 * - Binary audio magic-byte inspection (MP3, FLAC, OGG, M4A, WAV) + MediaStore persistence
 */
public class OnlineAudioManager {

    public interface SearchCallback {
        void onResult(JSONObject result);
    }

    public interface VerifyCallback {
        void onResult(JSONObject result);
    }

    public interface DownloadListener {
        void onDownloadProgress(JSONObject progressEvent);
    }

    public interface PreviewListener {
        void onPreviewEvent(JSONObject previewEvent);
    }

    public interface CoverRestoreCallback {
        void onCoverEvent(JSONObject event);
    }

    public interface LyricsSearchCallback {
        void onResult(JSONObject result);
    }

    public static class PreviewStream {
        public final String mimeType;
        public final int statusCode;
        public final String reasonPhrase;
        public final Map<String, String> headers;
        public final InputStream stream;

        public PreviewStream(
                String mimeType,
                int statusCode,
                String reasonPhrase,
                Map<String, String> headers,
                InputStream stream
        ) {
            this.mimeType = mimeType;
            this.statusCode = statusCode;
            this.reasonPhrase = reasonPhrase;
            this.headers = headers != null ? headers : new HashMap<>();
            this.stream = stream;
        }
    }

    private static final String USER_AGENT =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                    + "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

    private static final String NATIVE_APP_USER_AGENT = "SonoraPlayer/1.9 (Android 14)";
    private static final String VISIONOS_USER_AGENT =
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)";
    private static final String IOS_YT_USER_AGENT =
            "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)";
    private static final String ANDROID_YT_USER_AGENT =
            "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip";
    private static final String ANDROID_VR_YT_USER_AGENT =
            "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip";

    private static final int DEFAULT_CONNECT_TIMEOUT_MS = 10000;
    private static final int DEFAULT_READ_TIMEOUT_MS = 18000;
    private static final int FAST_SC_TIMEOUT_MS = 4000;
    private static final int FAST_YTM_TIMEOUT_MS = 4500;
    private static final long MAX_AUDIO_BYTES = 220L * 1024L * 1024L;

    private static final String[] HITMO_MIRRORS = new String[]{
            "https://rus.hitmotop.com",
            "https://ru.hitmox.net",
            "https://ru.hitmox.org"
    };

    private static final String ONLINE_PREFS = "sonora_online_prefs";
    private static final String PREF_YM_TOKEN = "ym_oauth_token";
    private static final String YM_API_BASE = "https://api.music.yandex.net";
    private static final String YM_CLIENT_HEADER = "YandexMusicAndroid/24023621";
    private static final String YM_MD5_SALT = "XGRlBW9FXlekgbPrRHuSiA";
    private static final String SP_BASE62 = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    private volatile String cachedSpotifyAnonToken = "";
    private volatile long cachedSpotifyAnonExpMs = 0L;
    private final Object spotifyAnonLock = new Object();
    private final Map<String, JSONObject> ymSmartBridgeCache = new ConcurrentHashMap<>();
    private final Map<String, JSONObject> ymRawPlaylistCache = new ConcurrentHashMap<>();
    private final Map<String, JSONObject> scRawPlaylistCache = new ConcurrentHashMap<>();
    private final Map<String, YtPlaylistPageState> ytPlaylistPageCache = new ConcurrentHashMap<>();

    private static class YtPlaylistPageState {
        final List<JSONObject> collected = new ArrayList<>();
        final Set<String> seenVids = new HashSet<>();
        final List<String> contTokens = new ArrayList<>();
        JSONObject ctx;
        String endpointBase;
        String origin;
        String visitorData;
        boolean appendQueryToken;
        String plTitle = "";
        String plAuthor = "";
        String plCover = "";
        String colType = "playlist";
        int hintedTotal = 0;
        long updatedAtMs = System.currentTimeMillis();
    }

    private static final String[] BLOCKED_EXTS = new String[]{
            ".apk", ".dex", ".jar", ".exe", ".msi", ".bat", ".cmd", ".sh",
            ".js", ".vbs", ".scr", ".dll", ".so", ".elf", ".zip", ".rar",
            ".7z", ".tar", ".gz", ".iso", ".dmg"
    };

    private static String userAgentForUrl(String urlStr, String host) {
        if (host != null && host.toLowerCase(Locale.US).endsWith(".googlevideo.com")) {
            if (urlStr != null) {
                if (urlStr.contains("c=IOS")) return IOS_YT_USER_AGENT;
                if (urlStr.contains("c=ANDROID_VR")) return ANDROID_VR_YT_USER_AGENT;
                if (urlStr.contains("c=ANDROID")) return ANDROID_YT_USER_AGENT;
            }
            return VISIONOS_USER_AGENT;
        }
        return userAgentForHost(host);
    }

    private static String userAgentForHost(String host) {
        if (host != null && host.toLowerCase(Locale.US).endsWith(".googlevideo.com")) {
            return VISIONOS_USER_AGENT;
        }
        String pId = identifyTrustedPlatformId(host);
        if ("lyrics_lrclib".equals(pId) || "lyrics_lrccx".equals(pId)) {
            return "SonoraPlayer/1.9.55 (https://github.com/1000OfDead/Sonora)";
        }
        if ("bandcamp".equals(pId) || "archive".equals(pId)) {
            return NATIVE_APP_USER_AGENT;
        }
        return USER_AGENT;
    }

    private static class CachedBandcampStream {
        final String streamUrl;
        final long durationMs;
        final String artUrl;
        final String lyrics;
        final long expiresAtMs;

        CachedBandcampStream(String streamUrl, long durationMs, String artUrl, String lyrics, long expiresAtMs) {
            this.streamUrl = streamUrl;
            this.durationMs = durationMs;
            this.artUrl = artUrl != null ? artUrl : "";
            this.lyrics = lyrics != null ? lyrics : "";
            this.expiresAtMs = expiresAtMs;
        }
    }

    public static class SavedArtwork {
        final String virtualUrl;
        final byte[] jpegBytes;
        final int width;
        final int height;

        SavedArtwork(String virtualUrl, byte[] jpegBytes, int width, int height) {
            this.virtualUrl = virtualUrl;
            this.jpegBytes = jpegBytes;
            this.width = width;
            this.height = height;
        }
    }

    private volatile String cachedClientId = "EIaYzZALUWVfppZ7Y5MXb70vtNM4b2D3";
    private final Object clientIdLock = new Object();
    private volatile String cachedYtVisitorData = "";
    private volatile long cachedYtVisitorAtMs = 0L;
    private final Object ytVisitorLock = new Object();

    private final Context appContext;
    private final DownloadListener downloadListener;
    private volatile PreviewListener previewListener;
    private final ExecutorService searchPool = Executors.newFixedThreadPool(8);
    private final ExecutorService downloadPool = Executors.newFixedThreadPool(2);
    private final ExecutorService previewPool = Executors.newCachedThreadPool();
    private final ExecutorService coverRestorePool = Executors.newSingleThreadExecutor();
    private final AtomicBoolean coverRestoreRunning = new AtomicBoolean(false);
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Map<String, AtomicBoolean> cancelTokens = new ConcurrentHashMap<>();
    private final Map<String, String> hostCookieJar = new ConcurrentHashMap<>();
    private final Map<String, CachedBandcampStream> bandcampStreamCache = new ConcurrentHashMap<>();

    // Native Android Pre-Listening state (bypasses WebView <audio> virtual-host limitations)
    private final Object previewLock = new Object();
    private final AtomicInteger previewSessionGen = new AtomicInteger(0);
    private MediaPlayer previewMediaPlayer = null;
    private CloseablePreviewSource activePreviewSource = null;
    private String activePreviewItemId = "";
    private long activePreviewDurationHintMs = 0L;
    private boolean previewPrepared = false;
    private float previewVolume = 1.0f;

    private final Runnable previewTickRunnable = new Runnable() {
        @Override
        public void run() {
            int gen;
            String itemId;
            long posMs = 0L;
            long durMs = 0L;
            boolean isPlaying = false;
            synchronized (previewLock) {
                if (previewMediaPlayer == null || !previewPrepared) return;
                gen = previewSessionGen.get();
                itemId = activePreviewItemId;
                try {
                    isPlaying = previewMediaPlayer.isPlaying();
                    posMs = Math.max(0L, previewMediaPlayer.getCurrentPosition());
                    int d = previewMediaPlayer.getDuration();
                    durMs = d > 0 ? d : activePreviewDurationHintMs;
                } catch (Exception ignored) {
                    return;
                }
            }
            if (isPlaying) {
                emitPreviewEvent(gen, itemId, "tick", posMs, durMs, null);
                mainHandler.postDelayed(this, 240L);
            }
        }
    };

    private interface CloseablePreviewSource {
        void closeSource();
    }

    public OnlineAudioManager(Context context, DownloadListener listener) {
        this.appContext = context.getApplicationContext();
        this.downloadListener = listener;
        cleanOldPreviewCacheFiles();
    }

    public void setPreviewListener(PreviewListener listener) {
        this.previewListener = listener;
    }

    public void shutdown() {
        stopPreview();
        for (AtomicBoolean token : cancelTokens.values()) {
            token.set(true);
        }
        searchPool.shutdownNow();
        downloadPool.shutdownNow();
        previewPool.shutdownNow();
    }

    public boolean isNetworkAvailable() {
        try {
            ConnectivityManager cm = (ConnectivityManager) appContext.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return false;
            Network net = cm.getActiveNetwork();
            if (net == null) return false;
            NetworkCapabilities caps = cm.getNetworkCapabilities(net);
            return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (Exception e) {
            return false;
        }
    }

    public boolean isVpnActive() {
        try {
            ConnectivityManager cm = (ConnectivityManager) appContext.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return false;
            Network net = cm.getActiveNetwork();
            if (net == null) return false;
            NetworkCapabilities caps = cm.getNetworkCapabilities(net);
            return caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN);
        } catch (Exception e) {
            return false;
        }
    }

    // ==================== MULTI-PLATFORM SECURITY & VPN-SAFE VALIDATOR ====================

    public static String identifyTrustedPlatformId(String host) {
        if (host == null || host.isEmpty()) return null;
        String h = host.toLowerCase(Locale.US);
        if (h.equals("bandcamp.com") || h.endsWith(".bandcamp.com") || h.endsWith(".bcbits.com")) {
            return "bandcamp";
        }
        if (h.equals("archive.org") || h.endsWith(".archive.org")) {
            return "archive";
        }
        if (h.equals("itunes.apple.com") || h.endsWith(".itunes.apple.com")
                || h.endsWith(".mzstatic.com")) {
            return "itunes";
        }
        if (h.equals("api.deezer.com") || h.equals("deezer.com")
                || h.endsWith(".deezer.com") || h.endsWith(".dzcdn.net")) {
            return "deezer";
        }
        if (h.equals("hitmotop.com") || h.endsWith(".hitmotop.com")
                || h.equals("hitmox.net") || h.endsWith(".hitmox.net")
                || h.equals("hitmox.org") || h.endsWith(".hitmox.org")
                || h.endsWith(".deliciousoranges.com") || h.endsWith(".deliciouspeaches.com")) {
            return "hitmotop";
        }
        if (h.equals("soundcloud.com") || h.endsWith(".soundcloud.com")
                || h.endsWith(".sndcdn.com") || h.endsWith(".soundcloud.cloud")) {
            return "soundcloud";
        }
        if (h.equals("youtube.com") || h.endsWith(".youtube.com")
                || h.equals("youtu.be") || h.endsWith(".googlevideo.com")
                || h.endsWith(".ytimg.com") || h.endsWith(".googleusercontent.com")
                || h.endsWith(".ggpht.com")) {
            return "ytmusic";
        }
        if (h.equals("music.yandex.ru") || h.equals("music.yandex.com")
                || h.equals("music.yandex.by") || h.equals("music.yandex.kz")
                || h.equals("music.yandex.uz") || h.equals("api.music.yandex.net")
                || h.equals("api.music.yandex.ru") || h.equals("avatars.yandex.net")
                || h.endsWith(".music.yandex.net") || h.endsWith(".music.yandex.ru")
                || h.endsWith(".storage.yandex.net") || h.endsWith(".strm.yandex.net")) {
            return "yandex";
        }
        if (h.equals("open.spotify.com") || h.equals("spotify.com")
                || h.endsWith(".spotify.com") || h.equals("spotify.link")
                || h.endsWith(".spotify.link") || h.equals("spoti.fi")
                || h.endsWith(".scdn.co") || h.endsWith(".spotifycdn.com")) {
            return "spotify";
        }
        if (h.equals("lrclib.net") || h.endsWith(".lrclib.net")) {
            return "lyrics_lrclib";
        }
        if (h.equals("api.lrc.cx") || h.equals("lrc.cx") || h.endsWith(".lrc.cx")) {
            return "lyrics_lrccx";
        }
        if (h.equals("music.163.com") || h.endsWith(".music.163.com")) {
            return "lyrics_netease";
        }
        if (h.equals("api.lyrics.ovh") || h.equals("lyrics.ovh")) {
            return "lyrics_ovh";
        }
        return null;
    }

    public static String platformDisplayName(String platformId) {
        if ("bandcamp".equals(platformId)) return "Bandcamp";
        if ("archive".equals(platformId)) return "Archive.org";
        if ("itunes".equals(platformId)) return "iTunes HD";
        if ("deezer".equals(platformId)) return "Deezer HD";
        if ("hitmotop".equals(platformId)) return "Hitmotop";
        if ("soundcloud".equals(platformId)) return "SoundCloud";
        if ("ytmusic".equals(platformId)) return "YT Music";
        if ("yandex".equals(platformId)) return "Яндекс Музыка";
        if ("spotify".equals(platformId)) return "Spotify";
        if ("lyrics_lrclib".equals(platformId)) return "LRCLIB";
        if ("lyrics_lrccx".equals(platformId)) return "LrcAPI";
        if ("lyrics_netease".equals(platformId)) return "NetEase LRC";
        if ("lyrics_ovh".equals(platformId)) return "Lyrics.ovh";
        return "HTTPS Аудио";
    }

    public static String extractCleanHttpsUrl(String rawInput) {
        if (rawInput == null) return "";
        String s = rawInput.trim();
        if (s.isEmpty()) return "";
        Matcher spUriM = Pattern.compile("spotify:(track|album|playlist|artist):([a-zA-Z0-9]+)", Pattern.CASE_INSENSITIVE).matcher(s);
        if (spUriM.find()) {
            return "https://open.spotify.com/" + spUriM.group(1).toLowerCase(Locale.US) + "/" + spUriM.group(2);
        }
        Matcher m = Pattern.compile("(https?://[^\\s\"'<>]+)", Pattern.CASE_INSENSITIVE).matcher(s);
        if (m.find()) {
            s = m.group(1).replaceAll("[.,;!?)]+$", "");
        } else if (s.matches("(?i)^(?:open\\.spotify\\.com|spotify\\.link|spoti\\.fi)/\\S+")) {
            s = "https://" + s.replaceAll("[.,;!?)]+$", "");
        }
        if (s.regionMatches(true, 0, "http://music.yandex.", 0, "http://music.yandex.".length())
                || s.regionMatches(true, 0, "http://open.spotify.com", 0, "http://open.spotify.com".length())) {
            s = "https://" + s.substring(7);
        }
        return s;
    }

    public JSONObject validateOnlineUrlSafety(String rawUrl, boolean allowAnyDirectHttps) {
        JSONObject res = new JSONObject();
        try {
            if (rawUrl == null || rawUrl.trim().isEmpty()) {
                res.put("safe", false);
                res.put("reason", "Пустая ссылка");
                return res;
            }
            URL u = new URL(rawUrl.trim());
            String proto = u.getProtocol().toLowerCase(Locale.US);
            if (!"https".equals(proto)) {
                res.put("safe", false);
                res.put("https", false);
                res.put("reason", "Заблокировано: разрешён только защищённый протокол HTTPS (TLS)");
                return res;
            }
            res.put("https", true);
            if (u.getUserInfo() != null && !u.getUserInfo().isEmpty()) {
                res.put("safe", false);
                res.put("reason", "Ссылки с авторизацией в URL заблокированы");
                return res;
            }
            String host = u.getHost() != null ? u.getHost().toLowerCase(Locale.US) : "";
            String path = u.getPath() != null ? u.getPath().toLowerCase(Locale.US) : "";
            if (host.isEmpty() || "localhost".equals(host) || host.endsWith(".local")) {
                res.put("safe", false);
                res.put("reason", "Локальные адреса заблокированы");
                return res;
            }
            for (String bad : BLOCKED_EXTS) {
                if (path.endsWith(bad)) {
                    res.put("safe", false);
                    res.put("reason", "Заблокировано опасное расширение файла (" + bad + ")");
                    return res;
                }
            }

            String trustedId = identifyTrustedPlatformId(host);
            if (trustedId == null) {
                if (!allowAnyDirectHttps) {
                    res.put("safe", false);
                    res.put("reason", "Неизвестный домен источника");
                    return res;
                }
                if (path.endsWith(".html") || path.endsWith(".htm") || path.endsWith(".php")) {
                    res.put("safe", false);
                    res.put("reason", "Заблокирована веб-страница вместо прямого аудиофайла");
                    return res;
                }
            }

            InetAddress[] addrs = InetAddress.getAllByName(host);
            if (addrs == null || addrs.length == 0) {
                res.put("safe", false);
                res.put("reason", "Не удалось разрешить DNS-адрес (" + host + ")");
                return res;
            }

            boolean vpnActive = isVpnActive();
            for (InetAddress addr : addrs) {
                if (addr.isLoopbackAddress() || addr.isAnyLocalAddress()
                        || addr.isLinkLocalAddress() || addr.isMulticastAddress()) {
                    res.put("safe", false);
                    res.put("reason", "Локальные и служебные IP-адреса заблокированы");
                    return res;
                }
                // IMPORTANT: Android TUN VPN apps (NekoBox, v2rayNG, Sing-box, Amnezia, Outline)
                // return FakeIP addresses in 10.x.x.x / 172.16.x.x / 198.18.x.x!
                // For allowlisted domains (and when VPN is active), TLS certificate verification
                // guarantees endpoint authenticity, so never reject FakeIP site-local addresses.
                if (trustedId == null && !vpnActive && addr.isSiteLocalAddress()) {
                    res.put("safe", false);
                    res.put("reason", "Частные локальные IP-адреса заблокированы");
                    return res;
                }
            }

            String pId = trustedId != null ? trustedId : "direct";
            res.put("safe", true);
            res.put("host", host);
            res.put("platformId", pId);
            res.put("platformName", platformDisplayName(pId));
            res.put("trustedPlatform", trustedId != null);
        } catch (Exception e) {
            try {
                res.put("safe", false);
                res.put("reason", "Некорректный URL или сервер недоступен");
            } catch (Exception ignored) {}
        }
        return res;
    }

    public static String inspectMagicBytesFormat(byte[] b, int len) {
        if (b == null || len < 4) return null;
        // Reject HTML / XML / JSON / PE / ZIP / APK / ELF / shell scripts immediately
        int firstNonWs = 0;
        while (firstNonWs < len && (b[firstNonWs] == ' ' || b[firstNonWs] == '\t'
                || b[firstNonWs] == '\r' || b[firstNonWs] == '\n')) {
            firstNonWs++;
        }
        if (firstNonWs < len) {
            byte c = b[firstNonWs];
            if (c == '<' || c == '{' || c == '[') return null;
        }
        if ((b[0] == 0x4D && b[1] == 0x5A)
                || (b[0] == 0x50 && b[1] == 0x4B)
                || (b[0] == 0x7F && b[1] == 0x45)
                || (b[0] == '#' && b[1] == '!')) {
            return null;
        }

        if (b[0] == 0x49 && b[1] == 0x44 && b[2] == 0x33) return "mp3"; // ID3v2
        if (len >= 8 && b[4] == 0x66 && b[5] == 0x74 && b[6] == 0x79 && b[7] == 0x70) return "m4a"; // ftyp
        if (b[0] == 0x66 && b[1] == 0x4C && b[2] == 0x61 && b[3] == 0x43) return "flac"; // fLaC
        if (b[0] == 0x4F && b[1] == 0x67 && b[2] == 0x67 && b[3] == 0x53) return "ogg"; // OggS
        if (len >= 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                && b[8] == 'W' && b[9] == 'A' && b[10] == 'V' && b[11] == 'E') {
            return "wav";
        }

        // Scan up to 2048 bytes for raw MPEG frame sync (handles zero-padded MP3 headers)
        int scanLimit = Math.min(len - 3, 2048);
        for (int i = 0; i <= scanLimit; i++) {
            if (b[i] == 0x49 && b[i + 1] == 0x44 && b[i + 2] == 0x33) return "mp3";
            if ((b[i] & 0xFF) == 0xFF && (b[i + 1] & 0xE0) == 0xE0) {
                int ver = (b[i + 1] >> 3) & 0x03;
                int layer = (b[i + 1] >> 1) & 0x03;
                int br = (b[i + 2] >> 4) & 0x0F;
                int sr = (b[i + 2] >> 2) & 0x03;
                if (ver != 1 && layer != 0 && br != 0 && br != 0x0F && sr != 0x03) {
                    return "mp3";
                }
            }
        }
        return null;
    }

    public static String mimeForExt(String ext) {
        if ("flac".equalsIgnoreCase(ext)) return "audio/flac";
        if ("ogg".equalsIgnoreCase(ext)) return "audio/ogg";
        if ("wav".equalsIgnoreCase(ext)) return "audio/wav";
        if ("m4a".equalsIgnoreCase(ext)) return "audio/mp4";
        return "audio/mpeg";
    }

    // ==================== SAFE HTTPS CLIENT WITH COOKIES & REDIRECTS ====================

    private void captureCookies(String host, HttpsURLConnection conn) {
        if (host == null || conn == null) return;
        try {
            Map<String, List<String>> hdrs = conn.getHeaderFields();
            if (hdrs == null) return;
            List<String> setCookies = hdrs.get("Set-Cookie");
            if (setCookies == null) setCookies = hdrs.get("set-cookie");
            if (setCookies == null || setCookies.isEmpty()) return;
            StringBuilder sb = new StringBuilder();
            String prev = hostCookieJar.get(host);
            Map<String, String> kv = new LinkedHashMap<>();
            if (prev != null && !prev.isEmpty()) {
                for (String p : prev.split(";\\s*")) {
                    int eq = p.indexOf('=');
                    if (eq > 0) kv.put(p.substring(0, eq), p.substring(eq + 1));
                }
            }
            for (String sc : setCookies) {
                if (sc == null) continue;
                String pair = sc.split(";", 2)[0].trim();
                int eq = pair.indexOf('=');
                if (eq > 0) kv.put(pair.substring(0, eq), pair.substring(eq + 1));
            }
            for (Map.Entry<String, String> e : kv.entrySet()) {
                if (sb.length() > 0) sb.append("; ");
                sb.append(e.getKey()).append("=").append(e.getValue());
            }
            if (sb.length() > 0) {
                hostCookieJar.put(host.toLowerCase(Locale.US), sb.toString());
            }
        } catch (Exception ignored) {}
    }

    private HttpsURLConnection openSafeHttpsConnection(
            String urlStr,
            String rangeHeader,
            String referer,
            boolean allowAnyDirectHttps,
            int connectTimeoutMs,
            int readTimeoutMs
    ) throws IOException {
        String current = urlStr;
        for (int hop = 0; hop < 6; hop++) {
            JSONObject check = validateOnlineUrlSafety(current, allowAnyDirectHttps);
            if (!check.optBoolean("safe", false)) {
                throw new IOException(check.optString("reason", "Небезопасный URL"));
            }
            URL url = new URL(current);
            String host = url.getHost().toLowerCase(Locale.US);
            HttpsURLConnection conn = (HttpsURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(connectTimeoutMs);
            conn.setReadTimeout(readTimeoutMs);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("User-Agent", userAgentForUrl(current, host));
            conn.setRequestProperty("Accept", "*/*");
            conn.setRequestProperty("Accept-Language", "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7");
            if (referer != null && !referer.isEmpty()) {
                conn.setRequestProperty("Referer", referer);
            }
            String cookie = hostCookieJar.get(host);
            if (cookie != null && !cookie.isEmpty()) {
                conn.setRequestProperty("Cookie", cookie);
            }
            if (rangeHeader != null && !rangeHeader.isEmpty()) {
                conn.setRequestProperty("Range", rangeHeader);
            }
            int code = conn.getResponseCode();
            captureCookies(host, conn);
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                    || code == HttpURLConnection.HTTP_MOVED_TEMP
                    || code == HttpURLConnection.HTTP_SEE_OTHER
                    || code == 307 || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.isEmpty()) {
                    throw new IOException("Пустой редирект сервера");
                }
                current = new URL(url, loc).toString();
                continue;
            }
            return conn;
        }
        throw new IOException("Слишком много перенаправлений");
    }

    private byte[] fetchBytesSafe(
            String urlStr,
            int maxBytes,
            String referer,
            int connectTimeoutMs,
            int readTimeoutMs
    ) throws IOException {
        HttpsURLConnection conn = openSafeHttpsConnection(
                urlStr, null, referer, true, connectTimeoutMs, readTimeoutMs
        );
        try {
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                throw new IOException("HTTP " + code);
            }
            try (InputStream in = conn.getInputStream();
                 ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                byte[] buf = new byte[8192];
                int n;
                int total = 0;
                while ((n = in.read(buf)) != -1) {
                    total += n;
                    if (total > maxBytes) {
                        throw new IOException("Превышен лимит ответа");
                    }
                    bos.write(buf, 0, n);
                }
                return bos.toByteArray();
            }
        } finally {
            conn.disconnect();
        }
    }

    private String fetchTextSafe(String urlStr, String referer, int connectTimeoutMs, int readTimeoutMs) throws IOException {
        byte[] bytes = fetchBytesSafe(urlStr, 4 * 1024 * 1024, referer, connectTimeoutMs, readTimeoutMs);
        return new String(bytes, StandardCharsets.UTF_8);
    }

    private String postJsonSafe(String urlStr, String jsonBody, int timeoutMs) throws IOException {
        JSONObject check = validateOnlineUrlSafety(urlStr, false);
        if (!check.optBoolean("safe", false)) {
            throw new IOException(check.optString("reason", "Небезопасный адрес API"));
        }
        URL url = new URL(urlStr);
        HttpsURLConnection conn = (HttpsURLConnection) url.openConnection();
        try {
            conn.setConnectTimeout(timeoutMs);
            conn.setReadTimeout(timeoutMs);
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setRequestProperty("User-Agent", userAgentForHost(url.getHost()));
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            conn.setRequestProperty("Accept", "application/json");
            byte[] payload = jsonBody.getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(payload);
            }
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                throw new IOException("HTTP " + code);
            }
            try (InputStream in = conn.getInputStream();
                 ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                byte[] buf = new byte[8192];
                int n;
                int total = 0;
                while ((n = in.read(buf)) != -1) {
                    total += n;
                    if (total > 3 * 1024 * 1024) break;
                    bos.write(buf, 0, n);
                }
                return new String(bos.toByteArray(), StandardCharsets.UTF_8);
            }
        } finally {
            conn.disconnect();
        }
    }

    private static String unescapeHtmlEntities(String s) {
        if (s == null || s.isEmpty()) return "";
        return s.replace("&quot;", "\"")
                .replace("&#34;", "\"")
                .replace("&apos;", "'")
                .replace("&#39;", "'")
                .replace("&#x27;", "'")
                .replace("&lt;", "<")
                .replace("&gt;", ">")
                .replace("&amp;", "&");
    }

    private static String encodeUrlPathSegment(String seg) {
        if (seg == null) return "";
        try {
            String[] parts = seg.split("/", -1);
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < parts.length; i++) {
                if (i > 0) sb.append('/');
                sb.append(URLEncoder.encode(parts[i], "UTF-8").replace("+", "%20"));
            }
            return sb.toString();
        } catch (Exception e) {
            return seg.replace(" ", "%20");
        }
    }

    // ==================== PROVIDER 1: BANDCAMP (WORKS IN RF WITHOUT VPN) ====================

    private List<RankedTrack> queryBandcampTracks(String query) throws Exception {
        JSONObject reqBody = new JSONObject();
        reqBody.put("search_text", query);
        reqBody.put("search_filter", "t");
        reqBody.put("full_page", true);
        reqBody.put("fan_id", JSONObject.NULL);

        String resp = postJsonSafe(
                "https://bandcamp.com/api/bcsearch_public_api/1/autocomplete_elastic",
                reqBody.toString(),
                7500
        );
        JSONObject root = new JSONObject(resp);
        JSONObject auto = root.optJSONObject("auto");
        JSONArray results = auto != null ? auto.optJSONArray("results") : null;
        List<RankedTrack> list = new ArrayList<>();
        if (results == null) return list;

        for (int i = 0; i < results.length(); i++) {
            JSONObject r = results.optJSONObject(i);
            if (r == null || !"t".equals(r.optString("type", ""))) continue;
            String trackUrl = r.optString("item_url_path", "").trim();
            if (!trackUrl.startsWith("https://") || !trackUrl.contains(".bandcamp.com/track/")) {
                continue;
            }
            long id = r.optLong("id", Math.abs(trackUrl.hashCode()));
            String title = r.optString("name", "Bandcamp Track").trim();
            String artist = r.optString("band_name", "Bandcamp").trim();
            String album = r.isNull("album_name") ? "" : r.optString("album_name", "").trim();
            long artId = r.optLong("art_id", 0L);
            long imgId = r.optLong("img_id", 0L);
            String art = "";
            if (artId > 0L) {
                art = "https://f4.bcbits.com/img/a" + artId + "_10.jpg";
            } else if (imgId > 0L) {
                art = "https://f4.bcbits.com/img/" + String.format(Locale.US, "%010d", imgId) + "_10.jpg";
            } else {
                art = r.optString("img", "").replace("http://", "https://");
            }

            JSONObject item = new JSONObject();
            item.put("id", "bc_" + id);
            item.put("platformId", "bandcamp");
            item.put("platformName", "Bandcamp");
            item.put("worksWithoutVpn", true);
            item.put("trustedPlatform", true);
            item.put("title", title);
            item.put("artist", artist);
            item.put("uploader", artist);
            item.put("album", album.isEmpty() ? "Bandcamp" : album);
            item.put("duration", 0L);
            item.put("sizeBytes", 0L);
            item.put("playbackCount", 0L);
            item.put("qualityLabel", "MP3 128 kbps");
            item.put("artUrl", art);
            item.put("permalinkUrl", trackUrl);
            item.put("transcodingUrl", trackUrl);
            item.put("transcodingProto", "bandcamp_page");
            item.put("transcodingMime", "audio/mpeg");
            item.put("trackAuth", "");

            double sc = computeRelevanceScore(item, query, i) + 4.0;
            // Boost official OST albums (e.g. DELTARUNE Chapter 1 OST by Toby Fox)
            String lowAlb = album.toLowerCase(Locale.ROOT);
            if (lowAlb.contains("ost") || lowAlb.contains("soundtrack")) {
                sc += 7.0;
            }
            list.add(new RankedTrack(sc, item));
        }
        return list;
    }

    private JSONArray resolveBandcampUrlItems(String bcUrl) throws Exception {
        String html = fetchTextSafe(bcUrl, "https://bandcamp.com/", DEFAULT_CONNECT_TIMEOUT_MS, DEFAULT_READ_TIMEOUT_MS);
        Matcher m = Pattern.compile("data-tralbum=\"([^\"]+)\"").matcher(html);
        if (!m.find()) {
            throw new IOException("На странице Bandcamp не найден аудиопоток");
        }
        JSONObject tr = new JSONObject(unescapeHtmlEntities(m.group(1)));
        String bandArtist = tr.optString("artist", "Bandcamp").trim();
        JSONObject current = tr.optJSONObject("current");
        String albumTitle = current != null ? current.optString("title", "Bandcamp").trim() : "Bandcamp";
        long artId = tr.optLong("art_id", 0L);
        String artUrl = artId > 0L ? "https://f4.bcbits.com/img/a" + artId + "_10.jpg" : "";
        if (artUrl.isEmpty()) {
            Matcher ogM = Pattern.compile("<meta[^>]+property=[\"']og:image[\"'][^>]+content=[\"'](https://[^\"']+)[\"']",
                    Pattern.CASE_INSENSITIVE).matcher(html);
            if (ogM.find()) {
                artUrl = unescapeHtmlEntities(ogM.group(1));
            }
        }
        String baseHost = new URL(bcUrl).getProtocol() + "://" + new URL(bcUrl).getHost();
        String pageHtmlLyrics = "";
        Matcher lyrDivM = Pattern.compile(
                "<div[^>]+class=[\"'][^\"']*lyricsText[^\"']*[\"'][^>]*>([\\s\\S]*?)</div>",
                Pattern.CASE_INSENSITIVE
        ).matcher(html);
        if (lyrDivM.find()) {
            pageHtmlLyrics = cleanHtmlToPlainLyrics(lyrDivM.group(1));
        }
        String currentLyrics = current != null ? current.optString("lyrics", "").trim() : "";

        JSONArray trackInfo = tr.optJSONArray("trackinfo");
        JSONArray out = new JSONArray();
        if (trackInfo == null) return out;

        for (int i = 0; i < Math.min(100, trackInfo.length()); i++) {
            JSONObject t = trackInfo.optJSONObject(i);
            if (t == null) continue;
            JSONObject fileObj = t.optJSONObject("file");
            String mp3Stream = fileObj != null ? fileObj.optString("mp3-128", "") : "";
            if (mp3Stream == null || mp3Stream.isEmpty()) continue;
            if (mp3Stream.startsWith("//")) mp3Stream = "https:" + mp3Stream;

            long tid = t.optLong("track_id", t.optLong("id", i + 1));
            String title = t.optString("title", albumTitle).trim();
            double durSec = t.optDouble("duration", 0.0);
            long durMs = durSec > 0 ? Math.round(durSec * 1000.0) : 0L;
            long estBytes = durSec > 0 ? Math.round(durSec * 16000.0) : 0L;
            String titleLink = t.optString("title_link", "");
            String pageUrl = titleLink.startsWith("http")
                    ? titleLink
                    : (titleLink.startsWith("/") ? baseHost + titleLink : bcUrl);

            String trackLyrics = t.optString("lyrics", "").trim();
            if (trackLyrics.isEmpty() && i == 0) {
                trackLyrics = !currentLyrics.isEmpty() ? currentLyrics : pageHtmlLyrics;
            }

            CachedBandcampStream entry = new CachedBandcampStream(
                    mp3Stream, durMs, artUrl, trackLyrics, System.currentTimeMillis() + 15L * 60L * 1000L
            );
            bandcampStreamCache.put(pageUrl, entry);
            if (i == 0) {
                bandcampStreamCache.put(bcUrl, entry);
            }

            JSONObject item = new JSONObject();
            item.put("id", "bc_" + tid);
            item.put("platformId", "bandcamp");
            item.put("platformName", "Bandcamp");
            item.put("worksWithoutVpn", true);
            item.put("trustedPlatform", true);
            item.put("title", title);
            item.put("artist", bandArtist);
            item.put("uploader", bandArtist);
            item.put("album", albumTitle);
            item.put("duration", durMs);
            item.put("sizeBytes", estBytes);
            item.put("qualityLabel", "MP3 128 kbps");
            item.put("artUrl", artUrl);
            item.put("permalinkUrl", pageUrl);
            item.put("transcodingUrl", pageUrl);
            item.put("transcodingProto", "bandcamp_page");
            item.put("transcodingMime", "audio/mpeg");
            item.put("trackAuth", "");
            out.put(item);
        }
        return out;
    }

    private String resolveBandcampStreamUrl(String trackPageUrl) throws Exception {
        CachedBandcampStream cached = bandcampStreamCache.get(trackPageUrl);
        if (cached != null && cached.expiresAtMs > System.currentTimeMillis() && !cached.streamUrl.isEmpty()) {
            return cached.streamUrl;
        }
        JSONArray items = resolveBandcampUrlItems(trackPageUrl);
        if (items.length() > 0) {
            CachedBandcampStream fresh = bandcampStreamCache.get(trackPageUrl);
            if (fresh != null && !fresh.streamUrl.isEmpty()) {
                return fresh.streamUrl;
            }
            String firstPage = items.getJSONObject(0).optString("transcodingUrl", "");
            CachedBandcampStream firstCached = bandcampStreamCache.get(firstPage);
            if (firstCached != null && !firstCached.streamUrl.isEmpty()) {
                return firstCached.streamUrl;
            }
        }
        throw new IOException("Поток Bandcamp недоступен для этого трека");
    }

    // ==================== PROVIDER 2: INTERNET ARCHIVE (MP3 & LOSSLESS FLAC WITHOUT VPN) ====================

    private List<RankedTrack> queryArchiveOrgTracks(final String query) throws Exception {
        String cleanQ = query.replaceAll("[\"():\\\\]", " ").replaceAll("\\s+", " ").trim();
        if (cleanQ.isEmpty()) return Collections.emptyList();
        String[] qTokens = cleanQ.toLowerCase(Locale.ROOT).split("\\s+");
        StringBuilder andTerms = new StringBuilder();
        for (String tok : qTokens) {
            if (tok.isEmpty()) continue;
            if (andTerms.length() > 0) andTerms.append(" AND ");
            andTerms.append(tok);
        }
        String termExpr = andTerms.length() > 0 ? andTerms.toString() : cleanQ;
        String lucene = "((title:(\"" + cleanQ + "\") OR creator:(\"" + cleanQ + "\") OR subject:(\"" + cleanQ + "\"))"
                + " OR (title:(" + termExpr + ") OR creator:(" + termExpr + ")))"
                + " AND mediatype:(audio)"
                + " AND NOT collection:(podcasts) AND NOT collection:(librivoxaudio) AND NOT collection:(oldtimeradio)";
        String api = "https://archive.org/advancedsearch.php?q="
                + URLEncoder.encode(lucene, "UTF-8")
                + "&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=downloads"
                + "&sort[]=downloads+desc&rows=7&output=json";

        String txt = fetchTextSafe(api, null, 7000, 8000);
        JSONObject root = new JSONObject(txt);
        JSONObject resp = root.optJSONObject("response");
        JSONArray docs = resp != null ? resp.optJSONArray("docs") : null;
        if (docs == null || docs.length() == 0) return Collections.emptyList();

        final boolean preferFlac = query.toLowerCase(Locale.ROOT).contains("flac")
                || query.toLowerCase(Locale.ROOT).contains("lossless");

        List<Future<List<RankedTrack>>> futures = new ArrayList<>();
        int count = Math.min(5, docs.length());
        for (int i = 0; i < count; i++) {
            final JSONObject doc = docs.optJSONObject(i);
            final int docIdx = i;
            if (doc == null) continue;
            futures.add(searchPool.submit(() -> fetchArchiveItemTracks(doc, docIdx, query, qTokens, preferFlac)));
        }

        List<RankedTrack> all = new ArrayList<>();
        for (Future<List<RankedTrack>> f : futures) {
            try {
                List<RankedTrack> part = f.get(4200, TimeUnit.MILLISECONDS);
                if (part != null) all.addAll(part);
            } catch (Exception ignored) {}
        }
        return all;
    }

    private List<RankedTrack> fetchArchiveItemTracks(
            JSONObject doc,
            int docIdx,
            String rawQuery,
            String[] qTokens,
            boolean preferFlac
    ) {
        List<RankedTrack> out = new ArrayList<>();
        try {
            String identifier = doc.optString("identifier", "").trim();
            if (identifier.isEmpty()) return out;
            String itemTitle = doc.optString("title", identifier).trim();
            String itemCreator = doc.optString("creator", "Archive.org").trim();
            if (itemCreator.startsWith("[") && itemCreator.endsWith("]")) {
                JSONArray ca = new JSONArray(itemCreator);
                if (ca.length() > 0) itemCreator = ca.optString(0, "Archive.org");
            }
            long downloads = Math.max(0L, doc.optLong("downloads", 0L));

            String filesJson = fetchTextSafe("https://archive.org/metadata/" + URLEncoder.encode(identifier, "UTF-8") + "/files", null, 3500, 4000);
            JSONObject filesRoot = new JSONObject(filesJson);
            JSONArray files = filesRoot.optJSONArray("result");
            if (files == null || files.length() == 0) return out;

            // Deduplicate base track names so we pick MP3 (or FLAC if requested) instead of listing duplicates
            Map<String, JSONObject> chosenByBase = new LinkedHashMap<>();
            for (int i = 0; i < files.length(); i++) {
                JSONObject f = files.optJSONObject(i);
                if (f == null) continue;
                String name = f.optString("name", "");
                String low = name.toLowerCase(Locale.US);
                if (low.endsWith("_64kb.mp3") || low.contains("spectrogram")) continue;
                boolean isMp3 = low.endsWith(".mp3");
                boolean isFlac = low.endsWith(".flac");
                boolean isOgg = low.endsWith(".ogg");
                boolean isM4a = low.endsWith(".m4a");
                if (!isMp3 && !isFlac && !isOgg && !isM4a) continue;

                int dot = name.lastIndexOf('.');
                String baseKey = (dot > 0 ? name.substring(0, dot) : name).toLowerCase(Locale.ROOT);
                JSONObject existing = chosenByBase.get(baseKey);
                if (existing == null) {
                    chosenByBase.put(baseKey, f);
                } else {
                    String exLow = existing.optString("name", "").toLowerCase(Locale.US);
                    if (preferFlac && isFlac && !exLow.endsWith(".flac")) {
                        chosenByBase.put(baseKey, f);
                    } else if (!preferFlac && isMp3 && !exLow.endsWith(".mp3")) {
                        chosenByBase.put(baseKey, f);
                    }
                }
            }

            List<JSONObject> candidates = new ArrayList<>(chosenByBase.values());
            // Sort candidates inside multi-track albums so files matching query tokens come first!
            Collections.sort(candidates, (a, b) -> {
                int sa = countTokenHits(a, qTokens);
                int sb = countTokenHits(b, qTokens);
                return Integer.compare(sb, sa);
            });

            int cap = (rawQuery == null || rawQuery.trim().isEmpty()) ? 100 : 3;
            int maxPerAlbum = Math.min(cap, candidates.size());
            for (int k = 0; k < maxPerAlbum; k++) {
                JSONObject f = candidates.get(k);
                String fileName = f.optString("name", "");
                String low = fileName.toLowerCase(Locale.US);
                String ext = low.endsWith(".flac") ? "FLAC"
                        : low.endsWith(".ogg") ? "OGG"
                        : low.endsWith(".m4a") ? "M4A" : "MP3";
                String mime = low.endsWith(".flac") ? "audio/flac"
                        : low.endsWith(".ogg") ? "audio/ogg"
                        : low.endsWith(".m4a") ? "audio/mp4" : "audio/mpeg";

                String trackTitle = f.optString("title", "").trim();
                if (trackTitle.isEmpty()) {
                    trackTitle = candidates.size() == 1
                            ? itemTitle
                            : fileName.replaceFirst("\\.[^.]+$", "").replace('_', ' ');
                }
                String artist = f.optString("artist", f.optString("creator", itemCreator)).trim();
                if (artist.isEmpty()) artist = itemCreator;

                long durMs = 0L;
                String lenStr = f.optString("length", "");
                if (!lenStr.isEmpty()) {
                    durMs = parseDurationStringMs(lenStr);
                }
                long sizeBytes = 0L;
                try {
                    sizeBytes = Long.parseLong(f.optString("size", "0"));
                } catch (Exception ignored) {}

                String streamUrl = "https://archive.org/download/"
                        + encodeUrlPathSegment(identifier) + "/"
                        + encodeUrlPathSegment(fileName);
                String artUrl = "https://archive.org/services/img/" + encodeUrlPathSegment(identifier);

                JSONObject item = new JSONObject();
                item.put("id", "ia_" + Math.abs((identifier + "/" + fileName).hashCode()));
                item.put("platformId", "archive");
                item.put("platformName", "Archive.org");
                item.put("worksWithoutVpn", true);
                item.put("trustedPlatform", true);
                item.put("title", trackTitle);
                item.put("artist", artist);
                item.put("uploader", itemCreator);
                item.put("album", itemTitle);
                item.put("duration", durMs);
                item.put("sizeBytes", sizeBytes);
                item.put("playbackCount", downloads);
                item.put("qualityLabel", "FLAC".equals(ext) ? "FLAC Lossless" : ext);
                item.put("artUrl", artUrl);
                item.put("permalinkUrl", "https://archive.org/details/" + identifier);
                item.put("transcodingUrl", streamUrl);
                item.put("transcodingProto", "direct");
                item.put("transcodingMime", mime);
                item.put("trackAuth", "");

                double sc = computeRelevanceScore(item, rawQuery, docIdx * 2 + k);
                out.add(new RankedTrack(sc, item));
            }
        } catch (Exception ignored) {}
        return out;
    }

    private static int countTokenHits(JSONObject fileObj, String[] tokens) {
        if (tokens == null || tokens.length == 0) return 0;
        String hay = (fileObj.optString("title", "") + " " + fileObj.optString("name", ""))
                .toLowerCase(Locale.ROOT);
        int hits = 0;
        for (String t : tokens) {
            if (t.length() >= 2 && hay.contains(t)) hits++;
        }
        return hits;
    }

    private static long parseDurationStringMs(String s) {
        if (s == null || s.trim().isEmpty()) return 0L;
        String v = s.trim();
        try {
            if (v.contains(":")) {
                String[] parts = v.split(":");
                long sec = 0L;
                for (String p : parts) {
                    sec = sec * 60L + Math.round(Double.parseDouble(p));
                }
                return sec * 1000L;
            }
            return Math.round(Double.parseDouble(v) * 1000.0);
        } catch (Exception e) {
            return 0L;
        }
    }

    // ==================== PROVIDER 3: HITMOTOP / HITMOX (RU DIRECT MP3 WITHOUT VPN) ====================

    private List<RankedTrack> queryHitmotopTracks(String query, boolean isDefaultPopular) {
        for (String origin : HITMO_MIRRORS) {
            try {
                String path = (isDefaultPopular || query.isEmpty())
                        ? "/songs/top-today"
                        : "/search?q=" + URLEncoder.encode(query, "UTF-8");
                String html = fetchTextSafe(origin + path, origin + "/", 4500, 6000);
                List<RankedTrack> parsed = parseHitmoHtml(html, origin, query);
                if (!parsed.isEmpty()) {
                    return parsed;
                }
            } catch (Exception ignored) {}
        }
        return Collections.emptyList();
    }

    private List<RankedTrack> parseHitmoHtml(String html, String origin, String query) {
        List<RankedTrack> list = new ArrayList<>();
        if (html == null || html.isEmpty()) return list;

        Pattern itemPat = Pattern.compile(
                "<li[^>]*data-musmeta=(?:'([^']+)'|\"([^\"]+)\")[^>]*>([\\s\\S]*?)</li>",
                Pattern.CASE_INSENSITIVE
        );
        Pattern timePat = Pattern.compile("class=\"[^\"]*track__fulltime[^\"]*\"[^>]*>\\s*([0-9:]+)\\s*<");
        Pattern dlBtnPat = Pattern.compile("href=\"([^\"]+/(?:get/music|get/cuts)/[^\"]+)\"");

        Matcher m = itemPat.matcher(html);
        int idx = 0;
        while (m.find() && idx < 28) {
            try {
                String rawMeta = m.group(1) != null ? m.group(1) : m.group(2);
                String body = m.group(3) != null ? m.group(3) : "";
                JSONObject meta = new JSONObject(unescapeHtmlEntities(rawMeta));

                String artist = meta.optString("artist", "Исполнитель").trim();
                String title = meta.optString("title", "Трек").trim();
                String streamHref = "";
                Matcher dlM = dlBtnPat.matcher(body);
                if (dlM.find()) {
                    streamHref = unescapeHtmlEntities(dlM.group(1));
                }
                if (streamHref.isEmpty()) {
                    streamHref = meta.optString("url", "").trim();
                }
                if (streamHref.isEmpty()) continue;
                if (streamHref.startsWith("//")) streamHref = "https:" + streamHref;
                else if (streamHref.startsWith("/")) streamHref = origin + streamHref;
                streamHref = streamHref.replace("http://", "https://");

                String img = meta.optString("img", "").trim();
                if (img.startsWith("//")) img = "https:" + img;
                else if (img.startsWith("/")) img = origin + img;
                img = img.replace("http://", "https://");
                if (img.contains("no-cover")) img = "";

                long durMs = 0L;
                Matcher tm = timePat.matcher(body);
                if (tm.find()) {
                    durMs = parseDurationStringMs(tm.group(1));
                }
                if (durMs > 0L && durMs < 25000L) continue; // skip ringtones/stubs

                long estBytes = durMs > 0L ? (durMs * 256L * 1000L) / 8000L : 0L;
                String idStr = "hm_" + Math.abs(streamHref.hashCode());

                JSONObject item = new JSONObject();
                item.put("id", idStr);
                item.put("platformId", "hitmotop");
                item.put("platformName", "Hitmotop");
                item.put("worksWithoutVpn", true);
                item.put("trustedPlatform", true);
                item.put("title", title);
                item.put("artist", artist);
                item.put("uploader", "Hitmotop");
                item.put("album", "Hitmotop MP3");
                item.put("duration", durMs);
                item.put("sizeBytes", estBytes);
                item.put("playbackCount", 0L);
                item.put("qualityLabel", "MP3 320 kbps");
                item.put("artUrl", img);
                item.put("permalinkUrl", streamHref);
                item.put("transcodingUrl", streamHref);
                item.put("transcodingProto", "hitmo");
                item.put("transcodingMime", "audio/mpeg");
                item.put("trackAuth", origin + "/");

                double sc = computeRelevanceScore(item, query, idx) + 5.0;
                list.add(new RankedTrack(sc, item));
                idx++;
            } catch (Exception ignored) {}
        }
        return list;
    }

    private JSONArray resolveHitmoUrlItems(String hitmoUrl) throws Exception {
        URL u = new URL(hitmoUrl);
        String origin = u.getProtocol() + "://" + u.getHost();
        if (u.getPath().contains("/get/music/") || u.getPath().contains("/get/cuts/") || u.getPath().endsWith(".mp3")) {
            JSONObject item = new JSONObject();
            String fileTitle = new File(u.getPath()).getName().replaceFirst("\\.[^.]+$", "");
            item.put("id", "hm_" + Math.abs(hitmoUrl.hashCode()));
            item.put("platformId", "hitmotop");
            item.put("platformName", "Hitmotop");
            item.put("worksWithoutVpn", true);
            item.put("trustedPlatform", true);
            item.put("title", fileTitle);
            item.put("artist", "Hitmotop");
            item.put("album", "Hitmotop MP3");
            item.put("duration", 0L);
            item.put("sizeBytes", 0L);
            item.put("qualityLabel", "MP3");
            item.put("artUrl", "");
            item.put("permalinkUrl", hitmoUrl);
            item.put("transcodingUrl", hitmoUrl);
            item.put("transcodingProto", "hitmo");
            item.put("transcodingMime", "audio/mpeg");
            item.put("trackAuth", origin + "/");
            JSONArray arr = new JSONArray();
            arr.put(item);
            return arr;
        }
        String html = fetchTextSafe(hitmoUrl, origin + "/", 6000, 8000);
        List<RankedTrack> parsed = parseHitmoHtml(html, origin, "");
        JSONArray out = new JSONArray();
        for (RankedTrack rt : parsed) {
            out.put(rt.item);
        }
        return out;
    }

    // ==================== PROVIDER 4: SOUNDCLOUD (FIXED FOR ANDROID VPN) ====================

    private String ensureClientId(boolean forceRefresh, int timeoutMs) throws IOException {
        if (!forceRefresh && cachedClientId != null && !cachedClientId.isEmpty()) {
            return cachedClientId;
        }
        synchronized (clientIdLock) {
            if (!forceRefresh && cachedClientId != null && !cachedClientId.isEmpty()) {
                return cachedClientId;
            }
            String html = fetchTextSafe("https://soundcloud.com/", null, timeoutMs, timeoutMs);
            Pattern scriptPat = Pattern.compile("https://a-v2\\.sndcdn\\.com/assets/[^\"'\\s]+\\.js");
            Matcher m = scriptPat.matcher(html);
            List<String> scripts = new ArrayList<>();
            while (m.find()) {
                scripts.add(m.group());
            }
            Pattern cidPat1 = Pattern.compile("client_id\\s*:\\s*\"([a-zA-Z0-9]{32})\"");
            Pattern cidPat2 = Pattern.compile("client_id=([a-zA-Z0-9]{32})");
            for (int i = scripts.size() - 1; i >= 0; i--) {
                try {
                    String js = fetchTextSafe(scripts.get(i), null, timeoutMs, timeoutMs);
                    Matcher m1 = cidPat1.matcher(js);
                    if (m1.find()) {
                        cachedClientId = m1.group(1);
                        return cachedClientId;
                    }
                    Matcher m2 = cidPat2.matcher(js);
                    if (m2.find()) {
                        cachedClientId = m2.group(1);
                        return cachedClientId;
                    }
                } catch (Exception ignored) {}
            }
            if (cachedClientId != null && !cachedClientId.isEmpty()) {
                return cachedClientId;
            }
            throw new IOException("Не удалось получить ключ сессии SoundCloud");
        }
    }

    private String fetchSoundCloudApi(String urlWithoutClientId, int timeoutMs) throws IOException {
        String cid = ensureClientId(false, timeoutMs);
        String sep = urlWithoutClientId.contains("?") ? "&" : "?";
        try {
            return fetchTextSafe(
                    urlWithoutClientId + sep + "client_id=" + URLEncoder.encode(cid, "UTF-8"),
                    null, timeoutMs, timeoutMs
            );
        } catch (IOException e) {
            if (e.getMessage() != null && (e.getMessage().contains("401") || e.getMessage().contains("403"))) {
                String fresh = ensureClientId(true, timeoutMs);
                return fetchTextSafe(
                        urlWithoutClientId + sep + "client_id=" + URLEncoder.encode(fresh, "UTF-8"),
                        null, timeoutMs, timeoutMs
                );
            }
            throw e;
        }
    }

    public static byte[] patchInitMp4Duration(byte[] orig, long durationMs) {
        if (orig == null || orig.length < 36 || durationMs <= 0) return orig;
        byte[] buf = orig.clone();
        long[] mvhdTimescale = new long[]{1000L};
        patchMp4BoxesRecursive(buf, 0, buf.length, durationMs, mvhdTimescale);
        return buf;
    }

    private static void patchMp4BoxesRecursive(byte[] buf, int start, int end, long durationMs, long[] mvhdTs) {
        int pos = start;
        while (pos + 8 <= end) {
            int sz = ByteBuffer.wrap(buf, pos, 4).getInt();
            if (sz < 8 || pos + sz > end) break;
            String typ = new String(buf, pos + 4, 4, StandardCharsets.ISO_8859_1);
            if ("mvhd".equals(typ)) {
                int ver = buf[pos + 8] & 0xFF;
                if (ver == 0 && sz >= 28) {
                    long ts = ByteBuffer.wrap(buf, pos + 20, 4).getInt() & 0xFFFFFFFFL;
                    if (ts <= 0) ts = 1000L;
                    mvhdTs[0] = ts;
                    int durTicks = (int) Math.round((durationMs * ts) / 1000.0);
                    ByteBuffer.wrap(buf, pos + 24, 4).putInt(durTicks);
                }
            } else if ("tkhd".equals(typ)) {
                int ver = buf[pos + 8] & 0xFF;
                if (ver == 0 && sz >= 32) {
                    int durTicks = (int) Math.round((durationMs * mvhdTs[0]) / 1000.0);
                    ByteBuffer.wrap(buf, pos + 28, 4).putInt(durTicks);
                }
            } else if ("elst".equals(typ)) {
                int ver = buf[pos + 8] & 0xFF;
                if (ver == 0 && sz >= 28) {
                    int entryCount = ByteBuffer.wrap(buf, pos + 12, 4).getInt();
                    if (entryCount >= 1) {
                        int segDur = ByteBuffer.wrap(buf, pos + 16, 4).getInt();
                        if (segDur == 0) {
                            int durTicks = (int) Math.round((durationMs * mvhdTs[0]) / 1000.0);
                            ByteBuffer.wrap(buf, pos + 16, 4).putInt(durTicks);
                        }
                    }
                }
            } else if ("mdhd".equals(typ)) {
                int ver = buf[pos + 8] & 0xFF;
                if (ver == 0 && sz >= 28) {
                    long mdTs = ByteBuffer.wrap(buf, pos + 20, 4).getInt() & 0xFFFFFFFFL;
                    if (mdTs <= 0) mdTs = 44100L;
                    int durTicks = (int) Math.round((durationMs * mdTs) / 1000.0);
                    ByteBuffer.wrap(buf, pos + 24, 4).putInt(durTicks);
                }
            } else if ("moov".equals(typ) || "trak".equals(typ) || "mdia".equals(typ) || "edts".equals(typ)) {
                patchMp4BoxesRecursive(buf, pos + 8, pos + sz, durationMs, mvhdTs);
            }
            pos += sz;
        }
    }

    public static int findMoofStartOffset(byte[] seg) {
        if (seg == null) return 0;
        int pos = 0;
        while (pos + 8 <= seg.length) {
            int sz = ByteBuffer.wrap(seg, pos, 4).getInt();
            if (sz < 8 || pos + sz > seg.length) break;
            String typ = new String(seg, pos + 4, 4, StandardCharsets.ISO_8859_1);
            if ("styp".equals(typ) || "sidx".equals(typ)) {
                pos += sz;
            } else {
                break;
            }
        }
        return pos;
    }

    private static class RankedTrack {
        final double score;
        final JSONObject item;

        RankedTrack(double score, JSONObject item) {
            this.score = score;
            this.item = item;
        }
    }

    private JSONObject parseSoundCloudTrackObj(JSONObject d) {
        if (d == null) return null;
        JSONObject media = d.optJSONObject("media");
        if (media == null) return null;
        JSONArray trans = media.optJSONArray("transcodings");
        if (trans == null || trans.length() == 0) return null;

        JSONObject chosen = null;
        int bestRank = -1;
        for (int i = 0; i < trans.length(); i++) {
            JSONObject tr = trans.optJSONObject(i);
            if (tr == null || tr.optBoolean("snipped", false)) continue;
            JSONObject fmt = tr.optJSONObject("format");
            if (fmt == null) continue;
            String proto = fmt.optString("protocol", "");
            String mime = fmt.optString("mime_type", "").toLowerCase(Locale.US);
            String preset = tr.optString("preset", "").toLowerCase(Locale.US);

            if (!"hls".equals(proto) && !"progressive".equals(proto)) continue;
            if (mime.contains("mpegurl")) continue;

            int rank = 0;
            if ("hls".equals(proto) && mime.contains("mp4") && preset.contains("160")) rank = 40;
            else if ("progressive".equals(proto) && mime.contains("mpeg")) rank = 35;
            else if ("hls".equals(proto) && mime.contains("mp4")) rank = 30;
            else if ("hls".equals(proto) && mime.contains("mpeg")) rank = 20;
            if (rank > bestRank) {
                bestRank = rank;
                chosen = tr;
            }
        }
        if (chosen == null) return null;

        try {
            long id = d.optLong("id", 0L);
            if (id <= 0L) return null;
            JSONObject user = d.optJSONObject("user");
            JSONObject pubMeta = d.optJSONObject("publisher_metadata");

            String rawTitle = d.optString("title", "SoundCloud Track").trim();
            String uploader = user != null ? user.optString("username", "SoundCloud") : "SoundCloud";
            String artist = (pubMeta != null && !pubMeta.optString("artist", "").trim().isEmpty())
                    ? pubMeta.optString("artist", "").trim()
                    : uploader;
            String genre = d.optString("genre", "").trim();
            long durationMs = Math.max(0L, d.optLong("duration", 0L));
            long plays = Math.max(0L, d.optLong("playback_count", 0L));
            long likes = Math.max(0L, d.optLong("likes_count", 0L));

            String art = d.optString("artwork_url", "");
            if ((art == null || art.isEmpty() || "null".equals(art)) && user != null) {
                art = user.optString("avatar_url", "");
            }
            if (art != null && !art.isEmpty() && !"null".equals(art)) {
                art = art.replace("-large.", "-t500x500.").replace("http://", "https://");
            } else {
                art = "";
            }

            JSONObject fmt = chosen.optJSONObject("format");
            String proto = fmt != null ? fmt.optString("protocol", "hls") : "hls";
            String mime = fmt != null ? fmt.optString("mime_type", "audio/mp4") : "audio/mp4";
            String preset = chosen.optString("preset", "aac");
            String transUrl = chosen.optString("url", "");
            String trackAuth = d.optString("track_authorization", "");

            int kbps = preset.contains("160") ? 160 : (preset.contains("128") || "progressive".equals(proto) ? 128 : 96);
            long estBytes = durationMs > 0 ? (durationMs * kbps * 1000L) / 8000L : 0L;

            JSONObject item = new JSONObject();
            item.put("id", "sc_" + id);
            item.put("scId", id);
            item.put("platformId", "soundcloud");
            item.put("platformName", "SoundCloud");
            item.put("worksWithoutVpn", false);
            item.put("trustedPlatform", true);
            item.put("title", rawTitle);
            item.put("artist", artist);
            item.put("uploader", uploader);
            item.put("album", genre.isEmpty() ? "SoundCloud" : genre + " • SoundCloud");
            item.put("duration", durationMs);
            item.put("sizeBytes", estBytes);
            item.put("playbackCount", plays);
            item.put("likesCount", likes);
            item.put("qualityLabel", preset.contains("160") ? "HQ 160 kbps" : (mime.contains("mp4") ? "AAC" : "MP3"));
            item.put("artUrl", art);
            item.put("permalinkUrl", d.optString("permalink_url", ""));
            item.put("transcodingUrl", transUrl);
            item.put("transcodingProto", proto);
            item.put("transcodingMime", mime);
            item.put("trackAuth", trackAuth);
            return item;
        } catch (Exception e) {
            return null;
        }
    }

    private List<RankedTrack> querySoundCloudTracks(String query, int timeoutMs) throws Exception {
        String api = "https://api-v2.soundcloud.com/search/tracks?q="
                + URLEncoder.encode(query, "UTF-8") + "&limit=24";
        JSONObject root = new JSONObject(fetchSoundCloudApi(api, timeoutMs));
        JSONArray coll = root.optJSONArray("collection");
        List<RankedTrack> list = new ArrayList<>();
        if (coll == null) return list;
        for (int i = 0; i < coll.length(); i++) {
            JSONObject item = parseSoundCloudTrackObj(coll.optJSONObject(i));
            if (item != null) {
                double sc = computeRelevanceScore(item, query, i);
                list.add(new RankedTrack(sc, item));
            }
        }
        return list;
    }

    private JSONObject resolveSoundCloudUrlCollection(String scUrl) throws Exception {
        return resolveSoundCloudUrlCollection(scUrl, 0, 100);
    }

    private JSONObject resolveSoundCloudUrlCollection(String scUrl, int offset, int limit) throws Exception {
        String target = scUrl.trim();
        if (target.startsWith("https://on.soundcloud.com/")) {
            HttpsURLConnection c = openSafeHttpsConnection(
                    target, null, null, false, DEFAULT_CONNECT_TIMEOUT_MS, DEFAULT_READ_TIMEOUT_MS
            );
            target = c.getURL().toString();
            c.disconnect();
        }
        JSONObject obj = offset > 0 ? scRawPlaylistCache.get(target) : null;
        if (obj == null) {
            String api = "https://api-v2.soundcloud.com/resolve?url=" + URLEncoder.encode(target, "UTF-8");
            obj = new JSONObject(fetchSoundCloudApi(api, DEFAULT_CONNECT_TIMEOUT_MS));
            scRawPlaylistCache.put(target, obj);
        }
        JSONArray out = new JSONArray();
        JSONObject meta = new JSONObject();
        String kind = obj.optString("kind", "");
        if ("track".equals(kind)) {
            JSONObject parsed = parseSoundCloudTrackObj(obj);
            if (parsed != null) out.put(parsed);
            meta.put("isCollection", false);
            meta.put("collectionType", "single");
        } else if ("playlist".equals(kind)) {
            String plTitle = obj.optString("title", "SoundCloud Playlist").trim();
            JSONObject user = obj.optJSONObject("user");
            String plAuthor = user != null ? user.optString("username", "SoundCloud") : "SoundCloud";
            String plArt = obj.optString("artwork_url", "");
            if (plArt == null || plArt.isEmpty() || "null".equals(plArt)) {
                plArt = user != null ? user.optString("avatar_url", "") : "";
            }
            if (plArt != null && !plArt.isEmpty() && !"null".equals(plArt)) {
                plArt = plArt.replace("-large.", "-t500x500.");
            } else {
                plArt = "";
            }

            JSONArray tracks = obj.optJSONArray("tracks");
            int totalAll = tracks != null ? tracks.length() : 0;
            int safeOffset = Math.max(0, offset);
            int safeLimit = limit > 0 ? Math.min(limit, 200) : 100;
            int endIdx = Math.min(totalAll, safeOffset + safeLimit);
            if (tracks != null && safeOffset < totalAll) {
                List<Long> orderedIds = new ArrayList<>(endIdx - safeOffset);
                Map<Long, JSONObject> parsedById = new HashMap<>();
                List<Long> stubIds = new ArrayList<>();

                for (int i = safeOffset; i < endIdx; i++) {
                    JSONObject rawTr = tracks.optJSONObject(i);
                    if (rawTr == null) continue;
                    long tid = rawTr.optLong("id", 0L);
                    if (tid <= 0L) continue;
                    orderedIds.add(tid);
                    JSONObject parsed = parseSoundCloudTrackObj(rawTr);
                    if (parsed != null) {
                        parsedById.put(tid, parsed);
                    } else {
                        stubIds.add(tid);
                    }
                }

                // SoundCloud sets return stub {id} objects after the first 5 tracks — batch hydrate them!
                for (int start = 0; start < stubIds.size(); start += 45) {
                    int end = Math.min(stubIds.size(), start + 45);
                    StringBuilder idsCsv = new StringBuilder();
                    for (int k = start; k < end; k++) {
                        if (idsCsv.length() > 0) idsCsv.append(',');
                        idsCsv.append(stubIds.get(k));
                    }
                    try {
                        String batchJson = fetchSoundCloudApi(
                                "https://api-v2.soundcloud.com/tracks?ids=" + idsCsv,
                                DEFAULT_CONNECT_TIMEOUT_MS
                        );
                        JSONArray hydrated = new JSONArray(batchJson);
                        for (int h = 0; h < hydrated.length(); h++) {
                            JSONObject hObj = hydrated.optJSONObject(h);
                            if (hObj == null) continue;
                            long hid = hObj.optLong("id", 0L);
                            JSONObject parsed = parseSoundCloudTrackObj(hObj);
                            if (hid > 0L && parsed != null) {
                                parsedById.put(hid, parsed);
                            }
                        }
                    } catch (Exception ignored) {}
                }

                for (Long tid : orderedIds) {
                    JSONObject item = parsedById.get(tid);
                    if (item != null) {
                        if ("SoundCloud".equals(item.optString("album", "SoundCloud")) && !plTitle.isEmpty()) {
                            item.put("album", plTitle);
                        }
                        if (plArt.isEmpty() && !item.optString("artUrl", "").isEmpty()) {
                            plArt = item.optString("artUrl", "");
                        }
                        out.put(item);
                    }
                }
            }
            meta.put("isCollection", true);
            meta.put("collectionType", obj.optBoolean("is_album", false) ? "album" : "playlist");
            meta.put("collectionTitle", plTitle);
            meta.put("collectionAuthor", plAuthor);
            meta.put("collectionArtUrl", plArt);
            meta.put("pageOffset", safeOffset);
            meta.put("totalTrackCount", Math.max(totalAll, safeOffset + out.length()));
            meta.put("hasMore", endIdx < totalAll);
            meta.put("nextOffset", endIdx);
        } else if ("user".equals(kind)) {
            long uid = obj.optLong("id", 0L);
            if (uid > 0L) {
                String uJson = fetchSoundCloudApi(
                        "https://api-v2.soundcloud.com/users/" + uid + "/tracks?limit=50",
                        DEFAULT_CONNECT_TIMEOUT_MS
                );
                JSONObject uRoot = new JSONObject(uJson);
                JSONArray uCol = uRoot.optJSONArray("collection");
                if (uCol != null) {
                    for (int i = 0; i < uCol.length(); i++) {
                        JSONObject parsed = parseSoundCloudTrackObj(uCol.optJSONObject(i));
                        if (parsed != null) out.put(parsed);
                    }
                }
                String uName = obj.optString("username", "SoundCloud");
                String uArt = obj.optString("avatar_url", "").replace("-large.", "-t500x500.");
                meta.put("isCollection", out.length() > 1);
                meta.put("collectionType", "playlist");
                meta.put("collectionTitle", uName);
                meta.put("collectionAuthor", uName);
                meta.put("collectionArtUrl", uArt);
            }
        }
        meta.put("items", out);
        return meta;
    }

    private JSONArray resolveSoundCloudUrlItems(String scUrl) throws Exception {
        return resolveSoundCloudUrlCollection(scUrl).optJSONArray("items");
    }

    // ==================== PROVIDER 5: YOUTUBE MUSIC (INNERTUBE SONGS + M4A AAC) ====================

    private String postInnerTubeJson(
            String urlStr,
            String jsonBody,
            String customUserAgent,
            String origin,
            String visitorData,
            int timeoutMs
    ) throws IOException {
        JSONObject check = validateOnlineUrlSafety(urlStr, false);
        if (!check.optBoolean("safe", false)) {
            throw new IOException(check.optString("reason", "Небезопасный адрес InnerTube"));
        }
        URL url = new URL(urlStr);
        HttpsURLConnection conn = (HttpsURLConnection) url.openConnection();
        try {
            conn.setConnectTimeout(timeoutMs);
            conn.setReadTimeout(timeoutMs);
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setRequestProperty("User-Agent", customUserAgent != null ? customUserAgent : USER_AGENT);
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            conn.setRequestProperty("Accept", "application/json");
            if (origin != null && !origin.isEmpty()) {
                conn.setRequestProperty("Origin", origin);
                conn.setRequestProperty("Referer", origin + "/");
            }
            if (visitorData != null && !visitorData.isEmpty()) {
                String decodedVd = visitorData;
                try {
                    if (decodedVd.contains("%")) {
                        decodedVd = java.net.URLDecoder.decode(decodedVd, "UTF-8");
                    }
                } catch (Exception ignored) {}
                conn.setRequestProperty("X-Goog-Visitor-Id", decodedVd);
            }
            byte[] payload = jsonBody.getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(payload);
            }
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                throw new IOException("HTTP " + code);
            }
            try (InputStream in = conn.getInputStream();
                 ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                byte[] buf = new byte[8192];
                int n;
                int total = 0;
                while ((n = in.read(buf)) != -1) {
                    total += n;
                    if (total > 4 * 1024 * 1024) break;
                    bos.write(buf, 0, n);
                }
                return new String(bos.toByteArray(), StandardCharsets.UTF_8);
            }
        } finally {
            conn.disconnect();
        }
    }

    private static boolean isValidYtVisitorData(String vd) {
        return vd != null && vd.length() >= 8 && vd.length() <= 160 && !vd.contains(" ");
    }

    private String ensureYtVisitorData(int timeoutMs) {
        long now = System.currentTimeMillis();
        if (isValidYtVisitorData(cachedYtVisitorData) && (now - cachedYtVisitorAtMs) < 25L * 60_000L) {
            return cachedYtVisitorData;
        }
        synchronized (ytVisitorLock) {
            if (isValidYtVisitorData(cachedYtVisitorData) && (System.currentTimeMillis() - cachedYtVisitorAtMs) < 25L * 60_000L) {
                return cachedYtVisitorData;
            }
            if (!isValidYtVisitorData(cachedYtVisitorData)) {
                cachedYtVisitorData = "";
            }
            try {
                JSONObject client = new JSONObject();
                client.put("clientName", "WEB_REMIX");
                client.put("clientVersion", "1.20260101.01.00");
                client.put("hl", appLangCode());
                client.put("gl", "US");
                JSONObject ctx = new JSONObject();
                ctx.put("client", client);
                JSONObject req = new JSONObject();
                req.put("context", ctx);
                String raw = postInnerTubeJson(
                        "https://music.youtube.com/youtubei/v1/guide?prettyPrint=false",
                        req.toString(),
                        USER_AGENT,
                        "https://music.youtube.com",
                        null,
                        timeoutMs
                );
                JSONObject resp = new JSONObject(raw);
                JSONObject rc = resp.optJSONObject("responseContext");
                String vd = rc != null ? rc.optString("visitorData", "") : "";
                if (isValidYtVisitorData(vd)) {
                    cachedYtVisitorData = vd;
                    cachedYtVisitorAtMs = System.currentTimeMillis();
                }
            } catch (Exception ignored) {}
            return isValidYtVisitorData(cachedYtVisitorData) ? cachedYtVisitorData : "";
        }
    }

    private static String upgradeYtThumbnailUrl(String rawThumb) {
        if (rawThumb == null || rawThumb.isEmpty()) return "";
        String u = rawThumb.trim();
        if (u.startsWith("//")) u = "https:" + u;
        if (u.contains("googleusercontent.com/") || u.contains("ggpht.com/")) {
            if (u.matches(".*=w\\d+-h\\d+.*")) {
                return u.replaceFirst("=w\\d+-h\\d+[^?]*", "=w544-h544-l90-rj");
            }
            if (u.matches(".*=s\\d+.*")) {
                return u.replaceFirst("=s\\d+[^?]*", "=w544-h544-l90-rj");
            }
        }
        return u;
    }

    private static String cleanYtArtistName(String rawArtist) {
        if (rawArtist == null) return "Неизвестный исполнитель";
        String a = rawArtist.trim()
                .replaceAll("(?i)\\s*-\\s*Topic$", "")
                .replaceAll("(?i)\\s*VEVO$", "")
                .trim();
        return a.isEmpty() ? "YouTube Music" : a;
    }

    private static long parseClockDurationToMs(String txt) {
        if (txt == null) return 0L;
        String t = txt.trim();
        if (!t.matches("^\\d{1,2}:\\d{2}(:\\d{2})?$")) return 0L;
        String[] parts = t.split(":");
        try {
            if (parts.length == 2) {
                return (Long.parseLong(parts[0]) * 60L + Long.parseLong(parts[1])) * 1000L;
            }
            if (parts.length == 3) {
                return (Long.parseLong(parts[0]) * 3600L
                        + Long.parseLong(parts[1]) * 60L
                        + Long.parseLong(parts[2])) * 1000L;
            }
        } catch (Exception ignored) {}
        return 0L;
    }

    private static long parseCompactYtPlays(String txt) {
        if (txt == null || txt.isEmpty()) return 0L;
        try {
            String low = txt.toLowerCase(Locale.ROOT).replace('\u00A0', ' ').trim();
            Matcher m = Pattern.compile("([0-9]+(?:[.,][0-9]+)?)").matcher(low);
            if (!m.find()) return 0L;
            double val = Double.parseDouble(m.group(1).replace(',', '.'));
            if (low.contains("млрд") || low.contains("b")) val *= 1_000_000_000.0;
            else if (low.contains("млн") || low.contains("m")) val *= 1_000_000.0;
            else if (low.contains("тыс") || low.contains("k")) val *= 1_000.0;
            return Math.round(val);
        } catch (Exception e) {
            return 0L;
        }
    }

    private JSONObject parseYtMusicShelfItem(JSONObject renderer) {
        if (renderer == null) return null;
        try {
            String videoId = "";
            JSONObject pid = renderer.optJSONObject("playlistItemData");
            if (pid != null) {
                videoId = pid.optString("videoId", "");
            }

            JSONArray flexCols = renderer.optJSONArray("flexColumns");
            String title = "";
            StringBuilder artistSb = new StringBuilder();
            String album = "";
            long durationMs = 0L;
            long plays = 0L;

            if (flexCols != null && flexCols.length() > 0) {
                JSONObject col0 = flexCols.optJSONObject(0);
                JSONObject r0 = col0 != null ? col0.optJSONObject("musicResponsiveListItemFlexColumnRenderer") : null;
                JSONObject t0 = r0 != null ? r0.optJSONObject("text") : null;
                JSONArray runs0 = t0 != null ? t0.optJSONArray("runs") : null;
                if (runs0 != null && runs0.length() > 0) {
                    JSONObject firstRun = runs0.optJSONObject(0);
                    if (firstRun != null) {
                        title = firstRun.optString("text", "").trim();
                        if (videoId.isEmpty()) {
                            JSONObject nav = firstRun.optJSONObject("navigationEndpoint");
                            JSONObject watch = nav != null ? nav.optJSONObject("watchEndpoint") : null;
                            if (watch != null) videoId = watch.optString("videoId", "");
                        }
                    }
                }

                if (flexCols.length() > 1) {
                    JSONObject col1 = flexCols.optJSONObject(1);
                    JSONObject r1 = col1 != null ? col1.optJSONObject("musicResponsiveListItemFlexColumnRenderer") : null;
                    JSONObject t1 = r1 != null ? r1.optJSONObject("text") : null;
                    JSONArray runs1 = t1 != null ? t1.optJSONArray("runs") : null;
                    if (runs1 != null) {
                        int bulletSection = 0;
                        for (int i = 0; i < runs1.length(); i++) {
                            JSONObject run = runs1.optJSONObject(i);
                            if (run == null) continue;
                            String rt = run.optString("text", "");
                            if (rt.contains("•")) {
                                bulletSection++;
                                continue;
                            }
                            long maybeDur = parseClockDurationToMs(rt);
                            if (maybeDur > 0L) {
                                durationMs = maybeDur;
                                continue;
                            }
                            JSONObject nav = run.optJSONObject("navigationEndpoint");
                            JSONObject browse = nav != null ? nav.optJSONObject("browseEndpoint") : null;
                            String pageType = "";
                            if (browse != null) {
                                JSONObject cfg = browse.optJSONObject("browseEndpointContextSupportedConfigs");
                                JSONObject mcfg = cfg != null ? cfg.optJSONObject("browseEndpointContextMusicConfig") : null;
                                if (mcfg != null) pageType = mcfg.optString("pageType", "");
                            }
                            if ("MUSIC_PAGE_TYPE_ALBUM".equals(pageType)) {
                                album = rt.trim();
                            } else if ("MUSIC_PAGE_TYPE_ARTIST".equals(pageType) || bulletSection == 0) {
                                String trimmed = rt.trim();
                                if (!trimmed.equalsIgnoreCase("Песня")
                                        && !trimmed.equalsIgnoreCase("Song")
                                        && !trimmed.equalsIgnoreCase("Видео")
                                        && !trimmed.equalsIgnoreCase("Video")) {
                                    artistSb.append(rt);
                                }
                            } else if (bulletSection == 1 && album.isEmpty()) {
                                album = rt.trim();
                            }
                        }
                    }
                }

                if (flexCols.length() > 2) {
                    JSONObject col2 = flexCols.optJSONObject(2);
                    JSONObject r2 = col2 != null ? col2.optJSONObject("musicResponsiveListItemFlexColumnRenderer") : null;
                    JSONObject t2 = r2 != null ? r2.optJSONObject("text") : null;
                    JSONArray runs2 = t2 != null ? t2.optJSONArray("runs") : null;
                    if (runs2 != null && runs2.length() > 0) {
                        plays = parseCompactYtPlays(runs2.optJSONObject(0).optString("text", ""));
                    }
                }
            }

            if (durationMs <= 0L) {
                JSONArray fixedCols = renderer.optJSONArray("fixedColumns");
                if (fixedCols != null) {
                    for (int fc = 0; fc < fixedCols.length(); fc++) {
                        JSONObject fCol = fixedCols.optJSONObject(fc);
                        JSONObject fr = fCol != null ? fCol.optJSONObject("musicResponsiveListItemFixedColumnRenderer") : null;
                        JSONObject ft = fr != null ? fr.optJSONObject("text") : null;
                        if (ft != null) {
                            long d = parseClockDurationToMs(ft.optString("simpleText", ""));
                            if (d <= 0L) {
                                JSONArray fRuns = ft.optJSONArray("runs");
                                if (fRuns != null && fRuns.length() > 0) {
                                    d = parseClockDurationToMs(fRuns.optJSONObject(0).optString("text", ""));
                                }
                            }
                            if (d > 0L) {
                                durationMs = d;
                                break;
                            }
                        }
                    }
                }
            }

            if (videoId.length() != 11 || title.isEmpty()) return null;

            String thumbUrl = "";
            JSONObject thumbObj = renderer.optJSONObject("thumbnail");
            JSONObject mtr = thumbObj != null ? thumbObj.optJSONObject("musicThumbnailRenderer") : null;
            JSONObject innerThumb = mtr != null ? mtr.optJSONObject("thumbnail") : null;
            JSONArray thumbs = innerThumb != null ? innerThumb.optJSONArray("thumbnails") : null;
            if (thumbs != null && thumbs.length() > 0) {
                JSONObject lastT = thumbs.optJSONObject(thumbs.length() - 1);
                if (lastT != null) {
                    thumbUrl = upgradeYtThumbnailUrl(lastT.optString("url", ""));
                }
            }
            if (thumbUrl.isEmpty()) {
                thumbUrl = "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg";
            }

            String artist = cleanYtArtistName(artistSb.toString());
            long estBytes = durationMs > 0L ? (durationMs * 16400L) / 1000L : 0L;
            String watchUrl = "https://music.youtube.com/watch?v=" + videoId;

            JSONObject item = new JSONObject();
            item.put("id", "ytm_" + videoId);
            item.put("platformId", "ytmusic");
            item.put("platformName", "YT Music");
            item.put("worksWithoutVpn", false);
            item.put("trustedPlatform", true);
            item.put("title", title);
            item.put("artist", artist);
            item.put("album", !album.isEmpty() ? album : "YouTube Music");
            item.put("duration", durationMs);
            item.put("sizeBytes", estBytes);
            item.put("playbackCount", plays);
            item.put("likesCount", 0L);
            item.put("qualityLabel", "M4A AAC");
            item.put("artUrl", thumbUrl);
            item.put("permalinkUrl", watchUrl);
            item.put("transcodingUrl", watchUrl);
            item.put("transcodingProto", "ytmusic");
            item.put("transcodingMime", "audio/mp4");
            item.put("trackAuth", videoId);
            return item;
        } catch (Exception e) {
            return null;
        }
    }

    private String appLangCode() {
        try {
            String lang = appContext.getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, Context.MODE_PRIVATE)
                    .getString("app_lang", "ru");
            return "en".equalsIgnoreCase(lang) ? "en" : "ru";
        } catch (Throwable ignored) {
            return "ru";
        }
    }

    private List<RankedTrack> queryYouTubeMusicTracks(String query, int timeoutMs) throws Exception {
        JSONObject client = new JSONObject();
        client.put("clientName", "WEB_REMIX");
        client.put("clientVersion", "1.20260101.01.00");
        client.put("hl", appLangCode());
        client.put("gl", "US");
        JSONObject ctx = new JSONObject();
        ctx.put("client", client);
        JSONObject body = new JSONObject();
        body.put("context", ctx);
        body.put("query", query);
        body.put("params", "EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D");

        String raw = postInnerTubeJson(
                "https://music.youtube.com/youtubei/v1/search?prettyPrint=false",
                body.toString(),
                USER_AGENT,
                "https://music.youtube.com",
                null,
                timeoutMs
        );
        JSONObject root = new JSONObject(raw);
        JSONObject respCtx = root.optJSONObject("responseContext");
        if (respCtx != null) {
            String vd = respCtx.optString("visitorData", "");
            if (!vd.isEmpty()) {
                cachedYtVisitorData = vd;
                cachedYtVisitorAtMs = System.currentTimeMillis();
            }
        }

        List<RankedTrack> out = new ArrayList<>();
        JSONObject contents = root.optJSONObject("contents");
        JSONObject tabbed = contents != null ? contents.optJSONObject("tabbedSearchResultsRenderer") : null;
        JSONArray tabs = tabbed != null ? tabbed.optJSONArray("tabs") : null;
        if (tabs == null || tabs.length() == 0) return out;

        for (int t = 0; t < tabs.length(); t++) {
            JSONObject tabObj = tabs.optJSONObject(t);
            JSONObject tabR = tabObj != null ? tabObj.optJSONObject("tabRenderer") : null;
            JSONObject tabContent = tabR != null ? tabR.optJSONObject("content") : null;
            JSONObject secList = tabContent != null ? tabContent.optJSONObject("sectionListRenderer") : null;
            JSONArray sections = secList != null ? secList.optJSONArray("contents") : null;
            if (sections == null) continue;

            for (int s = 0; s < sections.length(); s++) {
                JSONObject sec = sections.optJSONObject(s);
                JSONObject shelf = sec != null ? sec.optJSONObject("musicShelfRenderer") : null;
                JSONArray items = shelf != null ? shelf.optJSONArray("contents") : null;
                if (items == null) continue;
                for (int i = 0; i < items.length(); i++) {
                    JSONObject row = items.optJSONObject(i);
                    JSONObject r = row != null ? row.optJSONObject("musicResponsiveListItemRenderer") : null;
                    JSONObject parsed = parseYtMusicShelfItem(r);
                    if (parsed != null) {
                        double sc = computeRelevanceScore(parsed, query, out.size()) + 3.0;
                        out.add(new RankedTrack(sc, parsed));
                    }
                }
            }
        }
        return out;
    }

    private static String extractYouTubeVideoId(String urlOrId) {
        if (urlOrId == null) return "";
        String s = urlOrId.trim();
        if (s.matches("^[a-zA-Z0-9_-]{11}$")) return s;
        try {
            URL u = new URL(s);
            String host = u.getHost() != null ? u.getHost().toLowerCase(Locale.US) : "";
            String path = u.getPath() != null ? u.getPath() : "";
            if ("youtu.be".equals(host)) {
                String seg = path.replaceFirst("^/+", "").split("[/?#]")[0];
                if (seg.matches("^[a-zA-Z0-9_-]{11}$")) return seg;
            }
            if (path.startsWith("/shorts/") || path.startsWith("/embed/") || path.startsWith("/live/")) {
                String[] parts = path.split("/");
                if (parts.length >= 3 && parts[2].matches("^[a-zA-Z0-9_-]{11}$")) return parts[2];
            }
            String query = u.getQuery();
            if (query != null) {
                for (String kv : query.split("&")) {
                    int eq = kv.indexOf('=');
                    if (eq > 0 && "v".equals(kv.substring(0, eq))) {
                        String val = kv.substring(eq + 1);
                        if (val.matches("^[a-zA-Z0-9_-]{11}$")) return val;
                    }
                }
            }
        } catch (Exception ignored) {}
        return "";
    }

    private static boolean hasPlayableYtAudioStream(JSONObject pj) {
        if (pj == null) return false;
        JSONObject ps = pj.optJSONObject("playabilityStatus");
        if (ps == null || !"OK".equals(ps.optString("status", ""))) {
            return false;
        }
        JSONObject sd = pj.optJSONObject("streamingData");
        JSONArray afs = sd != null ? sd.optJSONArray("adaptiveFormats") : null;
        if (afs == null) return false;
        for (int i = 0; i < afs.length(); i++) {
            JSONObject f = afs.optJSONObject(i);
            if (f == null) continue;
            String u = f.optString("url", "");
            String mime = f.optString("mimeType", "");
            if (!u.isEmpty() && (f.optInt("itag", 0) == 140 || mime.startsWith("audio/"))) {
                return true;
            }
        }
        return false;
    }

    private JSONObject requestYtPlayerClient(
            String videoId,
            JSONObject clientObj,
            String userAgent,
            String visitorData,
            int timeoutMs
    ) throws Exception {
        if (isValidYtVisitorData(visitorData)) {
            clientObj.put("visitorData", visitorData);
        }
        JSONObject ctx = new JSONObject();
        ctx.put("client", clientObj);
        JSONObject req = new JSONObject();
        req.put("videoId", videoId);
        req.put("context", ctx);
        req.put("contentCheckOk", true);
        req.put("racyCheckOk", true);

        String raw = postInnerTubeJson(
                "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
                req.toString(),
                userAgent,
                null,
                isValidYtVisitorData(visitorData) ? visitorData : null,
                timeoutMs
        );
        JSONObject pj = new JSONObject(raw);
        JSONObject rc = pj.optJSONObject("responseContext");
        String respVd = rc != null ? rc.optString("visitorData", "") : "";
        if (isValidYtVisitorData(respVd) && !isValidYtVisitorData(cachedYtVisitorData)) {
            cachedYtVisitorData = respVd;
            cachedYtVisitorAtMs = System.currentTimeMillis();
        }
        return pj;
    }

    private JSONObject fetchYtPlayerResponse(String videoId, int timeoutMs) throws Exception {
        int perClientTimeout = Math.max(4500, timeoutMs);
        JSONObject lastResponse = null;
        Exception lastErr = null;
        String lang = appLangCode();

        // 1. VISIONOS 0.1 with clean WEB_REMIX visitorData (full-track uncapped M4A AAC, zero poToken 1MB limit)
        String visitorData = ensureYtVisitorData(Math.min(4500, perClientTimeout));
        try {
            JSONObject visClient = new JSONObject();
            visClient.put("clientName", "VISIONOS");
            visClient.put("clientVersion", "0.1");
            visClient.put("deviceMake", "Apple");
            visClient.put("deviceModel", "RealityDevice14,1");
            visClient.put("osName", "VisionOS");
            visClient.put("osVersion", "1.3.21O771");
            visClient.put("hl", lang);
            visClient.put("gl", "US");
            JSONObject pj = requestYtPlayerClient(videoId, visClient, VISIONOS_USER_AGENT, visitorData, perClientTimeout);
            if (hasPlayableYtAudioStream(pj)) return pj;
            lastResponse = pj;
        } catch (Exception e) {
            lastErr = e;
        }

        // 2. Refresh visitorData once if cached session expired and retry VISIONOS 0.1
        try {
            synchronized (ytVisitorLock) {
                cachedYtVisitorData = "";
                cachedYtVisitorAtMs = 0L;
            }
            visitorData = ensureYtVisitorData(Math.min(4500, perClientTimeout));
            if (isValidYtVisitorData(visitorData)) {
                JSONObject visRetry = new JSONObject();
                visRetry.put("clientName", "VISIONOS");
                visRetry.put("clientVersion", "0.1");
                visRetry.put("deviceMake", "Apple");
                visRetry.put("deviceModel", "RealityDevice14,1");
                visRetry.put("osName", "VisionOS");
                visRetry.put("osVersion", "1.3.21O771");
                visRetry.put("hl", lang);
                visRetry.put("gl", "US");
                JSONObject pj = requestYtPlayerClient(videoId, visRetry, VISIONOS_USER_AGENT, visitorData, perClientTimeout);
                if (hasPlayableYtAudioStream(pj)) return pj;
                lastResponse = pj;
            }
        } catch (Exception e) {
            lastErr = e;
        }

        // 3. ANDROID_VR fallback (also uncapped full-track M4A AAC)
        try {
            JSONObject vrClient = new JSONObject();
            vrClient.put("clientName", "ANDROID_VR");
            vrClient.put("clientVersion", "1.60.19");
            vrClient.put("deviceMake", "Oculus");
            vrClient.put("deviceModel", "Quest 3");
            vrClient.put("androidSdkVersion", 32);
            vrClient.put("osName", "Android");
            vrClient.put("osVersion", "12L");
            vrClient.put("hl", lang);
            vrClient.put("gl", "US");
            JSONObject pj = requestYtPlayerClient(videoId, vrClient, ANDROID_VR_YT_USER_AGENT, visitorData, perClientTimeout);
            if (hasPlayableYtAudioStream(pj)) return pj;
            lastResponse = pj;
        } catch (Exception e) {
            lastErr = e;
        }

        if (lastResponse != null) return lastResponse;
        if (lastErr != null) throw lastErr;
        throw new IOException("Сервер YouTube Music не ответил");
    }

    private static String extractYouTubeListId(String rawUrl) {
        if (rawUrl == null) return "";
        try {
            URL u = new URL(rawUrl.trim());
            String path = u.getPath() != null ? u.getPath() : "";
            if (path.startsWith("/browse/")) {
                String seg = path.substring("/browse/".length()).split("[/?#]")[0];
                if (seg.startsWith("MPREb_") || seg.startsWith("VL")) {
                    return seg;
                }
            }
            String query = u.getQuery();
            if (query != null) {
                for (String kv : query.split("&")) {
                    int eq = kv.indexOf('=');
                    if (eq > 0 && "list".equals(kv.substring(0, eq))) {
                        String val = kv.substring(eq + 1).trim();
                        if (val.matches("^[a-zA-Z0-9_-]{4,120}$")) {
                            return val;
                        }
                    }
                }
            }
        } catch (Exception ignored) {}
        return "";
    }

    private static String extractJoinedRunsText(JSONObject textObj) {
        if (textObj == null) return "";
        String simple = textObj.optString("simpleText", "").trim();
        if (!simple.isEmpty()) return simple;
        JSONArray runs = textObj.optJSONArray("runs");
        if (runs == null) return "";
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < runs.length(); i++) {
            JSONObject r = runs.optJSONObject(i);
            if (r != null) sb.append(r.optString("text", ""));
        }
        return sb.toString().trim();
    }

    private void walkYtPlaylistNodes(
            Object node,
            List<JSONObject> outItems,
            Set<String> seenVideoIds,
            List<String> outContTokens,
            String[] headerMeta
    ) {
        if (node == null || outItems.size() >= 150) return;
        if (node instanceof JSONObject) {
            JSONObject obj = (JSONObject) node;
            // Header title & cover extraction
            if (headerMeta[0].isEmpty()) {
                JSONObject mHdr = obj.optJSONObject("musicResponsiveHeaderRenderer");
                if (mHdr == null) mHdr = obj.optJSONObject("musicDetailHeaderRenderer");
                if (mHdr != null) {
                    String t = extractJoinedRunsText(mHdr.optJSONObject("title"));
                    if (!t.isEmpty()) headerMeta[0] = t;
                    String sub = extractJoinedRunsText(mHdr.optJSONObject("straplineTextOne"));
                    if (sub.isEmpty()) sub = extractJoinedRunsText(mHdr.optJSONObject("subtitle"));
                    if (!sub.isEmpty()) headerMeta[1] = sub;
                }
                JSONObject pMeta = obj.optJSONObject("playlistMetadataRenderer");
                if (pMeta != null && headerMeta[0].isEmpty()) {
                    headerMeta[0] = pMeta.optString("title", "").trim();
                }
            }

            JSONObject mItem = obj.optJSONObject("musicResponsiveListItemRenderer");
            if (mItem != null) {
                JSONObject parsed = parseYtMusicShelfItem(mItem);
                if (parsed != null) {
                    String vid = parsed.optString("trackAuth", "");
                    if (!vid.isEmpty() && seenVideoIds.add(vid)) {
                        if (headerMeta[2].isEmpty()) {
                            headerMeta[2] = parsed.optString("artUrl", "");
                        }
                        outItems.add(parsed);
                    }
                }
                return;
            }

            JSONObject pVid = obj.optJSONObject("playlistVideoRenderer");
            if (pVid != null) {
                String vid = pVid.optString("videoId", "");
                String title = extractJoinedRunsText(pVid.optJSONObject("title"));
                boolean playable = pVid.optBoolean("isPlayable", true);
                if (playable && vid.length() == 11 && !title.isEmpty()
                        && !"[Deleted video]".equalsIgnoreCase(title)
                        && !"[Private video]".equalsIgnoreCase(title)
                        && seenVideoIds.add(vid)) {
                    String author = cleanYtArtistName(extractJoinedRunsText(pVid.optJSONObject("shortBylineText")));
                    long durSec = 0L;
                    try {
                        durSec = Long.parseLong(pVid.optString("lengthSeconds", "0"));
                    } catch (Exception ignored) {}
                    long durMs = durSec > 0L ? durSec * 1000L : parseClockDurationToMs(
                            extractJoinedRunsText(pVid.optJSONObject("lengthText"))
                    );
                    String thumbUrl = "https://i.ytimg.com/vi/" + vid + "/hqdefault.jpg";
                    JSONObject tObj = pVid.optJSONObject("thumbnail");
                    JSONArray tArr = tObj != null ? tObj.optJSONArray("thumbnails") : null;
                    if (tArr != null && tArr.length() > 0) {
                        JSONObject bestT = tArr.optJSONObject(tArr.length() - 1);
                        if (bestT != null && !bestT.optString("url", "").isEmpty()) {
                            thumbUrl = upgradeYtThumbnailUrl(bestT.optString("url", ""));
                        }
                    }
                    if (headerMeta[2].isEmpty()) headerMeta[2] = thumbUrl;
                    String watchUrl = "https://music.youtube.com/watch?v=" + vid;
                    try {
                        JSONObject item = new JSONObject();
                        item.put("id", "ytm_" + vid);
                        item.put("platformId", "ytmusic");
                        item.put("platformName", "YT Music");
                        item.put("worksWithoutVpn", false);
                        item.put("trustedPlatform", true);
                        item.put("title", title);
                        item.put("artist", author);
                        item.put("album", !headerMeta[0].isEmpty() ? headerMeta[0] : "YouTube Music");
                        item.put("duration", durMs);
                        item.put("sizeBytes", durMs > 0L ? (durMs * 16400L) / 1000L : 0L);
                        item.put("qualityLabel", "M4A AAC");
                        item.put("artUrl", thumbUrl);
                        item.put("permalinkUrl", watchUrl);
                        item.put("transcodingUrl", watchUrl);
                        item.put("transcodingProto", "ytmusic");
                        item.put("transcodingMime", "audio/mp4");
                        item.put("trackAuth", vid);
                        outItems.add(item);
                    } catch (Exception ignored) {}
                }
                return;
            }

            JSONObject contCmd = obj.optJSONObject("continuationCommand");
            if (contCmd != null) {
                String tok = contCmd.optString("token", "");
                if (!tok.isEmpty() && !outContTokens.contains(tok)) {
                    outContTokens.add(tok);
                }
            }
            JSONObject nextCont = obj.optJSONObject("nextContinuationData");
            if (nextCont != null) {
                String tok = nextCont.optString("continuation", "");
                if (!tok.isEmpty() && !outContTokens.contains(tok)) {
                    outContTokens.add(tok);
                }
            }

            JSONArray names = obj.names();
            if (names != null) {
                for (int i = 0; i < names.length(); i++) {
                    String k = names.optString(i, "");
                    walkYtPlaylistNodes(obj.opt(k), outItems, seenVideoIds, outContTokens, headerMeta);
                    if (outItems.size() >= 150) break;
                }
            }
        } else if (node instanceof JSONArray) {
            JSONArray arr = (JSONArray) node;
            for (int i = 0; i < arr.length(); i++) {
                walkYtPlaylistNodes(arr.opt(i), outItems, seenVideoIds, outContTokens, headerMeta);
                if (outItems.size() >= 150) break;
            }
        }
    }

    private JSONObject resolveYouTubePlaylistBrowse(String listId, int offset, int limit) throws Exception {
        int safeOffset = Math.max(0, offset);
        int safeLimit = limit > 0 ? Math.min(limit, 200) : 100;
        int targetEnd = safeOffset + safeLimit;

        YtPlaylistPageState st = safeOffset > 0 ? ytPlaylistPageCache.get(listId) : null;
        if (st == null || (System.currentTimeMillis() - st.updatedAtMs) > 20 * 60_000L) {
            st = new YtPlaylistPageState();
            String visitorData = isValidYtVisitorData(cachedYtVisitorData) ? cachedYtVisitorData : "";
            String browseId = (listId.startsWith("VL") || listId.startsWith("MPREb_"))
                    ? listId
                    : "VL" + listId;
            String[] headerMeta = new String[]{"", "", ""};

            try {
                JSONObject client = new JSONObject();
                client.put("clientName", "WEB_REMIX");
                client.put("clientVersion", "1.20260101.01.00");
                client.put("hl", appLangCode());
                client.put("gl", "US");
                JSONObject ctx = new JSONObject();
                ctx.put("client", client);
                JSONObject body = new JSONObject();
                body.put("context", ctx);
                body.put("browseId", browseId);

                String raw = postInnerTubeJson(
                        "https://music.youtube.com/youtubei/v1/browse?prettyPrint=false",
                        body.toString(),
                        USER_AGENT,
                        "https://music.youtube.com",
                        null,
                        DEFAULT_CONNECT_TIMEOUT_MS
                );
                JSONObject respJson = new JSONObject(raw);
                JSONObject rc = respJson.optJSONObject("responseContext");
                String respVd = rc != null ? rc.optString("visitorData", "") : "";
                if (isValidYtVisitorData(respVd)) {
                    visitorData = respVd;
                    cachedYtVisitorData = respVd;
                    cachedYtVisitorAtMs = System.currentTimeMillis();
                    client.put("visitorData", respVd);
                }
                walkYtPlaylistNodes(respJson, st.collected, st.seenVids, st.contTokens, headerMeta);
                st.ctx = ctx;
                st.endpointBase = "https://music.youtube.com/youtubei/v1/browse?prettyPrint=false";
                st.origin = "https://music.youtube.com";
                st.visitorData = visitorData;
                st.appendQueryToken = true;
            } catch (Exception ignored) {}

            if (st.collected.isEmpty() && !browseId.startsWith("MPREb_")) {
                JSONObject client = new JSONObject();
                client.put("clientName", "WEB");
                client.put("clientVersion", "2.20260101.00.00");
                client.put("hl", appLangCode());
                client.put("gl", "US");
                JSONObject ctx = new JSONObject();
                ctx.put("client", client);
                JSONObject body = new JSONObject();
                body.put("context", ctx);
                body.put("browseId", browseId);

                String raw = postInnerTubeJson(
                        "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false",
                        body.toString(),
                        USER_AGENT,
                        "https://www.youtube.com",
                        null,
                        DEFAULT_CONNECT_TIMEOUT_MS
                );
                JSONObject respJson = new JSONObject(raw);
                JSONObject rc = respJson.optJSONObject("responseContext");
                String respVd = rc != null ? rc.optString("visitorData", "") : "";
                if (isValidYtVisitorData(respVd)) {
                    visitorData = respVd;
                    cachedYtVisitorData = respVd;
                    cachedYtVisitorAtMs = System.currentTimeMillis();
                    client.put("visitorData", respVd);
                }
                walkYtPlaylistNodes(respJson, st.collected, st.seenVids, st.contTokens, headerMeta);
                st.ctx = ctx;
                st.endpointBase = "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false";
                st.origin = "https://www.youtube.com";
                st.visitorData = visitorData;
                st.appendQueryToken = false;
            }

            if (st.collected.isEmpty()) {
                throw new IOException("Плейлист YouTube пуст, скрыт настройками приватности или недоступен через текущее соединение");
            }

            st.plTitle = !headerMeta[0].isEmpty() ? headerMeta[0] : "YouTube Music Playlist";
            st.plAuthor = !headerMeta[1].isEmpty() ? headerMeta[1] : "YouTube Music";
            st.plCover = headerMeta[2];
            st.colType = (listId.startsWith("OLAK5uy_") || listId.startsWith("MPREb_")) ? "album" : "playlist";
            Matcher cntM = Pattern.compile("(\\d[\\d\\s\u00A0,]*)\\s*(?:трек|композиц|видео|song|track|video)", Pattern.CASE_INSENSITIVE)
                    .matcher(st.plAuthor);
            if (cntM.find()) {
                try {
                    st.hintedTotal = Integer.parseInt(cntM.group(1).replaceAll("[^0-9]", ""));
                } catch (Exception ignored) {}
            }
            st.updatedAtMs = System.currentTimeMillis();
            ytPlaylistPageCache.put(listId, st);
        }

        synchronized (st) {
            int safetyHops = 0;
            String[] dummyHdr = new String[]{st.plTitle, st.plAuthor, st.plCover};
            while (!st.contTokens.isEmpty() && st.collected.size() < targetEnd && safetyHops < 6) {
                String tok = st.contTokens.remove(0);
                safetyHops++;
                try {
                    JSONObject cBody = new JSONObject();
                    cBody.put("context", st.ctx);
                    cBody.put("continuation", tok);
                    String ep = st.appendQueryToken
                            ? (st.endpointBase + "&ctoken=" + URLEncoder.encode(tok, "UTF-8")
                                    + "&continuation=" + URLEncoder.encode(tok, "UTF-8"))
                            : st.endpointBase;
                    String cRaw = postInnerTubeJson(
                            ep,
                            cBody.toString(),
                            USER_AGENT,
                            st.origin,
                            st.visitorData,
                            DEFAULT_CONNECT_TIMEOUT_MS
                    );
                    walkYtPlaylistNodes(new JSONObject(cRaw), st.collected, st.seenVids, st.contTokens, dummyHdr);
                } catch (Exception ignored) {
                    break;
                }
            }
            st.updatedAtMs = System.currentTimeMillis();

            JSONArray outArr = new JSONArray();
            int endIdx = Math.min(st.collected.size(), targetEnd);
            for (int i = safeOffset; i < endIdx; i++) {
                JSONObject it = st.collected.get(i);
                if ("YouTube Music".equals(it.optString("album", "YouTube Music"))) {
                    it.put("album", st.plTitle);
                }
                outArr.put(it);
            }
            boolean hasMore = !st.contTokens.isEmpty() || endIdx < st.collected.size();
            int estTotal = Math.max(st.hintedTotal, st.collected.size() + (!st.contTokens.isEmpty() ? 100 : 0));
            if (!hasMore) estTotal = st.collected.size();

            JSONObject res = new JSONObject();
            res.put("isCollection", true);
            res.put("collectionType", st.colType);
            res.put("collectionTitle", st.plTitle);
            res.put("collectionAuthor", st.plAuthor);
            res.put("collectionArtUrl", st.plCover);
            res.put("pageOffset", safeOffset);
            res.put("totalTrackCount", estTotal);
            res.put("hasMore", hasMore);
            res.put("nextOffset", endIdx);
            res.put("items", outArr);
            return res;
        }
    }

    private JSONObject resolveYouTubeUrlCollection(String ytUrl) throws Exception {
        return resolveYouTubeUrlCollection(ytUrl, 0, 100);
    }

    private JSONObject resolveYouTubeUrlCollection(String ytUrl, int offset, int limit) throws Exception {
        String videoId = extractYouTubeVideoId(ytUrl);
        String listId = extractYouTubeListId(ytUrl);
        boolean isPlaylistPath = ytUrl.contains("/playlist") || ytUrl.contains("/browse/");
        boolean isRealPlaylistParam = !listId.isEmpty()
                && (listId.startsWith("PL")
                || listId.startsWith("OLAK5uy_")
                || listId.startsWith("RDCLAK5uy_")
                || listId.startsWith("VL")
                || listId.startsWith("MPREb_")
                || listId.startsWith("UU")
                || listId.startsWith("FL")
                || videoId.isEmpty());

        if ((isPlaylistPath || isRealPlaylistParam) && !listId.isEmpty()) {
            return resolveYouTubePlaylistBrowse(listId, offset, limit);
        }

        JSONArray single = resolveYouTubeSingleTrackItems(ytUrl);
        JSONObject out = new JSONObject();
        out.put("isCollection", false);
        out.put("collectionType", "single");
        out.put("items", single);
        return out;
    }

    private JSONArray resolveYouTubeUrlItems(String ytUrl) throws Exception {
        return resolveYouTubeUrlCollection(ytUrl).optJSONArray("items");
    }

    private String[] fetchYtOembedMeta(String videoId) {
        String[] out = new String[]{"", "", ""};
        if (videoId == null || videoId.isEmpty()) return out;
        try {
            String raw = fetchTextSafe(
                    "https://www.youtube.com/oembed?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3D"
                            + URLEncoder.encode(videoId, "UTF-8") + "&format=json",
                    null,
                    4500,
                    4500
            );
            JSONObject oj = new JSONObject(raw);
            out[0] = oj.optString("title", "").trim();
            out[1] = cleanYtArtistName(oj.optString("author_name", ""));
            out[2] = oj.optString("thumbnail_url", "").trim();
        } catch (Exception ignored) {}
        return out;
    }

    private static String sanitizeYtErrorReason(String rawReason) {
        if (rawReason == null || rawReason.trim().isEmpty()) {
            return "аудиопоток недоступен через текущее соединение";
        }
        String low = rawReason.toLowerCase(Locale.ROOT);
        if (low.contains("войдите в аккаунт")
                || low.contains("sign in")
                || low.contains("не бот")
                || low.contains("not a bot")
                || low.contains("login")) {
            return "прямой поток YouTube ограничен для текущего IP-соединения";
        }
        return rawReason.trim();
    }

    private JSONArray resolveYouTubeSingleTrackItems(String ytUrl) throws Exception {
        String videoId = extractYouTubeVideoId(ytUrl);
        if (videoId.isEmpty()) {
            throw new IOException("В ссылке YouTube Music не найден идентификатор трека (v=...) или плейлиста (list=...)");
        }
        JSONObject pj = null;
        try {
            pj = fetchYtPlayerResponse(videoId, DEFAULT_CONNECT_TIMEOUT_MS);
        } catch (Exception ignored) {}

        JSONObject playStatus = pj != null ? pj.optJSONObject("playabilityStatus") : null;
        String st = playStatus != null ? playStatus.optString("status", "") : "";
        JSONObject vd = pj != null ? pj.optJSONObject("videoDetails") : null;

        String title = vd != null ? vd.optString("title", "").trim() : "";
        String artist = cleanYtArtistName(vd != null ? vd.optString("author", "") : "");
        long durSec = vd != null ? vd.optLong("lengthSeconds", 0L) : 0L;
        long durMs = durSec * 1000L;
        long views = 0L;
        try {
            views = vd != null ? Long.parseLong(vd.optString("viewCount", "0")) : 0L;
        } catch (Exception ignored) {}

        String thumbUrl = "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg";
        if (vd != null) {
            JSONObject tObj = vd.optJSONObject("thumbnail");
            JSONArray tArr = tObj != null ? tObj.optJSONArray("thumbnails") : null;
            if (tArr != null && tArr.length() > 0) {
                JSONObject bestT = tArr.optJSONObject(tArr.length() - 1);
                if (bestT != null && !bestT.optString("url", "").isEmpty()) {
                    thumbUrl = upgradeYtThumbnailUrl(bestT.optString("url", ""));
                }
            }
        }

        if (title.isEmpty()) {
            String[] oem = fetchYtOembedMeta(videoId);
            if (!oem[0].isEmpty()) title = oem[0];
            if (artist.isEmpty() && !oem[1].isEmpty()) artist = oem[1];
            if (!oem[2].isEmpty()) thumbUrl = upgradeYtThumbnailUrl(oem[2]);
        }

        if (!"OK".equals(st) && title.isEmpty()) {
            String reason = playStatus != null ? playStatus.optString("reason", "Трек недоступен") : "Трек недоступен";
            throw new IOException("YouTube Music: " + sanitizeYtErrorReason(reason));
        }
        if (title.isEmpty()) title = "YouTube Music Track";

        long contentLen = 0L;
        JSONObject sd = pj != null ? pj.optJSONObject("streamingData") : null;
        JSONArray afs = sd != null ? sd.optJSONArray("adaptiveFormats") : null;
        if (afs != null) {
            for (int i = 0; i < afs.length(); i++) {
                JSONObject f = afs.optJSONObject(i);
                if (f != null && f.optInt("itag", 0) == 140) {
                    contentLen = f.optLong("contentLength", 0L);
                    break;
                }
            }
        }

        String watchUrl = "https://music.youtube.com/watch?v=" + videoId;
        JSONObject item = new JSONObject();
        item.put("id", "ytm_" + videoId);
        item.put("platformId", "ytmusic");
        item.put("platformName", "YT Music");
        item.put("worksWithoutVpn", false);
        item.put("trustedPlatform", true);
        item.put("title", title);
        item.put("artist", artist);
        item.put("album", "YouTube Music");
        item.put("duration", durMs);
        item.put("sizeBytes", contentLen > 0L ? contentLen : (durMs * 16400L) / 1000L);
        item.put("playbackCount", views);
        item.put("likesCount", 0L);
        item.put("qualityLabel", "M4A AAC");
        item.put("artUrl", thumbUrl);
        item.put("permalinkUrl", watchUrl);
        item.put("transcodingUrl", watchUrl);
        item.put("transcodingProto", "ytmusic");
        item.put("transcodingMime", "audio/mp4");
        item.put("trackAuth", videoId);

        JSONArray arr = new JSONArray();
        arr.put(item);
        return arr;
    }

    private ResolvedMedia resolveYtMusicMedia(String transcodingUrl, String trackAuth) throws Exception {
        return resolveYtMusicMedia(transcodingUrl, trackAuth, "", "", 0L);
    }

    private ResolvedMedia resolveYtMusicMedia(
            String transcodingUrl,
            String trackAuth,
            String hintTitle,
            String hintArtist,
            long hintDurationMs
    ) throws Exception {
        String videoId = extractYouTubeVideoId(trackAuth != null && !trackAuth.isEmpty() ? trackAuth : transcodingUrl);
        if (videoId.isEmpty()) {
            videoId = extractYouTubeVideoId(transcodingUrl);
        }
        if (videoId.isEmpty()) {
            throw new IOException("Некорректный ID трека YouTube Music");
        }

        JSONObject pj = null;
        try {
            pj = fetchYtPlayerResponse(videoId, DEFAULT_CONNECT_TIMEOUT_MS);
        } catch (Exception ignored) {}

        JSONObject sd = pj != null ? pj.optJSONObject("streamingData") : null;
        JSONArray afs = sd != null ? sd.optJSONArray("adaptiveFormats") : null;
        JSONObject chosen = null;
        if (afs != null) {
            for (int i = 0; i < afs.length(); i++) {
                JSONObject f = afs.optJSONObject(i);
                if (f != null && f.optInt("itag", 0) == 140 && !f.optString("url", "").isEmpty()) {
                    chosen = f;
                    break;
                }
            }
            if (chosen == null) {
                for (int i = 0; i < afs.length(); i++) {
                    JSONObject f = afs.optJSONObject(i);
                    if (f == null) continue;
                    String mime = f.optString("mimeType", "");
                    if (mime.startsWith("audio/mp4") && !f.optString("url", "").isEmpty()) {
                        chosen = f;
                        break;
                    }
                }
            }
            if (chosen == null) {
                for (int i = 0; i < afs.length(); i++) {
                    JSONObject f = afs.optJSONObject(i);
                    if (f == null) continue;
                    String mime = f.optString("mimeType", "");
                    if (mime.startsWith("audio/") && !f.optString("url", "").isEmpty()) {
                        chosen = f;
                        break;
                    }
                }
            }
        }

        if (chosen == null) {
            // Zero-login Smart Multi-Catalog Bridge fallback when IP is throttled by YouTube
            String fbTitle = hintTitle != null ? hintTitle.trim() : "";
            String fbArtist = hintArtist != null ? hintArtist.trim() : "";
            long fbDurMs = hintDurationMs;
            JSONObject vd = pj != null ? pj.optJSONObject("videoDetails") : null;
            if (fbTitle.isEmpty() && vd != null) {
                fbTitle = vd.optString("title", "").trim();
            }
            if (fbArtist.isEmpty() && vd != null) {
                fbArtist = cleanYtArtistName(vd.optString("author", ""));
            }
            if (fbDurMs <= 0L && vd != null) {
                fbDurMs = vd.optLong("lengthSeconds", 0L) * 1000L;
            }
            if (fbTitle.isEmpty()) {
                String[] oem = fetchYtOembedMeta(videoId);
                if (!oem[0].isEmpty()) fbTitle = oem[0];
                if (fbArtist.isEmpty() && !oem[1].isEmpty()) fbArtist = oem[1];
            }
            if (!fbTitle.isEmpty() && !"Track".equalsIgnoreCase(fbTitle)) {
                try {
                    return resolveSmartBridgeCatalogMedia("ytm_" + videoId, fbTitle, fbArtist, fbDurMs, false, true);
                } catch (Exception ignored) {}
            }
            JSONObject ps = pj != null ? pj.optJSONObject("playabilityStatus") : null;
            String reason = ps != null ? ps.optString("reason", "поток недоступен") : "поток недоступен";
            throw new IOException("YouTube Music: " + sanitizeYtErrorReason(reason));
        }

        String baseUrl = chosen.optString("url", "");
        String chosenMime = chosen.optString("mimeType", "audio/mp4");
        String normMime = chosenMime.contains(";") ? chosenMime.split(";")[0].trim() : chosenMime;
        long totalBytes = chosen.optLong("contentLength", 0L);
        if (totalBytes <= 0L) {
            return new ResolvedMedia(false, false, baseUrl, null, null, Collections.emptyList(), 0L, normMime);
        }

        final long sliceSize = 512L * 1024L;
        List<String> slices = new ArrayList<>();
        for (long pos = 0L; pos < totalBytes; pos += sliceSize) {
            long end = Math.min(totalBytes - 1L, pos + sliceSize - 1L);
            slices.add(baseUrl + "&range=" + pos + "-" + end);
        }
        return new ResolvedMedia(true, true, baseUrl, null, null, slices, totalBytes, normMime);
    }

    // ==================== RELEVANCE RANKING & AUTOCOMPLETE (UNBLOCKED IN RF) ====================

    private static double computeRelevanceScore(JSONObject item, String query, int indexPos) {
        String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        long plays = item.optLong("playbackCount", 0L);
        long likes = item.optLong("likesCount", 0L);
        double popBoost = Math.log10(plays + 10.0) * 2.6 + Math.log10(likes + 5.0) * 1.1;
        double posScore = Math.max(0.0, 24.0 - indexPos * 0.8);
        if (q.isEmpty()) {
            return posScore + popBoost;
        }

        String title = item.optString("title", "").toLowerCase(Locale.ROOT);
        String artist = item.optString("artist", "").toLowerCase(Locale.ROOT);
        String album = item.optString("album", "").toLowerCase(Locale.ROOT);
        String combined = title + " " + artist + " " + album;

        double matchScore = 0.0;
        if (title.equals(q)) matchScore += 34.0;
        else if (title.contains(q)) matchScore += 22.0;
        else if (combined.contains(q)) matchScore += 14.0;

        String[] tokens = q.split("\\s+");
        int matchedTokens = 0;
        for (String tok : tokens) {
            if (tok.length() < 2) continue;
            if (title.contains(tok)) {
                matchedTokens++;
                matchScore += 6.5;
            } else if (combined.contains(tok)) {
                matchedTokens++;
                matchScore += 3.5;
            }
        }
        if (tokens.length > 1 && matchedTokens == tokens.length) {
            matchScore += 12.0;
        }
        return posScore + matchScore + popBoost;
    }

    public void suggestAsync(final String rawQuery, final SearchCallback callback) {
        searchPool.execute(() -> {
            JSONObject out = new JSONObject();
            JSONArray arr = new JSONArray();
            try {
                String q = rawQuery == null ? "" : rawQuery.trim();
                if (q.length() >= 2 && isNetworkAvailable() && !q.startsWith("http")) {
                    // Use Bandcamp JSON autocomplete first — works in Russia WITHOUT VPN in ~180ms!
                    JSONObject reqBody = new JSONObject();
                    reqBody.put("search_text", q);
                    reqBody.put("search_filter", "t");
                    reqBody.put("full_page", false);
                    reqBody.put("fan_id", JSONObject.NULL);
                    String resp = postJsonSafe(
                            "https://bandcamp.com/api/bcsearch_public_api/1/autocomplete_elastic",
                            reqBody.toString(),
                            3200
                    );
                    JSONObject root = new JSONObject(resp);
                    JSONObject auto = root.optJSONObject("auto");
                    JSONArray results = auto != null ? auto.optJSONArray("results") : null;
                    List<String> seen = new ArrayList<>();
                    if (results != null) {
                        for (int i = 0; i < results.length() && seen.size() < 6; i++) {
                            JSONObject r = results.optJSONObject(i);
                            if (r == null) continue;
                            String name = r.optString("name", "").trim();
                            String band = r.optString("band_name", "").trim();
                            String cand = !band.isEmpty() && !name.toLowerCase(Locale.ROOT).contains(band.toLowerCase(Locale.ROOT))
                                    ? band + " - " + name
                                    : name;
                            String key = cand.toLowerCase(Locale.ROOT);
                            if (!cand.isEmpty() && !seen.contains(key)) {
                                seen.add(key);
                                arr.put(cand);
                            }
                        }
                    }
                }
                out.put("ok", true);
                out.put("suggestions", arr);
            } catch (Exception e) {
                try {
                    out.put("ok", false);
                    out.put("suggestions", arr);
                } catch (Exception ignored) {}
            }
            callback.onResult(out);
        });
    }

    // ==================== UNIFIED MULTI-SOURCE SEARCH ====================

    public void searchAsync(final String platformFilter, final String rawQuery, final SearchCallback callback) {
        searchPool.execute(() -> {
            JSONObject out = new JSONObject();
            try {
                if (!isNetworkAvailable()) {
                    out.put("ok", false);
                    out.put("online", false);
                    out.put("error", "Нет подключения к интернету");
                    out.put("items", new JSONArray());
                    callback.onResult(out);
                    return;
                }

                final String q = rawQuery != null ? rawQuery.trim() : "";
                final String plat = platformFilter != null ? platformFilter.trim().toLowerCase(Locale.US) : "all";

                // If user pasted a direct HTTPS URL or Spotify link/URI into the search bar, resolve it right away!
                if (q.startsWith("https://")
                        || q.regionMatches(true, 0, "spotify:", 0, 8)
                        || q.regionMatches(true, 0, "open.spotify.com/", 0, 17)
                        || q.regionMatches(true, 0, "spotify.link/", 0, 13)) {
                    JSONArray resolved = resolveAnySupportedUrlItems(extractCleanHttpsUrl(q));
                    out.put("ok", true);
                    out.put("online", true);
                    out.put("query", q);
                    out.put("items", resolved);
                    callback.onResult(out);
                    return;
                }

                final boolean isDefaultPopular = q.isEmpty();
                final String effectiveQ = isDefaultPopular ? "synthwave soundtrack ost" : q;

                final boolean wantHitmo = "all".equals(plat) || "hitmotop".equals(plat) || "popular".equals(plat);
                final boolean wantBandcamp = "all".equals(plat) || "bandcamp".equals(plat) || "popular".equals(plat);
                final boolean wantArchive = "all".equals(plat) || "archive".equals(plat) || "popular".equals(plat);
                final boolean wantSc = "all".equals(plat) || "soundcloud".equals(plat) || "popular".equals(plat);
                final boolean wantYtm = "all".equals(plat) || "ytmusic".equals(plat) || "popular".equals(plat);

                List<Callable<List<RankedTrack>>> tasks = new ArrayList<>();
                if (wantHitmo) {
                    tasks.add(() -> queryHitmotopTracks(q, isDefaultPopular));
                }
                if (wantBandcamp) {
                    tasks.add(() -> queryBandcampTracks(effectiveQ));
                }
                if (wantArchive) {
                    tasks.add(() -> queryArchiveOrgTracks(effectiveQ));
                }
                if (wantSc) {
                    final int scTimeout = "soundcloud".equals(plat) ? 9000 : FAST_SC_TIMEOUT_MS;
                    tasks.add(() -> querySoundCloudTracks(effectiveQ, scTimeout));
                }
                if (wantYtm) {
                    final int ytmTimeout = "ytmusic".equals(plat) ? 9500 : FAST_YTM_TIMEOUT_MS;
                    tasks.add(() -> queryYouTubeMusicTracks(effectiveQ, ytmTimeout));
                }

                List<Future<List<RankedTrack>>> futures = new ArrayList<>();
                for (Callable<List<RankedTrack>> c : tasks) {
                    futures.add(searchPool.submit(c));
                }

                List<RankedTrack> combined = new ArrayList<>();
                JSONObject sourceCounts = new JSONObject();
                sourceCounts.put("hitmotop", 0);
                sourceCounts.put("bandcamp", 0);
                sourceCounts.put("archive", 0);
                sourceCounts.put("soundcloud", 0);
                sourceCounts.put("ytmusic", 0);

                String lastSpecificError = null;
                boolean isMulti = "all".equals(plat) || "popular".equals(plat);
                for (Future<List<RankedTrack>> f : futures) {
                    try {
                        List<RankedTrack> part = f.get(9500, TimeUnit.MILLISECONDS);
                        if (part != null && !part.isEmpty()) {
                            Collections.sort(part, (a, b) -> Double.compare(b.score, a.score));
                            int perSourceLimit = isMulti ? Math.min(18, part.size()) : Math.min(40, part.size());
                            for (int i = 0; i < perSourceLimit; i++) {
                                RankedTrack rt = part.get(i);
                                double diversityBoost = (isMulti && i < 6) ? (12.0 - i * 2.0) : 0.0;
                                combined.add(new RankedTrack(rt.score + diversityBoost, rt.item));
                            }
                        }
                    } catch (Exception ex) {
                        lastSpecificError = ex.getMessage();
                    }
                }

                Collections.sort(combined, (a, b) -> Double.compare(b.score, a.score));
                JSONArray items = new JSONArray();
                int cap = Math.min(90, combined.size());
                for (int i = 0; i < cap; i++) {
                    JSONObject it = combined.get(i).item;
                    items.put(it);
                    String pId = it.optString("platformId", "");
                    if (!pId.isEmpty()) {
                        sourceCounts.put(pId, sourceCounts.optInt(pId, 0) + 1);
                    }
                }

                if (items.length() == 0 && "ytmusic".equals(plat) && !isVpnActive()) {
                    out.put("ok", false);
                    out.put("online", true);
                    out.put("error", "Каталог YouTube Music недоступен через текущее интернет-соединение. Выберите «Все», «Hitmotop», «Bandcamp» или «Archive.org».");
                    out.put("items", new JSONArray());
                    callback.onResult(out);
                    return;
                }

                if (items.length() == 0 && "soundcloud".equals(plat) && !isVpnActive()) {
                    out.put("ok", false);
                    out.put("online", true);
                    out.put("error", "Каталог SoundCloud недоступен через текущее интернет-соединение. Выберите «Все», «Hitmotop», «Bandcamp» или «Archive.org».");
                    out.put("items", new JSONArray());
                    callback.onResult(out);
                    return;
                }

                out.put("ok", true);
                out.put("online", true);
                out.put("vpnActive", isVpnActive());
                out.put("query", q);
                out.put("sourceCounts", sourceCounts);
                out.put("items", items);
                if (items.length() == 0 && lastSpecificError != null && !"all".equals(plat)) {
                    out.put("hint", lastSpecificError);
                }
            } catch (Exception e) {
                try {
                    out.put("ok", false);
                    out.put("error", "Ошибка поиска: " + e.getMessage());
                    out.put("items", new JSONArray());
                } catch (Exception ignored) {}
            }
            callback.onResult(out);
        });
    }

    // ==================== PROVIDER 6: HYBRID YANDEX MUSIC (DIRECT OAUTH + SMART BRIDGE) ====================

    private static String normalizeYandexTokenInput(String raw) {
        if (raw == null) return "";
        String s = raw.trim();
        if (s.isEmpty()) return "";
        Matcher fragM = Pattern.compile("access_token=([^&\\s\"']+)", Pattern.CASE_INSENSITIVE).matcher(s);
        if (fragM.find()) {
            s = fragM.group(1).trim();
        }
        if (s.regionMatches(true, 0, "OAuth ", 0, 6)) {
            s = s.substring(6).trim();
        } else if (s.regionMatches(true, 0, "Bearer ", 0, 7)) {
            s = s.substring(7).trim();
        }
        return s.replaceAll("[\\r\\n\\t ]+", "");
    }

    public String getYandexOAuthToken() {
        try {
            SharedPreferences sp = appContext.getSharedPreferences(ONLINE_PREFS, Context.MODE_PRIVATE);
            return normalizeYandexTokenInput(sp.getString(PREF_YM_TOKEN, ""));
        } catch (Exception e) {
            return "";
        }
    }

    public boolean hasYandexOAuthToken() {
        return !getYandexOAuthToken().isEmpty();
    }

    public JSONObject setYandexOAuthToken(String rawToken) {
        String clean = normalizeYandexTokenInput(rawToken);
        try {
            SharedPreferences sp = appContext.getSharedPreferences(ONLINE_PREFS, Context.MODE_PRIVATE);
            sp.edit().putString(PREF_YM_TOKEN, clean).apply();
        } catch (Exception ignored) {}
        return getYandexTokenStatusJson();
    }

    public JSONObject getYandexTokenStatusJson() {
        JSONObject o = new JSONObject();
        try {
            String tok = getYandexOAuthToken();
            boolean has = !tok.isEmpty();
            o.put("hasToken", has);
            if (has) {
                String masked = tok.length() > 10
                        ? (tok.substring(0, 5) + "•••" + tok.substring(tok.length() - 4))
                        : "••••••";
                o.put("maskedToken", masked);
            } else {
                o.put("maskedToken", "");
            }
        } catch (Exception ignored) {}
        return o;
    }

    public void verifyYandexAccountAsync(final VerifyCallback callback) {
        searchPool.execute(() -> {
            JSONObject out = new JSONObject();
            try {
                String tok = getYandexOAuthToken();
                if (tok.isEmpty()) {
                    out.put("ok", false);
                    out.put("hasToken", false);
                    out.put("error", "Токен не указан (работает режим «Умный мост» без входа)");
                    callback.onResult(out);
                    return;
                }
                JSONObject root = requestYandexApiJson("/account/status", null);
                JSONObject res = root.optJSONObject("result");
                if (res == null) {
                    out.put("ok", false);
                    out.put("hasToken", true);
                    out.put("error", "Яндекс Музыка отклонила токен или вернула пустой статус");
                    callback.onResult(out);
                    return;
                }
                JSONObject acc = res.optJSONObject("account");
                JSONObject plus = res.optJSONObject("plus");
                String login = acc != null ? acc.optString("login", "") : "";
                String displayName = acc != null ? acc.optString("displayName", login) : login;
                long uid = acc != null ? acc.optLong("uid", 0L) : 0L;
                boolean hasPlus = plus != null && plus.optBoolean("hasPlus", false);
                if (uid <= 0L && login.isEmpty()) {
                    out.put("ok", false);
                    out.put("hasToken", true);
                    out.put("error", "Недействительный или истёкший OAuth-токен");
                    callback.onResult(out);
                    return;
                }
                out.put("ok", true);
                out.put("hasToken", true);
                out.put("login", !login.isEmpty() ? login : ("uid:" + uid));
                out.put("displayName", !displayName.isEmpty() ? displayName : login);
                out.put("hasPlus", hasPlus);
                callback.onResult(out);
            } catch (Exception e) {
                try {
                    out.put("ok", false);
                    out.put("hasToken", hasYandexOAuthToken());
                    out.put("error", e.getMessage());
                } catch (Exception ignored) {}
                callback.onResult(out);
            }
        });
    }

    private Network findNonVpnPhysicalNetwork() {
        try {
            ConnectivityManager cm = (ConnectivityManager) appContext.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return null;
            Network[] nets = cm.getAllNetworks();
            if (nets == null) return null;
            for (Network net : nets) {
                if (net == null) continue;
                NetworkCapabilities caps = cm.getNetworkCapabilities(net);
                if (caps != null
                        && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                        && !caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) {
                    return net;
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    private String executeYandexApiRaw(String fullUrl, String postFormBody, boolean usePhysicalNonVpn) throws Exception {
        URL url = new URL(fullUrl);
        String host = url.getHost() != null ? url.getHost().toLowerCase(Locale.US) : "";
        if (!"api.music.yandex.net".equals(host) && !"api.music.yandex.ru".equals(host)) {
            throw new IOException("Недопустимый хост API Яндекс Музыки");
        }
        Network phys = usePhysicalNonVpn ? findNonVpnPhysicalNetwork() : null;
        HttpsURLConnection conn = (HttpsURLConnection) (phys != null ? phys.openConnection(url) : url.openConnection());
        try {
            conn.setConnectTimeout(DEFAULT_CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(DEFAULT_READ_TIMEOUT_MS);
            conn.setInstanceFollowRedirects(false);
            conn.setRequestMethod(postFormBody != null ? "POST" : "GET");
            conn.setRequestProperty("User-Agent", YM_CLIENT_HEADER);
            conn.setRequestProperty("X-Yandex-Music-Client", YM_CLIENT_HEADER);
            conn.setRequestProperty("Accept", "application/json");
            conn.setRequestProperty("Accept-Language", "ru");
            String token = getYandexOAuthToken();
            if (!token.isEmpty()) {
                conn.setRequestProperty("Authorization", "OAuth " + token);
            }
            if (postFormBody != null) {
                byte[] payload = postFormBody.getBytes(StandardCharsets.UTF_8);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8");
                conn.setFixedLengthStreamingMode(payload.length);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(payload);
                }
            }
            int code = conn.getResponseCode();
            InputStream stream = (code >= 200 && code < 400) ? conn.getInputStream() : conn.getErrorStream();
            if (stream == null) {
                throw new IOException("Яндекс Музыка вернула HTTP " + code);
            }
            try (InputStream in = stream;
                 ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                byte[] buf = new byte[8192];
                int n;
                int total = 0;
                while ((n = in.read(buf)) != -1) {
                    total += n;
                    if (total > 6 * 1024 * 1024) break;
                    bos.write(buf, 0, n);
                }
                return new String(bos.toByteArray(), StandardCharsets.UTF_8);
            }
        } finally {
            conn.disconnect();
        }
    }

    private JSONObject requestYandexApiJson(String pathAndQuery, String postFormBody) throws Exception {
        String fullUrl = YM_API_BASE + (pathAndQuery.startsWith("/") ? pathAndQuery : "/" + pathAndQuery);
        String raw;
        try {
            raw = executeYandexApiRaw(fullUrl, postFormBody, false);
        } catch (Exception firstErr) {
            if (isVpnActive() && findNonVpnPhysicalNetwork() != null) {
                raw = executeYandexApiRaw(fullUrl, postFormBody, true);
            } else {
                throw firstErr;
            }
        }
        JSONObject obj = new JSONObject(raw);
        JSONObject err = obj.optJSONObject("error");
        if (err != null) {
            String errName = err.optString("name", "");
            String errMsg = err.optString("message", "");
            boolean isGeoBlock = errName.toLowerCase(Locale.US).contains("legal")
                    || errName.toLowerCase(Locale.US).contains("region")
                    || errMsg.toLowerCase(Locale.US).contains("region");
            if (isGeoBlock && isVpnActive() && findNonVpnPhysicalNetwork() != null) {
                String retryRaw = executeYandexApiRaw(fullUrl, postFormBody, true);
                obj = new JSONObject(retryRaw);
                err = obj.optJSONObject("error");
            }
        }
        if (err != null) {
            String errName = err.optString("name", "Error");
            String errMsg = err.optString("message", "");
            if (errName.toLowerCase(Locale.US).contains("legal")
                    || errName.toLowerCase(Locale.US).contains("region")) {
                throw new IOException("Яндекс Музыка ограничила запрос по региону IP-адреса (или укажите OAuth-токен в Настройках)");
            }
            throw new IOException("Яндекс Музыка: " + (!errMsg.isEmpty() ? errMsg : errName));
        }
        return obj;
    }

    private static String md5HexLower(String input) throws Exception {
        MessageDigest md = MessageDigest.getInstance("MD5");
        byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder(32);
        for (byte b : digest) {
            sb.append(String.format(Locale.US, "%02x", b & 0xff));
        }
        return sb.toString();
    }

    private static String buildYandexCoverUrl(String coverUri, String sizeSpec) {
        if (coverUri == null || coverUri.trim().isEmpty()) return "";
        String u = coverUri.trim().replace("%%", sizeSpec != null ? sizeSpec : "400x400");
        if (u.startsWith("//")) return "https:" + u;
        if (!u.startsWith("http://") && !u.startsWith("https://")) {
            return "https://" + u;
        }
        if (u.startsWith("http://")) {
            return "https://" + u.substring(7);
        }
        return u;
    }

    private JSONObject convertYandexTrackObj(JSONObject tr, String fallbackAlbumTitle, String fallbackArtUrl) {
        if (tr == null) return null;
        try {
            String tid = String.valueOf(tr.opt("id"));
            if (tid.isEmpty() || "null".equals(tid)) return null;
            if (!tr.optBoolean("available", true) && tr.optLong("durationMs", 0L) <= 0L) {
                return null;
            }
            String baseTitle = tr.optString("title", "").trim();
            if (baseTitle.isEmpty()) return null;
            String version = tr.optString("version", "").trim();
            String title = (!version.isEmpty() && !baseTitle.toLowerCase(Locale.ROOT).contains(version.toLowerCase(Locale.ROOT)))
                    ? (baseTitle + " (" + version + ")")
                    : baseTitle;

            StringBuilder artistSb = new StringBuilder();
            JSONArray artists = tr.optJSONArray("artists");
            if (artists != null) {
                for (int i = 0; i < artists.length(); i++) {
                    JSONObject a = artists.optJSONObject(i);
                    String an = a != null ? a.optString("name", "").trim() : "";
                    if (!an.isEmpty()) {
                        if (artistSb.length() > 0) artistSb.append(", ");
                        artistSb.append(an);
                    }
                }
            }
            String artist = artistSb.length() > 0 ? artistSb.toString() : "Яндекс Музыка";

            String albumTitle = fallbackAlbumTitle != null ? fallbackAlbumTitle : "";
            long albumId = 0L;
            String coverUri = tr.optString("coverUri", "");
            if (coverUri.isEmpty()) coverUri = tr.optString("ogImage", "");

            JSONArray albums = tr.optJSONArray("albums");
            if (albums != null && albums.length() > 0) {
                JSONObject alb = albums.optJSONObject(0);
                if (alb != null) {
                    albumId = alb.optLong("id", 0L);
                    String at = alb.optString("title", "").trim();
                    if (!at.isEmpty()) albumTitle = at;
                    if (coverUri.isEmpty()) {
                        coverUri = alb.optString("coverUri", "");
                    }
                }
            }

            String artUrl = !coverUri.isEmpty()
                    ? buildYandexCoverUrl(coverUri, "600x600")
                    : (fallbackArtUrl != null ? fallbackArtUrl : "");

            long durMs = tr.optLong("durationMs", 0L);
            long fileSize = tr.optLong("fileSize", 0L);
            boolean hasToken = hasYandexOAuthToken();
            long estBytes = fileSize > 0L
                    ? fileSize
                    : (durMs > 0L ? (durMs * (hasToken ? 40000L : 24000L)) / 1000L : 0L);

            String permalink = albumId > 0L
                    ? ("https://music.yandex.ru/album/" + albumId + "/track/" + tid)
                    : ("https://music.yandex.ru/track/" + tid);

            JSONObject authPayload = new JSONObject();
            authPayload.put("trackId", tid);
            authPayload.put("albumId", albumId);
            authPayload.put("title", title);
            authPayload.put("artist", artist);
            authPayload.put("durationMs", durMs);

            JSONObject item = new JSONObject();
            item.put("id", "ym_" + tid);
            item.put("platformId", "yandex");
            item.put("platformName", "Яндекс Музыка");
            item.put("worksWithoutVpn", true);
            item.put("trustedPlatform", true);
            item.put("title", title);
            item.put("artist", artist);
            item.put("album", !albumTitle.isEmpty() ? albumTitle : "Яндекс Музыка");
            item.put("duration", durMs);
            item.put("sizeBytes", estBytes);
            item.put("qualityLabel", hasToken ? "MP3 320 / Мост" : "Умный мост");
            item.put("artUrl", artUrl);
            item.put("permalinkUrl", permalink);
            item.put("transcodingUrl", "https://music.yandex.ru/track/" + tid);
            item.put("transcodingProto", "yandex_hybrid");
            item.put("transcodingMime", "audio/mpeg");
            item.put("trackAuth", authPayload.toString());
            return item;
        } catch (Exception e) {
            return null;
        }
    }

    private JSONObject resolveYandexPlaylistObj(JSONObject pl, int offset, int limit) throws Exception {
        if (pl == null) {
            throw new IOException("Плейлист Яндекс Музыки не найден или является приватным");
        }
        String plTitle = pl.optString("title", "Плейлист Яндекс Музыки").trim();
        JSONObject owner = pl.optJSONObject("owner");
        String plAuthor = owner != null
                ? owner.optString("name", owner.optString("login", "Яндекс Музыка"))
                : "Яндекс Музыка";
        String plCover = "";
        JSONObject cov = pl.optJSONObject("cover");
        if (cov != null) {
            String uri = cov.optString("uri", "");
            if (uri.isEmpty()) {
                JSONArray itemsUri = cov.optJSONArray("itemsUri");
                if (itemsUri != null && itemsUri.length() > 0) {
                    uri = itemsUri.optString(0, "");
                }
            }
            plCover = buildYandexCoverUrl(uri, "600x600");
        }
        if (plCover.isEmpty()) {
            plCover = buildYandexCoverUrl(pl.optString("ogImage", ""), "600x600");
        }

        JSONArray rawTracks = pl.optJSONArray("tracks");
        int totalAll = rawTracks != null ? rawTracks.length() : 0;
        int safeOffset = Math.max(0, offset);
        int safeLimit = limit > 0 ? Math.min(limit, 200) : 100;
        int endIdx = Math.min(totalAll, safeOffset + safeLimit);
        JSONArray outItems = new JSONArray();
        if (rawTracks != null && safeOffset < totalAll) {
            List<String> orderedIds = new ArrayList<>(endIdx - safeOffset);
            Map<String, JSONObject> fullTrackById = new HashMap<>();
            List<String> missingSpecIds = new ArrayList<>();

            for (int i = safeOffset; i < endIdx; i++) {
                JSONObject slot = rawTracks.optJSONObject(i);
                if (slot == null) continue;
                JSONObject innerTrack = slot.optJSONObject("track");
                String tid = innerTrack != null
                        ? String.valueOf(innerTrack.opt("id"))
                        : String.valueOf(slot.opt("id"));
                if (tid.isEmpty() || "null".equals(tid)) continue;
                orderedIds.add(tid);
                if (innerTrack != null && !innerTrack.optString("title", "").isEmpty()) {
                    fullTrackById.put(tid, innerTrack);
                } else {
                    long aid = slot.optLong("albumId", 0L);
                    missingSpecIds.add(aid > 0L ? (tid + ":" + aid) : tid);
                }
            }

            // Batch-hydrate stub tracks when playlist has >100 items
            for (int start = 0; start < missingSpecIds.size(); start += 75) {
                int end = Math.min(missingSpecIds.size(), start + 75);
                StringBuilder sb = new StringBuilder("track-ids=");
                for (int k = start; k < end; k++) {
                    if (k > start) sb.append(',');
                    sb.append(URLEncoder.encode(missingSpecIds.get(k), "UTF-8"));
                }
                try {
                    JSONObject batchResp = requestYandexApiJson("/tracks", sb.toString());
                    JSONArray batchArr = batchResp.optJSONArray("result");
                    if (batchArr != null) {
                        for (int b = 0; b < batchArr.length(); b++) {
                            JSONObject bTr = batchArr.optJSONObject(b);
                            if (bTr != null) {
                                fullTrackById.put(String.valueOf(bTr.opt("id")), bTr);
                            }
                        }
                    }
                } catch (Exception ignored) {}
            }

            for (String tid : orderedIds) {
                JSONObject trObj = fullTrackById.get(tid);
                JSONObject conv = convertYandexTrackObj(trObj, plTitle, plCover);
                if (conv != null) {
                    if (plCover.isEmpty() && !conv.optString("artUrl", "").isEmpty()) {
                        plCover = conv.optString("artUrl", "");
                    }
                    outItems.put(conv);
                }
            }
        }

        if (outItems.length() == 0 && safeOffset == 0) {
            throw new IOException("В плейлисте Яндекс Музыки нет доступных треков (проверьте, что плейлист публичный)");
        }

        JSONObject meta = new JSONObject();
        meta.put("isCollection", true);
        meta.put("collectionType", "playlist");
        meta.put("collectionTitle", plTitle);
        meta.put("collectionAuthor", plAuthor);
        meta.put("collectionArtUrl", plCover);
        meta.put("yandexMode", hasYandexOAuthToken() ? "plus_hybrid" : "smart_bridge");
        meta.put("pageOffset", safeOffset);
        meta.put("totalTrackCount", Math.max(totalAll, safeOffset + outItems.length()));
        meta.put("hasMore", endIdx < totalAll);
        meta.put("nextOffset", endIdx);
        meta.put("items", outItems);
        return meta;
    }

    private JSONObject resolveYandexUrlCollection(String ymUrl) throws Exception {
        return resolveYandexUrlCollection(ymUrl, 0, 100);
    }

    private JSONObject resolveYandexUrlCollection(String ymUrl, int offset, int limit) throws Exception {
        URL u = new URL(ymUrl.trim());
        String path = u.getPath() != null ? u.getPath() : "";
        String frag = u.getRef() != null ? u.getRef() : "";
        String combinedPath = path + (!frag.isEmpty() ? "/" + frag : "");

        // 1. Single track: /album/{aid}/track/{tid}, /track/{tid}, /iframe/track/{tid}/{aid}, #track/{tid}/{aid}
        Matcher trackM = Pattern.compile("(?:/album/(\\d+))?/track/(\\d+)").matcher(combinedPath);
        String singleTrackId = "";
        if (trackM.find()) {
            singleTrackId = trackM.group(2);
        } else {
            Matcher iframeTrM = Pattern.compile("(?:iframe/|#)track/(\\d+)(?:[:/](\\d+))?").matcher(combinedPath);
            if (iframeTrM.find()) {
                singleTrackId = iframeTrM.group(1);
            }
        }
        if (!singleTrackId.isEmpty()) {
            JSONObject apiResp = requestYandexApiJson("/tracks/" + singleTrackId, null);
            JSONArray resArr = apiResp.optJSONArray("result");
            JSONObject trObj = (resArr != null && resArr.length() > 0) ? resArr.optJSONObject(0) : apiResp.optJSONObject("result");
            JSONObject item = convertYandexTrackObj(trObj, "", "");
            if (item == null) {
                throw new IOException("Трек Яндекс Музыки не найден или недоступен");
            }
            JSONArray arr = new JSONArray();
            arr.put(item);
            JSONObject out = new JSONObject();
            out.put("isCollection", false);
            out.put("collectionType", "single");
            out.put("yandexMode", hasYandexOAuthToken() ? "plus_hybrid" : "smart_bridge");
            out.put("items", arr);
            return out;
        }

        // 2. Modern shared playlist UUID: /playlists/{uuid} (supports lk.<uuid>, ar.<uuid>, standard UUID)
        Matcher uuidPlM = Pattern.compile("/playlists/([a-zA-Z0-9._-]+)").matcher(combinedPath);
        if (uuidPlM.find()) {
            String plUuid = uuidPlM.group(1);
            String ck = "uuid|" + plUuid;
            JSONObject plObj = offset > 0 ? ymRawPlaylistCache.get(ck) : null;
            if (plObj == null) {
                JSONObject apiResp = requestYandexApiJson("/playlist/" + URLEncoder.encode(plUuid, "UTF-8"), null);
                plObj = apiResp.optJSONObject("result");
                if (plObj != null) ymRawPlaylistCache.put(ck, plObj);
            }
            return resolveYandexPlaylistObj(plObj, offset, limit);
        }

        // 3. Classic user playlist: /users/{owner}/playlists/{kind} or /iframe/playlist/{owner}/{kind}
        Matcher userPlM = Pattern.compile("(?:/users/([^/?#]+)/playlists/|(?:/iframe/|#)playlist/([^/?#]+)/)([a-zA-Z0-9_-]+)").matcher(combinedPath);
        if (userPlM.find()) {
            String owner = userPlM.group(1) != null ? userPlM.group(1) : userPlM.group(2);
            String kind = userPlM.group(3);
            String ck = "user|" + owner + "|" + kind;
            JSONObject plObj = offset > 0 ? ymRawPlaylistCache.get(ck) : null;
            if (plObj == null) {
                JSONObject apiResp = requestYandexApiJson(
                        "/users/" + URLEncoder.encode(owner, "UTF-8") + "/playlists/" + URLEncoder.encode(kind, "UTF-8"),
                        null
                );
                plObj = apiResp.optJSONObject("result");
                if (plObj != null) ymRawPlaylistCache.put(ck, plObj);
            }
            return resolveYandexPlaylistObj(plObj, offset, limit);
        }

        // 4. Full Album: /album/{albumId} or #album/{albumId}
        Matcher albM = Pattern.compile("(?:^|/|#)album/(\\d+)").matcher(combinedPath);
        if (albM.find()) {
            String aid = albM.group(1);
            JSONObject apiResp = requestYandexApiJson("/albums/" + aid + "/with-tracks", null);
            JSONObject alb = apiResp.optJSONObject("result");
            if (alb == null) {
                throw new IOException("Альбом Яндекс Музыки не найден");
            }
            String albTitle = alb.optString("title", "Альбом Яндекс Музыки").trim();
            String albCover = buildYandexCoverUrl(alb.optString("coverUri", ""), "600x600");
            StringBuilder artSb = new StringBuilder();
            JSONArray artists = alb.optJSONArray("artists");
            if (artists != null) {
                for (int i = 0; i < artists.length(); i++) {
                    JSONObject a = artists.optJSONObject(i);
                    if (a != null && !a.optString("name", "").isEmpty()) {
                        if (artSb.length() > 0) artSb.append(", ");
                        artSb.append(a.optString("name", ""));
                    }
                }
            }
            JSONArray outItems = new JSONArray();
            JSONArray volumes = alb.optJSONArray("volumes");
            if (volumes != null) {
                for (int v = 0; v < volumes.length(); v++) {
                    JSONArray vol = volumes.optJSONArray(v);
                    if (vol == null) continue;
                    for (int t = 0; t < vol.length() && outItems.length() < 200; t++) {
                        JSONObject conv = convertYandexTrackObj(vol.optJSONObject(t), albTitle, albCover);
                        if (conv != null) outItems.put(conv);
                    }
                }
            }
            if (outItems.length() == 0) {
                throw new IOException("В альбоме Яндекс Музыки нет доступных треков");
            }
            JSONObject out = new JSONObject();
            out.put("isCollection", outItems.length() > 1);
            out.put("collectionType", "album");
            out.put("collectionTitle", albTitle);
            out.put("collectionAuthor", artSb.length() > 0 ? artSb.toString() : "Яндекс Музыка");
            out.put("collectionArtUrl", albCover);
            out.put("yandexMode", hasYandexOAuthToken() ? "plus_hybrid" : "smart_bridge");
            out.put("items", outItems);
            return out;
        }

        // 5. Artist top tracks: /artist/{artistId}
        Matcher artM = Pattern.compile("/artist/(\\d+)").matcher(combinedPath);
        if (artM.find()) {
            String artistId = artM.group(1);
            JSONObject apiResp = requestYandexApiJson("/artists/" + artistId + "/tracks?page-size=60", null);
            JSONObject resObj = apiResp.optJSONObject("result");
            JSONArray trArr = resObj != null ? resObj.optJSONArray("tracks") : null;
            JSONArray outItems = new JSONArray();
            String artName = "Яндекс Музыка";
            String artCover = "";
            if (trArr != null) {
                for (int i = 0; i < Math.min(60, trArr.length()); i++) {
                    JSONObject conv = convertYandexTrackObj(trArr.optJSONObject(i), "", "");
                    if (conv != null) {
                        if ("Яндекс Музыка".equals(artName)) artName = conv.optString("artist", artName);
                        if (artCover.isEmpty()) artCover = conv.optString("artUrl", "");
                        outItems.put(conv);
                    }
                }
            }
            if (outItems.length() == 0) {
                throw new IOException("Не удалось получить популярные треки исполнителя с Яндекс Музыки");
            }
            JSONObject out = new JSONObject();
            out.put("isCollection", true);
            out.put("collectionType", "playlist");
            out.put("collectionTitle", artName + " — Лучшее");
            out.put("collectionAuthor", artName);
            out.put("collectionArtUrl", artCover);
            out.put("yandexMode", hasYandexOAuthToken() ? "plus_hybrid" : "smart_bridge");
            out.put("items", outItems);
            return out;
        }

        throw new IOException("Нераспознанный формат ссылки Яндекс Музыки (поддерживаются треки, альбомы, плейлисты и артисты)");
    }

    private ResolvedMedia tryResolveDirectYandexCdnMedia(String trackId) {
        if (trackId == null || trackId.isEmpty() || !hasYandexOAuthToken()) return null;
        try {
            JSONObject dlResp = requestYandexApiJson("/tracks/" + URLEncoder.encode(trackId, "UTF-8") + "/download-info", null);
            JSONArray variants = dlResp.optJSONArray("result");
            if (variants == null || variants.length() == 0) return null;

            JSONObject best = null;
            int bestScore = -1;
            for (int i = 0; i < variants.length(); i++) {
                JSONObject v = variants.optJSONObject(i);
                if (v == null) continue;
                // Strictly skip 30-second smart previews when account lacks Yandex Plus!
                if (v.optBoolean("preview", false)) continue;
                String infoUrl = v.optString("downloadInfoUrl", "");
                if (infoUrl.isEmpty()) continue;
                String codec = v.optString("codec", "").toLowerCase(Locale.US);
                int kbps = v.optInt("bitrateInKbps", 0);
                int score = kbps + ("mp3".equals(codec) ? 1000 : ("aac".equals(codec) || codec.contains("mp4") ? 500 : 200));
                if (score > bestScore) {
                    bestScore = score;
                    best = v;
                }
            }
            if (best == null) return null;

            String infoUrl = best.optString("downloadInfoUrl", "");
            if (infoUrl.startsWith("http://")) infoUrl = "https://" + infoUrl.substring(7);
            String xmlUrl = infoUrl + (infoUrl.contains("?") ? "&" : "?") + "format=json";
            Network phys = isVpnActive() ? findNonVpnPhysicalNetwork() : null;
            HttpsURLConnection conn = (HttpsURLConnection) (phys != null
                    ? phys.openConnection(new URL(xmlUrl))
                    : new URL(xmlUrl).openConnection());
            String locBody;
            try {
                conn.setConnectTimeout(8000);
                conn.setReadTimeout(10000);
                conn.setRequestProperty("User-Agent", YM_CLIENT_HEADER);
                try (InputStream in = conn.getInputStream();
                     ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                    byte[] buf = new byte[4096];
                    int n;
                    while ((n = in.read(buf)) != -1) bos.write(buf, 0, n);
                    locBody = new String(bos.toByteArray(), StandardCharsets.UTF_8).trim();
                }
            } finally {
                conn.disconnect();
            }

            String host = "";
            String path = "";
            String ts = "";
            String s = "";
            if (locBody.startsWith("{")) {
                JSONObject j = new JSONObject(locBody);
                host = j.optString("host", "");
                path = j.optString("path", "");
                ts = j.optString("ts", "");
                s = j.optString("s", "");
            } else {
                Matcher hm = Pattern.compile("<host>([^<]+)</host>").matcher(locBody);
                Matcher pm = Pattern.compile("<path>([^<]+)</path>").matcher(locBody);
                Matcher tm = Pattern.compile("<ts>([^<]+)</ts>").matcher(locBody);
                Matcher sm = Pattern.compile("<s>([^<]+)</s>").matcher(locBody);
                if (hm.find()) host = hm.group(1);
                if (pm.find()) path = pm.group(1);
                if (tm.find()) ts = tm.group(1);
                if (sm.find()) s = sm.group(1);
            }

            if (host.isEmpty() || path.length() < 2 || ts.isEmpty() || s.isEmpty()) {
                return null;
            }
            String sign = md5HexLower(YM_MD5_SALT + path.substring(1) + s);
            String directMp3Url = "https://" + host + "/get-mp3/" + sign + "/" + ts + path;
            String codec = best.optString("codec", "mp3").toLowerCase(Locale.US);
            String resolvedMime = (codec.contains("aac") || codec.contains("mp4")) ? "audio/mp4" : "audio/mpeg";
            return new ResolvedMedia(false, false, directMp3Url, "https://music.yandex.ru/", null, Collections.emptyList(), 0L, resolvedMime);
        } catch (Exception ignored) {
            return null;
        }
    }

    private ResolvedMedia resolveYandexHybridMedia(String transcodingUrl, String trackAuth) throws Exception {
        String trackId = "";
        String title = "";
        String artist = "";
        long targetDurMs = 0L;
        if (trackAuth != null && trackAuth.trim().startsWith("{")) {
            try {
                JSONObject meta = new JSONObject(trackAuth);
                trackId = meta.optString("trackId", "");
                title = meta.optString("title", "").trim();
                artist = meta.optString("artist", "").trim();
                targetDurMs = meta.optLong("durationMs", 0L);
            } catch (Exception ignored) {}
        }
        if (trackId.isEmpty() && transcodingUrl != null) {
            Matcher m = Pattern.compile("/track/(\\d+)").matcher(transcodingUrl);
            if (m.find()) trackId = m.group(1);
        }

        // 1. Direct Yandex CDN stream (when OAuth token with Yandex Plus is configured)
        ResolvedMedia directYm = tryResolveDirectYandexCdnMedia(trackId);
        if (directYm != null) {
            return directYm;
        }

        // 2. Smart Multi-Catalog Bridge (works WITHOUT login or subscription!)
        if (title.isEmpty() && !trackId.isEmpty()) {
            try {
                JSONObject apiResp = requestYandexApiJson("/tracks/" + trackId, null);
                JSONArray arr = apiResp.optJSONArray("result");
                JSONObject tr = (arr != null && arr.length() > 0) ? arr.optJSONObject(0) : null;
                JSONObject conv = convertYandexTrackObj(tr, "", "");
                if (conv != null) {
                    title = conv.optString("title", "");
                    artist = conv.optString("artist", "");
                    targetDurMs = conv.optLong("duration", 0L);
                }
            } catch (Exception ignored) {}
        }

        return resolveSmartBridgeCatalogMedia("ym_" + trackId, title, artist, targetDurMs, true);
    }

    private ResolvedMedia resolveSmartBridgeCatalogMedia(
            String cachePrefix,
            String title,
            String artist,
            long targetDurMs,
            boolean isYandexHint
    ) throws Exception {
        return resolveSmartBridgeCatalogMedia(cachePrefix, title, artist, targetDurMs, isYandexHint, false);
    }

    private ResolvedMedia resolveSmartBridgeCatalogMedia(
            String cachePrefix,
            String title,
            String artist,
            long targetDurMs,
            boolean isYandexHint,
            boolean skipYtMusic
    ) throws Exception {
        String cleanArtist = artist != null ? artist.replace('\u00A0', ' ').trim() : "";
        String cleanTitle = title != null ? title.replace('\u00A0', ' ').trim() : "";
        String searchQuery = (!cleanArtist.isEmpty()
                && !"Яндекс Музыка".equalsIgnoreCase(cleanArtist)
                && !"Spotify".equalsIgnoreCase(cleanArtist)
                && !"YouTube Music".equalsIgnoreCase(cleanArtist)
                && !"YT Music".equalsIgnoreCase(cleanArtist))
                ? (cleanArtist + " - " + cleanTitle).trim()
                : cleanTitle;
        if (searchQuery.isEmpty()) {
            throw new IOException("Не удалось определить название трека для поиска аудиопотока");
        }

        String cacheKey = cachePrefix + "|" + searchQuery.toLowerCase(Locale.ROOT);
        JSONObject cachedBest = ymSmartBridgeCache.get(cacheKey);
        if (cachedBest != null) {
            try {
                ResolvedMedia bridged = resolveTranscodingStream(
                        cachedBest.optString("transcodingUrl", ""),
                        cachedBest.optString("trackAuth", ""),
                        cachedBest.optString("transcodingProto", "direct")
                );
                String candMime = cachedBest.optString("transcodingMime", "audio/mpeg");
                return new ResolvedMedia(
                        bridged.isHls,
                        bridged.isRawByteSlices,
                        bridged.directUrl,
                        bridged.referer,
                        bridged.initMapUrl,
                        bridged.segmentUrls,
                        bridged.totalBytes,
                        bridged.resolvedMime != null ? bridged.resolvedMime : candMime
                );
            } catch (Exception ignored) {
                ymSmartBridgeCache.remove(cacheKey);
            }
        }

        final String qFinal = searchQuery;
        List<Future<List<RankedTrack>>> futures = new ArrayList<>();
        futures.add(searchPool.submit(() -> queryHitmotopTracks(qFinal, false)));
        if (!skipYtMusic) {
            futures.add(searchPool.submit(() -> queryYouTubeMusicTracks(qFinal, 5200)));
        }
        futures.add(searchPool.submit(() -> querySoundCloudTracks(qFinal, 4800)));
        futures.add(searchPool.submit(() -> queryBandcampTracks(qFinal)));
        futures.add(searchPool.submit(() -> queryArchiveOrgTracks(qFinal)));

        List<JSONObject> candidates = new ArrayList<>();
        for (Future<List<RankedTrack>> f : futures) {
            try {
                List<RankedTrack> part = f.get(6500, TimeUnit.MILLISECONDS);
                if (part != null) {
                    for (int i = 0; i < Math.min(12, part.size()); i++) {
                        candidates.add(part.get(i).item);
                    }
                }
            } catch (Exception ignored) {}
        }

        // Fallback looser query stripping "(feat. ...)", "[...]", "- 2022 Remaster", etc.
        if (candidates.isEmpty()) {
            String primaryArtist = cleanArtist.split("[,;&]")[0].trim();
            String strippedTitle = cleanTitle
                    .replaceAll("\\([^)]*\\)|\\[[^\\]]*\\]", "")
                    .replaceAll("(?i)\\s*-\\s*\\d{4}\\s*remaster(?:ed)?.*$", "")
                    .replaceAll("(?i)\\s*-\\s*remaster(?:ed)?.*$", "")
                    .trim();
            String simpler = (primaryArtist + " " + strippedTitle).trim();
            if (!simpler.isEmpty() && !simpler.equalsIgnoreCase(qFinal)) {
                try {
                    for (RankedTrack rt : queryHitmotopTracks(simpler, false)) candidates.add(rt.item);
                } catch (Exception ignored) {}
                if (candidates.isEmpty() && !skipYtMusic) {
                    try {
                        for (RankedTrack rt : queryYouTubeMusicTracks(simpler, 5200)) candidates.add(rt.item);
                    } catch (Exception ignored) {}
                }
                if (candidates.isEmpty()) {
                    try {
                        for (RankedTrack rt : querySoundCloudTracks(simpler, 4800)) candidates.add(rt.item);
                    } catch (Exception ignored) {}
                }
            }
        }

        List<RankedTrack> scored = new ArrayList<>();
        for (int i = 0; i < candidates.size(); i++) {
            JSONObject cand = candidates.get(i);
            long candDur = cand.optLong("duration", 0L);
            // Reject 30-second previews/ringtones when full track is > 48s
            if (targetDurMs > 48_000L && candDur > 0L && candDur < 36_000L) {
                continue;
            }
            double sc = computeRelevanceScore(cand, qFinal, i);
            if (targetDurMs > 15_000L && candDur > 15_000L) {
                long diffMs = Math.abs(candDur - targetDurMs);
                if (diffMs <= 4000L) sc += 32.0;
                else if (diffMs <= 12000L) sc += 20.0;
                else if (diffMs <= 25000L) sc += 6.0;
                else if (diffMs > 60000L) sc -= 35.0;
            }
            if ("hitmotop".equals(cand.optString("platformId", ""))) sc += 5.0;
            if ("ytmusic".equals(cand.optString("platformId", ""))) sc += 6.0;
            scored.add(new RankedTrack(sc, cand));
        }
        Collections.sort(scored, (a, b) -> Double.compare(b.score, a.score));

        Exception lastErr = null;
        int maxTries = Math.min(6, scored.size());
        for (int idx = 0; idx < maxTries; idx++) {
            JSONObject cand = scored.get(idx).item;
            try {
                ResolvedMedia bridged = resolveTranscodingStream(
                        cand.optString("transcodingUrl", ""),
                        cand.optString("trackAuth", ""),
                        cand.optString("transcodingProto", "direct")
                );
                ymSmartBridgeCache.put(cacheKey, cand);
                String candMime = cand.optString("transcodingMime", "audio/mpeg");
                return new ResolvedMedia(
                        bridged.isHls,
                        bridged.isRawByteSlices,
                        bridged.directUrl,
                        bridged.referer,
                        bridged.initMapUrl,
                        bridged.segmentUrls,
                        bridged.totalBytes,
                        bridged.resolvedMime != null ? bridged.resolvedMime : candMime
                );
            } catch (Exception ex) {
                lastErr = ex;
            }
        }

        String detail = lastErr != null && lastErr.getMessage() != null ? (" (" + lastErr.getMessage() + ")") : "";
        throw new IOException(isYandexHint
                ? ("Не удалось подобрать полную запись для «" + searchQuery
                        + "»" + detail + " — проверьте интернет-соединение или укажите OAuth-токен Яндекс Плюс в Настройках")
                : ("Не удалось подобрать полную запись для «" + searchQuery
                        + "»" + detail + " — внешний аудиокаталог недоступен через текущее интернет-соединение"));
    }

    // ==================== SPOTIFY SMART BRIDGE (TRACKS, ALBUMS, PLAYLISTS & ARTISTS) ====================

    private static String upgradeSpotifyCoverUrl(String url) {
        if (url == null || url.isEmpty()) return "";
        // Upgrade 300x300 (1e02) or 64x64 (4851) Spotify album art hashes to 640x640 HD (b273)
        return url
                .replace("ab67616d00001e02", "ab67616d0000b273")
                .replace("ab67616d00004851", "ab67616d0000b273");
    }

    private static String extractBestSpotifyEntityCover(JSONObject entity) {
        if (entity == null) return "";
        String bestUrl = "";
        int bestDim = -1;
        JSONObject vis = entity.optJSONObject("visualIdentity");
        JSONArray images = vis != null ? vis.optJSONArray("image") : null;
        if (images != null) {
            for (int i = 0; i < images.length(); i++) {
                JSONObject im = images.optJSONObject(i);
                if (im == null) continue;
                String u = im.optString("url", "");
                int w = Math.max(im.optInt("maxWidth", 0), im.optInt("width", 0));
                if (!u.isEmpty() && w >= bestDim) {
                    bestDim = w;
                    bestUrl = u;
                }
            }
        }
        if (bestUrl.isEmpty()) {
            JSONObject cov = entity.optJSONObject("coverArt");
            JSONArray srcs = cov != null ? cov.optJSONArray("sources") : null;
            if (srcs != null) {
                for (int i = 0; i < srcs.length(); i++) {
                    JSONObject im = srcs.optJSONObject(i);
                    if (im == null) continue;
                    String u = im.optString("url", "");
                    int w = im.optInt("width", 0);
                    if (!u.isEmpty() && w >= bestDim) {
                        bestDim = w;
                        bestUrl = u;
                    }
                }
            }
        }
        return upgradeSpotifyCoverUrl(bestUrl);
    }

    private String followSpotifyShortRedirect(String startUrl) throws Exception {
        String cur = startUrl;
        for (int hop = 0; hop < 4; hop++) {
            URL u = new URL(cur);
            String host = u.getHost() != null ? u.getHost().toLowerCase(Locale.US) : "";
            if (!host.equals("spotify.link") && !host.endsWith(".spotify.link") && !host.equals("spoti.fi")) {
                return cur;
            }
            HttpsURLConnection conn = (HttpsURLConnection) u.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(7000);
            conn.setReadTimeout(7000);
            conn.setRequestProperty("User-Agent", USER_AGENT);
            try {
                int code = conn.getResponseCode();
                if (code >= 300 && code < 400) {
                    String loc = conn.getHeaderField("Location");
                    if (loc == null || loc.isEmpty()) break;
                    cur = new URL(u, loc).toString();
                } else {
                    break;
                }
            } finally {
                conn.disconnect();
            }
        }
        return cur;
    }

    private JSONObject fetchSpotifyEmbedEntity(String entityType, String entityId) throws Exception {
        String embedUrl = "https://open.spotify.com/embed/" + entityType + "/" + entityId;
        HttpsURLConnection conn = openSafeHttpsConnection(
                embedUrl, null, "https://open.spotify.com/", false, 9000, 11000
        );
        String html;
        try {
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                throw new IOException("Spotify вернул HTTP " + code + " (проверьте ссылку и интернет-соединение)");
            }
            try (InputStream in = conn.getInputStream();
                 ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                byte[] buf = new byte[8192];
                int n;
                int total = 0;
                while ((n = in.read(buf)) != -1) {
                    bos.write(buf, 0, n);
                    total += n;
                    if (total > 2 * 1024 * 1024) break;
                }
                html = new String(bos.toByteArray(), StandardCharsets.UTF_8);
            }
        } finally {
            conn.disconnect();
        }

        Matcher nextM = Pattern.compile("<script[^>]+id=\"__NEXT_DATA__\"[^>]*>(.*?)</script>", Pattern.DOTALL).matcher(html);
        if (!nextM.find()) {
            throw new IOException("Не удалось прочитать метаданные страницы Spotify (проверьте интернет-соединение)");
        }
        JSONObject root = new JSONObject(nextM.group(1));
        JSONObject props = root.optJSONObject("props");
        JSONObject pageProps = props != null ? props.optJSONObject("pageProps") : null;
        JSONObject state = pageProps != null ? pageProps.optJSONObject("state") : null;
        if (state != null) {
            JSONObject settings = state.optJSONObject("settings");
            JSONObject session = settings != null ? settings.optJSONObject("session") : null;
            if (session != null) {
                String tok = session.optString("accessToken", "").trim();
                long expMs = session.optLong("accessTokenExpirationTimestampMs", 0L);
                if (!tok.isEmpty()) {
                    cachedSpotifyAnonToken = tok;
                    cachedSpotifyAnonExpMs = expMs > 0L ? expMs : (System.currentTimeMillis() + 25 * 60_000L);
                }
            }
        }
        JSONObject data = state != null ? state.optJSONObject("data") : null;
        JSONObject entity = data != null ? data.optJSONObject("entity") : null;
        if (entity == null) {
            throw new IOException("Объект Spotify не найден или является приватным");
        }
        return entity;
    }

    private static String spotifyBase62ToHex32(String b62) {
        if (b62 == null || b62.isEmpty()) return "";
        BigInteger val = BigInteger.ZERO;
        BigInteger base = BigInteger.valueOf(62);
        for (int i = 0; i < b62.length(); i++) {
            int idx = SP_BASE62.indexOf(b62.charAt(i));
            if (idx < 0) return "";
            val = val.multiply(base).add(BigInteger.valueOf(idx));
        }
        String hx = val.toString(16).toLowerCase(Locale.US);
        if (hx.length() > 32) return hx.substring(hx.length() - 32);
        StringBuilder sb = new StringBuilder(32);
        for (int pad = hx.length(); pad < 32; pad++) sb.append('0');
        sb.append(hx);
        return sb.toString();
    }

    private static String spotifyHex32ToBase62(String hex32) {
        if (hex32 == null || hex32.isEmpty()) return "";
        BigInteger val;
        try {
            val = new BigInteger(hex32.trim(), 16);
        } catch (Exception e) {
            return "";
        }
        BigInteger base = BigInteger.valueOf(62);
        char[] out = new char[22];
        for (int i = 21; i >= 0; i--) {
            BigInteger[] dr = val.divideAndRemainder(base);
            out[i] = SP_BASE62.charAt(dr[1].intValue());
            val = dr[0];
        }
        return new String(out);
    }

    private String ensureSpotifyAnonToken(String entityType, String entityId, boolean forceRefresh) throws Exception {
        long now = System.currentTimeMillis();
        if (!forceRefresh && !cachedSpotifyAnonToken.isEmpty() && (cachedSpotifyAnonExpMs - now) > 60_000L) {
            return cachedSpotifyAnonToken;
        }
        synchronized (spotifyAnonLock) {
            if (!forceRefresh && !cachedSpotifyAnonToken.isEmpty() && (cachedSpotifyAnonExpMs - System.currentTimeMillis()) > 60_000L) {
                return cachedSpotifyAnonToken;
            }
            fetchSpotifyEmbedEntity(entityType, entityId);
            if (cachedSpotifyAnonToken.isEmpty()) {
                throw new IOException("Не удалось получить гостевой токен Spotify");
            }
            return cachedSpotifyAnonToken;
        }
    }

    private JSONObject fetchSpotifySpclientJson(String pathAndQuery, String bearerToken) throws Exception {
        String[] bases = new String[]{
                "https://spclient.wg.spotify.com",
                "https://gew4-spclient.spotify.com"
        };
        Exception lastErr = null;
        for (String base : bases) {
            String fullUrl = base + (pathAndQuery.startsWith("/") ? pathAndQuery : "/" + pathAndQuery);
            HttpsURLConnection conn = openSafeHttpsConnection(
                    fullUrl, null, "https://open.spotify.com/", false, 8000, 10000
            );
            conn.setRequestProperty("Authorization", "Bearer " + bearerToken);
            conn.setRequestProperty("Accept", "application/json");
            conn.setRequestProperty("Origin", "https://open.spotify.com");
            try {
                int code = conn.getResponseCode();
                if (code < 200 || code >= 300) {
                    throw new IOException("Spotify spclient HTTP " + code);
                }
                try (InputStream in = conn.getInputStream();
                     ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                    byte[] buf = new byte[8192];
                    int n;
                    int total = 0;
                    while ((n = in.read(buf)) != -1) {
                        bos.write(buf, 0, n);
                        total += n;
                        if (total > 4 * 1024 * 1024) break;
                    }
                    return new JSONObject(new String(bos.toByteArray(), StandardCharsets.UTF_8));
                }
            } catch (Exception ex) {
                lastErr = ex;
            } finally {
                conn.disconnect();
            }
        }
        throw lastErr != null ? lastErr : new IOException("Ошибка запроса к Spotify spclient");
    }

    private JSONArray fetchSpotifyTrackMetadataBatch(
            final List<String> trackIds,
            final String fallbackAlbum,
            final String fallbackCover,
            final String bearerToken
    ) {
        JSONArray result = new JSONArray();
        if (trackIds == null || trackIds.isEmpty()) return result;

        final Semaphore gate = new Semaphore(10);
        List<Future<JSONObject>> futures = new ArrayList<>(trackIds.size());
        for (final String tid : trackIds) {
            futures.add(searchPool.submit(() -> {
                gate.acquireUninterruptibly();
                try {
                    String hex32 = spotifyBase62ToHex32(tid);
                    if (hex32.isEmpty()) return null;
                    JSONObject mj = fetchSpotifySpclientJson("/metadata/4/track/" + hex32 + "?market=from_token", bearerToken);
                    String title = mj.optString("name", "").replace('\u00A0', ' ').trim();
                    if (title.isEmpty()) return null;

                    StringBuilder artSb = new StringBuilder();
                    JSONArray arts = mj.optJSONArray("artist");
                    if (arts != null) {
                        for (int i = 0; i < arts.length(); i++) {
                            JSONObject ao = arts.optJSONObject(i);
                            String nm = ao != null ? ao.optString("name", "").trim() : "";
                            if (!nm.isEmpty()) {
                                if (artSb.length() > 0) artSb.append(", ");
                                artSb.append(nm);
                            }
                        }
                    }
                    String artist = artSb.length() > 0 ? artSb.toString() : "Spotify";
                    JSONObject albObj = mj.optJSONObject("album");
                    String albName = albObj != null ? albObj.optString("name", "").trim() : "";
                    if (albName.isEmpty()) albName = fallbackAlbum != null ? fallbackAlbum : "Spotify";

                    String coverUrl = fallbackCover != null ? fallbackCover : "";
                    if (albObj != null) {
                        JSONObject cg = albObj.optJSONObject("cover_group");
                        JSONArray imgs = cg != null ? cg.optJSONArray("image") : null;
                        if (imgs != null && imgs.length() > 0) {
                            String chosenFid = "";
                            int bestW = -1;
                            for (int i = 0; i < imgs.length(); i++) {
                                JSONObject im = imgs.optJSONObject(i);
                                if (im == null) continue;
                                String fid = im.optString("file_id", "").trim();
                                int w = im.optInt("width", 0);
                                if (!fid.isEmpty() && w >= bestW) {
                                    bestW = w;
                                    chosenFid = fid;
                                }
                            }
                            if (!chosenFid.isEmpty()) {
                                coverUrl = upgradeSpotifyCoverUrl("https://i.scdn.co/image/" + chosenFid);
                            }
                        }
                    }
                    long durMs = mj.optLong("duration", 0L);
                    return buildSpotifyTrackItem(tid, title, artist, albName, durMs, coverUrl, "");
                } catch (Exception e) {
                    return null;
                } finally {
                    gate.release();
                }
            }));
        }

        for (Future<JSONObject> f : futures) {
            try {
                JSONObject it = f.get(14000, TimeUnit.MILLISECONDS);
                if (it != null) result.put(it);
            } catch (Exception ignored) {}
        }
        return result;
    }

    private JSONObject buildSpotifyTrackItem(
            String trackId,
            String title,
            String artist,
            String albumTitle,
            long durMs,
            String artUrl,
            String previewUrl
    ) throws Exception {
        String cleanTitle = title != null ? title.replace('\u00A0', ' ').trim() : "";
        String cleanArtist = artist != null ? artist.replace('\u00A0', ' ').trim() : "Spotify";
        if (cleanTitle.isEmpty()) return null;
        if (cleanArtist.isEmpty()) cleanArtist = "Spotify";
        String cleanId = (trackId != null && !trackId.isEmpty())
                ? trackId
                : Integer.toHexString((cleanArtist + "|" + cleanTitle).hashCode());

        long estBytes = durMs > 0L ? (durMs * 28000L) / 1000L : 0L;
        String permalink = "https://open.spotify.com/track/" + cleanId;

        JSONObject auth = new JSONObject();
        auth.put("trackId", cleanId);
        auth.put("title", cleanTitle);
        auth.put("artist", cleanArtist);
        auth.put("durationMs", durMs);
        if (previewUrl != null && !previewUrl.isEmpty()) {
            auth.put("previewUrl", previewUrl);
        }

        JSONObject item = new JSONObject();
        item.put("id", "sp_" + cleanId);
        item.put("platformId", "spotify");
        item.put("platformName", "Spotify");
        item.put("worksWithoutVpn", false);
        item.put("trustedPlatform", true);
        item.put("title", cleanTitle);
        item.put("artist", cleanArtist);
        item.put("album", (albumTitle != null && !albumTitle.isEmpty()) ? albumTitle : "Spotify");
        item.put("duration", durMs);
        item.put("sizeBytes", estBytes);
        item.put("qualityLabel", "Умный мост");
        item.put("artUrl", artUrl != null ? artUrl : "");
        item.put("permalinkUrl", permalink);
        item.put("transcodingUrl", permalink);
        item.put("transcodingProto", "spotify_bridge");
        item.put("transcodingMime", "audio/mpeg");
        item.put("trackAuth", auth.toString());
        return item;
    }

    private JSONObject resolveSpotifyUrlCollection(String rawUrl) throws Exception {
        return resolveSpotifyUrlCollection(rawUrl, 0, 100);
    }

    private JSONObject resolveSpotifyUrlCollection(String rawUrl, int offset, int limit) throws Exception {
        String resolvedUrl = followSpotifyShortRedirect(rawUrl.trim());
        URL u = new URL(resolvedUrl);
        String path = u.getPath() != null ? u.getPath() : "";
        Matcher m = Pattern.compile(
                "/(?:intl-[a-zA-Z-]+/)?(?:embed/)?(track|album|playlist|artist)/([a-zA-Z0-9]+)",
                Pattern.CASE_INSENSITIVE
        ).matcher(path);
        if (!m.find()) {
            throw new IOException("Нераспознанный формат ссылки Spotify (поддерживаются track, album, playlist и artist)");
        }

        String entityType = m.group(1).toLowerCase(Locale.US);
        String entityId = m.group(2);
        int safeOffset = Math.max(0, offset);
        int safeLimit = limit > 0 ? Math.min(limit, 200) : 100;

        // Paginated request beyond the first 100 items (101-200, 201-300, etc.) via anonymous spclient!
        if (safeOffset > 0 && ("playlist".equals(entityType) || "album".equals(entityType))) {
            String token = ensureSpotifyAnonToken(entityType, entityId, false);
            JSONArray pageItems;
            int totalAll = 0;

            if ("playlist".equals(entityType)) {
                JSONObject spPl;
                try {
                    spPl = fetchSpotifySpclientJson(
                            "/playlist/v2/playlist/" + entityId + "?from=" + safeOffset + "&length=" + safeLimit,
                            token
                    );
                } catch (Exception firstErr) {
                    token = ensureSpotifyAnonToken(entityType, entityId, true);
                    spPl = fetchSpotifySpclientJson(
                            "/playlist/v2/playlist/" + entityId + "?from=" + safeOffset + "&length=" + safeLimit,
                            token
                    );
                }
                totalAll = spPl.optInt("length", 0);
                JSONObject contents = spPl.optJSONObject("contents");
                JSONArray rawSlice = contents != null ? contents.optJSONArray("items") : null;
                List<String> trackIds = new ArrayList<>();
                if (rawSlice != null) {
                    for (int i = 0; i < rawSlice.length(); i++) {
                        JSONObject slot = rawSlice.optJSONObject(i);
                        if (slot == null) continue;
                        String uriStr = slot.optString("uri", "");
                        Matcher um = Pattern.compile("spotify:track:([a-zA-Z0-9]+)").matcher(uriStr);
                        if (um.find()) {
                            trackIds.add(um.group(1));
                        }
                    }
                }
                pageItems = fetchSpotifyTrackMetadataBatch(trackIds, "Spotify", "", token);
            } else {
                String albHex = spotifyBase62ToHex32(entityId);
                JSONObject spAlb = fetchSpotifySpclientJson("/metadata/4/album/" + albHex + "?market=from_token", token);
                String albName = spAlb.optString("name", "Spotify").trim();
                List<String> allIds = new ArrayList<>();
                JSONArray discs = spAlb.optJSONArray("disc");
                if (discs != null) {
                    for (int d = 0; d < discs.length(); d++) {
                        JSONObject dObj = discs.optJSONObject(d);
                        JSONArray trs = dObj != null ? dObj.optJSONArray("track") : null;
                        if (trs != null) {
                            for (int k = 0; k < trs.length(); k++) {
                                JSONObject tObj = trs.optJSONObject(k);
                                String gid = tObj != null ? tObj.optString("gid", "") : "";
                                String b62 = spotifyHex32ToBase62(gid);
                                if (!b62.isEmpty()) allIds.add(b62);
                            }
                        }
                    }
                }
                totalAll = allIds.size();
                int endIdx = Math.min(totalAll, safeOffset + safeLimit);
                List<String> sliceIds = safeOffset < totalAll ? allIds.subList(safeOffset, endIdx) : Collections.emptyList();
                pageItems = fetchSpotifyTrackMetadataBatch(sliceIds, albName, "", token);
            }

            JSONObject meta = new JSONObject();
            meta.put("isCollection", true);
            meta.put("collectionType", "album".equals(entityType) ? "album" : "playlist");
            meta.put("spotifyMode", "smart_bridge");
            meta.put("pageOffset", safeOffset);
            int nextOff = safeOffset + pageItems.length();
            meta.put("totalTrackCount", Math.max(totalAll, nextOff));
            meta.put("hasMore", nextOff < totalAll && pageItems.length() > 0);
            meta.put("nextOffset", nextOff);
            meta.put("items", pageItems);
            return meta;
        }

        JSONObject entity = fetchSpotifyEmbedEntity(entityType, entityId);
        String coverUrl = extractBestSpotifyEntityCover(entity);

        if ("track".equals(entityType)) {
            String tid = entity.optString("id", entityId);
            String title = entity.optString("title", entity.optString("name", "")).replace('\u00A0', ' ').trim();
            StringBuilder artSb = new StringBuilder();
            JSONArray artistsArr = entity.optJSONArray("artists");
            if (artistsArr != null) {
                for (int i = 0; i < artistsArr.length(); i++) {
                    JSONObject ao = artistsArr.optJSONObject(i);
                    String an = ao != null ? ao.optString("name", "").trim() : "";
                    if (!an.isEmpty()) {
                        if (artSb.length() > 0) artSb.append(", ");
                        artSb.append(an);
                    }
                }
            }
            String artist = artSb.length() > 0
                    ? artSb.toString()
                    : entity.optString("subtitle", "Spotify").replace('\u00A0', ' ').trim();
            long durMs = entity.optLong("duration", 0L);
            JSONObject prevObj = entity.optJSONObject("audioPreview");
            String prevUrl = prevObj != null ? prevObj.optString("url", "") : "";

            JSONObject item = buildSpotifyTrackItem(tid, title, artist, "Spotify", durMs, coverUrl, prevUrl);
            if (item == null) {
                throw new IOException("Трек Spotify не найден или недоступен");
            }
            JSONArray arr = new JSONArray();
            arr.put(item);
            JSONObject out = new JSONObject();
            out.put("isCollection", false);
            out.put("collectionType", "single");
            out.put("spotifyMode", "smart_bridge");
            out.put("items", arr);
            return out;
        }

        // Album, Playlist, or Artist Top Tracks (initial page 0..99)
        String colTitle = entity.optString("name", entity.optString("title", "Spotify")).replace('\u00A0', ' ').trim();
        String colAuthor = entity.optString("subtitle", "Spotify").replace('\u00A0', ' ').trim();
        if (colAuthor.isEmpty()) colAuthor = "Spotify";

        JSONArray trackList = entity.optJSONArray("trackList");
        JSONArray outItems = new JSONArray();
        if (trackList != null) {
            int cap = Math.min(trackList.length(), 200);
            for (int i = 0; i < cap; i++) {
                JSONObject t = trackList.optJSONObject(i);
                if (t == null) continue;
                String uriStr = t.optString("uri", "");
                String tid = "";
                Matcher uriM = Pattern.compile("spotify:track:([a-zA-Z0-9]+)").matcher(uriStr);
                if (uriM.find()) {
                    tid = uriM.group(1);
                } else {
                    tid = t.optString("uid", String.valueOf(i + 1));
                }
                String tTitle = t.optString("title", t.optString("name", "")).replace('\u00A0', ' ').trim();
                String tArtist = t.optString("subtitle", colAuthor).replace('\u00A0', ' ').trim();
                long tDur = t.optLong("duration", 0L);
                JSONObject prevObj = t.optJSONObject("audioPreview");
                String prevUrl = prevObj != null ? prevObj.optString("url", "") : "";
                String albName = "album".equals(entityType) ? colTitle : "Spotify";

                JSONObject conv = buildSpotifyTrackItem(tid, tTitle, tArtist, albName, tDur, coverUrl, prevUrl);
                if (conv != null) {
                    outItems.put(conv);
                }
            }
        }

        if (outItems.length() == 0) {
            throw new IOException("В подборке Spotify нет доступных треков (проверьте, что плейлист публичный)");
        }

        int totalTrackCount = outItems.length();
        if (outItems.length() >= 100 && !cachedSpotifyAnonToken.isEmpty()) {
            try {
                if ("playlist".equals(entityType)) {
                    JSONObject spHead = fetchSpotifySpclientJson(
                            "/playlist/v2/playlist/" + entityId + "?from=0&length=1",
                            cachedSpotifyAnonToken
                    );
                    totalTrackCount = Math.max(totalTrackCount, spHead.optInt("length", totalTrackCount));
                } else if ("album".equals(entityType)) {
                    String albHex = spotifyBase62ToHex32(entityId);
                    if (!albHex.isEmpty()) {
                        JSONObject spAlb = fetchSpotifySpclientJson(
                                "/metadata/4/album/" + albHex + "?market=from_token",
                                cachedSpotifyAnonToken
                        );
                        JSONArray discs = spAlb.optJSONArray("disc");
                        int cnt = 0;
                        if (discs != null) {
                            for (int d = 0; d < discs.length(); d++) {
                                JSONObject dObj = discs.optJSONObject(d);
                                JSONArray trs = dObj != null ? dObj.optJSONArray("track") : null;
                                if (trs != null) cnt += trs.length();
                            }
                        }
                        totalTrackCount = Math.max(totalTrackCount, cnt);
                    }
                }
            } catch (Exception ignored) {}
        }

        JSONObject meta = new JSONObject();
        meta.put("isCollection", true);
        meta.put("collectionType", "album".equals(entityType) ? "album" : "playlist");
        meta.put("collectionTitle", colTitle);
        meta.put("collectionAuthor", colAuthor);
        meta.put("collectionArtUrl", coverUrl);
        meta.put("spotifyMode", "smart_bridge");
        meta.put("pageOffset", 0);
        meta.put("totalTrackCount", totalTrackCount);
        meta.put("hasMore", totalTrackCount > outItems.length());
        meta.put("nextOffset", outItems.length());
        meta.put("items", outItems);
        return meta;
    }

    private ResolvedMedia resolveSpotifyBridgeMedia(String transcodingUrl, String trackAuth) throws Exception {
        String trackId = "";
        String title = "";
        String artist = "";
        long targetDurMs = 0L;
        if (trackAuth != null && trackAuth.trim().startsWith("{")) {
            try {
                JSONObject meta = new JSONObject(trackAuth);
                trackId = meta.optString("trackId", "");
                title = meta.optString("title", "").trim();
                artist = meta.optString("artist", "").trim();
                targetDurMs = meta.optLong("durationMs", 0L);
            } catch (Exception ignored) {}
        }
        if (trackId.isEmpty() && transcodingUrl != null) {
            Matcher m = Pattern.compile("/track/([a-zA-Z0-9]+)").matcher(transcodingUrl);
            if (m.find()) trackId = m.group(1);
        }
        if (title.isEmpty() && !trackId.isEmpty()) {
            JSONObject entity = fetchSpotifyEmbedEntity("track", trackId);
            title = entity.optString("title", entity.optString("name", "")).trim();
            JSONArray artistsArr = entity.optJSONArray("artists");
            if (artistsArr != null && artistsArr.length() > 0) {
                JSONObject ao = artistsArr.optJSONObject(0);
                if (ao != null) artist = ao.optString("name", "").trim();
            }
            targetDurMs = entity.optLong("duration", 0L);
        }
        return resolveSmartBridgeCatalogMedia("sp_" + trackId, title, artist, targetDurMs, false);
    }

    // ==================== UNIVERSAL HTTPS URL RESOLVER & SECURITY VERIFIER ====================

    private JSONObject resolveAnySupportedUrlCollection(String rawInput) throws Exception {
        return resolveAnySupportedUrlCollection(rawInput, 0, 100);
    }

    private JSONObject resolveAnySupportedUrlCollection(String rawInput, int offset, int limit) throws Exception {
        String cleanedUrl = extractCleanHttpsUrl(rawInput);
        JSONObject check = validateOnlineUrlSafety(cleanedUrl, true);
        if (!check.optBoolean("safe", false)) {
            throw new IOException(check.optString("reason", "Недопустимая ссылка"));
        }
        String pId = check.optString("platformId", "direct");
        String url = cleanedUrl.trim();

        if ("yandex".equals(pId)) {
            return resolveYandexUrlCollection(url, offset, limit);
        }
        if ("spotify".equals(pId)) {
            return resolveSpotifyUrlCollection(url, offset, limit);
        }
        if ("soundcloud".equals(pId)) {
            return resolveSoundCloudUrlCollection(url, offset, limit);
        }
        if ("ytmusic".equals(pId)) {
            return resolveYouTubeUrlCollection(url, offset, limit);
        }
        if ("bandcamp".equals(pId) && !url.contains("bcbits.com")) {
            JSONArray arr = resolveBandcampUrlItems(url);
            JSONObject meta = new JSONObject();
            boolean isAlbum = url.contains("/album/") || arr.length() > 1;
            meta.put("isCollection", isAlbum && arr.length() > 1);
            meta.put("collectionType", isAlbum ? "album" : "single");
            if (arr.length() > 0) {
                JSONObject f = arr.getJSONObject(0);
                meta.put("collectionTitle", f.optString("album", "Bandcamp Album"));
                meta.put("collectionAuthor", f.optString("artist", "Bandcamp"));
                meta.put("collectionArtUrl", f.optString("artUrl", ""));
            }
            meta.put("items", arr);
            return meta;
        }
        if ("hitmotop".equals(pId)) {
            JSONArray arr = resolveHitmoUrlItems(url);
            JSONObject meta = new JSONObject();
            meta.put("isCollection", arr.length() > 1);
            meta.put("collectionType", url.contains("/album/") ? "album" : (arr.length() > 1 ? "playlist" : "single"));
            if (arr.length() > 0) {
                JSONObject f = arr.getJSONObject(0);
                meta.put("collectionTitle", url.contains("/artist/") ? f.optString("artist", "Hitmotop") : "Подборка Hitmotop");
                meta.put("collectionAuthor", f.optString("artist", "Hitmotop"));
                meta.put("collectionArtUrl", f.optString("artUrl", ""));
            }
            meta.put("items", arr);
            return meta;
        }
        if ("archive".equals(pId) && url.contains("/details/")) {
            String after = url.substring(url.indexOf("/details/") + "/details/".length());
            String identifier = after.split("[/?#]")[0];
            JSONObject fakeDoc = new JSONObject();
            fakeDoc.put("identifier", identifier);
            fakeDoc.put("title", identifier);
            fakeDoc.put("creator", "Archive.org");
            List<RankedTrack> list = fetchArchiveItemTracks(fakeDoc, 0, "", new String[0], false);
            JSONArray out = new JSONArray();
            for (RankedTrack rt : list) out.put(rt.item);
            JSONObject meta = new JSONObject();
            meta.put("isCollection", out.length() > 1);
            meta.put("collectionType", "album");
            if (out.length() > 0) {
                JSONObject f = out.getJSONObject(0);
                meta.put("collectionTitle", f.optString("album", identifier));
                meta.put("collectionAuthor", f.optString("artist", "Archive.org"));
                meta.put("collectionArtUrl", f.optString("artUrl", ""));
            }
            meta.put("items", out);
            return meta;
        }

        // Direct HTTPS audio file URL (.mp3, .flac, .ogg, .m4a, .wav)
        URL u = new URL(url);
        String fileName = new File(u.getPath()).getName();
        String cleanTitle = fileName.isEmpty() ? u.getHost() : fileName.replaceFirst("\\.[^.]+$", "").replace('_', ' ');
        JSONObject item = new JSONObject();
        item.put("id", "url_" + Math.abs(url.hashCode()));
        item.put("platformId", pId);
        item.put("platformName", platformDisplayName(pId));
        item.put("worksWithoutVpn", true);
        item.put("trustedPlatform", !"direct".equals(pId));
        item.put("title", cleanTitle);
        item.put("artist", u.getHost());
        item.put("album", "Прямая загрузка HTTPS");
        item.put("duration", 0L);
        item.put("sizeBytes", 0L);
        item.put("qualityLabel", "HTTPS Аудио");
        item.put("artUrl", "");
        item.put("permalinkUrl", url);
        item.put("transcodingUrl", url);
        item.put("transcodingProto", "direct");
        item.put("transcodingMime", "audio/mpeg");
        item.put("trackAuth", "");

        JSONArray arr = new JSONArray();
        arr.put(item);
        JSONObject meta = new JSONObject();
        meta.put("isCollection", false);
        meta.put("collectionType", "single");
        meta.put("items", arr);
        return meta;
    }

    private JSONArray resolveAnySupportedUrlItems(String rawUrl) throws Exception {
        return resolveAnySupportedUrlCollection(rawUrl).optJSONArray("items");
    }

    public void fetchCollectionPageAsync(
            final String rawUrl,
            final int offset,
            final int limit,
            final VerifyCallback callback
    ) {
        searchPool.execute(() -> {
            String cleanedUrl = extractCleanHttpsUrl(rawUrl);
            JSONObject check = validateOnlineUrlSafety(cleanedUrl, true);
            if (!check.optBoolean("safe", false)) {
                callback.onResult(check);
                return;
            }
            if (!isNetworkAvailable()) {
                try {
                    check.put("safe", false);
                    check.put("reason", "Нет подключения к интернету");
                } catch (Exception ignored) {}
                callback.onResult(check);
                return;
            }
            try {
                int safeOff = Math.max(0, offset);
                int safeLim = limit > 0 ? Math.min(limit, 200) : 100;
                JSONObject col = resolveAnySupportedUrlCollection(cleanedUrl, safeOff, safeLim);
                JSONArray items = col.optJSONArray("items");
                if (items == null) items = new JSONArray();
                int totalCount = Math.max(safeOff + items.length(), col.optInt("totalTrackCount", safeOff + items.length()));
                boolean hasMore = col.optBoolean("hasMore", (safeOff + items.length()) < totalCount && items.length() > 0);
                int nextOff = col.optInt("nextOffset", safeOff + items.length());

                check.put("safe", true);
                check.put("isCollection", true);
                check.put("isPageChunk", true);
                check.put("pageOffset", safeOff);
                check.put("tracks", items);
                check.put("items", items);
                check.put("trackCount", items.length());
                check.put("totalTrackCount", totalCount);
                check.put("hasMore", hasMore);
                check.put("nextOffset", nextOff);
                callback.onResult(check);
            } catch (Exception e) {
                try {
                    check.put("safe", false);
                    check.put("reason", e.getMessage() != null ? e.getMessage() : "Ошибка догрузки треков плейлиста");
                } catch (Exception ignored) {}
                callback.onResult(check);
            }
        });
    }

    public void verifyUrlAsync(final String rawUrl, final VerifyCallback callback) {
        searchPool.execute(() -> {
            String cleanedUrl = extractCleanHttpsUrl(rawUrl);
            JSONObject check = validateOnlineUrlSafety(cleanedUrl, true);
            if (!check.optBoolean("safe", false)) {
                callback.onResult(check);
                return;
            }
            if (!isNetworkAvailable()) {
                try {
                    check.put("safe", false);
                    check.put("reason", "Нет подключения к интернету");
                } catch (Exception ignored) {}
                callback.onResult(check);
                return;
            }
            try {
                JSONObject col = resolveAnySupportedUrlCollection(cleanedUrl, 0, 100);
                JSONArray items = col.optJSONArray("items");
                if (items == null || items.length() == 0) {
                    check.put("safe", false);
                    check.put("reason", "На странице не найден доступный аудиопоток");
                    callback.onResult(check);
                    return;
                }

                boolean isCollection = col.optBoolean("isCollection", false) || items.length() > 1;
                JSONObject first = items.getJSONObject(0);
                String pName = first.optString("platformName", check.optString("platformName", "HTTPS"));
                String ymMode = col.optString("yandexMode", "");

                if (isCollection) {
                    String cType = col.optString("collectionType", "playlist");
                    String cTitle = col.optString("collectionTitle", pName);
                    String cAuthor = col.optString("collectionAuthor", pName);
                    String cArt = col.optString("collectionArtUrl", first.optString("artUrl", ""));
                    int totalCount = Math.max(items.length(), col.optInt("totalTrackCount", items.length()));
                    boolean hasMore = col.optBoolean("hasMore", totalCount > items.length());
                    int nextOffset = col.optInt("nextOffset", items.length());
                    check.put("safe", true);
                    check.put("tlsVerified", true);
                    check.put("magicVerified", true);
                    check.put("isCollection", true);
                    check.put("collectionType", cType);
                    check.put("collectionTitle", cTitle);
                    check.put("collectionAuthor", cAuthor);
                    check.put("collectionArtUrl", cArt);
                    check.put("yandexMode", ymMode);
                    check.put("spotifyMode", col.optString("spotifyMode", ""));
                    check.put("pageOffset", col.optInt("pageOffset", 0));
                    check.put("tracks", items);
                    check.put("items", items);
                    check.put("trackCount", items.length());
                    check.put("totalTrackCount", totalCount);
                    check.put("hasMore", hasMore);
                    check.put("nextOffset", nextOffset);
                    check.put("trackItem", first);
                    String platIdVal = check.optString("platformId", "");
                    String modeNote = "yandex".equals(platIdVal)
                            ? ("plus_hybrid".equals(ymMode) ? " • OAuth Яндекс Плюс / Гибрид" : " • Умный мост + обложки ЯМ")
                            : ("spotify".equals(platIdVal) ? " • Умный мост + обложки Spotify" : "");
                    check.put("verdict", ("album".equals(cType) ? "Альбом " : "Плейлист ")
                            + pName + " • " + totalCount + " тр." + modeNote);
                    callback.onResult(check);
                    return;
                }

                ResolvedMedia media = resolveTranscodingStream(
                        first.optString("transcodingUrl"),
                        first.optString("trackAuth"),
                        first.optString("transcodingProto")
                );
                String probeUrl = media.isHls
                        ? (media.initMapUrl != null ? media.initMapUrl : media.segmentUrls.get(0))
                        : media.directUrl;
                String probeRange = (media.isHls && media.isRawByteSlices) ? null : "bytes=0-2047";
                HttpsURLConnection conn = openSafeHttpsConnection(
                        probeUrl, probeRange, media.referer, true,
                        DEFAULT_CONNECT_TIMEOUT_MS, DEFAULT_READ_TIMEOUT_MS
                );
                byte[] head = new byte[2048];
                int read = 0;
                long contentLen = media.totalBytes > 0L ? media.totalBytes : -1L;
                try (InputStream in = conn.getInputStream()) {
                    String cr = conn.getHeaderField("Content-Range");
                    if (cr != null && cr.contains("/")) {
                        try {
                            contentLen = Long.parseLong(cr.substring(cr.lastIndexOf('/') + 1).trim());
                        } catch (Exception ignored) {}
                    }
                    if (contentLen <= 0) contentLen = conn.getContentLengthLong();
                    while (read < head.length) {
                        int n = in.read(head, read, head.length - read);
                        if (n <= 0) break;
                        read += n;
                    }
                } finally {
                    conn.disconnect();
                }

                String fmt = inspectMagicBytesFormat(head, read);
                if (fmt == null) {
                    check.put("safe", false);
                    check.put("reason", "Ссылка отклонена: файл не является аудио (не прошёл проверку бинарной сигнатуры)");
                    callback.onResult(check);
                    return;
                }

                if (contentLen > 0 && first.optLong("sizeBytes", 0L) <= 0L) {
                    first.put("sizeBytes", contentLen);
                }
                first.put("qualityLabel", fmt.toUpperCase(Locale.US));

                String platTitle = first.optString("platformName", "HTTPS");
                check.put("safe", true);
                check.put("tlsVerified", true);
                check.put("magicVerified", true);
                check.put("isCollection", false);
                check.put("audioFormat", fmt.toUpperCase(Locale.US));
                check.put("sizeBytes", first.optLong("sizeBytes", 0L));
                check.put("trackItem", first);
                check.put("items", items);
                check.put("yandexMode", col.optString("yandexMode", ""));
                String ymHint = "yandex".equals(first.optString("platformId", ""))
                        ? (" • " + (hasYandexOAuthToken() ? "Гибрид ЯМ (OAuth/Мост)" : "Умный мост + обложка ЯМ"))
                        : "";
                check.put("verdict", "Источник: " + platTitle + ymHint + " • SSL/TLS защищён • Подтверждён формат "
                        + fmt.toUpperCase(Locale.US));
                callback.onResult(check);
            } catch (Exception e) {
                try {
                    check.put("safe", false);
                    check.put("reason", "Ошибка проверки ссылки: " + e.getMessage());
                } catch (Exception ignored) {}
                callback.onResult(check);
            }
        });
    }

    // ==================== UNIFIED STREAM RESOLUTION & RANGE PRE-LISTENING ====================

    private static class ResolvedMedia {
        final boolean isHls;
        final boolean isRawByteSlices;
        final String directUrl;
        final String referer;
        final String initMapUrl;
        final List<String> segmentUrls;
        final long totalBytes;
        final String resolvedMime;

        ResolvedMedia(
                boolean isHls,
                String directUrl,
                String referer,
                String initMapUrl,
                List<String> segmentUrls
        ) {
            this(isHls, false, directUrl, referer, initMapUrl, segmentUrls, 0L, null);
        }

        ResolvedMedia(
                boolean isHls,
                boolean isRawByteSlices,
                String directUrl,
                String referer,
                String initMapUrl,
                List<String> segmentUrls,
                long totalBytes
        ) {
            this(isHls, isRawByteSlices, directUrl, referer, initMapUrl, segmentUrls, totalBytes, null);
        }

        ResolvedMedia(
                boolean isHls,
                boolean isRawByteSlices,
                String directUrl,
                String referer,
                String initMapUrl,
                List<String> segmentUrls,
                long totalBytes,
                String resolvedMime
        ) {
            this.isHls = isHls;
            this.isRawByteSlices = isRawByteSlices;
            this.directUrl = directUrl;
            this.referer = referer;
            this.initMapUrl = initMapUrl;
            this.segmentUrls = segmentUrls;
            this.totalBytes = totalBytes;
            this.resolvedMime = resolvedMime;
        }
    }

    private ResolvedMedia resolveTranscodingStream(String transcodingUrl, String trackAuth, String proto) throws Exception {
        return resolveTranscodingStream(transcodingUrl, trackAuth, proto, "", "", 0L);
    }

    private ResolvedMedia resolveTranscodingStream(
            String transcodingUrl,
            String trackAuth,
            String proto,
            String hintTitle,
            String hintArtist,
            long hintDurationMs
    ) throws Exception {
        if (transcodingUrl == null || transcodingUrl.isEmpty()) {
            throw new IOException("Отсутствует адрес аудиопотока");
        }
        String p = proto == null ? "direct" : proto.toLowerCase(Locale.US);

        if ("direct".equals(p)) {
            return new ResolvedMedia(false, transcodingUrl, null, null, Collections.emptyList());
        }
        if ("yandex_hybrid".equals(p)) {
            return resolveYandexHybridMedia(transcodingUrl, trackAuth);
        }
        if ("spotify_bridge".equals(p)) {
            return resolveSpotifyBridgeMedia(transcodingUrl, trackAuth);
        }
        if ("ytmusic".equals(p)) {
            return resolveYtMusicMedia(transcodingUrl, trackAuth, hintTitle, hintArtist, hintDurationMs);
        }
        if ("bandcamp_page".equals(p)) {
            String streamUrl = resolveBandcampStreamUrl(transcodingUrl);
            return new ResolvedMedia(false, streamUrl, "https://bandcamp.com/", null, Collections.emptyList());
        }
        if ("hitmo".equals(p)) {
            String ref = (trackAuth != null && trackAuth.startsWith("https://"))
                    ? trackAuth
                    : "https://rus.hitmotop.com/";
            return new ResolvedMedia(false, transcodingUrl, ref, null, Collections.emptyList());
        }

        // SoundCloud progressive or HLS stream
        String u = transcodingUrl;
        if (trackAuth != null && !trackAuth.isEmpty()) {
            u += (u.contains("?") ? "&" : "?") + "track_authorization=" + URLEncoder.encode(trackAuth, "UTF-8");
        }
        JSONObject info = new JSONObject(fetchSoundCloudApi(u, DEFAULT_CONNECT_TIMEOUT_MS));
        String streamUrl = info.optString("url", "");
        if (streamUrl.isEmpty()) {
            throw new IOException("Сервер SoundCloud не вернул поток");
        }
        if ("progressive".equalsIgnoreCase(p)) {
            return new ResolvedMedia(false, streamUrl, null, null, Collections.emptyList());
        }

        String m3u8 = fetchTextSafe(streamUrl, null, DEFAULT_CONNECT_TIMEOUT_MS, DEFAULT_READ_TIMEOUT_MS);
        String initUrl = null;
        Matcher mapM = Pattern.compile("#EXT-X-MAP:URI=\"([^\"]+)\"").matcher(m3u8);
        if (mapM.find()) {
            initUrl = mapM.group(1);
        }
        List<String> segs = new ArrayList<>();
        for (String rawLine : m3u8.split("\\r?\\n")) {
            String line = rawLine.trim();
            if (!line.isEmpty() && !line.startsWith("#")) {
                segs.add(line);
            }
        }
        if (segs.isEmpty()) {
            throw new IOException("Плейлист сегментов SoundCloud пуст");
        }
        return new ResolvedMedia(true, null, null, initUrl, segs);
    }

    public PreviewStream openPreviewStream(
            String transcodingUrl,
            String trackAuth,
            String proto,
            String mime,
            long durationMs
    ) throws Exception {
        return openPreviewStream(transcodingUrl, trackAuth, proto, mime, durationMs, null);
    }

    public PreviewStream openPreviewStream(
            String transcodingUrl,
            String trackAuth,
            String proto,
            String mime,
            long durationMs,
            String rangeHeader
    ) throws Exception {
        ResolvedMedia media = resolveTranscodingStream(transcodingUrl, trackAuth, proto);
        if (!media.isHls) {
            HttpsURLConnection conn = openSafeHttpsConnection(
                    media.directUrl, rangeHeader, media.referer, true,
                    DEFAULT_CONNECT_TIMEOUT_MS, DEFAULT_READ_TIMEOUT_MS
            );
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                conn.disconnect();
                throw new IOException("HTTP " + code);
            }
            Map<String, String> outHeaders = new HashMap<>();
            outHeaders.put("Accept-Ranges", "bytes");
            String cr = conn.getHeaderField("Content-Range");
            if (cr != null && !cr.isEmpty()) outHeaders.put("Content-Range", cr);
            long cl = conn.getContentLengthLong();
            if (cl > 0) outHeaders.put("Content-Length", String.valueOf(cl));

            String ct = conn.getContentType();
            String resolvedMime = (ct != null && ct.startsWith("audio/"))
                    ? ct.split(";")[0].trim()
                    : (mime != null && !mime.isEmpty() ? mime : "audio/mpeg");

            InputStream rawIn = conn.getInputStream();
            return new PreviewStream(
                    resolvedMime,
                    code == 206 ? 206 : 200,
                    code == 206 ? "Partial Content" : "OK",
                    outHeaders,
                    new FilterCloseInputStream(rawIn, conn)
            );
        }

        String effMime = (media.resolvedMime != null && !media.resolvedMime.isEmpty()) ? media.resolvedMime : mime;
        boolean isMp4 = media.isRawByteSlices || (effMime != null && effMime.toLowerCase(Locale.US).contains("mp4"));
        return new PreviewStream(
                isMp4 ? "audio/mp4" : "audio/mpeg",
                200,
                "OK",
                new HashMap<>(),
                new LazyHlsPreviewInputStream(media, durationMs, isMp4)
        );
    }

    private static class FilterCloseInputStream extends InputStream {
        private final InputStream inner;
        private final HttpsURLConnection conn;

        FilterCloseInputStream(InputStream inner, HttpsURLConnection conn) {
            this.inner = inner;
            this.conn = conn;
        }

        @Override
        public int read() throws IOException {
            return inner.read();
        }

        @Override
        public int read(byte[] b, int off, int len) throws IOException {
            return inner.read(b, off, len);
        }

        @Override
        public void close() throws IOException {
            try { inner.close(); } finally { conn.disconnect(); }
        }
    }

    private class LazyHlsPreviewInputStream extends InputStream {
        private final ResolvedMedia media;
        private final long durationMs;
        private final boolean isMp4;
        private boolean initSent = false;
        private int segIndex = 0;
        private ByteArrayInputStream currentSlice = null;
        private volatile boolean closed = false;

        LazyHlsPreviewInputStream(ResolvedMedia media, long durationMs, boolean isMp4) {
            this.media = media;
            this.durationMs = durationMs;
            this.isMp4 = isMp4;
        }

        private boolean advanceSlice() throws IOException {
            if (closed) return false;
            if (!initSent) {
                initSent = true;
                if (media.initMapUrl != null) {
                    byte[] initRaw = fetchBytesSafe(
                            media.initMapUrl, 512 * 1024, null,
                            DEFAULT_CONNECT_TIMEOUT_MS, DEFAULT_READ_TIMEOUT_MS
                    );
                    String fmt = inspectMagicBytesFormat(initRaw, initRaw.length);
                    if (fmt == null) {
                        throw new IOException("Неверная сигнатура заголовка потока");
                    }
                    byte[] patched = isMp4 ? patchInitMp4Duration(initRaw, durationMs) : initRaw;
                    currentSlice = new ByteArrayInputStream(patched);
                    return true;
                }
            }
            if (segIndex >= media.segmentUrls.size()) {
                return false;
            }
            String segUrl = media.segmentUrls.get(segIndex++);
            byte[] segBytes = fetchBytesSafe(
                    segUrl, 4 * 1024 * 1024, null,
                    DEFAULT_CONNECT_TIMEOUT_MS, DEFAULT_READ_TIMEOUT_MS
            );
            int off = (isMp4 && !media.isRawByteSlices) ? findMoofStartOffset(segBytes) : 0;
            currentSlice = new ByteArrayInputStream(segBytes, off, segBytes.length - off);
            return true;
        }

        @Override
        public int read() throws IOException {
            byte[] one = new byte[1];
            int n = read(one, 0, 1);
            return n == -1 ? -1 : (one[0] & 0xFF);
        }

        @Override
        public int read(byte[] b, int off, int len) throws IOException {
            if (closed) return -1;
            while (true) {
                if (currentSlice != null) {
                    int n = currentSlice.read(b, off, len);
                    if (n > 0) return n;
                    currentSlice = null;
                }
                if (!advanceSlice()) {
                    return -1;
                }
            }
        }

        @Override
        public void close() {
            closed = true;
            currentSlice = null;
        }
    }

    // ==================== VERIFIED MULTI-SOURCE TRACK DOWNLOADER ====================

    public void cancelDownload(String taskId) {
        AtomicBoolean flag = cancelTokens.get(taskId);
        if (flag != null) {
            flag.set(true);
        }
    }

    private void emitProgress(
            String taskId,
            String platformName,
            String status,
            String stage,
            int percent,
            long downloadedBytes,
            long totalBytes,
            long speedBps,
            JSONObject trackJson
    ) {
        if (downloadListener == null) return;
        try {
            JSONObject ev = new JSONObject();
            ev.put("taskId", taskId);
            ev.put("status", status);
            ev.put("stage", stage);
            ev.put("percent", percent);
            ev.put("downloadedBytes", downloadedBytes);
            ev.put("totalBytes", totalBytes);
            ev.put("speedBps", speedBps);
            ev.put("platformName", platformName != null && !platformName.isEmpty() ? platformName : "Онлайн");
            if (trackJson != null) {
                ev.put("track", trackJson);
            }
            downloadListener.onDownloadProgress(ev);
        } catch (Exception ignored) {}
    }

    public void startDownloadTask(final JSONObject req) {
        final String taskId = req.optString("taskId", "dl_" + System.currentTimeMillis());
        final String transcodingUrl = req.optString("transcodingUrl", "");
        final String trackAuth = req.optString("trackAuth", "");
        final String proto = req.optString("transcodingProto", "direct");
        final String mime = req.optString("transcodingMime", "audio/mpeg");
        final String platformName = req.optString("platformName", "Онлайн");
        final String title = req.optString("title", "Track");
        final String artist = req.optString("artist", platformName);
        final String album = req.optString("album", platformName);
        final String artRemoteUrl = req.optString("artUrl", "");
        final long durationHintMs = req.optLong("duration", 0L);
        final long sizeHintBytes = req.optLong("sizeBytes", -1L);

        final AtomicBoolean cancelFlag = new AtomicBoolean(false);
        cancelTokens.put(taskId, cancelFlag);

        downloadPool.execute(() -> {
            File tempFile = null;
            try {
                emitProgress(taskId, platformName, "verifying",
                        "Проверка TLS-сертификата и аудио-сигнатуры (" + platformName + ")...",
                        0, 0L, sizeHintBytes, 0L, null);

                if (!isNetworkAvailable()) {
                    emitProgress(taskId, platformName, "error", "Нет подключения к интернету", 0, 0L, -1L, 0L, null);
                    return;
                }

                ResolvedMedia media = resolveTranscodingStream(transcodingUrl, trackAuth, proto, title, artist, durationHintMs);
                String effMime = (media.resolvedMime != null && !media.resolvedMime.isEmpty()) ? media.resolvedMime : mime;
                boolean isMp4 = media.isHls && (media.isRawByteSlices || effMime.toLowerCase(Locale.US).contains("mp4"));
                String finalExt = isMp4 ? "m4a" : "mp3";

                File dlCacheDir = new File(appContext.getCacheDir(), "sonora_dl_temp");
                if (!dlCacheDir.exists()) {
                    dlCacheDir.mkdirs();
                }
                tempFile = new File(dlCacheDir, taskId + ".part");

                long totalDownloaded = 0L;
                long estTotal = sizeHintBytes > 0 ? sizeHintBytes : -1L;
                long startNs = System.nanoTime();

                try (FileOutputStream fos = new FileOutputStream(tempFile)) {
                    if (!media.isHls) {
                        ByteArrayOutputStream headProbe = new ByteArrayOutputStream(2048);
                        boolean magicChecked = false;
                        long lastEmitMs = 0L;
                        int resumeAttempt = 0;
                        while (true) {
                            if (cancelFlag.get()) throw new InterruptedException();
                            String rangeReq = (totalDownloaded > 0L && estTotal > totalDownloaded)
                                    ? ("bytes=" + totalDownloaded + "-")
                                    : null;
                            HttpsURLConnection conn = openSafeHttpsConnection(
                                    media.directUrl, rangeReq, media.referer, true,
                                    DEFAULT_CONNECT_TIMEOUT_MS, DEFAULT_READ_TIMEOUT_MS
                            );
                            IOException streamErr = null;
                            try {
                                int code = conn.getResponseCode();
                                if (rangeReq != null && code == 200) {
                                    // Server ignored Range header -> restart temp file from byte 0
                                    fos.getChannel().position(0L);
                                    fos.getChannel().truncate(0L);
                                    totalDownloaded = 0L;
                                } else if (code < 200 || code >= 300) {
                                    throw new IOException("Сервер вернул HTTP " + code);
                                }
                                if (totalDownloaded == 0L) {
                                    long cl = conn.getContentLengthLong();
                                    if (cl > 0) estTotal = cl;
                                }
                                try (InputStream in = conn.getInputStream()) {
                                    byte[] buf = new byte[16384];
                                    int n;
                                    while ((n = in.read(buf)) != -1) {
                                        if (cancelFlag.get()) throw new InterruptedException();
                                        if (!magicChecked) {
                                            int copyLen = Math.min(n, 2048 - headProbe.size());
                                            if (copyLen > 0) headProbe.write(buf, 0, copyLen);
                                            if (headProbe.size() >= 512 || (estTotal > 0 && totalDownloaded + n >= estTotal)) {
                                                magicChecked = true;
                                                byte[] hb = headProbe.toByteArray();
                                                String fmt = inspectMagicBytesFormat(hb, hb.length);
                                                if (fmt == null) {
                                                    throw new IOException("Файл не прошёл проверку аудио-сигнатуры");
                                                }
                                                finalExt = fmt;
                                            }
                                        }
                                        fos.write(buf, 0, n);
                                        totalDownloaded += n;
                                        if (totalDownloaded > MAX_AUDIO_BYTES) {
                                            throw new IOException("Превышен допустимый размер файла");
                                        }
                                        long now = System.currentTimeMillis();
                                        if (now - lastEmitMs >= 110L) {
                                            lastEmitMs = now;
                                            long elapsedMs = Math.max(1L, (System.nanoTime() - startNs) / 1_000_000L);
                                            long bps = (totalDownloaded * 1000L) / elapsedMs;
                                            int pct = estTotal > 0 ? (int) Math.min(99L, (totalDownloaded * 100L) / estTotal) : 55;
                                            emitProgress(taskId, platformName, "downloading",
                                                    "Загрузка с " + platformName + " • " + finalExt.toUpperCase(Locale.US),
                                                    pct, totalDownloaded, estTotal, bps, null);
                                        }
                                    }
                                } catch (IOException ioe) {
                                    streamErr = ioe;
                                }
                            } finally {
                                conn.disconnect();
                            }

                            boolean incompleteKnownLen = (estTotal > 0L && totalDownloaded < estTotal);
                            if ((streamErr != null || incompleteKnownLen)
                                    && totalDownloaded > 0L
                                    && estTotal > totalDownloaded
                                    && resumeAttempt < 3) {
                                resumeAttempt++;
                                continue;
                            }
                            if (streamErr != null) {
                                throw streamErr;
                            }
                            if (!magicChecked) {
                                byte[] hb = headProbe.toByteArray();
                                String fmt = inspectMagicBytesFormat(hb, hb.length);
                                if (fmt == null) {
                                    throw new IOException("Пустой или повреждённый аудиофайл");
                                }
                                finalExt = fmt;
                            }
                            break;
                        }
                    } else {
                        if (media.initMapUrl != null) {
                            byte[] initRaw = fetchBytesSafe(
                                    media.initMapUrl, 512 * 1024, null,
                                    DEFAULT_CONNECT_TIMEOUT_MS, DEFAULT_READ_TIMEOUT_MS
                            );
                            String fmt = inspectMagicBytesFormat(initRaw, initRaw.length);
                            if (fmt == null) {
                                throw new IOException("Заголовок SoundCloud не прошёл проверку сигнатуры");
                            }
                            // Do NOT pre-patch elst/tkhd duration on download: remuxFragmentedMp4ToStandardM4a
                            // computes the exact sample-accurate duration from all segments without truncating tails!
                            fos.write(initRaw);
                            totalDownloaded += initRaw.length;
                        }

                        int totalSegs = media.segmentUrls.size();
                        long lastEmitMs = 0L;
                        for (int i = 0; i < totalSegs; i++) {
                            if (cancelFlag.get()) throw new InterruptedException();
                            HttpsURLConnection segConn = openSafeHttpsConnection(
                                    media.segmentUrls.get(i), null, null, false,
                                    DEFAULT_CONNECT_TIMEOUT_MS, DEFAULT_READ_TIMEOUT_MS
                            );
                            ByteArrayOutputStream segBos = new ByteArrayOutputStream(160 * 1024);
                            try (InputStream sin = segConn.getInputStream()) {
                                byte[] buf = new byte[16384];
                                int n;
                                long segRead = 0L;
                                long segLen = Math.max(1L, segConn.getContentLengthLong());
                                while ((n = sin.read(buf)) != -1) {
                                    if (cancelFlag.get()) throw new InterruptedException();
                                    segBos.write(buf, 0, n);
                                    segRead += n;
                                    long curBytes = totalDownloaded + segRead;
                                    long now = System.currentTimeMillis();
                                    if (now - lastEmitMs >= 100L) {
                                        lastEmitMs = now;
                                        double segFrac = Math.min(0.99, (double) segRead / (double) segLen);
                                        int pct = (int) Math.min(99L, Math.round(((i + segFrac) * 100.0) / totalSegs));
                                        long dynTotal = pct > 5 ? (curBytes * 100L) / pct : estTotal;
                                        long elapsedMs = Math.max(1L, (System.nanoTime() - startNs) / 1_000_000L);
                                        long bps = (curBytes * 1000L) / elapsedMs;
                                        emitProgress(taskId, platformName, "downloading",
                                                "Загрузка с " + platformName + " • сегмент " + (i + 1) + "/" + totalSegs,
                                                pct, curBytes, dynTotal, bps, null);
                                    }
                                }
                            } finally {
                                segConn.disconnect();
                            }

                            byte[] segData = segBos.toByteArray();
                            if (i == 0 && media.initMapUrl == null) {
                                String fmt = inspectMagicBytesFormat(segData, segData.length);
                                if (fmt == null) {
                                    throw new IOException("Сегмент не прошёл проверку аудио-сигнатуры");
                                }
                                finalExt = fmt;
                            }
                            int off = isMp4 ? findMoofStartOffset(segData) : 0;
                            int writeLen = segData.length - off;
                            fos.write(segData, off, writeLen);
                            totalDownloaded += writeLen;
                        }
                    }
                    fos.flush();
                }

                // Use resolved Bandcamp duration if available
                // Use resolved Bandcamp duration & page cover art if search item omitted them
                long resolvedDurationMs = durationHintMs;
                String effectiveArtUrl = artRemoteUrl;
                if ("bandcamp_page".equalsIgnoreCase(proto)) {
                    CachedBandcampStream cbs = bandcampStreamCache.get(transcodingUrl);
                    if (cbs != null) {
                        if (resolvedDurationMs <= 0 && cbs.durationMs > 0) {
                            resolvedDurationMs = cbs.durationMs;
                        }
                        if ((effectiveArtUrl == null || effectiveArtUrl.isEmpty()) && !cbs.artUrl.isEmpty()) {
                            effectiveArtUrl = cbs.artUrl;
                        }
                    }
                }

                String artReferer = (trackAuth != null && trackAuth.startsWith("https://"))
                        ? trackAuth
                        : media.referer;
                SavedArtwork savedArt = saveAndDecodeRemoteArtwork(effectiveArtUrl, artReferer);

                // Fetch lyrics: first from the source platform itself (Bandcamp / YT Music / Hitmotop),
                // and upgrade/fallback to synced LRC databases (LRCLIB / NetEase / Lyrics.ovh)
                ResolvedLyrics autoLyrics = fetchAutoLyricsOnDownload(
                        proto,
                        transcodingUrl,
                        trackAuth,
                        platformName,
                        title,
                        artist,
                        album,
                        resolvedDurationMs
                );
                String lyricsToEmbed = (autoLyrics != null && !autoLyrics.text.isEmpty()) ? autoLyrics.text : null;

                // Convert fragmented fMP4 streams (SoundCloud HLS fMP4 / YT Music DASH itag=140)
                // into standard non-fragmented M4A with full stts/stsc/stsz/stco tables BEFORE tagging,
                // guaranteeing 100% instant forward/backward seeking without rewinding to 0:00.
                if (("m4a".equalsIgnoreCase(finalExt) || "mp4".equalsIgnoreCase(finalExt))
                        && isFragmentedMp4File(tempFile)) {
                    File remuxedTemp = remuxFragmentedMp4ToStandardM4a(tempFile);
                    if (remuxedTemp != null && remuxedTemp != tempFile && remuxedTemp.exists() && remuxedTemp.length() > 0) {
                        //noinspection ResultOfMethodCallIgnored
                        tempFile.delete();
                        tempFile = remuxedTemp;
                        totalDownloaded = tempFile.length();
                    }
                }

                // Embed cover art + metadata tags + lyrics directly into the audio file (.mp3 ID3v2 / .m4a ilst / .flac Vorbis)
                long preTagLen = tempFile.length();
                boolean embeddedCoverOk = false;
                File taggedTemp = embedArtworkAndTagsIntoAudioFile(
                        tempFile, finalExt, title, artist, album, savedArt, lyricsToEmbed
                );
                if (taggedTemp != null && taggedTemp != tempFile && taggedTemp.exists() && taggedTemp.length() > 0) {
                    embeddedCoverOk = (savedArt != null && savedArt.jpegBytes != null && taggedTemp.length() > preTagLen);
                    //noinspection ResultOfMethodCallIgnored
                    tempFile.delete();
                    tempFile = taggedTemp;
                    totalDownloaded = tempFile.length();
                }

                String safeBaseName = sanitizeFileName(artist + " - " + title);
                String finalFileName = safeBaseName + "." + finalExt;
                String finalMime = mimeForExt(finalExt);
                Uri savedUri = persistDownloadedAudioFile(tempFile, finalFileName, finalMime, "Sonora Downloads");
                //noinspection ResultOfMethodCallIgnored
                tempFile.delete();
                tempFile = null;

                TrackItem item = MediaScanner.inspectUri(appContext, savedUri, "Скачанные треки");
                if (item == null) {
                    item = new TrackItem();
                    item.id = "dl_" + Math.abs(savedUri.toString().hashCode());
                    item.uri = savedUri.toString();
                    item.fileName = finalFileName;
                    item.folder = "Скачанные треки";
                    item.sizeBytes = totalDownloaded;
                    item.dateAdded = System.currentTimeMillis() / 1000L;
                }
                item.title = title;
                item.artist = artist;
                item.album = album;
                item.folder = "Скачанные треки";
                if (item.durationMs <= 0 && resolvedDurationMs > 0) {
                    item.durationMs = resolvedDurationMs;
                }
                if (autoLyrics != null && !autoLyrics.text.isEmpty()) {
                    item.lyrics = autoLyrics.text;
                    item.lyricsSource = autoLyrics.source;
                }
                if (savedArt != null && savedArt.jpegBytes != null && savedArt.jpegBytes.length > 0) {
                    boolean readableFromContainer = embeddedCoverOk
                            && MediaScanner.hasDirectEmbeddedCover(appContext, savedUri.toString(), item.albumId);
                    if (readableFromContainer) {
                        MediaScanner.putCoverArtCache(savedUri.toString(), item.albumId, savedArt.jpegBytes);
                        item.artUrl = MediaScanner.buildArtUrl(savedUri.toString(), item.albumId);
                    } else {
                        String fallbackCovUrl = writeFallbackCoverFile(savedArt.jpegBytes, "dl_cov_");
                        if (fallbackCovUrl != null && !fallbackCovUrl.isEmpty()) {
                            item.artUrl = fallbackCovUrl;
                        }
                    }
                }

                emitProgress(
                        taskId,
                        platformName,
                        "completed",
                        "Сохранено в «Скачанные треки» • " + platformName + " (" + finalExt.toUpperCase(Locale.US) + ")",
                        100,
                        totalDownloaded,
                        totalDownloaded,
                        0L,
                        item.toJson()
                );
            } catch (InterruptedException ie) {
                if (tempFile != null) tempFile.delete();
                emitProgress(taskId, platformName, "cancelled", "Загрузка отменена", 0, 0L, -1L, 0L, null);
            } catch (Exception e) {
                if (tempFile != null) tempFile.delete();
                emitProgress(taskId, platformName, "error", "Ошибка скачивания: " + e.getMessage(), 0, 0L, -1L, 0L, null);
            } finally {
                cancelTokens.remove(taskId);
            }
        });
    }

    /**
     * Downloads remote cover artwork (JPEG, PNG, WebP, GIF, BMP), decodes & scales up to 720x720,
     * saves a permanent JPEG under files/covers/ for Sonora's UI + lockscreen, and returns raw JPEG bytes
     * for embedding into the downloaded audio file itself.
     */
    private SavedArtwork saveAndDecodeRemoteArtwork(String artUrl, String referer) {
        if (artUrl == null || !artUrl.startsWith("https://")) return null;
        HttpsURLConnection conn = null;
        try {
            conn = openSafeHttpsConnection(artUrl, null, referer, true, 7000, 10000);
            if (conn.getResponseCode() < 200 || conn.getResponseCode() >= 300) return null;
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            try (InputStream in = conn.getInputStream()) {
                byte[] buf = new byte[8192];
                int n;
                int total = 0;
                while ((n = in.read(buf)) != -1) {
                    total += n;
                    if (total > 6 * 1024 * 1024) return null;
                    bos.write(buf, 0, n);
                }
            }
            byte[] rawImg = bos.toByteArray();
            if (rawImg.length < 16) return null;

            Bitmap decoded = BitmapFactory.decodeByteArray(rawImg, 0, rawImg.length);
            if (decoded == null || decoded.getWidth() <= 0 || decoded.getHeight() <= 0) {
                return null;
            }

            final int maxDim = 720;
            Bitmap work = decoded;
            if (decoded.getWidth() > maxDim || decoded.getHeight() > maxDim) {
                float scale = Math.min((float) maxDim / decoded.getWidth(), (float) maxDim / decoded.getHeight());
                int nw = Math.max(1, Math.round(decoded.getWidth() * scale));
                int nh = Math.max(1, Math.round(decoded.getHeight() * scale));
                work = Bitmap.createScaledBitmap(decoded, nw, nh, true);
            }

            ByteArrayOutputStream jpegBos = new ByteArrayOutputStream(96 * 1024);
            work.compress(Bitmap.CompressFormat.JPEG, 90, jpegBos);
            byte[] jpegBytes = jpegBos.toByteArray();
            int finalW = work.getWidth();
            int finalH = work.getHeight();
            if (work != decoded) {
                work.recycle();
            }
            decoded.recycle();
            if (jpegBytes.length < 32) return null;

            // Keep cover strictly in RAM for container embedding (0 bytes written to private app files/covers/)
            return new SavedArtwork(
                    null,
                    jpegBytes,
                    finalW,
                    finalH
            );
        } catch (Throwable t) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private String writeFallbackCoverFile(byte[] jpegBytes, String prefix) {
        return writeFallbackCoverFileNamed(jpegBytes, prefix + System.currentTimeMillis() + "_"
                + (int) (Math.random() * 9000 + 1000) + ".jpg");
    }

    private String writeFallbackCoverFileNamed(byte[] jpegBytes, String exactFileName) {
        if (jpegBytes == null || jpegBytes.length < 32) return null;
        try {
            byte[] compactBytes = compressCompactCoverJpeg(jpegBytes, 480, 82);
            if (compactBytes == null || compactBytes.length < 32) {
                compactBytes = jpegBytes;
            }
            File coversDir = new File(appContext.getFilesDir(), "covers");
            if (!coversDir.exists()) {
                //noinspection ResultOfMethodCallIgnored
                coversDir.mkdirs();
            }
            File out = new File(coversDir, exactFileName);
            try (FileOutputStream fos = new FileOutputStream(out)) {
                fos.write(compactBytes);
                fos.flush();
            }
            return "https://appassets.sonora.local/custom_art/" + exactFileName;
        } catch (Throwable t) {
            return null;
        }
    }

    private byte[] compressCompactCoverJpeg(byte[] srcBytes, int maxSide, int quality) {
        try {
            Bitmap decoded = BitmapFactory.decodeByteArray(srcBytes, 0, srcBytes.length);
            if (decoded == null || decoded.getWidth() <= 0 || decoded.getHeight() <= 0) return srcBytes;
            Bitmap work = decoded;
            int w = decoded.getWidth();
            int h = decoded.getHeight();
            if (Math.abs(w - h) > 4) {
                int side = Math.min(w, h);
                work = Bitmap.createBitmap(decoded, (w - side) / 2, (h - side) / 2, side, side);
            }
            if (work.getWidth() > maxSide || work.getHeight() > maxSide) {
                Bitmap scaled = Bitmap.createScaledBitmap(work, maxSide, maxSide, true);
                if (work != decoded) work.recycle();
                work = scaled;
            }
            ByteArrayOutputStream bos = new ByteArrayOutputStream(40 * 1024);
            work.compress(Bitmap.CompressFormat.JPEG, quality, bos);
            if (work != decoded) work.recycle();
            decoded.recycle();
            byte[] out = bos.toByteArray();
            return (out.length >= 32 && out.length < srcBytes.length) ? out : (out.length >= 32 ? out : srcBytes);
        } catch (Throwable ignored) {
            return srcBytes;
        }
    }

    private File embedArtworkAndTagsIntoAudioFile(
            File sourceAudio,
            String ext,
            String title,
            String artist,
            String album,
            SavedArtwork art
    ) {
        return embedArtworkAndTagsIntoAudioFile(sourceAudio, ext, title, artist, album, art, null);
    }

    private File embedArtworkAndTagsIntoAudioFile(
            File sourceAudio,
            String ext,
            String title,
            String artist,
            String album,
            SavedArtwork art,
            String lyrics
    ) {
        if (sourceAudio == null || !sourceAudio.exists()) return sourceAudio;
        try {
            if ("mp3".equalsIgnoreCase(ext)) {
                return embedId3v23TagsAndCover(sourceAudio, title, artist, album, art, lyrics);
            }
            if ("m4a".equalsIgnoreCase(ext) || "mp4".equalsIgnoreCase(ext)) {
                return embedM4aTagsAndCover(sourceAudio, title, artist, album, art, lyrics);
            }
            if ("flac".equalsIgnoreCase(ext)) {
                return embedFlacPictureBlock(sourceAudio, title, artist, album, art, lyrics);
            }
            if ("ogg".equalsIgnoreCase(ext) || "opus".equalsIgnoreCase(ext) || "oga".equalsIgnoreCase(ext)) {
                return embedOggOrOpusTagsAndCover(sourceAudio, title, artist, album, art, lyrics);
            }
            if ("wav".equalsIgnoreCase(ext)) {
                return embedWavId3TagsAndCover(sourceAudio, title, artist, album, art, lyrics);
            }
        } catch (Throwable ignored) {}
        return sourceAudio;
    }

    /**
     * Saves a locally extracted audio file (from VideoAudioExtractor) with square cover artwork
     * (saved both to Sonora's /custom_art/ store and embedded inside the .m4a/.mp3 container)
     * and registers it in Android MediaStore ("Из видео").
     */
    public TrackItem finalizeLocalExtractedAudio(
            File rawAudioFile,
            String ext,
            String title,
            String artist,
            String album,
            String coverDataUrl,
            long durationMsHint
    ) throws IOException {
        if (rawAudioFile == null || !rawAudioFile.exists() || rawAudioFile.length() < 64) {
            throw new IOException("Извлечённый аудиофайл пуст или повреждён");
        }
        String cleanTitle = (title != null && !title.trim().isEmpty()) ? title.trim() : "Аудио из видео";
        String cleanArtist = (artist != null && !artist.trim().isEmpty()) ? artist.trim() : "Неизвестный исполнитель";
        String cleanAlbum = (album != null && !album.trim().isEmpty()) ? album.trim() : "Из видео";
        String cleanExt = (ext != null && !ext.trim().isEmpty()) ? ext.trim().toLowerCase(Locale.US) : "m4a";

        SavedArtwork savedArt = saveAndDecodeBase64CoverArtwork(coverDataUrl);

        File workFile = rawAudioFile;
        File taggedTemp = null;
        long preTagLen = rawAudioFile.length();
        boolean embeddedCoverOk = false;
        try {
            taggedTemp = embedArtworkAndTagsIntoAudioFile(workFile, cleanExt, cleanTitle, cleanArtist, cleanAlbum, savedArt);
            if (taggedTemp != null && taggedTemp != workFile && taggedTemp.exists() && taggedTemp.length() > 0) {
                embeddedCoverOk = (savedArt != null && savedArt.jpegBytes != null && taggedTemp.length() > preTagLen);
                //noinspection ResultOfMethodCallIgnored
                workFile.delete();
                workFile = taggedTemp;
            }

            long finalBytes = workFile.length();
            String safeBaseName = sanitizeFileName(cleanArtist + " - " + cleanTitle);
            String finalFileName = safeBaseName + "." + cleanExt;
            String finalMime = mimeForExt(cleanExt);
            Uri savedUri = persistDownloadedAudioFile(workFile, finalFileName, finalMime, "Из видео");

            TrackItem item = MediaScanner.inspectUri(appContext, savedUri, "Из видео");
            if (item == null) {
                item = new TrackItem();
                item.id = "ve_" + Math.abs(savedUri.toString().hashCode());
                item.uri = savedUri.toString();
                item.fileName = finalFileName;
                item.folder = "Из видео";
                item.sizeBytes = finalBytes;
                item.dateAdded = System.currentTimeMillis() / 1000L;
            }
            item.title = cleanTitle;
            item.artist = cleanArtist;
            item.album = cleanAlbum;
            item.folder = "Из видео";
            if (item.durationMs <= 0 && durationMsHint > 0) {
                item.durationMs = durationMsHint;
            }
            if (savedArt != null && savedArt.jpegBytes != null && savedArt.jpegBytes.length > 0) {
                boolean readableFromContainer = embeddedCoverOk
                        && MediaScanner.hasDirectEmbeddedCover(appContext, savedUri.toString(), item.albumId);
                if (readableFromContainer) {
                    MediaScanner.putCoverArtCache(savedUri.toString(), item.albumId, savedArt.jpegBytes);
                    item.artUrl = MediaScanner.buildArtUrl(savedUri.toString(), item.albumId);
                } else {
                    String fallbackCovUrl = writeFallbackCoverFile(savedArt.jpegBytes, "ve_cov_");
                    if (fallbackCovUrl != null && !fallbackCovUrl.isEmpty()) {
                        item.artUrl = fallbackCovUrl;
                    }
                }
            }
            return item;
        } finally {
            if (taggedTemp != null && taggedTemp.exists()) {
                //noinspection ResultOfMethodCallIgnored
                taggedTemp.delete();
            }
            if (rawAudioFile.exists()) {
                //noinspection ResultOfMethodCallIgnored
                rawAudioFile.delete();
            }
            if (workFile != null && workFile.exists()) {
                //noinspection ResultOfMethodCallIgnored
                workFile.delete();
            }
        }
    }

    private SavedArtwork saveAndDecodeBase64CoverArtwork(String dataUrl) {
        if (dataUrl == null || !dataUrl.startsWith("data:image/")) return null;
        int comma = dataUrl.indexOf(',');
        if (comma <= 0 || comma + 1 >= dataUrl.length()) return null;
        try {
            byte[] rawBytes = Base64.decode(dataUrl.substring(comma + 1), Base64.DEFAULT);
            if (rawBytes == null || rawBytes.length < 16) return null;
            Bitmap decoded = BitmapFactory.decodeByteArray(rawBytes, 0, rawBytes.length);
            if (decoded == null || decoded.getWidth() <= 0 || decoded.getHeight() <= 0) return null;

            Bitmap square = decoded;
            int w = decoded.getWidth();
            int h = decoded.getHeight();
            if (Math.abs(w - h) > 2) {
                int side = Math.min(w, h);
                int x = (w - side) / 2;
                int y = (h - side) / 2;
                square = Bitmap.createBitmap(decoded, x, y, side, side);
            }
            final int targetSide = 600;
            Bitmap scaled = square;
            if (square.getWidth() > targetSide) {
                scaled = Bitmap.createScaledBitmap(square, targetSide, targetSide, true);
            }

            ByteArrayOutputStream jpegBos = new ByteArrayOutputStream(96 * 1024);
            scaled.compress(Bitmap.CompressFormat.JPEG, 90, jpegBos);
            byte[] jpegBytes = jpegBos.toByteArray();
            int fw = scaled.getWidth();
            int fh = scaled.getHeight();
            if (scaled != square) scaled.recycle();
            if (square != decoded) square.recycle();
            decoded.recycle();
            if (jpegBytes.length < 32) return null;

            // Keep cover strictly in memory for container embedding — zero private files/covers/ bloat!
            return new SavedArtwork(
                    null,
                    jpegBytes,
                    fw,
                    fh
            );
        } catch (Throwable t) {
            return null;
        }
    }

    public static boolean isFragmentedMp4File(File file) {
        if (file == null || !file.exists() || file.length() < 32L) return false;
        try (FileInputStream fis = new FileInputStream(file)) {
            return isFragmentedMp4Descriptor(fis.getFD());
        } catch (Throwable t) {
            return false;
        }
    }

    public static boolean isFragmentedMp4Descriptor(FileDescriptor fd) {
        if (fd == null || !fd.valid()) return false;
        try {
            FileChannel ch = new FileInputStream(fd).getChannel();
            long fileLen = ch.size();
            if (fileLen < 32L) return false;

            ByteBuffer hdr = ByteBuffer.allocate(16);
            long pos = 0L;
            int boxesChecked = 0;
            while (pos + 8L <= fileLen && boxesChecked < 32) {
                boxesChecked++;
                hdr.clear();
                hdr.limit(8);
                int r = ch.read(hdr, pos);
                if (r < 8) break;
                hdr.flip();
                long boxSize = hdr.getInt() & 0xFFFFFFFFL;
                byte[] typeBytes = new byte[4];
                hdr.get(typeBytes);
                String type = new String(typeBytes, StandardCharsets.ISO_8859_1);

                if (pos == 0L && !"ftyp".equals(type) && !"styp".equals(type) && !"moov".equals(type)) {
                    return false;
                }

                int hLen = 8;
                if (boxSize == 1L) {
                    if (pos + 16L > fileLen) break;
                    hdr.clear();
                    hdr.limit(8);
                    if (ch.read(hdr, pos + 8L) < 8) break;
                    hdr.flip();
                    boxSize = hdr.getLong();
                    hLen = 16;
                } else if (boxSize == 0L) {
                    boxSize = fileLen - pos;
                }
                if (boxSize < hLen || pos + boxSize > fileLen) break;

                if ("moof".equals(type)) {
                    return true;
                }
                if ("moov".equals(type)) {
                    long sub = pos + hLen;
                    long moovEnd = pos + boxSize;
                    int subCount = 0;
                    while (sub + 8L <= moovEnd && subCount < 32) {
                        subCount++;
                        hdr.clear();
                        hdr.limit(8);
                        if (ch.read(hdr, sub) < 8) break;
                        hdr.flip();
                        long subSize = hdr.getInt() & 0xFFFFFFFFL;
                        hdr.get(typeBytes);
                        String subType = new String(typeBytes, StandardCharsets.ISO_8859_1);
                        int subHdr = 8;
                        if (subSize == 1L) {
                            if (sub + 16L > moovEnd) break;
                            hdr.clear();
                            hdr.limit(8);
                            if (ch.read(hdr, sub + 8L) < 8) break;
                            hdr.flip();
                            subSize = hdr.getLong();
                            subHdr = 16;
                        } else if (subSize == 0L) {
                            subSize = moovEnd - sub;
                        }
                        if (subSize < subHdr || sub + subSize > moovEnd) break;
                        if ("mvex".equals(subType)) {
                            return true;
                        }
                        sub += subSize;
                    }
                }
                pos += boxSize;
            }
            return false;
        } catch (Throwable t) {
            return false;
        }
    }

    public static File remuxFragmentedMp4ToStandardM4a(File srcFile) {
        if (srcFile == null || !srcFile.exists() || srcFile.length() < 64L) return srcFile;
        File outFile = new File(srcFile.getParentFile(), srcFile.getName() + ".seekable.m4a");
        if (outFile.exists()) {
            //noinspection ResultOfMethodCallIgnored
            outFile.delete();
        }
        try (FileInputStream fis = new FileInputStream(srcFile)) {
            if (remuxDescriptorToSeekableM4a(fis.getFD(), outFile)
                    && outFile.exists()
                    && outFile.length() > Math.max(512L, srcFile.length() / 5L)) {
                return outFile;
            }
        } catch (Throwable ignored) {}
        if (outFile.exists()) {
            //noinspection ResultOfMethodCallIgnored
            outFile.delete();
        }
        return srcFile;
    }

    public static boolean remuxDescriptorToSeekableM4a(FileDescriptor fd, File outFile) {
        if (fd == null || !fd.valid() || outFile == null) return false;
        if (outFile.exists()) {
            //noinspection ResultOfMethodCallIgnored
            outFile.delete();
        }
        MediaExtractor extractor = new MediaExtractor();
        MediaMuxer muxer = null;
        boolean muxerStarted = false;
        int sampleCount = 0;
        try {
            try {
                new FileInputStream(fd).getChannel().position(0L);
            } catch (Throwable ignored) {}

            extractor.setDataSource(fd);
            int trackCount = extractor.getTrackCount();
            int audioTrackIdx = -1;
            MediaFormat fmt = null;
            for (int i = 0; i < trackCount; i++) {
                MediaFormat candidate = extractor.getTrackFormat(i);
                String mime = candidate != null ? candidate.getString(MediaFormat.KEY_MIME) : null;
                if (mime != null && mime.startsWith("audio/")) {
                    audioTrackIdx = i;
                    fmt = candidate;
                    break;
                }
            }
            if (audioTrackIdx < 0 || fmt == null) return false;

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

            while (true) {
                info.offset = 0;
                info.size = extractor.readSampleData(buf, 0);
                if (info.size < 0) break;

                long sampleTime = extractor.getSampleTime();
                if (sampleTime < 0L) sampleTime = 0L;
                if (sampleCount > 0 && sampleTime <= lastPtsUs) {
                    sampleTime = lastPtsUs + 1L;
                }
                lastPtsUs = sampleTime;
                info.presentationTimeUs = sampleTime;
                info.flags = MediaCodec.BUFFER_FLAG_KEY_FRAME;

                muxer.writeSampleData(dstTrack, buf, info);
                sampleCount++;
                extractor.advance();
            }
            muxer.stop();
            muxerStarted = false;
            return sampleCount > 4 && outFile.exists() && outFile.length() > 512L;
        } catch (Throwable t) {
            return false;
        } finally {
            if (muxer != null) {
                if (muxerStarted) {
                    try { muxer.stop(); } catch (Throwable ignored) {}
                }
                try { muxer.release(); } catch (Throwable ignored) {}
            }
            try { extractor.release(); } catch (Throwable ignored) {}
            if (sampleCount <= 4 && outFile.exists()) {
                //noinspection ResultOfMethodCallIgnored
                outFile.delete();
            }
        }
    }

    private File embedM4aTagsAndCover(
            File sourceM4a,
            String title,
            String artist,
            String album,
            SavedArtwork art,
            String lyrics
    ) throws IOException {
        long fileLen = sourceM4a.length();
        if (fileLen < 32) return sourceM4a;

        long moovOffset = -1L;
        long moovSize = -1L;
        int moovHdrLen = 8;
        boolean hasMdatAfterMoov = false;

        try (RandomAccessFile raf = new RandomAccessFile(sourceM4a, "r")) {
            long pos = 0L;
            byte[] hdr = new byte[16];
            while (pos + 8 <= fileLen) {
                raf.seek(pos);
                int r = raf.read(hdr, 0, 8);
                if (r < 8) break;
                long boxSize = ((hdr[0] & 0xFFL) << 24)
                        | ((hdr[1] & 0xFFL) << 16)
                        | ((hdr[2] & 0xFFL) << 8)
                        | (hdr[3] & 0xFFL);
                String type = new String(hdr, 4, 4, StandardCharsets.ISO_8859_1);
                int hLen = 8;
                if (boxSize == 1L) {
                    if (pos + 16 > fileLen) break;
                    raf.readFully(hdr, 8, 8);
                    boxSize = ByteBuffer.wrap(hdr, 8, 8).getLong();
                    hLen = 16;
                } else if (boxSize == 0L) {
                    boxSize = fileLen - pos;
                }
                if (boxSize < hLen || pos + boxSize > fileLen) break;

                if ("moov".equals(type) && moovOffset < 0L) {
                    moovOffset = pos;
                    moovSize = boxSize;
                    moovHdrLen = hLen;
                } else if ("mdat".equals(type) && moovOffset >= 0L && pos > moovOffset) {
                    hasMdatAfterMoov = true;
                }
                pos += boxSize;
            }

            if (moovOffset < 0L || moovSize <= moovHdrLen || moovSize > 16 * 1024 * 1024L) {
                return sourceM4a;
            }

            int bodyLen = (int) (moovSize - moovHdrLen);
            byte[] moovBody = new byte[bodyLen];
            raf.seek(moovOffset + moovHdrLen);
            raf.readFully(moovBody);

            byte[] udtaBox = buildM4aUdtaBox(title, artist, album, art, lyrics);
            boolean hadExistingUdta = false;

            ByteArrayOutputStream newBodyOut = new ByteArrayOutputStream(bodyLen + udtaBox.length);
            int p = 0;
            while (p + 8 <= bodyLen) {
                long cSize = ((moovBody[p] & 0xFFL) << 24)
                        | ((moovBody[p + 1] & 0xFFL) << 16)
                        | ((moovBody[p + 2] & 0xFFL) << 8)
                        | (moovBody[p + 3] & 0xFFL);
                String cType = new String(moovBody, p + 4, 4, StandardCharsets.ISO_8859_1);
                if (cSize == 0L) cSize = bodyLen - p;
                if (cSize < 8 || p + cSize > bodyLen) {
                    // Copy remainder untouched if unknown tail encountered
                    newBodyOut.write(moovBody, p, bodyLen - p);
                    break;
                }
                if ("udta".equals(cType)) {
                    hadExistingUdta = true;
                } else {
                    newBodyOut.write(moovBody, p, (int) cSize);
                }
                p += (int) cSize;
            }
            if (udtaBox.length == 0 && !hadExistingUdta) return sourceM4a;
            if (udtaBox.length > 0) {
                newBodyOut.write(udtaBox);
            }

            byte[] newMoovBody = newBodyOut.toByteArray();
            int newMoovTotal = 8 + newMoovBody.length;
            long delta = (long) newMoovTotal - moovSize;

            if (hasMdatAfterMoov && delta != 0L) {
                shiftM4aChunkOffsetsInPlace(newMoovBody, 0, newMoovBody.length, delta);
            }

            ByteBuffer moovHdrBuf = ByteBuffer.allocate(8);
            moovHdrBuf.putInt(newMoovTotal);
            moovHdrBuf.put("moov".getBytes(StandardCharsets.US_ASCII));

            File outM4a = new File(sourceM4a.getParentFile(), sourceM4a.getName() + ".tagged");
            try (FileOutputStream fos = new FileOutputStream(outM4a)) {
                copyRafRange(raf, 0L, moovOffset, fos);
                fos.write(moovHdrBuf.array());
                fos.write(newMoovBody);
                long afterMoov = moovOffset + moovSize;
                if (afterMoov < fileLen) {
                    copyRafRange(raf, afterMoov, fileLen - afterMoov, fos);
                }
                fos.flush();
            }
            return outM4a;
        }
    }

    private static void copyRafRange(RandomAccessFile raf, long start, long count, OutputStream out) throws IOException {
        if (count <= 0L) return;
        raf.seek(start);
        byte[] buf = new byte[16384];
        long rem = count;
        while (rem > 0L) {
            int n = raf.read(buf, 0, (int) Math.min(buf.length, rem));
            if (n <= 0) break;
            out.write(buf, 0, n);
            rem -= n;
        }
    }

    private static void shiftM4aChunkOffsetsInPlace(byte[] buf, int start, int end, long delta) {
        int pos = start;
        while (pos + 8 <= end) {
            long sz = ((buf[pos] & 0xFFL) << 24)
                    | ((buf[pos + 1] & 0xFFL) << 16)
                    | ((buf[pos + 2] & 0xFFL) << 8)
                    | (buf[pos + 3] & 0xFFL);
            if (sz == 0L) sz = end - pos;
            if (sz < 8 || pos + sz > end) break;
            String type = new String(buf, pos + 4, 4, StandardCharsets.ISO_8859_1);
            int boxEnd = pos + (int) sz;

            if ("trak".equals(type) || "mdia".equals(type) || "minf".equals(type) || "stbl".equals(type)) {
                shiftM4aChunkOffsetsInPlace(buf, pos + 8, boxEnd, delta);
            } else if ("stco".equals(type) && pos + 16 <= boxEnd) {
                int count = ByteBuffer.wrap(buf, pos + 12, 4).getInt();
                int offPos = pos + 16;
                for (int i = 0; i < count && offPos + 4 <= boxEnd; i++, offPos += 4) {
                    long cur = ((buf[offPos] & 0xFFL) << 24)
                            | ((buf[offPos + 1] & 0xFFL) << 16)
                            | ((buf[offPos + 2] & 0xFFL) << 8)
                            | (buf[offPos + 3] & 0xFFL);
                    long next = cur + delta;
                    buf[offPos] = (byte) ((next >>> 24) & 0xFF);
                    buf[offPos + 1] = (byte) ((next >>> 16) & 0xFF);
                    buf[offPos + 2] = (byte) ((next >>> 8) & 0xFF);
                    buf[offPos + 3] = (byte) (next & 0xFF);
                }
            } else if ("co64".equals(type) && pos + 16 <= boxEnd) {
                int count = ByteBuffer.wrap(buf, pos + 12, 4).getInt();
                int offPos = pos + 16;
                for (int i = 0; i < count && offPos + 8 <= boxEnd; i++, offPos += 8) {
                    long cur = ByteBuffer.wrap(buf, offPos, 8).getLong();
                    ByteBuffer.wrap(buf, offPos, 8).putLong(cur + delta);
                }
            }
            pos = boxEnd;
        }
    }

    private static byte[] buildM4aUdtaBox(
            String title,
            String artist,
            String album,
            SavedArtwork art,
            String lyrics
    ) throws IOException {
        ByteArrayOutputStream ilstChildren = new ByteArrayOutputStream();
        if (title != null && !title.trim().isEmpty()) {
            ilstChildren.write(buildM4aItunesAtom(new byte[]{(byte) 0xA9, 'n', 'a', 'm'}, 1, title.trim().getBytes(StandardCharsets.UTF_8)));
        }
        if (artist != null && !artist.trim().isEmpty()) {
            ilstChildren.write(buildM4aItunesAtom(new byte[]{(byte) 0xA9, 'A', 'R', 'T'}, 1, artist.trim().getBytes(StandardCharsets.UTF_8)));
        }
        if (album != null && !album.trim().isEmpty()) {
            ilstChildren.write(buildM4aItunesAtom(new byte[]{(byte) 0xA9, 'a', 'l', 'b'}, 1, album.trim().getBytes(StandardCharsets.UTF_8)));
        }
        if (lyrics != null && !lyrics.trim().isEmpty()) {
            ilstChildren.write(buildM4aItunesAtom(new byte[]{(byte) 0xA9, 'l', 'y', 'r'}, 1, lyrics.trim().getBytes(StandardCharsets.UTF_8)));
        }
        if (art != null && art.jpegBytes != null && art.jpegBytes.length > 0) {
            ilstChildren.write(buildM4aItunesAtom(new byte[]{'c', 'o', 'v', 'r'}, 13, art.jpegBytes));
        }
        byte[] ilstPayload = ilstChildren.toByteArray();
        if (ilstPayload.length == 0) return new byte[0];

        ByteBuffer ilstBox = ByteBuffer.allocate(8 + ilstPayload.length);
        ilstBox.putInt(8 + ilstPayload.length);
        ilstBox.put("ilst".getBytes(StandardCharsets.US_ASCII));
        ilstBox.put(ilstPayload);

        // Standard 33-byte Apple metadata handler ('mdir' / 'appl')
        ByteBuffer hdlr = ByteBuffer.allocate(33);
        hdlr.putInt(33);
        hdlr.put("hdlr".getBytes(StandardCharsets.US_ASCII));
        hdlr.putInt(0); // version/flags
        hdlr.putInt(0); // pre_defined
        hdlr.put("mdir".getBytes(StandardCharsets.US_ASCII));
        hdlr.put("appl".getBytes(StandardCharsets.US_ASCII));
        hdlr.putInt(0);
        hdlr.putInt(0);
        hdlr.put((byte) 0);

        int metaLen = 12 + 33 + ilstBox.capacity();
        ByteBuffer metaBox = ByteBuffer.allocate(metaLen);
        metaBox.putInt(metaLen);
        metaBox.put("meta".getBytes(StandardCharsets.US_ASCII));
        metaBox.putInt(0); // FullBox version/flags
        metaBox.put(hdlr.array());
        metaBox.put(ilstBox.array());

        int udtaLen = 8 + metaLen;
        ByteBuffer udtaBox = ByteBuffer.allocate(udtaLen);
        udtaBox.putInt(udtaLen);
        udtaBox.put("udta".getBytes(StandardCharsets.US_ASCII));
        udtaBox.put(metaBox.array());
        return udtaBox.array();
    }

    private static byte[] buildM4aItunesAtom(byte[] fourcc, int dataType, byte[] value) {
        int dataLen = 16 + value.length;
        int atomLen = 8 + dataLen;
        ByteBuffer buf = ByteBuffer.allocate(atomLen);
        buf.putInt(atomLen);
        buf.put(fourcc, 0, 4);
        buf.putInt(dataLen);
        buf.put("data".getBytes(StandardCharsets.US_ASCII));
        buf.putInt(dataType);
        buf.putInt(0); // locale
        buf.put(value);
        return buf.array();
    }

    private File embedId3v23TagsAndCover(
            File sourceMp3,
            String title,
            String artist,
            String album,
            SavedArtwork art,
            String lyrics
    ) throws IOException {
        long fileLen = sourceMp3.length();
        if (fileLen < 32) return sourceMp3;

        long audioOffset = 0L;
        try (RandomAccessFile raf = new RandomAccessFile(sourceMp3, "r")) {
            byte[] hdr = new byte[10];
            while (audioOffset + 10L < fileLen) {
                raf.seek(audioOffset);
                if (raf.read(hdr) != 10 || hdr[0] != 'I' || hdr[1] != 'D' || hdr[2] != '3') {
                    break;
                }
                int syncSize = ((hdr[6] & 0x7F) << 21)
                        | ((hdr[7] & 0x7F) << 14)
                        | ((hdr[8] & 0x7F) << 7)
                        | (hdr[9] & 0x7F);
                long candidate = audioOffset + 10L + syncSize + (((hdr[5] & 0x10) != 0) ? 10L : 0L);
                if (candidate <= audioOffset || candidate >= fileLen) {
                    break;
                }
                audioOffset = candidate;
            }
        }

        ByteArrayOutputStream frames = new ByteArrayOutputStream(
                (art != null && art.jpegBytes != null ? art.jpegBytes.length : 0) + 4096
        );
        writeId3v23TextFrame(frames, "TIT2", title);
        writeId3v23TextFrame(frames, "TPE1", artist);
        writeId3v23TextFrame(frames, "TALB", album);

        if (lyrics != null && !lyrics.trim().isEmpty()) {
            byte[] lyrUtf16 = lyrics.trim().getBytes(StandardCharsets.UTF_16LE);
            ByteArrayOutputStream uslt = new ByteArrayOutputStream(10 + lyrUtf16.length);
            uslt.write(0x01); // UTF-16 with BOM
            uslt.write(new byte[]{'x', 'x', 'x'}); // language
            uslt.write(new byte[]{(byte) 0xFF, (byte) 0xFE, 0x00, 0x00}); // empty content descriptor (UTF-16 BOM + null)
            uslt.write(new byte[]{(byte) 0xFF, (byte) 0xFE}); // lyrics text BOM
            uslt.write(lyrUtf16);
            writeId3v23RawFrame(frames, "USLT", uslt.toByteArray());
        }

        if (art != null && art.jpegBytes != null && art.jpegBytes.length > 0) {
            ByteArrayOutputStream apic = new ByteArrayOutputStream(art.jpegBytes.length + 32);
            apic.write(0x00); // ISO-8859-1 encoding for mime/desc
            apic.write("image/jpeg".getBytes(StandardCharsets.US_ASCII));
            apic.write(0x00); // mime null terminator
            apic.write(0x03); // Picture type: Cover (front)
            apic.write(0x00); // empty description null terminator
            apic.write(art.jpegBytes);
            writeId3v23RawFrame(frames, "APIC", apic.toByteArray());
        }

        byte[] framesBytes = frames.toByteArray();
        if (framesBytes.length == 0 && audioOffset <= 0L) return sourceMp3;

        File outMp3 = new File(sourceMp3.getParentFile(), sourceMp3.getName() + ".tagged");
        try (FileOutputStream fos = new FileOutputStream(outMp3);
             RandomAccessFile raf = new RandomAccessFile(sourceMp3, "r")) {
            if (framesBytes.length > 0) {
                int sz = framesBytes.length;
                byte[] id3Header = new byte[]{
                        'I', 'D', '3',
                        0x03, 0x00, // ID3v2.3.0
                        0x00,       // flags
                        (byte) ((sz >> 21) & 0x7F),
                        (byte) ((sz >> 14) & 0x7F),
                        (byte) ((sz >> 7) & 0x7F),
                        (byte) (sz & 0x7F)
                };
                fos.write(id3Header);
                fos.write(framesBytes);
            }

            raf.seek(audioOffset);
            byte[] buf = new byte[16384];
            int n;
            while ((n = raf.read(buf)) != -1) {
                fos.write(buf, 0, n);
            }
            fos.flush();
        }
        return outMp3;
    }

    private static void writeId3v23TextFrame(ByteArrayOutputStream out, String id4, String value) throws IOException {
        if (value == null || value.trim().isEmpty()) return;
        byte[] utf16le = value.trim().getBytes(StandardCharsets.UTF_16LE);
        ByteArrayOutputStream payload = new ByteArrayOutputStream(3 + utf16le.length);
        payload.write(0x01); // UTF-16 with BOM
        payload.write(0xFF);
        payload.write(0xFE);
        payload.write(utf16le);
        writeId3v23RawFrame(out, id4, payload.toByteArray());
    }

    private static void writeId3v23RawFrame(ByteArrayOutputStream out, String id4, byte[] payload) throws IOException {
        byte[] idBytes = id4.getBytes(StandardCharsets.US_ASCII);
        out.write(idBytes, 0, 4);
        int len = payload.length;
        out.write((len >>> 24) & 0xFF);
        out.write((len >>> 16) & 0xFF);
        out.write((len >>> 8) & 0xFF);
        out.write(len & 0xFF);
        out.write(0x00);
        out.write(0x00);
        out.write(payload);
    }

    private File embedFlacPictureBlock(
            File sourceFlac,
            String title,
            String artist,
            String album,
            SavedArtwork art,
            String lyrics
    ) throws IOException {
        boolean hasArt = art != null && art.jpegBytes != null && art.jpegBytes.length > 0 && art.jpegBytes.length <= 15 * 1024 * 1024;
        boolean hasText = (title != null && !title.trim().isEmpty())
                || (artist != null && !artist.trim().isEmpty())
                || (album != null && !album.trim().isEmpty())
                || (lyrics != null && !lyrics.trim().isEmpty());

        try (RandomAccessFile raf = new RandomAccessFile(sourceFlac, "r")) {
            long fileLen = raf.length();
            if (fileLen < 42L) return sourceFlac;
            byte[] magic = new byte[4];
            raf.readFully(magic);
            if (magic[0] != 'f' || magic[1] != 'L' || magic[2] != 'a' || magic[3] != 'C') {
                return sourceFlac;
            }

            List<byte[]> keptBlocks = new ArrayList<>();
            long pos = 4L;
            boolean sawLast = false;
            int guard = 0;
            while (pos + 4L <= fileLen && guard++ < 128) {
                raf.seek(pos);
                byte[] bh = new byte[4];
                raf.readFully(bh);
                boolean isLast = (bh[0] & 0x80) != 0;
                int bType = bh[0] & 0x7F;
                int bLen = ((bh[1] & 0xFF) << 16) | ((bh[2] & 0xFF) << 8) | (bh[3] & 0xFF);
                pos += 4L;
                if (bLen < 0 || pos + bLen > fileLen || bLen > 16 * 1024 * 1024) {
                    return sourceFlac;
                }
                if (bType == 0 || bType == 2 || bType == 3 || bType == 5) {
                    byte[] full = new byte[4 + bLen];
                    full[0] = (byte) bType;
                    full[1] = bh[1];
                    full[2] = bh[2];
                    full[3] = bh[3];
                    raf.readFully(full, 4, bLen);
                    keptBlocks.add(full);
                }
                pos += bLen;
                if (isLast) {
                    sawLast = true;
                    break;
                }
            }
            if (!sawLast || keptBlocks.isEmpty() || (keptBlocks.get(0)[0] & 0x7F) != 0 || pos >= fileLen) {
                return sourceFlac;
            }
            long audioFramesOffset = pos;

            List<byte[]> outBlocks = new ArrayList<>(keptBlocks);

            if (hasText) {
                byte[] vcPayload = buildVorbisCommentBody(title, artist, album, lyrics, null);
                if (vcPayload != null && vcPayload.length > 0 && vcPayload.length < 16 * 1024 * 1024) {
                    byte[] vcBlock = new byte[4 + vcPayload.length];
                    int vcLen = vcPayload.length;
                    vcBlock[0] = 4;
                    vcBlock[1] = (byte) ((vcLen >>> 16) & 0xFF);
                    vcBlock[2] = (byte) ((vcLen >>> 8) & 0xFF);
                    vcBlock[3] = (byte) (vcLen & 0xFF);
                    System.arraycopy(vcPayload, 0, vcBlock, 4, vcLen);
                    outBlocks.add(vcBlock);
                }
            }

            if (hasArt) {
                byte[] picPayload = buildFlacPicturePayloadBytes(art);
                if (picPayload != null && picPayload.length > 0 && picPayload.length < 16 * 1024 * 1024) {
                    byte[] picBlock = new byte[4 + picPayload.length];
                    int picLen = picPayload.length;
                    picBlock[0] = 6;
                    picBlock[1] = (byte) ((picLen >>> 16) & 0xFF);
                    picBlock[2] = (byte) ((picLen >>> 8) & 0xFF);
                    picBlock[3] = (byte) (picLen & 0xFF);
                    System.arraycopy(picPayload, 0, picBlock, 4, picLen);
                    outBlocks.add(picBlock);
                }
            }

            File outFlac = new File(sourceFlac.getParentFile(), sourceFlac.getName() + ".tagged");
            try (FileOutputStream fos = new FileOutputStream(outFlac)) {
                fos.write(magic);
                for (int i = 0; i < outBlocks.size(); i++) {
                    byte[] blk = outBlocks.get(i);
                    if (i == outBlocks.size() - 1) {
                        blk[0] = (byte) ((blk[0] & 0x7F) | 0x80);
                    } else {
                        blk[0] = (byte) (blk[0] & 0x7F);
                    }
                    fos.write(blk);
                }
                copyRafRange(raf, audioFramesOffset, fileLen - audioFramesOffset, fos);
                fos.flush();
            }
            return outFlac;
        }
    }

    private static byte[] buildFlacPicturePayloadBytes(SavedArtwork art) {
        if (art == null || art.jpegBytes == null || art.jpegBytes.length < 32) return null;
        byte[] mimeBytes = "image/jpeg".getBytes(StandardCharsets.US_ASCII);
        ByteBuffer pic = ByteBuffer.allocate(32 + mimeBytes.length + art.jpegBytes.length);
        pic.putInt(3);
        pic.putInt(mimeBytes.length);
        pic.put(mimeBytes);
        pic.putInt(0);
        pic.putInt(Math.max(1, art.width));
        pic.putInt(Math.max(1, art.height));
        pic.putInt(24);
        pic.putInt(0);
        pic.putInt(art.jpegBytes.length);
        pic.put(art.jpegBytes);
        return pic.array();
    }

    private static byte[] buildVorbisCommentBody(
            String title,
            String artist,
            String album,
            String lyrics,
            SavedArtwork embedPictureAsB64
    ) {
        List<byte[]> comments = new ArrayList<>();
        if (title != null && !title.trim().isEmpty()) {
            comments.add(("TITLE=" + title.trim()).getBytes(StandardCharsets.UTF_8));
        }
        if (artist != null && !artist.trim().isEmpty()) {
            comments.add(("ARTIST=" + artist.trim()).getBytes(StandardCharsets.UTF_8));
        }
        if (album != null && !album.trim().isEmpty()) {
            comments.add(("ALBUM=" + album.trim()).getBytes(StandardCharsets.UTF_8));
        }
        if (lyrics != null && !lyrics.trim().isEmpty()) {
            comments.add(("LYRICS=" + lyrics.trim()).getBytes(StandardCharsets.UTF_8));
        }
        if (embedPictureAsB64 != null && embedPictureAsB64.jpegBytes != null && embedPictureAsB64.jpegBytes.length >= 32) {
            byte[] picRaw = buildFlacPicturePayloadBytes(embedPictureAsB64);
            if (picRaw != null) {
                String b64 = Base64.encodeToString(picRaw, Base64.NO_WRAP);
                comments.add(("METADATA_BLOCK_PICTURE=" + b64).getBytes(StandardCharsets.US_ASCII));
            }
        }
        byte[] vendor = "SonoraPlayer".getBytes(StandardCharsets.UTF_8);
        int vcSize = 4 + vendor.length + 4;
        for (byte[] c : comments) vcSize += 4 + c.length;
        if (vcSize > 12 * 1024 * 1024) return null;
        ByteBuffer vc = ByteBuffer.allocate(vcSize).order(java.nio.ByteOrder.LITTLE_ENDIAN);
        vc.putInt(vendor.length);
        vc.put(vendor);
        vc.putInt(comments.size());
        for (byte[] c : comments) {
            vc.putInt(c.length);
            vc.put(c);
        }
        return vc.array();
    }

    private static final int[] OGG_CRC_TABLE = new int[256];
    static {
        for (int i = 0; i < 256; i++) {
            int r = i << 24;
            for (int j = 0; j < 8; j++) {
                if ((r & 0x80000000) != 0) {
                    r = (r << 1) ^ 0x04C11DB7;
                } else {
                    r <<= 1;
                }
            }
            OGG_CRC_TABLE[i] = r;
        }
    }

    private static void applyOggPageCrcInPlace(byte[] pageHdrAndSegs, byte[] body, int bodyOff, int bodyLen) {
        pageHdrAndSegs[22] = 0;
        pageHdrAndSegs[23] = 0;
        pageHdrAndSegs[24] = 0;
        pageHdrAndSegs[25] = 0;
        int crc = 0;
        for (byte b : pageHdrAndSegs) {
            crc = (crc << 8) ^ OGG_CRC_TABLE[((crc >>> 24) ^ (b & 0xFF)) & 0xFF];
        }
        for (int i = 0; i < bodyLen; i++) {
            crc = (crc << 8) ^ OGG_CRC_TABLE[((crc >>> 24) ^ (body[bodyOff + i] & 0xFF)) & 0xFF];
        }
        pageHdrAndSegs[22] = (byte) (crc & 0xFF);
        pageHdrAndSegs[23] = (byte) ((crc >>> 8) & 0xFF);
        pageHdrAndSegs[24] = (byte) ((crc >>> 16) & 0xFF);
        pageHdrAndSegs[25] = (byte) ((crc >>> 24) & 0xFF);
    }

    private File embedOggOrOpusTagsAndCover(
            File sourceOgg,
            String title,
            String artist,
            String album,
            SavedArtwork art,
            String lyrics
    ) throws IOException {
        try (RandomAccessFile raf = new RandomAccessFile(sourceOgg, "r")) {
            long fileLen = raf.length();
            if (fileLen < 64L) return sourceOgg;

            byte[] p0Hdr = new byte[27];
            raf.readFully(p0Hdr);
            if (p0Hdr[0] != 'O' || p0Hdr[1] != 'g' || p0Hdr[2] != 'g' || p0Hdr[3] != 'S') {
                return sourceOgg;
            }
            int p0Segs = p0Hdr[26] & 0xFF;
            if (27L + p0Segs >= fileLen) return sourceOgg;
            byte[] p0SegTable = new byte[p0Segs];
            raf.readFully(p0SegTable);
            int p0BodyLen = 0;
            for (int i = 0; i < p0Segs; i++) p0BodyLen += (p0SegTable[i] & 0xFF);
            if (27L + p0Segs + p0BodyLen >= fileLen || p0BodyLen < 7) return sourceOgg;
            byte[] p0Body = new byte[p0BodyLen];
            raf.readFully(p0Body);

            boolean isOpus = p0BodyLen >= 8 && p0Body[0] == 'O' && p0Body[1] == 'p' && p0Body[2] == 'u'
                    && p0Body[3] == 's' && p0Body[4] == 'H' && p0Body[5] == 'e' && p0Body[6] == 'a' && p0Body[7] == 'd';
            boolean isVorbis = !isOpus && p0BodyLen >= 7 && p0Body[0] == 0x01 && p0Body[1] == 'v'
                    && p0Body[2] == 'o' && p0Body[3] == 'r' && p0Body[4] == 'b' && p0Body[5] == 'i' && p0Body[6] == 's';
            if (!isOpus && !isVorbis) return sourceOgg;

            int serialLe = ByteBuffer.wrap(p0Hdr, 14, 4).order(java.nio.ByteOrder.LITTLE_ENDIAN).getInt();

            long pos = 27L + p0Segs + p0BodyLen;
            byte[] trailingSegTable = null;
            byte[] trailingBody = null;
            long trailingGranule = 0L;
            byte trailingHdrFlags = 0;

            boolean commentPacketEnded = false;
            int guardPages = 0;
            while (pos + 27L <= fileLen && guardPages++ < 256) {
                raf.seek(pos);
                byte[] ph = new byte[27];
                raf.readFully(ph);
                if (ph[0] != 'O' || ph[1] != 'g' || ph[2] != 'g' || ph[3] != 'S') {
                    return sourceOgg;
                }
                int nSeg = ph[26] & 0xFF;
                if (pos + 27L + nSeg > fileLen) return sourceOgg;
                byte[] st = new byte[nSeg];
                raf.readFully(st);
                int bLen = 0;
                int splitSegIdx = -1;
                int beforeSplitBytes = 0;
                for (int i = 0; i < nSeg; i++) {
                    int s = st[i] & 0xFF;
                    bLen += s;
                    if (splitSegIdx < 0) {
                        beforeSplitBytes += s;
                        if (s < 255) splitSegIdx = i;
                    }
                }
                if (pos + 27L + nSeg + bLen > fileLen) return sourceOgg;
                pos += 27L + nSeg + bLen;

                if (splitSegIdx >= 0) {
                    if (splitSegIdx + 1 < nSeg) {
                        int remSegs = nSeg - (splitSegIdx + 1);
                        int remBytes = bLen - beforeSplitBytes;
                        trailingSegTable = new byte[remSegs];
                        System.arraycopy(st, splitSegIdx + 1, trailingSegTable, 0, remSegs);
                        trailingBody = new byte[remBytes];
                        raf.seek(pos - remBytes);
                        raf.readFully(trailingBody);
                        trailingGranule = ByteBuffer.wrap(ph, 6, 8).order(java.nio.ByteOrder.LITTLE_ENDIAN).getLong();
                        trailingHdrFlags = (byte) (ph[5] & ~0x01);
                    }
                    commentPacketEnded = true;
                    break;
                }
            }
            if (!commentPacketEnded) return sourceOgg;
            long restPagesOffset = pos;

            byte[] vcBody = buildVorbisCommentBody(title, artist, album, lyrics, art);
            if (vcBody == null) return sourceOgg;

            ByteArrayOutputStream commentPktBos = new ByteArrayOutputStream(vcBody.length + 16);
            if (isOpus) {
                commentPktBos.write("OpusTags".getBytes(StandardCharsets.US_ASCII));
                commentPktBos.write(vcBody);
            } else {
                commentPktBos.write(new byte[]{0x03, 'v', 'o', 'r', 'b', 'i', 's'});
                commentPktBos.write(vcBody);
                commentPktBos.write(0x01);
            }
            byte[] commentPkt = commentPktBos.toByteArray();

            int full255 = commentPkt.length / 255;
            int lastRem = commentPkt.length % 255;
            int totalCommentSegs = full255 + 1;

            File outOgg = new File(sourceOgg.getParentFile(), sourceOgg.getName() + ".tagged");
            try (FileOutputStream fos = new FileOutputStream(outOgg)) {
                fos.write(p0Hdr);
                fos.write(p0SegTable);
                fos.write(p0Body);

                int nextSeq = 1;
                int segIdx = 0;
                int pktCursor = 0;
                while (segIdx < totalCommentSegs) {
                    int pageSegCount = Math.min(255, totalCommentSegs - segIdx);
                    byte[] segs = new byte[pageSegCount];
                    int pageBodyLen = 0;
                    for (int i = 0; i < pageSegCount; i++) {
                        int globalIdx = segIdx + i;
                        int val = (globalIdx < full255) ? 255 : lastRem;
                        segs[i] = (byte) val;
                        pageBodyLen += val;
                    }
                    byte[] hdrAndSegs = new byte[27 + pageSegCount];
                    hdrAndSegs[0] = 'O';
                    hdrAndSegs[1] = 'g';
                    hdrAndSegs[2] = 'g';
                    hdrAndSegs[3] = 'S';
                    hdrAndSegs[4] = 0;
                    hdrAndSegs[5] = (byte) (segIdx == 0 ? 0x00 : 0x01);
                    ByteBuffer le = ByteBuffer.wrap(hdrAndSegs).order(java.nio.ByteOrder.LITTLE_ENDIAN);
                    le.putLong(6, 0L);
                    le.putInt(14, serialLe);
                    le.putInt(18, nextSeq++);
                    hdrAndSegs[26] = (byte) pageSegCount;
                    System.arraycopy(segs, 0, hdrAndSegs, 27, pageSegCount);
                    applyOggPageCrcInPlace(hdrAndSegs, commentPkt, pktCursor, pageBodyLen);
                    fos.write(hdrAndSegs);
                    fos.write(commentPkt, pktCursor, pageBodyLen);
                    pktCursor += pageBodyLen;
                    segIdx += pageSegCount;
                }

                if (trailingSegTable != null && trailingBody != null) {
                    byte[] hdrAndSegs = new byte[27 + trailingSegTable.length];
                    hdrAndSegs[0] = 'O';
                    hdrAndSegs[1] = 'g';
                    hdrAndSegs[2] = 'g';
                    hdrAndSegs[3] = 'S';
                    hdrAndSegs[4] = 0;
                    hdrAndSegs[5] = trailingHdrFlags;
                    ByteBuffer le = ByteBuffer.wrap(hdrAndSegs).order(java.nio.ByteOrder.LITTLE_ENDIAN);
                    le.putLong(6, trailingGranule);
                    le.putInt(14, serialLe);
                    le.putInt(18, nextSeq++);
                    hdrAndSegs[26] = (byte) trailingSegTable.length;
                    System.arraycopy(trailingSegTable, 0, hdrAndSegs, 27, trailingSegTable.length);
                    applyOggPageCrcInPlace(hdrAndSegs, trailingBody, 0, trailingBody.length);
                    fos.write(hdrAndSegs);
                    fos.write(trailingBody);
                }

                long cur = restPagesOffset;
                byte[] pageHdrBuf = new byte[27];
                while (cur + 27L <= fileLen) {
                    raf.seek(cur);
                    raf.readFully(pageHdrBuf);
                    if (pageHdrBuf[0] != 'O' || pageHdrBuf[1] != 'g' || pageHdrBuf[2] != 'g' || pageHdrBuf[3] != 'S') {
                        copyRafRange(raf, cur, fileLen - cur, fos);
                        break;
                    }
                    int nSeg = pageHdrBuf[26] & 0xFF;
                    if (cur + 27L + nSeg > fileLen) {
                        copyRafRange(raf, cur, fileLen - cur, fos);
                        break;
                    }
                    byte[] hdrAndSegs = new byte[27 + nSeg];
                    System.arraycopy(pageHdrBuf, 0, hdrAndSegs, 0, 27);
                    raf.readFully(hdrAndSegs, 27, nSeg);
                    int bLen = 0;
                    for (int i = 0; i < nSeg; i++) bLen += (hdrAndSegs[27 + i] & 0xFF);
                    if (cur + 27L + nSeg + bLen > fileLen) {
                        copyRafRange(raf, cur, fileLen - cur, fos);
                        break;
                    }
                    byte[] body = new byte[bLen];
                    raf.readFully(body);
                    int origSeq = ByteBuffer.wrap(hdrAndSegs, 18, 4).order(java.nio.ByteOrder.LITTLE_ENDIAN).getInt();
                    int targetSeq = nextSeq++;
                    if (origSeq != targetSeq) {
                        ByteBuffer.wrap(hdrAndSegs, 18, 4).order(java.nio.ByteOrder.LITTLE_ENDIAN).putInt(targetSeq);
                        applyOggPageCrcInPlace(hdrAndSegs, body, 0, bLen);
                    }
                    fos.write(hdrAndSegs);
                    fos.write(body);
                    cur += 27L + nSeg + bLen;
                }
                fos.flush();
            }
            return outOgg;
        }
    }

    private File embedWavId3TagsAndCover(
            File sourceWav,
            String title,
            String artist,
            String album,
            SavedArtwork art,
            String lyrics
    ) throws IOException {
        long fileLen = sourceWav.length();
        if (fileLen < 44L) return sourceWav;

        ByteArrayOutputStream frames = new ByteArrayOutputStream(
                (art != null && art.jpegBytes != null ? art.jpegBytes.length : 0) + 2048
        );
        writeId3v23TextFrame(frames, "TIT2", title);
        writeId3v23TextFrame(frames, "TPE1", artist);
        writeId3v23TextFrame(frames, "TALB", album);
        if (lyrics != null && !lyrics.trim().isEmpty()) {
            byte[] lyrUtf16 = lyrics.trim().getBytes(StandardCharsets.UTF_16LE);
            ByteArrayOutputStream uslt = new ByteArrayOutputStream(10 + lyrUtf16.length);
            uslt.write(0x01);
            uslt.write(new byte[]{'x', 'x', 'x'});
            uslt.write(new byte[]{(byte) 0xFF, (byte) 0xFE, 0x00, 0x00});
            uslt.write(new byte[]{(byte) 0xFF, (byte) 0xFE});
            uslt.write(lyrUtf16);
            writeId3v23RawFrame(frames, "USLT", uslt.toByteArray());
        }
        if (art != null && art.jpegBytes != null && art.jpegBytes.length > 0) {
            ByteArrayOutputStream apic = new ByteArrayOutputStream(art.jpegBytes.length + 32);
            apic.write(0x00);
            apic.write("image/jpeg".getBytes(StandardCharsets.US_ASCII));
            apic.write(0x00);
            apic.write(0x03);
            apic.write(0x00);
            apic.write(art.jpegBytes);
            writeId3v23RawFrame(frames, "APIC", apic.toByteArray());
        }
        byte[] framesBytes = frames.toByteArray();

        File outWav = new File(sourceWav.getParentFile(), sourceWav.getName() + ".tagged");
        try (RandomAccessFile raf = new RandomAccessFile(sourceWav, "r");
             RandomAccessFile out = new RandomAccessFile(outWav, "rw")) {
            byte[] riffHdr = new byte[12];
            raf.readFully(riffHdr);
            if (riffHdr[0] != 'R' || riffHdr[1] != 'I' || riffHdr[2] != 'F' || riffHdr[3] != 'F'
                    || riffHdr[8] != 'W' || riffHdr[9] != 'A' || riffHdr[10] != 'V' || riffHdr[11] != 'E') {
                return sourceWav;
            }
            out.write(riffHdr);

            long pos = 12L;
            byte[] chdr = new byte[8];
            byte[] copyBuf = new byte[16384];
            while (pos + 8L <= fileLen) {
                raf.seek(pos);
                raf.readFully(chdr);
                String cid = new String(chdr, 0, 4, StandardCharsets.ISO_8859_1);
                long cSize = (chdr[4] & 0xFFL)
                        | ((chdr[5] & 0xFFL) << 8)
                        | ((chdr[6] & 0xFFL) << 16)
                        | ((chdr[7] & 0xFFL) << 24);
                long padded = cSize + ((cSize & 1L) != 0 ? 1L : 0L);
                if (cSize < 0 || pos + 8L + padded > fileLen) break;
                if (!"id3 ".equalsIgnoreCase(cid) && !"ID32".equalsIgnoreCase(cid)) {
                    out.write(chdr);
                    raf.seek(pos + 8L);
                    long rem = padded;
                    while (rem > 0L) {
                        int n = raf.read(copyBuf, 0, (int) Math.min(copyBuf.length, rem));
                        if (n <= 0) break;
                        out.write(copyBuf, 0, n);
                        rem -= n;
                    }
                }
                pos += 8L + padded;
            }

            if (framesBytes.length > 0) {
                int sz = framesBytes.length;
                byte[] id3Tag = new byte[10 + sz];
                id3Tag[0] = 'I';
                id3Tag[1] = 'D';
                id3Tag[2] = '3';
                id3Tag[3] = 0x03;
                id3Tag[4] = 0x00;
                id3Tag[5] = 0x00;
                id3Tag[6] = (byte) ((sz >> 21) & 0x7F);
                id3Tag[7] = (byte) ((sz >> 14) & 0x7F);
                id3Tag[8] = (byte) ((sz >> 7) & 0x7F);
                id3Tag[9] = (byte) (sz & 0x7F);
                System.arraycopy(framesBytes, 0, id3Tag, 10, sz);

                byte[] id3ChunkHdr = new byte[8];
                id3ChunkHdr[0] = 'i';
                id3ChunkHdr[1] = 'd';
                id3ChunkHdr[2] = '3';
                id3ChunkHdr[3] = ' ';
                ByteBuffer.wrap(id3ChunkHdr, 4, 4).order(java.nio.ByteOrder.LITTLE_ENDIAN).putInt(id3Tag.length);
                out.write(id3ChunkHdr);
                out.write(id3Tag);
                if ((id3Tag.length & 1) != 0) {
                    out.write(0);
                }
            }

            long totalLen = out.length();
            byte[] riffSizeLe = new byte[4];
            ByteBuffer.wrap(riffSizeLe).order(java.nio.ByteOrder.LITTLE_ENDIAN).putInt((int) (totalLen - 8L));
            out.seek(4L);
            out.write(riffSizeLe);
        }
        return outWav;
    }

    public SavedArtwork prepareCoverArtworkInRam(String coverSpec) {
        if (coverSpec == null || coverSpec.isEmpty()) return null;
        if (coverSpec.startsWith("data:image/")) {
            return saveAndDecodeBase64CoverArtwork(coverSpec);
        }
        if (coverSpec.contains("/custom_art/")) {
            try {
                int idx = coverSpec.lastIndexOf("/custom_art/");
                String filePart = coverSpec.substring(idx + "/custom_art/".length());
                int qIdx = filePart.indexOf('?');
                if (qIdx >= 0) filePart = filePart.substring(0, qIdx);
                filePart = new File(filePart).getName();
                File f = new File(new File(appContext.getFilesDir(), "covers"), filePart);
                if (f.exists() && f.isFile() && f.length() > 32 && f.length() <= 12 * 1024 * 1024) {
                    byte[] raw = new byte[(int) f.length()];
                    try (FileInputStream fis = new FileInputStream(f)) {
                        int off = 0;
                        while (off < raw.length) {
                            int n = fis.read(raw, off, raw.length - off);
                            if (n <= 0) break;
                            off += n;
                        }
                    }
                    Bitmap bmp = BitmapFactory.decodeByteArray(raw, 0, raw.length);
                    if (bmp != null && bmp.getWidth() > 0 && bmp.getHeight() > 0) {
                        int w = bmp.getWidth();
                        int h = bmp.getHeight();
                        bmp.recycle();
                        return new SavedArtwork(null, raw, w, h);
                    }
                }
            } catch (Throwable ignored) {}
        }
        return null;
    }

    public static SavedArtwork wrapExistingJpegBytesAsArtwork(byte[] imgBytes) {
        if (imgBytes == null || imgBytes.length < 32) return null;
        try {
            Bitmap decoded = BitmapFactory.decodeByteArray(imgBytes, 0, imgBytes.length);
            if (decoded == null || decoded.getWidth() <= 0 || decoded.getHeight() <= 0) return null;
            int w = decoded.getWidth();
            int h = decoded.getHeight();
            boolean alreadyJpeg = (imgBytes[0] & 0xFF) == 0xFF && (imgBytes[1] & 0xFF) == 0xD8;
            if (alreadyJpeg && w <= 1000 && h <= 1000) {
                decoded.recycle();
                return new SavedArtwork(null, imgBytes, w, h);
            }
            Bitmap work = decoded;
            if (w > 800 || h > 800) {
                int maxSide = 800;
                int nw = w >= h ? maxSide : Math.max(1, (int) Math.round((double) w * maxSide / h));
                int nh = h >= w ? maxSide : Math.max(1, (int) Math.round((double) h * maxSide / w));
                work = Bitmap.createScaledBitmap(decoded, nw, nh, true);
            }
            ByteArrayOutputStream bos = new ByteArrayOutputStream(96 * 1024);
            work.compress(Bitmap.CompressFormat.JPEG, 90, bos);
            int fw = work.getWidth();
            int fh = work.getHeight();
            if (work != decoded) work.recycle();
            decoded.recycle();
            byte[] jpg = bos.toByteArray();
            return jpg.length >= 32 ? new SavedArtwork(null, jpg, fw, fh) : null;
        } catch (Throwable t) {
            return null;
        }
    }

    public File rewriteExistingAudioFileTagsAndCover(
            File sourceTemp,
            String fileNameHint,
            String title,
            String artist,
            String album,
            SavedArtwork effectiveArt,
            String existingLyrics
    ) throws IOException {
        if (sourceTemp == null || !sourceTemp.exists() || sourceTemp.length() < 32L) {
            return null;
        }
        byte[] magic = new byte[16];
        int readN;
        try (FileInputStream fis = new FileInputStream(sourceTemp)) {
            readN = fis.read(magic);
        }
        if (readN < 12) return null;

        String lowerHint = fileNameHint != null ? fileNameHint.toLowerCase(Locale.US) : "";

        if (magic[0] == 'f' && magic[1] == 'L' && magic[2] == 'a' && magic[3] == 'C') {
            File out = embedFlacPictureBlock(sourceTemp, title, artist, album, effectiveArt, existingLyrics);
            return (out != null && out != sourceTemp && out.exists() && out.length() > 42L) ? out : null;
        }

        if (magic[0] == 'O' && magic[1] == 'g' && magic[2] == 'g' && magic[3] == 'S') {
            File out = embedOggOrOpusTagsAndCover(sourceTemp, title, artist, album, effectiveArt, existingLyrics);
            return (out != null && out != sourceTemp && out.exists() && out.length() > 64L) ? out : null;
        }

        if (magic[0] == 'R' && magic[1] == 'I' && magic[2] == 'F' && magic[3] == 'F'
                && magic[8] == 'W' && magic[9] == 'A' && magic[10] == 'V' && magic[11] == 'E') {
            File out = embedWavId3TagsAndCover(sourceTemp, title, artist, album, effectiveArt, existingLyrics);
            return (out != null && out != sourceTemp && out.exists() && out.length() > 44L) ? out : null;
        }

        String box4 = new String(magic, 4, 4, StandardCharsets.ISO_8859_1);
        if ("ftyp".equals(box4) || "moov".equals(box4) || "styp".equals(box4)
                || "free".equals(box4) || "skip".equals(box4) || "mdat".equals(box4)) {
            File workM4a = sourceTemp;
            File remuxed = null;
            try {
                if (isFragmentedMp4File(sourceTemp)) {
                    File r = remuxFragmentedMp4ToStandardM4a(sourceTemp);
                    if (r != null && r != sourceTemp && r.exists() && r.length() > 512L) {
                        remuxed = r;
                        workM4a = r;
                    }
                }
                File out = embedM4aTagsAndCover(workM4a, title, artist, album, effectiveArt, existingLyrics);
                if (out != null && out != workM4a && out.exists() && out.length() > 64L) {
                    return out;
                }
            } finally {
                if (remuxed != null && remuxed.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    remuxed.delete();
                }
            }
        }

        boolean isId3 = magic[0] == 'I' && magic[1] == 'D' && magic[2] == '3';
        boolean isMpegSync = (magic[0] & 0xFF) == 0xFF && (magic[1] & 0xE0) == 0xE0;
        if (isId3 || isMpegSync || lowerHint.endsWith(".mp3")) {
            File out = embedId3v23TagsAndCover(sourceTemp, title, artist, album, effectiveArt, existingLyrics);
            return (out != null && out != sourceTemp && out.exists() && out.length() > 64L) ? out : null;
        }

        return null;
    }

    public static void overwriteContentUriFromFile(Context context, Uri targetUri, File taggedFile) throws Exception {
        ContentResolver resolver = context.getContentResolver();
        ParcelFileDescriptor pfd = null;
        try {
            try {
                pfd = resolver.openFileDescriptor(targetUri, "rwt");
            } catch (SecurityException se) {
                throw se;
            } catch (Throwable ignored) {
                pfd = null;
            }
            if (pfd == null) {
                pfd = resolver.openFileDescriptor(targetUri, "rw");
            }
            if (pfd != null) {
                try (FileOutputStream fos = new FileOutputStream(pfd.getFileDescriptor());
                     FileInputStream fis = new FileInputStream(taggedFile)) {
                    FileChannel outCh = fos.getChannel();
                    outCh.position(0L);
                    byte[] buf = new byte[32768];
                    long written = 0L;
                    int n;
                    while ((n = fis.read(buf)) != -1) {
                        fos.write(buf, 0, n);
                        written += n;
                    }
                    outCh.truncate(written);
                    fos.flush();
                    try { pfd.getFileDescriptor().sync(); } catch (Throwable ignored) {}
                    return;
                }
            }
        } finally {
            if (pfd != null) {
                try { pfd.close(); } catch (Throwable ignored) {}
            }
        }

        try (OutputStream os = resolver.openOutputStream(targetUri, "wt");
             FileInputStream fis = new FileInputStream(taggedFile)) {
            if (os == null) throw new IOException("Cannot open OutputStream for " + targetUri);
            byte[] buf = new byte[32768];
            int n;
            while ((n = fis.read(buf)) != -1) {
                os.write(buf, 0, n);
            }
            os.flush();
        }
    }

    private boolean trySilentEmbedCoverIntoTrackUri(
            String uriStr,
            long albumId,
            String fileName,
            String title,
            String artist,
            String album,
            SavedArtwork art
    ) {
        if (uriStr == null || uriStr.isEmpty() || art == null || art.jpegBytes == null || art.jpegBytes.length < 32) {
            return false;
        }
        File srcTmp = null;
        File outTmp = null;
        try {
            Uri uri = Uri.parse(uriStr);
            srcTmp = File.createTempFile("sonora_rc_src_", ".bin", appContext.getCacheDir());
            try (InputStream is = appContext.getContentResolver().openInputStream(uri);
                 FileOutputStream fos = new FileOutputStream(srcTmp)) {
                if (is == null) return false;
                byte[] buf = new byte[32768];
                int n;
                while ((n = is.read(buf)) != -1) fos.write(buf, 0, n);
            }
            String embLyrics = MediaScanner.extractEmbeddedLyrics(appContext, uriStr);
            outTmp = rewriteExistingAudioFileTagsAndCover(srcTmp, fileName, title, artist, album, art, embLyrics);
            if (outTmp == null || !outTmp.exists() || outTmp.length() < 64L) return false;
            overwriteContentUriFromFile(appContext, uri, outTmp);
            MediaScanner.invalidateCoverArtCache(uriStr, albumId);
            MediaScanner.putCoverArtCache(uriStr, albumId, art.jpegBytes);
            return true;
        } catch (Throwable t) {
            return false;
        } finally {
            if (srcTmp != null && srcTmp.exists()) {
                //noinspection ResultOfMethodCallIgnored
                srcTmp.delete();
            }
            if (outTmp != null && outTmp.exists()) {
                //noinspection ResultOfMethodCallIgnored
                outTmp.delete();
            }
        }
    }

    private Uri persistDownloadedAudioFile(
            File tempSource,
            String fileName,
            String mimeType,
            String publicSubFolder
    ) throws IOException {
        String subFolder = (publicSubFolder != null && !publicSubFolder.trim().isEmpty())
                ? publicSubFolder.trim()
                : "Sonora Downloads";
        int dot = fileName.lastIndexOf('.');
        String baseName = dot > 0 ? fileName.substring(0, dot) : fileName;
        String extWithDot = dot > 0 ? fileName.substring(dot) : ".m4a";

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentResolver resolver = appContext.getContentResolver();
            Uri audioCollection = MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            String relPath = Environment.DIRECTORY_MUSIC + "/" + subFolder;

            String[] mimesToTry;
            if (".m4a".equalsIgnoreCase(extWithDot) || ".aac".equalsIgnoreCase(extWithDot)) {
                mimesToTry = new String[]{mimeType, "audio/mp4", "audio/x-m4a", "audio/m4a", "audio/aac"};
            } else {
                mimesToTry = new String[]{mimeType};
            }

            // Try clean name first, then numbered suffixes if DISPLAY_NAME collides in MediaStore
            for (int attempt = 0; attempt < 12; attempt++) {
                String candidateName;
                if (attempt == 0) {
                    candidateName = baseName + extWithDot;
                } else if (attempt < 10) {
                    candidateName = baseName + " (" + (attempt + 1) + ")" + extWithDot;
                } else {
                    candidateName = baseName + "_" + (System.currentTimeMillis() % 100000L) + extWithDot;
                }

                String mime = mimesToTry[Math.min(attempt, mimesToTry.length - 1)];
                Uri inserted = null;
                try {
                    // IMPORTANT (Android 11+ / targetSdkVersion 34):
                    // Pass ONLY Scoped-Storage-writable columns (DISPLAY_NAME, MIME_TYPE, RELATIVE_PATH, IS_PENDING).
                    // TITLE/ARTIST/ALBUM are read-only in MediaProvider API 30+ and are parsed automatically from our embedded tags!
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.MediaColumns.DISPLAY_NAME, candidateName);
                    cv.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                    cv.put(MediaStore.MediaColumns.RELATIVE_PATH, relPath);
                    cv.put(MediaStore.MediaColumns.IS_PENDING, 1);

                    inserted = resolver.insert(audioCollection, cv);
                    if (inserted != null) {
                        try (InputStream in = new java.io.FileInputStream(tempSource);
                             OutputStream out = resolver.openOutputStream(inserted)) {
                            if (out == null) throw new IOException("No output stream");
                            byte[] buf = new byte[32768];
                            int n;
                            while ((n = in.read(buf)) != -1) {
                                out.write(buf, 0, n);
                            }
                            out.flush();
                        }
                        ContentValues done = new ContentValues();
                        done.put(MediaStore.MediaColumns.IS_PENDING, 0);
                        resolver.update(inserted, done, null, null);
                        return inserted;
                    }
                } catch (Exception e) {
                    if (inserted != null) {
                        try { resolver.delete(inserted, null, null); } catch (Exception ignored) {}
                    }
                }
            }

            // Secondary public MediaStore fallback (Downloads/Sonora — still 100% public storage, 0 app-data growth!)
            try {
                Uri dlCollection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                String uniqueDlName = baseName + "_" + (System.currentTimeMillis() % 100000L) + extWithDot;
                ContentValues cvDl = new ContentValues();
                cvDl.put(MediaStore.MediaColumns.DISPLAY_NAME, uniqueDlName);
                cvDl.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
                cvDl.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Sonora");
                cvDl.put(MediaStore.MediaColumns.IS_PENDING, 1);
                Uri insertedDl = resolver.insert(dlCollection, cvDl);
                if (insertedDl != null) {
                    try (InputStream in = new java.io.FileInputStream(tempSource);
                         OutputStream out = resolver.openOutputStream(insertedDl)) {
                        if (out == null) throw new IOException("No Downloads stream");
                        byte[] buf = new byte[32768];
                        int n;
                        while ((n = in.read(buf)) != -1) {
                            out.write(buf, 0, n);
                        }
                        out.flush();
                    }
                    ContentValues doneDl = new ContentValues();
                    doneDl.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    resolver.update(insertedDl, doneDl, null, null);
                    return insertedDl;
                }
            } catch (Exception ignored) {}
        }

        // Android 8.0 - 9.0 (API 26-28): write to public shared Music/<subFolder> (never getExternalFilesDir!)
        @SuppressWarnings("deprecation")
        File pubMusicRoot = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MUSIC);
        File pubSubDir = new File(pubMusicRoot, subFolder);
        if (!pubSubDir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            pubSubDir.mkdirs();
        }
        File pubTarget = new File(pubSubDir, fileName);
        if (pubTarget.exists()) {
            pubTarget = new File(pubSubDir, baseName + " (" + (System.currentTimeMillis() % 10000L) + ")" + extWithDot);
        }
        try (InputStream in = new java.io.FileInputStream(tempSource);
             FileOutputStream out = new FileOutputStream(pubTarget)) {
            byte[] buf = new byte[32768];
            int n;
            while ((n = in.read(buf)) != -1) {
                out.write(buf, 0, n);
            }
            out.flush();
        }
        try {
            MediaScannerConnection.scanFile(
                    appContext,
                    new String[]{pubTarget.getAbsolutePath()},
                    new String[]{mimeType},
                    null
            );
        } catch (Exception ignored) {}
        return Uri.fromFile(pubTarget);
    }

    /**
     * Self-healing cleanup & migration:
     * 1. Deletes all temporary extraction/download/preview files in cacheDir & externalCacheDir.
     * 2. Finds any audio tracks previously saved inside Sonora's private getExternalFilesDir() / getFilesDir()
     *    (which inflated Android's "App Data" size in v1.9.13-v1.9.17), copies them safely into public
     *    MediaStore (Music/Из видео or Music/Sonora Downloads), and deletes the private copies.
     */
    public JSONObject reclaimPrivateAppStorage() {
        JSONObject report = new JSONObject();
        JSONArray migratedArr = new JSONArray();
        long freedBytes = 0L;

        try {
            VideoAudioExtractor.cleanTempFiles(appContext);
            cleanOldPreviewCacheFiles();
            File dlCacheDir = new File(appContext.getCacheDir(), "sonora_dl_temp");
            if (dlCacheDir.exists()) {
                File[] tmpFiles = dlCacheDir.listFiles();
                if (tmpFiles != null) {
                    for (File tf : tmpFiles) {
                        if (tf != null && tf.isFile()) {
                            long sz = tf.length();
                            if (tf.delete()) freedBytes += sz;
                        }
                    }
                }
            }

            List<File> privateRoots = new ArrayList<>();
            File extMusic = appContext.getExternalFilesDir(Environment.DIRECTORY_MUSIC);
            if (extMusic != null) privateRoots.add(extMusic);
            File extRoot = appContext.getExternalFilesDir(null);
            if (extRoot != null && (extMusic == null || !extRoot.equals(extMusic))) {
                privateRoots.add(extRoot);
            }
            privateRoots.add(new File(appContext.getFilesDir(), "downloads"));

            List<File> foundAudioFiles = new ArrayList<>();
            for (File root : privateRoots) {
                collectPrivateAudioFilesRecursive(root, foundAudioFiles, 0);
            }

            for (File privFile : foundAudioFiles) {
                if (privFile == null || !privFile.exists() || !privFile.isFile()) continue;
                long fileBytes = privFile.length();
                if (fileBytes < 128L) {
                    if (privFile.delete()) freedBytes += fileBytes;
                    continue;
                }

                String name = privFile.getName();
                int dot = name.lastIndexOf('.');
                String ext = dot > 0 ? name.substring(dot + 1).toLowerCase(Locale.US) : "m4a";
                String mime = mimeForExt(ext);

                String metaAlbum = null;
                String metaTitle = null;
                String metaArtist = null;
                long metaDur = 0L;
                MediaMetadataRetriever mmr = new MediaMetadataRetriever();
                try {
                    mmr.setDataSource(privFile.getAbsolutePath());
                    metaAlbum = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUM);
                    metaTitle = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE);
                    metaArtist = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST);
                    String d = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
                    if (d != null) metaDur = Long.parseLong(d.trim());
                } catch (Throwable ignored) {
                } finally {
                    try { mmr.release(); } catch (Throwable ignored) {}
                }

                boolean isFromVideo = "Из видео".equalsIgnoreCase(metaAlbum != null ? metaAlbum.trim() : "")
                        || name.startsWith("ve_");
                String targetSubFolder = isFromVideo ? "Из видео" : "Sonora Downloads";
                String folderLabel = isFromVideo ? "Из видео" : "Скачанные треки";

                try {
                    String oldUriStr = Uri.fromFile(privFile).toString();
                    Uri newPublicUri = persistDownloadedAudioFile(privFile, name, mime, targetSubFolder);
                    if (newPublicUri != null && !oldUriStr.equals(newPublicUri.toString())) {
                        TrackItem migratedTrack = MediaScanner.inspectUri(appContext, newPublicUri, folderLabel);
                        if (migratedTrack != null) {
                            if (metaTitle != null && !metaTitle.trim().isEmpty()) migratedTrack.title = metaTitle.trim();
                            if (metaArtist != null && !metaArtist.trim().isEmpty()) migratedTrack.artist = metaArtist.trim();
                            if (metaAlbum != null && !metaAlbum.trim().isEmpty()) migratedTrack.album = metaAlbum.trim();
                            if (migratedTrack.durationMs <= 0 && metaDur > 0) migratedTrack.durationMs = metaDur;
                            migratedTrack.folder = folderLabel;

                            JSONObject entry = new JSONObject();
                            entry.put("oldUri", oldUriStr);
                            entry.put("oldPath", privFile.getAbsolutePath());
                            entry.put("newTrack", migratedTrack.toJson());
                            migratedArr.put(entry);
                        }
                        if (privFile.delete()) {
                            freedBytes += fileBytes;
                        }
                    }
                } catch (Throwable ignored) {}
            }

            // Remove empty private music subfolders after migration
            for (File root : privateRoots) {
                deleteEmptySubdirsRecursive(root, 0);
            }

            report.put("migrated", migratedArr);
            report.put("freedBytes", freedBytes);
        } catch (Throwable ignored) {}
        return report;
    }

    private static void collectPrivateAudioFilesRecursive(File dir, List<File> out, int depth) {
        if (dir == null || !dir.exists() || depth > 4) return;
        File[] children = dir.listFiles();
        if (children == null) return;
        for (File f : children) {
            if (f == null) continue;
            if (f.isDirectory()) {
                collectPrivateAudioFilesRecursive(f, out, depth + 1);
            } else if (f.isFile()) {
                String low = f.getName().toLowerCase(Locale.US);
                if (low.endsWith(".m4a") || low.endsWith(".mp3") || low.endsWith(".flac")
                        || low.endsWith(".wav") || low.endsWith(".ogg") || low.endsWith(".aac")
                        || low.endsWith(".opus") || low.endsWith(".mp4")) {
                    if (!out.contains(f)) {
                        out.add(f);
                    }
                }
            }
        }
    }

    private static void deleteEmptySubdirsRecursive(File dir, int depth) {
        if (dir == null || !dir.exists() || !dir.isDirectory() || depth > 4) return;
        File[] children = dir.listFiles();
        if (children != null) {
            for (File c : children) {
                if (c != null && c.isDirectory()) {
                    deleteEmptySubdirsRecursive(c, depth + 1);
                }
            }
        }
        if (depth > 0) {
            File[] rem = dir.listFiles();
            if (rem != null && rem.length == 0) {
                //noinspection ResultOfMethodCallIgnored
                dir.delete();
            }
        }
    }

    private void assembleFastParallelHlsFile(
            File outFile,
            ResolvedMedia media,
            boolean isMp4,
            long durationHintMs,
            final int myGen
    ) throws Exception {
        Future<byte[]> initFuture = null;
        if (media.initMapUrl != null) {
            final String iUrl = media.initMapUrl;
            initFuture = searchPool.submit(() ->
                    fetchBytesSafe(iUrl, 512 * 1024, null, DEFAULT_CONNECT_TIMEOUT_MS, DEFAULT_READ_TIMEOUT_MS));
        }

        int nSegs = media.segmentUrls.size();
        List<Future<byte[]>> segFutures = new ArrayList<>(nSegs);
        for (int i = 0; i < nSegs; i++) {
            final String sUrl = media.segmentUrls.get(i);
            segFutures.add(searchPool.submit(() -> {
                if (myGen != previewSessionGen.get()) throw new InterruptedException();
                return fetchBytesSafe(sUrl, 5 * 1024 * 1024, null, DEFAULT_CONNECT_TIMEOUT_MS, DEFAULT_READ_TIMEOUT_MS);
            }));
        }

        try (FileOutputStream fos = new FileOutputStream(outFile)) {
            if (initFuture != null) {
                byte[] initRaw = initFuture.get(14, TimeUnit.SECONDS);
                if (inspectMagicBytesFormat(initRaw, initRaw.length) == null) {
                    throw new IOException("Заголовок SoundCloud не прошёл проверку сигнатуры");
                }
                byte[] patched = isMp4 ? patchInitMp4Duration(initRaw, durationHintMs) : initRaw;
                fos.write(patched);
            }
            for (int i = 0; i < nSegs; i++) {
                if (myGen != previewSessionGen.get()) throw new InterruptedException();
                byte[] seg = segFutures.get(i).get(16, TimeUnit.SECONDS);
                if (i == 0 && initFuture == null && inspectMagicBytesFormat(seg, seg.length) == null) {
                    throw new IOException("Сегмент SoundCloud не прошёл проверку сигнатуры");
                }
                int off = isMp4 ? findMoofStartOffset(seg) : 0;
                fos.write(seg, off, seg.length - off);
            }
            fos.flush();
        } catch (Exception e) {
            for (Future<byte[]> f : segFutures) f.cancel(true);
            if (initFuture != null) initFuture.cancel(true);
            //noinspection ResultOfMethodCallIgnored
            outFile.delete();
            throw e;
        }
    }

    private static String sanitizeFileName(String raw) {
        if (raw == null || raw.trim().isEmpty()) return "Sonora_Track";
        String cleaned = raw.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (cleaned.length() > 95) {
            cleaned = cleaned.substring(0, 95).trim();
        }
        return cleaned.isEmpty() ? "Sonora_Track" : cleaned;
    }

    // ==================== NATIVE ANDROID PRE-LISTENING ENGINE (v1.9.1) ====================

    private void cleanOldPreviewCacheFiles() {
        try {
            File dir = new File(appContext.getCacheDir(), "sonora_preview_cache");
            if (dir.exists()) {
                File[] files = dir.listFiles();
                if (files != null) {
                    for (File f : files) {
                        //noinspection ResultOfMethodCallIgnored
                        f.delete();
                    }
                }
            }
        } catch (Exception ignored) {}
    }

    private void emitPreviewEvent(
            int gen,
            String itemId,
            String status,
            long posMs,
            long durMs,
            String errorMsg
    ) {
        PreviewListener l = this.previewListener;
        if (l == null) return;
        if (gen != previewSessionGen.get() && !"stopped".equals(status)) return;
        try {
            JSONObject ev = new JSONObject();
            ev.put("sessionId", gen);
            ev.put("itemId", itemId != null ? itemId : "");
            ev.put("status", status);
            ev.put("posMs", Math.max(0L, posMs));
            ev.put("durMs", Math.max(0L, durMs));
            if (errorMsg != null && !errorMsg.isEmpty()) {
                ev.put("error", errorMsg);
            }
            l.onPreviewEvent(ev);
        } catch (Exception ignored) {}
    }

    public void setPreviewVolume(float linearGain) {
        float clamped = Math.max(0.0f, Math.min(1.0f, linearGain));
        synchronized (previewLock) {
            previewVolume = clamped;
            if (previewMediaPlayer != null) {
                try {
                    previewMediaPlayer.setVolume(clamped, clamped);
                } catch (Exception ignored) {}
            }
        }
    }

    public void stopPreview() {
        mainHandler.removeCallbacks(previewTickRunnable);
        MediaPlayer mpToRelease;
        CloseablePreviewSource srcToClose;
        synchronized (previewLock) {
            previewSessionGen.incrementAndGet();
            mpToRelease = previewMediaPlayer;
            srcToClose = activePreviewSource;
            previewMediaPlayer = null;
            activePreviewSource = null;
            previewPrepared = false;
            activePreviewItemId = "";
            activePreviewDurationHintMs = 0L;
        }
        if (mpToRelease != null) {
            previewPool.execute(() -> {
                try {
                    mpToRelease.reset();
                } catch (Exception ignored) {}
                try {
                    mpToRelease.release();
                } catch (Exception ignored) {}
                if (srcToClose != null) {
                    srcToClose.closeSource();
                }
            });
        } else if (srcToClose != null) {
            previewPool.execute(srcToClose::closeSource);
        }
    }

    public void pausePreview() {
        int gen;
        String itemId;
        long posMs = 0L;
        long durMs = 0L;
        synchronized (previewLock) {
            if (previewMediaPlayer == null || !previewPrepared) return;
            gen = previewSessionGen.get();
            itemId = activePreviewItemId;
            try {
                if (previewMediaPlayer.isPlaying()) {
                    previewMediaPlayer.pause();
                }
                posMs = Math.max(0L, previewMediaPlayer.getCurrentPosition());
                int d = previewMediaPlayer.getDuration();
                durMs = d > 0 ? d : activePreviewDurationHintMs;
            } catch (Exception ignored) {
                return;
            }
        }
        mainHandler.removeCallbacks(previewTickRunnable);
        emitPreviewEvent(gen, itemId, "paused", posMs, durMs, null);
    }

    public void resumePreview() {
        int gen;
        String itemId;
        long posMs = 0L;
        long durMs = 0L;
        synchronized (previewLock) {
            if (previewMediaPlayer == null || !previewPrepared) return;
            gen = previewSessionGen.get();
            itemId = activePreviewItemId;
            try {
                previewMediaPlayer.setVolume(previewVolume, previewVolume);
                previewMediaPlayer.start();
                posMs = Math.max(0L, previewMediaPlayer.getCurrentPosition());
                int d = previewMediaPlayer.getDuration();
                durMs = d > 0 ? d : activePreviewDurationHintMs;
            } catch (Exception ignored) {
                return;
            }
        }
        emitPreviewEvent(gen, itemId, "playing", posMs, durMs, null);
        mainHandler.removeCallbacks(previewTickRunnable);
        mainHandler.postDelayed(previewTickRunnable, 240L);
    }

    public void seekPreview(long targetMs) {
        synchronized (previewLock) {
            if (previewMediaPlayer == null || !previewPrepared) return;
            try {
                previewMediaPlayer.seekTo((int) Math.max(0L, targetMs));
            } catch (Exception ignored) {}
        }
    }

    public void startPreview(JSONObject req) {
        final String itemId = req.optString("itemId", "");
        final String platformName = req.optString("platformName", "Онлайн");
        final String title = req.optString("title", "");
        final String artist = req.optString("artist", "");
        final String transcodingUrl = req.optString("transcodingUrl", "");
        final String trackAuth = req.optString("trackAuth", "");
        final String proto = req.optString("transcodingProto", "direct");
        final String mime = req.optString("transcodingMime", "audio/mpeg");
        final long durationHintMs = req.optLong("duration", 0L);

        // Stop any previous preview cleanly and claim a new session generation
        stopPreview();
        final int myGen;
        synchronized (previewLock) {
            myGen = previewSessionGen.incrementAndGet();
            activePreviewItemId = itemId;
            activePreviewDurationHintMs = durationHintMs;
            previewPrepared = false;
        }

        emitPreviewEvent(myGen, itemId, "buffering", 0L, durationHintMs, null);

        previewPool.execute(() -> {
            CloseablePreviewSource createdSource = null;
            try {
                if (!isNetworkAvailable()) {
                    throw new IOException("Нет подключения к интернету");
                }
                if (myGen != previewSessionGen.get()) return;

                ResolvedMedia media = resolveTranscodingStream(transcodingUrl, trackAuth, proto, title, artist, durationHintMs);
                if (myGen != previewSessionGen.get()) return;

                File cacheDir = new File(appContext.getCacheDir(), "sonora_preview_cache");
                if (!cacheDir.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    cacheDir.mkdirs();
                }
                File cacheFile = new File(cacheDir, "prev_" + myGen + "_" + System.currentTimeMillis() + ".tmp");

                final MediaDataSource dataSource;
                if (!media.isHls) {
                    HttpsURLConnection conn0 = openSafeHttpsConnection(
                            media.directUrl, null, media.referer, true,
                            DEFAULT_CONNECT_TIMEOUT_MS, DEFAULT_READ_TIMEOUT_MS
                    );
                    int code = conn0.getResponseCode();
                    if (code < 200 || code >= 300) {
                        conn0.disconnect();
                        throw new IOException("Сервер вернул HTTP " + code);
                    }
                    String finalUrl = conn0.getURL().toString();
                    long totalBytes = conn0.getContentLengthLong();
                    if (totalBytes > MAX_AUDIO_BYTES) {
                        conn0.disconnect();
                        throw new IOException("Превышен допустимый размер потока");
                    }

                    if (totalBytes > 0) {
                        ChunkedPreviewDataSource chunkSrc = new ChunkedPreviewDataSource(
                                cacheFile, finalUrl, media.referer, totalBytes, conn0
                        );
                        createdSource = chunkSrc;
                        chunkSrc.primeInitialChunksAndStart();
                        dataSource = chunkSrc;
                    } else {
                        ProgressivePreviewDataSource progSrc = new ProgressivePreviewDataSource(cacheFile);
                        createdSource = progSrc;
                        progSrc.startFromDirectConnection(conn0);
                        dataSource = progSrc;
                    }
                } else {
                    String effMime = (media.resolvedMime != null && !media.resolvedMime.isEmpty()) ? media.resolvedMime : mime;
                    boolean isMp4 = media.isRawByteSlices || effMime.toLowerCase(Locale.US).contains("mp4");
                    ProgressivePreviewDataSource hlsSrc = new ProgressivePreviewDataSource(cacheFile);
                    createdSource = hlsSrc;
                    hlsSrc.startFromHlsMedia(media, isMp4, durationHintMs);
                    dataSource = hlsSrc;
                }

                if (myGen != previewSessionGen.get()) {
                    createdSource.closeSource();
                    return;
                }

                MediaPlayer mp = new MediaPlayer();
                mp.setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build());

                synchronized (previewLock) {
                    if (myGen != previewSessionGen.get()) {
                        mp.release();
                        createdSource.closeSource();
                        return;
                    }
                    previewMediaPlayer = mp;
                    activePreviewSource = createdSource;
                    mp.setVolume(previewVolume, previewVolume);
                }

                mp.setOnPreparedListener(player -> {
                    long durMs;
                    synchronized (previewLock) {
                        if (myGen != previewSessionGen.get() || previewMediaPlayer != player) return;
                        previewPrepared = true;
                        player.setVolume(previewVolume, previewVolume);
                        player.start();
                        int d = player.getDuration();
                        durMs = d > 0 ? d : activePreviewDurationHintMs;
                    }
                    emitPreviewEvent(myGen, itemId, "playing", 0L, durMs, null);
                    mainHandler.removeCallbacks(previewTickRunnable);
                    mainHandler.postDelayed(previewTickRunnable, 240L);
                });

                mp.setOnSeekCompleteListener(player -> {
                    long posMs;
                    long durMs;
                    boolean playing;
                    synchronized (previewLock) {
                        if (myGen != previewSessionGen.get() || previewMediaPlayer != player || !previewPrepared) return;
                        posMs = Math.max(0L, player.getCurrentPosition());
                        int d = player.getDuration();
                        durMs = d > 0 ? d : activePreviewDurationHintMs;
                        playing = player.isPlaying();
                    }
                    emitPreviewEvent(myGen, itemId, playing ? "playing" : "paused", posMs, durMs, null);
                });

                mp.setOnCompletionListener(player -> {
                    long durMs;
                    synchronized (previewLock) {
                        if (myGen != previewSessionGen.get() || previewMediaPlayer != player) return;
                        int d = player.getDuration();
                        durMs = d > 0 ? d : activePreviewDurationHintMs;
                    }
                    mainHandler.removeCallbacks(previewTickRunnable);
                    emitPreviewEvent(myGen, itemId, "ended", 0L, durMs, null);
                });

                mp.setOnErrorListener((player, what, extra) -> {
                    if (myGen != previewSessionGen.get()) return true;
                    mainHandler.removeCallbacks(previewTickRunnable);
                    emitPreviewEvent(myGen, itemId, "error", 0L, durationHintMs,
                            "Не удалось декодировать аудиопоток (" + platformName + ")");
                    stopPreview();
                    return true;
                });

                mp.setDataSource(dataSource);
                mp.prepareAsync();
            } catch (Exception e) {
                if (createdSource != null && myGen != previewSessionGen.get()) {
                    createdSource.closeSource();
                    return;
                }
                if (createdSource != null) {
                    createdSource.closeSource();
                }
                emitPreviewEvent(myGen, itemId, "error", 0L, durationHintMs,
                        e.getMessage() != null ? e.getMessage() : ("Не удалось запустить предпрослушивание (" + platformName + ")"));
            }
        });
    }

    /**
     * Random-access HTTP Range + 32 KB chunked cache MediaDataSource:
     * - Starts playback after buffering just the first 64 KB (verified via magic bytes)
     * - Handles NuPlayer ID3v1 / MP4 tail probes instantaneously via 1-shot Range requests
     * - Supports instant mid-track seeking via HTTP 206 Range repositioning
     */
    private final class ChunkedPreviewDataSource extends MediaDataSource implements CloseablePreviewSource {
        private static final int CHUNK_BYTES = 32768;

        private final File file;
        private final RandomAccessFile raf;
        private final Object rafLock = new Object();
        private final Object stateLock = new Object();
        private final String streamUrl;
        private final String referer;
        private final long totalBytes;
        private final int totalChunks;
        private final BitSet presentChunks;

        private final AtomicBoolean closed = new AtomicBoolean(false);
        private final AtomicBoolean streamAlive = new AtomicBoolean(false);
        private final AtomicInteger currentStreamChunk = new AtomicInteger(0);
        private final AtomicInteger requestedSeekChunk = new AtomicInteger(-1);
        private volatile HttpsURLConnection activeConn = null;
        private HttpsURLConnection initialConn;

        ChunkedPreviewDataSource(
                File file,
                String streamUrl,
                String referer,
                long totalBytes,
                HttpsURLConnection initialConn
        ) throws IOException {
            this.file = file;
            this.streamUrl = streamUrl;
            this.referer = referer;
            this.totalBytes = totalBytes;
            this.totalChunks = (int) ((totalBytes + CHUNK_BYTES - 1L) / CHUNK_BYTES);
            this.presentChunks = new BitSet(this.totalChunks);
            this.initialConn = initialConn;
            this.raf = new RandomAccessFile(file, "rw");
            this.raf.setLength(totalBytes);
        }

        void primeInitialChunksAndStart() throws IOException {
            HttpsURLConnection conn = this.initialConn;
            this.initialConn = null;
            this.activeConn = conn;
            InputStream in = conn.getInputStream();

            int primeChunks = Math.min(2, totalChunks);
            ByteArrayOutputStream headProbe = new ByteArrayOutputStream(2048);

            for (int c = 0; c < primeChunks; c++) {
                int expected = chunkSize(c);
                byte[] buf = readExactBytes(in, expected);
                if (buf.length < expected) {
                    conn.disconnect();
                    throw new IOException("Обрыв аудиопотока при буферизации");
                }
                if (headProbe.size() < 2048) {
                    int take = Math.min(buf.length, 2048 - headProbe.size());
                    headProbe.write(buf, 0, take);
                }
                writeChunkToDisk(c, buf, buf.length);
            }

            byte[] hb = headProbe.toByteArray();
            if (inspectMagicBytesFormat(hb, hb.length) == null) {
                conn.disconnect();
                throw new IOException("Источник вернул некорректный формат вместо аудио");
            }

            if (primeChunks >= totalChunks) {
                conn.disconnect();
                activeConn = null;
                return;
            }

            currentStreamChunk.set(primeChunks);
            streamAlive.set(true);
            previewPool.execute(() -> runSequentialLoop(conn, in, primeChunks));
        }

        private int chunkSize(int idx) {
            long start = (long) idx * CHUNK_BYTES;
            return (int) Math.min((long) CHUNK_BYTES, totalBytes - start);
        }

        private byte[] readExactBytes(InputStream in, int len) throws IOException {
            byte[] out = new byte[len];
            int off = 0;
            while (off < len && !closed.get()) {
                int n = in.read(out, off, len - off);
                if (n <= 0) break;
                off += n;
            }
            if (off == len) return out;
            byte[] trimmed = new byte[off];
            System.arraycopy(out, 0, trimmed, 0, off);
            return trimmed;
        }

        private void writeChunkToDisk(int chunkIdx, byte[] data, int len) throws IOException {
            long offset = (long) chunkIdx * CHUNK_BYTES;
            synchronized (rafLock) {
                if (closed.get()) return;
                raf.seek(offset);
                raf.write(data, 0, len);
            }
            synchronized (stateLock) {
                presentChunks.set(chunkIdx);
                stateLock.notifyAll();
            }
        }

        private void runSequentialLoop(HttpsURLConnection startConn, InputStream startIn, int startChunk) {
            HttpsURLConnection conn = startConn;
            InputStream in = startIn;
            int idx = startChunk;

            try {
                while (!closed.get()) {
                    int seekTarget = requestedSeekChunk.getAndSet(-1);
                    if (seekTarget >= 0 && seekTarget < totalChunks) {
                        closeQuietly(in, conn);
                        conn = null;
                        in = null;
                        idx = seekTarget;
                    }

                    // Advance past any already-cached chunks
                    synchronized (stateLock) {
                        while (idx < totalChunks && presentChunks.get(idx)) {
                            idx++;
                        }
                        if (idx >= totalChunks) {
                            break;
                        }
                    }

                    if (in == null) {
                        long byteStart = (long) idx * CHUNK_BYTES;
                        conn = openSafeHttpsConnection(
                                streamUrl,
                                "bytes=" + byteStart + "-",
                                referer,
                                true,
                                DEFAULT_CONNECT_TIMEOUT_MS,
                                DEFAULT_READ_TIMEOUT_MS
                        );
                        activeConn = conn;
                        int code = conn.getResponseCode();
                        if (code != 206 && (code < 200 || code >= 300)) {
                            closeQuietly(null, conn);
                            break;
                        }
                        if (code == 200 && byteStart > 0) {
                            // Server ignored Range header; stream sequentially from 0
                            idx = 0;
                        }
                        in = conn.getInputStream();
                    }

                    currentStreamChunk.set(idx);
                    int expected = chunkSize(idx);
                    byte[] buf = readExactBytes(in, expected);
                    if (buf.length < expected) {
                        closeQuietly(in, conn);
                        conn = null;
                        in = null;
                        if (requestedSeekChunk.get() >= 0) {
                            continue;
                        }
                        break;
                    }
                    writeChunkToDisk(idx, buf, buf.length);
                    idx++;
                }
            } catch (Exception ignored) {
            } finally {
                closeQuietly(in, conn);
                activeConn = null;
                streamAlive.set(false);
                synchronized (stateLock) {
                    stateLock.notifyAll();
                }
            }
        }

        private void fetchOneShotChunkRange(int fromChunk, int toChunk) throws IOException {
            int safeTo = Math.min(totalChunks - 1, Math.max(fromChunk, toChunk));
            long byteStart = (long) fromChunk * CHUNK_BYTES;
            long byteEnd = Math.min(totalBytes - 1L, ((long) (safeTo + 1) * CHUNK_BYTES) - 1L);
            HttpsURLConnection conn = openSafeHttpsConnection(
                    streamUrl,
                    "bytes=" + byteStart + "-" + byteEnd,
                    referer,
                    true,
                    8000,
                    12000
            );
            try {
                int code = conn.getResponseCode();
                if (code != 206) {
                    return;
                }
                try (InputStream in = conn.getInputStream()) {
                    for (int c = fromChunk; c <= safeTo && !closed.get(); c++) {
                        int expected = chunkSize(c);
                        byte[] buf = readExactBytes(in, expected);
                        if (buf.length == expected) {
                            writeChunkToDisk(c, buf, buf.length);
                        } else {
                            break;
                        }
                    }
                }
            } finally {
                conn.disconnect();
            }
        }

        @Override
        public int readAt(long position, byte[] buffer, int offset, int size) throws IOException {
            if (closed.get()) return -1;
            if (size == 0) return 0;
            if (position < 0 || position >= totalBytes) return -1;

            int chunkIdx = (int) (position / CHUNK_BYTES);
            long chunkEnd = Math.min(totalBytes, (long) (chunkIdx + 1) * CHUNK_BYTES);
            int toRead = (int) Math.min((long) size, chunkEnd - position);

            boolean ready;
            synchronized (stateLock) {
                ready = presentChunks.get(chunkIdx);
            }

            if (!ready) {
                boolean isTailProbe = chunkIdx >= Math.max(2, totalChunks - 4);
                int curChunk = currentStreamChunk.get();
                boolean nearSequential = streamAlive.get()
                        && chunkIdx >= curChunk
                        && chunkIdx <= curChunk + 6;

                if (isTailProbe && !nearSequential) {
                    try {
                        fetchOneShotChunkRange(chunkIdx, totalChunks - 1);
                    } catch (Exception ignored) {}
                } else if (!nearSequential) {
                    requestedSeekChunk.set(chunkIdx);
                    HttpsURLConnection c = activeConn;
                    if (c != null) {
                        try { c.disconnect(); } catch (Exception ignored) {}
                    }
                    if (!streamAlive.get()) {
                        try {
                            fetchOneShotChunkRange(chunkIdx, Math.min(totalChunks - 1, chunkIdx + 3));
                        } catch (Exception ignored) {}
                    }
                }

                long deadline = System.currentTimeMillis() + 11000L;
                synchronized (stateLock) {
                    while (!presentChunks.get(chunkIdx) && !closed.get()) {
                        long rem = deadline - System.currentTimeMillis();
                        if (rem <= 0L) break;
                        try {
                            stateLock.wait(Math.min(120L, rem));
                        } catch (InterruptedException ie) {
                            Thread.currentThread().interrupt();
                            return -1;
                        }
                    }
                    ready = presentChunks.get(chunkIdx);
                }

                if (!ready && !closed.get()) {
                    try {
                        fetchOneShotChunkRange(chunkIdx, chunkIdx);
                    } catch (Exception ignored) {}
                    synchronized (stateLock) {
                        ready = presentChunks.get(chunkIdx);
                    }
                }
                if (!ready) return -1;
            }

            synchronized (rafLock) {
                if (closed.get()) return -1;
                raf.seek(position);
                return raf.read(buffer, offset, toRead);
            }
        }

        @Override
        public long getSize() {
            return totalBytes;
        }

        @Override
        public void close() {
            closeSource();
        }

        @Override
        public void closeSource() {
            if (!closed.compareAndSet(false, true)) return;
            HttpsURLConnection c = activeConn;
            if (c != null) {
                try { c.disconnect(); } catch (Exception ignored) {}
            }
            HttpsURLConnection ic = initialConn;
            if (ic != null) {
                try { ic.disconnect(); } catch (Exception ignored) {}
            }
            synchronized (stateLock) {
                stateLock.notifyAll();
            }
            synchronized (rafLock) {
                try { raf.close(); } catch (Exception ignored) {}
                //noinspection ResultOfMethodCallIgnored
                file.delete();
            }
        }

        private void closeQuietly(InputStream in, HttpsURLConnection conn) {
            if (in != null) {
                try { in.close(); } catch (Exception ignored) {}
            }
            if (conn != null) {
                try { conn.disconnect(); } catch (Exception ignored) {}
            }
        }
    }

    /**
     * Progressive growing cache MediaDataSource for SoundCloud HLS (fMP4 / MP3 segments)
     * and chunked HTTP streams without Content-Length.
     */
    private final class ProgressivePreviewDataSource extends MediaDataSource implements CloseablePreviewSource {
        private final File file;
        private final RandomAccessFile raf;
        private final Object rafLock = new Object();
        private final Object stateLock = new Object();
        private final AtomicBoolean closed = new AtomicBoolean(false);
        private final AtomicLong writtenBytes = new AtomicLong(0L);
        private volatile boolean eofReached = false;
        private volatile HttpsURLConnection activeConn = null;

        ProgressivePreviewDataSource(File file) throws IOException {
            this.file = file;
            this.raf = new RandomAccessFile(file, "rw");
        }

        void startFromDirectConnection(HttpsURLConnection conn0) throws IOException {
            this.activeConn = conn0;
            InputStream in = conn0.getInputStream();
            byte[] primeBuf = new byte[65536];
            int totalPrime = 0;
            while (totalPrime < primeBuf.length && !closed.get()) {
                int n = in.read(primeBuf, totalPrime, primeBuf.length - totalPrime);
                if (n <= 0) {
                    eofReached = true;
                    break;
                }
                totalPrime += n;
            }
            if (inspectMagicBytesFormat(primeBuf, totalPrime) == null) {
                conn0.disconnect();
                throw new IOException("Поток не является поддерживаемым аудио");
            }
            appendBytes(primeBuf, 0, totalPrime);

            if (eofReached) {
                conn0.disconnect();
                activeConn = null;
                return;
            }

            previewPool.execute(() -> {
                try {
                    byte[] buf = new byte[16384];
                    int n;
                    while (!closed.get() && (n = in.read(buf)) != -1) {
                        if (writtenBytes.get() + n > MAX_AUDIO_BYTES) break;
                        appendBytes(buf, 0, n);
                    }
                } catch (Exception ignored) {
                } finally {
                    try { in.close(); } catch (Exception ignored) {}
                    conn0.disconnect();
                    activeConn = null;
                    markEof();
                }
            });
        }

        void startFromHlsMedia(ResolvedMedia media, boolean isMp4, long durationHintMs) throws IOException {
            if (media.initMapUrl != null) {
                byte[] initRaw = fetchBytesSafe(
                        media.initMapUrl, 512 * 1024, null,
                        DEFAULT_CONNECT_TIMEOUT_MS, DEFAULT_READ_TIMEOUT_MS
                );
                if (inspectMagicBytesFormat(initRaw, initRaw.length) == null) {
                    throw new IOException("Заголовок SoundCloud не прошёл проверку сигнатуры");
                }
                byte[] patched = isMp4 ? patchInitMp4Duration(initRaw, durationHintMs) : initRaw;
                appendBytes(patched, 0, patched.length);
            }

            if (media.segmentUrls.isEmpty()) {
                throw new IOException("Пустой плейлист сегментов");
            }

            // Prime first segment before prepareAsync so playback begins immediately
            byte[] seg0 = fetchBytesSafe(
                    media.segmentUrls.get(0), 5 * 1024 * 1024, null,
                    DEFAULT_CONNECT_TIMEOUT_MS, DEFAULT_READ_TIMEOUT_MS
            );
            if (media.initMapUrl == null && inspectMagicBytesFormat(seg0, seg0.length) == null) {
                throw new IOException("Сегмент не прошёл проверку аудио-сигнатуры");
            }
            int off0 = (isMp4 && !media.isRawByteSlices) ? findMoofStartOffset(seg0) : 0;
            appendBytes(seg0, off0, seg0.length - off0);

            if (media.segmentUrls.size() == 1) {
                markEof();
                return;
            }

            previewPool.execute(() -> {
                try {
                    for (int i = 1; i < media.segmentUrls.size() && !closed.get(); i++) {
                        if (writtenBytes.get() > MAX_AUDIO_BYTES) break;
                        byte[] seg = fetchBytesSafe(
                                media.segmentUrls.get(i), 5 * 1024 * 1024, null,
                                DEFAULT_CONNECT_TIMEOUT_MS, DEFAULT_READ_TIMEOUT_MS
                        );
                        int off = (isMp4 && !media.isRawByteSlices) ? findMoofStartOffset(seg) : 0;
                        appendBytes(seg, off, seg.length - off);
                    }
                } catch (Exception ignored) {
                } finally {
                    markEof();
                }
            });
        }

        private void appendBytes(byte[] b, int off, int len) throws IOException {
            if (len <= 0 || closed.get()) return;
            synchronized (rafLock) {
                if (closed.get()) return;
                long pos = writtenBytes.get();
                raf.seek(pos);
                raf.write(b, off, len);
                writtenBytes.addAndGet(len);
            }
            synchronized (stateLock) {
                stateLock.notifyAll();
            }
        }

        private void markEof() {
            eofReached = true;
            synchronized (stateLock) {
                stateLock.notifyAll();
            }
        }

        @Override
        public int readAt(long position, byte[] buffer, int offset, int size) throws IOException {
            if (closed.get()) return -1;
            if (size == 0) return 0;
            if (position < 0) return -1;

            long deadline = System.currentTimeMillis() + 12000L;
            synchronized (stateLock) {
                while (position >= writtenBytes.get() && !eofReached && !closed.get()) {
                    long rem = deadline - System.currentTimeMillis();
                    if (rem <= 0L) break;
                    try {
                        stateLock.wait(Math.min(100L, rem));
                    } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                        return -1;
                    }
                }
            }

            long avail = writtenBytes.get() - position;
            if (avail <= 0L) return -1;

            int toRead = (int) Math.min((long) Math.min(size, 65536), avail);
            synchronized (rafLock) {
                if (closed.get()) return -1;
                raf.seek(position);
                return raf.read(buffer, offset, toRead);
            }
        }

        @Override
        public long getSize() {
            return eofReached ? writtenBytes.get() : -1L;
        }

        @Override
        public void close() {
            closeSource();
        }

        @Override
        public void closeSource() {
            if (!closed.compareAndSet(false, true)) return;
            HttpsURLConnection c = activeConn;
            if (c != null) {
                try { c.disconnect(); } catch (Exception ignored) {}
            }
            synchronized (stateLock) {
                stateLock.notifyAll();
            }
            synchronized (rafLock) {
                try { raf.close(); } catch (Exception ignored) {}
                //noinspection ResultOfMethodCallIgnored
                file.delete();
            }
        }
    }

    // ==================== COVER ART RECOVERY ENGINE (OFFLINE CONTAINER + ONLINE FALLBACK) ====================

    public void restoreMissingCoversAsync(JSONArray tracksJson, boolean forceRecheckAll, CoverRestoreCallback callback) {
        if (tracksJson == null || tracksJson.length() == 0) {
            emitCoverEvent(callback, buildCoverDoneEvent(0, 0, 0, 0, false));
            return;
        }
        if (!coverRestoreRunning.compareAndSet(false, true)) {
            try {
                JSONObject busy = new JSONObject();
                busy.put("status", "busy");
                busy.put("message", "Восстановление обложек уже выполняется…");
                emitCoverEvent(callback, busy);
            } catch (Exception ignored) {}
            return;
        }

        coverRestorePool.execute(() -> {
            int checked = 0;
            int restored = 0;
            int embeddedRestored = 0;
            int onlineRestored = 0;
            boolean online = isNetworkAvailable();
            try {
                File coversDir = new File(appContext.getFilesDir(), "covers");
                int total = tracksJson.length();
                for (int i = 0; i < total; i++) {
                    JSONObject tr = tracksJson.optJSONObject(i);
                    if (tr == null) continue;
                    String id = tr.optString("id", "");
                    String uri = tr.optString("uri", "");
                    long albumId = tr.optLong("albumId", -1L);
                    String currentArtUrl = tr.optString("artUrl", "");
                    String title = tr.optString("title", "").trim();
                    String artist = tr.optString("artist", "").trim();
                    String album = tr.optString("album", "").trim();
                    String fileName = tr.optString("fileName", "").trim();
                    if (id.isEmpty() || uri.isEmpty()) continue;

                    // Check if existing custom_art file is still intact on disk
                    if (!forceRecheckAll && currentArtUrl.contains("/custom_art/")) {
                        String fn = currentArtUrl.substring(currentArtUrl.lastIndexOf("/custom_art/") + "/custom_art/".length());
                        int qIdx = fn.indexOf('?');
                        if (qIdx >= 0) fn = fn.substring(0, qIdx);
                        fn = fn.replaceAll("[^a-zA-Z0-9._-]", "");
                        if (!fn.isEmpty()) {
                            File existing = new File(coversDir, fn);
                            if (existing.exists() && existing.length() >= 32) {
                                continue;
                            }
                        }
                    }

                    if (!forceRecheckAll && currentArtUrl.contains("&cv=209")
                            && MediaScanner.hasDirectEmbeddedCover(appContext, uri, albumId)) {
                        continue;
                    }

                    checked++;

                    // LAYER 1: Offline direct container inspection (fMP4 'covr', ID3 'APIC', FLAC 'PICTURE')
                    if (MediaScanner.hasDirectEmbeddedCover(appContext, uri, albumId)) {
                        String freshArtUrl = MediaScanner.buildArtUrl(uri, albumId) + "&cv=209";
                        // Only emit update if track didn't already have this exact live artUrl, or if forceRecheckAll
                        restored++;
                        embeddedRestored++;
                        JSONObject ev = new JSONObject();
                        ev.put("status", "restored");
                        ev.put("id", id);
                        ev.put("artUrl", freshArtUrl);
                        ev.put("source", "embedded");
                        ev.put("checked", checked);
                        ev.put("total", total);
                        emitCoverEvent(callback, ev);
                        continue;
                    }

                    // LAYER 2: Online artwork lookup for containers without embedded covers (e.g. .ogg / .opus)
                    if (!online) continue;

                    String bestRemoteArt = findBestArtworkUrlOnline(title, artist, album, fileName);
                    if (bestRemoteArt != null && !bestRemoteArt.isEmpty()) {
                        SavedArtwork downloaded = saveAndDecodeRemoteArtwork(bestRemoteArt, null);
                        if (downloaded != null && downloaded.jpegBytes != null && downloaded.jpegBytes.length >= 32) {
                            String resolvedArtUrl = null;
                            if (trySilentEmbedCoverIntoTrackUri(uri, albumId, fileName, title, artist, album, downloaded)) {
                                resolvedArtUrl = MediaScanner.buildArtUrl(uri, albumId) + "&cv=" + (System.currentTimeMillis() % 1000000);
                            } else {
                                String detName = "dl_cov_r_" + Math.abs((id + "|" + uri).hashCode()) + ".jpg";
                                String savedCustomUrl = writeFallbackCoverFileNamed(downloaded.jpegBytes, detName);
                                if (savedCustomUrl != null && !savedCustomUrl.isEmpty()) {
                                    resolvedArtUrl = savedCustomUrl + "?t=" + (System.currentTimeMillis() % 100000);
                                }
                            }
                            if (resolvedArtUrl != null && !resolvedArtUrl.isEmpty()) {
                                restored++;
                                onlineRestored++;
                                JSONObject ev = new JSONObject();
                                ev.put("status", "restored");
                                ev.put("id", id);
                                ev.put("artUrl", resolvedArtUrl);
                                ev.put("source", "online");
                                ev.put("checked", checked);
                                ev.put("total", total);
                                emitCoverEvent(callback, ev);
                            }
                        }
                    }
                }
            } catch (Throwable ignored) {
            } finally {
                coverRestoreRunning.set(false);
                emitCoverEvent(callback, buildCoverDoneEvent(checked, restored, embeddedRestored, onlineRestored, online));
            }
        });
    }

    private JSONObject buildCoverDoneEvent(int checked, int restored, int embeddedCount, int onlineCount, boolean online) {
        JSONObject done = new JSONObject();
        try {
            done.put("status", "done");
            done.put("checkedCount", checked);
            done.put("restoredCount", restored);
            done.put("embeddedCount", embeddedCount);
            done.put("onlineCount", onlineCount);
            done.put("online", online);
        } catch (Exception ignored) {}
        return done;
    }

    private void emitCoverEvent(CoverRestoreCallback cb, JSONObject ev) {
        if (cb == null || ev == null) return;
        mainHandler.post(() -> cb.onCoverEvent(ev));
    }

    private String findBestArtworkUrlOnline(String title, String artist, String album, String fileName) {
        String cleanTitle = title != null ? title.trim() : "";
        String cleanArtist = artist != null ? artist.trim() : "";
        if (cleanArtist.equalsIgnoreCase("Неизвестный исполнитель")
                || cleanArtist.equalsIgnoreCase("Unknown artist")
                || cleanArtist.equalsIgnoreCase("<unknown>")) {
            cleanArtist = "";
        }
        if (cleanTitle.isEmpty() && fileName != null && !fileName.isEmpty()) {
            cleanTitle = fileName.replaceFirst("\\.[^.]+$", "").replace('_', ' ').trim();
        }
        if (cleanTitle.isEmpty()) return null;

        // If title already contains "Artist - Title" and artist is empty, split for better scoring
        if (cleanArtist.isEmpty() && cleanTitle.contains(" - ")) {
            int dash = cleanTitle.indexOf(" - ");
            String maybeArtist = cleanTitle.substring(0, dash).trim();
            String maybeTitle = cleanTitle.substring(dash + 3).trim();
            if (!maybeArtist.isEmpty() && !maybeTitle.isEmpty()) {
                cleanArtist = maybeArtist;
                cleanTitle = maybeTitle;
            }
        }

        String searchQuery = (cleanArtist.isEmpty() ? cleanTitle : (cleanArtist + " " + cleanTitle)).trim();
        String albumLower = album != null ? album.toLowerCase(Locale.US) : "";

        // 1. If track originally came from a specific platform (SoundCloud / YouTube Music / Bandcamp / Hitmotop),
        //    check that exact platform first so remixes, covers & exclusives get their exact original artwork!
        if (albumLower.contains("youtube")) {
            String ytmArt = pickBestProviderArt("ytmusic", searchQuery, cleanTitle, cleanArtist);
            if (ytmArt != null) return ytmArt;
        } else if (albumLower.contains("soundcloud")) {
            String scArt = pickBestProviderArt("soundcloud", searchQuery, cleanTitle, cleanArtist);
            if (scArt != null) return scArt;
        } else if (albumLower.contains("bandcamp")) {
            String bcArt = pickBestProviderArt("bandcamp", searchQuery, cleanTitle, cleanArtist);
            if (bcArt != null) return bcArt;
        } else if (albumLower.contains("hitmo")) {
            String hmArt = pickBestProviderArt("hitmotop", searchQuery, cleanTitle, cleanArtist);
            if (hmArt != null) return hmArt;
        }

        // 2. Fast VPN-free catalog lookups (iTunes 600x600 + Deezer XL + Hitmotop + Bandcamp)
        String itunesArt = queryItunesCoverUrl(searchQuery, cleanTitle, cleanArtist);
        if (itunesArt != null) return itunesArt;

        String deezerArt = queryDeezerCoverUrl(searchQuery, cleanTitle, cleanArtist);
        if (deezerArt != null) return deezerArt;

        if (!albumLower.contains("hitmo")) {
            String hmArt = pickBestProviderArt("hitmotop", searchQuery, cleanTitle, cleanArtist);
            if (hmArt != null) return hmArt;
        }
        if (!albumLower.contains("youtube")) {
            String ytmArt = pickBestProviderArt("ytmusic", searchQuery, cleanTitle, cleanArtist);
            if (ytmArt != null) return ytmArt;
        }
        if (!albumLower.contains("soundcloud")) {
            String scArt = pickBestProviderArt("soundcloud", searchQuery, cleanTitle, cleanArtist);
            if (scArt != null) return scArt;
        }
        if (!albumLower.contains("bandcamp")) {
            String bcArt = pickBestProviderArt("bandcamp", searchQuery, cleanTitle, cleanArtist);
            if (bcArt != null) return bcArt;
        }
        return null;
    }

    private String pickBestProviderArt(String provider, String query, String targetTitle, String targetArtist) {
        try {
            List<RankedTrack> list = null;
            if ("ytmusic".equals(provider)) {
                list = queryYouTubeMusicTracks(query, FAST_YTM_TIMEOUT_MS);
            } else if ("soundcloud".equals(provider)) {
                list = querySoundCloudTracks(query, FAST_SC_TIMEOUT_MS);
            } else if ("bandcamp".equals(provider)) {
                list = queryBandcampTracks(query);
            } else if ("hitmotop".equals(provider)) {
                list = queryHitmotopTracks(query, false);
            }
            if (list == null || list.isEmpty()) return null;

            String bestUrl = null;
            int bestScore = -1;
            int limit = Math.min(10, list.size());
            for (int i = 0; i < limit; i++) {
                JSONObject it = list.get(i).item;
                if (it == null) continue;
                String art = it.optString("artUrl", "").trim();
                if (!art.startsWith("https://")) continue;
                int sc = scoreCoverCandidate(
                        targetTitle,
                        targetArtist,
                        it.optString("title", ""),
                        it.optString("artist", "")
                );
                if (sc > bestScore) {
                    bestScore = sc;
                    bestUrl = art;
                }
            }
            return bestScore >= 25 ? bestUrl : null;
        } catch (Throwable ignored) {
            return null;
        }
    }

    private String queryItunesCoverUrl(String query, String targetTitle, String targetArtist) {
        try {
            String url = "https://itunes.apple.com/search?media=music&entity=song&limit=8&term="
                    + URLEncoder.encode(query, "UTF-8");
            String body = fetchTextSafe(url, null, 5000, 6500);
            if (body == null || body.isEmpty()) return null;
            JSONObject root = new JSONObject(body);
            JSONArray results = root.optJSONArray("results");
            if (results == null || results.length() == 0) return null;

            String bestUrl = null;
            int bestScore = -1;
            for (int i = 0; i < results.length(); i++) {
                JSONObject r = results.optJSONObject(i);
                if (r == null) continue;
                String art100 = r.optString("artworkUrl100", "").trim();
                if (!art100.startsWith("https://")) continue;
                int sc = scoreCoverCandidate(
                        targetTitle,
                        targetArtist,
                        r.optString("trackName", ""),
                        r.optString("artistName", "")
                );
                if (sc > bestScore) {
                    bestScore = sc;
                    bestUrl = art100.replace("100x100bb", "600x600bb");
                }
            }
            return bestScore >= 30 ? bestUrl : null;
        } catch (Throwable ignored) {
            return null;
        }
    }

    private String queryDeezerCoverUrl(String query, String targetTitle, String targetArtist) {
        try {
            String url = "https://api.deezer.com/search?limit=6&q=" + URLEncoder.encode(query, "UTF-8");
            String body = fetchTextSafe(url, null, 5000, 6500);
            if (body == null || body.isEmpty()) return null;
            JSONObject root = new JSONObject(body);
            JSONArray data = root.optJSONArray("data");
            if (data == null || data.length() == 0) return null;

            String bestUrl = null;
            int bestScore = -1;
            for (int i = 0; i < data.length(); i++) {
                JSONObject r = data.optJSONObject(i);
                if (r == null) continue;
                JSONObject albumObj = r.optJSONObject("album");
                JSONObject artistObj = r.optJSONObject("artist");
                if (albumObj == null) continue;
                String cover = albumObj.optString("cover_big", albumObj.optString("cover_medium", "")).trim();
                if (!cover.startsWith("https://")) continue;
                int sc = scoreCoverCandidate(
                        targetTitle,
                        targetArtist,
                        r.optString("title", ""),
                        artistObj != null ? artistObj.optString("name", "") : ""
                );
                if (sc > bestScore) {
                    bestScore = sc;
                    bestUrl = cover;
                }
            }
            return bestScore >= 30 ? bestUrl : null;
        } catch (Throwable ignored) {
            return null;
        }
    }

    private static int scoreCoverCandidate(String targetTitle, String targetArtist, String candTitle, String candArtist) {
        String tt = normalizeMatchTokens(targetTitle);
        String ta = normalizeMatchTokens(targetArtist);
        String ct = normalizeMatchTokens(candTitle);
        String ca = normalizeMatchTokens(candArtist);
        String combinedCand = (ca + " " + ct).trim();
        if (tt.isEmpty() || combinedCand.isEmpty()) return 0;

        int score = 0;
        if (ct.equals(tt)) {
            score += 65;
        } else if (ct.contains(tt) || tt.contains(ct)) {
            score += 45;
        } else {
            String[] tWords = tt.split("\\s+");
            int hits = 0;
            for (String w : tWords) {
                if (w.length() >= 2 && combinedCand.contains(w)) hits++;
            }
            if (tWords.length > 0) {
                score += (hits * 40) / tWords.length;
            }
        }

        if (!ta.isEmpty()) {
            if (ca.equals(ta)) {
                score += 40;
            } else if (ca.contains(ta) || ta.contains(ca) || combinedCand.contains(ta)) {
                score += 28;
            } else {
                String[] aWords = ta.split("\\s+");
                int aHits = 0;
                for (String w : aWords) {
                    if (w.length() >= 2 && combinedCand.contains(w)) aHits++;
                }
                if (aHits == 0) {
                    score -= 18;
                } else {
                    score += (aHits * 22) / aWords.length;
                }
            }
        }
        return score;
    }

    private static String normalizeMatchTokens(String s) {
        if (s == null) return "";
        return s.toLowerCase(Locale.ROOT)
                .replace('ё', 'е')
                .replaceAll("\\((?:official|audio|video|lyric|lyrics|visualizer|hd|hq|4k)[^)]*\\)", " ")
                .replaceAll("\\[(?:official|audio|video|lyric|lyrics|visualizer|hd|hq|4k)[^\\]]*\\]", " ")
                .replaceAll("[^\\p{L}\\p{N}]+", " ")
                .trim();
    }

    // ==================== INTERACTIVE ONLINE COVER ART SEARCH & FETCH (v1.9.52) ====================

    private static class ScoredCoverItem {
        final JSONObject item;
        final int score;

        ScoredCoverItem(JSONObject item, int score) {
            this.item = item;
            this.score = score;
        }
    }

    public void searchCoversAsync(final String rawQuery, final SearchCallback callback) {
        searchPool.execute(() -> {
            JSONObject out = new JSONObject();
            try {
                final String q = rawQuery != null ? rawQuery.trim() : "";
                if (q.isEmpty()) {
                    out.put("ok", false);
                    out.put("error", "Введите название трека или исполнителя");
                    out.put("items", new JSONArray());
                    callback.onResult(out);
                    return;
                }
                if (!isNetworkAvailable()) {
                    out.put("ok", false);
                    out.put("online", false);
                    out.put("error", "Нет подключения к интернету");
                    out.put("items", new JSONArray());
                    callback.onResult(out);
                    return;
                }

                // Direct HTTPS image URL or music platform link pasted into cover search
                if (q.startsWith("https://")
                        || q.regionMatches(true, 0, "spotify:", 0, 8)
                        || q.regionMatches(true, 0, "open.spotify.com/", 0, 17)
                        || q.regionMatches(true, 0, "spotify.link/", 0, 13)) {
                    String cleanUrl = extractCleanHttpsUrl(q);
                    JSONArray items = new JSONArray();
                    Set<String> seen = new HashSet<>();
                    try {
                        JSONArray resolved = resolveAnySupportedUrlItems(cleanUrl);
                        if (resolved != null) {
                            for (int i = 0; i < resolved.length() && items.length() < 18; i++) {
                                JSONObject tr = resolved.optJSONObject(i);
                                if (tr == null) continue;
                                String art = tr.optString("artUrl", "").trim();
                                if (art.startsWith("https://") && seen.add(art)) {
                                    JSONObject c = new JSONObject();
                                    c.put("id", "url_cov_" + i);
                                    c.put("title", tr.optString("title", "Обложка по ссылке"));
                                    c.put("artist", tr.optString("artist", ""));
                                    c.put("source", tr.optString("platformName", "Ссылка"));
                                    c.put("thumbUrl", art);
                                    c.put("artUrl", art);
                                    items.put(c);
                                }
                            }
                        }
                    } catch (Throwable ignored) {}

                    if (cleanUrl.startsWith("https://") && seen.add(cleanUrl)) {
                        String host = "";
                        try { host = new URL(cleanUrl).getHost(); } catch (Exception ignored) {}
                        JSONObject direct = new JSONObject();
                        direct.put("id", "direct_img_0");
                        direct.put("title", "Прямое изображение");
                        direct.put("artist", host);
                        direct.put("source", "HTTPS");
                        direct.put("thumbUrl", cleanUrl);
                        direct.put("artUrl", cleanUrl);
                        items.put(direct);
                    }
                    out.put("ok", true);
                    out.put("online", true);
                    out.put("query", q);
                    out.put("items", items);
                    callback.onResult(out);
                    return;
                }

                // Split "Artist - Title" / "Artist — Title" if present for sharper relevance scoring
                String targetArtist = "";
                String targetTitle = q;
                Matcher splitM = Pattern.compile("^(.+?)\\s+[-—–]\\s+(.+)$").matcher(q);
                if (splitM.matches()) {
                    targetArtist = splitM.group(1).trim();
                    targetTitle = splitM.group(2).trim();
                }
                final String fTitle = targetTitle;
                final String fArtist = targetArtist;
                final String cleanSearchTerm = (fArtist.isEmpty() ? fTitle : (fArtist + " " + fTitle)).trim();

                List<Callable<List<ScoredCoverItem>>> tasks = new ArrayList<>();
                tasks.add(() -> queryItunesCoverItems(cleanSearchTerm, fTitle, fArtist));
                tasks.add(() -> queryDeezerCoverItems(cleanSearchTerm, fTitle, fArtist));
                tasks.add(() -> queryProviderCoverItems("hitmotop", cleanSearchTerm, fTitle, fArtist));
                tasks.add(() -> queryProviderCoverItems("bandcamp", cleanSearchTerm, fTitle, fArtist));
                tasks.add(() -> queryProviderCoverItems("ytmusic", cleanSearchTerm, fTitle, fArtist));
                tasks.add(() -> queryProviderCoverItems("soundcloud", cleanSearchTerm, fTitle, fArtist));

                List<Future<List<ScoredCoverItem>>> futures = new ArrayList<>();
                for (Callable<List<ScoredCoverItem>> task : tasks) {
                    futures.add(searchPool.submit(task));
                }

                long deadlineNs = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(5200);
                List<ScoredCoverItem> merged = new ArrayList<>();
                for (Future<List<ScoredCoverItem>> fut : futures) {
                    long remNs = deadlineNs - System.nanoTime();
                    try {
                        List<ScoredCoverItem> part = remNs > 0
                                ? fut.get(remNs, TimeUnit.NANOSECONDS)
                                : (fut.isDone() ? fut.get() : null);
                        if (part != null) merged.addAll(part);
                    } catch (Throwable ignored) {
                        fut.cancel(true);
                    }
                }

                Collections.sort(merged, (a, b) -> Integer.compare(b.score, a.score));

                JSONArray items = new JSONArray();
                Set<String> seenUrls = new HashSet<>();
                for (ScoredCoverItem sc : merged) {
                    if (items.length() >= 24) break;
                    if (sc == null || sc.item == null) continue;
                    String artUrl = sc.item.optString("artUrl", "").trim();
                    if (!artUrl.startsWith("https://")) continue;
                    String dedupeKey = artUrl.replaceFirst("\\?.*$", "").toLowerCase(Locale.US);
                    if (!seenUrls.add(dedupeKey)) continue;
                    items.put(sc.item);
                }

                out.put("ok", true);
                out.put("online", true);
                out.put("query", q);
                out.put("items", items);
            } catch (Throwable e) {
                try {
                    out.put("ok", false);
                    out.put("online", true);
                    out.put("error", e.getMessage() != null ? e.getMessage() : "Ошибка поиска обложек");
                    out.put("items", new JSONArray());
                } catch (JSONException ignored) {}
            }
            callback.onResult(out);
        });
    }

    private List<ScoredCoverItem> queryItunesCoverItems(String query, String targetTitle, String targetArtist) {
        List<ScoredCoverItem> out = new ArrayList<>();
        Set<String> seenBase = new HashSet<>();
        String[] entities = new String[]{"song", "album"};
        for (String entity : entities) {
            try {
                int lim = "song".equals(entity) ? 10 : 6;
                String url = "https://itunes.apple.com/search?media=music&entity=" + entity
                        + "&limit=" + lim + "&term=" + URLEncoder.encode(query, "UTF-8");
                String body = fetchTextSafe(url, null, 4000, 4800);
                if (body == null || body.isEmpty()) continue;
                JSONObject root = new JSONObject(body);
                JSONArray results = root.optJSONArray("results");
                if (results == null) continue;
                for (int i = 0; i < results.length(); i++) {
                    JSONObject r = results.optJSONObject(i);
                    if (r == null) continue;
                    String art100 = r.optString("artworkUrl100", "").trim();
                    if (!art100.startsWith("https://")) continue;
                    String baseKey = art100.replace("100x100bb", "");
                    if (!seenBase.add(baseKey)) continue;

                    String title = r.optString("trackName", r.optString("collectionName", "")).trim();
                    String artist = r.optString("artistName", "").trim();
                    String album = r.optString("collectionName", "").trim();
                    String thumbUrl = art100.replace("100x100bb", "300x300bb");
                    String hdUrl = art100.replace("100x100bb", "600x600bb");

                    int sc = scoreCoverCandidate(targetTitle, targetArtist, title.isEmpty() ? album : title, artist) + 18;
                    JSONObject item = new JSONObject();
                    item.put("id", "it_" + entity + "_" + i + "_" + Math.abs(hdUrl.hashCode()));
                    item.put("title", title.isEmpty() ? album : title);
                    item.put("artist", artist);
                    item.put("album", album);
                    item.put("source", "iTunes HD");
                    item.put("thumbUrl", thumbUrl);
                    item.put("artUrl", hdUrl);
                    out.add(new ScoredCoverItem(item, sc - i));
                }
            } catch (Throwable ignored) {}
        }
        return out;
    }

    private List<ScoredCoverItem> queryDeezerCoverItems(String query, String targetTitle, String targetArtist) {
        List<ScoredCoverItem> out = new ArrayList<>();
        try {
            String url = "https://api.deezer.com/search?limit=12&q=" + URLEncoder.encode(query, "UTF-8");
            String body = fetchTextSafe(url, null, 4000, 4800);
            if (body == null || body.isEmpty()) return out;
            JSONObject root = new JSONObject(body);
            JSONArray data = root.optJSONArray("data");
            if (data == null) return out;

            Set<Long> seenAlbums = new HashSet<>();
            for (int i = 0; i < data.length(); i++) {
                JSONObject r = data.optJSONObject(i);
                if (r == null) continue;
                JSONObject albumObj = r.optJSONObject("album");
                JSONObject artistObj = r.optJSONObject("artist");
                if (albumObj == null) continue;
                long albId = albumObj.optLong("id", 0L);
                if (albId > 0 && !seenAlbums.add(albId)) continue;

                String hdUrl = albumObj.optString("cover_xl", "").trim();
                if (!hdUrl.startsWith("https://")) {
                    hdUrl = albumObj.optString("cover_big", "").trim();
                }
                if (!hdUrl.startsWith("https://")) continue;
                String thumbUrl = albumObj.optString("cover_medium", hdUrl).trim();
                if (!thumbUrl.startsWith("https://")) thumbUrl = hdUrl;

                String title = r.optString("title", "").trim();
                String artist = artistObj != null ? artistObj.optString("name", "").trim() : "";
                String album = albumObj.optString("title", "").trim();
                int sc = scoreCoverCandidate(targetTitle, targetArtist, title, artist) + 16;

                JSONObject item = new JSONObject();
                item.put("id", "dz_" + (albId > 0 ? albId : i));
                item.put("title", title.isEmpty() ? album : title);
                item.put("artist", artist);
                item.put("album", album);
                item.put("source", "Deezer HD");
                item.put("thumbUrl", thumbUrl);
                item.put("artUrl", hdUrl);
                out.add(new ScoredCoverItem(item, sc - i));
            }
        } catch (Throwable ignored) {}
        return out;
    }

    private List<ScoredCoverItem> queryProviderCoverItems(
            String provider,
            String query,
            String targetTitle,
            String targetArtist
    ) {
        List<ScoredCoverItem> out = new ArrayList<>();
        try {
            List<RankedTrack> list = null;
            String sourceLabel = "Web";
            int squareBonus = 8;
            if ("ytmusic".equals(provider)) {
                list = queryYouTubeMusicTracks(query, FAST_YTM_TIMEOUT_MS);
                sourceLabel = "YT Music";
                squareBonus = 4;
            } else if ("soundcloud".equals(provider)) {
                list = querySoundCloudTracks(query, FAST_SC_TIMEOUT_MS);
                sourceLabel = "SoundCloud";
                squareBonus = 10;
            } else if ("bandcamp".equals(provider)) {
                list = queryBandcampTracks(query);
                sourceLabel = "Bandcamp";
                squareBonus = 12;
            } else if ("hitmotop".equals(provider)) {
                list = queryHitmotopTracks(query, false);
                sourceLabel = "Hitmotop";
                squareBonus = 9;
            }
            if (list == null || list.isEmpty()) return out;

            int lim = Math.min(8, list.size());
            Set<String> seen = new HashSet<>();
            for (int i = 0; i < lim; i++) {
                JSONObject it = list.get(i).item;
                if (it == null) continue;
                String art = it.optString("artUrl", "").trim();
                if (!art.startsWith("https://")) continue;
                if ("soundcloud".equals(provider)) {
                    art = art.replace("-large.", "-t500x500.");
                }
                if (!seen.add(art)) continue;

                String title = it.optString("title", "").trim();
                String artist = it.optString("artist", "").trim();
                int sc = scoreCoverCandidate(targetTitle, targetArtist, title, artist) + squareBonus;

                JSONObject item = new JSONObject();
                item.put("id", provider + "_cov_" + i + "_" + Math.abs(art.hashCode()));
                item.put("title", title);
                item.put("artist", artist);
                item.put("album", "");
                item.put("source", sourceLabel);
                item.put("thumbUrl", art);
                item.put("artUrl", art);
                out.add(new ScoredCoverItem(item, sc - i));
            }
        } catch (Throwable ignored) {}
        return out;
    }

    public void fetchRemoteCoverDataUrlAsync(final String artUrl, final SearchCallback callback) {
        searchPool.execute(() -> {
            JSONObject out = new JSONObject();
            try {
                String cleanUrl = extractCleanHttpsUrl(artUrl);
                if (!cleanUrl.startsWith("https://")) {
                    out.put("ok", false);
                    out.put("error", "Некорректная HTTPS-ссылка на обложку");
                    callback.onResult(out);
                    return;
                }
                SavedArtwork saved = saveAndDecodeRemoteArtwork(cleanUrl, null);
                if (saved == null || saved.jpegBytes == null || saved.jpegBytes.length < 32) {
                    out.put("ok", false);
                    out.put("error", "Не удалось загрузить изображение обложки");
                    callback.onResult(out);
                    return;
                }
                String rawB64 = "data:image/jpeg;base64,"
                        + Base64.encodeToString(saved.jpegBytes, Base64.NO_WRAP);
                String squareB64 = rawB64;
                if (Math.abs(saved.width - saved.height) > 4) {
                    Bitmap bmp = BitmapFactory.decodeByteArray(saved.jpegBytes, 0, saved.jpegBytes.length);
                    if (bmp != null) {
                        int w = bmp.getWidth();
                        int h = bmp.getHeight();
                        int side = Math.min(w, h);
                        if (side > 0) {
                            Bitmap sq = Bitmap.createBitmap(
                                    bmp,
                                    Math.max(0, (w - side) / 2),
                                    Math.max(0, (h - side) / 2),
                                    side,
                                    side
                            );
                            ByteArrayOutputStream sqBos = new ByteArrayOutputStream(96 * 1024);
                            sq.compress(Bitmap.CompressFormat.JPEG, 90, sqBos);
                            byte[] sqBytes = sqBos.toByteArray();
                            if (sqBytes.length >= 32) {
                                squareB64 = "data:image/jpeg;base64,"
                                        + Base64.encodeToString(sqBytes, Base64.NO_WRAP);
                            }
                            if (sq != bmp) sq.recycle();
                        }
                        bmp.recycle();
                    }
                }
                out.put("ok", true);
                out.put("rawDataUrl", rawB64);
                out.put("squareDataUrl", squareB64);
                out.put("width", saved.width);
                out.put("height", saved.height);
            } catch (Throwable e) {
                try {
                    out.put("ok", false);
                    out.put("error", e.getMessage() != null ? e.getMessage() : "Ошибка загрузки обложки");
                } catch (JSONException ignored) {}
            }
            callback.onResult(out);
        });
    }

    // ==================== MULTI-SOURCE LYRICS ENGINE (SERVICE + LRCLIB + NETEASE + OVH) ====================

    private static class ResolvedLyrics {
        final String text;
        final String source;
        final boolean isSynced;

        ResolvedLyrics(String text, String source, boolean isSynced) {
            this.text = text != null ? text.trim() : "";
            this.source = source != null ? source : "";
            this.isSynced = isSynced;
        }
    }

    private static class RankedLyricsItem {
        final int score;
        final JSONObject json;

        RankedLyricsItem(int score, JSONObject json) {
            this.score = score;
            this.json = json;
        }
    }

    private static boolean containsLrcTimestamps(String text) {
        if (text == null || text.length() < 7) return false;
        return Pattern.compile("\\[\\d{1,2}:\\d{2}(?:[.:]\\d{1,3})?\\]").matcher(text).find();
    }

    private static String cleanHtmlToPlainLyrics(String rawHtml) {
        if (rawHtml == null || rawHtml.isEmpty()) return "";
        String s = rawHtml
                .replaceAll("(?i)<br\\s*/?>", "\n")
                .replaceAll("(?i)</p>", "\n\n")
                .replaceAll("<[^>]+>", "");
        s = unescapeHtmlEntities(s);
        return s.replace("\r\n", "\n").replace('\r', '\n').replaceAll("\n{3,}", "\n\n").trim();
    }

    private static String stripLrcTimestamps(String raw) {
        if (raw == null || raw.isEmpty()) return "";
        String[] lines = raw.replace("\r\n", "\n").replace('\r', '\n').split("\n");
        StringBuilder sb = new StringBuilder();
        for (String line : lines) {
            String trimmed = line.trim();
            if (trimmed.matches("^\\[(?:ti|ar|al|by|offset|length|re|ve):.*\\]$")) continue;
            String plain = trimmed.replaceAll("\\[\\d{1,2}:\\d{2}(?:[.:]\\d{1,3})?\\]", "").trim();
            if (!plain.isEmpty()) {
                if (sb.length() > 0) sb.append('\n');
                sb.append(plain);
            }
        }
        return sb.toString().trim();
    }

    private static String cleanNetEaseLrc(String lrc) {
        if (lrc == null || lrc.isEmpty()) return "";
        String[] lines = lrc.replace("\r\n", "\n").replace('\r', '\n').split("\n");
        StringBuilder sb = new StringBuilder();
        for (String line : lines) {
            String trimmed = line.trim();
            if (trimmed.isEmpty()) continue;
            if (trimmed.matches("^\\[(?:Verse|Chorus|Intro|Outro|Bridge|Pre-Chorus|Hook|Instrumental|Solo|Куплет|Припев|Вступление|Проигрыш)[^\\]]*\\]$")) {
                continue;
            }
            String plain = trimmed.replaceAll("\\[\\d{1,2}:\\d{2}(?:[.:]\\d{1,3})?\\]", "").trim();
            if (plain.startsWith("作词") || plain.startsWith("作曲") || plain.startsWith("编曲")
                    || plain.startsWith("制作人") || plain.startsWith("混音") || plain.startsWith("母带")) {
                continue;
            }
            if (sb.length() > 0) sb.append('\n');
            sb.append(trimmed);
        }
        return sb.toString().trim();
    }

    private static String[] normalizeLyricsTitleAndArtist(String rawTitle, String rawArtist) {
        String t = rawTitle != null ? rawTitle.trim() : "";
        String a = (rawArtist != null && !rawArtist.contains("Неизвестный")) ? rawArtist.trim() : "";
        t = t.replaceAll("(?i)\\.(mp3|m4a|flac|ogg|wav|aac|opus)$", "").trim();
        t = t.replaceAll("(?i)[\\(\\[](?:official\\s*(?:music\\s*)?(?:video|audio|lyric[s]?)|lyric[s]?\\s*video|audio|visualizer|hd|4k|hq|remaster(?:ed)?[^\\)\\]]*)[\\)\\]]", "").trim();
        if (a.isEmpty()) {
            int dash = t.indexOf(" - ");
            if (dash < 0) dash = t.indexOf(" — ");
            if (dash < 0) dash = t.indexOf(" – ");
            if (dash > 1 && dash + 3 < t.length()) {
                a = t.substring(0, dash).trim();
                t = t.substring(dash + 3).trim();
            }
        } else if (t.toLowerCase(Locale.ROOT).startsWith((a + " - ").toLowerCase(Locale.ROOT))) {
            t = t.substring(a.length() + 3).trim();
        }
        t = t.replaceAll("\\s{2,}", " ").trim();
        a = a.replaceAll("\\s{2,}", " ").trim();
        return new String[]{t, a};
    }

    private static String formatLrcTimeTag(long ms) {
        long clamped = Math.max(0L, ms);
        long totalCentis = (clamped + 5L) / 10L;
        long mins = totalCentis / 6000L;
        long secs = (totalCentis / 100L) % 60L;
        long centis = totalCentis % 100L;
        return String.format(Locale.US, "[%02d:%02d.%02d]", mins, secs, centis);
    }

    private ResolvedLyrics fetchYtMusicTrackLyrics(String videoId, int timeoutMs) {
        if (videoId == null || videoId.isEmpty()) return null;
        try {
            JSONObject client = new JSONObject();
            client.put("clientName", "WEB_REMIX");
            client.put("clientVersion", "1.20241118.01.00");
            client.put("hl", appLangCode());
            client.put("gl", "US");
            JSONObject ctx = new JSONObject();
            ctx.put("client", client);

            JSONObject nextBody = new JSONObject();
            nextBody.put("context", ctx);
            nextBody.put("videoId", videoId);
            String nextRaw = postInnerTubeJson(
                    "https://music.youtube.com/youtubei/v1/next?prettyPrint=false",
                    nextBody.toString(),
                    USER_AGENT,
                    "https://music.youtube.com",
                    null,
                    timeoutMs
            );
            Matcher m = Pattern.compile("\"browseId\"\\s*:\\s*\"(MPLYt_[^\"]+)\"").matcher(nextRaw);
            if (!m.find()) return null;
            String browseId = m.group(1);

            JSONObject browseBody = new JSONObject();
            browseBody.put("context", ctx);
            browseBody.put("browseId", browseId);
            String browseRaw = postInnerTubeJson(
                    "https://music.youtube.com/youtubei/v1/browse?prettyPrint=false",
                    browseBody.toString(),
                    USER_AGENT,
                    "https://music.youtube.com",
                    null,
                    timeoutMs
            );

            // 1. Check timedLyricsData if present
            if (browseRaw.contains("\"timedLyricsData\"")) {
                Matcher tm = Pattern.compile("\"timedLyricsData\"\\s*:\\s*(\\[[\\s\\S]*?\\])\\s*[,}]").matcher(browseRaw);
                if (tm.find()) {
                    try {
                        JSONArray arr = new JSONArray(tm.group(1));
                        StringBuilder lrcSb = new StringBuilder();
                        for (int i = 0; i < arr.length(); i++) {
                            JSONObject row = arr.optJSONObject(i);
                            if (row == null) continue;
                            String line = row.optString("lyricLine", "").trim();
                            JSONObject cue = row.optJSONObject("cueRange");
                            long startMs = cue != null ? cue.optLong("startTimeMilliseconds", -1L) : -1L;
                            if (!line.isEmpty() && startMs >= 0L) {
                                if (lrcSb.length() > 0) lrcSb.append('\n');
                                lrcSb.append(formatLrcTimeTag(startMs)).append(' ').append(line);
                            }
                        }
                        if (lrcSb.length() > 24) {
                            return new ResolvedLyrics(lrcSb.toString(), "YT Music", true);
                        }
                    } catch (Exception ignored) {}
                }
            }

            // 2. Fallback to descriptionShelfRenderer plain lyrics
            Matcher dm = Pattern.compile("\"description\"\\s*:\\s*\\{\"runs\"\\s*:\\s*\\[\\{\"text\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)+)\"").matcher(browseRaw);
            if (dm.find()) {
                String decoded = new JSONArray("[\"" + dm.group(1) + "\"]").optString(0, "").trim();
                if (decoded.length() > 20) {
                    return new ResolvedLyrics(decoded, "YT Music", containsLrcTimestamps(decoded));
                }
            }
        } catch (Throwable ignored) {}
        return null;
    }

    private ResolvedLyrics fetchAutoLyricsOnDownload(
            String proto,
            String transcodingUrl,
            String trackAuth,
            String platformName,
            String title,
            String artist,
            String album,
            long durationMs
    ) {
        ResolvedLyrics servicePlain = null;
        try {
            if ("bandcamp_page".equalsIgnoreCase(proto)) {
                CachedBandcampStream cbs = bandcampStreamCache.get(transcodingUrl);
                if (cbs != null && cbs.lyrics != null && cbs.lyrics.length() > 16) {
                    boolean synced = containsLrcTimestamps(cbs.lyrics);
                    ResolvedLyrics bcLyr = new ResolvedLyrics(cbs.lyrics, "Bandcamp", synced);
                    if (synced) return bcLyr;
                    servicePlain = bcLyr;
                }
            } else if ("ytmusic".equalsIgnoreCase(proto)) {
                String vid = extractYouTubeVideoId(trackAuth != null && !trackAuth.isEmpty() ? trackAuth : transcodingUrl);
                if (vid.isEmpty()) vid = extractYouTubeVideoId(transcodingUrl);
                if (!vid.isEmpty()) {
                    ResolvedLyrics ytmLyr = fetchYtMusicTrackLyrics(vid, 4200);
                    if (ytmLyr != null && !ytmLyr.text.isEmpty()) {
                        if (ytmLyr.isSynced) return ytmLyr;
                        servicePlain = ytmLyr;
                    }
                }
            }
        } catch (Throwable ignored) {}

        String[] normMeta = normalizeLyricsTitleAndArtist(title, artist);
        final String normTitle = normMeta[0];
        final String normArtist = normMeta[1];

        // Prioritize genuine time-synced [mm:ss.xx] LRC across LRCLIB + LrcAPI (lrc.cx) + NetEase BEFORE plain text!
        try {
            List<RankedLyricsItem> lrcItems = queryLrclibCandidates(normTitle, normArtist, album, durationMs, "", 4500);
            RankedLyricsItem bestSynced = null;
            RankedLyricsItem bestAny = null;
            for (RankedLyricsItem cand : lrcItems) {
                if (bestAny == null || cand.score > bestAny.score) bestAny = cand;
                if (cand.json.optBoolean("isSynced", false)) {
                    if (bestSynced == null || cand.score > bestSynced.score) bestSynced = cand;
                }
            }
            if (bestSynced != null && bestSynced.score >= 50) {
                String lrcText = bestSynced.json.optString("syncedLyrics", "").trim();
                if (!lrcText.isEmpty()) {
                    return new ResolvedLyrics(lrcText, "LRCLIB", true);
                }
            }

            List<RankedLyricsItem> cxItems = queryLrcCxCandidates(normTitle, normArtist, durationMs, "", 3800);
            for (RankedLyricsItem cx : cxItems) {
                if (cx.json.optBoolean("isSynced", false) && cx.score >= 50) {
                    String lrcText = cx.json.optString("syncedLyrics", "").trim();
                    if (!lrcText.isEmpty()) {
                        return new ResolvedLyrics(lrcText, "LrcAPI", true);
                    }
                }
                if (bestAny == null || cx.score > bestAny.score) bestAny = cx;
            }

            List<RankedLyricsItem> neItems = queryNetEaseCandidates(normTitle, normArtist, durationMs, "", 3800);
            for (RankedLyricsItem ne : neItems) {
                if (ne.json.optBoolean("isSynced", false) && ne.score >= 50) {
                    String lrcText = ne.json.optString("syncedLyrics", "").trim();
                    if (!lrcText.isEmpty()) {
                        return new ResolvedLyrics(lrcText, "NetEase LRC", true);
                    }
                }
                if (bestAny == null || ne.score > bestAny.score) bestAny = ne;
            }

            if (servicePlain != null && !servicePlain.text.isEmpty()) {
                return servicePlain;
            }
            if (bestAny != null && bestAny.score >= 44) {
                String txt = bestAny.json.optBoolean("isSynced", false)
                        ? bestAny.json.optString("syncedLyrics", "")
                        : bestAny.json.optString("plainLyrics", "");
                if (!txt.trim().isEmpty()) {
                    return new ResolvedLyrics(
                            txt.trim(),
                            bestAny.json.optString("source", "LRCLIB"),
                            bestAny.json.optBoolean("isSynced", false)
                    );
                }
            }

            RankedLyricsItem ovh = queryLyricsOvhCandidate(normTitle, normArtist, 3200);
            if (ovh != null && !ovh.json.optString("plainLyrics", "").trim().isEmpty()) {
                return new ResolvedLyrics(ovh.json.optString("plainLyrics", "").trim(), "Lyrics.ovh", false);
            }
        } catch (Throwable ignored) {}

        return servicePlain;
    }

    public void searchLyricsAsync(
            final String title,
            final String artist,
            final String album,
            final long durationMs,
            final String customQuery,
            final LyricsSearchCallback callback
    ) {
        searchPool.execute(() -> {
            JSONObject resp = new JSONObject();
            try {
                if (!isNetworkAvailable()) {
                    resp.put("ok", false);
                    resp.put("error", "Нет подключения к интернету");
                    callback.onResult(resp);
                    return;
                }

                String[] normMeta = normalizeLyricsTitleAndArtist(title, artist);
                final String cleanTitle = normMeta[0];
                final String cleanArtist = normMeta[1];
                final String cleanAlbum = (album != null && !album.contains("Локальная") && !album.contains("Офлайн")) ? album.trim() : "";
                final String effectiveQ = (customQuery != null && !customQuery.trim().isEmpty())
                        ? customQuery.trim()
                        : ((cleanArtist.isEmpty() ? "" : cleanArtist + " ") + cleanTitle).trim();

                if (effectiveQ.isEmpty()) {
                    resp.put("ok", false);
                    resp.put("error", "Введите название трека для поиска текста");
                    callback.onResult(resp);
                    return;
                }

                final boolean useOriginalMetaForOvh = (customQuery == null || customQuery.trim().isEmpty())
                        || (!cleanTitle.isEmpty() && customQuery.toLowerCase(Locale.ROOT).contains(cleanTitle.toLowerCase(Locale.ROOT)));

                Future<List<RankedLyricsItem>> fLrc = searchPool.submit(() ->
                        queryLrclibCandidates(cleanTitle, cleanArtist, cleanAlbum, durationMs, effectiveQ, 5500));
                Future<List<RankedLyricsItem>> fCx = searchPool.submit(() ->
                        queryLrcCxCandidates(cleanTitle, cleanArtist, durationMs, customQuery, 4200));
                Future<List<RankedLyricsItem>> fNe = searchPool.submit(() ->
                        queryNetEaseCandidates(cleanTitle, cleanArtist, durationMs, effectiveQ, 4200));
                Future<RankedLyricsItem> fOvh = useOriginalMetaForOvh
                        ? searchPool.submit(() -> queryLyricsOvhCandidate(cleanTitle, cleanArtist, 2600))
                        : null;
                Future<RankedLyricsItem> fYtm = searchPool.submit(() ->
                        queryYtMusicLyricsBySearch(cleanTitle, cleanArtist, durationMs, effectiveQ, 4200));

                List<RankedLyricsItem> combined = new ArrayList<>();
                try { combined.addAll(fLrc.get(6000, TimeUnit.MILLISECONDS)); } catch (Exception ignored) {}
                try { combined.addAll(fCx.get(4600, TimeUnit.MILLISECONDS)); } catch (Exception ignored) {}
                try { combined.addAll(fNe.get(4600, TimeUnit.MILLISECONDS)); } catch (Exception ignored) {}
                try {
                    RankedLyricsItem ytmItem = fYtm.get(4500, TimeUnit.MILLISECONDS);
                    if (ytmItem != null) combined.add(ytmItem);
                } catch (Exception ignored) {}
                if (fOvh != null) {
                    try {
                        RankedLyricsItem ovhItem = fOvh.get(2800, TimeUnit.MILLISECONDS);
                        if (ovhItem != null) combined.add(ovhItem);
                    } catch (Exception ignored) {}
                }

                Collections.sort(combined, (a, b) -> Integer.compare(b.score, a.score));

                JSONArray outArr = new JSONArray();
                Set<String> seenFingerprints = new HashSet<>();
                for (RankedLyricsItem r : combined) {
                    if (outArr.length() >= 18) break;
                    String plain = r.json.optString("plainLyrics", "");
                    String fp = (r.json.optBoolean("isSynced", false) ? "S:" : "P:")
                            + normalizeMatchTokens(plain.length() > 140 ? plain.substring(0, 140) : plain);
                    if (seenFingerprints.contains(fp)) continue;
                    seenFingerprints.add(fp);
                    outArr.put(r.json);
                }

                resp.put("ok", true);
                resp.put("query", effectiveQ);
                resp.put("items", outArr);
            } catch (Exception e) {
                try {
                    resp.put("ok", false);
                    resp.put("error", "Ошибка поиска текста: " + e.getMessage());
                } catch (JSONException ignored) {}
            }
            callback.onResult(resp);
        });
    }

    private List<RankedLyricsItem> queryLrclibCandidates(
            String title,
            String artist,
            String album,
            long durationMs,
            String customQuery,
            int timeoutMs
    ) {
        List<RankedLyricsItem> out = new ArrayList<>();
        long targetSec = durationMs > 0 ? Math.round(durationMs / 1000.0) : 0L;

        // 1. Exact GET if title & artist provided and no manual override query differs
        boolean useExact = (customQuery == null || customQuery.isEmpty()
                || customQuery.toLowerCase(Locale.ROOT).contains(title.toLowerCase(Locale.ROOT)))
                && !title.isEmpty() && !artist.isEmpty();
        if (useExact) {
            try {
                StringBuilder u = new StringBuilder("https://lrclib.net/api/get?track_name=")
                        .append(URLEncoder.encode(title, "UTF-8"))
                        .append("&artist_name=").append(URLEncoder.encode(artist, "UTF-8"));
                if (!album.isEmpty()) {
                    u.append("&album_name=").append(URLEncoder.encode(album, "UTF-8"));
                }
                if (targetSec > 0) {
                    u.append("&duration=").append(targetSec);
                }
                String raw = fetchTextSafe(u.toString(), null, timeoutMs, timeoutMs);
                JSONObject obj = new JSONObject(raw);
                RankedLyricsItem parsed = buildLrclibRankedItem(obj, title, artist, targetSec, 14);
                if (parsed != null) out.add(parsed);
            } catch (Exception ignored) {}
        }

        // 2. Full search query
        try {
            String q = (customQuery != null && !customQuery.trim().isEmpty())
                    ? customQuery.trim()
                    : ((artist.isEmpty() ? "" : artist + " ") + title).trim();
            if (!q.isEmpty()) {
                String searchUrl = "https://lrclib.net/api/search?q=" + URLEncoder.encode(q, "UTF-8");
                String raw = fetchTextSafe(searchUrl, null, timeoutMs, timeoutMs);
                JSONArray arr = new JSONArray(raw);
                for (int i = 0; i < Math.min(20, arr.length()); i++) {
                    JSONObject obj = arr.optJSONObject(i);
                    RankedLyricsItem parsed = buildLrclibRankedItem(obj, !title.isEmpty() ? title : q, artist, targetSec, 0);
                    if (parsed != null) out.add(parsed);
                }
            }
        } catch (Exception ignored) {}
        return out;
    }

    private static RankedLyricsItem buildLrclibRankedItem(
            JSONObject obj,
            String targetTitle,
            String targetArtist,
            long targetSec,
            int bonus
    ) {
        if (obj == null || obj.optBoolean("instrumental", false)) return null;
        String synced = obj.optString("syncedLyrics", "").trim();
        String plain = obj.optString("plainLyrics", "").trim();
        boolean isSynced = !synced.isEmpty() && containsLrcTimestamps(synced);
        if (plain.isEmpty() && isSynced) {
            plain = stripLrcTimestamps(synced);
        }
        if (plain.isEmpty() && !isSynced) return null;

        String tName = obj.optString("trackName", obj.optString("name", "Трек")).trim();
        String aName = obj.optString("artistName", "").trim();
        String alName = obj.optString("albumName", "").trim();
        long durSec = Math.round(obj.optDouble("duration", 0.0));
        long diffSec = (targetSec > 0 && durSec > 0) ? Math.abs(durSec - targetSec) : -1L;

        int sc = scoreCoverCandidate(targetTitle, targetArtist, tName, aName) + bonus;
        if (isSynced) sc += 32;
        if (diffSec >= 0) {
            if (diffSec <= 2) sc += 26;
            else if (diffSec <= 6) sc += 18;
            else if (diffSec <= 15) sc += 8;
            else if (diffSec > 45) sc -= 12;
        }

        try {
            JSONObject item = new JSONObject();
            item.put("id", "lrc_" + obj.optLong("id", Math.abs((tName + aName + durSec).hashCode())));
            item.put("source", "LRCLIB");
            item.put("trackName", tName);
            item.put("artistName", aName);
            item.put("albumName", alName);
            item.put("durationSec", durSec);
            item.put("durationDiffSec", diffSec);
            item.put("isSynced", isSynced);
            item.put("syncedLyrics", isSynced ? synced : "");
            item.put("plainLyrics", plain);
            item.put("preview", buildLyricsPreviewSnippet(plain));
            return new RankedLyricsItem(sc, item);
        } catch (JSONException e) {
            return null;
        }
    }

    private List<RankedLyricsItem> queryLrcCxCandidates(
            String title,
            String artist,
            long durationMs,
            String customQuery,
            int timeoutMs
    ) {
        List<RankedLyricsItem> out = new ArrayList<>();
        try {
            String qTitle = title != null ? title.trim() : "";
            String qArtist = artist != null ? artist.trim() : "";
            if (customQuery != null && !customQuery.trim().isEmpty()) {
                String cq = customQuery.trim();
                if (qTitle.isEmpty() || !cq.toLowerCase(Locale.ROOT).contains(qTitle.toLowerCase(Locale.ROOT))) {
                    String[] parsed = normalizeLyricsTitleAndArtist(cq, "");
                    qTitle = parsed[0];
                    qArtist = parsed[1];
                }
            }
            if (qTitle.isEmpty()) return out;

            long targetSec = durationMs > 0 ? Math.round(durationMs / 1000.0) : 0L;
            StringBuilder urlSb = new StringBuilder("https://api.lrc.cx/jsonapi?title=")
                    .append(URLEncoder.encode(qTitle, "UTF-8"));
            if (!qArtist.isEmpty()) {
                urlSb.append("&artist=").append(URLEncoder.encode(qArtist, "UTF-8"));
            }

            String raw = fetchTextSafe(urlSb.toString(), null, timeoutMs, timeoutMs);
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < Math.min(8, arr.length()); i++) {
                JSONObject obj = arr.optJSONObject(i);
                if (obj == null) continue;
                String rawLrc = cleanNetEaseLrc(obj.optString("lrc", ""));
                if (rawLrc.isEmpty()) continue;

                boolean isSynced = containsLrcTimestamps(rawLrc);
                String plain = isSynced ? stripLrcTimestamps(rawLrc) : rawLrc;
                if (plain.length() < 16) continue;

                String tName = obj.optString("title", qTitle).trim();
                String aName = obj.optString("artist", qArtist).trim();
                String alName = obj.optString("album", "").trim();
                long durSec = Math.round(obj.optDouble("duration", 0.0));
                long diffSec = (targetSec > 0 && durSec > 0) ? Math.abs(durSec - targetSec) : -1L;

                int sc = scoreCoverCandidate(qTitle, qArtist, tName, aName);
                if (isSynced) sc += 31;
                if (diffSec >= 0) {
                    if (diffSec <= 2) sc += 26;
                    else if (diffSec <= 6) sc += 18;
                    else if (diffSec <= 15) sc += 8;
                    else if (diffSec > 45) sc -= 12;
                }

                JSONObject item = new JSONObject();
                item.put("id", "lcx_" + obj.optString("id", String.valueOf(Math.abs((tName + aName + i).hashCode()))));
                item.put("source", "LrcAPI");
                item.put("trackName", tName);
                item.put("artistName", aName);
                item.put("albumName", alName);
                item.put("durationSec", durSec);
                item.put("durationDiffSec", diffSec);
                item.put("isSynced", isSynced);
                item.put("syncedLyrics", isSynced ? rawLrc : "");
                item.put("plainLyrics", plain);
                item.put("preview", buildLyricsPreviewSnippet(plain));
                out.add(new RankedLyricsItem(sc, item));
            }
        } catch (Exception ignored) {}
        return out;
    }

    private List<RankedLyricsItem> queryNetEaseCandidates(
            String title,
            String artist,
            long durationMs,
            String customQuery,
            int timeoutMs
    ) {
        List<RankedLyricsItem> out = new ArrayList<>();
        try {
            String q = (customQuery != null && !customQuery.trim().isEmpty())
                    ? customQuery.trim()
                    : ((artist.isEmpty() ? "" : artist + " ") + title).trim();
            if (q.isEmpty()) return out;
            long targetSec = durationMs > 0 ? Math.round(durationMs / 1000.0) : 0L;

            String searchUrl = "https://music.163.com/api/search/get?type=1&limit=4&offset=0&s="
                    + URLEncoder.encode(q, "UTF-8");
            String raw = fetchTextSafe(searchUrl, "https://music.163.com/", timeoutMs, timeoutMs);
            JSONObject root = new JSONObject(raw);
            JSONObject resObj = root.optJSONObject("result");
            JSONArray songs = resObj != null ? resObj.optJSONArray("songs") : null;
            if (songs == null) return out;

            for (int i = 0; i < Math.min(3, songs.length()); i++) {
                JSONObject s = songs.optJSONObject(i);
                if (s == null) continue;
                long sid = s.optLong("id", 0L);
                if (sid <= 0L) continue;
                String sName = s.optString("name", "Трек").trim();
                String sArtist = "";
                JSONArray artists = s.optJSONArray("artists");
                if (artists != null && artists.length() > 0) {
                    JSONObject a0 = artists.optJSONObject(0);
                    if (a0 != null) sArtist = a0.optString("name", "").trim();
                }
                JSONObject alb = s.optJSONObject("album");
                String sAlbum = alb != null ? alb.optString("name", "").trim() : "";
                long durSec = Math.round(s.optLong("duration", 0L) / 1000.0);

                String lyrUrl = "https://music.163.com/api/song/lyric?os=pc&id=" + sid + "&lv=-1&kv=-1&tv=-1";
                String lyrRaw = fetchTextSafe(lyrUrl, "https://music.163.com/", timeoutMs, timeoutMs);
                JSONObject lyrRoot = new JSONObject(lyrRaw);
                JSONObject lrcObj = lyrRoot.optJSONObject("lrc");
                String rawLrc = lrcObj != null ? cleanNetEaseLrc(lrcObj.optString("lyric", "")) : "";
                if (rawLrc.isEmpty()) continue;

                boolean isSynced = containsLrcTimestamps(rawLrc);
                String plain = isSynced ? stripLrcTimestamps(rawLrc) : rawLrc;
                if (plain.length() < 16) continue;

                long diffSec = (targetSec > 0 && durSec > 0) ? Math.abs(durSec - targetSec) : -1L;
                int sc = scoreCoverCandidate(!title.isEmpty() ? title : q, artist, sName, sArtist);
                if (isSynced) sc += 28;
                if (diffSec >= 0) {
                    if (diffSec <= 3) sc += 22;
                    else if (diffSec <= 8) sc += 14;
                    else if (diffSec > 45) sc -= 12;
                }

                JSONObject item = new JSONObject();
                item.put("id", "ne_" + sid);
                item.put("source", "NetEase LRC");
                item.put("trackName", sName);
                item.put("artistName", sArtist);
                item.put("albumName", sAlbum);
                item.put("durationSec", durSec);
                item.put("durationDiffSec", diffSec);
                item.put("isSynced", isSynced);
                item.put("syncedLyrics", isSynced ? rawLrc : "");
                item.put("plainLyrics", plain);
                item.put("preview", buildLyricsPreviewSnippet(plain));
                out.add(new RankedLyricsItem(sc, item));
            }
        } catch (Exception ignored) {}
        return out;
    }

    private RankedLyricsItem queryYtMusicLyricsBySearch(
            String title,
            String artist,
            long durationMs,
            String customQuery,
            int timeoutMs
    ) {
        try {
            String q = (customQuery != null && !customQuery.trim().isEmpty())
                    ? customQuery.trim()
                    : ((artist.isEmpty() ? "" : artist + " ") + title).trim();
            if (q.isEmpty()) return null;
            List<RankedTrack> songs = queryYouTubeMusicTracks(q, timeoutMs);
            if (songs == null || songs.isEmpty()) return null;
            JSONObject top = songs.get(0).item;
            String vid = top.optString("trackAuth", "");
            if (vid.isEmpty()) vid = extractYouTubeVideoId(top.optString("transcodingUrl", ""));
            if (vid.isEmpty()) return null;

            ResolvedLyrics lyr = fetchYtMusicTrackLyrics(vid, timeoutMs);
            if (lyr == null || lyr.text.isEmpty()) return null;

            String plain = lyr.isSynced ? stripLrcTimestamps(lyr.text) : lyr.text;
            long durSec = Math.round(top.optLong("duration", 0L) / 1000.0);
            long targetSec = durationMs > 0 ? Math.round(durationMs / 1000.0) : 0L;
            long diffSec = (targetSec > 0 && durSec > 0) ? Math.abs(durSec - targetSec) : -1L;

            int sc = scoreCoverCandidate(
                    !title.isEmpty() ? title : q,
                    artist,
                    top.optString("title", ""),
                    top.optString("artist", "")
            ) + (lyr.isSynced ? 30 : 12);

            JSONObject item = new JSONObject();
            item.put("id", "ytm_lyr_" + vid);
            item.put("source", "YouTube Music");
            item.put("trackName", top.optString("title", title));
            item.put("artistName", top.optString("artist", artist));
            item.put("albumName", "YouTube Music");
            item.put("durationSec", durSec);
            item.put("durationDiffSec", diffSec);
            item.put("isSynced", lyr.isSynced);
            item.put("syncedLyrics", lyr.isSynced ? lyr.text : "");
            item.put("plainLyrics", plain);
            item.put("preview", buildLyricsPreviewSnippet(plain));
            return new RankedLyricsItem(sc, item);
        } catch (Throwable ignored) {
            return null;
        }
    }

    private RankedLyricsItem queryLyricsOvhCandidate(String title, String artist, int timeoutMs) {
        if (title == null || title.trim().isEmpty() || artist == null || artist.trim().isEmpty()) {
            return null;
        }
        try {
            String url = "https://api.lyrics.ovh/v1/"
                    + URLEncoder.encode(artist.trim(), "UTF-8").replace("+", "%20")
                    + "/"
                    + URLEncoder.encode(title.trim(), "UTF-8").replace("+", "%20");
            String raw = fetchTextSafe(url, null, timeoutMs, timeoutMs);
            JSONObject obj = new JSONObject(raw);
            String plain = obj.optString("lyrics", "")
                    .replace("\r\n", "\n")
                    .replace('\r', '\n')
                    .replaceAll("(?i)^Paroles de la chanson[^\n]*\n+", "")
                    .replaceAll("\n{3,}", "\n\n")
                    .trim();
            if (plain.length() < 20) return null;

            JSONObject item = new JSONObject();
            item.put("id", "ovh_" + Math.abs((artist + title).hashCode()));
            item.put("source", "Lyrics.ovh");
            item.put("trackName", title.trim());
            item.put("artistName", artist.trim());
            item.put("albumName", "");
            item.put("durationSec", 0L);
            item.put("durationDiffSec", -1L);
            item.put("isSynced", false);
            item.put("syncedLyrics", "");
            item.put("plainLyrics", plain);
            item.put("preview", buildLyricsPreviewSnippet(plain));
            return new RankedLyricsItem(68, item);
        } catch (Exception e) {
            return null;
        }
    }

    private static String buildLyricsPreviewSnippet(String plain) {
        if (plain == null || plain.isEmpty()) return "";
        String[] lines = plain.split("\n");
        StringBuilder sb = new StringBuilder();
        int count = 0;
        for (String l : lines) {
            String t = l.trim();
            if (t.isEmpty()) continue;
            if (sb.length() > 0) sb.append(" • ");
            sb.append(t.length() > 58 ? t.substring(0, 58) + "…" : t);
            count++;
            if (count >= 2) break;
        }
        return sb.toString();
    }
}
