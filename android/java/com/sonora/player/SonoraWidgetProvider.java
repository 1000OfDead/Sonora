package com.sonora.player;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorMatrix;
import android.graphics.ColorMatrixColorFilter;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Sonora Universal Resizable Home Screen Player Widget (3×1 -> 4×1 -> 4×2).
 * - Adapts automatically between Compact (3×1), Bar (4×1), and Expanded (4×2+) layouts
 *   based on real launcher cell dimensions (onAppWidgetOptionsChanged).
 * - Syncs background, text, border, Scarlet Forest artwork, and accent colors with
 *   the active Sonora theme + user-configurable widget opacity (20%..100%).
 * - Supports cold-start playback, ±15s skip (two triangles), Shuffle, and Repeat
 *   directly from the Android home screen even when Sonora is closed.
 */
public class SonoraWidgetProvider extends AppWidgetProvider {

    public static final String WIDGET_PREFS = "sonora_widget_prefs";

    public static final String ACTION_WIDGET_TOGGLE = "com.sonora.player.WIDGET_TOGGLE";
    public static final String ACTION_WIDGET_PREV = "com.sonora.player.WIDGET_PREV";
    public static final String ACTION_WIDGET_NEXT = "com.sonora.player.WIDGET_NEXT";
    public static final String ACTION_WIDGET_REW = "com.sonora.player.WIDGET_REW";
    public static final String ACTION_WIDGET_FF = "com.sonora.player.WIDGET_FF";
    public static final String ACTION_WIDGET_SHUFFLE = "com.sonora.player.WIDGET_SHUFFLE";
    public static final String ACTION_WIDGET_REPEAT = "com.sonora.player.WIDGET_REPEAT";
    public static final String ACTION_WIDGET_FAVORITE = "com.sonora.player.WIDGET_FAVORITE";
    public static final String ACTION_WIDGET_REFRESH = "com.sonora.player.WIDGET_REFRESH";

    private static String cachedThemeWallpaperKey = null;
    private static Bitmap cachedThemeWallpaperBmp = null;
    private static volatile boolean hasSentFullUpdateInProcess = false;

    public static boolean hasAnyActiveWidgets(Context context) {
        if (context == null) return false;
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            if (mgr == null) return false;
            int[] ids = mgr.getAppWidgetIds(new ComponentName(context, SonoraWidgetProvider.class));
            return ids != null && ids.length > 0;
        } catch (Throwable ignored) {
            return false;
        }
    }

    public static void updateAllWidgets(Context context) {
        if (context == null) return;
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            if (mgr == null) return;
            ComponentName cn = new ComponentName(context, SonoraWidgetProvider.class);
            int[] ids = mgr.getAppWidgetIds(cn);
            if (ids == null || ids.length == 0) return;
            for (int appWidgetId : ids) {
                Bundle opts = mgr.getAppWidgetOptions(appWidgetId);
                RemoteViews rv = buildWidgetRemoteViews(context, appWidgetId, opts);
                mgr.updateAppWidget(appWidgetId, rv);
            }
            hasSentFullUpdateInProcess = true;
        } catch (Throwable ignored) {}
    }

    /**
     * Ultra-lightweight (<10 KB) partial RemoteViews update called every ~0.5-1.0s during playback
     * so the progress bar and elapsed timer advance smoothly every single second with zero jumps
     * and without re-rendering cover/background/button bitmaps.
     */
    public static void updateWidgetsProgressSmooth(Context context, long posMs, long durMs) {
        if (context == null) return;
        if (!hasSentFullUpdateInProcess) {
            updateAllWidgets(context);
            return;
        }
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            if (mgr == null) return;
            ComponentName cn = new ComponentName(context, SonoraWidgetProvider.class);
            int[] ids = mgr.getAppWidgetIds(cn);
            if (ids == null || ids.length == 0) return;

            SharedPreferences sp = context.getSharedPreferences(WIDGET_PREFS, Context.MODE_PRIVATE);
            int accentColor = parseColorSafe(sp.getString("accentHex", "#7C5CFF"), Color.parseColor("#7C5CFF"));
            int accent2Color = parseColorSafe(sp.getString("accent2Hex", "#00D2FF"), accentColor);
            String a3Raw = sp.getString("accent3Hex", "");
            Integer accent3Color = (a3Raw != null && a3Raw.startsWith("#"))
                    ? parseColorSafe(a3Raw, accent2Color)
                    : null;
            String a4Raw = sp.getString("accent4Hex", "");
            Integer accent4Color = (a4Raw != null && a4Raw.startsWith("#"))
                    ? parseColorSafe(a4Raw, accent3Color != null ? accent3Color : accent2Color)
                    : null;
            boolean isLight = sp.getBoolean("isLight", false);
            int railColor = isLight ? Color.argb(46, 18, 23, 38) : Color.argb(76, 255, 255, 255);

            float ratio = (durMs > 0L)
                    ? Math.max(0f, Math.min(1f, (float) posMs / (float) durMs))
                    : 0f;
            String timeStr = formatTimeMs(posMs) + " / " + formatTimeMs(durMs);

            Bitmap barCompact = null;
            Bitmap barExpanded = null;

            for (int appWidgetId : ids) {
                Bundle opts = mgr.getAppWidgetOptions(appWidgetId);
                int minW = 220;
                int minH = 58;
                if (opts != null) {
                    int w = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
                    int h = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
                    if (w > 0) minW = w;
                    if (h > 0) minH = h;
                }
                boolean isExpanded = minH >= 125;
                boolean isCompact3x1 = !isExpanded && minW < 292;
                int layoutId = isExpanded
                        ? R.layout.widget_player_expanded
                        : (isCompact3x1 ? R.layout.widget_player_compact : R.layout.widget_player_bar);

                RemoteViews partial = new RemoteViews(context.getPackageName(), layoutId);
                if (isExpanded) {
                    if (barExpanded == null) {
                        barExpanded = renderProgressBarBitmap(560, 12, ratio, accentColor, accent2Color, accent3Color, accent4Color, railColor);
                    }
                    partial.setImageViewBitmap(R.id.widget_progress_img, barExpanded);
                } else {
                    if (barCompact == null) {
                        barCompact = renderProgressBarBitmap(560, 10, ratio, accentColor, accent2Color, accent3Color, accent4Color, railColor);
                    }
                    partial.setImageViewBitmap(R.id.widget_progress_img, barCompact);
                }
                partial.setTextViewText(R.id.widget_time_label, timeStr);
                mgr.partiallyUpdateAppWidget(appWidgetId, partial);
            }
        } catch (Throwable ignored) {}
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        if (context == null || appWidgetManager == null || appWidgetIds == null) return;
        for (int appWidgetId : appWidgetIds) {
            try {
                Bundle opts = appWidgetManager.getAppWidgetOptions(appWidgetId);
                RemoteViews rv = buildWidgetRemoteViews(context, appWidgetId, opts);
                appWidgetManager.updateAppWidget(appWidgetId, rv);
                hasSentFullUpdateInProcess = true;
            } catch (Throwable ignored) {}
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(
            Context context,
            AppWidgetManager appWidgetManager,
            int appWidgetId,
            Bundle newOptions
    ) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions);
        try {
            RemoteViews rv = buildWidgetRemoteViews(context, appWidgetId, newOptions);
            appWidgetManager.updateAppWidget(appWidgetId, rv);
        } catch (Throwable ignored) {}
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (context == null || intent == null || intent.getAction() == null) return;
        String action = intent.getAction();

        if (ACTION_WIDGET_REFRESH.equals(action)) {
            updateAllWidgets(context);
            return;
        }

        if (ACTION_WIDGET_FAVORITE.equals(action)) {
            toggleFavoriteFromWidget(context);
            return;
        }

        if (ACTION_WIDGET_TOGGLE.equals(action)
                || ACTION_WIDGET_PREV.equals(action)
                || ACTION_WIDGET_NEXT.equals(action)
                || ACTION_WIDGET_REW.equals(action)
                || ACTION_WIDGET_FF.equals(action)
                || ACTION_WIDGET_SHUFFLE.equals(action)
                || ACTION_WIDGET_REPEAT.equals(action)) {

            MusicService active = MusicService.getActiveInstance();
            if (active != null) {
                active.handleWidgetCommand(action);
                return;
            }

            // Cold/idle mode toggles without auto-starting audio playback:
            if (ACTION_WIDGET_REPEAT.equals(action)) {
                SharedPreferences sp = context.getSharedPreferences(WIDGET_PREFS, Context.MODE_PRIVATE);
                String cur = sp.getString("repeatMode", "all");
                String next = "all".equals(cur) ? "one" : ("one".equals(cur) ? "off" : "all");
                sp.edit().putString("repeatMode", next).apply();
                updateAllWidgets(context);
                return;
            }

            if (ACTION_WIDGET_SHUFFLE.equals(action)) {
                toggleColdShuffleInPrefs(context);
                updateAllWidgets(context);
                return;
            }

            try {
                Intent svcIntent = new Intent(context, MusicService.class);
                svcIntent.setAction(action);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(svcIntent);
                } else {
                    context.startService(svcIntent);
                }
            } catch (Throwable blockedByRom) {
                // Fallback for ultra-strict OEM battery savers: launch MainActivity cleanly into Player tab
                try {
                    Intent actIntent = new Intent(context, MainActivity.class);
                    actIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                    actIntent.putExtra("openTab", "player");
                    actIntent.putExtra("widgetAutoAction", action);
                    context.startActivity(actIntent);
                } catch (Throwable ignored) {}
            }
        }
    }

    private static RemoteViews buildWidgetRemoteViews(Context context, int appWidgetId, Bundle opts) {
        int minW = 220;
        int minH = 58;
        if (opts != null) {
            int w = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
            int h = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
            if (w > 0) minW = w;
            if (h > 0) minH = h;
        }

        final boolean isExpanded = minH >= 125;
        final boolean isCompact3x1 = !isExpanded && minW < 292;

        final int layoutId = isExpanded
                ? R.layout.widget_player_expanded
                : (isCompact3x1 ? R.layout.widget_player_compact : R.layout.widget_player_bar);

        RemoteViews rv = new RemoteViews(context.getPackageName(), layoutId);

        SharedPreferences sp = context.getSharedPreferences(WIDGET_PREFS, Context.MODE_PRIVATE);

        // Theme & opacity settings
        String themeId = sp.getString("themeId", "obsidian_neon");
        String wallpaperUrl = sp.getString("wallpaperUrl", "");
        int dimPct = Math.max(0, Math.min(80, sp.getInt("dimPct", 32)));
        String bgHex = sp.getString("bgHex", "#0B0D17");
        String cardHex = sp.getString("cardHex", "#191E34");
        String textHex = sp.getString("textHex", "#F3F5FF");
        String mutedHex = sp.getString("mutedHex", "#949BC0");
        String accentHex = sp.getString("accentHex", "#7C5CFF");
        String accent2Hex = sp.getString("accent2Hex", "#00D2FF");
        String accent3Hex = sp.getString("accent3Hex", "");
        String accent4Hex = sp.getString("accent4Hex", "");
        boolean isLight = sp.getBoolean("isLight", false);
        int opacityPct = Math.max(20, Math.min(100, sp.getInt("opacityPct", 88)));
        String cornerStyle = sp.getString("cornerStyle", "normal");
        String cbMode = sp.getString("colorblindMode", "off");
        boolean cbFilterArt = sp.getBoolean("colorblindFilterArt", false);
        ColorMatrixColorFilter artFilter = buildColorblindArtFilter(cbMode, cbFilterArt);

        int bgColor = parseColorSafe(bgHex, Color.parseColor("#0B0D17"));
        int cardColor = parseColorSafe(cardHex, Color.parseColor("#191E34"));
        int textColor = parseColorSafe(textHex, Color.parseColor("#F3F5FF"));
        int mutedColor = parseColorSafe(mutedHex, Color.parseColor("#949BC0"));
        int accentColor = parseColorSafe(accentHex, Color.parseColor("#7C5CFF"));
        int accent2Color = parseColorSafe(accent2Hex, accentColor);
        Integer accent3Color = (accent3Hex != null && accent3Hex.startsWith("#"))
                ? parseColorSafe(accent3Hex, accent2Color)
                : null;
        Integer accent4Color = (accent4Hex != null && accent4Hex.startsWith("#"))
                ? parseColorSafe(accent4Hex, accent3Color != null ? accent3Color : accent2Color)
                : null;

        // Live playback state (prefer live MusicService if running; otherwise persisted snapshot)
        MusicService svc = MusicService.getActiveInstance();
        boolean playing = false;
        String curTrackId = "";
        String title = "";
        String artist = "";
        String album = "";
        long posMs = 0L;
        long durMs = 0L;
        String repeatMode = sp.getString("repeatMode", "all");
        boolean shuffled = sp.getBoolean("isShuffled", false);
        int skipSec = Math.max(3, Math.min(120, sp.getInt("skipStepSec", 15)));
        Bitmap rawCover = null;

        if (svc != null && svc.getCurrentTrackForWidget() != null) {
            TrackItem cur = svc.getCurrentTrackForWidget();
            playing = svc.isPlaying();
            curTrackId = cur.id != null ? cur.id : "";
            title = cur.title != null ? cur.title : "Sonora";
            artist = cur.artist != null ? cur.artist : "Офлайн-медиатека";
            album = cur.album != null ? cur.album : "";
            posMs = svc.getPositionMs();
            durMs = svc.getDurationMs();
            repeatMode = svc.getRepeatModeForWidget();
            shuffled = svc.isShuffledForWidget();
            rawCover = svc.loadCoverForWidget(cur);
        } else {
            curTrackId = sp.getString("curId", "");
            title = sp.getString("curTitle", "");
            artist = sp.getString("curArtist", "");
            album = sp.getString("curAlbum", "");
            posMs = sp.getLong("curPositionMs", 0L);
            durMs = sp.getLong("curDurationMs", 0L);

            TrackItem snapItem = new TrackItem();
            snapItem.uri = sp.getString("curUri", "");
            snapItem.artUrl = sp.getString("curArtUrl", "");
            snapItem.albumId = sp.getLong("curAlbumId", -1L);
            if ((snapItem.uri != null && !snapItem.uri.isEmpty())
                    || (snapItem.artUrl != null && !snapItem.artUrl.isEmpty())) {
                rawCover = MusicService.loadTrackArtStatic(context.getApplicationContext(), snapItem);
            }
        }

        boolean isFavorite = isTrackFavoritedInPrefs(sp, curTrackId);
        boolean isEn = "en".equalsIgnoreCase(sp.getString("app_lang", "ru"));

        if (title == null || title.trim().isEmpty()) {
            title = isEn ? "Sonora • Offline Player" : "Sonora • Проигрыватель";
            artist = isEn ? "Tap ▶ to start playback" : "Нажмите ▶ для запуска музыки";
        } else if (artist == null || artist.trim().isEmpty()) {
            artist = isEn ? "Unknown Artist" : "Неизвестный исполнитель";
        } else if (isEn && "Неизвестный исполнитель".equals(artist)) {
            artist = "Unknown Artist";
        }

        // 1. Background card matching exact widget aspect ratio + theme/custom wallpaper + opacity
        Bitmap cardBmp = renderWidgetCardBitmap(
                context,
                minW,
                minH,
                themeId,
                wallpaperUrl,
                dimPct,
                bgColor,
                cardColor,
                accentColor,
                accent2Color,
                isLight,
                opacityPct,
                cornerStyle,
                artFilter
        );
        rv.setImageViewBitmap(R.id.widget_bg_img, cardBmp);

        // 2. Rounded cover artwork (or themed vinyl placeholder)
        int coverPx = isExpanded ? 136 : (isCompact3x1 ? 92 : 108);
        Bitmap coverBmp = renderRoundedCoverBitmap(rawCover, coverPx, cardColor, accentColor, accent2Color, textColor, artFilter);
        rv.setImageViewBitmap(R.id.widget_cover_img, coverBmp);

        // 3. Metadata texts & colors
        rv.setTextViewText(R.id.widget_title, title);
        rv.setTextColor(R.id.widget_title, textColor);
        rv.setTextViewText(R.id.widget_artist, artist);
        rv.setTextColor(R.id.widget_artist, mutedColor);

        // 4. Progress bar, elapsed timer & expanded metadata (rendered cleanly in 3×1, 4×1, AND 4×2)
        float progressRatio = (durMs > 0L)
                ? Math.max(0f, Math.min(1f, (float) posMs / (float) durMs))
                : 0f;

        Bitmap progBmp = renderProgressBarBitmap(
                560,
                isExpanded ? 12 : 10,
                progressRatio,
                accentColor,
                accent2Color,
                accent3Color,
                accent4Color,
                isLight ? Color.argb(46, 18, 23, 38) : Color.argb(76, 255, 255, 255)
        );
        rv.setImageViewBitmap(R.id.widget_progress_img, progBmp);

        String timeStr = formatTimeMs(posMs) + " / " + formatTimeMs(durMs);
        rv.setTextViewText(R.id.widget_time_label, timeStr);
        rv.setTextColor(R.id.widget_time_label, mutedColor);

        if (isExpanded) {
            String repBadge = isEn
                    ? ("one".equals(repeatMode) ? "Repeat 1" : ("all".equals(repeatMode) ? "Repeat all" : "No repeat"))
                    : ("one".equals(repeatMode) ? "Повтор 1" : ("all".equals(repeatMode) ? "Повтор всех" : "Без повтора"));
            String shufBadge = shuffled ? (isEn ? " • Shuffled" : " • Перемешано") : "";
            String subText = (album != null && !album.trim().isEmpty() && !"Офлайн медиатека".equals(album))
                    ? (album + " • " + repBadge + shufBadge)
                    : (repBadge + shufBadge);
            rv.setTextViewText(R.id.widget_submeta, subText);
            rv.setTextColor(R.id.widget_submeta, accentColor);
        }

        // 5. Transport, Heart (Favorite ♥), Shuffle (🔀), and Extended Mode Buttons
        rv.setImageViewBitmap(R.id.widget_btn_prev, renderTransportIconBitmap(72, "prev", textColor));
        rv.setImageViewBitmap(
                R.id.widget_btn_play,
                renderPlayCircleBitmap(isExpanded ? 96 : 86, playing, accentColor, accent2Color, accent3Color, accent4Color)
        );
        rv.setImageViewBitmap(R.id.widget_btn_next, renderTransportIconBitmap(72, "next", textColor));

        // Heart (Favorite ♥), Shuffle (🔀), and Repeat (🔁) are available in 3×1, 4×1, AND 4×2!
        rv.setImageViewBitmap(
                R.id.widget_btn_fav,
                renderHeartButtonBitmap(76, isFavorite, accentColor, mutedColor, isLight)
        );
        rv.setImageViewBitmap(
                R.id.widget_btn_shuffle,
                renderModeCircleBitmap(
                        76,
                        "shuffle",
                        shuffled,
                        accentColor,
                        textColor,
                        mutedColor,
                        isLight
                )
        );
        rv.setImageViewBitmap(
                R.id.widget_btn_repeat,
                renderModeCircleBitmap(
                        76,
                        "one".equals(repeatMode) ? "repeat_one" : "repeat_all",
                        !"off".equals(repeatMode),
                        accentColor,
                        textColor,
                        mutedColor,
                        isLight
                )
        );

        if (isExpanded) {
            rv.setImageViewBitmap(R.id.widget_btn_rew, renderTransportIconBitmap(68, "rew", textColor));
            rv.setImageViewBitmap(R.id.widget_btn_ff, renderTransportIconBitmap(68, "ff", textColor));
        }

        // 6. Click PendingIntents
        Intent openPlayerIntent = new Intent(context, MainActivity.class);
        openPlayerIntent.setAction("com.sonora.player.OPEN_FROM_WIDGET");
        openPlayerIntent.putExtra("openTab", "player");
        openPlayerIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPi = PendingIntent.getActivity(
                context,
                300,
                openPlayerIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        rv.setOnClickPendingIntent(R.id.widget_open_area, openPi);
        rv.setOnClickPendingIntent(R.id.widget_cover_img, openPi);

        rv.setOnClickPendingIntent(R.id.widget_btn_prev, buildWidgetBroadcastPi(context, ACTION_WIDGET_PREV, 301));
        rv.setOnClickPendingIntent(R.id.widget_btn_play, buildWidgetBroadcastPi(context, ACTION_WIDGET_TOGGLE, 302));
        rv.setOnClickPendingIntent(R.id.widget_btn_next, buildWidgetBroadcastPi(context, ACTION_WIDGET_NEXT, 303));
        rv.setOnClickPendingIntent(R.id.widget_btn_shuffle, buildWidgetBroadcastPi(context, ACTION_WIDGET_SHUFFLE, 306));
        rv.setOnClickPendingIntent(R.id.widget_btn_repeat, buildWidgetBroadcastPi(context, ACTION_WIDGET_REPEAT, 307));
        rv.setOnClickPendingIntent(R.id.widget_btn_fav, buildWidgetBroadcastPi(context, ACTION_WIDGET_FAVORITE, 308));

        if (isExpanded) {
            rv.setOnClickPendingIntent(R.id.widget_btn_rew, buildWidgetBroadcastPi(context, ACTION_WIDGET_REW, 304));
            rv.setOnClickPendingIntent(R.id.widget_btn_ff, buildWidgetBroadcastPi(context, ACTION_WIDGET_FF, 305));
        }

        return rv;
    }

    private static PendingIntent buildWidgetBroadcastPi(Context context, String action, int reqCode) {
        Intent i = new Intent(context, SonoraWidgetProvider.class);
        i.setPackage(context.getPackageName());
        i.setAction(action);
        i.addFlags(Intent.FLAG_RECEIVER_FOREGROUND);
        return PendingIntent.getBroadcast(
                context,
                reqCode,
                i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    public static synchronized void clearCachedThemeBitmaps() {
        try {
            if (cachedThemeWallpaperBmp != null && !cachedThemeWallpaperBmp.isRecycled()) {
                cachedThemeWallpaperBmp.recycle();
            }
        } catch (Throwable ignored) {}
        cachedThemeWallpaperBmp = null;
        cachedThemeWallpaperKey = null;
    }

    public static synchronized void invalidateThemeWallpaperIfChanged(String newWallpaperKey) {
        String norm = newWallpaperKey != null ? newWallpaperKey.trim() : "";
        if (cachedThemeWallpaperKey != null
                && !cachedThemeWallpaperKey.equals(norm)
                && (norm.isEmpty() || !cachedThemeWallpaperKey.startsWith(norm + "|"))) {
            clearCachedThemeBitmaps();
        }
    }

    private static String resolveEffectiveWallpaperSpec(String themeId, String wallpaperUrl) {
        if (wallpaperUrl != null && !wallpaperUrl.trim().isEmpty()) {
            return wallpaperUrl.trim();
        }
        if ("custom_user".equals(themeId)) {
            return "";
        }
        if ("scarlet_forest".equals(themeId)) return "img/scarlet_forest_bg.jpg";
        if ("sunny_beach".equals(themeId)) return "img/sunny_beach_bg.jpg";
        if ("aurora_peaks".equals(themeId)) return "img/aurora_peaks_bg.jpg";
        if ("starlight_pines".equals(themeId)) return "img/starlight_pines_bg.jpg";
        if ("green_room".equals(themeId)) return "img/green_room_bg.jpg";
        if ("nacre_stars".equals(themeId)) return "img/nacre_stars_bg.jpg";
        return "";
    }

    private static int computeSampleSize(int rawW, int rawH, int maxDim) {
        int sample = 1;
        while ((rawW / sample) > maxDim || (rawH / sample) > maxDim) {
            sample *= 2;
        }
        return Math.max(1, sample);
    }

    private static synchronized Bitmap getThemeWallpaperBitmap(Context context, String themeId, String wallpaperUrl) {
        if (context == null) return null;
        Context appCtx = context.getApplicationContext() != null ? context.getApplicationContext() : context;
        String spec = resolveEffectiveWallpaperSpec(themeId, wallpaperUrl);
        if (spec.isEmpty()) return null;

        String cacheKey = spec;
        File resolvedCustomFile = null;
        if (!spec.startsWith("data:image/") && !spec.startsWith("content://")) {
            String cleanPre = spec;
            int q0 = cleanPre.indexOf('?');
            if (q0 >= 0) cleanPre = cleanPre.substring(0, q0);
            int h0 = cleanPre.indexOf('#');
            if (h0 >= 0) cleanPre = cleanPre.substring(0, h0);
            if (cleanPre.contains("/custom_art/") || cleanPre.startsWith("custom_art/")) {
                int pos = cleanPre.lastIndexOf('/');
                String fn = pos >= 0 ? cleanPre.substring(pos + 1) : cleanPre;
                fn = Uri.decode(fn);
                resolvedCustomFile = new File(new File(appCtx.getFilesDir(), "covers"), new File(fn).getName());
                if (resolvedCustomFile.exists()) {
                    cacheKey = spec + "|" + resolvedCustomFile.length() + ":" + resolvedCustomFile.lastModified();
                }
            }
        }

        if (cacheKey.equals(cachedThemeWallpaperKey)
                && cachedThemeWallpaperBmp != null
                && !cachedThemeWallpaperBmp.isRecycled()) {
            return cachedThemeWallpaperBmp;
        }

        Bitmap decoded = null;
        try {
            if (spec.startsWith("data:image/")) {
                int comma = spec.indexOf(',');
                if (comma >= 0) {
                    byte[] bytes = Base64.decode(spec.substring(comma + 1), Base64.DEFAULT);
                    if (bytes != null && bytes.length > 0) {
                        BitmapFactory.Options bounds = new BitmapFactory.Options();
                        bounds.inJustDecodeBounds = true;
                        BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
                        BitmapFactory.Options opts = new BitmapFactory.Options();
                        opts.inSampleSize = computeSampleSize(bounds.outWidth, bounds.outHeight, 768);
                        opts.inPreferredConfig = Bitmap.Config.ARGB_8888;
                        decoded = BitmapFactory.decodeByteArray(bytes, 0, bytes.length, opts);
                    }
                }
            } else if (spec.startsWith("content://")) {
                Uri cUri = Uri.parse(spec);
                BitmapFactory.Options bounds = new BitmapFactory.Options();
                bounds.inJustDecodeBounds = true;
                try (InputStream is1 = appCtx.getContentResolver().openInputStream(cUri)) {
                    if (is1 != null) BitmapFactory.decodeStream(is1, null, bounds);
                }
                BitmapFactory.Options opts = new BitmapFactory.Options();
                opts.inSampleSize = computeSampleSize(bounds.outWidth, bounds.outHeight, 768);
                opts.inPreferredConfig = Bitmap.Config.ARGB_8888;
                try (InputStream is2 = appCtx.getContentResolver().openInputStream(cUri)) {
                    if (is2 != null) decoded = BitmapFactory.decodeStream(is2, null, opts);
                }
            } else if (resolvedCustomFile != null) {
                if (resolvedCustomFile.exists() && resolvedCustomFile.isFile() && resolvedCustomFile.length() > 0) {
                    BitmapFactory.Options bounds = new BitmapFactory.Options();
                    bounds.inJustDecodeBounds = true;
                    BitmapFactory.decodeFile(resolvedCustomFile.getAbsolutePath(), bounds);
                    BitmapFactory.Options opts = new BitmapFactory.Options();
                    opts.inSampleSize = computeSampleSize(bounds.outWidth, bounds.outHeight, 768);
                    opts.inPreferredConfig = Bitmap.Config.ARGB_8888;
                    decoded = BitmapFactory.decodeFile(resolvedCustomFile.getAbsolutePath(), opts);
                }
            } else {
                String clean = spec;
                int qIdx = clean.indexOf('?');
                if (qIdx >= 0) clean = clean.substring(0, qIdx);
                int hIdx = clean.indexOf('#');
                if (hIdx >= 0) clean = clean.substring(0, hIdx);

                if (clean.startsWith("file://") || clean.startsWith("/")) {
                    String path = clean.startsWith("file://") ? Uri.parse(clean).getPath() : clean;
                    if (path != null) {
                        File f = new File(path);
                        if (f.exists() && f.isFile()) {
                            BitmapFactory.Options bounds = new BitmapFactory.Options();
                            bounds.inJustDecodeBounds = true;
                            BitmapFactory.decodeFile(f.getAbsolutePath(), bounds);
                            BitmapFactory.Options opts = new BitmapFactory.Options();
                            opts.inSampleSize = computeSampleSize(bounds.outWidth, bounds.outHeight, 768);
                            opts.inPreferredConfig = Bitmap.Config.ARGB_8888;
                            decoded = BitmapFactory.decodeFile(f.getAbsolutePath(), opts);
                        }
                    }
                } else {
                    String rel = clean;
                    if (rel.startsWith("https://appassets.sonora.local/")) {
                        rel = rel.substring("https://appassets.sonora.local/".length());
                    }
                    while (rel.startsWith("/")) rel = rel.substring(1);
                    String assetPath = rel.startsWith("www/") ? rel : ("www/" + rel);
                    try (InputStream isBounds = appCtx.getAssets().open(assetPath)) {
                        BitmapFactory.Options bounds = new BitmapFactory.Options();
                        bounds.inJustDecodeBounds = true;
                        BitmapFactory.decodeStream(isBounds, null, bounds);
                        try (InputStream is = appCtx.getAssets().open(assetPath)) {
                            BitmapFactory.Options opts = new BitmapFactory.Options();
                            opts.inSampleSize = computeSampleSize(bounds.outWidth, bounds.outHeight, 768);
                            opts.inPreferredConfig = Bitmap.Config.ARGB_8888;
                            decoded = BitmapFactory.decodeStream(is, null, opts);
                        }
                    }
                }
            }
        } catch (Throwable ignored) {}

        if (decoded != null) {
            clearCachedThemeBitmaps();
            cachedThemeWallpaperKey = cacheKey;
            cachedThemeWallpaperBmp = decoded;
        }
        return decoded;
    }

    private static ColorMatrixColorFilter buildColorblindArtFilter(String cbMode, boolean cbFilterArt) {
        if (!cbFilterArt || cbMode == null || "off".equals(cbMode)) {
            return null;
        }
        if ("protanopia".equals(cbMode)) {
            return new ColorMatrixColorFilter(new ColorMatrix(new float[]{
                    0.56f, 0.44f, 0f, 0f, 0f,
                    0.24f, 0.76f, 0f, 0f, 0f,
                    -0.18f, 0.32f, 0.86f, 0f, 0f,
                    0f, 0f, 0f, 1f, 0f
            }));
        }
        if ("deuteranopia".equals(cbMode)) {
            return new ColorMatrixColorFilter(new ColorMatrix(new float[]{
                    0.625f, 0.375f, 0f, 0f, 0f,
                    0.22f, 0.78f, 0f, 0f, 0f,
                    -0.22f, 0.30f, 0.92f, 0f, 0f,
                    0f, 0f, 0f, 1f, 0f
            }));
        }
        if ("tritanopia".equals(cbMode)) {
            return new ColorMatrixColorFilter(new ColorMatrix(new float[]{
                    0.95f, 0.05f, 0f, 0f, 0f,
                    0f, 0.73f, 0.27f, 0f, 0f,
                    0f, 0.18f, 0.82f, 0f, 0f,
                    0f, 0f, 0f, 1f, 0f
            }));
        }
        if ("high_contrast".equals(cbMode)) {
            ColorMatrix sat = new ColorMatrix();
            sat.setSaturation(1.12f);
            float c = 1.15f;
            float t = (1f - c) * 128f;
            ColorMatrix con = new ColorMatrix(new float[]{
                    c, 0f, 0f, 0f, t,
                    0f, c, 0f, 0f, t,
                    0f, 0f, c, 0f, t,
                    0f, 0f, 0f, 1f, 0f
            });
            con.preConcat(sat);
            return new ColorMatrixColorFilter(con);
        }
        return null;
    }

    private static Bitmap renderWidgetCardBitmap(
            Context context,
            int minWidthDp,
            int minHeightDp,
            String themeId,
            String wallpaperUrl,
            int dimPct,
            int bgColor,
            int cardColor,
            int accentColor,
            int accent2Color,
            boolean isLight,
            int opacityPct,
            String cornerStyle,
            ColorMatrixColorFilter artFilter
    ) {
        int wPx = Math.max(220, Math.min(440, (int) (minWidthDp * 1.35f)));
        int hPx = Math.max(68, Math.min(280, (int) (minHeightDp * 1.35f)));
        Bitmap bmp = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);

        float radius = "sharp".equals(cornerStyle)
                ? 16f
                : (("pill".equals(cornerStyle) || "soft".equals(cornerStyle)) ? 38f : 28f);
        radius = Math.min(radius, hPx * 0.46f);

        int alpha = Math.max(51, Math.min(255, Math.round((opacityPct / 100f) * 255f)));
        RectF rect = new RectF(1.5f, 1.5f, wPx - 1.5f, hPx - 1.5f);

        Path clipPath = new Path();
        clipPath.addRoundRect(rect, radius, radius, Path.Direction.CW);
        c.save();
        c.clipPath(clipPath);

        boolean drewWallpaper = false;
        Bitmap wpBmp = getThemeWallpaperBitmap(context, themeId, wallpaperUrl);
        if (wpBmp != null && !wpBmp.isRecycled() && wpBmp.getWidth() > 0 && wpBmp.getHeight() > 0) {
            Paint wp = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
            wp.setAlpha(alpha);
            if (artFilter != null) {
                wp.setColorFilter(artFilter);
            }

            int srcW = wpBmp.getWidth();
            int srcH = wpBmp.getHeight();
            float targetRatio = (float) wPx / (float) Math.max(1, hPx);
            float srcRatio = (float) srcW / (float) Math.max(1, srcH);

            float focusY = 0.48f;
            if ("scarlet_forest".equals(themeId)) focusY = 0.44f;
            else if ("sunny_beach".equals(themeId)) focusY = 0.52f;

            int cropW, cropH, srcLeft, srcTop;
            if (srcRatio > targetRatio) {
                cropH = srcH;
                cropW = Math.max(1, Math.min(srcW, Math.round(srcH * targetRatio)));
                srcLeft = Math.max(0, (srcW - cropW) / 2);
                srcTop = 0;
            } else {
                cropW = srcW;
                cropH = Math.max(1, Math.min(srcH, Math.round(srcW / targetRatio)));
                srcLeft = 0;
                srcTop = Math.max(0, Math.round((srcH - cropH) * focusY));
            }
            Rect srcRect = new Rect(srcLeft, srcTop, Math.min(srcW, srcLeft + cropW), Math.min(srcH, srcTop + cropH));
            c.drawBitmap(wpBmp, srcRect, rect, wp);

            Paint veil = new Paint(Paint.ANTI_ALIAS_FLAG);
            if (isLight) {
                float dimRatio = Math.max(0.28f, Math.min(0.86f, 0.36f + (dimPct / 100f) * 0.62f));
                int veilAlpha = Math.max(72, Math.min(225, Math.round(alpha * dimRatio)));
                veil.setShader(new LinearGradient(
                        0, 0, wPx, hPx,
                        Color.argb(veilAlpha, 255, 255, 255),
                        Color.argb(veilAlpha, 245, 248, 255),
                        Shader.TileMode.CLAMP
                ));
            } else if ("sunny_beach".equals(themeId)) {
                int veilAlpha = Math.max(82, Math.min(198, Math.round(alpha * 0.58f)));
                veil.setShader(new LinearGradient(
                        0, 0, wPx, hPx,
                        Color.argb(veilAlpha, 8, 36, 58),
                        Color.argb(veilAlpha, 12, 46, 68),
                        Shader.TileMode.CLAMP
                ));
            } else if ("aurora_peaks".equals(themeId)) {
                int veilAlpha = Math.max(78, Math.min(196, Math.round(alpha * 0.56f)));
                veil.setShader(new LinearGradient(
                        0, 0, wPx, hPx,
                        Color.argb(veilAlpha, 6, 14, 34),
                        Color.argb(veilAlpha, 16, 12, 42),
                        Shader.TileMode.CLAMP
                ));
            } else if ("green_room".equals(themeId)) {
                int veilAlpha = Math.max(78, Math.min(200, Math.round(alpha * 0.54f)));
                veil.setShader(new LinearGradient(
                        0, 0, wPx, hPx,
                        Color.argb(veilAlpha, 10, 32, 26),
                        Color.argb(veilAlpha, 16, 42, 34),
                        Shader.TileMode.CLAMP
                ));
            } else if ("custom_user".equals(themeId)) {
                float dimRatio = Math.max(0.18f, Math.min(0.85f, 0.22f + (dimPct / 100f) * 0.72f));
                int veilAlpha = Math.max(46, Math.min(220, Math.round(alpha * dimRatio)));
                veil.setShader(new LinearGradient(
                        0, 0, wPx, hPx,
                        Color.argb(veilAlpha, Math.min(36, Color.red(bgColor)), Math.min(36, Color.green(bgColor)), Math.min(48, Color.blue(bgColor))),
                        Color.argb(Math.min(230, veilAlpha + 16), Math.min(44, Color.red(cardColor)), Math.min(44, Color.green(cardColor)), Math.min(58, Color.blue(cardColor))),
                        Shader.TileMode.CLAMP
                ));
            } else {
                int veilAlpha = Math.max(80, Math.min(205, Math.round(alpha * 0.60f)));
                veil.setShader(new LinearGradient(
                        0, 0, wPx, hPx,
                        Color.argb(veilAlpha, 8, 6, 24),
                        Color.argb(veilAlpha, 22, 12, 48),
                        Shader.TileMode.CLAMP
                ));
            }
            c.drawRect(rect, veil);
            drewWallpaper = true;
        }

        if (!drewWallpaper) {
            int c1 = withAlpha(bgColor, alpha);
            int c2 = withAlpha(cardColor, alpha);
            Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            bgPaint.setShader(new LinearGradient(0, 0, wPx, hPx, c1, c2, Shader.TileMode.CLAMP));
            c.drawRect(rect, bgPaint);

            // Soft theme accent ambient glow in top-right / bottom-left
            Paint glowPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            int glowAlpha = Math.min(alpha, isLight ? 30 : 44);
            glowPaint.setShader(new LinearGradient(
                    wPx * 0.35f, 0, wPx, hPx,
                    Color.argb(0, Color.red(accentColor), Color.green(accentColor), Color.blue(accentColor)),
                    Color.argb(glowAlpha, Color.red(accentColor), Color.green(accentColor), Color.blue(accentColor)),
                    Shader.TileMode.CLAMP
            ));
            c.drawRect(rect, glowPaint);
        }

        c.restore();

        // Crisp 1.5px themed border
        Paint borderPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        borderPaint.setStyle(Paint.Style.STROKE);
        borderPaint.setStrokeWidth(2.0f);
        int borderAlpha = Math.max(55, Math.min(145, Math.round(alpha * 0.44f)));
        borderPaint.setColor(withAlpha(accentColor, borderAlpha));
        c.drawRoundRect(rect, radius, radius, borderPaint);

        return bmp;
    }

    private static Bitmap renderRoundedCoverBitmap(
            Bitmap rawCover,
            int sizePx,
            int cardColor,
            int accentColor,
            int accent2Color,
            int textColor,
            ColorMatrixColorFilter artFilter
    ) {
        Bitmap out = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(out);
        float radius = sizePx * 0.22f;
        RectF rect = new RectF(0, 0, sizePx, sizePx);

        if (rawCover != null && !rawCover.isRecycled() && rawCover.getWidth() > 0 && rawCover.getHeight() > 0) {
            Paint maskPaint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
            c.drawRoundRect(rect, radius, radius, maskPaint);
            maskPaint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.SRC_IN));
            if (artFilter != null) {
                maskPaint.setColorFilter(artFilter);
            }

            int bw = rawCover.getWidth();
            int bh = rawCover.getHeight();
            int side = Math.min(bw, bh);
            int sx = (bw - side) / 2;
            int sy = (bh - side) / 2;
            Rect src = new Rect(sx, sy, sx + side, sy + side);
            c.drawBitmap(rawCover, src, rect, maskPaint);
            maskPaint.setColorFilter(null);
            maskPaint.setXfermode(null);
        } else {
            // Stylish Sonora vinyl placeholder in active theme colors
            Paint bg = new Paint(Paint.ANTI_ALIAS_FLAG);
            bg.setShader(new LinearGradient(
                    0, 0, sizePx, sizePx,
                    withAlpha(cardColor, 255),
                    withAlpha(accentColor, 175),
                    Shader.TileMode.CLAMP
            ));
            c.drawRoundRect(rect, radius, radius, bg);

            float cx = sizePx / 2f;
            float cy = sizePx / 2f;
            Paint disc = new Paint(Paint.ANTI_ALIAS_FLAG);
            disc.setColor(Color.argb(215, 14, 16, 26));
            c.drawCircle(cx, cy, sizePx * 0.36f, disc);

            Paint groove = new Paint(Paint.ANTI_ALIAS_FLAG);
            groove.setStyle(Paint.Style.STROKE);
            groove.setStrokeWidth(Math.max(1.5f, sizePx * 0.025f));
            groove.setColor(withAlpha(accent2Color, 170));
            c.drawCircle(cx, cy, sizePx * 0.24f, groove);

            Paint label = new Paint(Paint.ANTI_ALIAS_FLAG);
            label.setColor(withAlpha(accentColor, 240));
            c.drawCircle(cx, cy, sizePx * 0.12f, label);

            Paint hole = new Paint(Paint.ANTI_ALIAS_FLAG);
            hole.setColor(withAlpha(textColor, 245));
            c.drawCircle(cx, cy, sizePx * 0.04f, hole);
        }

        // Subtle inner rim
        Paint rim = new Paint(Paint.ANTI_ALIAS_FLAG);
        rim.setStyle(Paint.Style.STROKE);
        rim.setStrokeWidth(1.5f);
        rim.setColor(Color.argb(48, 255, 255, 255));
        RectF rimRect = new RectF(0.75f, 0.75f, sizePx - 0.75f, sizePx - 0.75f);
        c.drawRoundRect(rimRect, radius, radius, rim);

        return out;
    }

    private static Bitmap renderProgressBarBitmap(
            int widthPx,
            int heightPx,
            float ratio,
            int accentColor,
            int accent2Color,
            Integer accent3Color,
            Integer accent4Color,
            int railColor
    ) {
        Bitmap bmp = Bitmap.createBitmap(widthPx, heightPx, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        float r = heightPx / 2f;
        RectF fullRect = new RectF(0, 0, widthPx, heightPx);

        Paint rail = new Paint(Paint.ANTI_ALIAS_FLAG);
        rail.setColor(railColor);
        c.drawRoundRect(fullRect, r, r, rail);

        if (ratio > 0.0005f) {
            float fillW = Math.max(2f, widthPx * Math.min(1f, ratio));
            c.save();
            Path pillClip = new Path();
            pillClip.addRoundRect(fullRect, r, r, Path.Direction.CW);
            c.clipPath(pillClip);

            Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
            float gradSpan = Math.max(heightPx, fillW);
            if (accent3Color != null && accent4Color != null) {
                fill.setShader(new LinearGradient(
                        0, 0, gradSpan, 0,
                        new int[]{accentColor, accent2Color, accent3Color, accent4Color},
                        new float[]{0f, 0.34f, 0.68f, 1f},
                        Shader.TileMode.CLAMP
                ));
            } else if (accent3Color != null) {
                fill.setShader(new LinearGradient(
                        0, 0, gradSpan, 0,
                        new int[]{accentColor, accent2Color, accent3Color},
                        new float[]{0f, 0.52f, 1f},
                        Shader.TileMode.CLAMP
                ));
            } else {
                fill.setShader(new LinearGradient(
                        0, 0, gradSpan, 0,
                        accentColor, accent2Color, Shader.TileMode.CLAMP
                ));
            }
            if (fillW >= heightPx) {
                c.drawRoundRect(new RectF(0, 0, fillW, heightPx), r, r, fill);
            } else {
                c.drawRect(0, 0, fillW, heightPx, fill);
            }
            c.restore();
        }
        return bmp;
    }

    private static Bitmap renderPlayCircleBitmap(
            int sizePx,
            boolean playing,
            int accentColor,
            int accent2Color,
            Integer accent3Color,
            Integer accent4Color
    ) {
        Bitmap bmp = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        float cx = sizePx / 2f;
        float cy = sizePx / 2f;
        float r = sizePx * 0.46f;

        Paint circle = new Paint(Paint.ANTI_ALIAS_FLAG);
        if (accent3Color != null && accent4Color != null) {
            circle.setShader(new LinearGradient(
                    0, 0, sizePx, sizePx,
                    new int[]{accentColor, accent2Color, accent3Color, accent4Color},
                    new float[]{0f, 0.34f, 0.68f, 1f},
                    Shader.TileMode.CLAMP
            ));
        } else if (accent3Color != null) {
            circle.setShader(new LinearGradient(
                    0, 0, sizePx, sizePx,
                    new int[]{accentColor, accent2Color, accent3Color},
                    new float[]{0f, 0.52f, 1f},
                    Shader.TileMode.CLAMP
            ));
        } else {
            circle.setShader(new LinearGradient(0, 0, sizePx, sizePx, accentColor, accent2Color, Shader.TileMode.CLAMP));
        }
        c.drawCircle(cx, cy, r, circle);

        // Choose contrasting glyph color based on luminance of accentColor
        double lum = (0.299 * Color.red(accentColor) + 0.587 * Color.green(accentColor) + 0.114 * Color.blue(accentColor)) / 255.0;
        int fg = lum > 0.72 ? Color.parseColor("#111422") : Color.WHITE;

        Paint icon = new Paint(Paint.ANTI_ALIAS_FLAG);
        icon.setColor(fg);
        icon.setStyle(Paint.Style.FILL);

        if (playing) {
            float bw = sizePx * 0.095f;
            float bh = sizePx * 0.30f;
            float gap = sizePx * 0.065f;
            float rad = bw * 0.35f;
            c.drawRoundRect(new RectF(cx - gap - bw, cy - bh / 2f, cx - gap, cy + bh / 2f), rad, rad, icon);
            c.drawRoundRect(new RectF(cx + gap, cy - bh / 2f, cx + gap + bw, cy + bh / 2f), rad, rad, icon);
        } else {
            Path tri = new Path();
            float offset = sizePx * 0.035f;
            float halfH = sizePx * 0.175f;
            float leftX = cx - sizePx * 0.115f + offset;
            float rightX = cx + sizePx * 0.165f + offset;
            tri.moveTo(leftX, cy - halfH);
            tri.lineTo(rightX, cy);
            tri.lineTo(leftX, cy + halfH);
            tri.close();
            c.drawPath(tri, icon);
        }
        return bmp;
    }

    /**
     * Renders circleless Previous (⏮), Next (⏭), and two-triangle ±15s (◀◀ / ▶▶) icons
     * matching Sonora's exact player transport design.
     */
    private static Bitmap renderTransportIconBitmap(int sizePx, String kind, int iconColor) {
        Bitmap bmp = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        float cx = sizePx / 2f;
        float cy = sizePx / 2f;

        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(iconColor);
        p.setStyle(Paint.Style.FILL);

        if ("prev".equals(kind)) {
            float barW = sizePx * 0.075f;
            float halfH = sizePx * 0.23f;
            float barLeft = cx - sizePx * 0.22f;
            c.drawRoundRect(new RectF(barLeft, cy - halfH, barLeft + barW, cy + halfH), 2f, 2f, p);

            Path tri = new Path();
            tri.moveTo(barLeft + barW + sizePx * 0.02f, cy);
            tri.lineTo(cx + sizePx * 0.22f, cy - halfH);
            tri.lineTo(cx + sizePx * 0.22f, cy + halfH);
            tri.close();
            c.drawPath(tri, p);
        } else if ("next".equals(kind)) {
            float barW = sizePx * 0.075f;
            float halfH = sizePx * 0.23f;
            float barRight = cx + sizePx * 0.22f;
            c.drawRoundRect(new RectF(barRight - barW, cy - halfH, barRight, cy + halfH), 2f, 2f, p);

            Path tri = new Path();
            tri.moveTo(barRight - barW - sizePx * 0.02f, cy);
            tri.lineTo(cx - sizePx * 0.22f, cy - halfH);
            tri.lineTo(cx - sizePx * 0.22f, cy + halfH);
            tri.close();
            c.drawPath(tri, p);
        } else if ("rew".equals(kind)) {
            // Two left-pointing triangles (◀◀)
            float halfH = sizePx * 0.19f;
            float triW = sizePx * 0.21f;
            drawTriangle(c, p, cx - sizePx * 0.24f, cy, cx - sizePx * 0.24f + triW, cy - halfH, cx - sizePx * 0.24f + triW, cy + halfH);
            drawTriangle(c, p, cx - sizePx * 0.01f, cy, cx - sizePx * 0.01f + triW, cy - halfH, cx - sizePx * 0.01f + triW, cy + halfH);
        } else if ("ff".equals(kind)) {
            // Two right-pointing triangles (▶▶)
            float halfH = sizePx * 0.19f;
            float triW = sizePx * 0.21f;
            drawTriangle(c, p, cx + sizePx * 0.01f, cy, cx + sizePx * 0.01f - triW, cy - halfH, cx + sizePx * 0.01f - triW, cy + halfH);
            drawTriangle(c, p, cx + sizePx * 0.24f, cy, cx + sizePx * 0.24f - triW, cy - halfH, cx + sizePx * 0.24f - triW, cy + halfH);
        }
        return bmp;
    }

    /**
     * Renders Shuffle & Repeat as simple symbol-in-a-circle buttons (matching Sonora player).
     */
    private static Bitmap renderModeCircleBitmap(
            int sizePx,
            String mode,
            boolean active,
            int accentColor,
            int textColor,
            int mutedColor,
            boolean isLight
    ) {
        Bitmap bmp = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        float cx = sizePx / 2f;
        float cy = sizePx / 2f;
        float r = sizePx * 0.44f;

        Paint bg = new Paint(Paint.ANTI_ALIAS_FLAG);
        bg.setColor(active
                ? withAlpha(accentColor, isLight ? 46 : 64)
                : (isLight ? Color.argb(22, 18, 23, 38) : Color.argb(26, 255, 255, 255)));
        c.drawCircle(cx, cy, r, bg);

        Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
        stroke.setStyle(Paint.Style.STROKE);
        stroke.setStrokeWidth(2.2f);
        stroke.setColor(active
                ? withAlpha(accentColor, 225)
                : withAlpha(mutedColor, 95));
        c.drawCircle(cx, cy, r, stroke);

        int fg = active ? accentColor : mutedColor;
        Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
        line.setStyle(Paint.Style.STROKE);
        line.setStrokeCap(Paint.Cap.ROUND);
        line.setStrokeJoin(Paint.Join.ROUND);
        line.setStrokeWidth(sizePx * 0.048f);
        line.setColor(fg);

        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        fill.setStyle(Paint.Style.FILL);
        fill.setColor(fg);

        if ("shuffle".equals(mode)) {
            float lx = cx - sizePx * 0.17f;
            float rx = cx + sizePx * 0.16f;
            float ty = cy - sizePx * 0.11f;
            float by = cy + sizePx * 0.11f;

            Path p1 = new Path();
            p1.moveTo(lx, ty);
            p1.cubicTo(cx - sizePx * 0.02f, ty, cx + sizePx * 0.02f, by, rx, by);
            c.drawPath(p1, line);

            Path p2 = new Path();
            p2.moveTo(lx, by);
            p2.cubicTo(cx - sizePx * 0.02f, by, cx + sizePx * 0.02f, ty, rx, ty);
            c.drawPath(p2, line);

            // Arrowheads on right
            float ah = sizePx * 0.068f;
            drawTriangle(c, fill, rx + ah * 0.65f, ty, rx - ah * 0.7f, ty - ah, rx - ah * 0.7f, ty + ah);
            drawTriangle(c, fill, rx + ah * 0.65f, by, rx - ah * 0.7f, by - ah, rx - ah * 0.7f, by + ah);
        } else {
            // Repeat loop
            float w = sizePx * 0.18f;
            float h = sizePx * 0.12f;
            RectF loop = new RectF(cx - w, cy - h, cx + w, cy + h);
            c.drawRoundRect(loop, sizePx * 0.08f, sizePx * 0.08f, line);

            float ah = sizePx * 0.068f;
            drawTriangle(c, fill, cx + w * 0.55f, cy - h, cx + w * 0.55f - ah, cy - h - ah * 0.85f, cx + w * 0.55f - ah, cy - h + ah * 0.85f);
            drawTriangle(c, fill, cx - w * 0.55f, cy + h, cx - w * 0.55f + ah, cy + h - ah * 0.85f, cx - w * 0.55f + ah, cy + h + ah * 0.85f);

            if ("repeat_one".equals(mode)) {
                Paint txt = new Paint(Paint.ANTI_ALIAS_FLAG);
                txt.setColor(active ? textColor : fg);
                txt.setTextSize(sizePx * 0.20f);
                txt.setFakeBoldText(true);
                txt.setTextAlign(Paint.Align.CENTER);
                c.drawText("1", cx, cy + sizePx * 0.07f, txt);
            }
        }
        return bmp;
    }

    private static boolean isTrackFavoritedInPrefs(SharedPreferences sp, String trackId) {
        if (sp == null || trackId == null || trackId.isEmpty()) return false;
        try {
            String raw = sp.getString("favIdsJson", "");
            if (raw == null || raw.isEmpty()) return false;
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                if (trackId.equals(arr.optString(i, ""))) return true;
            }
        } catch (Throwable ignored) {}
        return false;
    }

    public static void toggleFavoriteFromWidget(Context context) {
        if (context == null) return;
        SharedPreferences sp = context.getSharedPreferences(WIDGET_PREFS, Context.MODE_PRIVATE);
        MusicService active = MusicService.getActiveInstance();
        String curTrackId = "";
        if (active != null && active.getCurrentTrackForWidget() != null) {
            TrackItem t = active.getCurrentTrackForWidget();
            if (t.id != null) curTrackId = t.id;
        }
        if (curTrackId.isEmpty()) {
            curTrackId = sp.getString("curId", "");
        }
        if (curTrackId == null || curTrackId.isEmpty()) return;

        try {
            Set<String> favs = new HashSet<>();
            String raw = sp.getString("favIdsJson", "");
            if (raw != null && !raw.isEmpty()) {
                JSONArray arr = new JSONArray(raw);
                for (int i = 0; i < arr.length(); i++) {
                    String id = arr.optString(i, "");
                    if (!id.isEmpty()) favs.add(id);
                }
            }
            boolean nowFav;
            if (favs.contains(curTrackId)) {
                favs.remove(curTrackId);
                nowFav = false;
            } else {
                favs.add(curTrackId);
                nowFav = true;
            }
            JSONArray newArr = new JSONArray();
            for (String id : favs) {
                newArr.put(id);
            }

            String rawPending = sp.getString("pendingFavOpsJson", "{}");
            JSONObject pendingObj;
            try {
                pendingObj = (rawPending != null && !rawPending.isEmpty())
                        ? new JSONObject(rawPending)
                        : new JSONObject();
            } catch (Throwable t) {
                pendingObj = new JSONObject();
            }
            pendingObj.put(curTrackId, nowFav);

            sp.edit()
                    .putString("favIdsJson", newArr.toString())
                    .putString("pendingFavOpsJson", pendingObj.toString())
                    .apply();

            updateAllWidgets(context);
            if (active != null) {
                active.notifyWidgetFavoriteChanged();
            }
        } catch (Throwable ignored) {}
    }

    private static void toggleColdShuffleInPrefs(Context context) {
        if (context == null) return;
        try {
            SharedPreferences sp = context.getSharedPreferences(WIDGET_PREFS, Context.MODE_PRIVATE);
            String rawQ = sp.getString("queueJson", "");
            boolean wasShuffled = sp.getBoolean("isShuffled", false);
            int savedIdx = sp.getInt("queueIndex", 0);
            if (rawQ == null || rawQ.isEmpty()) {
                sp.edit().putBoolean("isShuffled", !wasShuffled).apply();
                return;
            }
            JSONArray arr = new JSONArray(rawQ);
            if (arr.length() <= 1) return;

            List<TrackItem> list = new ArrayList<>();
            for (int i = 0; i < arr.length(); i++) {
                list.add(TrackItem.fromJson(arr.getJSONObject(i)));
            }
            int curIdx = Math.max(0, Math.min(savedIdx, list.size() - 1));
            TrackItem cur = list.get(curIdx);

            if (!wasShuffled) {
                JSONArray preIds = new JSONArray();
                for (TrackItem ti : list) {
                    if (ti != null && ti.id != null) preIds.put(ti.id);
                }
                List<TrackItem> others = new ArrayList<>();
                for (int i = 0; i < list.size(); i++) {
                    if (i != curIdx) others.add(list.get(i));
                }
                Collections.shuffle(others);
                JSONArray newQ = new JSONArray();
                newQ.put(cur.toJson());
                for (TrackItem ti : others) newQ.put(ti.toJson());
                sp.edit()
                        .putString("queueJson", newQ.toString())
                        .putInt("queueIndex", 0)
                        .putString("preShuffleIdsJson", preIds.toString())
                        .putBoolean("isShuffled", true)
                        .apply();
            } else {
                String rawPre = sp.getString("preShuffleIdsJson", "");
                Map<String, TrackItem> byId = new HashMap<>();
                for (TrackItem ti : list) {
                    if (ti != null && ti.id != null) byId.put(ti.id, ti);
                }
                List<TrackItem> restored = new ArrayList<>();
                if (rawPre != null && !rawPre.isEmpty()) {
                    JSONArray preArr = new JSONArray(rawPre);
                    for (int i = 0; i < preArr.length(); i++) {
                        TrackItem found = byId.remove(preArr.optString(i, ""));
                        if (found != null) restored.add(found);
                    }
                }
                restored.addAll(byId.values());
                int newIdx = 0;
                JSONArray newQ = new JSONArray();
                for (int i = 0; i < restored.size(); i++) {
                    TrackItem ti = restored.get(i);
                    if (cur != null && cur.id != null && cur.id.equals(ti.id)) newIdx = i;
                    newQ.put(ti.toJson());
                }
                sp.edit()
                        .putString("queueJson", newQ.toString())
                        .putInt("queueIndex", newIdx)
                        .putString("preShuffleIdsJson", "[]")
                        .putBoolean("isShuffled", false)
                        .apply();
            }
        } catch (Throwable ignored) {}
    }

    /**
     * Renders Heart button (♥ Favorite) inside a subtle circle:
     * filled glowing heart when active, clean outline heart when inactive.
     */
    private static Bitmap renderHeartButtonBitmap(
            int sizePx,
            boolean active,
            int accentColor,
            int mutedColor,
            boolean isLight
    ) {
        Bitmap bmp = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        float cx = sizePx / 2f;
        float cy = sizePx / 2f;
        float r = sizePx * 0.44f;

        int favColor = active ? accentColor : mutedColor;

        Paint bg = new Paint(Paint.ANTI_ALIAS_FLAG);
        bg.setColor(active
                ? withAlpha(accentColor, isLight ? 48 : 68)
                : (isLight ? Color.argb(20, 18, 23, 38) : Color.argb(24, 255, 255, 255)));
        c.drawCircle(cx, cy, r, bg);

        Paint strokeRing = new Paint(Paint.ANTI_ALIAS_FLAG);
        strokeRing.setStyle(Paint.Style.STROKE);
        strokeRing.setStrokeWidth(2.0f);
        strokeRing.setColor(active ? withAlpha(accentColor, 225) : withAlpha(mutedColor, 90));
        c.drawCircle(cx, cy, r, strokeRing);

        // Smooth geometric heart path
        float s = sizePx * 0.21f;
        float hy = cy - sizePx * 0.02f;
        Path heart = new Path();
        heart.moveTo(cx, hy + s * 0.98f);
        heart.cubicTo(
                cx - s * 1.32f, hy + s * 0.22f,
                cx - s * 1.15f, hy - s * 0.92f,
                cx, hy - s * 0.26f
        );
        heart.cubicTo(
                cx + s * 1.15f, hy - s * 0.92f,
                cx + s * 1.32f, hy + s * 0.22f,
                cx, hy + s * 0.98f
        );
        heart.close();

        Paint hp = new Paint(Paint.ANTI_ALIAS_FLAG);
        hp.setColor(favColor);
        if (active) {
            hp.setStyle(Paint.Style.FILL);
        } else {
            hp.setStyle(Paint.Style.STROKE);
            hp.setStrokeWidth(Math.max(2.0f, sizePx * 0.046f));
            hp.setStrokeJoin(Paint.Join.ROUND);
        }
        c.drawPath(heart, hp);

        return bmp;
    }

    private static void drawTriangle(Canvas c, Paint p, float x1, float y1, float x2, float y2, float x3, float y3) {
        Path path = new Path();
        path.moveTo(x1, y1);
        path.lineTo(x2, y2);
        path.lineTo(x3, y3);
        path.close();
        c.drawPath(path, p);
    }

    private static int parseColorSafe(String hex, int fallback) {
        if (hex == null || hex.trim().isEmpty()) return fallback;
        try {
            return Color.parseColor(hex.trim());
        } catch (Throwable ignored) {
            return fallback;
        }
    }

    private static int withAlpha(int color, int alpha) {
        return Color.argb(
                Math.max(0, Math.min(255, alpha)),
                Color.red(color),
                Color.green(color),
                Color.blue(color)
        );
    }

    private static String formatTimeMs(long ms) {
        if (ms <= 0L) return "0:00";
        long totalSec = ms / 1000L;
        long m = totalSec / 60L;
        long s = totalSec % 60L;
        return String.format(Locale.US, "%d:%02d", m, s);
    }
}
