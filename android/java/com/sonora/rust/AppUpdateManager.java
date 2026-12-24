package com.sonora.rust;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.net.ssl.HttpsURLConnection;

/**
 * Self-contained Android OTA Update Manager for Sonora Player.
 * - Checks GitHub Releases ('1000OfDead/Sonora') via zero-rate-limit update.json + REST API fallback
 * - Streams APK with progress & cancellation into temporary cache
 * - Verifies SHA-256 digest and Android PackageArchiveInfo package name before installation
 * - Automatically deletes installed or stale update APKs on startup so app storage never grows
 */
public class AppUpdateManager {

    public static final String DEFAULT_GITHUB_REPO = "1000OfDead/Sonora";
    private static final String USER_AGENT = "SonoraPlayer-Updater/1.9 (Android)";
    private static final long STALE_APK_MAX_AGE_MS = 12L * 60L * 60L * 1000L; // 12 hours
    private static final long MAX_APK_BYTES = 120L * 1024L * 1024L;

    public interface UpdateEventListener {
        void onUpdateEvent(JSONObject event);
    }

    public interface InstallLauncher {
        void onApkReadyToInstall(File apkFile);
    }

    private final Context appContext;
    private final UpdateEventListener listener;
    private final InstallLauncher installLauncher;
    private final ExecutorService pool = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final AtomicBoolean downloading = new AtomicBoolean(false);
    private final AtomicBoolean cancelRequested = new AtomicBoolean(false);
    private volatile File readyApkFile = null;

    public AppUpdateManager(Context context, UpdateEventListener listener, InstallLauncher installLauncher) {
        this.appContext = context.getApplicationContext();
        this.listener = listener;
        this.installLauncher = installLauncher;
    }

    public static List<File> getCandidateUpdateDirs(Context ctx) {
        List<File> dirs = new ArrayList<>(2);
        try {
            File extCache = ctx.getExternalCacheDir();
            if (extCache != null) {
                dirs.add(new File(extCache, "updates"));
            }
        } catch (Throwable ignored) {}
        try {
            File intCache = ctx.getCacheDir();
            if (intCache != null) {
                dirs.add(new File(intCache, "updates"));
            }
        } catch (Throwable ignored) {}
        return dirs;
    }

    public static File getPrimaryUpdateDir(Context ctx) {
        List<File> dirs = getCandidateUpdateDirs(ctx);
        for (File d : dirs) {
            if (d != null && (d.exists() || d.mkdirs())) {
                return d;
            }
        }
        File fallback = new File(ctx.getCacheDir(), "updates");
        //noinspection ResultOfMethodCallIgnored
        fallback.mkdirs();
        return fallback;
    }

    /**
     * Deletes any previously downloaded update .apk files that are already installed (versionCode <= current)
     * or stale (> 12h old), keeping Sonora's storage footprint at 0 extra bytes.
     */
    public void cleanupInstalledOrStaleUpdateApksAsync() {
        pool.execute(() -> {
            long currentCode = getInstalledVersionCode();
            long now = System.currentTimeMillis();
            PackageManager pm = appContext.getPackageManager();
            for (File dir : getCandidateUpdateDirs(appContext)) {
                if (dir == null || !dir.exists()) continue;
                File[] files = dir.listFiles();
                if (files == null) continue;
                for (File f : files) {
                    if (f == null || !f.isFile()) continue;
                    String name = f.getName().toLowerCase(Locale.US);
                    if (name.endsWith(".part") || name.endsWith(".tmp")) {
                        //noinspection ResultOfMethodCallIgnored
                        f.delete();
                        continue;
                    }
                    if (!name.endsWith(".apk")) continue;
                    boolean shouldDelete = (now - f.lastModified()) > STALE_APK_MAX_AGE_MS;
                    if (!shouldDelete) {
                        try {
                            PackageInfo archive = getArchiveInfoCompat(pm, f.getAbsolutePath());
                            if (archive == null) {
                                shouldDelete = true;
                            } else {
                                long archCode = getVersionCodeCompat(archive);
                                if (archCode <= currentCode) {
                                    shouldDelete = true;
                                }
                            }
                        } catch (Throwable t) {
                            shouldDelete = true;
                        }
                    }
                    if (shouldDelete) {
                        //noinspection ResultOfMethodCallIgnored
                        f.delete();
                    }
                }
            }
        });
    }

    public long getInstalledVersionCode() {
        try {
            PackageInfo pi = appContext.getPackageManager().getPackageInfo(appContext.getPackageName(), 0);
            return getVersionCodeCompat(pi);
        } catch (Exception e) {
            return 0L;
        }
    }

    public String getInstalledVersionName() {
        try {
            PackageInfo pi = appContext.getPackageManager().getPackageInfo(appContext.getPackageName(), 0);
            return pi.versionName != null ? pi.versionName : "1.9.56";
        } catch (Exception e) {
            return "1.9.56";
        }
    }

    @SuppressWarnings("deprecation")
    private static long getVersionCodeCompat(PackageInfo pi) {
        if (pi == null) return 0L;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return pi.getLongVersionCode();
        }
        return pi.versionCode;
    }

    @SuppressWarnings("deprecation")
    private static PackageInfo getArchiveInfoCompat(PackageManager pm, String archivePath) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return pm.getPackageArchiveInfo(archivePath, PackageManager.PackageInfoFlags.of(0));
        }
        return pm.getPackageArchiveInfo(archivePath, 0);
    }

    private boolean isOnline() {
        try {
            ConnectivityManager cm = (ConnectivityManager) appContext.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return false;
            Network net = cm.getActiveNetwork();
            if (net == null) return false;
            NetworkCapabilities caps = cm.getNetworkCapabilities(net);
            return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (Exception e) {
            return true;
        }
    }

    public void checkUpdateAsync(final String customSource, final boolean silent) {
        pool.execute(() -> {
            long localCode = getInstalledVersionCode();
            String localVer = getInstalledVersionName();

            if (!isOnline()) {
                if (!silent) {
                    emitError("check_error", "Нет подключения к интернету для проверки обновлений");
                }
                return;
            }

            if (!silent) {
                try {
                    JSONObject checking = new JSONObject();
                    checking.put("status", "checking");
                    checking.put("localCode", localCode);
                    checking.put("localVersion", localVer);
                    emit(checking);
                } catch (Exception ignored) {}
            }

            try {
                String src = (customSource != null && !customSource.trim().isEmpty())
                        ? customSource.trim()
                        : DEFAULT_GITHUB_REPO;

                JSONObject manifest = null;
                if (src.startsWith("https://")
                        && !src.contains("raw.githubusercontent.com/1000OfDead/Sonora/")
                        && !src.contains("github.com/1000OfDead/Sonora")) {
                    manifest = fetchCustomManifest(src);
                } else {
                    String cleanRepo = src.contains("1000OfDead/Sonora")
                            ? DEFAULT_GITHUB_REPO
                            : sanitizeGithubRepo(src);
                    manifest = fetchGithubReleaseManifest(cleanRepo);
                }

                if (manifest == null) {
                    if (!silent) {
                        emitError("check_error", "Релизы пока не опубликованы или сервер недоступен");
                    }
                    return;
                }

                long remoteCode = manifest.optLong("versionCode", 0L);
                String remoteVer = manifest.optString("versionName", "").replaceFirst("^v", "");
                String apkUrl = manifest.optString("apkUrl", "");

                if (remoteCode <= 0L && !remoteVer.isEmpty()) {
                    remoteCode = inferVersionCodeFromSemver(remoteVer);
                }

                boolean hasUpdate = (!apkUrl.isEmpty()) && (
                        (remoteCode > 0 && remoteCode > localCode)
                                || (remoteCode <= 0 && compareSemver(remoteVer, localVer) > 0)
                );

                JSONObject res = new JSONObject();
                res.put("status", "check_result");
                res.put("ok", true);
                res.put("silent", silent);
                res.put("hasUpdate", hasUpdate);
                res.put("localCode", localCode);
                res.put("localVersion", localVer);
                res.put("remoteCode", remoteCode);
                res.put("remoteVersion", remoteVer.isEmpty() ? localVer : remoteVer);
                res.put("title", manifest.optString("title", ""));
                res.put("summary", manifest.optString("summary", ""));
                res.put("notes", manifest.optJSONArray("notes") != null ? manifest.optJSONArray("notes") : new JSONArray());
                res.put("apkUrl", apkUrl);
                res.put("sizeBytes", manifest.optLong("sizeBytes", 0L));
                res.put("sha256", manifest.optString("sha256", ""));
                res.put("publishedAt", manifest.optString("publishedAt", ""));
                res.put("source", src);
                emit(res);
            } catch (Exception e) {
                if (!silent) {
                    emitError("check_error", "Не удалось проверить обновления: " + e.getMessage());
                }
            }
        });
    }

    public void downloadAndInstallAsync(final String apkUrl, final String expectedSha256, final long expectedCode) {
        if (apkUrl == null || !apkUrl.startsWith("https://")) {
            emitError("download_error", "Некорректная HTTPS-ссылка на APK обновления");
            return;
        }
        if (!downloading.compareAndSet(false, true)) {
            return;
        }
        cancelRequested.set(false);

        new Thread(() -> {
            File partFile = null;
            HttpsURLConnection conn = null;
            try {
                File dir = getPrimaryUpdateDir(appContext);
                File finalFile = new File(dir, "Sonora-update-" + (expectedCode > 0 ? expectedCode : "latest") + ".apk");

                // Reuse already downloaded & verified APK if present!
                if (finalFile.exists() && finalFile.length() > 100_000L
                        && verifyDownloadedApk(finalFile, expectedSha256)) {
                    readyApkFile = finalFile;
                    JSONObject ready = new JSONObject();
                    ready.put("status", "ready_to_install");
                    ready.put("percent", 100);
                    ready.put("downloadedBytes", finalFile.length());
                    ready.put("totalBytes", finalFile.length());
                    emit(ready);
                    if (installLauncher != null) {
                        mainHandler.post(() -> installLauncher.onApkReadyToInstall(finalFile));
                    }
                    return;
                }

                partFile = new File(dir, "sonora-update.apk.part");
                if (partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }

                JSONObject startEv = new JSONObject();
                startEv.put("status", "downloading");
                startEv.put("stage", "Подключение к серверу релизов…");
                startEv.put("percent", 0);
                startEv.put("downloadedBytes", 0L);
                startEv.put("totalBytes", -1L);
                emit(startEv);

                conn = openRedirectFollowingHttps(apkUrl, 12000, 25000);
                int httpCode = conn.getResponseCode();
                if (httpCode < 200 || httpCode >= 300) {
                    throw new IOException("Сервер вернул HTTP " + httpCode);
                }

                long totalBytes = conn.getContentLengthLong();
                if (totalBytes > MAX_APK_BYTES) {
                    throw new IOException("Превышен допустимый размер APK");
                }

                MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
                long downloaded = 0L;
                long lastEmitMs = 0L;
                long speedWindowStartMs = System.currentTimeMillis();
                long speedWindowBytes = 0L;
                long currentSpeedBps = 0L;

                try (InputStream in = conn.getInputStream();
                     FileOutputStream fos = new FileOutputStream(partFile)) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        if (cancelRequested.get()) {
                            throw new InterruptedException("Отменено пользователем");
                        }
                        downloaded += n;
                        if (downloaded > MAX_APK_BYTES) {
                            throw new IOException("Превышен лимит размера APK");
                        }
                        sha256.update(buf, 0, n);
                        fos.write(buf, 0, n);

                        speedWindowBytes += n;
                        long now = System.currentTimeMillis();
                        long elapsed = now - speedWindowStartMs;
                        if (elapsed >= 500L) {
                            currentSpeedBps = (speedWindowBytes * 1000L) / Math.max(1L, elapsed);
                            speedWindowStartMs = now;
                            speedWindowBytes = 0L;
                        }
                        if (now - lastEmitMs >= 220L) {
                            lastEmitMs = now;
                            int pct = totalBytes > 0
                                    ? (int) Math.min(99L, (downloaded * 100L) / totalBytes)
                                    : -1;
                            JSONObject prog = new JSONObject();
                            prog.put("status", "downloading");
                            prog.put("stage", "Скачивание обновления…");
                            prog.put("percent", pct);
                            prog.put("downloadedBytes", downloaded);
                            prog.put("totalBytes", totalBytes);
                            prog.put("speedBps", currentSpeedBps);
                            emit(prog);
                        }
                    }
                    fos.flush();
                }

                String actualHash = bytesToHex(sha256.digest());
                if (expectedSha256 != null && expectedSha256.trim().length() == 64) {
                    if (!actualHash.equalsIgnoreCase(expectedSha256.trim())) {
                        //noinspection ResultOfMethodCallIgnored
                        partFile.delete();
                        throw new IOException("Контрольная сумма SHA-256 не совпала (файл повреждён в сети)");
                    }
                }

                // Clean any older .apk files in updates/ before placing finalFile
                File[] existing = dir.listFiles();
                if (existing != null) {
                    for (File f : existing) {
                        if (f != null && f.isFile() && f.getName().endsWith(".apk") && !f.equals(partFile)) {
                            //noinspection ResultOfMethodCallIgnored
                            f.delete();
                        }
                    }
                }

                if (finalFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    finalFile.delete();
                }
                if (!partFile.renameTo(finalFile)) {
                    throw new IOException("Не удалось сохранить скачанный APK в кэш");
                }

                if (!verifyDownloadedApk(finalFile, expectedSha256)) {
                    //noinspection ResultOfMethodCallIgnored
                    finalFile.delete();
                    throw new IOException("Скачанный файл не является корректным пакетом Sonora APK");
                }

                readyApkFile = finalFile;
                JSONObject ready = new JSONObject();
                ready.put("status", "ready_to_install");
                ready.put("percent", 100);
                ready.put("downloadedBytes", finalFile.length());
                ready.put("totalBytes", finalFile.length());
                emit(ready);

                if (installLauncher != null) {
                    final File targetApk = finalFile;
                    mainHandler.post(() -> installLauncher.onApkReadyToInstall(targetApk));
                }
            } catch (InterruptedException ie) {
                if (partFile != null && partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }
                try {
                    JSONObject cancelled = new JSONObject();
                    cancelled.put("status", "cancelled");
                    cancelled.put("message", "Скачивание обновления отменено");
                    emit(cancelled);
                } catch (Exception ignored) {}
            } catch (Exception e) {
                if (partFile != null && partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }
                emitError("download_error", e.getMessage() != null ? e.getMessage() : "Ошибка скачивания APK");
            } finally {
                if (conn != null) conn.disconnect();
                downloading.set(false);
            }
        }, "SonoraOtaDownloader").start();
    }

    public void cancelDownload() {
        cancelRequested.set(true);
    }

    public File getReadyApkFile() {
        File f = readyApkFile;
        return (f != null && f.exists() && f.length() > 100_000L) ? f : null;
    }

    private boolean verifyDownloadedApk(File apkFile, String expectedSha256) {
        try {
            if (apkFile == null || !apkFile.exists() || apkFile.length() < 100_000L) return false;
            if (expectedSha256 != null && expectedSha256.trim().length() == 64) {
                MessageDigest md = MessageDigest.getInstance("SHA-256");
                try (java.io.FileInputStream fis = new java.io.FileInputStream(apkFile)) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = fis.read(buf)) != -1) {
                        md.update(buf, 0, n);
                    }
                }
                String hex = bytesToHex(md.digest());
                if (!hex.equalsIgnoreCase(expectedSha256.trim())) return false;
            }
            PackageInfo archive = getArchiveInfoCompat(appContext.getPackageManager(), apkFile.getAbsolutePath());
            return archive != null && appContext.getPackageName().equals(archive.packageName);
        } catch (Throwable t) {
            return false;
        }
    }

    private JSONObject fetchCustomManifest(String urlStr) throws Exception {
        String target = urlStr;
        if (!target.endsWith(".json") && !target.contains("/api/app-update")) {
            target = target.replaceAll("/+$", "") + "/api/app-update";
        }
        String raw = fetchHttpsText(target, 7000, 10000);
        if (raw == null || raw.isEmpty()) return null;
        JSONObject obj = new JSONObject(raw);
        if (obj.has("apkUrl") && obj.optString("apkUrl", "").startsWith("/")) {
            URL base = new URL(target);
            obj.put("apkUrl", new URL(base, obj.optString("apkUrl")).toString());
        }
        return obj;
    }

    private JSONObject fetchGithubReleaseManifest(String ownerRepo) {
        long bust = System.currentTimeMillis() / 30000L;
        String[] directJsonUrls = new String[]{
                // 1. Dedicated zero-rate-limit rolling release tag for SonoraRust (github.com — never blocked by raw CDN)
                "https://github.com/" + ownerRepo + "/releases/download/rust-latest/update-rust.json?cb=" + bust,
                // 2. Zero-rate-limit Latest release asset download (github.com)
                "https://github.com/" + ownerRepo + "/releases/latest/download/update-rust.json?cb=" + bust,
                // 3. Raw GitHub branches (main/SonoraRust & rust)
                "https://raw.githubusercontent.com/" + ownerRepo + "/main/SonoraRust/update-rust.json?cb=" + bust,
                "https://raw.githubusercontent.com/" + ownerRepo + "/rust/update-rust.json?cb=" + bust
        };

        for (String url : directJsonUrls) {
            try {
                String txt = fetchHttpsText(url, 6000, 8000);
                if (txt != null && txt.trim().startsWith("{")) {
                    JSONObject m = new JSONObject(txt);
                    String apk = m.optString("apkUrl", "");
                    if (!apk.isEmpty()) return m;
                }
            } catch (Exception ignored) {}
        }

        // 4. Fallback: GitHub REST API /releases (find newest SonoraRust release asset)
        try {
            String apiUrl = "https://api.github.com/repos/" + ownerRepo + "/releases?per_page=12";
            String txt = fetchHttpsText(apiUrl, 7000, 9000);
            if (txt != null && txt.trim().startsWith("[")) {
                JSONArray rels = new JSONArray(txt);
                for (int r = 0; r < rels.length(); r++) {
                    JSONObject rel = rels.optJSONObject(r);
                    if (rel == null || rel.optBoolean("draft", false)) continue;
                    String rawTag = rel.optString("tag_name", "");
                    if ("rust-latest".equalsIgnoreCase(rawTag)) continue;
                    JSONArray assets = rel.optJSONArray("assets");
                    String apkUrl = "";
                    long apkSize = 0L;
                    if (assets != null) {
                        for (int i = 0; i < assets.length(); i++) {
                            JSONObject a = assets.optJSONObject(i);
                            if (a == null) continue;
                            String aName = a.optString("name", "");
                            String lower = aName.toLowerCase(Locale.US);
                            if (lower.endsWith(".apk") && lower.contains("rust")) {
                                apkUrl = a.optString("browser_download_url", "");
                                apkSize = a.optLong("size", 0L);
                                break;
                            }
                        }
                    }
                    if (!apkUrl.isEmpty()) {
                        String tag = rawTag.replaceFirst("^v", "");
                        String name = rel.optString("name", "SonoraRust v" + tag);
                        String body = rel.optString("body", "");
                        String publishedAt = rel.optString("published_at", "");
                        JSONObject m = new JSONObject();
                        m.put("versionName", tag);
                        m.put("versionCode", inferVersionCodeFromBodyOrSemver(body, tag));
                        m.put("title", name);
                        m.put("summary", body.length() > 360 ? body.substring(0, 360) + "…" : body);
                        m.put("apkUrl", apkUrl);
                        m.put("sizeBytes", apkSize);
                        m.put("publishedAt", publishedAt);
                        return m;
                    }
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    private static String sanitizeGithubRepo(String raw) {
        String s = raw.trim()
                .replace("https://github.com/", "")
                .replace("http://github.com/", "")
                .replaceAll("^/+|/+$", "");
        String[] parts = s.split("/");
        if (parts.length >= 2) {
            String owner = parts[0].replaceAll("[^a-zA-Z0-9._-]", "");
            String repo = parts[1].replaceAll("\\.git$", "").replaceAll("[^a-zA-Z0-9._-]", "");
            if (!owner.isEmpty() && !repo.isEmpty()) {
                return owner + "/" + repo;
            }
        }
        return DEFAULT_GITHUB_REPO;
    }

    private static long inferVersionCodeFromBodyOrSemver(String body, String semver) {
        if (body != null) {
            Matcher m = Pattern.compile("(?i)(?:build\\s*#?|versionCode\\s*=\\s*)(\\d{3,6})").matcher(body);
            if (m.find()) {
                try {
                    return Long.parseLong(m.group(1));
                } catch (Exception ignored) {}
            }
        }
        return inferVersionCodeFromSemver(semver);
    }

    private static long inferVersionCodeFromSemver(String semver) {
        try {
            String[] p = semver.replaceFirst("^v", "").split("\\.");
            if (p.length >= 3) {
                int maj = Integer.parseInt(p[0].replaceAll("\\D", ""));
                int min = Integer.parseInt(p[1].replaceAll("\\D", ""));
                int pat = Integer.parseInt(p[2].replaceAll("\\D", ""));
                if (maj >= 2) {
                    return 300L + (maj - 2) * 1000L + min * 100L + pat; // 2.0.3-rs -> 303
                }
                if (maj == 1 && min == 9) {
                    return 190L + pat;
                }
            }
        } catch (Exception ignored) {}
        return 0L;
    }

    private static int compareSemver(String a, String b) {
        String[] pa = (a != null ? a : "").replaceFirst("^v", "").split("\\.");
        String[] pb = (b != null ? b : "").replaceFirst("^v", "").split("\\.");
        int len = Math.max(pa.length, pb.length);
        for (int i = 0; i < len; i++) {
            int va = 0;
            int vb = 0;
            try { if (i < pa.length) va = Integer.parseInt(pa[i].replaceAll("\\D", "")); } catch (Exception ignored) {}
            try { if (i < pb.length) vb = Integer.parseInt(pb[i].replaceAll("\\D", "")); } catch (Exception ignored) {}
            if (va != vb) return Integer.compare(va, vb);
        }
        return 0;
    }

    private String fetchHttpsText(String urlStr, int connectTimeout, int readTimeout) throws IOException {
        HttpsURLConnection conn = openRedirectFollowingHttps(urlStr, connectTimeout, readTimeout);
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
                    if (total > 2 * 1024 * 1024) break;
                    bos.write(buf, 0, n);
                }
                return new String(bos.toByteArray(), StandardCharsets.UTF_8);
            }
        } finally {
            conn.disconnect();
        }
    }

    private HttpsURLConnection openRedirectFollowingHttps(String startUrl, int connectTimeout, int readTimeout)
            throws IOException {
        String current = startUrl;
        for (int hop = 0; hop < 8; hop++) {
            URL url = new URL(current);
            if (!"https".equalsIgnoreCase(url.getProtocol())) {
                throw new IOException("Разрешены только защищённые HTTPS-соединения");
            }
            String host = url.getHost();
            InetAddress addr = InetAddress.getByName(host);
            if (addr.isLoopbackAddress() || addr.isAnyLocalAddress() || addr.isLinkLocalAddress()) {
                throw new IOException("Локальный адрес недопустим");
            }
            HttpsURLConnection conn = (HttpsURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(connectTimeout);
            conn.setReadTimeout(readTimeout);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("User-Agent", USER_AGENT);
            conn.setRequestProperty("Accept", "application/vnd.github+json, application/json, application/octet-stream, */*");
            conn.setRequestProperty("Cache-Control", "no-cache");
            int code = conn.getResponseCode();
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

    private static String bytesToHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.US, "%02x", b & 0xFF));
        }
        return sb.toString();
    }

    private void emitError(String status, String msg) {
        try {
            JSONObject err = new JSONObject();
            err.put("status", status);
            err.put("ok", false);
            err.put("error", msg);
            emit(err);
        } catch (Exception ignored) {}
    }

    private void emit(JSONObject ev) {
        if (listener == null || ev == null) return;
        mainHandler.post(() -> listener.onUpdateEvent(ev));
    }
}
