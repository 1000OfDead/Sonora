package com.sonora.rust;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.IntentSender;
import android.content.ServiceConnection;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.ImageDecoder;
import android.media.AudioManager;
import android.media.MediaRouter2;
import android.media.MediaScannerConnection;
import android.media.session.MediaController;
import android.media.session.MediaSession;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.IBinder;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.HapticFeedbackConstants;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {

    private static final int REQ_PERM_AUDIO = 101;
    private static final int REQ_PERM_NOTIF = 102;
    private static final int REQ_PERM_BT_CONNECT = 103;
    private static final int REQ_PICK_FILES = 201;
    private static final int REQ_PICK_FOLDER = 202;
    private static final int REQ_MOVE_TO_FOLDER = 203;
    private static final int REQ_DELETE_MEDIA = 204;
    private static final int REQ_PICK_COVER = 205;
    private static final int REQ_WEB_FILE_CHOOSER = 206;
    private static final int REQ_PICK_VIDEO_EXTRACT = 207;
    private static final int REQ_INSTALL_UNKNOWN_APPS = 208;
    private static final int REQ_WRITE_MEDIA = 209;
    private static final int REQ_CREATE_BACKUP_ZIP = 210;
    private static final int REQ_OPEN_BACKUP_ZIP = 211;

    private static final String VIRTUAL_HOST = "appassets.sonora.local";

    private WebView webView;
    private MusicService musicService;
    private boolean serviceBound = false;
    private boolean pageLoaded = false;
    private Uri pendingExternalAudioUri = null;
    private Uri activeExtractVideoUri = null;
    private String pendingOpenTab = null;
    private String pendingWidgetAutoAction = null;
    private final List<String> pendingMoveUris = new ArrayList<>();
    private final List<String> pendingDeleteUris = new ArrayList<>();
    private ValueCallback<Uri[]> webFileCallback = null;
    private final ExecutorService ioPool = Executors.newFixedThreadPool(2);
    private OnlineAudioManager onlineManager = null;
    private AppUpdateManager appUpdateManager = null;
    private File pendingInstallApkFile = null;
    private PendingEmbedBatch pendingEmbedBatch = null;
    private File pendingBackupExportTempFile = null;
    private File pendingBackupImportTempFile = null;

    private static class PendingEmbedJob {
        String id;
        String canonicalUriStr;
        Uri writeTargetUri;
        long albumId;
        String fileName;
        String title;
        String artist;
        String album;
        String oldArtUrl;
        String coverAction;
        File taggedTempFile;
        byte[] embeddedCoverBytes;
        long finalSizeBytes;
        boolean written;
        String resolvedArtUrl;
    }

    private static class PendingEmbedBatch {
        String reqId;
        final List<PendingEmbedJob> allJobs = new ArrayList<>();
        final List<PendingEmbedJob> pendingConsentJobs = new ArrayList<>();
    }

    // Buffered startup state if WebView initializes before MusicService finishes binding
    private String pendingQueueJson = null;
    private int pendingQueueIndex = 0;
    private boolean pendingQueueAutoPlay = false;
    private long pendingQueueResumePosMs = 0L;
    private Float pendingLinearGain = null;
    private Integer pendingBoostPct = null;
    private Integer pendingTrackGapMs = null;

    private final ServiceConnection serviceConnection = new ServiceConnection() {
        @Override
        public void onServiceConnected(ComponentName name, IBinder binder) {
            MusicService.LocalBinder lb = (MusicService.LocalBinder) binder;
            musicService = lb.getService();
            serviceBound = true;

            if (pendingLinearGain != null && pendingBoostPct != null) {
                musicService.setExtendedVolume(pendingLinearGain, pendingBoostPct);
            }
            if (pendingTrackGapMs != null) {
                musicService.setTrackGapMs(pendingTrackGapMs);
            }
            if (pendingWidgetAutoAction != null) {
                String act = pendingWidgetAutoAction;
                pendingWidgetAutoAction = null;
                musicService.handleWidgetCommand(act);
            }

            if (pendingQueueJson != null) {
                try {
                    if (!musicService.isPlaying() || pendingQueueAutoPlay) {
                        JSONArray arr = new JSONArray(pendingQueueJson);
                        List<TrackItem> items = new ArrayList<>();
                        for (int i = 0; i < arr.length(); i++) {
                            items.add(TrackItem.fromJson(arr.getJSONObject(i)));
                        }
                        long resumeMs = pendingQueueResumePosMs;
                        if (!pendingQueueAutoPlay && resumeMs <= 0L && musicService.getPositionMs() > 0L) {
                            resumeMs = musicService.getPositionMs();
                        }
                        musicService.setQueue(items, pendingQueueIndex, pendingQueueAutoPlay, resumeMs);
                    }
                } catch (Exception ignored) {}
                pendingQueueJson = null;
                pendingQueueResumePosMs = 0L;
            }

            attachServiceListener(musicService);
            if (pageLoaded) {
                String state = musicService.getStateJson().toString();
                evalJs("window.onAndroidServiceEvent && window.onAndroidServiceEvent('service_connected', " + state + ");");
            }
        }

        @Override
        public void onServiceDisconnected(ComponentName name) {
            serviceBound = false;
            musicService = null;
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        applyBarColors("#0B0D17", "#0B0D17", false);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0B0D17"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0B0D17"));
        configureWebView(webView);

        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        setContentView(root);

        onlineManager = new OnlineAudioManager(getApplicationContext(), ev -> runOnUiThread(() -> {
            if (webView != null && pageLoaded) {
                evalJs("window.onAndroidDownloadProgress && window.onAndroidDownloadProgress("
                        + ev.toString() + ");");
            }
        }));
        onlineManager.setPreviewListener(ev -> runOnUiThread(() -> {
            if (webView != null && pageLoaded) {
                evalJs("window.onAndroidPreviewEvent && window.onAndroidPreviewEvent("
                        + ev.toString() + ");");
            }
        }));

        appUpdateManager = new AppUpdateManager(
                getApplicationContext(),
                ev -> runOnUiThread(() -> {
                    if (webView != null && pageLoaded) {
                        evalJs("window.onAndroidAppUpdateEvent && window.onAndroidAppUpdateEvent("
                                + ev.toString() + ");");
                    }
                }),
                this::promptInstallUpdateApk
        );
        appUpdateManager.cleanupInstalledOrStaleUpdateApksAsync();

        Intent svcIntent = new Intent(this, MusicService.class);
        try {
            startService(svcIntent);
        } catch (Exception ignored) {}
        bindService(svcIntent, serviceConnection, Context.BIND_AUTO_CREATE);
        attachServiceListener(MusicService.getActiveInstance());

        handleIncomingIntent(getIntent());
        webView.loadUrl("https://" + VIRTUAL_HOST + "/index.html?v=246");
        requestNotificationPermissionIfNeeded();
    }

    private boolean isEnglishLocale() {
        try {
            return "en".equalsIgnoreCase(
                    getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, Context.MODE_PRIVATE)
                            .getString("app_lang", "ru")
            );
        } catch (Exception e) {
            return false;
        }
    }

    private String tr(String ru, String en) {
        return isEnglishLocale() ? en : ru;
    }

    private void promptInstallUpdateApk(File apkFile) {
        if (apkFile == null || !apkFile.exists()) {
            Toast.makeText(this, tr("Файл обновления не найден", "Update file not found"), Toast.LENGTH_SHORT).show();
            return;
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    && !getPackageManager().canRequestPackageInstalls()) {
                pendingInstallApkFile = apkFile;
                try {
                    JSONObject permEv = new JSONObject();
                    permEv.put("status", "awaiting_install_permission");
                    permEv.put("message", tr(
                            "Разрешите установку обновлений из Sonora — окно обновления откроется автоматически",
                            "Allow installing updates from Sonora — the installer will open automatically"
                    ));
                    evalJs("window.onAndroidAppUpdateEvent && window.onAndroidAppUpdateEvent(" + permEv.toString() + ");");
                } catch (Exception ignored) {}
                Toast.makeText(
                        this,
                        tr(
                                "Включите переключатель «Разрешить из этого источника» для обновления Sonora",
                                "Enable 'Allow from this source' to update Sonora"
                        ),
                        Toast.LENGTH_LONG
                ).show();
                Intent permIntent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName())
                );
                startActivityForResult(permIntent, REQ_INSTALL_UNKNOWN_APPS);
                return;
            }
            pendingInstallApkFile = null;
            Uri contentUri = UpdateFileProvider.buildUriForApk(apkFile);
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(contentUri, "application/vnd.android.package-archive");
            installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            installIntent.putExtra(Intent.EXTRA_NOT_UNKNOWN_SOURCE, true);
            startActivity(installIntent);
            try {
                JSONObject launched = new JSONObject();
                launched.put("status", "installer_launched");
                evalJs("window.onAndroidAppUpdateEvent && window.onAndroidAppUpdateEvent(" + launched.toString() + ");");
            } catch (Exception ignored) {}
        } catch (Exception e) {
            Toast.makeText(
                    this,
                    tr("Не удалось открыть установщик: ", "Could not open installer: ") + e.getMessage(),
                    Toast.LENGTH_LONG
            ).show();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null && pageLoaded) {
            evalJs("window.onAndroidAppBackground && window.onAndroidAppBackground();");
        }
        MusicService svc = getServiceOrActive();
        if (svc != null) {
            svc.flushStateSynchronously();
        }
        super.onPause();
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (webView != null) {
            webView.onResume();
        }
    }

    @Override
    protected void onStop() {
        MusicService svc = getServiceOrActive();
        if (svc != null) {
            svc.flushStateSynchronously();
        }
        if (webView != null) {
            webView.onPause();
        }
        MediaScanner.trimCaches();
        if (!SonoraWidgetProvider.hasAnyActiveWidgets(getApplicationContext())) {
            SonoraWidgetProvider.clearCachedThemeBitmaps();
        }
        super.onStop();
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        MediaScanner.trimCaches();
        if (level >= TRIM_MEMORY_UI_HIDDEN
                || !SonoraWidgetProvider.hasAnyActiveWidgets(getApplicationContext())) {
            SonoraWidgetProvider.clearCachedThemeBitmaps();
        }
    }

    private boolean pendingAutoScanAfterSettings = false;
    private boolean hasRequestedAudioPermOnce = false;

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
        }
        if (pendingAutoScanAfterSettings && hasAudioPermission()) {
            pendingAutoScanAfterSettings = false;
            if (pageLoaded) {
                triggerMediaStoreScan(false);
            }
        }
        if (pendingInstallApkFile != null && pendingInstallApkFile.exists()) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O
                    || getPackageManager().canRequestPackageInstalls()) {
                File ready = pendingInstallApkFile;
                pendingInstallApkFile = null;
                promptInstallUpdateApk(ready);
            }
        }
        MusicService svc = getServiceOrActive();
        if (svc != null) {
            attachServiceListener(svc);
            bindActivityMediaController(svc);
        }
        if (webView != null && pageLoaded) {
            evalJs("window.onAndroidCheckWidgetSync && window.onAndroidCheckWidgetSync();");
            if (svc != null) {
                String state = svc.getStateJson().toString();
                evalJs("window.onAndroidServiceEvent && window.onAndroidServiceEvent('service_resumed', " + state + ");");
            }
        }
    }

    private void bindActivityMediaController(MusicService svc) {
        if (svc == null) return;
        try {
            MediaSession.Token token = svc.getSessionToken();
            if (token != null) {
                setMediaController(new MediaController(MainActivity.this, token));
            }
            svc.activateMediaSessionForForeground();
        } catch (Exception ignored) {}
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event != null) {
            int effCode = MusicService.resolveEffectiveMediaKeyCode(event);
            if (MusicService.isSupportedHardwareMediaKey(effCode)) {
                MusicService svc = getServiceOrActive();
                if (svc != null && svc.dispatchHardwareMediaKeyEvent(event, "WindowKey")) {
                    return true;
                }
            } else if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) {
                try {
                    android.view.InputDevice dev = event.getDevice();
                    if (dev != null && dev.isExternal()
                            && event.getKeyCode() != KeyEvent.KEYCODE_VOLUME_UP
                            && event.getKeyCode() != KeyEvent.KEYCODE_VOLUME_DOWN
                            && event.getKeyCode() != KeyEvent.KEYCODE_BACK) {
                        String devName = dev.getName() != null ? dev.getName() : "BT HID";
                        MusicService.recordHeadsetSignalStatic(
                                getApplicationContext(),
                                "HID " + KeyEvent.keyCodeToString(event.getKeyCode())
                                        + " [scan " + event.getScanCode() + "]",
                                devName
                        );
                    }
                } catch (Throwable ignored) {}
            }
        }
        boolean handled = super.dispatchKeyEvent(event);
        if (event != null) {
            int code = event.getKeyCode();
            if (code == KeyEvent.KEYCODE_VOLUME_DOWN
                    || code == KeyEvent.KEYCODE_VOLUME_UP
                    || code == KeyEvent.KEYCODE_VOLUME_MUTE) {
                if (musicService != null && webView != null) {
                    webView.postDelayed(() -> {
                        if (musicService != null) {
                            musicService.checkSystemVolumeZeroPause();
                        }
                    }, 40);
                }
            }
        }
        return handled;
    }

    private MusicService getServiceOrActive() {
        return musicService != null ? musicService : MusicService.getActiveInstance();
    }

    private void attachServiceListener(MusicService svc) {
        if (svc == null) return;
        bindActivityMediaController(svc);
        svc.setListener(eventType -> runOnUiThread(() -> {
            if ("exit_app".equals(eventType)) {
                try {
                    finishAndRemoveTask();
                } catch (Exception e) {
                    finish();
                }
                return;
            }
            MusicService live = getServiceOrActive();
            if (live != null && live.isPlaying() && onlineManager != null) {
                onlineManager.pausePreview();
            }
            if (webView != null && pageLoaded && live != null) {
                String state = live.getStateJson().toString();
                evalJs("window.onAndroidServiceEvent && window.onAndroidServiceEvent("
                        + JSONObject.quote(eventType) + ", " + state + ");");
            }
        }));
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingIntent(intent);
    }

    private void handleIncomingIntent(Intent intent) {
        if (intent == null) return;
        if (Intent.ACTION_VIEW.equals(intent.getAction()) && intent.getData() != null) {
            pendingExternalAudioUri = intent.getData();
            if (pageLoaded) {
                deliverExternalAudioUri();
            }
        }
        String tab = intent.getStringExtra("openTab");
        if (tab != null && !tab.isEmpty()) {
            pendingOpenTab = tab;
            intent.removeExtra("openTab");
            if (pageLoaded) {
                deliverPendingOpenTab();
            }
        }
        String wAct = intent.getStringExtra("widgetAutoAction");
        if (wAct != null && !wAct.isEmpty()) {
            intent.removeExtra("widgetAutoAction");
            if (musicService != null) {
                musicService.handleWidgetCommand(wAct);
            } else {
                pendingWidgetAutoAction = wAct;
            }
        }
    }

    private void deliverPendingOpenTab() {
        final String tab = pendingOpenTab;
        if (tab == null || tab.isEmpty()) return;
        pendingOpenTab = null;
        runOnUiThread(() -> evalJs("window.onAndroidOpenTab && window.onAndroidOpenTab(" + JSONObject.quote(tab) + ");"));
    }

    private void deliverExternalAudioUri() {
        final Uri uri = pendingExternalAudioUri;
        if (uri == null) return;
        pendingExternalAudioUri = null;
        ioPool.execute(() -> {
            TrackItem item = MediaScanner.inspectUri(getApplicationContext(), uri, "Открытый файл");
            if (item != null) {
                JSONArray arr = new JSONArray();
                arr.put(item.toJson());
                final String payload = arr.toString();
                runOnUiThread(() -> evalJs("window.onAndroidExternalPlay && window.onAndroidExternalPlay(" + payload + ");"));
            }
        });
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView(WebView wv) {
        WebSettings ws = wv.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(false);
        ws.setMediaPlaybackRequiresUserGesture(true);
        ws.setAllowFileAccess(false);
        ws.setAllowContentAccess(true);
        ws.setSupportZoom(false);
        ws.setBuiltInZoomControls(false);
        ws.setDisplayZoomControls(false);
        ws.setTextZoom(100);
        ws.setCacheMode(WebSettings.LOAD_NO_CACHE);
        wv.clearCache(true);

        wv.setOverScrollMode(View.OVER_SCROLL_NEVER);
        wv.setVerticalScrollBarEnabled(false);
        wv.setHorizontalScrollBarEnabled(false);

        wv.addJavascriptInterface(new AndroidBridge(), "SonoraAndroid");
        wv.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
                if (webFileCallback != null) {
                    webFileCallback.onReceiveValue(null);
                }
                webFileCallback = filePathCallback;
                try {
                    Intent intent = fileChooserParams.createIntent();
                    startActivityForResult(intent, REQ_WEB_FILE_CHOOSER);
                    return true;
                } catch (Exception e) {
                    webFileCallback = null;
                    return false;
                }
            }
        });
        wv.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (url != null && VIRTUAL_HOST.equalsIgnoreCase(url.getHost())) {
                    return serveVirtualRequest(url, request.getRequestHeaders());
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                pageLoaded = true;
                MusicService svc = getServiceOrActive();
                if (svc != null) {
                    attachServiceListener(svc);
                    String state = svc.getStateJson().toString();
                    evalJs("window.onAndroidServiceEvent && window.onAndroidServiceEvent('service_connected', " + state + ");");
                }
                if (pendingExternalAudioUri != null) {
                    deliverExternalAudioUri();
                }
                if (pendingOpenTab != null) {
                    deliverPendingOpenTab();
                }
                runPrivateStorageReclamation();
            }
        });
    }

    private boolean storageReclaimedThisSession = false;

    private void runPrivateStorageReclamation() {
        if (storageReclaimedThisSession || onlineManager == null) return;
        storageReclaimedThisSession = true;
        ioPool.execute(() -> {
            JSONObject report = onlineManager.reclaimPrivateAppStorage();
            JSONArray migrated = report.optJSONArray("migrated");
            final boolean hasMigrated = (migrated != null && migrated.length() > 0);
            final String reportJson = report.toString();
            runOnUiThread(() -> {
                if (webView != null) {
                    webView.clearCache(true);
                }
                evalJs("window.onAndroidPrivateStorageMigrated && window.onAndroidPrivateStorageMigrated("
                        + reportJson + ");");
                if (hasAudioPermission()) {
                    triggerMediaStoreScan(!hasMigrated);
                }
            });
        });
    }

    private WebResourceResponse serveVirtualRequest(Uri url, Map<String, String> reqHeaders) {
        String path = url.getPath();
        if (path == null || path.isEmpty() || "/".equals(path)) {
            path = "/index.html";
        }

        Map<String, String> headers = new HashMap<>();
        headers.put("Access-Control-Allow-Origin", "*");

        if ("/sc-preview".equals(path)) {
            headers.put("Cache-Control", "no-store");
            if (onlineManager != null) {
                try {
                    String transUrl = url.getQueryParameter("transcodingUrl");
                    String trackAuth = url.getQueryParameter("trackAuth");
                    String proto = url.getQueryParameter("proto");
                    String mime = url.getQueryParameter("mime");
                    long durMs = 0L;
                    try {
                        String ds = url.getQueryParameter("durationMs");
                        if (ds != null) durMs = Long.parseLong(ds);
                    } catch (Exception ignored) {}
                    String rangeHdr = null;
                    if (reqHeaders != null) {
                        for (Map.Entry<String, String> e : reqHeaders.entrySet()) {
                            if ("range".equalsIgnoreCase(e.getKey())) {
                                rangeHdr = e.getValue();
                                break;
                            }
                        }
                    }
                    OnlineAudioManager.PreviewStream ps = onlineManager.openPreviewStream(
                            transUrl, trackAuth, proto, mime, durMs, rangeHdr
                    );
                    if (ps.headers != null) {
                        headers.putAll(ps.headers);
                    }
                    return new WebResourceResponse(
                            ps.mimeType,
                            null,
                            ps.statusCode,
                            ps.reasonPhrase,
                            headers,
                            ps.stream
                    );
                } catch (Exception ignored) {}
            }
            return new WebResourceResponse(
                    "text/plain",
                    "UTF-8",
                    502,
                    "Bad Gateway",
                    headers,
                    new ByteArrayInputStream(new byte[0])
            );
        }

        if (path.startsWith("/custom_art/")) {
            headers.put("Cache-Control", "private, max-age=86400");
            boolean isThumb = "1".equals(url.getQueryParameter("thumb"));
            String rawName = path.substring("/custom_art/".length());
            String safeName = new File(rawName).getName();
            File coverFile = new File(new File(getFilesDir(), "covers"), safeName);
            if (coverFile.exists() && coverFile.isFile()) {
                try {
                    if (isThumb) {
                        byte[] rawBytes;
                        try (FileInputStream fis = new FileInputStream(coverFile);
                             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                            byte[] buf = new byte[8192];
                            int n;
                            while ((n = fis.read(buf)) != -1) bos.write(buf, 0, n);
                            rawBytes = bos.toByteArray();
                        }
                        byte[] thumbBytes = MediaScanner.scaleImageBytesToMaxDim(rawBytes, 160, 80);
                        if (thumbBytes != null && thumbBytes.length > 0) {
                            return new WebResourceResponse(
                                    "image/jpeg",
                                    null,
                                    200,
                                    "OK",
                                    headers,
                                    new ByteArrayInputStream(thumbBytes)
                            );
                        }
                    }
                    return new WebResourceResponse(
                            "image/jpeg",
                            null,
                            200,
                            "OK",
                            headers,
                            new FileInputStream(coverFile)
                    );
                } catch (Exception ignored) {}
            }
            return new WebResourceResponse(
                    "text/plain",
                    "UTF-8",
                    404,
                    "Not Found",
                    headers,
                    new ByteArrayInputStream(new byte[0])
            );
        }

        if ("/art".equals(path)) {
            headers.put("Cache-Control", "private, max-age=86400");
            String uriParam = url.getQueryParameter("uri");
            String albumStr = url.getQueryParameter("albumId");
            boolean isThumb = "1".equals(url.getQueryParameter("thumb"));
            long albumId = -1L;
            try {
                if (albumStr != null) albumId = Long.parseLong(albumStr);
            } catch (Exception ignored) {}
            byte[] bytes = isThumb
                    ? MediaScanner.loadCoverArtThumbnailBytes(getApplicationContext(), uriParam, albumId)
                    : MediaScanner.loadCoverArtBytes(getApplicationContext(), uriParam, albumId);
            if (bytes != null && bytes.length > 0) {
                return new WebResourceResponse(
                        "image/jpeg",
                        null,
                        200,
                        "OK",
                        headers,
                        new ByteArrayInputStream(bytes)
                );
            } else {
                return new WebResourceResponse(
                        "text/plain",
                        "UTF-8",
                        404,
                        "Not Found",
                        headers,
                        new ByteArrayInputStream(new byte[0])
                );
            }
        }

        if (path.startsWith("/img/")) {
            headers.put("Cache-Control", "private, max-age=86400");
        } else {
            headers.put("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
        }
        String assetPath = "www" + path;
        try {
            InputStream is = getAssets().open(assetPath);
            String mime = guessMimeType(assetPath);
            String encoding = mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json")
                    ? "UTF-8" : null;
            return new WebResourceResponse(mime, encoding, 200, "OK", headers, is);
        } catch (Exception e) {
            byte[] msg = "Not found".getBytes(StandardCharsets.UTF_8);
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", headers, new ByteArrayInputStream(msg));
        }
    }

    private String guessMimeType(String path) {
        String lower = path.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".html")) return "text/html";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".js")) return "application/javascript";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".mp3")) return "audio/mpeg";
        if (lower.endsWith(".wav")) return "audio/wav";
        if (lower.endsWith(".ogg")) return "audio/ogg";
        if (lower.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    private String primaryAudioPermissionName() {
        return (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU)
                ? Manifest.permission.READ_MEDIA_AUDIO
                : Manifest.permission.READ_EXTERNAL_STORAGE;
    }

    private boolean hasAudioPermission() {
        return checkSelfPermission(primaryAudioPermissionName()) == PackageManager.PERMISSION_GRANTED;
    }

    private void requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_PERM_NOTIF);
            }
        }
    }

    private void triggerMediaStoreScan() {
        triggerMediaStoreScan(false);
    }

    private void triggerMediaStoreScan(final boolean silent) {
        ioPool.execute(() -> {
            List<TrackItem> tracks = MediaScanner.scanMediaStore(getApplicationContext());
            JSONArray arr = new JSONArray();
            for (TrackItem t : tracks) {
                arr.put(t.toJson());
            }
            final String json = arr.toString();
            runOnUiThread(() -> evalJs("window.onAndroidScanComplete && window.onAndroidScanComplete("
                    + json + ", " + (silent ? "true" : "false") + ");"));
        });
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_PERM_AUDIO) {
            boolean granted = grantResults != null && grantResults.length > 0
                    && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            if (granted) {
                pendingAutoScanAfterSettings = false;
                triggerMediaStoreScan(false);
            } else {
                String perm = primaryAudioPermissionName();
                boolean permanentlyDenied = hasRequestedAudioPermOnce
                        && !shouldShowRequestPermissionRationale(perm);
                evalJs("window.onAndroidPermissionDenied && window.onAndroidPermissionDenied("
                        + (permanentlyDenied ? "true" : "false") + ");");
            }
        } else if (requestCode == REQ_PERM_BT_CONNECT) {
            MusicService svc = getServiceOrActive();
            if (webView != null && pageLoaded) {
                if (svc != null) {
                    String st = svc.getStateJson().toString();
                    evalJs("window.onAndroidServiceEvent && window.onAndroidServiceEvent('audio_devices_changed', " + st + ");");
                } else {
                    evalJs("window.onAndroidServiceEvent && window.onAndroidServiceEvent('audio_devices_changed', null);");
                }
            }
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);

        if (requestCode == REQ_CREATE_BACKUP_ZIP) {
            final File payloadFile = pendingBackupExportTempFile;
            pendingBackupExportTempFile = null;
            if (resultCode != Activity.RESULT_OK || data == null || data.getData() == null) {
                if (payloadFile != null && payloadFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    payloadFile.delete();
                }
                emitBackupEventToWeb("export_cancelled", null);
                return;
            }
            final Uri destUri = data.getData();
            ioPool.execute(() -> {
                try {
                    String payloadStr = readUtf8FileSafe(payloadFile);
                    JSONObject res = BackupTransferManager.exportBackupToUri(
                            getApplicationContext(),
                            destUri,
                            payloadStr,
                            (stage, done, total, detail) -> emitBackupProgressToWeb("export_progress", stage, done, total, detail)
                    );
                    emitBackupEventToWeb("export_done", res);
                } catch (Throwable err) {
                    emitBackupErrorToWeb("export_error", err.getMessage());
                } finally {
                    if (payloadFile != null && payloadFile.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        payloadFile.delete();
                    }
                }
            });
            return;
        }

        if (requestCode == REQ_OPEN_BACKUP_ZIP) {
            final File optsFile = pendingBackupImportTempFile;
            pendingBackupImportTempFile = null;
            if (resultCode != Activity.RESULT_OK || data == null || data.getData() == null) {
                if (optsFile != null && optsFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    optsFile.delete();
                }
                emitBackupEventToWeb("import_cancelled", null);
                return;
            }
            final Uri srcUri = data.getData();
            ioPool.execute(() -> {
                try {
                    String optsStr = readUtf8FileSafe(optsFile);
                    JSONObject res = BackupTransferManager.importBackupFromUri(
                            getApplicationContext(),
                            srcUri,
                            optsStr,
                            (stage, done, total, detail) -> emitBackupProgressToWeb("import_progress", stage, done, total, detail)
                    );
                    runOnUiThread(() -> {
                        if (webView != null) webView.clearCache(false);
                    });
                    emitBackupEventToWeb("import_done", res);
                } catch (Throwable err) {
                    emitBackupErrorToWeb("import_error", err.getMessage());
                } finally {
                    if (optsFile != null && optsFile.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        optsFile.delete();
                    }
                }
            });
            return;
        }

        if (requestCode == REQ_WEB_FILE_CHOOSER) {
            if (webFileCallback != null) {
                Uri[] res = (resultCode == Activity.RESULT_OK && data != null && data.getData() != null)
                        ? new Uri[]{data.getData()}
                        : null;
                webFileCallback.onReceiveValue(res);
                webFileCallback = null;
            }
            return;
        }

        if (requestCode == REQ_DELETE_MEDIA) {
            boolean ok = (resultCode == Activity.RESULT_OK);
            JSONArray arr = new JSONArray(pendingDeleteUris);
            pendingDeleteUris.clear();
            evalJs("window.onAndroidDeleteResult && window.onAndroidDeleteResult(" + ok + ", " + arr.toString() + ");");
            return;
        }

        if (requestCode == REQ_WRITE_MEDIA) {
            final PendingEmbedBatch batch = pendingEmbedBatch;
            pendingEmbedBatch = null;
            if (batch != null) {
                final boolean granted = (resultCode == Activity.RESULT_OK);
                ioPool.execute(() -> finishPendingEmbedBatchAfterConsent(batch, granted));
            }
            return;
        }

        if (resultCode != Activity.RESULT_OK || data == null) return;

        if (requestCode == REQ_PICK_FILES) {
            final List<Uri> picked = new ArrayList<>();
            ClipData clip = data.getClipData();
            if (clip != null) {
                for (int i = 0; i < clip.getItemCount(); i++) {
                    Uri u = clip.getItemAt(i).getUri();
                    if (u != null) picked.add(u);
                }
            } else if (data.getData() != null) {
                picked.add(data.getData());
            }

            for (Uri u : picked) {
                takePersistableReadWrite(u, false);
            }

            ioPool.execute(() -> {
                JSONArray arr = new JSONArray();
                for (Uri u : picked) {
                    TrackItem t = MediaScanner.inspectUri(getApplicationContext(), u, "Добавленные файлы");
                    if (t != null) arr.put(t.toJson());
                }
                final String payload = arr.toString();
                runOnUiThread(() -> evalJs("window.onAndroidFilesAdded && window.onAndroidFilesAdded(" + payload + ");"));
            });
        } else if (requestCode == REQ_PICK_FOLDER) {
            final Uri treeUri = data.getData();
            if (treeUri != null) {
                takePersistableReadWrite(treeUri, true);
                ioPool.execute(() -> {
                    List<TrackItem> items = MediaScanner.scanTreeUri(getApplicationContext(), treeUri);
                    JSONArray arr = new JSONArray();
                    for (TrackItem t : items) {
                        arr.put(t.toJson());
                    }
                    final String payload = arr.toString();
                    runOnUiThread(() -> evalJs("window.onAndroidFilesAdded && window.onAndroidFilesAdded(" + payload + ");"));
                });
            }
        } else if (requestCode == REQ_MOVE_TO_FOLDER) {
            final Uri targetTree = data.getData();
            if (targetTree != null) {
                takePersistableReadWrite(targetTree, true);
                final List<String> sources = new ArrayList<>(pendingMoveUris);
                pendingMoveUris.clear();
                ioPool.execute(() -> {
                    JSONObject movedResult = MediaScanner.moveTracksToTreeFolder(
                            getApplicationContext(), sources, targetTree
                    );
                    final String payload = movedResult.toString();
                    runOnUiThread(() -> evalJs("window.onAndroidMoveComplete && window.onAndroidMoveComplete(" + payload + ");"));
                });
            }
        } else if (requestCode == REQ_PICK_COVER) {
            Uri pickedUri = data.getData();
            if (pickedUri == null && data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                pickedUri = data.getClipData().getItemAt(0).getUri();
            }
            final Uri imgUri = pickedUri;
            if (imgUri != null) {
                ioPool.execute(() -> {
                    String dataUrl = encodeCoverImageAsDataUri(imgUri);
                    if (dataUrl != null) {
                        runOnUiThread(() -> evalJs("window.onAndroidCoverPicked && window.onAndroidCoverPicked("
                                + JSONObject.quote(dataUrl) + ");"));
                    } else {
                        runOnUiThread(() -> Toast.makeText(
                                MainActivity.this,
                                tr("Не удалось прочитать изображение обложки", "Could not read cover image"),
                                Toast.LENGTH_SHORT
                        ).show());
                    }
                });
            }
        } else if (requestCode == REQ_PICK_VIDEO_EXTRACT) {
            Uri pickedUri = data.getData();
            if (pickedUri == null && data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                pickedUri = data.getClipData().getItemAt(0).getUri();
            }
            final Uri videoUri = pickedUri;
            if (videoUri != null) {
                activeExtractVideoUri = videoUri;
                takePersistableReadWrite(videoUri, false);
                evalJs("window.onAndroidVideoExtractLoading && window.onAndroidVideoExtractLoading(true);");
                ioPool.execute(() -> {
                    JSONObject res = VideoAudioExtractor.inspectVideoAndFrames(getApplicationContext(), videoUri);
                    final String payload = res.toString();
                    runOnUiThread(() -> evalJs("window.onAndroidVideoInspected && window.onAndroidVideoInspected("
                            + payload + ");"));
                });
            }
        }
    }

    private String encodeCoverImageAsDataUri(Uri imgUri) {
        final int maxDim = 840;
        try {
            Bitmap bmp = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                try {
                    ImageDecoder.Source src = ImageDecoder.createSource(getContentResolver(), imgUri);
                    bmp = ImageDecoder.decodeBitmap(src, (decoder, info, source) -> {
                        decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                        int w = info.getSize().getWidth();
                        int h = info.getSize().getHeight();
                        if (w > maxDim || h > maxDim) {
                            float scale = Math.min((float) maxDim / w, (float) maxDim / h);
                            decoder.setTargetSize(
                                    Math.max(1, Math.round(w * scale)),
                                    Math.max(1, Math.round(h * scale))
                            );
                        }
                    });
                } catch (Throwable ignoredDecoder) {
                    bmp = null;
                }
            }

            if (bmp == null) {
                BitmapFactory.Options bounds = new BitmapFactory.Options();
                bounds.inJustDecodeBounds = true;
                try (InputStream boundsIn = getContentResolver().openInputStream(imgUri)) {
                    BitmapFactory.decodeStream(boundsIn, null, bounds);
                }
                int sample = 1;
                int bw = bounds.outWidth;
                int bh = bounds.outHeight;
                while (bw / sample > maxDim * 2 || bh / sample > maxDim * 2) {
                    sample *= 2;
                }
                BitmapFactory.Options opts = new BitmapFactory.Options();
                opts.inSampleSize = Math.max(1, sample);
                opts.inPreferredConfig = Bitmap.Config.ARGB_8888;
                try (InputStream decodeIn = getContentResolver().openInputStream(imgUri)) {
                    bmp = BitmapFactory.decodeStream(decodeIn, null, opts);
                }
                if (bmp != null && (bmp.getWidth() > maxDim || bmp.getHeight() > maxDim)) {
                    float scale = Math.min((float) maxDim / bmp.getWidth(), (float) maxDim / bmp.getHeight());
                    bmp = Bitmap.createScaledBitmap(
                            bmp,
                            Math.max(1, Math.round(bmp.getWidth() * scale)),
                            Math.max(1, Math.round(bmp.getHeight() * scale)),
                            true
                    );
                }
            }

            if (bmp == null) return null;
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            bmp.compress(Bitmap.CompressFormat.JPEG, 88, bos);
            String b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
            return "data:image/jpeg;base64," + b64;
        } catch (Throwable t) {
            return null;
        }
    }

    private void takePersistableReadWrite(Uri uri, boolean includeWrite) {
        try {
            int flags = Intent.FLAG_GRANT_READ_URI_PERMISSION;
            if (includeWrite) flags |= Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
            getContentResolver().takePersistableUriPermission(uri, flags);
        } catch (Exception ignored) {
            try {
                getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } catch (Exception ignored2) {}
        }
    }

    private void evalJs(String script) {
        if (webView != null) {
            webView.evaluateJavascript(script, null);
        }
    }

    private void applyBarColors(String statusHex, String navHex, boolean lightIcons) {
        try {
            Window window = getWindow();
            window.setStatusBarColor(Color.parseColor(statusHex));
            window.setNavigationBarColor(Color.parseColor(navHex));
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                WindowInsetsController ic = window.getInsetsController();
                if (ic != null) {
                    int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                            | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                    ic.setSystemBarsAppearance(lightIcons ? mask : 0, mask);
                }
            } else {
                View decor = window.getDecorView();
                int flags = decor.getSystemUiVisibility();
                if (lightIcons) {
                    flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                    }
                } else {
                    flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                    }
                }
                decor.setSystemUiVisibility(flags);
            }
        } catch (Exception ignored) {}
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView != null && pageLoaded) {
            webView.evaluateJavascript(
                    "(function(){ return window.handleAndroidBack ? window.handleAndroidBack() : false; })()",
                    value -> {
                        if (!"true".equals(value)) {
                            moveTaskToBack(true);
                        }
                    }
            );
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (serviceBound) {
            if (musicService != null) {
                musicService.setListener(null);
            }
            try { unbindService(serviceConnection); } catch (Exception ignored) {}
            serviceBound = false;
        }
        if (onlineManager != null) {
            onlineManager.shutdown();
        }
        ioPool.shutdownNow();
        super.onDestroy();
    }

    public class AndroidBridge {

        @JavascriptInterface
        public String getAppIcon() {
            SharedPreferences sp = getSharedPreferences("sonora_prefs", Context.MODE_PRIVATE);
            return sp.getString("app_icon", "classic");
        }

        @JavascriptInterface
        public boolean setAppIcon(String iconKey) {
            final String norm;
            if ("scarlet".equalsIgnoreCase(iconKey)) {
                norm = "scarlet";
            } else if ("emerald".equalsIgnoreCase(iconKey)) {
                norm = "emerald";
            } else if ("gold".equalsIgnoreCase(iconKey)) {
                norm = "gold";
            } else {
                norm = "classic";
            }
            try {
                SharedPreferences sp = getSharedPreferences("sonora_prefs", Context.MODE_PRIVATE);
                sp.edit().putString("app_icon", norm).apply();

                String pkg = getPackageName();
                String[][] aliases = new String[][]{
                        {"classic", pkg + ".LauncherClassic"},
                        {"scarlet", pkg + ".LauncherScarlet"},
                        {"emerald", pkg + ".LauncherEmerald"},
                        {"gold",    pkg + ".LauncherGold"}
                };
                PackageManager pm = getPackageManager();
                for (String[] pair : aliases) {
                    if (pair[0].equals(norm)) {
                        ComponentName cn = new ComponentName(pkg, pair[1]);
                        if (pm.getComponentEnabledSetting(cn) != PackageManager.COMPONENT_ENABLED_STATE_ENABLED) {
                            pm.setComponentEnabledSetting(
                                    cn,
                                    PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                                    PackageManager.DONT_KILL_APP
                            );
                        }
                    }
                }
                for (String[] pair : aliases) {
                    if (!pair[0].equals(norm)) {
                        ComponentName cn = new ComponentName(pkg, pair[1]);
                        if (pm.getComponentEnabledSetting(cn) != PackageManager.COMPONENT_ENABLED_STATE_DISABLED) {
                            pm.setComponentEnabledSetting(
                                    cn,
                                    PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                                    PackageManager.DONT_KILL_APP
                            );
                        }
                    }
                }
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public String getPlatformInfo() {
            JSONObject o = new JSONObject();
            try {
                String vName = "1.9.56";
                int vCode = 246;
                try {
                    PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
                    if (pi.versionName != null && !pi.versionName.isEmpty()) {
                        vName = pi.versionName;
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        vCode = (int) pi.getLongVersionCode();
                    } else {
                        vCode = pi.versionCode;
                    }
                } catch (Exception ignored) {}
                o.put("isAndroid", true);
                o.put("sdkInt", Build.VERSION.SDK_INT);
                o.put("device", Build.MANUFACTURER + " " + Build.MODEL);
                o.put("hasPermission", hasAudioPermission());
                o.put("versionName", vName);
                o.put("versionCode", vCode);
            } catch (Exception ignored) {}
            return o.toString();
        }

        @JavascriptInterface
        public void requestAndScanMusic() {
            runOnUiThread(() -> {
                if (hasAudioPermission()) {
                    pendingAutoScanAfterSettings = false;
                    triggerMediaStoreScan(false);
                } else {
                    hasRequestedAudioPermOnce = true;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        requestPermissions(new String[]{Manifest.permission.READ_MEDIA_AUDIO}, REQ_PERM_AUDIO);
                    } else if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.Q) {
                        requestPermissions(new String[]{
                                Manifest.permission.READ_EXTERNAL_STORAGE,
                                Manifest.permission.WRITE_EXTERNAL_STORAGE
                        }, REQ_PERM_AUDIO);
                    } else {
                        requestPermissions(new String[]{Manifest.permission.READ_EXTERNAL_STORAGE}, REQ_PERM_AUDIO);
                    }
                }
            });
        }

        @JavascriptInterface
        public void openAppPermissionSettings() {
            runOnUiThread(() -> {
                try {
                    pendingAutoScanAfterSettings = true;
                    Intent intent = new Intent(
                            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.fromParts("package", getPackageName(), null)
                    );
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                } catch (Exception e) {
                    Toast.makeText(
                            MainActivity.this,
                            tr("Не удалось открыть настройки приложения", "Could not open app settings"),
                            Toast.LENGTH_SHORT
                    ).show();
                }
            });
        }

        @JavascriptInterface
        public void openFilePicker() {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("audio/*");
                    i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                    startActivityForResult(i, REQ_PICK_FILES);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, tr("Не удалось открыть выбор файлов", "Could not open file picker"), Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public void openFolderPicker() {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                            | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                            | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                    startActivityForResult(i, REQ_PICK_FOLDER);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, tr("Не удалось открыть выбор папки", "Could not open folder picker"), Toast.LENGTH_SHORT).show();
                }
            });
        }

        /**
         * Opens Android system explorer to pick destination folder and moves specified tracks into it.
         */
        @JavascriptInterface
        public void moveTracksToFolder(String urisJson) {
            runOnUiThread(() -> {
                try {
                    pendingMoveUris.clear();
                    JSONArray arr = new JSONArray(urisJson);
                    for (int i = 0; i < arr.length(); i++) {
                        String u = arr.optString(i, "");
                        if (!u.isEmpty()) pendingMoveUris.add(u);
                    }
                    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                            | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                            | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                    Toast.makeText(MainActivity.this, tr("Выберите папку назначения в проводнике", "Select destination folder"), Toast.LENGTH_SHORT).show();
                    startActivityForResult(i, REQ_MOVE_TO_FOLDER);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, tr("Ошибка открытия проводника", "Could not open file manager"), Toast.LENGTH_SHORT).show();
                }
            });
        }

        /**
         * Deletes tracks from device storage (using MediaStore.createDeleteRequest on Android 11+).
         */
        @JavascriptInterface
        public void deleteTracksFromDevice(String urisJson) {
            ioPool.execute(() -> {
                try {
                    JSONArray arr = new JSONArray(urisJson);
                    List<String> uris = new ArrayList<>();
                    for (int i = 0; i < arr.length(); i++) {
                        String s = arr.optString(i, "");
                        if (!s.isEmpty()) uris.add(s);
                    }
                    List<Uri> needSystemDialog = MediaScanner.tryDirectDeleteAndCollectMediaStorePending(
                            getApplicationContext(), uris
                    );
                    if (!needSystemDialog.isEmpty() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        pendingDeleteUris.clear();
                        pendingDeleteUris.addAll(uris);
                        PendingIntent pi = MediaStore.createDeleteRequest(getContentResolver(), needSystemDialog);
                        runOnUiThread(() -> {
                            try {
                                startIntentSenderForResult(pi.getIntentSender(), REQ_DELETE_MEDIA, null, 0, 0, 0);
                            } catch (Exception e) {
                                evalJs("window.onAndroidDeleteResult && window.onAndroidDeleteResult(false, []);");
                            }
                        });
                    } else {
                        final String doneJson = new JSONArray(uris).toString();
                        runOnUiThread(() -> evalJs("window.onAndroidDeleteResult && window.onAndroidDeleteResult(true, " + doneJson + ");"));
                    }
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void pickCoverImage() {
            runOnUiThread(() -> {
                try {
                    Intent getIntent = new Intent(Intent.ACTION_GET_CONTENT);
                    getIntent.addCategory(Intent.CATEGORY_OPENABLE);
                    getIntent.setType("image/*");
                    getIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                    Intent galIntent = new Intent(Intent.ACTION_PICK, MediaStore.Images.Media.EXTERNAL_CONTENT_URI);
                    galIntent.setType("image/*");
                    galIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                    Intent chooser = Intent.createChooser(getIntent, tr("Выберите обложку", "Choose cover image"));
                    chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{galIntent});
                    startActivityForResult(chooser, REQ_PICK_COVER);
                } catch (Exception e) {
                    try {
                        Intent fallback = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                        fallback.addCategory(Intent.CATEGORY_OPENABLE);
                        fallback.setType("image/*");
                        startActivityForResult(fallback, REQ_PICK_COVER);
                    } catch (Exception ignored) {}
                }
            });
        }

        /**
         * Saves a confirmed cover JPEG (data:image/...;base64,...) into internal storage
         * and returns a tiny permanent virtual URL (https://appassets.sonora.local/custom_art/...jpg)
         * so localStorage never overflows even with hundreds of custom covers.
         */
        @JavascriptInterface
        public String saveCustomCover(String dataUrl) {
            if (dataUrl == null || dataUrl.isEmpty()) return "";
            try {
                String b64 = dataUrl;
                int comma = dataUrl.indexOf(',');
                if (comma >= 0) {
                    b64 = dataUrl.substring(comma + 1);
                }
                byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                if (bytes == null || bytes.length == 0) return "";

                File dir = new File(getFilesDir(), "covers");
                if (!dir.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    dir.mkdirs();
                }
                String fileName = "cover_" + System.currentTimeMillis() + "_"
                        + (int) (Math.random() * 9000 + 1000) + ".jpg";
                File outFile = new File(dir, fileName);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(bytes);
                    fos.flush();
                }
                return "https://" + VIRTUAL_HOST + "/custom_art/" + fileName;
            } catch (Throwable t) {
                return "";
            }
        }

        @JavascriptInterface
        public long pruneUnreferencedCovers(String activeFilesJson) {
            long freed = 0L;
            try {
                Set<String> keep = new HashSet<>();
                keep.add("widget_inline_wp.jpg");
                if (activeFilesJson != null && !activeFilesJson.isEmpty()) {
                    JSONArray arr = new JSONArray(activeFilesJson);
                    for (int i = 0; i < arr.length(); i++) {
                        String name = arr.optString(i, "");
                        if (!name.isEmpty()) {
                            keep.add(new File(name).getName());
                        }
                    }
                }
                File dir = new File(getFilesDir(), "covers");
                if (dir.exists() && dir.isDirectory()) {
                    File[] files = dir.listFiles();
                    if (files != null) {
                        for (File f : files) {
                            if (f != null && f.isFile() && !keep.contains(f.getName())) {
                                long sz = f.length();
                                if (f.delete()) {
                                    freed += sz;
                                }
                            }
                        }
                    }
                }
            } catch (Throwable ignored) {}
            return freed;
        }

        @JavascriptInterface
        public void updateTrackMetadata(
                String trackId,
                String title,
                String artist,
                String album,
                String artUrl
        ) {
            MusicService svc = getServiceOrActive();
            if (svc != null) {
                svc.updateTrackMetadataById(trackId, title, artist, album, artUrl);
            }
        }

        @JavascriptInterface
        public void embedTracksMetadataAndCover(String reqId, String payloadJson) {
            ioPool.execute(() -> executeEmbedTracksMetadataAndCover(reqId, payloadJson));
        }

        @JavascriptInterface
        public void saveCoverToGallery(
                String artUrl,
                String trackUri,
                String albumIdStr,
                String suggestedName
        ) {
            ioPool.execute(() -> {
                long albumId = -1L;
                try {
                    if (albumIdStr != null && !albumIdStr.isEmpty()) {
                        albumId = Long.parseLong(albumIdStr.trim());
                    }
                } catch (Exception ignored) {}

                byte[] bytes = resolveCoverBytesForExport(artUrl, trackUri, albumId);
                if (bytes == null || bytes.length == 0) {
                    runOnUiThread(() -> evalJs("window.onAndroidCoverSaved && window.onAndroidCoverSaved(false, '');"));
                    return;
                }

                // Detect image format from magic bytes to preserve original quality without re-compression
                String mime = "image/jpeg";
                String ext = ".jpg";
                if (bytes.length >= 8
                        && (bytes[0] & 0xFF) == 0x89
                        && bytes[1] == 0x50
                        && bytes[2] == 0x4E
                        && bytes[3] == 0x47) {
                    mime = "image/png";
                    ext = ".png";
                } else if (bytes.length >= 12
                        && bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F'
                        && bytes[8] == 'W' && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P') {
                    mime = "image/webp";
                    ext = ".webp";
                } else if (bytes.length < 3 || (bytes[0] & 0xFF) != 0xFF || (bytes[1] & 0xFF) != 0xD8) {
                    try {
                        Bitmap decoded = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                        if (decoded != null) {
                            ByteArrayOutputStream bos = new ByteArrayOutputStream();
                            decoded.compress(Bitmap.CompressFormat.JPEG, 96, bos);
                            bytes = bos.toByteArray();
                        }
                    } catch (Exception ignored) {}
                }

                String cleanBase = (suggestedName != null ? suggestedName : "")
                        .replaceAll("[\\\\/:*?\"<>|\\x00-\\x1F]+", " ")
                        .replaceAll("\\s+", " ")
                        .trim();
                if (cleanBase.isEmpty()) {
                    cleanBase = "Sonora_Cover_" + (System.currentTimeMillis() / 1000L);
                } else if (cleanBase.length() > 95) {
                    cleanBase = cleanBase.substring(0, 95).trim();
                }

                boolean ok = false;
                String savedWhere = "";
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        ContentResolver cr = getContentResolver();
                        ContentValues cv = new ContentValues();
                        cv.put(MediaStore.Images.Media.DISPLAY_NAME, cleanBase + ext);
                        cv.put(MediaStore.Images.Media.MIME_TYPE, mime);
                        cv.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Sonora");
                        cv.put(MediaStore.Images.Media.DATE_ADDED, System.currentTimeMillis() / 1000L);
                        cv.put(MediaStore.Images.Media.IS_PENDING, 1);
                        Uri col = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                        Uri itemUri = cr.insert(col, cv);
                        if (itemUri != null) {
                            try (OutputStream os = cr.openOutputStream(itemUri)) {
                                if (os == null) throw new Exception("Null OutputStream");
                                os.write(bytes);
                                os.flush();
                            }
                            ContentValues done = new ContentValues();
                            done.put(MediaStore.Images.Media.IS_PENDING, 0);
                            cr.update(itemUri, done, null, null);
                            ok = true;
                            savedWhere = "Pictures/Sonora/" + cleanBase + ext;
                        }
                    } else {
                        File picRoot = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES);
                        File dir = new File(picRoot, "Sonora");
                        if (!dir.exists() && !dir.mkdirs()) {
                            dir = getExternalFilesDir(Environment.DIRECTORY_PICTURES);
                        }
                        if (dir != null) {
                            File outFile = new File(dir, cleanBase + ext);
                            if (outFile.exists()) {
                                outFile = new File(dir, cleanBase + "_" + (System.currentTimeMillis() % 10000L) + ext);
                            }
                            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                                fos.write(bytes);
                                fos.flush();
                            }
                            MediaScannerConnection.scanFile(
                                    getApplicationContext(),
                                    new String[]{outFile.getAbsolutePath()},
                                    new String[]{mime},
                                    null
                            );
                            ok = true;
                            savedWhere = outFile.getAbsolutePath();
                        }
                    }
                } catch (Exception ignored) {
                    ok = false;
                }

                final boolean fOk = ok;
                final String fWhere = savedWhere;
                runOnUiThread(() -> evalJs("window.onAndroidCoverSaved && window.onAndroidCoverSaved("
                        + fOk + ", " + JSONObject.quote(fWhere) + ");"));
            });
        }

        private byte[] resolveCoverBytesForExport(String artUrl, String trackUri, long fallbackAlbumId) {
            try {
                if (artUrl != null && !artUrl.isEmpty() && !"__none__".equals(artUrl)) {
                    if (artUrl.startsWith("data:image/")) {
                        int comma = artUrl.indexOf(',');
                        if (comma > 0) {
                            return Base64.decode(artUrl.substring(comma + 1), Base64.DEFAULT);
                        }
                    }
                    if (artUrl.contains("/custom_art/")) {
                        int idx = artUrl.lastIndexOf("/custom_art/");
                        String filePart = artUrl.substring(idx + "/custom_art/".length());
                        int qIdx = filePart.indexOf('?');
                        if (qIdx >= 0) filePart = filePart.substring(0, qIdx);
                        String safeName = new File(filePart).getName();
                        File coverFile = new File(new File(getFilesDir(), "covers"), safeName);
                        if (coverFile.exists() && coverFile.isFile()) {
                            return readAllStreamBytes(new FileInputStream(coverFile));
                        }
                    }
                    if (artUrl.startsWith("/art?") || artUrl.contains("/art?")) {
                        Uri parsed = Uri.parse(artUrl.startsWith("/")
                                ? ("https://" + VIRTUAL_HOST + artUrl)
                                : artUrl);
                        String uParam = parsed.getQueryParameter("uri");
                        String aParam = parsed.getQueryParameter("albumId");
                        long aid = fallbackAlbumId;
                        try {
                            if (aParam != null && !aParam.isEmpty()) aid = Long.parseLong(aParam);
                        } catch (Exception ignored) {}
                        String effUri = (uParam != null && !uParam.isEmpty()) ? uParam : trackUri;
                        byte[] raw = MediaScanner.loadCoverArtBytes(getApplicationContext(), effUri, aid);
                        if (raw != null && raw.length > 0) return raw;
                    }
                    if (artUrl.startsWith("img/") || artUrl.startsWith("/img/")) {
                        String rel = artUrl.startsWith("/") ? artUrl.substring(1) : artUrl;
                        int qIdx = rel.indexOf('?');
                        if (qIdx >= 0) rel = rel.substring(0, qIdx);
                        return readAllStreamBytes(getAssets().open("www/" + rel));
                    }
                    if ((artUrl.startsWith("https://") || artUrl.startsWith("http://"))
                            && !artUrl.contains(VIRTUAL_HOST)) {
                        HttpURLConnection conn = (HttpURLConnection) new URL(artUrl).openConnection();
                        conn.setConnectTimeout(10000);
                        conn.setReadTimeout(15000);
                        conn.setInstanceFollowRedirects(true);
                        conn.setRequestProperty("User-Agent", "SonoraPlayer/1.9.56");
                        try {
                            if (conn.getResponseCode() >= 200 && conn.getResponseCode() < 300) {
                                return readAllStreamBytes(conn.getInputStream());
                            }
                        } finally {
                            conn.disconnect();
                        }
                    }
                }
                if ((trackUri != null && !trackUri.isEmpty()) || fallbackAlbumId > 0) {
                    byte[] raw = MediaScanner.loadCoverArtBytes(getApplicationContext(), trackUri, fallbackAlbumId);
                    if (raw != null && raw.length > 0) return raw;
                }
            } catch (Exception ignored) {}
            return null;
        }

        private byte[] readAllStreamBytes(InputStream is) throws Exception {
            try (InputStream in = is; ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) != -1) {
                    bos.write(buf, 0, n);
                }
                return bos.toByteArray();
            }
        }

        // ==================== ONLINE SEARCH, SECURITY CHECK & DOWNLOADS ====================

        @JavascriptInterface
        public boolean isNetworkOnline() {
            return onlineManager != null && onlineManager.isNetworkAvailable();
        }

        @JavascriptInterface
        public void suggestOnlineQueries(String reqId, String query) {
            if (onlineManager == null) return;
            onlineManager.suggestAsync(query, result -> runOnUiThread(() -> {
                evalJs("window.onAndroidOnlineSuggestResult && window.onAndroidOnlineSuggestResult("
                        + JSONObject.quote(reqId) + ", " + result.toString() + ");");
            }));
        }

        @JavascriptInterface
        public void searchOnlineTracks(String reqId, String platform, String query) {
            if (onlineManager == null) return;
            onlineManager.searchAsync(platform, query, result -> runOnUiThread(() -> {
                evalJs("window.onAndroidOnlineSearchResult && window.onAndroidOnlineSearchResult("
                        + JSONObject.quote(reqId) + ", " + result.toString() + ");");
            }));
        }

        @JavascriptInterface
        public void searchOnlineLyrics(
                String reqId,
                String title,
                String artist,
                String album,
                long durationMs,
                String customQuery
        ) {
            if (onlineManager == null) return;
            onlineManager.searchLyricsAsync(title, artist, album, durationMs, customQuery, result -> runOnUiThread(() -> {
                evalJs("window.onAndroidLyricsSearchResult && window.onAndroidLyricsSearchResult("
                        + JSONObject.quote(reqId) + ", " + result.toString() + ");");
            }));
        }

        @JavascriptInterface
        public void searchOnlineCovers(String reqId, String query) {
            if (onlineManager == null) return;
            onlineManager.searchCoversAsync(query, result -> runOnUiThread(() -> {
                evalJs("window.onAndroidCoverSearchResult && window.onAndroidCoverSearchResult("
                        + JSONObject.quote(reqId) + ", " + result.toString() + ");");
            }));
        }

        @JavascriptInterface
        public void fetchOnlineCoverDataUrl(String reqId, String artUrl) {
            if (onlineManager == null) return;
            onlineManager.fetchRemoteCoverDataUrlAsync(artUrl, result -> runOnUiThread(() -> {
                evalJs("window.onAndroidCoverFetchResult && window.onAndroidCoverFetchResult("
                        + JSONObject.quote(reqId) + ", " + result.toString() + ");");
            }));
        }

        @JavascriptInterface
        public String readEmbeddedTrackLyrics(String uriStr) {
            if (uriStr == null || uriStr.isEmpty()) return "";
            return MediaScanner.extractEmbeddedLyrics(MainActivity.this, uriStr);
        }

        @JavascriptInterface
        public void verifyDownloadUrl(String reqId, String rawUrl) {
            if (onlineManager == null) return;
            onlineManager.verifyUrlAsync(rawUrl, result -> runOnUiThread(() -> {
                evalJs("window.onAndroidUrlSecurityResult && window.onAndroidUrlSecurityResult("
                        + JSONObject.quote(reqId) + ", " + result.toString() + ");");
            }));
        }

        @JavascriptInterface
        public void fetchCollectionPage(String reqId, String rawUrl, int offset, int limit) {
            if (onlineManager == null) return;
            onlineManager.fetchCollectionPageAsync(rawUrl, offset, limit, result -> runOnUiThread(() -> {
                evalJs("window.onAndroidUrlSecurityResult && window.onAndroidUrlSecurityResult("
                        + JSONObject.quote(reqId) + ", " + result.toString() + ");");
            }));
        }

        @JavascriptInterface
        public String setYandexOAuthToken(String rawToken) {
            if (onlineManager == null) return "{\"hasToken\":false}";
            return onlineManager.setYandexOAuthToken(rawToken).toString();
        }

        @JavascriptInterface
        public String getYandexTokenStatus() {
            if (onlineManager == null) return "{\"hasToken\":false}";
            return onlineManager.getYandexTokenStatusJson().toString();
        }

        @JavascriptInterface
        public void verifyYandexToken(String reqId) {
            if (onlineManager == null) return;
            onlineManager.verifyYandexAccountAsync(result -> runOnUiThread(() -> {
                evalJs("window.onAndroidUrlSecurityResult && window.onAndroidUrlSecurityResult("
                        + JSONObject.quote(reqId) + ", " + result.toString() + ");");
            }));
        }

        @JavascriptInterface
        public void startOnlineDownload(String taskJson) {
            if (onlineManager == null) return;
            try {
                JSONObject req = new JSONObject(taskJson);
                onlineManager.startDownloadTask(req);
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void cancelOnlineDownload(String taskId) {
            if (onlineManager != null) {
                onlineManager.cancelDownload(taskId);
            }
        }

        @JavascriptInterface
        public void startOnlinePreview(String previewJson) {
            if (onlineManager == null) return;
            try {
                if (musicService != null && musicService.isPlaying()) {
                    musicService.pausePlayback();
                }
                JSONObject req = new JSONObject(previewJson);
                onlineManager.startPreview(req);
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void pauseOnlinePreview() {
            if (onlineManager != null) {
                onlineManager.pausePreview();
            }
        }

        @JavascriptInterface
        public void resumeOnlinePreview() {
            if (onlineManager != null) {
                if (musicService != null && musicService.isPlaying()) {
                    musicService.pausePlayback();
                }
                onlineManager.resumePreview();
            }
        }

        @JavascriptInterface
        public void seekOnlinePreview(long targetMs) {
            if (onlineManager != null) {
                onlineManager.seekPreview(targetMs);
            }
        }

        @JavascriptInterface
        public void stopOnlinePreview() {
            if (onlineManager != null) {
                onlineManager.stopPreview();
            }
        }

        @JavascriptInterface
        public void exitApp() {
            runOnUiThread(() -> {
                if (onlineManager != null) {
                    onlineManager.stopPreview();
                }
                if (musicService != null) {
                    musicService.shutdownAndExitApp();
                } else {
                    finishAndRemoveTask();
                    System.exit(0);
                }
            });
        }

        @JavascriptInterface
        public void startBackupExport(final String suggestedFileName, final String payloadJson) {
            final File tmp = writeUtf8TempFileSafe("sonora_exp_payload_", payloadJson);
            runOnUiThread(() -> {
                try {
                    if (pendingBackupExportTempFile != null && pendingBackupExportTempFile.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        pendingBackupExportTempFile.delete();
                    }
                    pendingBackupExportTempFile = tmp;
                    String safeName = (suggestedFileName != null && !suggestedFileName.trim().isEmpty())
                            ? suggestedFileName.trim()
                            : "SonoraRust_Backup.zip";
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("application/zip");
                    intent.putExtra(Intent.EXTRA_TITLE, safeName);
                    startActivityForResult(intent, REQ_CREATE_BACKUP_ZIP);
                } catch (Throwable err) {
                    emitBackupErrorToWeb("import_or_export_error", err.getMessage());
                }
            });
        }

        @JavascriptInterface
        public void startBackupImport(final String importOptsJson) {
            final File tmp = writeUtf8TempFileSafe("sonora_imp_opts_", importOptsJson);
            runOnUiThread(() -> {
                try {
                    if (pendingBackupImportTempFile != null && pendingBackupImportTempFile.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        pendingBackupImportTempFile.delete();
                    }
                    pendingBackupImportTempFile = tmp;
                    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                    intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                            "application/zip",
                            "application/x-zip-compressed",
                            "application/json",
                            "application/octet-stream"
                    });
                    startActivityForResult(intent, REQ_OPEN_BACKUP_ZIP);
                } catch (Throwable err) {
                    emitBackupErrorToWeb("import_error", err.getMessage());
                }
            });
        }

        @JavascriptInterface
        public void setQueueAndPlay(String queueJson, int startIndex, boolean autoPlay) {
            setQueueAndPlayWithPos(queueJson, startIndex, autoPlay, 0L);
        }

        @JavascriptInterface
        public void setQueueAndPlayWithPos(
                String queueJson,
                int startIndex,
                boolean autoPlay,
                long initialPosMs
        ) {
            if (autoPlay && onlineManager != null) {
                onlineManager.stopPreview();
            }
            MusicService svc = getServiceOrActive();
            if (svc == null) {
                pendingQueueJson = queueJson;
                pendingQueueIndex = startIndex;
                pendingQueueAutoPlay = autoPlay;
                pendingQueueResumePosMs = Math.max(0L, initialPosMs);
                return;
            }
            // Never reset or stop live MusicService playback with a cold startup init (autoPlay=false)!
            if (!autoPlay && svc.getQueueSize() > 0 && svc.isPlaying()) {
                return;
            }
            try {
                JSONArray arr = new JSONArray(queueJson);
                List<TrackItem> items = new ArrayList<>();
                for (int i = 0; i < arr.length(); i++) {
                    items.add(TrackItem.fromJson(arr.getJSONObject(i)));
                }
                long resumeMs = Math.max(0L, initialPosMs);
                if (!autoPlay && resumeMs <= 0L && svc.getPositionMs() > 0L) {
                    TrackItem curSvc = svc.getCurrentTrackForWidget();
                    int safeIdx = Math.max(0, Math.min(startIndex, items.size() - 1));
                    if (curSvc != null && !items.isEmpty() && curSvc.id != null
                            && curSvc.id.equals(items.get(safeIdx).id)) {
                        resumeMs = svc.getPositionMs();
                    }
                }
                svc.setQueue(items, startIndex, autoPlay, resumeMs);
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public String getPersistedPlaybackSnapshot() {
            try {
                SharedPreferences sp = getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, Context.MODE_PRIVATE);
                JSONObject o = new JSONObject();
                o.put("curId", sp.getString("curId", ""));
                o.put("curPositionMs", Math.max(0L, sp.getLong("curPositionMs", 0L)));
                o.put("curDurationMs", Math.max(0L, sp.getLong("curDurationMs", 0L)));
                o.put("queueIndex", sp.getInt("queueIndex", 0));
                o.put("isShuffled", sp.getBoolean("isShuffled", false));
                o.put("repeatMode", sp.getString("repeatMode", "all"));
                o.put("savedAtEpochMs", sp.getLong("savedAtEpochMs", 0L));
                String rawQ = sp.getString("queueJson", "");
                if (rawQ != null && !rawQ.isEmpty()) {
                    o.put("queue", new JSONArray(rawQ));
                } else {
                    o.put("queue", new JSONArray());
                }
                return o.toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public boolean reorderQueueByIds(String idsJson, int currentIndex) {
            MusicService svc = getServiceOrActive();
            if (svc == null) return false;
            try {
                JSONArray arr = new JSONArray(idsJson);
                return svc.reorderQueueByIds(arr, currentIndex);
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public void syncQueueMetadata(String queueJson, int currentIndex) {
            MusicService svc = getServiceOrActive();
            if (svc == null) {
                pendingQueueJson = queueJson;
                pendingQueueIndex = currentIndex;
                return;
            }
            try {
                JSONArray arr = new JSONArray(queueJson);
                svc.syncQueueMetadata(arr, currentIndex);
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void playIndex(int index) {
            if (onlineManager != null) onlineManager.stopPreview();
            MusicService svc = getServiceOrActive();
            if (svc != null) svc.playIndex(index);
        }

        @JavascriptInterface
        public void play() {
            if (onlineManager != null) onlineManager.stopPreview();
            MusicService svc = getServiceOrActive();
            if (svc != null) svc.resumePlayback();
        }

        @JavascriptInterface
        public void pause() {
            MusicService svc = getServiceOrActive();
            if (svc != null) svc.pausePlayback();
        }

        @JavascriptInterface
        public void togglePlay() {
            MusicService svc = getServiceOrActive();
            if (svc != null) {
                if (!svc.isPlaying() && onlineManager != null) {
                    onlineManager.stopPreview();
                }
                svc.togglePlayback();
            }
        }

        @JavascriptInterface
        public void next() {
            MusicService svc = getServiceOrActive();
            if (svc != null) svc.skipToNext(true);
        }

        @JavascriptInterface
        public void prev() {
            MusicService svc = getServiceOrActive();
            if (svc != null) svc.skipToPrev();
        }

        @JavascriptInterface
        public void seekTo(long ms) {
            MusicService svc = getServiceOrActive();
            if (svc != null) svc.seekToMs(ms);
        }

        @JavascriptInterface
        public void skipBy(long deltaMs) {
            MusicService svc = getServiceOrActive();
            if (svc != null) svc.skipByMs(deltaMs);
        }

        @JavascriptInterface
        public void setRepeatMode(String mode) {
            MusicService svc = getServiceOrActive();
            if (svc != null) svc.setRepeatMode(mode);
        }

        @JavascriptInterface
        public void setRestartOnPrev(boolean enabled) {
            MusicService svc = getServiceOrActive();
            if (svc != null) svc.setRestartOnPrev(enabled);
        }

        @JavascriptInterface
        public void setSkipStepSec(int sec) {
            MusicService svc = getServiceOrActive();
            if (svc != null) svc.setSkipStepSec(sec);
        }

        @JavascriptInterface
        public void setTrackGapMs(int ms) {
            pendingTrackGapMs = ms;
            MusicService svc = getServiceOrActive();
            if (svc != null) svc.setTrackGapMs(ms);
        }

        @JavascriptInterface
        public void setSpeed(float speed) {
            MusicService svc = getServiceOrActive();
            if (svc != null) svc.setPlaybackSpeed(speed);
        }

        @JavascriptInterface
        public void setVolume(float vol) {
            if (onlineManager != null) onlineManager.setPreviewVolume(vol);
            MusicService svc = getServiceOrActive();
            if (svc != null) svc.setVolumeLevel(vol);
        }

        @JavascriptInterface
        public void setExtendedVolume(float linearGain, int boostPercent) {
            pendingLinearGain = linearGain;
            pendingBoostPct = boostPercent;
            if (onlineManager != null) onlineManager.setPreviewVolume(linearGain);
            MusicService svc = getServiceOrActive();
            if (svc != null) svc.setExtendedVolume(linearGain, boostPercent);
        }

        @JavascriptInterface
        public void setEqualizer(boolean enabled, String bandsJson, int bassPercent) {
            MusicService svc = getServiceOrActive();
            if (svc == null) return;
            try {
                JSONArray arr = new JSONArray(bandsJson);
                int n = Math.min(10, arr.length());
                int[] bands = new int[Math.max(5, n)];
                for (int i = 0; i < n; i++) {
                    bands[i] = arr.optInt(i, 0);
                }
                svc.setEqualizerSettings(enabled, bands, bassPercent);
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void setRustStudioDsp(
                boolean enabled,
                String bandsJson,
                float preampDb,
                int bassPercent,
                int stereoWidthPercent,
                int crossfeedPercent,
                boolean limiterEnabled
        ) {
            int[] bands = new int[10];
            try {
                if (bandsJson != null && !bandsJson.isEmpty()) {
                    JSONArray arr = new JSONArray(bandsJson);
                    int n = Math.min(10, arr.length());
                    bands = new int[Math.max(5, n)];
                    for (int i = 0; i < n; i++) {
                        bands[i] = arr.optInt(i, 0);
                    }
                }
            } catch (Exception ignored) {}
            RustCore.configureDspSafe(
                    enabled,
                    bands,
                    preampDb,
                    bassPercent,
                    stereoWidthPercent,
                    crossfeedPercent,
                    limiterEnabled
            );
            MusicService svc = getServiceOrActive();
            if (svc != null) {
                svc.setRustStudioDspSettings(
                        enabled,
                        bands,
                        preampDb,
                        bassPercent,
                        stereoWidthPercent,
                        crossfeedPercent,
                        limiterEnabled
                );
            }
        }

        @JavascriptInterface
        public String getRustSpectrumJson(int count) {
            MusicService svc = getServiceOrActive();
            boolean playing = svc != null && svc.isPlaying();
            int n = Math.max(8, Math.min(32, count));
            float[] spec = RustCore.getSpectrumSafe(n, playing);
            if (spec == null || spec.length < n) {
                return "";
            }
            StringBuilder sb = new StringBuilder(n * 6 + 32);
            sb.append("{\"bars\":[");
            for (int i = 0; i < n; i++) {
                if (i > 0) sb.append(',');
                int milli = Math.round(spec[i] * 1000.0f);
                sb.append(milli / 1000).append('.').append(String.format(java.util.Locale.US, "%03d", Math.abs(milli % 1000)));
            }
            float bass = spec.length > n ? spec[n] : 0.0f;
            float peak = spec.length > n + 1 ? spec[n + 1] : 0.0f;
            sb.append("],\"bass\":").append(String.format(java.util.Locale.US, "%.3f", bass));
            sb.append(",\"peak\":").append(String.format(java.util.Locale.US, "%.3f", peak)).append('}');
            return sb.toString();
        }

        @JavascriptInterface
        public String getRustTelemetryJson() {
            return RustCore.getTelemetryJsonSafe();
        }

        @JavascriptInterface
        public int loadRustSearchIndex(String tsvPayload) {
            if (!RustCore.isLoaded() || tsvPayload == null) return 0;
            try {
                return RustCore.nativeLoadSearchIndex(tsvPayload);
            } catch (Throwable ignored) {
                return 0;
            }
        }

        @JavascriptInterface
        public String searchRustTracks(String query, int limit) {
            if (!RustCore.isLoaded() || query == null) return "";
            try {
                return RustCore.nativeSearchTracks(query, Math.max(1, limit));
            } catch (Throwable ignored) {
                return "";
            }
        }

        @JavascriptInterface
        public void setSleepTimer(int minutes, boolean stopAtTrackEnd) {
            MusicService svc = getServiceOrActive();
            if (svc != null) svc.setSleepTimer(minutes, stopAtTrackEnd);
        }

        @JavascriptInterface
        public void setAbLoop(long startMs, long endMs) {
            MusicService svc = getServiceOrActive();
            if (svc != null) svc.setAbLoop(startMs, endMs);
        }

        @JavascriptInterface
        public String getFastPlaybackTick() {
            MusicService svc = getServiceOrActive();
            if (svc != null) {
                return svc.getFastTickJsonString();
            }
            return "{\"playing\":false,\"positionMs\":0,\"durationMs\":0,\"index\":-1,\"qLen\":0,\"trackId\":\"\"}";
        }

        @JavascriptInterface
        public String getPlayerState() {
            MusicService svc = getServiceOrActive();
            if (svc != null) {
                return svc.getStateJson().toString();
            }
            return "{\"playing\":false,\"positionMs\":0,\"durationMs\":0,\"index\":-1}";
        }

        @JavascriptInterface
        public String getServiceQueueJson() {
            MusicService svc = getServiceOrActive();
            if (svc != null) {
                return svc.getFullQueueJson().toString();
            }
            return "[]";
        }

        @JavascriptInterface
        public String drainPlaybackStats() {
            MusicService svc = getServiceOrActive();
            if (svc != null) {
                return svc.drainPlaybackStatsJson().toString();
            }
            return "{}";
        }

        @JavascriptInterface
        public void setSystemBars(String statusHex, String navHex, boolean isLightTheme) {
            runOnUiThread(() -> applyBarColors(statusHex, navHex, isLightTheme));
        }

        /**
         * Syncs active Sonora theme colors, Scarlet Forest preset, corner style, and widget opacity
         * to SharedPreferences and refreshes all placed Android home screen widgets in real time.
         */
        @JavascriptInterface
        public void syncWidgetTheme(String themeJson) {
            if (themeJson == null || themeJson.isEmpty()) return;
            try {
                JSONObject o = new JSONObject(themeJson);
                SharedPreferences sp = getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, Context.MODE_PRIVATE);
                SharedPreferences.Editor ed = sp.edit();
                if (o.has("themeId")) ed.putString("themeId", o.optString("themeId", "obsidian_neon"));
                String effectiveWp = sp.getString("wallpaperUrl", "");
                if (o.has("wallpaperUrl")) {
                    String wp = o.optString("wallpaperUrl", "");
                    if (wp.startsWith("data:image/")) {
                        try {
                            int comma = wp.indexOf(',');
                            if (comma >= 0) {
                                byte[] bytes = Base64.decode(wp.substring(comma + 1), Base64.DEFAULT);
                                if (bytes != null && bytes.length > 0) {
                                    File dir = new File(getFilesDir(), "covers");
                                    if (!dir.exists()) dir.mkdirs();
                                    File outF = new File(dir, "widget_inline_wp.jpg");
                                    try (FileOutputStream fos = new FileOutputStream(outF)) {
                                        fos.write(bytes);
                                        fos.flush();
                                    }
                                    wp = "https://" + VIRTUAL_HOST + "/custom_art/widget_inline_wp.jpg?ts="
                                            + System.currentTimeMillis();
                                }
                            }
                        } catch (Throwable ignored) {}
                    }
                    ed.putString("wallpaperUrl", wp);
                    effectiveWp = wp;
                }
                if (o.has("dimPct")) {
                    ed.putInt("dimPct", Math.max(0, Math.min(80, o.optInt("dimPct", 32))));
                }
                if (o.has("bgHex")) ed.putString("bgHex", o.optString("bgHex", "#0B0D17"));
                if (o.has("cardHex")) ed.putString("cardHex", o.optString("cardHex", "#191E34"));
                if (o.has("textHex")) ed.putString("textHex", o.optString("textHex", "#F3F5FF"));
                if (o.has("mutedHex")) ed.putString("mutedHex", o.optString("mutedHex", "#949BC0"));
                if (o.has("accentHex")) ed.putString("accentHex", o.optString("accentHex", "#7C5CFF"));
                if (o.has("accent2Hex")) ed.putString("accent2Hex", o.optString("accent2Hex", "#00D2FF"));
                if (o.has("accent3Hex")) ed.putString("accent3Hex", o.optString("accent3Hex", ""));
                if (o.has("accent4Hex")) ed.putString("accent4Hex", o.optString("accent4Hex", ""));
                if (o.has("isLight")) ed.putBoolean("isLight", o.optBoolean("isLight", false));
                if (o.has("opacityPct")) {
                    int op = Math.max(20, Math.min(100, o.optInt("opacityPct", 88)));
                    ed.putInt("opacityPct", op);
                }
                if (o.has("cornerStyle")) ed.putString("cornerStyle", o.optString("cornerStyle", "normal"));
                if (o.has("colorblindMode")) ed.putString("colorblindMode", o.optString("colorblindMode", "off"));
                if (o.has("colorblindFilterArt")) ed.putBoolean("colorblindFilterArt", o.optBoolean("colorblindFilterArt", false));
                ed.commit();
                SonoraWidgetProvider.invalidateThemeWallpaperIfChanged(effectiveWp);
                final Context appCtx = getApplicationContext();
                SonoraWidgetProvider.updateAllWidgets(appCtx);
                runOnUiThread(() -> SonoraWidgetProvider.updateAllWidgets(appCtx));
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void setWidgetShuffleState(boolean shuffled, String preShuffleIdsJson) {
            try {
                JSONArray arr = (preShuffleIdsJson != null && !preShuffleIdsJson.isEmpty())
                        ? new JSONArray(preShuffleIdsJson)
                        : new JSONArray();
                MusicService svc = getServiceOrActive();
                if (svc != null) {
                    svc.setWidgetShuffleFromWeb(shuffled, arr);
                } else {
                    getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, Context.MODE_PRIVATE)
                            .edit()
                            .putBoolean("isShuffled", shuffled)
                            .putString("preShuffleIdsJson", arr.toString())
                            .apply();
                    SonoraWidgetProvider.updateAllWidgets(getApplicationContext());
                }
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void syncWidgetFavorites(String favIdsJson) {
            try {
                String clean = (favIdsJson != null && !favIdsJson.isEmpty()) ? favIdsJson : "[]";
                getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, Context.MODE_PRIVATE)
                        .edit()
                        .putString("favIdsJson", clean)
                        .apply();
                MusicService svc = getServiceOrActive();
                if (svc != null) {
                    svc.refreshNotificationOnly();
                }
                SonoraWidgetProvider.updateAllWidgets(getApplicationContext());
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public String drainWidgetFavoriteChanges() {
            try {
                SharedPreferences sp = getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, Context.MODE_PRIVATE);
                String raw = sp.getString("pendingFavOpsJson", "{}");
                if (raw != null && !raw.isEmpty() && !"{}".equals(raw)) {
                    sp.edit().putString("pendingFavOpsJson", "{}").apply();
                    return raw;
                }
            } catch (Exception ignored) {}
            return "{}";
        }

        @JavascriptInterface
        public String requestPinWidget() {
            try {
                AppWidgetManager mgr = AppWidgetManager.getInstance(MainActivity.this);
                if (mgr != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        && mgr.isRequestPinAppWidgetSupported()) {
                    ComponentName cn = new ComponentName(MainActivity.this, SonoraWidgetProvider.class);
                    boolean ok = mgr.requestPinAppWidget(cn, null, null);
                    return ok ? "pinned_dialog" : "manual_only";
                }
            } catch (Throwable ignored) {}
            return "manual_only";
        }

        @JavascriptInterface
        public void hapticTick() {
            runOnUiThread(() -> {
                if (webView != null) {
                    webView.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);
                }
            });
        }

        @JavascriptInterface
        public void pickVideoForExtraction() {
            runOnUiThread(() -> {
                // 1. Primary: launch visual Android Gallery (MIUI / OneUI / Google Photos video grid)
                try {
                    Intent galIntent = new Intent(Intent.ACTION_PICK, MediaStore.Video.Media.EXTERNAL_CONTENT_URI);
                    galIntent.setType("video/*");
                    galIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivityForResult(galIntent, REQ_PICK_VIDEO_EXTRACT);
                    return;
                } catch (Exception ignoredGallery) {}

                // 2. Fallback: Android 13+ visual Photo/Video Picker sheet
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    try {
                        Intent photoPicker = new Intent(MediaStore.ACTION_PICK_IMAGES);
                        photoPicker.setType("video/*");
                        photoPicker.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivityForResult(photoPicker, REQ_PICK_VIDEO_EXTRACT);
                        return;
                    } catch (Exception ignoredPhotoPicker) {}
                }

                // 3. Final fallback: system content chooser
                try {
                    Intent fallback = new Intent(Intent.ACTION_GET_CONTENT);
                    fallback.addCategory(Intent.CATEGORY_OPENABLE);
                    fallback.setType("video/*");
                    fallback.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivityForResult(Intent.createChooser(fallback, tr("Выберите видео", "Choose video")), REQ_PICK_VIDEO_EXTRACT);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, tr("Не удалось открыть галерею видео", "Could not open video gallery"), Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public void extractVideoFrameAt(final String reqId, final long timeMs) {
            final Uri vid = activeExtractVideoUri;
            ioPool.execute(() -> {
                JSONObject res = VideoAudioExtractor.extractSingleFrameAt(getApplicationContext(), vid, timeMs);
                final String qReq = JSONObject.quote(reqId != null ? reqId : "");
                final String payload = res.toString();
                runOnUiThread(() -> evalJs("window.onAndroidVideoFrameResult && window.onAndroidVideoFrameResult("
                        + qReq + ", " + payload + ");"));
            });
        }

        @JavascriptInterface
        public void startVideoAudioExtraction(final String payloadJson) {
            final Uri vid = activeExtractVideoUri;
            new Thread(() -> {
                try {
                    JSONObject req = new JSONObject(payloadJson != null ? payloadJson : "{}");
                    String title = req.optString("title", "Аудио из видео");
                    String artist = req.optString("artist", "Неизвестный исполнитель");
                    String album = req.optString("album", "Из видео");
                    String coverDataUrl = req.optString("coverDataUrl", "");

                    VideoAudioExtractor.extractAudioOnly(
                            getApplicationContext(),
                            onlineManager,
                            vid,
                            title,
                            artist,
                            album,
                            coverDataUrl,
                            (status, stage, percent, trackJson) -> {
                                try {
                                    JSONObject ev = new JSONObject();
                                    ev.put("status", status);
                                    ev.put("stage", stage);
                                    ev.put("percent", percent);
                                    if (trackJson != null) ev.put("track", trackJson);
                                    final String evStr = ev.toString();
                                    final boolean isDone = "completed".equals(status) || "error".equals(status);
                                    runOnUiThread(() -> {
                                        if (isDone && webView != null) {
                                            webView.clearCache(false);
                                        }
                                        evalJs("window.onAndroidVideoExtractProgress && window.onAndroidVideoExtractProgress("
                                                + evStr + ");");
                                    });
                                } catch (Exception ignored) {}
                            }
                    );
                } catch (Exception e) {
                    try {
                        JSONObject err = new JSONObject();
                        err.put("status", "error");
                        err.put("stage", "Ошибка запуска извлечения: " + e.getMessage());
                        err.put("percent", 0);
                        final String errStr = err.toString();
                        runOnUiThread(() -> evalJs(
                                "window.onAndroidVideoExtractProgress && window.onAndroidVideoExtractProgress("
                                        + errStr + ");"
                        ));
                    } catch (Exception ignored) {}
                }
            }, "SonoraVideoAudioExtractor").start();
        }

        @JavascriptInterface
        public void restoreMissingCovers(final String tracksJsonStr, final boolean forceRecheckAll) {
            if (onlineManager == null) return;
            try {
                final JSONArray arr = new JSONArray(tracksJsonStr != null && !tracksJsonStr.isEmpty() ? tracksJsonStr : "[]");
                onlineManager.restoreMissingCoversAsync(arr, forceRecheckAll, ev -> {
                    if (ev == null) return;
                    final String evJson = ev.toString();
                    final boolean isDone = "done".equals(ev.optString("status", ""));
                    runOnUiThread(() -> {
                        if (isDone && webView != null) {
                            webView.clearCache(false);
                        }
                        evalJs("window.onAndroidCoverRestoreEvent && window.onAndroidCoverRestoreEvent(" + evJson + ");");
                    });
                });
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void checkAppUpdate(final String customSource, final boolean silent) {
            if (appUpdateManager != null) {
                appUpdateManager.checkUpdateAsync(customSource, silent);
            }
        }

        @JavascriptInterface
        public void downloadAppUpdate(final String apkUrl, final String sha256, final long versionCode) {
            if (appUpdateManager != null) {
                appUpdateManager.downloadAndInstallAsync(apkUrl, sha256, versionCode);
            }
        }

        @JavascriptInterface
        public void cancelAppUpdateDownload() {
            if (appUpdateManager != null) {
                appUpdateManager.cancelDownload();
            }
        }

        @JavascriptInterface
        public void installReadyAppUpdate() {
            if (appUpdateManager != null) {
                final File ready = appUpdateManager.getReadyApkFile();
                if (ready != null) {
                    runOnUiThread(() -> promptInstallUpdateApk(ready));
                }
            }
        }

        @JavascriptInterface
        public void setAppLanguage(String lang) {
            String clean = "en".equalsIgnoreCase(lang) ? "en" : "ru";
            try {
                getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, Context.MODE_PRIVATE)
                        .edit()
                        .putString("app_lang", clean)
                        .apply();
                SonoraWidgetProvider.updateAllWidgets(getApplicationContext());
                MusicService svc = getServiceOrActive();
                if (svc != null) {
                    svc.refreshNotificationOnly();
                }
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public String getAudioOutputState() {
            try {
                MusicService svc = getServiceOrActive();
                if (svc != null) {
                    return svc.getAudioOutputStateJson().toString();
                }
                AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
                return MusicService.buildAudioOutputStateJson(getApplicationContext(), am).toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public void setHeadphonePrefs(
                boolean autoPause,
                boolean autoResume,
                boolean buttonsEnabled,
                boolean multiClick
        ) {
            try {
                getSharedPreferences(SonoraWidgetProvider.WIDGET_PREFS, Context.MODE_PRIVATE)
                        .edit()
                        .putBoolean("hp_auto_pause", autoPause)
                        .putBoolean("hp_auto_resume", autoResume)
                        .putBoolean("hp_buttons_enabled", buttonsEnabled)
                        .putBoolean("hp_multi_click", multiClick)
                        .apply();
                MusicService svc = getServiceOrActive();
                if (svc != null) {
                    svc.setHeadphonePrefs(autoPause, autoResume, buttonsEnabled, multiClick);
                }
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void openSystemAudioOutputSwitcher() {
            runOnUiThread(() -> {
                // 1. Android 14+ (API 34+, including Xiaomi HyperOS 1/2/3):
                //    Use official MediaRouter2.showSystemOutputSwitcher() which opens SystemUI's
                //    native Media Output Switcher (MiPlay / HyperOS SystemUI dialog) directly over
                //    Sonora. NEVER start legacy com.android.settings.panel.action.MEDIA_OUTPUT or
                //    VOLUME, because Xiaomi HyperOS SettingsPanelActivity crashes com.android.settings
                //    with NullPointerException ("owner.viewModelStore must not be null").
                if (Build.VERSION.SDK_INT >= 34) {
                    try {
                        MediaRouter2 mr2 = MediaRouter2.getInstance(MainActivity.this);
                        if (mr2 != null && mr2.showSystemOutputSwitcher()) {
                            return;
                        }
                    } catch (Throwable ignored) {}
                }

                // 2. Universal crash-free fallback (Android 8–13 & OEMs where MediaRouter2 declines):
                //    Show system STREAM_MUSIC floating volume HUD, which includes the native audio
                //    output switcher button on Xiaomi MIUI/HyperOS, Samsung OneUI, ColorOS, and AOSP.
                try {
                    AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
                    if (am != null) {
                        am.adjustStreamVolume(
                                AudioManager.STREAM_MUSIC,
                                AudioManager.ADJUST_SAME,
                                AudioManager.FLAG_SHOW_UI
                        );
                        return;
                    }
                } catch (Throwable ignored) {}

                // 3. Final fallback: Bluetooth device settings
                try {
                    Intent bt = new Intent(Settings.ACTION_BLUETOOTH_SETTINGS);
                    bt.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(bt);
                } catch (Throwable ignored) {}
            });
        }

        @JavascriptInterface
        public void openBluetoothSettings() {
            runOnUiThread(() -> {
                try {
                    Intent bt = new Intent(Settings.ACTION_BLUETOOTH_SETTINGS);
                    bt.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(bt);
                } catch (Exception e) {
                    Toast.makeText(
                            MainActivity.this,
                            tr("Не удалось открыть настройки Bluetooth", "Could not open Bluetooth settings"),
                            Toast.LENGTH_SHORT
                    ).show();
                }
            });
        }

        @JavascriptInterface
        public void requestBluetoothConnectPermission() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    if (checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)
                            != PackageManager.PERMISSION_GRANTED) {
                        requestPermissions(
                                new String[]{Manifest.permission.BLUETOOTH_CONNECT},
                                REQ_PERM_BT_CONNECT
                        );
                        return;
                    }
                }
                Toast.makeText(
                        MainActivity.this,
                        tr("Доступ к Bluetooth уже предоставлен", "Bluetooth access already granted"),
                        Toast.LENGTH_SHORT
                ).show();
            });
        }

        @JavascriptInterface
        public void openAppSystemSettings() {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                    i.setData(Uri.fromParts("package", getPackageName(), null));
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                } catch (Exception e) {
                    Toast.makeText(
                            MainActivity.this,
                            tr("Не удалось открыть системные настройки Sonora", "Could not open app settings"),
                            Toast.LENGTH_SHORT
                    ).show();
                }
            });
        }

        @JavascriptInterface
        public void showToast(String text) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, text, Toast.LENGTH_SHORT).show());
        }
    }

    private void executeEmbedTracksMetadataAndCover(String reqId, String payloadJson) {
        final String safeReqId = reqId != null ? reqId : "";
        if (onlineManager == null || payloadJson == null || payloadJson.isEmpty()) {
            emitEmbedBatchErrorToWeb(safeReqId, "empty_payload", false);
            return;
        }
        try {
            JSONObject root = new JSONObject(payloadJson);
            String defaultCoverAction = root.optString("coverAction", "keep");
            String sharedCoverSpec = root.optString("coverDataUrl", "");
            boolean silent = root.optBoolean("silent", false);
            JSONArray tracksArr = root.optJSONArray("tracks");
            if (tracksArr == null || tracksArr.length() == 0) {
                emitEmbedBatchErrorToWeb(safeReqId, "no_tracks", false);
                return;
            }

            OnlineAudioManager.SavedArtwork sharedNewArt = null;
            if ("set".equals(defaultCoverAction) && !sharedCoverSpec.isEmpty()) {
                sharedNewArt = onlineManager.prepareCoverArtworkInRam(sharedCoverSpec);
            }

            PendingEmbedBatch batch = new PendingEmbedBatch();
            batch.reqId = safeReqId;
            List<Uri> consentMediaUris = new ArrayList<>();
            IntentSender recoverableSender = null;

            for (int i = 0; i < tracksArr.length(); i++) {
                JSONObject item = tracksArr.optJSONObject(i);
                if (item == null) continue;
                String id = item.optString("id", "");
                String uriStr = item.optString("uri", "");
                String safUriStr = item.optString("safUri", "");
                if (uriStr.isEmpty() && safUriStr.isEmpty()) continue;
                String canonicalUriStr = !uriStr.isEmpty() ? uriStr : safUriStr;

                PendingEmbedJob job = new PendingEmbedJob();
                job.id = id;
                job.canonicalUriStr = canonicalUriStr;
                job.albumId = item.optLong("albumId", -1L);
                job.fileName = item.optString("fileName", "");
                job.title = item.optString("title", "");
                job.artist = item.optString("artist", "");
                job.album = item.optString("album", "");
                job.oldArtUrl = item.optString("oldArtUrl", "");
                job.coverAction = item.optString("coverAction", defaultCoverAction);

                Uri readUri = !safUriStr.isEmpty() ? Uri.parse(safUriStr) : Uri.parse(canonicalUriStr);
                File srcTmp = null;
                try {
                    srcTmp = File.createTempFile("sonora_emb_in_", ".tmp", getCacheDir());
                    InputStream is = null;
                    try {
                        is = getContentResolver().openInputStream(readUri);
                    } catch (Throwable ignored) {
                        is = null;
                    }
                    if (is == null && !canonicalUriStr.equals(readUri.toString())) {
                        readUri = Uri.parse(canonicalUriStr);
                        is = getContentResolver().openInputStream(readUri);
                    }
                    if (is == null) continue;
                    try (InputStream closeableIn = is;
                         FileOutputStream fos = new FileOutputStream(srcTmp)) {
                        byte[] buf = new byte[32768];
                        int n;
                        while ((n = closeableIn.read(buf)) != -1) {
                            fos.write(buf, 0, n);
                        }
                    }

                    OnlineAudioManager.SavedArtwork effectiveArt = null;
                    if ("set".equals(job.coverAction)) {
                        String perTrackSpec = item.optString("coverDataUrl", "");
                        effectiveArt = !perTrackSpec.isEmpty()
                                ? onlineManager.prepareCoverArtworkInRam(perTrackSpec)
                                : sharedNewArt;
                    } else if ("keep".equals(job.coverAction)) {
                        byte[] existingCov = MediaScanner.loadCoverArtBytes(getApplicationContext(), canonicalUriStr, -1L);
                        effectiveArt = OnlineAudioManager.wrapExistingJpegBytesAsArtwork(existingCov);
                    }

                    String existingLyrics = MediaScanner.extractEmbeddedLyrics(getApplicationContext(), canonicalUriStr);
                    byte[] rawCovBytes = (effectiveArt != null) ? effectiveArt.jpegBytes : null;

                    // 1. Prefer Ultra-Low-RAM 64 KB Streaming Rust Tag/Cover Engine (< 128 KB RAM even on 250 MB FLAC!)
                    File taggedOut = RustCore.tryRewriteAudioTagsStreaming(
                            srcTmp,
                            getCacheDir(),
                            job.fileName,
                            job.title,
                            job.artist,
                            job.album,
                            existingLyrics,
                            rawCovBytes
                    );

                    // 2. Fallback to JVM container muxer for MP4/M4A stco/co64 or Ogg/Opus pages
                    if (taggedOut == null || !taggedOut.exists() || taggedOut.length() < 44L) {
                        taggedOut = onlineManager.rewriteExistingAudioFileTagsAndCover(
                                srcTmp,
                                job.fileName,
                                job.title,
                                job.artist,
                                job.album,
                                effectiveArt,
                                existingLyrics
                        );
                    }
                    if (taggedOut == null || !taggedOut.exists() || taggedOut.length() < 44L) {
                        if (taggedOut != null && taggedOut.exists()) {
                            //noinspection ResultOfMethodCallIgnored
                            taggedOut.delete();
                        }
                        continue;
                    }
                    job.taggedTempFile = taggedOut;
                    job.finalSizeBytes = taggedOut.length();
                    job.embeddedCoverBytes = (effectiveArt != null) ? effectiveArt.jpegBytes : null;
                } catch (Throwable prepErr) {
                    if (job.taggedTempFile != null && job.taggedTempFile.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        job.taggedTempFile.delete();
                    }
                    continue;
                } finally {
                    if (srcTmp != null && srcTmp.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        srcTmp.delete();
                    }
                }

                batch.allJobs.add(job);

                // Prefer writing via SAF URI first if available, otherwise canonical MediaStore/Document URI
                boolean wrote = false;
                SecurityException lastSecEx = null;
                if (!safUriStr.isEmpty()) {
                    try {
                        writeTaggedTempIntoTargetUri(job, Uri.parse(safUriStr));
                        wrote = true;
                    } catch (SecurityException se) {
                        lastSecEx = se;
                    } catch (Throwable ignored) {}
                }
                if (!wrote) {
                    Uri canonUri = Uri.parse(canonicalUriStr);
                    job.writeTargetUri = canonUri;
                    try {
                        writeTaggedTempIntoTargetUri(job, canonUri);
                        wrote = true;
                    } catch (SecurityException se) {
                        lastSecEx = se;
                    } catch (Throwable ignored) {}
                }

                if (wrote) {
                    finalizeWrittenEmbedJob(job);
                } else if (!silent && lastSecEx != null && canonicalUriStr.startsWith("content://media/")) {
                    batch.pendingConsentJobs.add(job);
                    consentMediaUris.add(Uri.parse(canonicalUriStr));
                    if (Build.VERSION.SDK_INT == Build.VERSION_CODES.Q
                            && lastSecEx instanceof android.app.RecoverableSecurityException
                            && recoverableSender == null) {
                        recoverableSender = ((android.app.RecoverableSecurityException) lastSecEx)
                                .getUserAction()
                                .getActionIntent()
                                .getIntentSender();
                    }
                } else {
                    cleanupEmbedJobTempFile(job);
                }
            }

            if (!batch.pendingConsentJobs.isEmpty() && !silent) {
                try {
                    IntentSender sender = null;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && !consentMediaUris.isEmpty()) {
                        PendingIntent pi = MediaStore.createWriteRequest(getContentResolver(), consentMediaUris);
                        sender = pi.getIntentSender();
                    } else if (recoverableSender != null) {
                        sender = recoverableSender;
                    }
                    if (sender != null) {
                        final IntentSender finalSender = sender;
                        pendingEmbedBatch = batch;
                        runOnUiThread(() -> {
                            try {
                                startIntentSenderForResult(finalSender, REQ_WRITE_MEDIA, null, 0, 0, 0);
                            } catch (Throwable launchErr) {
                                pendingEmbedBatch = null;
                                ioPool.execute(() -> finishPendingEmbedBatchAfterConsent(batch, false));
                            }
                        });
                        return;
                    }
                } catch (Throwable ignored) {}
                for (PendingEmbedJob pj : batch.pendingConsentJobs) {
                    cleanupEmbedJobTempFile(pj);
                }
                batch.pendingConsentJobs.clear();
            }

            emitEmbedBatchSuccessToWeb(batch, false);
        } catch (Throwable e) {
            emitEmbedBatchErrorToWeb(safeReqId, e.getMessage() != null ? e.getMessage() : "embed_error", false);
        }
    }

    private void finishPendingEmbedBatchAfterConsent(PendingEmbedBatch batch, boolean granted) {
        if (batch == null) return;
        if (granted) {
            for (PendingEmbedJob job : batch.pendingConsentJobs) {
                try {
                    if (job.taggedTempFile != null && job.taggedTempFile.exists() && job.writeTargetUri != null) {
                        writeTaggedTempIntoTargetUri(job, job.writeTargetUri);
                        finalizeWrittenEmbedJob(job);
                    }
                } catch (Throwable ignored) {
                } finally {
                    cleanupEmbedJobTempFile(job);
                }
            }
        } else {
            for (PendingEmbedJob job : batch.pendingConsentJobs) {
                cleanupEmbedJobTempFile(job);
            }
        }
        batch.pendingConsentJobs.clear();
        emitEmbedBatchSuccessToWeb(batch, !granted);
    }

    private void writeTaggedTempIntoTargetUri(PendingEmbedJob job, Uri targetUri) throws Exception {
        MusicService svc = getServiceOrActive();
        long[] suspended = (svc != null) ? svc.suspendActiveTrackForFileRewrite(job.id, job.canonicalUriStr) : null;
        try {
            OnlineAudioManager.overwriteContentUriFromFile(getApplicationContext(), targetUri, job.taggedTempFile);
            job.written = true;
            if (job.canonicalUriStr != null && job.canonicalUriStr.startsWith("content://media/")) {
                try {
                    ContentValues cv = new ContentValues();
                    if (job.title != null && !job.title.trim().isEmpty()) {
                        cv.put(MediaStore.Audio.Media.TITLE, job.title.trim());
                    }
                    if (job.artist != null && !job.artist.trim().isEmpty()) {
                        cv.put(MediaStore.Audio.Media.ARTIST, job.artist.trim());
                    }
                    if (job.album != null && !job.album.trim().isEmpty()) {
                        cv.put(MediaStore.Audio.Media.ALBUM, job.album.trim());
                    }
                    if (cv.size() > 0) {
                        getContentResolver().update(Uri.parse(job.canonicalUriStr), cv, null, null);
                    }
                } catch (Throwable ignored) {}
            }
        } finally {
            if (suspended != null && svc != null) {
                svc.resumeActiveTrackAfterFileRewrite(suspended[1] == 1L, suspended[2]);
            }
        }
    }

    private void finalizeWrittenEmbedJob(PendingEmbedJob job) {
        cleanupEmbedJobTempFile(job);

        long stamp = System.currentTimeMillis() % 10000000L;
        MediaScanner.invalidateCoverArtCache(job.canonicalUriStr, job.albumId);
        if (job.embeddedCoverBytes != null && job.embeddedCoverBytes.length >= 32) {
            MediaScanner.putCoverArtCache(job.canonicalUriStr, job.albumId, job.embeddedCoverBytes);
            job.resolvedArtUrl = MediaScanner.buildArtUrl(job.canonicalUriStr, job.albumId) + "&cv=" + stamp;
        } else if ("clear".equals(job.coverAction)) {
            job.resolvedArtUrl = "__none__";
        } else {
            job.resolvedArtUrl = MediaScanner.buildArtUrl(job.canonicalUriStr, job.albumId) + "&cv=" + stamp;
        }

        MusicService svc = getServiceOrActive();
        if (svc != null && job.id != null && !job.id.isEmpty()) {
            svc.updateTrackMetadataById(job.id, job.title, job.artist, job.album, job.resolvedArtUrl);
        }
        try {
            getContentResolver().notifyChange(Uri.parse(job.canonicalUriStr), null);
        } catch (Throwable ignored) {}
    }

    private void cleanupEmbedJobTempFile(PendingEmbedJob job) {
        if (job != null && job.taggedTempFile != null && job.taggedTempFile.exists()) {
            //noinspection ResultOfMethodCallIgnored
            job.taggedTempFile.delete();
        }
    }

    private void deleteOldCustomCoverIfTrackOwned(String oldArtUrl) {
        if (oldArtUrl == null || !oldArtUrl.contains("/custom_art/")) return;
        try {
            int idx = oldArtUrl.lastIndexOf("/custom_art/");
            String filePart = oldArtUrl.substring(idx + "/custom_art/".length());
            int qIdx = filePart.indexOf('?');
            if (qIdx >= 0) filePart = filePart.substring(0, qIdx);
            filePart = new File(filePart).getName();
            if ("widget_inline_wp.jpg".equals(filePart)) return;
            File f = new File(new File(getFilesDir(), "covers"), filePart);
            if (f.exists() && f.isFile()) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
        } catch (Throwable ignored) {}
    }

    private void emitEmbedBatchSuccessToWeb(PendingEmbedBatch batch, boolean denied) {
        try {
            JSONObject res = new JSONObject();
            JSONArray updated = new JSONArray();
            int writtenCount = 0;
            for (PendingEmbedJob job : batch.allJobs) {
                if (!job.written) continue;
                writtenCount++;
                JSONObject item = new JSONObject();
                item.put("id", job.id != null ? job.id : "");
                item.put("uri", job.canonicalUriStr != null ? job.canonicalUriStr : "");
                item.put("artUrl", job.resolvedArtUrl != null ? job.resolvedArtUrl : "");
                item.put("sizeBytes", job.finalSizeBytes);
                item.put("title", job.title != null ? job.title : "");
                item.put("artist", job.artist != null ? job.artist : "");
                item.put("album", job.album != null ? job.album : "");
                updated.put(item);
            }
            res.put("ok", writtenCount > 0);
            res.put("writtenCount", writtenCount);
            res.put("totalCount", batch.allJobs.size());
            res.put("denied", denied);
            res.put("items", updated);
            final String jsonStr = res.toString();
            final String qReqId = JSONObject.quote(batch.reqId != null ? batch.reqId : "");
            runOnUiThread(() -> {
                if (webView != null) {
                    webView.clearCache(false);
                }
                evalJs("window.onAndroidEmbedMetadataResult && window.onAndroidEmbedMetadataResult("
                        + qReqId + ", " + jsonStr + ");");
            });
        } catch (Throwable ignored) {}
    }

    private void emitEmbedBatchErrorToWeb(String reqId, String error, boolean denied) {
        try {
            JSONObject res = new JSONObject();
            res.put("ok", false);
            res.put("writtenCount", 0);
            res.put("denied", denied);
            res.put("error", error != null ? error : "error");
            res.put("items", new JSONArray());
            final String jsonStr = res.toString();
            final String qReqId = JSONObject.quote(reqId != null ? reqId : "");
            runOnUiThread(() -> evalJs("window.onAndroidEmbedMetadataResult && window.onAndroidEmbedMetadataResult("
                    + qReqId + ", " + jsonStr + ");"));
        } catch (Throwable ignored) {}
    }

    private File writeUtf8TempFileSafe(String prefix, String content) {
        try {
            File tmp = File.createTempFile(prefix, ".json", getCacheDir());
            byte[] data = (content != null ? content : "{}").getBytes(StandardCharsets.UTF_8);
            try (FileOutputStream fos = new FileOutputStream(tmp)) {
                fos.write(data);
                fos.flush();
            }
            return tmp;
        } catch (Throwable err) {
            return null;
        }
    }

    private String readUtf8FileSafe(File file) {
        if (file == null || !file.exists()) return "{}";
        try (FileInputStream fis = new FileInputStream(file);
             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = fis.read(buf)) != -1) {
                bos.write(buf, 0, n);
            }
            return new String(bos.toByteArray(), StandardCharsets.UTF_8);
        } catch (Throwable err) {
            return "{}";
        }
    }

    private void emitBackupProgressToWeb(String type, String stage, int done, int total, String detail) {
        try {
            JSONObject ev = new JSONObject();
            ev.put("type", type);
            ev.put("stage", stage != null ? stage : "");
            ev.put("done", done);
            ev.put("total", total);
            ev.put("detail", detail != null ? detail : "");
            final String raw = ev.toString();
            runOnUiThread(() -> evalJs("window.onAndroidBackupEvent && window.onAndroidBackupEvent(" + raw + ");"));
        } catch (Throwable ignored) {}
    }

    private void emitBackupEventToWeb(String type, JSONObject payload) {
        try {
            JSONObject ev = payload != null ? new JSONObject(payload.toString()) : new JSONObject();
            ev.put("type", type);
            final String raw = ev.toString();
            runOnUiThread(() -> evalJs("window.onAndroidBackupEvent && window.onAndroidBackupEvent(" + raw + ");"));
        } catch (Throwable ignored) {}
    }

    private void emitBackupErrorToWeb(String type, String message) {
        try {
            JSONObject ev = new JSONObject();
            ev.put("type", type);
            ev.put("ok", false);
            ev.put("error", message != null ? message : "Ошибка резервного копирования");
            final String raw = ev.toString();
            runOnUiThread(() -> evalJs("window.onAndroidBackupEvent && window.onAndroidBackupEvent(" + raw + ");"));
        } catch (Throwable ignored) {}
    }
}
