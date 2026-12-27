/**
 * Sonora Offline Music Player — Main UI & State Controller (v1.4.0)
 */
(function () {
  const STORAGE_KEYS = {
    PREFS: "sonora_prefs_v1",
    USER_TRACKS: "sonora_user_tracks_v1",
    TRACK_EDITS: "sonora_track_edits_v1",
    DELETED_KEYS: "sonora_deleted_keys_v1",
    FAVORITES: "sonora_favorites_v1",
    PLAYLISTS: "sonora_playlists_v1",
    PLAY_COUNTS: "sonora_play_counts_v1",
    LISTEN_TIME_MS: "sonora_listen_ms_v1",
    QUEUE_SESSION: "sonora_queue_session_v1",
    SAVED_QUEUES: "sonora_saved_queues_v1",
    LYRICS: "sonora_lyrics_v1",
    IDEAS: "sonora_ideas_v1",
    DOWNLOADED_MAP: "sonora_downloaded_map_v1",
    YANDEX_TOKEN: "sonora_ym_token_v1",
    CUSTOM_WALLPAPERS: "sonora_custom_wallpapers_v1",
    CUSTOM_THEME_PRESETS: "sonora_custom_presets_v1"
  };

  const DEFAULT_PREFS = {
    themeId: "obsidian_neon",
    customAccent: "",
    activeCustomPresetId: "",
    colorblindMode: "off", // 'off' | 'protanopia' | 'deuteranopia' | 'tritanopia' | 'high_contrast'
    colorblindFilterArt: false,
    customTheme: {
      colorCount: 4,
      colors: ["#E879F9", "#60A5FA", "#FDBA74", "#F472B6"],
      surfaceMode: "dark",
      dimPct: 32,
      wallpaper: "img/nacre_stars_bg.jpg?v=226"
    },
    coverStyle: "rounded", // 'rounded' | 'vinyl' | 'cd'
    visualizerMode: "bars", // 'bars' | 'glow' | 'off'
    cornerStyle: "modern", // 'sharp' | 'modern' | 'soft'
    widgetOpacity: 88, // 20 .. 100 (%)
    widgetPreviewSize: "4x2", // '3x1' | '4x1' | '4x2'
    compactList: false,
    swipeTabsEnabled: true,
    discSpinSeek: true,
    discSpinSecPerRev: 15,
    showSkip15: false,
    skipStepSec: 15,
    trackGapSec: 1.5, // 1.5s calm silence transition between tracks by default
    smartPrev: true,
    showRemainingTime: false,
    extendedVolume: 100, // -100 .. 0 .. 100 .. 200 (+100 boost)
    sortField: "alpha", // 'alpha' | 'date' | 'duration'
    sortDir: "asc", // 'asc' | 'desc'
    eqEnabled: false,
    eqPreset: "flat",
    eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    preampDb: 0,
    bassBoost: 0,
    stereoWidth: 100,
    crossfeed: 0,
    limiterEnabled: true,
    autoCheckUpdates: true,
    updateSource: "1000OfDead/Sonora",
    otaRustReadyV2: true,
    appIcon: "classic", // classic | scarlet | emerald | gold
    folderFilterMode: "off", // off | blacklist | whitelist
    folderBlacklist: [],
    folderWhitelist: [],
    headphoneAutoPause: true,
    headphoneAutoResume: false,
    headphoneButtonsEnabled: true,
    headphoneMultiClick: true,
    language: "ru"
  };

  const APP_ICON_OPTIONS = [
    { id: "classic", name: "Классика", nameEn: "Classic", src: "img/logo.png" },
    { id: "scarlet", name: "Алая роза", nameEn: "Scarlet Rose", src: "img/logo_scarlet.png" },
    { id: "emerald", name: "Изумруд", nameEn: "Emerald", src: "img/logo_emerald.png" },
    { id: "gold", name: "Золото", nameEn: "Gold", src: "img/logo_gold.png" }
  ];

  const savedPrefs = loadJson(STORAGE_KEYS.PREFS, {});
  const mergedPrefs = Object.assign({}, DEFAULT_PREFS, savedPrefs);
  if (mergedPrefs.language !== "en" && mergedPrefs.language !== "ru") {
    mergedPrefs.language = "ru";
  }
  if (!["off", "blacklist", "whitelist"].includes(mergedPrefs.folderFilterMode)) {
    mergedPrefs.folderFilterMode = "off";
  }
  if (!Array.isArray(mergedPrefs.folderBlacklist)) mergedPrefs.folderBlacklist = [];
  if (!Array.isArray(mergedPrefs.folderWhitelist)) mergedPrefs.folderWhitelist = [];
  mergedPrefs.headphoneAutoPause =
    typeof mergedPrefs.headphoneAutoPause === "boolean"
      ? mergedPrefs.headphoneAutoPause
      : true;
  mergedPrefs.headphoneAutoResume = !!mergedPrefs.headphoneAutoResume;
  mergedPrefs.headphoneButtonsEnabled =
    typeof mergedPrefs.headphoneButtonsEnabled === "boolean"
      ? mergedPrefs.headphoneButtonsEnabled
      : true;
  mergedPrefs.headphoneMultiClick =
    typeof mergedPrefs.headphoneMultiClick === "boolean"
      ? mergedPrefs.headphoneMultiClick
      : true;
  mergedPrefs.swipeTabsEnabled =
    typeof mergedPrefs.swipeTabsEnabled === "boolean"
      ? mergedPrefs.swipeTabsEnabled
      : true;
  if (!Array.isArray(mergedPrefs.eqBands) || mergedPrefs.eqBands.length < 5) {
    mergedPrefs.eqBands = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  } else if (mergedPrefs.eqBands.length === 5) {
    const [b0, b1, b2, b3, b4] = mergedPrefs.eqBands.map((v) => Number(v) || 0);
    mergedPrefs.eqBands = [
      b0,
      Math.round(b0 * 0.85 + b1 * 0.15),
      Math.round(b0 * 0.35 + b1 * 0.65),
      b1,
      Math.round(b1 * 0.4 + b2 * 0.6),
      b2,
      Math.round(b2 * 0.4 + b3 * 0.6),
      b3,
      Math.round(b3 * 0.45 + b4 * 0.55),
      b4
    ];
  } else {
    mergedPrefs.eqBands = mergedPrefs.eqBands
      .slice(0, 10)
      .map((v) => Math.max(-100, Math.min(100, Math.round(Number(v) || 0))));
  }
  mergedPrefs.preampDb =
    typeof mergedPrefs.preampDb === "number"
      ? Math.max(-12, Math.min(12, mergedPrefs.preampDb))
      : 0;
  mergedPrefs.stereoWidth =
    typeof mergedPrefs.stereoWidth === "number"
      ? Math.max(50, Math.min(200, Math.round(mergedPrefs.stereoWidth)))
      : 100;
  mergedPrefs.crossfeed =
    typeof mergedPrefs.crossfeed === "number"
      ? Math.max(0, Math.min(100, Math.round(mergedPrefs.crossfeed)))
      : 0;
  mergedPrefs.limiterEnabled =
    typeof mergedPrefs.limiterEnabled === "boolean"
      ? mergedPrefs.limiterEnabled
      : true;
  if (!savedPrefs || !savedPrefs.otaRustReadyV2) {
    mergedPrefs.autoCheckUpdates = true;
    mergedPrefs.updateSource = "1000OfDead/Sonora";
    mergedPrefs.otaRustReadyV2 = true;
    try {
      localStorage.setItem(STORAGE_KEYS.PREFS, JSON.stringify(mergedPrefs));
    } catch (_) {}
  } else if (
    !mergedPrefs.updateSource ||
    String(mergedPrefs.updateSource).includes("1000OfDead/Sonora")
  ) {
    mergedPrefs.updateSource = "1000OfDead/Sonora";
  }
  if (window.SonoraI18n && typeof window.SonoraI18n.setLanguage === "function") {
    window.SonoraI18n.setLanguage(mergedPrefs.language);
  }
  if (mergedPrefs.coverStyle === "circle") {
    mergedPrefs.coverStyle = "cd";
  }
  if (![5, 10, 15, 30].includes(Number(mergedPrefs.discSpinSecPerRev))) {
    mergedPrefs.discSpinSecPerRev = 15;
  } else {
    mergedPrefs.discSpinSecPerRev = Number(mergedPrefs.discSpinSecPerRev);
  }

  const UI_ICONS = {
    heartFilled: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 21.15l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.34L12 21.15z"/></svg>`,
    heartOutline: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
    starFilled: `<svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor"><path d="M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.3l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.4z"/></svg>`,
    eyeOff: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`,
    eyeOn: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`,
    image: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
    editPen: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`,
    playNext: `<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor"><path d="M5 18l9.2-6L5 6v12zM16 6v12h2.4V6H16z"/></svg>`,
    playlistPlus: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="14" y2="18"/><path d="M3 6h.01M3 12h.01M3 18h.01"/><path d="M19 15v6M16 18h6"/></svg>`,
    checkBox: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><polyline points="9 12 11.2 14.2 15.5 9.8"/></svg>`,
    lyricsDoc: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>`,
    folderMove: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><path d="M10 13h6"/><polyline points="13.5 10.5 16 13 13.5 15.5"/></svg>`,
    folderSm: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`,
    userSm: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
    clockSm: `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>`,
    repeatSm: `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 2 21 6 17 10"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 22 3 18 7 14"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`,
    trash: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`,
    wPlay: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5.2v13.6L19 12z"/></svg>`,
    wPause: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>`,
    wPrev: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M6 6h2.2v12H6V6zm3.6 6l8.8 6V6l-8.8 6z"/></svg>`,
    wNext: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M5.6 18l8.8-6-8.8-6v12zM15.8 6v12H18V6h-2.2z"/></svg>`,
    wRew: `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M11.5 18V6L3 12l8.5 6zm9 0V6L12 12l8.5 6z"/></svg>`,
    wFf: `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M3.5 18l8.5-6-8.5-6v12zm9 0l8.5-6-8.5-6v12z"/></svg>`,
    wShuffle: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>`,
    wRepeat: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 2 21 6 17 10"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 22 3 18 7 14"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`,
    wRepeatOne: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 2 21 6 17 10"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 22 3 18 7 14"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/><path d="M11 10.2L12.5 9v6"/></svg>`,
    wFavOn: `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M12 21.15l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.34L12 21.15z"/></svg>`,
    wFavOff: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
    wDisc: `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.6"/><path d="M12 3a9 9 0 0 1 9 9"/></svg>`,
    wPin: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="17" x2="12" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/></svg>`
  };

  const state = {
    prefs: mergedPrefs,
    userTracks: loadJson(STORAGE_KEYS.USER_TRACKS, []),
    trackEdits: loadJson(STORAGE_KEYS.TRACK_EDITS, {}),
    deletedKeys: new Set(loadJson(STORAGE_KEYS.DELETED_KEYS, [])),
    favorites: new Set(
      (loadJson(STORAGE_KEYS.FAVORITES, []) || []).filter(
        (id) => !String(id || "").startsWith("demo_")
      )
    ),
    playlists: (loadJson(STORAGE_KEYS.PLAYLISTS, []) || [])
      .map((pl) => {
        if (!pl || typeof pl !== "object") return null;
        const cleanIds = Array.isArray(pl.trackIds)
          ? pl.trackIds.filter((id) => !String(id || "").startsWith("demo_"))
          : [];
        return Object.assign({}, pl, { trackIds: cleanIds });
      })
      .filter((pl) => pl && !(pl.id === "pl_night_vibes" && pl.trackIds.length === 0)),
    playCounts: loadJson(STORAGE_KEYS.PLAY_COUNTS, {}),
    listenTimeMs: loadJson(STORAGE_KEYS.LISTEN_TIME_MS, {}),
    savedQueues: loadJson(STORAGE_KEYS.SAVED_QUEUES, []),
    activeQueueId: "",
    lyricsMap: loadJson(STORAGE_KEYS.LYRICS, {}),
    customWallpapers: loadJson(STORAGE_KEYS.CUSTOM_WALLPAPERS, []),
    customThemePresets: loadJson(STORAGE_KEYS.CUSTOM_THEME_PRESETS, []),
    ideas: loadJson(STORAGE_KEYS.IDEAS, [
      "Виджет плеера на рабочий стол Android",
      "Плавный кроссфейд (перетекание) между треками",
      "Синхронизированные LRC-субтитры текста песни"
    ]),

    // 1. Медиатека слева, 2. Плеер второй
    activeTab: "library", // 'library' | 'player' | 'playlists' | 'settings'
    libraryFilter: "all", // 'all' | 'folders' | 'artists' | 'queue'
    lastNonQueueFilter: "all", // remembers 'all' | 'folders' | 'artists'
    libraryGroupSelection: null,
    queueSourceFolder: "",
    isQueueShuffled: false,
    preShuffleQueueIds: [],
    lastShuffleSig: "",
    mostPlayedSort: "time", // 'time' | 'count'
    searchQuery: "",
    sortField: mergedPrefs.sortField || "alpha", // 'alpha' | 'date' | 'duration'
    sortDir: mergedPrefs.sortDir || "asc", // 'asc' | 'desc'

    // Multi-select
    selectionMode: false,
    selectedIds: new Set(),
    selectedFolders: new Set(),

    settingsSubTab: "appearance",
    folderFilterSearch: "",
    themeFolderTab: "", // 'duotone' | 'tricolor' | 'later'
    changelogFilter: "all",
    activePlaylistId: null,
    playerUiHidden: false,
    playerLyricsOpen: false,
    trackMenuFromPlayer: false,

    lyricsStudio: {
      tab: "search", // 'search' | 'sync' | 'edit'
      query: "",
      loading: false,
      error: "",
      results: [],
      autoSearchedForId: "",
      tapActive: false,
      tapLines: [],
      tapStamps: [],
      tapIndex: 0,
      batchRunning: false,
      batchDone: 0,
      batchTotal: 0,
      batchMatched: 0
    },

    isScrubbing: false,
    scrubMs: 0,

    // Centered Modal & Cover Crop Confirmation
    activeModal: null,
    contextTrackIds: [],
    pendingEditCoverUrl: undefined,
    pendingEditRawCoverUrl: undefined,
    pendingEditDraft: null,
    onlineCoverPicker: {
      open: false,
      query: "",
      loading: false,
      error: "",
      items: [],
      selectedId: "",
      autoSearchedKey: ""
    },
    coverPickContext: null,
    volPopoverOpen: false,
    webLoadCounted: false,
    ota: {
      status: "idle", // 'idle' | 'checking' | 'available' | 'up_to_date' | 'downloading' | 'ready_to_install' | 'awaiting_permission' | 'error'
      hasUpdate: false,
      remoteVersion: "",
      remoteCode: 0,
      title: "",
      summary: "",
      notes: [],
      apkUrl: "",
      sizeBytes: 0,
      sha256: "",
      percent: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      speedBps: 0,
      stage: "",
      error: "",
      lastCheckedAt: 0
    },
    lastWebTickNow: 0,
    statsSaveCounter: 0,

    // Multi-Source RF-Friendly Search, Pre-Listening & Verified Downloader + Video Extractor
    dl: {
      subMode: "online", // 'online' | 'video'
      platform: "all", // 'all' | 'ytmusic' | 'hitmotop' | 'bandcamp' | 'archive' | 'soundcloud' | 'direct'
      lastFetchMode: "all", // tracks whether state.dl.results came from 'all' or a single source
      query: "",
      suggestions: [],
      loading: false,
      initialized: false,
      results: [],
      sourceCounts: { hitmotop: 0, bandcamp: 0, archive: 0, ytmusic: 0, soundcloud: 0 },
      error: "",
      tasks: new Map(), // taskId -> task object
      directVerdict: null,
      batch: null,
      ymStatus: {
        hasToken: false,
        masked: "",
        mode: "smart_bridge",
        login: "",
        hasPlus: false,
        verifying: false
      },
      downloadedMap: loadJson(STORAGE_KEYS.DOWNLOADED_MAP, {}),
      preview: {
        item: null,
        playing: false,
        loading: false,
        posMs: 0,
        durMs: 0
      }
    },

    // Video-to-Audio Extractor Studio State (v1.9.13)
    ve: {
      inspecting: false,
      loaded: false,
      fileName: "",
      sizeBytes: 0,
      durationMs: 0,
      width: 0,
      height: 0,
      audioInfo: "",
      title: "",
      artist: "",
      album: "Из видео",
      frames: [], // [{ index, timeMs, timeLabel, dataUrl }]
      selectedSource: "frame", // 'frame' | 'custom_time' | 'gallery' | 'none'
      selectedFrameIdx: 0,
      scrubberMs: 0,
      loadingCustomFrame: false,
      rawFrameDataUrl: "",
      coverDataUrl: "",
      coverLabel: "Кадр из видео",
      extracting: false,
      progressPct: 0,
      progressStage: "",
      error: "",
      savedTrack: null,
      webFile: null
    }
  };

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEYS.PREFS, JSON.stringify(state.prefs));
    } catch (_) {}
  }

  function syncStudioDspToEngine() {
    engine.setStudioDsp({
      enabled: !!state.prefs.eqEnabled,
      bands: state.prefs.eqBands,
      preampDb: typeof state.prefs.preampDb === "number" ? state.prefs.preampDb : 0,
      bassBoost: typeof state.prefs.bassBoost === "number" ? state.prefs.bassBoost : 0,
      stereoWidth:
        typeof state.prefs.stereoWidth === "number" ? state.prefs.stereoWidth : 100,
      crossfeed:
        typeof state.prefs.crossfeed === "number" ? state.prefs.crossfeed : 0,
      limiterEnabled: state.prefs.limiterEnabled !== false
    });
  }

  function syncRustArenaIndex(tracks) {
    if (
      !window.SonoraAndroid ||
      typeof window.SonoraAndroid.loadRustSearchIndex !== "function"
    ) {
      return;
    }
    try {
      const list = Array.isArray(tracks) ? tracks : [];
      const lines = list
        .map(
          (t) =>
            `${(t.id || "").replace(/[\t\r\n]/g, "")}\t${(t.title || "").replace(
              /[\t\r\n]/g,
              " "
            )}\t${(t.artist || "").replace(/[\t\r\n]/g, " ")}\t${(
              t.album || ""
            ).replace(/[\t\r\n]/g, " ")}\t${(t.folder || "").replace(
              /[\t\r\n]/g,
              " "
            )}`
        )
        .join("\n");
      window.SonoraAndroid.loadRustSearchIndex(lines);
    } catch (_) {}
  }

  function saveUserTracks() {
    try {
      // Strip any accidental heavy inline data:image/ strings from userTracks
      // so localStorage never hits WebView's 5MB quota even with 1000+ tracks!
      const persistable = state.userTracks
        .filter((t) => !t.blobUrl && t.uri && !t.uri.startsWith("blob:"))
        .map((t) => {
          if (t.artUrl && t.artUrl.startsWith("data:image/")) {
            return Object.assign({}, t, { artUrl: "" });
          }
          return t;
        });
      localStorage.setItem(STORAGE_KEYS.USER_TRACKS, JSON.stringify(persistable));
    } catch (_) {}
  }

  function persistCoverDataUrl(dataUrl) {
    if (!dataUrl) return "";
    if (
      dataUrl.startsWith("data:image/") &&
      window.SonoraAndroid &&
      typeof window.SonoraAndroid.saveCustomCover === "function"
    ) {
      try {
        const savedUrl = window.SonoraAndroid.saveCustomCover(dataUrl);
        if (savedUrl && savedUrl.length > 0) {
          return savedUrl;
        }
      } catch (_) {}
    }
    return dataUrl;
  }

  const _embedMetadataCallbacks = new Map();
  let _embedMetadataSeq = 1;
  let _legacyCoverEmbedTimer = null;
  let _legacyCoverEmbedRunning = false;

  window.onAndroidEmbedMetadataResult = function (reqId, res) {
    const cb = _embedMetadataCallbacks.get(String(reqId || ""));
    if (cb) {
      _embedMetadataCallbacks.delete(String(reqId || ""));
      cb(res || { ok: false });
    }
  };

  function embedMetadataAndCoversIntoFilesNative(payload) {
    if (
      !window.SonoraAndroid ||
      typeof window.SonoraAndroid.embedTracksMetadataAndCover !== "function"
    ) {
      return Promise.resolve({ ok: false, unsupported: true });
    }
    return new Promise((resolve) => {
      const reqId = `emb_${Date.now()}_${_embedMetadataSeq++}`;
      const timer = setTimeout(() => {
        if (_embedMetadataCallbacks.has(reqId)) {
          _embedMetadataCallbacks.delete(reqId);
          resolve({ ok: false, timeout: true });
        }
      }, 45000);
      _embedMetadataCallbacks.set(reqId, (res) => {
        clearTimeout(timer);
        resolve(res || { ok: false });
      });
      try {
        window.SonoraAndroid.embedTracksMetadataAndCover(reqId, JSON.stringify(payload || {}));
      } catch (err) {
        clearTimeout(timer);
        _embedMetadataCallbacks.delete(reqId);
        resolve({ ok: false, error: String(err || "bridge_error") });
      }
    });
  }

  function applyEmbeddedTrackResultsToState(items) {
    if (!Array.isArray(items) || items.length === 0) return 0;
    let count = 0;
    for (const upd of items) {
      if (!upd || !upd.id) continue;
      const ut = (state.userTracks || []).find((u) => u && u.id === upd.id);
      if (ut) {
        if (upd.title) ut.title = upd.title;
        if (upd.artist) ut.artist = upd.artist;
        if (typeof upd.album === "string") ut.album = upd.album;
        if (upd.artUrl) ut.artUrl = upd.artUrl;
        if (typeof upd.sizeBytes === "number" && upd.sizeBytes > 0) {
          ut.sizeBytes = upd.sizeBytes;
        }
      }

      const curEdit = Object.assign({}, state.trackEdits[upd.id] || {});
      if (upd.title) curEdit.title = upd.title;
      if (upd.artist) curEdit.artist = upd.artist;
      if (typeof upd.album === "string" && upd.album.length > 0) {
        curEdit.album = upd.album;
      }
      if (upd.artUrl) {
        curEdit.artUrl = upd.artUrl;
      }
      state.trackEdits[upd.id] = curEdit;

      const merged = findTrackById(upd.id);
      const qt = engine.queue.find((q) => q && q.id === upd.id);
      if (qt && merged) {
        qt.title = merged.title;
        qt.artist = merged.artist;
        qt.album = merged.album;
        qt.artUrl = merged.artUrl;
      }
      count++;
    }
    if (count > 0) {
      saveUserTracks();
      saveTrackEdits();
      pruneOrphanCustomCovers();
    }
    return count;
  }

  function scheduleLegacyTrackCoversEmbedMigration(delayMs) {
    if (
      !window.SonoraAndroid ||
      typeof window.SonoraAndroid.embedTracksMetadataAndCover !== "function"
    ) {
      return;
    }
    if (_legacyCoverEmbedTimer) clearTimeout(_legacyCoverEmbedTimer);
    _legacyCoverEmbedTimer = setTimeout(async () => {
      _legacyCoverEmbedTimer = null;
      if (_legacyCoverEmbedRunning) return;
      const candidates = [];
      for (const ut of state.userTracks || []) {
        if (!ut || !ut.id || !ut.uri || ut.isBundled || state.deletedKeys.has(ut.id)) continue;
        const ov = state.trackEdits[ut.id];
        const candidateArt =
          ov && typeof ov.artUrl === "string" && ov.artUrl
            ? ov.artUrl
            : typeof ut.artUrl === "string"
            ? ut.artUrl
            : "";
        if (
          candidateArt &&
          (candidateArt.includes("/custom_art/") || candidateArt.startsWith("data:image/"))
        ) {
          const eff = findTrackById(ut.id) || ut;
          candidates.push({
            id: ut.id,
            uri: ut.uri,
            safUri: ut.safUri || "",
            albumId: typeof ut.albumId === "number" ? ut.albumId : -1,
            fileName: ut.fileName || "",
            title: eff.title || "",
            artist: eff.artist || "",
            album: eff.album || "",
            oldArtUrl: candidateArt,
            coverAction: "set",
            coverDataUrl: candidateArt
          });
          if (candidates.length >= 30) break;
        }
      }
      if (candidates.length === 0) return;
      _legacyCoverEmbedRunning = true;
      try {
        const res = await embedMetadataAndCoversIntoFilesNative({
          silent: true,
          coverAction: "set",
          tracks: candidates
        });
        if (res && res.ok && Array.isArray(res.items) && res.items.length > 0) {
          applyEmbeddedTrackResultsToState(res.items);
          renderedTrackKey = "";
          renderAll();
        }
      } catch (_) {
      } finally {
        _legacyCoverEmbedRunning = false;
      }
    }, Math.max(200, Number(delayMs) || 800));
  }

  function migrateInlineCoversToFiles() {
    if (!window.SonoraAndroid || typeof window.SonoraAndroid.saveCustomCover !== "function") {
      return;
    }
    // Only playlists store custom cover files in app storage; track covers are embedded inside audio files!
    let plChanged = false;
    for (const pl of state.playlists || []) {
      if (pl && typeof pl.artUrl === "string" && pl.artUrl.startsWith("data:image/")) {
        const url = persistCoverDataUrl(pl.artUrl);
        if (url && !url.startsWith("data:image/")) {
          pl.artUrl = url;
          plChanged = true;
        }
      }
    }
    if (plChanged) savePlaylists();
    scheduleLegacyTrackCoversEmbedMigration(1200);
  }

  function extractCustomCoverFileName(url) {
    if (!url || typeof url !== "string") return "";
    const idx = url.indexOf("/custom_art/");
    if (idx < 0) return "";
    let name = url.slice(idx + "/custom_art/".length);
    const q = name.indexOf("?");
    if (q >= 0) name = name.slice(0, q);
    return name.trim();
  }

  function pruneOrphanCustomCovers() {
    if (
      !window.SonoraAndroid ||
      typeof window.SonoraAndroid.pruneUnreferencedCovers !== "function"
    ) {
      return 0;
    }
    try {
      let editsUpdated = false;
      for (const tid of Object.keys(state.trackEdits || {})) {
        if (state.deletedKeys.has(tid)) {
          delete state.trackEdits[tid];
          editsUpdated = true;
        }
      }
      if (editsUpdated) {
        saveTrackEdits();
      }

      // Preserve ALL custom cover files still referenced by active tracks, track edits, or playlists
      const activeNames = new Set();
      for (const [tid, ov] of Object.entries(state.trackEdits || {})) {
        if (state.deletedKeys.has(tid) || !ov) continue;
        const fn = extractCustomCoverFileName(ov.artUrl);
        if (fn) activeNames.add(fn);
      }
      for (const tr of state.userTracks || []) {
        if (!tr || state.deletedKeys.has(tr.id)) continue;
        const fn = extractCustomCoverFileName(tr.artUrl);
        if (fn) activeNames.add(fn);
      }
      for (const pl of state.playlists || []) {
        if (!pl) continue;
        const fn = extractCustomCoverFileName(pl.artUrl);
        if (fn) activeNames.add(fn);
      }
      for (const uwp of state.customWallpapers || []) {
        if (!uwp || !uwp.url) continue;
        const fn = extractCustomCoverFileName(uwp.url);
        if (fn) activeNames.add(fn);
      }
      if (state.prefs && state.prefs.customTheme && state.prefs.customTheme.wallpaper) {
        const fn = extractCustomCoverFileName(state.prefs.customTheme.wallpaper);
        if (fn) activeNames.add(fn);
      }
      for (const pr of state.customThemePresets || []) {
        if (!pr || !pr.wallpaper) continue;
        const fn = extractCustomCoverFileName(pr.wallpaper);
        if (fn) activeNames.add(fn);
      }

      return Number(
        window.SonoraAndroid.pruneUnreferencedCovers(
          JSON.stringify(Array.from(activeNames))
        )
      ) || 0;
    } catch (_) {
      return 0;
    }
  }

  function saveCustomWallpapersList() {
    try {
      localStorage.setItem(
        STORAGE_KEYS.CUSTOM_WALLPAPERS,
        JSON.stringify(state.customWallpapers || [])
      );
    } catch (_) {}
  }

  function saveCustomThemePresets() {
    try {
      localStorage.setItem(
        STORAGE_KEYS.CUSTOM_THEME_PRESETS,
        JSON.stringify(state.customThemePresets || [])
      );
    } catch (_) {}
  }

  function buildWidgetBgCssStyle(themeObj, wOpacityPct) {
    const op = (Math.max(20, Math.min(100, Number(wOpacityPct) || 88)) / 100).toFixed(2);
    if (!themeObj || !themeObj.wallpaper) {
      const b1 = (themeObj && themeObj.bg) || "#0B0D17";
      const b2 = (themeObj && themeObj.bgCard) || "#191E34";
      return `background: linear-gradient(135deg, ${b1}, ${b2}); opacity: ${op};`;
    }
    const dim = typeof themeObj.dimPct === "number" ? themeObj.dimPct : 32;
    let veil;
    if (themeObj.isLight) {
      const a1 = Math.max(0.30, Math.min(0.88, 0.36 + (dim / 100) * 0.62)).toFixed(2);
      const a2 = Math.max(0.32, Math.min(0.90, 0.40 + (dim / 100) * 0.62)).toFixed(2);
      veil = `linear-gradient(120deg, rgba(255,255,255,${a1}), rgba(244,248,255,${a2}))`;
    } else if (themeObj.id === "sunny_beach") {
      veil = "linear-gradient(120deg, rgba(8,36,58,0.58), rgba(12,46,68,0.54))";
    } else if (themeObj.id === "aurora_peaks") {
      veil = "linear-gradient(120deg, rgba(6,14,34,0.56), rgba(16,12,42,0.52))";
    } else if (themeObj.id === "green_room") {
      veil = "linear-gradient(120deg, rgba(10,32,26,0.54), rgba(16,42,34,0.50))";
    } else if (themeObj.id === "custom_user") {
      const a1 = Math.max(0.18, Math.min(0.85, 0.22 + (dim / 100) * 0.72)).toFixed(2);
      const a2 = Math.max(0.24, Math.min(0.88, 0.28 + (dim / 100) * 0.72)).toFixed(2);
      veil = `linear-gradient(120deg, rgba(8,10,22,${a1}), rgba(18,16,38,${a2}))`;
    } else {
      veil = "linear-gradient(120deg, rgba(9,3,22,0.64), rgba(24,10,50,0.58))";
    }
    const pos =
      themeObj.id === "sunny_beach"
        ? "center 52%"
        : themeObj.id === "scarlet_forest"
        ? "center 44%"
        : "center 48%";
    return `background: ${veil}, url('${escapeHtml(
      themeObj.wallpaper
    )}') ${pos} / cover no-repeat; opacity: ${op};`;
  }

  function openWallpapersIdb() {
    return new Promise((resolve) => {
      if (typeof indexedDB === "undefined") {
        resolve(null);
        return;
      }
      try {
        const req = indexedDB.open("sonora_wallpapers_idb", 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains("wallpapers")) {
            db.createObjectStore("wallpapers", { keyPath: "id" });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function idbPutUserWallpaper(id, dataUrl) {
    const db = await openWallpapersIdb();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("wallpapers", "readwrite");
        tx.objectStore("wallpapers").put({ id, dataUrl });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  }

  async function idbDeleteUserWallpaper(id) {
    const db = await openWallpapersIdb();
    if (!db) return;
    try {
      const tx = db.transaction("wallpapers", "readwrite");
      tx.objectStore("wallpapers").delete(id);
    } catch (_) {}
  }

  async function hydrateCustomWallpapersFromIdb() {
    const db = await openWallpapersIdb();
    if (!db) return;
    try {
      const tx = db.transaction("wallpapers", "readonly");
      const req = tx.objectStore("wallpapers").getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        let changed = false;
        let migratedRefs = false;
        const canNativeSave =
          window.SonoraAndroid &&
          typeof window.SonoraAndroid.saveCustomCover === "function";

        for (const r of rows) {
          if (r && r.id && r.dataUrl) {
            window.SonoraThemeManager.userWpMemCache.set(r.id, r.dataUrl);
            changed = true;
            if (canNativeSave) {
              const idbRef = `idb:${r.id}`;
              const nativeUrl = window.SonoraAndroid.saveCustomCover(r.dataUrl) || "";
              if (nativeUrl) {
                for (const uwp of state.customWallpapers || []) {
                  if (uwp && uwp.url === idbRef) {
                    uwp.url = nativeUrl;
                    migratedRefs = true;
                  }
                }
                for (const pr of state.customThemePresets || []) {
                  if (pr && pr.wallpaper === idbRef) {
                    pr.wallpaper = nativeUrl;
                    migratedRefs = true;
                  }
                }
                if (
                  state.prefs &&
                  state.prefs.customTheme &&
                  state.prefs.customTheme.wallpaper === idbRef
                ) {
                  state.prefs.customTheme.wallpaper = nativeUrl;
                  migratedRefs = true;
                }
                idbDeleteUserWallpaper(r.id);
              }
            }
          }
        }
        if (migratedRefs) {
          saveCustomWallpapersList();
          saveCustomThemePresets();
          savePrefs();
        }
        if (changed && state.prefs.themeId === "custom_user") {
          window.SonoraThemeManager.apply(state.prefs);
          if (state.activeTab === "settings") renderSettingsTab();
        }
      };
    } catch (_) {}
  }

  function extractVibrantPaletteFromCanvas(canvas, wantCount = 4) {
    const fallback = ["#38BDF8", "#F59E0B", "#8B5CF6", "#EC4899"];
    try {
      const sw = 48;
      const sh = 48;
      const tmp = document.createElement("canvas");
      tmp.width = sw;
      tmp.height = sh;
      const ctx = tmp.getContext("2d");
      ctx.drawImage(canvas, 0, 0, sw, sh);
      const data = ctx.getImageData(0, 0, sw, sh).data;
      const buckets = new Map();

      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const a = data[i + 3];
        if (a < 180) continue;
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const lum = (max + min) / 510;
        const sat = max === 0 ? 0 : (max - min) / max;
        if (lum < 0.12 || lum > 0.93 || sat < 0.18) continue;
        const qr = Math.round(r / 32) * 32;
        const qg = Math.round(g / 32) * 32;
        const qb = Math.round(b / 32) * 32;
        const key = `${qr},${qg},${qb}`;
        const cur = buckets.get(key) || { count: 0, rSum: 0, gSum: 0, bSum: 0, satSum: 0 };
        const weight = 1 + sat * 2.2;
        cur.count += weight;
        cur.rSum += r * weight;
        cur.gSum += g * weight;
        cur.bSum += b * weight;
        cur.satSum += sat;
        buckets.set(key, cur);
      }

      const ranked = Array.from(buckets.values()).sort((a, b) => b.count - a.count);
      const picked = [];
      for (const item of ranked) {
        const mr = Math.round(item.rSum / item.count);
        const mg = Math.round(item.gSum / item.count);
        const mb = Math.round(item.bSum / item.count);
        // Boost saturation + lift brightness so every picked accent is vibrant & readable on dark cards
        const avg = (mr + mg + mb) / 3;
        let br = Math.max(24, Math.min(255, Math.round(avg + (mr - avg) * 1.45)));
        let bg = Math.max(24, Math.min(255, Math.round(avg + (mg - avg) * 1.45)));
        let bb = Math.max(24, Math.min(255, Math.round(avg + (mb - avg) * 1.45)));
        const curPeak = Math.max(br, bg, bb, 1);
        if (curPeak < 210) {
          const lift = 210 / curPeak;
          br = Math.min(255, Math.round(br * lift + 18));
          bg = Math.min(255, Math.round(bg * lift + 18));
          bb = Math.min(255, Math.round(bb * lift + 18));
        }
        const percLum = (0.299 * br + 0.587 * bg + 0.114 * bb) / 255;
        if (percLum < 0.48) {
          const add = Math.round((0.52 - percLum) * 200);
          br = Math.min(255, br + add);
          bg = Math.min(255, bg + add);
          bb = Math.min(255, bb + add);
        }
        const tooClose = picked.some((p) => {
          const dist = Math.hypot(p.r - br, p.g - bg, p.b - bb);
          return dist < 64;
        });
        if (!tooClose) {
          picked.push({
            r: br,
            g: bg,
            b: bb,
            vib: Math.max(br, bg, bb) - Math.min(br, bg, bb),
            hex: window.SonoraThemeManager.rgbToHex(br, bg, bb)
          });
        }
        if (picked.length >= wantCount) break;
      }

      picked.sort((a, b) => b.vib - a.vib);
      const out = picked.map((p) => p.hex);
      for (let i = 0; out.length < wantCount; i++) {
        out.push(fallback[i % fallback.length]);
      }
      return out.slice(0, wantCount);
    } catch (_) {
      return fallback.slice(0, wantCount);
    }
  }

  function extractVibrantPaletteFromUrl(imgUrl) {
    return new Promise((resolve) => {
      if (!imgUrl) {
        resolve(null);
        return;
      }
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = Math.min(240, img.naturalWidth || 240);
        c.height = Math.min(240, img.naturalHeight || 240);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        resolve(extractVibrantPaletteFromCanvas(c, 4));
      };
      img.onerror = () => resolve(null);
      img.src = window.SonoraThemeManager.resolveWallpaperRef(imgUrl);
    });
  }

  async function importUserThemeWallpaperFile(file) {
    if (!file) return;
    const reader = new FileReader();
    const rawDataUrl = await new Promise((resolve) => {
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => resolve("");
      reader.readAsDataURL(file);
    });
    if (!rawDataUrl) {
      showToast(isAppEnglish() ? "Failed to read image" : "Не удалось прочитать изображение");
      return;
    }

    const img = await new Promise((resolve) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = rawDataUrl;
    });
    if (!img) {
      showToast(isAppEnglish() ? "Unsupported image format" : "Неподдерживаемый формат картинки");
      return;
    }

    const maxW = 1080;
    const maxH = 1920;
    const scale = Math.min(1, maxW / (img.naturalWidth || 1), maxH / (img.naturalHeight || 1));
    const tw = Math.max(1, Math.round((img.naturalWidth || 720) * scale));
    const th = Math.max(1, Math.round((img.naturalHeight || 1280) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, tw, th);

    const jpegDataUrl = canvas.toDataURL("image/jpeg", 0.86);
    const autoColors = extractVibrantPaletteFromCanvas(canvas, 4);
    const wpId = "uwp_" + Date.now() + "_" + Math.floor(Math.random() * 900 + 100);

    let storedUrl = "";
    if (
      window.SonoraAndroid &&
      typeof window.SonoraAndroid.saveCustomCover === "function"
    ) {
      storedUrl = window.SonoraAndroid.saveCustomCover(jpegDataUrl) || "";
    }
    if (!storedUrl) {
      window.SonoraThemeManager.userWpMemCache.set(wpId, jpegDataUrl);
      const savedIdb = await idbPutUserWallpaper(wpId, jpegDataUrl);
      storedUrl = savedIdb ? `idb:${wpId}` : jpegDataUrl;
    }

    const cleanName =
      String(file.name || "")
        .replace(/\.[^.]+$/, "")
        .trim()
        .slice(0, 26) || (isAppEnglish() ? "My Photo" : "Моё фото");

    if (!Array.isArray(state.customWallpapers)) state.customWallpapers = [];
    state.customWallpapers.unshift({
      id: wpId,
      name: cleanName,
      url: storedUrl,
      colors: autoColors,
      addedAt: Date.now()
    });
    saveCustomWallpapersList();

    const cfg = window.SonoraThemeManager.normalizeCustomThemeConfig(
      state.prefs.customTheme
    );
    cfg.wallpaper = storedUrl;
    state.prefs.customTheme = cfg;
    state.prefs.themeId = "custom_user";
    state.themeFolderTab = "custom";
    savePrefs();
    window.SonoraThemeManager.apply(state.prefs);
    renderSettingsTab();
    showToast(
      isAppEnglish()
        ? `✓ Wallpaper "${cleanName}" saved to Custom Theme`
        : `✓ Фон «${cleanName}» установлен и сохранён в галерее`
    );
  }

  hydrateCustomWallpapersFromIdb();

  function saveTrackEdits() {
    try {
      localStorage.setItem(STORAGE_KEYS.TRACK_EDITS, JSON.stringify(state.trackEdits));
    } catch (err) {
      showToast("Память кэша заполнена — освободите место");
    }
  }

  function saveDeletedKeys() {
    try {
      localStorage.setItem(
        STORAGE_KEYS.DELETED_KEYS,
        JSON.stringify(Array.from(state.deletedKeys))
      );
    } catch (_) {}
  }

  function saveFavorites() {
    try {
      localStorage.setItem(
        STORAGE_KEYS.FAVORITES,
        JSON.stringify(Array.from(state.favorites))
      );
    } catch (_) {}
    syncNativeWidgetFavorites();
  }

  function syncNativeWidgetFavorites() {
    if (window.SonoraAndroid && window.SonoraAndroid.syncWidgetFavorites) {
      try {
        window.SonoraAndroid.syncWidgetFavorites(
          JSON.stringify(Array.from(state.favorites))
        );
      } catch (_) {}
    }
  }

  function drainPendingWidgetFavorites() {
    if (!window.SonoraAndroid || !window.SonoraAndroid.drainWidgetFavoriteChanges) {
      return false;
    }
    try {
      const raw = window.SonoraAndroid.drainWidgetFavoriteChanges();
      if (!raw || raw === "{}") return false;
      const ops = JSON.parse(raw);
      let changed = false;
      for (const [id, isFav] of Object.entries(ops)) {
        if (!id) continue;
        if (isFav) {
          if (!state.favorites.has(id)) {
            state.favorites.add(id);
            changed = true;
          }
        } else if (state.favorites.has(id)) {
          state.favorites.delete(id);
          changed = true;
        }
      }
      if (changed) {
        saveFavorites();
      }
      return changed;
    } catch (_) {
      return false;
    }
  }

  function savePlaylists() {
    try {
      localStorage.setItem(STORAGE_KEYS.PLAYLISTS, JSON.stringify(state.playlists));
    } catch (_) {}
  }

  function savePlayStats() {
    try {
      localStorage.setItem(STORAGE_KEYS.PLAY_COUNTS, JSON.stringify(state.playCounts));
      localStorage.setItem(
        STORAGE_KEYS.LISTEN_TIME_MS,
        JSON.stringify(state.listenTimeMs)
      );
    } catch (_) {}
  }

  function saveSavedQueues() {
    try {
      localStorage.setItem(
        STORAGE_KEYS.SAVED_QUEUES,
        JSON.stringify(state.savedQueues.slice(0, 40))
      );
    } catch (_) {}
  }

  function syncActiveQueueToSavedList() {
    if (!state.activeQueueId || engine.queue.length === 0) return;
    const qEntry = state.savedQueues.find((q) => q.id === state.activeQueueId);
    if (!qEntry) return;
    const snap = engine.getSnapshot();
    qEntry.trackIds = engine.queue.map((t) => t.id);
    qEntry.currentTrackId = snap.track ? snap.track.id : qEntry.currentTrackId || "";
    if (snap.positionMs > 0) {
      qEntry.positionMs = snap.positionMs;
    }
    qEntry.isShuffled = !!state.isQueueShuffled;
    qEntry.preShuffleIds = Array.isArray(state.preShuffleQueueIds)
      ? state.preShuffleQueueIds.slice()
      : [];
    qEntry.updatedAt = Date.now();
    saveSavedQueues();
  }

  let lastQueueSessionSaveMs = 0;

  function saveQueueSession(lightweightPositionOnly = false) {
    try {
      if (!lightweightPositionOnly) {
        syncActiveQueueToSavedList();
      }
      const snap = engine.getSnapshot();
      const posMs = Math.max(0, Math.round(snap.positionMs || 0));
      const durMs = Math.max(0, Math.round(snap.durationMs || 0));
      const payload = {
        activeQueueId: state.activeQueueId || "",
        queueIds: engine.queue.map((t) => t.id),
        currentTrackId: snap.track ? snap.track.id : "",
        positionMs: posMs,
        durationMs: durMs,
        savedAt: Date.now(),
        queueSourceFolder: state.queueSourceFolder || "",
        isQueueShuffled: !!state.isQueueShuffled,
        preShuffleQueueIds: Array.isArray(state.preShuffleQueueIds)
          ? state.preShuffleQueueIds
          : []
      };
      localStorage.setItem(STORAGE_KEYS.QUEUE_SESSION, JSON.stringify(payload));
      lastQueueSessionSaveMs = Date.now();
    } catch (_) {}
  }

  window.onAndroidAppBackground = function () {
    saveQueueSession(true);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) saveQueueSession(true);
  });
  window.addEventListener("pagehide", () => saveQueueSession(true));
  window.addEventListener("beforeunload", () => saveQueueSession(true));

  function saveLyrics() {
    try {
      localStorage.setItem(STORAGE_KEYS.LYRICS, JSON.stringify(state.lyricsMap));
    } catch (_) {}
  }

  // ==================== SYNCED LYRICS, DURATION AUTO-FIT & MULTI-SOURCE SEARCH ENGINE ====================

  const checkedEmbeddedLyricsUris = new Set();

  function hasLrcTimestamps(text) {
    if (!text || typeof text !== "string") return false;
    return /\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/.test(text);
  }

  function formatLrcTag(ms) {
    const clamped = Math.max(0, Math.round(ms || 0));
    const totalCs = Math.round(clamped / 10);
    const mins = Math.floor(totalCs / 6000);
    const secs = Math.floor((totalCs % 6000) / 100);
    const cs = totalCs % 100;
    return `[${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(
      cs
    ).padStart(2, "0")}]`;
  }

  function stripLrcTimestamps(raw) {
    if (!raw || typeof raw !== "string") return "";
    return raw
      .replace(/\r\n/g, "\n")
      .split("\n")
      .filter((l) => !/^\[(?:ti|ar|al|by|offset|length|re|ve):.*\]$/i.test(l.trim()))
      .map((l) => l.replace(/\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/g, "").trim())
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function getTrackDurationMs(track) {
    if (!track) return 180000;
    if (track.durationMs && track.durationMs > 1000) return track.durationMs;
    if (track.duration && track.duration > 1000) return track.duration;
    const snap = engine.getSnapshot();
    if (snap && snap.track && snap.track.id === track.id && snap.durationMs > 1000) {
      return snap.durationMs;
    }
    return 180000;
  }

  function normalizeLyricsSig(track) {
    if (!track) return "";
    const a = String(track.artist || "")
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
    const t = String(track.title || "")
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
    if (!t) return "";
    return `sig::${a}::${t}`;
  }

  function normalizeLyricsEntryObj(val, fallbackSource) {
    if (!val) return null;
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (!trimmed) return null;
      return {
        raw: trimmed,
        mode: hasLrcTimestamps(trimmed) ? "lrc" : "auto",
        offsetMs: 0,
        vocalStartMs: null,
        source: fallbackSource || ""
      };
    }
    if (typeof val === "object" && typeof val.raw === "string") {
      const trimmed = val.raw.trim();
      if (!trimmed) return null;
      const detectedLrc = hasLrcTimestamps(trimmed);
      let mode = val.mode || (detectedLrc ? "lrc" : "auto");
      if (mode === "lrc" && !detectedLrc) mode = "auto";
      return {
        raw: trimmed,
        mode,
        offsetMs: Number.isFinite(val.offsetMs) ? Number(val.offsetMs) : 0,
        vocalStartMs:
          Number.isFinite(val.vocalStartMs) && Number(val.vocalStartMs) >= 0
            ? Number(val.vocalStartMs)
            : null,
        source: val.source || fallbackSource || ""
      };
    }
    return null;
  }

  function getTrackLyricsEntry(track) {
    if (!track) return null;
    if (state.lyricsMap[track.id] !== undefined) {
      if (state.lyricsMap[track.id] === "" || state.lyricsMap[track.id] === null) {
        return null;
      }
      return normalizeLyricsEntryObj(state.lyricsMap[track.id], "");
    }
    if (track.uri && state.lyricsMap[`uri::${track.uri}`]) {
      return normalizeLyricsEntryObj(state.lyricsMap[`uri::${track.uri}`], "");
    }
    const sig = normalizeLyricsSig(track);
    if (sig && state.lyricsMap[sig]) {
      return normalizeLyricsEntryObj(state.lyricsMap[sig], "");
    }
    if (track.lyrics && String(track.lyrics).trim()) {
      return normalizeLyricsEntryObj(track.lyrics, track.lyricsSource || "Теги файла");
    }
    if (
      window.SonoraAndroid &&
      window.SonoraAndroid.readEmbeddedTrackLyrics &&
      track.uri &&
      !track.uri.startsWith("asset:///") &&
      !checkedEmbeddedLyricsUris.has(track.uri)
    ) {
      checkedEmbeddedLyricsUris.add(track.uri);
      try {
        const emb = window.SonoraAndroid.readEmbeddedTrackLyrics(track.uri);
        if (emb && String(emb).trim()) {
          const entry = normalizeLyricsEntryObj(String(emb).trim(), "Теги файла");
          if (entry) {
            state.lyricsMap[track.id] = entry;
            if (sig) state.lyricsMap[sig] = entry;
            saveLyrics();
            return entry;
          }
        }
      } catch (_) {}
    }
    return null;
  }

  function setTrackLyricsEntry(track, data) {
    if (!track) return;
    const sig = normalizeLyricsSig(track);
    if (!data || (typeof data === "object" && !String(data.raw || "").trim()) || data === "") {
      state.lyricsMap[track.id] = "";
      if (track.uri) delete state.lyricsMap[`uri::${track.uri}`];
      if (sig) delete state.lyricsMap[sig];
      saveLyrics();
      renderedKaraokeKey = "";
      return;
    }
    const norm = normalizeLyricsEntryObj(data, data.source || "");
    if (!norm) return;
    state.lyricsMap[track.id] = norm;
    if (track.uri && !track.uri.startsWith("blob:")) {
      state.lyricsMap[`uri::${track.uri}`] = norm;
    }
    if (sig) {
      state.lyricsMap[sig] = norm;
    }
    saveLyrics();
    renderedKaraokeKey = "";
  }

  function parseLrcRawLines(rawText, extraOffsetMs = 0) {
    const lines = String(rawText || "").replace(/\r\n/g, "\n").split("\n");
    let tagOffsetMs = 0;
    const out = [];
    const tagRe = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      const offMatch = trimmed.match(/^\[offset:\s*([+-]?\d+)\s*\]$/i);
      if (offMatch) {
        tagOffsetMs = parseInt(offMatch[1], 10) || 0;
        continue;
      }
      if (/^\[(?:ti|ar|al|by|length|re|ve):.*\]$/i.test(trimmed)) continue;

      const stamps = [];
      let m;
      tagRe.lastIndex = 0;
      while ((m = tagRe.exec(trimmed)) !== null) {
        const mins = parseInt(m[1], 10) || 0;
        const secs = parseInt(m[2], 10) || 0;
        let msPart = 0;
        if (m[3] !== undefined) {
          const frac = m[3];
          msPart =
            frac.length === 1
              ? parseInt(frac, 10) * 100
              : frac.length === 2
              ? parseInt(frac, 10) * 10
              : parseInt(frac.slice(0, 3), 10);
        }
        stamps.push(mins * 60000 + secs * 1000 + msPart);
      }
      if (stamps.length === 0) continue;
      const lyricText = trimmed.replace(tagRe, "").trim() || "♪";
      for (const st of stamps) {
        out.push({
          timeMs: Math.max(0, st - tagOffsetMs + extraOffsetMs),
          text: lyricText
        });
      }
    }
    out.sort((a, b) => a.timeMs - b.timeMs);
    return out;
  }

  function countLineSyllables(text) {
    const clean = String(text || "")
      .toLowerCase()
      .replace(/\([^)]*\)/g, " ")
      .replace(/[^a-zа-яё\u4e00-\u9fff0-9\s]/gi, " ")
      .trim();
    if (!clean) return 3;
    const vowels = clean.match(/[аеёиоуыэюяaeiouy]+/gi);
    const cjk = clean.match(/[\u4e00-\u9fff]/g);
    const vCount = (vowels ? vowels.length : 0) + (cjk ? cjk.length : 0);
    if (vCount > 0) return Math.max(2, Math.min(26, vCount));
    return Math.max(2, Math.min(22, Math.round(clean.length / 3.1)));
  }

  function isLyricsSectionTagOnly(line) {
    const t = String(line || "").trim();
    if (!t) return false;
    if (/^\[(?:ti|ar|al|by|offset|length|re|ve):.*\]$/i.test(t)) return true;
    return /^(?:\[|\()?\s*(?:verse|chorus|pre-?chorus|post-?chorus|bridge|hook|refrain|intro|outro|instrumental|solo|interlude|break|beat\s*drop|куплет|припев|предприпев|бридж|рефрен|вступление|интро|аутро|концовка|кода|проигрыш|соло|инструментал|музыка)(?:\s*[\d#№xхIVX+-]+)?\s*(?:\]|\)|:)?$/i.test(
      t
    );
  }

  function computeAutoDistributedLines(
    plainRaw,
    durationMs,
    extraOffsetMs = 0,
    vocalStartMs = null
  ) {
    const rawLines = String(plainRaw || "").replace(/\r\n/g, "\n").split("\n");
    const items = [];
    let pendingGapKind = "none";
    let hasExplicitIntroTag = false;

    for (const rl of rawLines) {
      const t = rl.replace(/\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/g, "").trim();
      if (!t) {
        if (items.length > 0 && pendingGapKind === "none") {
          pendingGapKind = "stanza";
        }
        continue;
      }
      if (/^\[(?:ti|ar|al|by|offset|length|re|ve):.*\]$/i.test(t)) continue;

      if (isLyricsSectionTagOnly(t)) {
        if (/intro|вступление|интро/i.test(t) && items.length === 0) {
          hasExplicitIntroTag = true;
        } else if (
          /instrumental|solo|interlude|break|проигрыш|соло|инструментал|музыка/i.test(t)
        ) {
          if (items.length > 0) pendingGapKind = "instrumental";
          else hasExplicitIntroTag = true;
        } else if (items.length > 0 && pendingGapKind !== "instrumental") {
          pendingGapKind = "stanza";
        }
        continue;
      }

      if (/^(?:作词|作曲|编曲|制作人|混音|母带)\s*[:：]/.test(t)) continue;

      const syllables = countLineSyllables(t);
      const midPause = (t.match(/[,;—–…!?]/g) || []).length;
      const naturalMs = Math.max(
        1850,
        Math.min(5100, Math.round(880 + syllables * 245 + Math.min(2, midPause) * 210))
      );

      items.push({
        text: t,
        gapKind: items.length > 0 ? pendingGapKind : "none",
        naturalMs
      });
      pendingGapKind = "none";
    }

    if (items.length === 0) return [];

    const explicitStanzas = items.filter((it) => it.gapKind !== "none").length;
    if (explicitStanzas === 0 && items.length >= 8) {
      for (let i = 4; i < items.length; i += 4) {
        items[i].gapKind = "stanza";
      }
    }

    const effDur = durationMs > 4000 ? durationMs : 180000;
    const sumNaturalSungMs = items.reduce((s, it) => s + it.naturalMs, 0);

    let introMs;
    if (Number.isFinite(vocalStartMs) && vocalStartMs >= 0) {
      introMs = Math.min(Math.max(0, Math.round(vocalStartMs)), Math.max(0, effDur - 4000));
    } else {
      const estSurplus = Math.max(0, effDur - sumNaturalSungMs);
      if (estSurplus <= 6000) {
        introMs = Math.min(4200, Math.max(1200, Math.round(effDur * 0.032)));
      } else {
        const baseIntro = Math.round(Math.min(effDur * 0.078, estSurplus * 0.22));
        introMs = Math.min(
          18500,
          Math.max(hasExplicitIntroTag ? 7500 : 3600, baseIntro + (hasExplicitIntroTag ? 2800 : 0))
        );
      }
    }

    const outroReserveMs = Math.min(
      20000,
      Math.max(3200, Math.round(effDur * 0.075))
    );
    const availSpanMs = Math.max(3500, effDur - introMs - outroReserveMs);

    const gapUnits = items.map((it, idx) => {
      if (idx === 0) return 0;
      if (it.gapKind === "instrumental") return 3.4;
      if (it.gapKind === "stanza") return 1.0;
      return 0;
    });
    const totalGapUnits = gapUnits.reduce((a, b) => a + b, 0);

    let lineScale = 1.0;
    let msPerGapUnit = 1800;

    if (sumNaturalSungMs >= availSpanMs) {
      const tightBreathsMs = totalGapUnits * 450;
      lineScale = Math.max(0.45, (availSpanMs - tightBreathsMs) / Math.max(1, sumNaturalSungMs));
      msPerGapUnit = 450;
    } else {
      const gentleScale = Math.min(1.22, 1.0 + (availSpanMs - sumNaturalSungMs) / Math.max(1, effDur * 2.2));
      lineScale = gentleScale;
      const leftoverForBreaks = Math.max(0, availSpanMs - sumNaturalSungMs * lineScale);
      if (totalGapUnits > 0) {
        msPerGapUnit = Math.min(5400, Math.max(1350, leftoverForBreaks / totalGapUnits));
      }
    }

    let cursorMs = introMs;
    return items.map((it, idx) => {
      cursorMs += Math.round(gapUnits[idx] * msPerGapUnit);
      const stampMs = Math.max(0, Math.round(cursorMs + extraOffsetMs));
      cursorMs += Math.round(it.naturalMs * lineScale);
      return {
        index: idx,
        timeMs: stampMs,
        text: it.text
      };
    });
  }

  function parseAndSyncLyrics(entry, durationMs) {
    if (!entry || !entry.raw || !entry.raw.trim()) {
      return { hasText: false, isSynced: false, syncType: "none", lines: [], source: "", offsetMs: 0 };
    }
    const offsetMs = entry.offsetMs || 0;
    const vocalStartMs =
      Number.isFinite(entry.vocalStartMs) && entry.vocalStartMs >= 0
        ? entry.vocalStartMs
        : null;
    const hasTags = hasLrcTimestamps(entry.raw);

    if (entry.mode === "plain") {
      const plain = stripLrcTimestamps(entry.raw);
      const staticLines = plain
        .split("\n")
        .map((s) => s.trim())
        .filter((s) => Boolean(s) && !isLyricsSectionTagOnly(s))
        .map((text, index) => ({ index, text, timeMs: -1 }));
      return {
        hasText: staticLines.length > 0,
        isSynced: false,
        syncType: "plain",
        lines: staticLines,
        source: entry.source || "",
        offsetMs
      };
    }

    if (hasTags) {
      const parsed = parseLrcRawLines(entry.raw, offsetMs)
        .filter((it) => !isLyricsSectionTagOnly(it.text))
        .map((it, index) => ({
          index,
          text: it.text,
          timeMs: it.timeMs
        }));
      if (parsed.length > 0) {
        return {
          hasText: true,
          isSynced: true,
          syncType: "lrc",
          lines: parsed,
          source: entry.source || "",
          offsetMs
        };
      }
    }

    const autoLines = computeAutoDistributedLines(
      entry.raw,
      durationMs,
      offsetMs,
      vocalStartMs
    );
    return {
      hasText: autoLines.length > 0,
      isSynced: autoLines.length > 0,
      syncType: "auto",
      lines: autoLines,
      source: entry.source || "",
      offsetMs
    };
  }

  /**
   * Builds explicit [mm:ss.xx] LRC fitted to `durationMs`:
   * - If `rawText` already has [mm:ss] timestamps, gently fits vocal span only if overflowing or mismatched edit.
   * - If `rawText` is plain text, uses musical syllable-cadence phrasing (`computeAutoDistributedLines`).
   */
  function buildFittedLrcForDuration(rawText, durationMs, vocalStartMs = null) {
    const effDur = durationMs > 4000 ? durationMs : 180000;
    if (hasLrcTimestamps(rawText)) {
      const existing = parseLrcRawLines(rawText, 0).filter(
        (it) => !isLyricsSectionTagOnly(it.text)
      );
      if (existing.length >= 2) {
        const firstMs = existing[0].timeMs;
        const lastMs = existing[existing.length - 1].timeMs;
        const maxSafeEndMs = Math.max(3000, effDur - 3500);
        if (lastMs > 1000) {
          let ratio = 1.0;
          if (lastMs > maxSafeEndMs) {
            ratio = maxSafeEndMs / lastMs;
          } else if (lastMs < effDur * 0.52) {
            const targetEnd = Math.max(3000, effDur - Math.min(12000, Math.round(effDur * 0.08)));
            ratio = Math.min(1.32, targetEnd / lastMs);
          } else {
            const targetEnd = Math.max(3000, effDur - Math.min(11000, Math.round(effDur * 0.075)));
            ratio = Math.max(0.9, Math.min(1.12, targetEnd / lastMs));
          }
          const anchorStart =
            Number.isFinite(vocalStartMs) && vocalStartMs >= 0
              ? vocalStartMs
              : Math.round(firstMs * ratio);
          const spanOrig = Math.max(1, lastMs - firstMs);
          const spanNew = Math.max(1000, Math.round(lastMs * ratio) - anchorStart);
          return existing
            .map((it) => {
              const tMs = Math.max(
                0,
                Math.round(anchorStart + ((it.timeMs - firstMs) / spanOrig) * spanNew)
              );
              return `${formatLrcTag(tMs)} ${it.text}`;
            })
            .join("\n");
        }
      }
    }
    const autoLines = computeAutoDistributedLines(rawText, effDur, 0, vocalStartMs);
    return autoLines.map((it) => `${formatLrcTag(it.timeMs)} ${it.text}`).join("\n");
  }

  function requestOnlineLyricsSearch(track, customQuery) {
    return new Promise((resolve) => {
      const title = (track && track.title) || "";
      const artist = (track && track.artist) || "";
      const album = (track && track.album) || "";
      const durationMs = getTrackDurationMs(track);
      const q = typeof customQuery === "string" ? customQuery.trim() : "";

      if (window.SonoraAndroid && window.SonoraAndroid.searchOnlineLyrics) {
        const reqId = `lyr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const timer = setTimeout(() => {
          if (pendingOnlineCallbacks.has(reqId)) {
            pendingOnlineCallbacks.delete(reqId);
            resolve({ ok: false, error: "Превышено время ожидания поиска текста", items: [] });
          }
        }, 12000);
        pendingOnlineCallbacks.set(reqId, (res) => {
          clearTimeout(timer);
          resolve(res || { ok: false, items: [] });
        });
        try {
          window.SonoraAndroid.searchOnlineLyrics(reqId, title, artist, album, durationMs, q);
        } catch (err) {
          clearTimeout(timer);
          pendingOnlineCallbacks.delete(reqId);
          resolve({ ok: false, error: err.message || "Ошибка поиска", items: [] });
        }
        return;
      }

      const params = new URLSearchParams({
        title,
        artist,
        album,
        durationMs: String(durationMs),
        q
      });
      fetch(`/api/online/lyrics?${params.toString()}`)
        .then((r) => r.json())
        .then((data) => resolve(data || { ok: false, items: [] }))
        .catch((err) =>
          resolve({ ok: false, error: err.message || "Нет соединения с сервером", items: [] })
        );
    });
  }

  function requestOnlineCoverSearch(rawQuery) {
    return new Promise((resolve) => {
      const q = typeof rawQuery === "string" ? rawQuery.trim() : "";
      if (!q) {
        resolve({ ok: false, error: "Введите название трека или исполнителя", items: [] });
        return;
      }

      if (window.SonoraAndroid && window.SonoraAndroid.searchOnlineCovers) {
        const reqId = `covs_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const timer = setTimeout(() => {
          if (pendingOnlineCallbacks.has(reqId)) {
            pendingOnlineCallbacks.delete(reqId);
            resolve({ ok: false, error: "Превышено время ожидания поиска обложек", items: [] });
          }
        }, 12000);
        pendingOnlineCallbacks.set(reqId, (res) => {
          clearTimeout(timer);
          resolve(res || { ok: false, items: [] });
        });
        try {
          window.SonoraAndroid.searchOnlineCovers(reqId, q);
        } catch (err) {
          clearTimeout(timer);
          pendingOnlineCallbacks.delete(reqId);
          resolve({ ok: false, error: err.message || "Ошибка поиска обложек", items: [] });
        }
        return;
      }

      const params = new URLSearchParams({ q });
      fetch(`/api/online/covers?${params.toString()}`)
        .then((r) => r.json())
        .then((data) => resolve(data || { ok: false, items: [] }))
        .catch((err) =>
          resolve({ ok: false, error: err.message || "Нет соединения с сервером", items: [] })
        );
    });
  }

  function makeSquareDataUrlFromRawClient(rawDataUrl) {
    return new Promise((resolve) => {
      if (!rawDataUrl) {
        resolve({ ok: false });
        return;
      }
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || 0;
        const h = img.naturalHeight || 0;
        if (w <= 0 || h <= 0) {
          resolve({ ok: true, rawDataUrl, squareDataUrl: rawDataUrl, width: 0, height: 0 });
          return;
        }
        try {
          const maxRaw = 720;
          const rScale = w > maxRaw || h > maxRaw ? Math.min(maxRaw / w, maxRaw / h) : 1;
          const rw = Math.max(1, Math.round(w * rScale));
          const rh = Math.max(1, Math.round(h * rScale));
          const rc = document.createElement("canvas");
          rc.width = rw;
          rc.height = rh;
          rc.getContext("2d").drawImage(img, 0, 0, rw, rh);
          const normRaw = rc.toDataURL("image/jpeg", 0.9);

          if (Math.abs(rw - rh) <= 4) {
            resolve({ ok: true, rawDataUrl: normRaw, squareDataUrl: normRaw, width: rw, height: rh });
            return;
          }
          const side = Math.min(rw, rh);
          const sc = document.createElement("canvas");
          sc.width = side;
          sc.height = side;
          sc.getContext("2d").drawImage(
            rc,
            Math.max(0, Math.round((rw - side) / 2)),
            Math.max(0, Math.round((rh - side) / 2)),
            side,
            side,
            0,
            0,
            side,
            side
          );
          const sqUrl = sc.toDataURL("image/jpeg", 0.9);
          resolve({ ok: true, rawDataUrl: normRaw, squareDataUrl: sqUrl, width: rw, height: rh });
        } catch (_) {
          resolve({ ok: true, rawDataUrl, squareDataUrl: rawDataUrl, width: w, height: h });
        }
      };
      img.onerror = () => resolve({ ok: false, error: "Не удалось декодировать изображение" });
      img.src = rawDataUrl;
    });
  }

  function requestOnlineCoverDataUrl(artUrl) {
    return new Promise((resolve) => {
      const cleanUrl = typeof artUrl === "string" ? artUrl.trim() : "";
      if (!cleanUrl) {
        resolve({ ok: false, error: "Пустая ссылка на обложку" });
        return;
      }

      if (window.SonoraAndroid && window.SonoraAndroid.fetchOnlineCoverDataUrl) {
        const reqId = `covf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const timer = setTimeout(() => {
          if (pendingOnlineCallbacks.has(reqId)) {
            pendingOnlineCallbacks.delete(reqId);
            resolve({ ok: false, error: "Превышено время ожидания загрузки обложки" });
          }
        }, 14000);
        pendingOnlineCallbacks.set(reqId, (res) => {
          clearTimeout(timer);
          resolve(res || { ok: false, error: "Ошибка загрузки обложки" });
        });
        try {
          window.SonoraAndroid.fetchOnlineCoverDataUrl(reqId, cleanUrl);
        } catch (err) {
          clearTimeout(timer);
          pendingOnlineCallbacks.delete(reqId);
          resolve({ ok: false, error: err.message || "Ошибка загрузки обложки" });
        }
        return;
      }

      const params = new URLSearchParams({ url: cleanUrl });
      fetch(`/api/online/cover-data?${params.toString()}`)
        .then((r) => r.json())
        .then(async (data) => {
          if (data && data.ok && data.rawDataUrl) {
            const sq = await makeSquareDataUrlFromRawClient(data.rawDataUrl);
            resolve(sq.ok ? sq : data);
          } else {
            resolve(data || { ok: false, error: "Не удалось загрузить обложку" });
          }
        })
        .catch((err) =>
          resolve({ ok: false, error: err.message || "Ошибка загрузки обложки" })
        );
    });
  }

  async function runBatchMissingLyricsFetch() {
    if (state.lyricsStudio.batchRunning) return;
    if (!checkAppOnline()) {
      showToast("Нет подключения к интернету для поиска текстов");
      return;
    }
    const allTracks = getAllTracks().filter((t) => !t.isBundled && !String(t.id).startsWith("demo_"));
    const targets = allTracks.filter((t) => !getTrackLyricsEntry(t));
    if (targets.length === 0) {
      showToast("У всех ваших треков уже есть тексты!");
      return;
    }

    state.lyricsStudio.batchRunning = true;
    state.lyricsStudio.batchDone = 0;
    state.lyricsStudio.batchTotal = targets.length;
    state.lyricsStudio.batchMatched = 0;
    if (state.activeTab === "settings") renderSettingsTab();
    showToast(`Поиск текстов для ${targets.length} треков...`);

    for (const tr of targets) {
      if (!state.lyricsStudio.batchRunning) break;
      try {
        const res = await requestOnlineLyricsSearch(tr, "");
        if (res && res.ok && Array.isArray(res.items) && res.items.length > 0) {
          const best = res.items[0];
          const raw = best.isSynced ? best.syncedLyrics : best.plainLyrics;
          if (raw && raw.trim()) {
            setTrackLyricsEntry(tr, {
              raw: raw.trim(),
              mode: best.isSynced ? "lrc" : "auto",
              offsetMs: 0,
              source: best.source || "Онлайн"
            });
            state.lyricsStudio.batchMatched++;
          }
        }
      } catch (_) {}
      state.lyricsStudio.batchDone++;
      if (state.activeTab === "settings" && state.settingsSubTab === "files") {
        const btn = document.getElementById("files-btn-batch-lyrics");
        if (btn) {
          btn.textContent = `⏳ Поиск текстов: ${state.lyricsStudio.batchDone}/${state.lyricsStudio.batchTotal} (найдено ${state.lyricsStudio.batchMatched})`;
        }
      }
      await new Promise((r) => setTimeout(r, 180));
    }

    const matched = state.lyricsStudio.batchMatched;
    state.lyricsStudio.batchRunning = false;
    renderNowPlayingMeta();
    if (state.activeTab === "settings") renderSettingsTab();
    showToast(
      matched > 0
        ? `✓ Загружено текстов песен: ${matched} из ${targets.length}`
        : "Подходящие тексты в базах не найдены"
    );
  }

  function saveIdeas() {
    try {
      localStorage.setItem(STORAGE_KEYS.IDEAS, JSON.stringify(state.ideas));
    } catch (_) {}
  }

  function haptic() {
    if (window.SonoraAndroid && window.SonoraAndroid.hapticTick) {
      try {
        window.SonoraAndroid.hapticTick();
      } catch (_) {}
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("sonora-toast");
    if (!el) return;
    const rawStr = String(msg ?? "");
    const displayMsg =
      window.SonoraI18n && window.SonoraI18n.getLanguage() === "en"
        ? window.SonoraI18n.t(rawStr)
        : rawStr;
    el.textContent = displayMsg;
    if (el.firstChild && el.firstChild.nodeType === Node.TEXT_NODE) {
      el.firstChild.__sonoraRu = rawStr;
    }
    el.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("visible"), 2500);
  }

  function syncLanguageSwitchUi() {
    const curLang = state.prefs.language === "en" ? "en" : "ru";
    document.querySelectorAll("[data-set-lang]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.setLang === curLang);
    });
  }

  function setAppLanguagePref(nextLang) {
    const clean = nextLang === "en" ? "en" : "ru";
    state.prefs.language = clean;
    savePrefs();
    if (window.SonoraI18n) {
      window.SonoraI18n.setLanguage(clean);
    }
    syncLanguageSwitchUi();
    renderedTrackKey = "";
    renderAll();
    if (state.activeModal) {
      const card = document.getElementById("center-modal-card");
      if (card) renderModalContent(card, state.activeModal);
    }
    if (window.SonoraI18n) {
      window.SonoraI18n.applyDom(document.body);
    }
    showToast(
      clean === "en" ? "App language: English" : "Язык интерфейса: Русский"
    );
  }

  window.addEventListener("sonora:langchange", () => {
    if (state.dl && state.dl.directVerdict) {
      renderDirectVerdictBox();
    }
  });

  // ==================== SMART MULTI-KEY DEDUPLICATOR (MediaStore + SAF) ====================

  function normKeyPart(s) {
    return String(s || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
  }

  function extractFileNameFromTrack(t) {
    if (t.fileName && t.fileName.trim()) {
      return normKeyPart(t.fileName);
    }
    if (t.uri) {
      try {
        const dec = decodeURIComponent(t.uri);
        // Only SAF/file URIs contain real file extension in path; MediaStore ends with numeric ID
        const lastSlash = dec.lastIndexOf("/");
        const lastColon = dec.lastIndexOf(":");
        const cut = Math.max(lastSlash, lastColon);
        const tail = cut >= 0 ? dec.slice(cut + 1) : dec;
        if (/\.[a-z0-9]{2,5}$/i.test(tail)) {
          return normKeyPart(tail);
        }
      } catch (_) {}
    }
    return "";
  }

  function buildTrackFingerprints(t) {
    const keys = [];
    if (t.uri) keys.push(`uri:${t.uri}`);

    const folder = normKeyPart(t.folder || "музыка");
    const fname = extractFileNameFromTrack(t);
    const title = normKeyPart(t.title);
    const artist = normKeyPart(t.artist);
    const size = Number(t.sizeBytes || 0);
    const durBucket = t.durationMs > 0 ? Math.round(t.durationMs / 2000) : 0;

    if (fname) {
      keys.push(`ff:${folder}/${fname}`);
      if (size > 0) keys.push(`fs:${fname}|${size}`);
    }
    if (title && size > 1024) {
      keys.push(`fts:${folder}|${title}|${size}`);
      keys.push(`tas:${title}|${artist}|${size}`);
    }
    if (title && durBucket > 0) {
      keys.push(`ftad:${folder}|${title}|${artist}|${durBucket}`);
    }
    return keys;
  }

  function mergeDuplicateTrackPair(existing, incoming) {
    // Keep stable ID from existing, migrate favorites/playlists/edits/stats if incoming had any
    if (incoming.id && incoming.id !== existing.id) {
      if (state.favorites.has(incoming.id)) {
        state.favorites.delete(incoming.id);
        state.favorites.add(existing.id);
      }
      for (const pl of state.playlists) {
        pl.trackIds = pl.trackIds.map((id) => (id === incoming.id ? existing.id : id));
        pl.trackIds = Array.from(new Set(pl.trackIds));
      }
      if (state.trackEdits[incoming.id] && !state.trackEdits[existing.id]) {
        state.trackEdits[existing.id] = state.trackEdits[incoming.id];
      }
      if (state.playCounts[incoming.id]) {
        state.playCounts[existing.id] =
          (state.playCounts[existing.id] || 0) + state.playCounts[incoming.id];
        delete state.playCounts[incoming.id];
      }
      if (state.listenTimeMs[incoming.id]) {
        state.listenTimeMs[existing.id] =
          (state.listenTimeMs[existing.id] || 0) + state.listenTimeMs[incoming.id];
        delete state.listenTimeMs[incoming.id];
      }
      if (
        window.SonoraRecap &&
        typeof window.SonoraRecap.mergeTrackIds === "function"
      ) {
        window.SonoraRecap.mergeTrackIds(existing.id, incoming.id);
      }
    }

    // Enrich missing fields (prefer MediaStore albumId cover URL if available, keep fileName, etc.)
    const merged = Object.assign({}, existing);
    if (!merged.fileName && incoming.fileName) merged.fileName = incoming.fileName;
    if ((!merged.durationMs || merged.durationMs <= 0) && incoming.durationMs > 0) {
      merged.durationMs = incoming.durationMs;
    }
    if ((!merged.sizeBytes || merged.sizeBytes <= 0) && incoming.sizeBytes > 0) {
      merged.sizeBytes = incoming.sizeBytes;
    }
    const hasPinnedCustomArt =
      merged.artUrl &&
      (merged.artUrl.includes("/custom_art/") || merged.artUrl.startsWith("data:image/"));
    const incomingHasPinnedCustomArt =
      incoming.artUrl &&
      (incoming.artUrl.includes("/custom_art/") || incoming.artUrl.startsWith("data:image/"));

    if ((merged.albumId === undefined || merged.albumId <= 0) && incoming.albumId > 0) {
      merged.albumId = incoming.albumId;
      if (incoming.artUrl && !hasPinnedCustomArt) merged.artUrl = incoming.artUrl;
    }
    if (incomingHasPinnedCustomArt && !hasPinnedCustomArt) {
      merged.artUrl = incoming.artUrl;
    } else if (!merged.artUrl && incoming.artUrl) {
      merged.artUrl = incoming.artUrl;
    }
    // Prefer SAF document URI when moving/deleting if MediaStore URI lacked write, or keep primary URI valid
    if (incoming.uri && incoming.uri.includes("com.android.externalstorage.documents")) {
      merged.safUri = incoming.uri;
    }
    return merged;
  }

  function deduplicateTracksArray(list) {
    const unique = [];
    const keyToIndex = new Map();

    for (const item of list) {
      if (!item) continue;
      const fps = buildTrackFingerprints(item);
      let matchedIdx = -1;
      for (const fp of fps) {
        if (keyToIndex.has(fp)) {
          matchedIdx = keyToIndex.get(fp);
          break;
        }
      }

      if (matchedIdx >= 0) {
        const merged = mergeDuplicateTrackPair(unique[matchedIdx], item);
        unique[matchedIdx] = merged;
        for (const fp of buildTrackFingerprints(merged)) {
          keyToIndex.set(fp, matchedIdx);
        }
      } else {
        const newIdx = unique.length;
        unique.push(item);
        for (const fp of fps) {
          keyToIndex.set(fp, newIdx);
        }
      }
    }
    return unique;
  }

  function cleanExistingDuplicatesOnStartup() {
    if (!Array.isArray(state.userTracks) || state.userTracks.length <= 1) return 0;
    const before = state.userTracks.length;
    state.userTracks = deduplicateTracksArray(state.userTracks);
    const removed = before - state.userTracks.length;
    if (removed > 0) {
      saveUserTracks();
      saveFavorites();
      savePlaylists();
      saveTrackEdits();
      savePlayStats();
    }
    return removed;
  }

  // ==================== HELPERS ====================

  function pluralizeTimes(n) {
    const abs = Math.abs(Math.floor(n || 0)) % 100;
    const n1 = abs % 10;
    if (abs > 10 && abs < 20) return "раз";
    if (n1 > 1 && n1 < 5) return "раза";
    return "раз";
  }

  function formatListenedDuration(ms, compact = false) {
    if (!ms || ms <= 0 || !isFinite(ms)) return "0 сек";
    const totalSec = Math.max(1, Math.floor(ms / 1000));
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;

    if (hrs > 0) {
      if (compact) return `${hrs} ч ${mins} мин`;
      return `${hrs} ч ${mins} мин ${secs} сек`;
    }
    if (mins > 0) {
      if (secs === 0) return `${mins} мин`;
      return `${mins} мин ${secs} сек`;
    }
    return `${secs} сек`;
  }

  function getTrackPlayCount(trackId) {
    return Math.max(0, Math.floor(state.playCounts[trackId] || 0));
  }

  function getTrackListenMs(trackId) {
    return Math.max(0, Math.floor(state.listenTimeMs[trackId] || 0));
  }

  function getMostPlayedTracks(filterBySearch = false) {
    const q = filterBySearch ? state.searchQuery.trim().toLowerCase() : "";
    let list = getAllTracks().filter(
      (t) => getTrackPlayCount(t.id) > 0 || getTrackListenMs(t.id) >= 1000
    );

    if (q) {
      list = list.filter(
        (t) =>
          (t.title || "").toLowerCase().includes(q) ||
          (t.artist || "").toLowerCase().includes(q) ||
          (t.album || "").toLowerCase().includes(q) ||
          (t.folder || "").toLowerCase().includes(q)
      );
    }

    list.sort((a, b) => {
      const msA = getTrackListenMs(a.id);
      const msB = getTrackListenMs(b.id);
      const cntA = getTrackPlayCount(a.id);
      const cntB = getTrackPlayCount(b.id);
      if (state.mostPlayedSort === "count") {
        if (cntB !== cntA) return cntB - cntA;
        return msB - msA;
      }
      if (msB !== msA) return msB - msA;
      return cntB - cntA;
    });
    return list;
  }

  function drainNativePlaybackStats() {
    if (!window.SonoraAndroid || !window.SonoraAndroid.drainPlaybackStats) {
      return false;
    }
    let changed = false;
    try {
      const raw = window.SonoraAndroid.drainPlaybackStats();
      if (!raw || raw === "{}") return false;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.listenMs) {
        for (const [tid, deltaMs] of Object.entries(parsed.listenMs)) {
          if (tid && deltaMs > 0) {
            state.listenTimeMs[tid] = (state.listenTimeMs[tid] || 0) + Number(deltaMs);
            if (window.SonoraRecap && typeof window.SonoraRecap.recordPlaybackDelta === "function") {
              window.SonoraRecap.recordPlaybackDelta(tid, Number(deltaMs), 0);
            }
            changed = true;
          }
        }
      }
      if (parsed && parsed.playCounts) {
        for (const [tid, deltaCnt] of Object.entries(parsed.playCounts)) {
          if (tid && deltaCnt > 0) {
            state.playCounts[tid] = (state.playCounts[tid] || 0) + Number(deltaCnt);
            if (window.SonoraRecap && typeof window.SonoraRecap.recordPlaybackDelta === "function") {
              window.SonoraRecap.recordPlaybackDelta(tid, 0, Number(deltaCnt));
            }
            changed = true;
          }
        }
      }
      if (changed) {
        savePlayStats();
        if (window.SonoraRecap && typeof window.SonoraRecap.refreshTopBanner === "function") {
          window.SonoraRecap.refreshTopBanner();
        }
      }
    } catch (_) {}
    return changed;
  }

  function formatTime(ms) {
    if (!ms || ms < 0 || !isFinite(ms)) return "00:00";
    const totalSec = Math.floor(ms / 1000);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    }
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  const formatDuration = formatTime;

  function formatDateShort(secTimestamp) {
    if (!secTimestamp || secTimestamp <= 0) return "Недавно";
    const d = new Date(secTimestamp * 1000);
    if (isNaN(d.getTime())) return "Недавно";
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = d.getFullYear();
    return `${dd}.${mm}.${yyyy}`;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function applyTrackEditsToItem(raw) {
    if (!raw) return null;
    const ov = state.trackEdits[raw.id];
    if (!ov) return raw;
    return Object.assign({}, raw, ov);
  }

  function isTrackDeleted(t) {
    if (!t) return true;
    return state.deletedKeys.has(t.id) || (t.uri && state.deletedKeys.has(t.uri));
  }

  function getTrackFolderKey(t) {
    const raw = t && typeof t.folder === "string" ? t.folder.trim() : "";
    return raw || "Музыка";
  }

  function isFolderNameAllowed(folderName) {
    const mode = state.prefs && state.prefs.folderFilterMode ? state.prefs.folderFilterMode : "off";
    if (mode === "off") return true;
    const key = String(folderName || "").trim() || "Музыка";
    if (mode === "blacklist") {
      const bl = Array.isArray(state.prefs.folderBlacklist) ? state.prefs.folderBlacklist : [];
      return !bl.includes(key);
    }
    if (mode === "whitelist") {
      const wl = Array.isArray(state.prefs.folderWhitelist) ? state.prefs.folderWhitelist : [];
      return wl.includes(key);
    }
    return true;
  }

  function getUnfilteredLibraryTracks() {
    const out = [];
    for (const raw of state.userTracks || []) {
      if (!raw || String(raw.id || "").startsWith("demo_")) continue;
      if (isTrackDeleted(raw)) continue;
      out.push(applyTrackEditsToItem(raw));
    }
    return out;
  }

  function getAllTracks() {
    const rawAll = getUnfilteredLibraryTracks();
    const mode = state.prefs && state.prefs.folderFilterMode ? state.prefs.folderFilterMode : "off";
    if (mode === "off") return rawAll;
    return rawAll.filter((t) => isFolderNameAllowed(getTrackFolderKey(t)));
  }

  function syncPlaybackQueueWithFolderFilter() {
    if (
      state.libraryGroupSelection &&
      state.libraryGroupSelection.type === "folder" &&
      !isFolderNameAllowed(state.libraryGroupSelection.name)
    ) {
      state.libraryGroupSelection = null;
    }
    if (!Array.isArray(engine.queue) || engine.queue.length === 0) return;
    const curSnap = engine.getSnapshot();
    const curTrackId = curSnap.track ? curSnap.track.id : "";
    const wasPlaying = !!curSnap.playing;
    const allowedQueue = engine.queue.filter((t) => isFolderNameAllowed(getTrackFolderKey(t)));
    if (allowedQueue.length === engine.queue.length) return;

    if (allowedQueue.length === 0) {
      engine.pause();
      engine.queue = [];
      engine.currentIndex = -1;
      engine.positionMs = 0;
      engine.durationMs = 0;
      if (engine.isAndroid && window.SonoraAndroid && window.SonoraAndroid.syncQueueMetadata) {
        window.SonoraAndroid.syncQueueMetadata("[]", -1);
      }
      engine.emit("queue_changed");
      saveQueueSession();
      return;
    }

    const keptIdx = curTrackId ? allowedQueue.findIndex((t) => t.id === curTrackId) : -1;
    if (keptIdx >= 0) {
      engine.updateQueueWithoutInterrupting(allowedQueue, keptIdx);
    } else {
      engine.setQueueAndPlay(allowedQueue, 0, wasPlaying);
    }
    saveQueueSession();
  }

  function findTrackById(id) {
    const fromAll = getAllTracks().find((t) => t.id === id);
    if (fromAll) return fromAll;
    const inQueue = engine.queue.find((t) => t.id === id);
    return inQueue ? applyTrackEditsToItem(inQueue) : null;
  }

  function getTrackPalette(track) {
    if (track && Array.isArray(track.palette) && track.palette.length >= 3) {
      return track.palette;
    }
    const palettes = [
      ["#7C5CFF", "#00D2FF", "#171A36"],
      ["#FF5E9A", "#FFA26B", "#2B162C"],
      ["#10B981", "#3B82F6", "#0E242B"],
      ["#F59E0B", "#EF4444", "#291815"],
      ["#A855F7", "#EC4899", "#241332"],
      ["#06B6D4", "#6366F1", "#101E36"]
    ];
    const seedStr = track ? (track.title || "") + (track.artist || "") : "sonora";
    let hash = 0;
    for (let i = 0; i < seedStr.length; i++) {
      hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
    }
    return palettes[hash % palettes.length];
  }

  function sortTracksArray(arr, field, dir) {
    const out = arr.slice();
    const isAsc = dir === "asc";
    if (field === "alpha") {
      out.sort((a, b) => {
        const cmp = (a.title || "").localeCompare(b.title || "", "ru", {
          sensitivity: "base"
        });
        return isAsc ? cmp : -cmp;
      });
    } else if (field === "date") {
      out.sort((a, b) => {
        const da = a.dateAdded || 0;
        const db = b.dateAdded || 0;
        return isAsc ? da - db : db - da;
      });
    } else if (field === "duration") {
      out.sort((a, b) => {
        const la = a.durationMs || 0;
        const lb = b.durationMs || 0;
        return isAsc ? la - lb : lb - la;
      });
    }
    return out;
  }

  let rustIndexSig = "";

  function getFilteredSortedTracks() {
    const all = getAllTracks();
    let list = all;

    if (
      state.libraryGroupSelection &&
      state.libraryFilter === state.libraryGroupSelection.type + "s"
    ) {
      const { type, name } = state.libraryGroupSelection;
      list = list.filter((t) =>
        type === "artist"
          ? (t.artist || "Неизвестный исполнитель") === name
          : (t.folder || "Музыка") === name
      );
    }

    const q = state.searchQuery.trim();
    if (q) {
      let handledByRust = false;
      if (
        window.SonoraAndroid &&
        typeof window.SonoraAndroid.searchRustTracks === "function"
      ) {
        try {
          const sig = `${all.length}:${all[0]?.id || ""}:${all[all.length - 1]?.id || ""}`;
          if (sig !== rustIndexSig) {
            syncRustArenaIndex(all);
            rustIndexSig = sig;
          }
          const rawIds = window.SonoraAndroid.searchRustTracks(q, 5000);
          if (rawIds !== null && rawIds !== undefined) {
            const matchedSet = new Set(rawIds ? rawIds.split("\n").filter(Boolean) : []);
            list = list.filter((t) => matchedSet.has(t.id));
            handledByRust = true;
          }
        } catch (_) {}
      }
      if (!handledByRust) {
        const ql = q.toLowerCase();
        list = list.filter(
          (t) =>
            (t.title || "").toLowerCase().includes(ql) ||
            (t.artist || "").toLowerCase().includes(ql) ||
            (t.album || "").toLowerCase().includes(ql) ||
            (t.folder || "").toLowerCase().includes(ql)
        );
      }
    }

    return sortTracksArray(list, state.sortField, state.sortDir);
  }

  function getSortSummaryLabel(field, dir) {
    if (field === "date") {
      return dir === "asc" ? "Дата ↑" : "Дата ↓";
    }
    if (field === "duration") {
      return dir === "asc" ? "Длит. ↑" : "Длит. ↓";
    }
    return dir === "desc" ? "Я–А ↓" : "А–Я ↑";
  }

  function getSortFullTitle(field, dir) {
    if (field === "date") {
      return dir === "asc" ? "Сортировка: Дата создания ↑" : "Сортировка: Дата создания ↓";
    }
    if (field === "duration") {
      return dir === "asc" ? "Сортировка: Длительность ↑" : "Сортировка: Длительность ↓";
    }
    return dir === "desc" ? "Сортировка: Алфавит Я–А ↓" : "Сортировка: Алфавит А–Я ↑";
  }

  function renderSortBarUi() {
    const lblCur = document.getElementById("sort-current-label");
    const btnSort = document.getElementById("btn-open-sort-menu");
    if (lblCur) {
      lblCur.textContent = getSortSummaryLabel(state.sortField, state.sortDir);
      if (window.SonoraI18n && window.SonoraI18n.getLanguage() === "en") {
        window.SonoraI18n.applyDom(lblCur);
      }
    }
    if (btnSort) {
      const rawTitle = getSortFullTitle(state.sortField, state.sortDir);
      btnSort.setAttribute(
        "title",
        window.SonoraI18n && window.SonoraI18n.getLanguage() === "en"
          ? window.SonoraI18n.t(rawTitle)
          : rawTitle
      );
    }
  }

  function applySortSelection(field, dir) {
    haptic();
    state.sortField = field || "alpha";
    state.sortDir = dir === "desc" ? "desc" : "asc";
    state.prefs.sortField = state.sortField;
    state.prefs.sortDir = state.sortDir;
    savePrefs();

    // If user is currently viewing the active Queue, also sort the active queue directly!
    if (state.libraryFilter === "queue" && engine.queue.length > 1) {
      state.isQueueShuffled = false;
      state.preShuffleQueueIds = [];
      const snap = engine.getSnapshot();
      const curId = snap.track ? snap.track.id : "";
      const reordered = sortTracksArray(
        engine.queue.map((raw) => applyTrackEditsToItem(raw)),
        state.sortField,
        state.sortDir
      );
      const newIdx = curId ? Math.max(0, reordered.findIndex((t) => t.id === curId)) : 0;
      engine.updateQueueWithoutInterrupting(reordered, newIdx);
      saveQueueSession();
    }

    renderAll();
  }

  function jumpToFilesImportCard() {
    haptic();
    if (state.selectionMode) {
      state.selectionMode = false;
      state.selectedIds.clear();
      state.selectedFolders.clear();
    }
    state.settingsSubTab = "files";
    switchTab("settings");

    requestAnimationFrame(() => {
      const filesSegBtn = document.querySelector('.settings-seg-btn[data-subtab="files"]');
      filesSegBtn?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });

      const importCard = document.getElementById("settings-import-card");
      if (importCard) {
        importCard.scrollIntoView({ behavior: "smooth", block: "start" });
        importCard.classList.remove("import-card-focus-pulse");
        void importCard.offsetWidth;
        importCard.classList.add("import-card-focus-pulse");
        setTimeout(() => {
          importCard.classList.remove("import-card-focus-pulse");
        }, 1800);
      }
    });
  }

  // Initialize Audio Engine
  const engine = new window.SonoraAudioEngine();

  function ensureActiveQueueRecorded(title, sourceKey) {
    if (engine.queue.length === 0) return;
    const snap = engine.getSnapshot();
    const key = sourceKey || `source:${title || "Очередь"}`;
    let existing = state.savedQueues.find(
      (q) => q.id === state.activeQueueId || q.sourceKey === key
    );
    if (!existing) {
      existing = {
        id: "q_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        sourceKey: key,
        title: title || "Все треки",
        trackIds: engine.queue.map((t) => t.id),
        currentTrackId: snap.track ? snap.track.id : engine.queue[0].id,
        positionMs: snap.positionMs || 0,
        isShuffled: !!state.isQueueShuffled,
        preShuffleIds: state.preShuffleQueueIds.slice(),
        updatedAt: Date.now()
      };
      state.savedQueues.unshift(existing);
    } else {
      existing.title = title || existing.title;
      existing.trackIds = engine.queue.map((t) => t.id);
      existing.currentTrackId = snap.track ? snap.track.id : existing.currentTrackId;
      existing.isShuffled = !!state.isQueueShuffled;
      existing.preShuffleIds = state.preShuffleQueueIds.slice();
      existing.updatedAt = Date.now();
    }
    state.activeQueueId = existing.id;
    saveSavedQueues();
  }

  function resolveNativeOrLocalTrack(id, nativeItem) {
    const rawPool = getUnfilteredLibraryTracks();
    const allMap = new Map(rawPool.map((t) => [t.id, t]));
    if (id && allMap.has(id)) {
      return allMap.get(id);
    }
    if (nativeItem && nativeItem.uri) {
      const byUri = rawPool.find((t) => t.uri && t.uri === nativeItem.uri);
      if (byUri) return byUri;
      const normalized = applyTrackEditsToObj(
        Object.assign(
          {
            id: nativeItem.id || "trk_" + Date.now(),
            uri: nativeItem.uri,
            fileName: nativeItem.fileName || "",
            title: nativeItem.title || "Неизвестный трек",
            artist: nativeItem.artist || "Неизвестный исполнитель",
            album: nativeItem.album || "Офлайн медиатека",
            folder: nativeItem.folder || "Музыка",
            durationMs: nativeItem.durationMs || 0,
            sizeBytes: nativeItem.sizeBytes || 0,
            dateAdded: nativeItem.dateAdded || 0,
            albumId: nativeItem.albumId || -1,
            artUrl: nativeItem.artUrl || "",
            isBundled: !!nativeItem.isBundled
          },
          {}
        )
      );
      state.userTracks.push(normalized);
      saveUserTracks();
      return normalized;
    }
    return null;
  }
  window.__sonoraResolveTrackById = resolveNativeOrLocalTrack;

  function getAudioOutputInfo() {
    const live =
      (typeof engine.refreshAudioOutputState === "function" &&
        engine.refreshAudioOutputState()) ||
      engine.audioOutput ||
      null;
    if (live && typeof live === "object" && live.activeType) {
      return live;
    }
    return {
      activeType: "speaker",
      activeName: window.SonoraAndroid ? "Динамик телефона" : "Системный аудиовыход",
      activeKindLabel: window.SonoraAndroid ? "Встроенный динамик" : "Браузер / ОС",
      wiredConnected: false,
      wiredName: "",
      bluetoothConnected: false,
      bluetoothName: "",
      btPermissionGranted: true,
      btNeedsRuntimePerm: false,
      btEnabled: true,
      devices: []
    };
  }

  function syncHeadphonePrefsToEngine() {
    if (typeof engine.setHeadphonePrefs === "function") {
      engine.setHeadphonePrefs(
        state.prefs.headphoneAutoPause !== false,
        !!state.prefs.headphoneAutoResume,
        state.prefs.headphoneButtonsEnabled !== false,
        state.prefs.headphoneMultiClick !== false
      );
    }
  }

  function updatePlayerAudioDeviceBadge() {
    const badge = document.getElementById("np-audio-device-badge");
    if (!badge) return;
    const out = getAudioOutputInfo();
    if (out.activeType === "bluetooth" || out.activeType === "wired") {
      const svgIcon =
        out.activeType === "wired"
          ? `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/></svg>`
          : `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/></svg>`;
      badge.style.display = "inline-flex";
      badge.classList.toggle("is-wired", out.activeType === "wired");
      badge.innerHTML = `<span class="np-dev-icon" aria-hidden="true">${svgIcon}</span><span class="np-dev-name">${escapeHtml(
        out.activeName
      )}</span>`;
      badge.title = `${out.activeName} (${out.activeKindLabel})`;
    } else {
      badge.style.display = "none";
      badge.classList.remove("is-wired");
    }
  }

  function applyInitialEngineSettings() {
    const autoRemoved = cleanExistingDuplicatesOnStartup();
    drainNativePlaybackStats();
    drainPendingWidgetFavorites();
    syncNativeWidgetFavorites();
    window.SonoraThemeManager.apply(state.prefs);
    engine.setRestartOnPrev(state.prefs.smartPrev);
    engine.setSkipStepSec(state.prefs.skipStepSec);
    syncHeadphonePrefsToEngine();
    updatePlayerAudioDeviceBadge();

    const devBadge = document.getElementById("np-audio-device-badge");
    if (devBadge && !devBadge.dataset.bound) {
      devBadge.dataset.bound = "1";
      const openHeadphonesSettingsCard = () => {
        state.settingsSubTab = "audio";
        switchTab("settings");
        setTimeout(() => {
          document
            .getElementById("settings-headphones-card")
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 60);
      };
      devBadge.addEventListener("click", () => {
        haptic();
        if (window.SonoraAndroid && window.SonoraAndroid.openSystemAudioOutputSwitcher) {
          window.SonoraAndroid.openSystemAudioOutputSwitcher();
        } else {
          openHeadphonesSettingsCard();
        }
      });
      devBadge.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        haptic();
        openHeadphonesSettingsCard();
      });
    }
    engine.setTrackGapMs(
      Math.round(
        (typeof state.prefs.trackGapSec === "number" ? state.prefs.trackGapSec : 1.5) * 1000
      )
    );
    engine.setExtendedVolume(
      typeof state.prefs.extendedVolume === "number" ? state.prefs.extendedVolume : 100
    );
    syncStudioDspToEngine();
    migrateInlineCoversToFiles();

    const savedSession = loadJson(STORAGE_KEYS.QUEUE_SESSION, null);
    let nativeSnap = null;
    if (
      window.SonoraAndroid &&
      typeof window.SonoraAndroid.getPersistedPlaybackSnapshot === "function"
    ) {
      try {
        nativeSnap = JSON.parse(
          window.SonoraAndroid.getPersistedPlaybackSnapshot() || "{}"
        );
      } catch (_) {
        nativeSnap = null;
      }
    }

    // 1. First check if MusicService is ALREADY actively playing right now (e.g. started from Home Screen Widget!)
    const adoptedLive =
      engine.adoptLiveNativeSession &&
      engine.adoptLiveNativeSession(resolveNativeOrLocalTrack);

    if (adoptedLive && adoptedLive.adopted && adoptedLive.playing) {
      state.activeQueueId = (savedSession && savedSession.activeQueueId) || "";
      state.queueSourceFolder =
        (savedSession && savedSession.queueSourceFolder) || "Все треки";
      state.isQueueShuffled = !!adoptedLive.shuffled && engine.queue.length > 1;
      state.preShuffleQueueIds =
        savedSession && Array.isArray(savedSession.preShuffleQueueIds)
          ? savedSession.preShuffleQueueIds
          : [];
      saveQueueSession();
    } else {
      const allMap = new Map(getAllTracks().map((t) => [t.id, t]));
      let restoredQueue = [];
      const localSavedAt =
        savedSession && typeof savedSession.savedAt === "number"
          ? savedSession.savedAt
          : 0;
      const nativeSavedAt =
        nativeSnap && typeof nativeSnap.savedAtEpochMs === "number"
          ? nativeSnap.savedAtEpochMs
          : 0;
      const nativeIsNewer = nativeSavedAt > localSavedAt + 1500;

      if (savedSession && Array.isArray(savedSession.queueIds) && savedSession.queueIds.length > 0) {
        restoredQueue = savedSession.queueIds.map((id) => allMap.get(id)).filter(Boolean);
      }
      if (
        (restoredQueue.length === 0 || nativeIsNewer) &&
        nativeSnap &&
        Array.isArray(nativeSnap.queue) &&
        nativeSnap.queue.length > 0
      ) {
        const fromNative = nativeSnap.queue
          .map((ni) => (ni ? resolveNativeOrLocalTrack(ni.id, ni) : null))
          .filter(Boolean);
        if (restoredQueue.length === 0 || (nativeIsNewer && fromNative.length >= restoredQueue.length)) {
          restoredQueue = fromNative;
        }
      }

      if (restoredQueue.length > 0) {
        const preferredTrackId =
          nativeIsNewer && nativeSnap && nativeSnap.curId
            ? nativeSnap.curId
            : (savedSession && savedSession.currentTrackId) ||
              (nativeSnap && nativeSnap.curId) ||
              "";
        let startIdx = preferredTrackId
          ? restoredQueue.findIndex((t) => t.id === preferredTrackId)
          : 0;
        if (startIdx < 0 && savedSession && savedSession.currentTrackId) {
          startIdx = restoredQueue.findIndex((t) => t.id === savedSession.currentTrackId);
        }
        startIdx = Math.max(0, startIdx);

        const targetTrack = restoredQueue[startIdx];
        let resumePosMs = 0;
        if (targetTrack) {
          const nativePos =
            nativeSnap && nativeSnap.curId === targetTrack.id
              ? Math.max(0, Number(nativeSnap.curPositionMs) || 0)
              : 0;
          const localPos =
            savedSession && savedSession.currentTrackId === targetTrack.id
              ? Math.max(0, Number(savedSession.positionMs) || 0)
              : 0;
          if (nativeIsNewer && nativePos > 0) {
            resumePosMs = nativePos;
          } else if (localPos > 0 && nativePos > 0) {
            resumePosMs = nativeSavedAt >= localSavedAt - 2000 ? nativePos : localPos;
          } else {
            resumePosMs = Math.max(nativePos, localPos);
          }
        }

        state.activeQueueId = (savedSession && savedSession.activeQueueId) || "";
        state.queueSourceFolder =
          (savedSession && savedSession.queueSourceFolder) || "Все треки";
        state.isQueueShuffled =
          (nativeIsNewer && nativeSnap && typeof nativeSnap.isShuffled === "boolean"
            ? nativeSnap.isShuffled
            : !!(savedSession && savedSession.isQueueShuffled)) &&
          restoredQueue.length > 1;
        state.preShuffleQueueIds =
          savedSession && Array.isArray(savedSession.preShuffleQueueIds)
            ? savedSession.preShuffleQueueIds
            : [];
        if (
          nativeSnap &&
          typeof nativeSnap.repeatMode === "string" &&
          (nativeSnap.repeatMode === "all" ||
            nativeSnap.repeatMode === "one" ||
            nativeSnap.repeatMode === "off")
        ) {
          engine.setRepeatMode(nativeSnap.repeatMode);
        }

        engine.setQueueAndPlay(restoredQueue, startIdx, false, resumePosMs);
        syncNativeWidgetShuffle();
        ensureActiveQueueRecorded(
          state.queueSourceFolder,
          `source:${state.queueSourceFolder}`
        );
      } else {
        const initialTracks = getAllTracks();
        if (initialTracks.length > 0) {
          let startIdx = 0;
          let resumePosMs = 0;
          if (nativeSnap && nativeSnap.curId) {
            const foundIdx = initialTracks.findIndex((t) => t.id === nativeSnap.curId);
            if (foundIdx >= 0) {
              startIdx = foundIdx;
              resumePosMs = Math.max(0, Number(nativeSnap.curPositionMs) || 0);
            }
          }
          state.queueSourceFolder = "Все треки";
          state.isQueueShuffled = false;
          state.preShuffleQueueIds = [];
          engine.setQueueAndPlay(initialTracks, startIdx, false, resumePosMs);
          syncNativeWidgetShuffle();
          ensureActiveQueueRecorded("Все треки", "all:Все треки");
        }
      }
    }

    if (autoRemoved > 0) {
      setTimeout(() => {
        showToast(`Автоочистка: убрано дубликатов — ${autoRemoved}`);
      }, 450);
    }
  }

  function cryptoRandomInt(maxExclusive) {
    if (maxExclusive <= 1) return 0;
    try {
      if (window.crypto && window.crypto.getRandomValues) {
        const buf = new Uint32Array(1);
        window.crypto.getRandomValues(buf);
        return buf[0] % maxExclusive;
      }
    } catch (_) {}
    return Math.floor(Math.random() * maxExclusive);
  }

  /**
   * Produces a guaranteed brand-new random permutation of `items` on EVERY call,
   * never matching `inputSig` or `state.lastShuffleSig` when items.length >= 2.
   */
  function shuffleOthersFresh(items) {
    const copy = items.slice();
    if (copy.length <= 1) return copy;

    const inputSig = copy
      .slice(0, 24)
      .map((t) => t.id)
      .join("|");

    let best = copy;
    for (let attempt = 0; attempt < 8; attempt++) {
      const candidate = items.slice();
      for (let i = candidate.length - 1; i > 0; i--) {
        const j = cryptoRandomInt(i + 1);
        const tmp = candidate[i];
        candidate[i] = candidate[j];
        candidate[j] = tmp;
      }
      const sig = candidate
        .slice(0, 24)
        .map((t) => t.id)
        .join("|");
      best = candidate;
      if (sig !== inputSig && sig !== state.lastShuffleSig) {
        state.lastShuffleSig = sig;
        return candidate;
      }
    }

    // Deterministic derangement fallback for tiny 2-track arrays if random collided
    if (best.length >= 2) {
      const first = best.shift();
      best.push(first);
    }
    state.lastShuffleSig = best
      .slice(0, 24)
      .map((t) => t.id)
      .join("|");
    return best;
  }

  function playTrackFromList(list, index, folderLabel = "", sourceKeyOverride = "") {
    if (!list || list.length === 0) return;
    haptic();
    if (state.dl && state.dl.preview && state.dl.preview.item) {
      stopScPreview();
    }

    // Snapshot previous active queue before launching the new one!
    syncActiveQueueToSavedList();

    const safeIdx = Math.max(0, Math.min(index, list.length - 1));
    const queueLabel = folderLabel || "Все треки";
    const sourceKey = sourceKeyOverride || `source:${queueLabel}`;
    state.queueSourceFolder = queueLabel;

    let finalQueue = [];
    let startIndex = safeIdx;

    if (state.isQueueShuffled && list.length > 1) {
      state.preShuffleQueueIds = list.map((t) => t.id);
      const picked = list[safeIdx];
      const others = list.filter((_, idx) => idx !== safeIdx);
      finalQueue = [picked, ...shuffleOthersFresh(others)];
      startIndex = 0;
    } else {
      state.isQueueShuffled = false;
      state.preShuffleQueueIds = [];
      finalQueue = list.slice();
      startIndex = safeIdx;
    }

    let qEntry = state.savedQueues.find((q) => q.sourceKey === sourceKey);
    if (!qEntry) {
      qEntry = {
        id: "q_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        sourceKey,
        title: queueLabel,
        trackIds: finalQueue.map((t) => t.id),
        currentTrackId: finalQueue[startIndex] ? finalQueue[startIndex].id : "",
        positionMs: 0,
        isShuffled: !!state.isQueueShuffled,
        preShuffleIds: state.preShuffleQueueIds.slice(),
        updatedAt: Date.now()
      };
      state.savedQueues.unshift(qEntry);
    } else {
      qEntry.title = queueLabel;
      qEntry.trackIds = finalQueue.map((t) => t.id);
      qEntry.currentTrackId = finalQueue[startIndex] ? finalQueue[startIndex].id : "";
      qEntry.positionMs = 0;
      qEntry.isShuffled = !!state.isQueueShuffled;
      qEntry.preShuffleIds = state.preShuffleQueueIds.slice();
      qEntry.updatedAt = Date.now();
      state.savedQueues = [
        qEntry,
        ...state.savedQueues.filter((q) => q.id !== qEntry.id)
      ];
    }
    state.activeQueueId = qEntry.id;

    engine.setQueueAndPlay(finalQueue, startIndex, true);
    saveQueueSession();
  }

  function switchToSavedQueue(queueId, autoPlay = true, openTracksView = true) {
    const target = state.savedQueues.find((q) => q.id === queueId);
    if (!target) return;
    haptic();

    if (state.activeQueueId && state.activeQueueId !== queueId) {
      syncActiveQueueToSavedList();
    }

    const allMap = new Map(getAllTracks().map((t) => [t.id, t]));
    const tracks = (target.trackIds || []).map((id) => allMap.get(id)).filter(Boolean);
    if (tracks.length === 0) {
      showToast("Треки этой очереди были удалены");
      deleteSavedQueue(queueId);
      return;
    }

    const isAlreadyActive = state.activeQueueId === queueId && engine.queue.length > 0;
    state.activeQueueId = target.id;
    state.queueSourceFolder = target.title || "Очередь";
    state.isQueueShuffled = !!target.isShuffled && tracks.length > 1;
    state.preShuffleQueueIds = Array.isArray(target.preShuffleIds)
      ? target.preShuffleIds.slice()
      : [];

    // Move switched queue to top of recent list
    target.updatedAt = Date.now();
    state.savedQueues = [
      target,
      ...state.savedQueues.filter((q) => q.id !== target.id)
    ];

    if (!isAlreadyActive) {
      const idx = target.currentTrackId
        ? Math.max(0, tracks.findIndex((t) => t.id === target.currentTrackId))
        : 0;
      const resumePos = target.positionMs || 0;
      engine.setQueueAndPlay(tracks, idx, autoPlay);
      if (resumePos > 1500) {
        setTimeout(() => {
          engine.seekTo(resumePos);
        }, 180);
      }
    }

    if (openTracksView) {
      state.libraryFilter = "queue";
      switchTab("library");
    }
    saveQueueSession();
    renderAll();
    showToast(`Очередь: «${target.title}» (${tracks.length} тр.)`);
  }

  function deleteSavedQueue(queueId) {
    haptic();
    const wasActive = state.activeQueueId === queueId;
    state.savedQueues = state.savedQueues.filter((q) => q.id !== queueId);
    saveSavedQueues();

    if (wasActive) {
      if (state.savedQueues.length > 0) {
        const nextQ = state.savedQueues[0];
        const allMap = new Map(getAllTracks().map((t) => [t.id, t]));
        const nextTracks = (nextQ.trackIds || [])
          .map((id) => allMap.get(id))
          .filter(Boolean);
        state.activeQueueId = nextQ.id;
        state.queueSourceFolder = nextQ.title || "Очередь";
        state.isQueueShuffled = !!nextQ.isShuffled && nextTracks.length > 1;
        state.preShuffleQueueIds = Array.isArray(nextQ.preShuffleIds)
          ? nextQ.preShuffleIds.slice()
          : [];
        const idx = nextQ.currentTrackId
          ? Math.max(0, nextTracks.findIndex((t) => t.id === nextQ.currentTrackId))
          : 0;
        engine.setQueueAndPlay(nextTracks, idx, false);
      } else {
        state.activeQueueId = "";
        state.queueSourceFolder = "Нет активной очереди";
        state.isQueueShuffled = false;
        state.preShuffleQueueIds = [];
        engine.setQueueAndPlay([], -1, false);
      }
      saveQueueSession();
    }
    renderAll();
    showToast("Очередь удалена из списка");
  }

  function duplicateActiveQueueSnapshot() {
    if (engine.queue.length === 0) return;
    haptic();
    syncActiveQueueToSavedList();
    const snap = engine.getSnapshot();
    const copyNum = state.savedQueues.length + 1;
    const baseTitle = state.queueSourceFolder || "Очередь";
    const cloned = {
      id: "q_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      sourceKey: "snapshot:" + Date.now(),
      title: `${baseTitle} #${copyNum}`,
      trackIds: engine.queue.map((t) => t.id),
      currentTrackId: snap.track ? snap.track.id : engine.queue[0].id,
      positionMs: snap.positionMs || 0,
      isShuffled: !!state.isQueueShuffled,
      preShuffleIds: state.preShuffleQueueIds.slice(),
      updatedAt: Date.now()
    };
    state.savedQueues.unshift(cloned);
    state.activeQueueId = cloned.id;
    state.queueSourceFolder = cloned.title;
    saveQueueSession();
    renderAll();
    showToast(`Сохранена копия очереди «${cloned.title}»`);
  }

  /**
   * Re-rolls a brand-new random order while keeping Shuffle latched ON
   * and preserving the original pre-shuffle queue for unlatching!
   */
  function reshuffleQueueFresh() {
    haptic();
    if (engine.queue.length <= 1) {
      showToast("В очереди недостаточно треков для перемешивания");
      return;
    }
    if (!state.isQueueShuffled || state.preShuffleQueueIds.length === 0) {
      state.preShuffleQueueIds = engine.queue.map((t) => t.id);
      state.isQueueShuffled = true;
    }

    const snap = engine.getSnapshot();
    const curId = snap.track ? snap.track.id : "";
    const curIdx = curId
      ? Math.max(0, engine.queue.findIndex((t) => t.id === curId))
      : Math.max(0, engine.currentIndex);
    const currentTrack = engine.queue[curIdx] || engine.queue[0];
    const others = engine.queue.filter((_, idx) => idx !== curIdx);
    const newQueue = [currentTrack, ...shuffleOthersFresh(others)];

    engine.updateQueueWithoutInterrupting(newQueue, 0);
    syncNativeWidgetShuffle();
    saveQueueSession();
    renderAll();

    const nextTitle = newQueue[1] ? newQueue[1].title : "";
    showToast(
      nextTitle
        ? `🎲 Новый порядок! Далее: ${nextTitle}`
        : "🎲 Собран новый случайный порядок"
    );
  }

  /**
   * Latched (toggleable) Shuffle button:
   * - 1st press: latches button ON ("зажата"), saves pre-shuffle queue order,
   *   and builds a guaranteed brand-new random queue with current track at #1.
   * - 2nd press: unlatches button OFF and restores the exact pre-shuffle queue
   *   order without interrupting playback!
   */
  function toggleShuffleQueue() {
    if (!state.isQueueShuffled) {
      if (engine.queue.length <= 1) {
        haptic();
        showToast("В очереди недостаточно треков для перемешивания");
        return;
      }
      state.preShuffleQueueIds = engine.queue.map((t) => t.id);
      state.isQueueShuffled = true;
      reshuffleQueueFresh();
    } else {
      haptic();
      const snap = engine.getSnapshot();
      const curId = snap.track ? snap.track.id : "";

      const currentQueueMap = new Map();
      for (const t of engine.queue) {
        currentQueueMap.set(t.id, t);
      }

      const restored = [];
      const seen = new Set();
      for (const id of state.preShuffleQueueIds) {
        if (seen.has(id)) continue;
        const item = currentQueueMap.get(id);
        if (item && !isTrackDeleted(item)) {
          restored.push(item);
          seen.add(id);
        }
      }
      for (const t of engine.queue) {
        if (!seen.has(t.id)) {
          restored.push(t);
          seen.add(t.id);
        }
      }

      state.isQueueShuffled = false;
      state.preShuffleQueueIds = [];

      if (restored.length > 0) {
        const newIdx = curId
          ? Math.max(0, restored.findIndex((t) => t.id === curId))
          : 0;
        engine.updateQueueWithoutInterrupting(restored, newIdx);
      }
      syncNativeWidgetShuffle();
      saveQueueSession();
      renderAll();
      showToast("↩ Возвращена исходная очередь до перемешивания");
    }
  }

  function syncNativeWidgetShuffle() {
    if (window.SonoraAndroid && window.SonoraAndroid.setWidgetShuffleState) {
      try {
        window.SonoraAndroid.setWidgetShuffleState(
          !!state.isQueueShuffled,
          JSON.stringify(state.preShuffleQueueIds || [])
        );
      } catch (_) {}
    }
  }

  function cycleRepeatMode() {
    haptic();
    const order = ["all", "one", "off"];
    const next = order[(order.indexOf(engine.repeatMode) + 1) % order.length];
    engine.setRepeatMode(next);
    const labels = {
      all: "Повтор всех",
      one: "Повтор одного",
      off: "Без повтора"
    };
    showToast(labels[next]);
    renderPlayerControls();
  }

  function setExtendedVolumeUiAndEngine(val) {
    const clamped = Math.max(-100, Math.min(200, Math.round(val)));
    state.prefs.extendedVolume = clamped;
    savePrefs();
    engine.setExtendedVolume(clamped);
    renderVolumeUi();
  }

  function renderVolumeUi() {
    const val =
      typeof state.prefs.extendedVolume === "number" ? state.prefs.extendedVolume : 100;
    const slider = document.getElementById("vol-extended-slider");
    const badge = document.getElementById("vol-value-badge");
    const miniPill = document.getElementById("vol-mini-pill");

    if (slider) {
      if (Number(slider.value) !== val) {
        slider.value = String(val);
      }
      const volPct = ((val + 100) / 300) * 100;
      slider.style.setProperty("--vol-pct", `${Math.max(0, Math.min(100, volPct)).toFixed(2)}%`);
    }
    if (miniPill) {
      if (val === 100) {
        miniPill.style.display = "none";
      } else {
        miniPill.style.display = "inline-block";
        miniPill.textContent = val > 100 ? `+${val - 100}` : String(val);
      }
    }
    if (!badge) return;

    badge.classList.remove("zone-minus", "zone-normal", "zone-plus");
    if (val < 0) {
      badge.classList.add("zone-minus");
      badge.textContent = val === -100 ? "-100 (Без звука)" : `${val} (Тихий минус)`;
    } else if (val === 0) {
      badge.classList.add("zone-minus");
      badge.textContent = "-0 / 0 (Мин.)";
    } else if (val <= 100) {
      badge.classList.add("zone-normal");
      badge.textContent = `${val}`;
    } else {
      badge.classList.add("zone-plus");
      badge.textContent = `+${val - 100} (Усиление)`;
    }
  }

  function toggleFavorite(trackId) {
    if (!trackId) return false;
    haptic();
    let nowFav = false;
    if (state.favorites.has(trackId)) {
      state.favorites.delete(trackId);
      showToast("Убрано из Избранного");
    } else {
      state.favorites.add(trackId);
      nowFav = true;
      showToast("Добавлено в Избранное");
    }
    saveFavorites();
    renderAll();
    return nowFav;
  }

  // ==================== MULTI-SELECT ====================

  function isFolderListViewActive() {
    return (
      state.activeTab === "library" &&
      state.libraryFilter === "folders" &&
      !state.libraryGroupSelection
    );
  }

  function syncSelectedIdsFromFolders() {
    state.selectedIds.clear();
    if (state.selectedFolders.size === 0) return;
    const allTracks = getAllTracks();
    for (const t of allTracks) {
      const fname = t.folder || "Музыка";
      if (state.selectedFolders.has(fname)) {
        state.selectedIds.add(t.id);
      }
    }
  }

  function setSelectionMode(on, initialTrackId = null, initialFolderName = null) {
    haptic();
    state.selectionMode = !!on;
    state.selectedIds.clear();
    state.selectedFolders.clear();
    if (on && initialFolderName) {
      state.selectedFolders.add(initialFolderName);
      syncSelectedIdsFromFolders();
    } else if (on && initialTrackId) {
      state.selectedIds.add(initialTrackId);
    }
    updateSelectionHeaderUi();
    renderLibraryTab();
  }

  function toggleSelectFolder(folderName) {
    if (!folderName) return;
    haptic();
    if (state.selectedFolders.has(folderName)) {
      state.selectedFolders.delete(folderName);
    } else {
      state.selectedFolders.add(folderName);
    }
    syncSelectedIdsFromFolders();
    updateSelectionHeaderUi();
    renderLibraryTab();
  }

  function toggleSelectTrack(trackId) {
    haptic();
    if (state.selectedIds.has(trackId)) {
      state.selectedIds.delete(trackId);
    } else {
      state.selectedIds.add(trackId);
    }
    updateSelectionHeaderUi();
    renderLibraryTab();
  }

  function updateSelectionHeaderUi() {
    const modeBtn = document.getElementById("btn-toggle-select-mode");
    const bulkBar = document.getElementById("bulk-action-bar");
    const countEl = document.getElementById("bulk-selected-count");

    if (modeBtn) {
      modeBtn.classList.toggle("active", state.selectionMode);
      modeBtn.innerHTML = state.selectionMode
        ? "Готово"
        : `<span class="inline-vec-icon" style="margin-right:4px;">${UI_ICONS.checkBox.replace(
            'width="17" height="17"',
            'width="14" height="14"'
          )}</span>Выбрать`;
    }
    if (bulkBar) {
      bulkBar.classList.toggle("visible", state.selectionMode);
    }
    if (countEl) {
      if (isFolderListViewActive()) {
        countEl.textContent = `Папок: ${state.selectedFolders.size} (${state.selectedIds.size} тр.)`;
      } else {
        countEl.textContent = `Выбрано: ${state.selectedIds.size}`;
      }
    }
  }

  function getCurrentlyVisibleLibraryTracks() {
    if (state.libraryFilter === "queue") {
      return getFilteredQueueEntries().map((e) => e.track);
    }
    return getFilteredSortedTracks();
  }

  // ==================== DELETE & MOVE ====================

  function removeTracksFromLibrary(trackIds) {
    if (!trackIds || trackIds.length === 0) return;
    const idSet = new Set(trackIds);

    let editsChanged = false;
    for (const id of idSet) {
      const tr = findTrackById(id);
      state.deletedKeys.add(id);
      if (tr && tr.uri) state.deletedKeys.add(tr.uri);
      if (tr && tr.safUri) state.deletedKeys.add(tr.safUri);
      state.favorites.delete(id);
      if (state.trackEdits[id]) {
        delete state.trackEdits[id];
        editsChanged = true;
      }
    }
    saveDeletedKeys();
    saveFavorites();
    if (editsChanged) saveTrackEdits();
    pruneOrphanCustomCovers();

    state.userTracks = state.userTracks.filter((t) => !idSet.has(t.id));
    saveUserTracks();

    for (const pl of state.playlists) {
      pl.trackIds = pl.trackIds.filter((id) => !idSet.has(id));
    }
    savePlaylists();

    for (const sq of state.savedQueues) {
      sq.trackIds = (sq.trackIds || []).filter((id) => !idSet.has(id));
      sq.preShuffleIds = (sq.preShuffleIds || []).filter((id) => !idSet.has(id));
    }
    state.savedQueues = state.savedQueues.filter(
      (sq) => Array.isArray(sq.trackIds) && sq.trackIds.length > 0
    );
    saveSavedQueues();

    if (state.preShuffleQueueIds.length > 0) {
      state.preShuffleQueueIds = state.preShuffleQueueIds.filter((id) => !idSet.has(id));
    }

    const curSnap = engine.getSnapshot();
    const wasPlayingRemoved = curSnap.track && idSet.has(curSnap.track.id);
    const remainingQueue = engine.queue.filter((t) => !idSet.has(t.id));

    if (remainingQueue.length <= 1) {
      state.isQueueShuffled = false;
      state.preShuffleQueueIds = [];
    }

    if (remainingQueue.length === 0) {
      engine.setQueueAndPlay([], -1, false);
    } else if (wasPlayingRemoved) {
      engine.setQueueAndPlay(remainingQueue, 0, curSnap.playing);
    } else {
      const newCurIdx = curSnap.track
        ? Math.max(0, remainingQueue.findIndex((t) => t.id === curSnap.track.id))
        : 0;
      engine.updateQueueWithoutInterrupting(remainingQueue, newCurIdx);
    }
    saveQueueSession();

    if (state.selectionMode) {
      setSelectionMode(false);
    }
    renderedTrackKey = "";
    renderAll();
  }

  function triggerMoveTracksFlow(trackIds) {
    const tracks = trackIds.map((id) => findTrackById(id)).filter(Boolean);
    if (tracks.length === 0) return;

    const nativeDeviceTracks = tracks.filter(
      (t) => !t.isBundled && (t.safUri || t.uri || "").startsWith("content://")
    );

    if (
      window.SonoraAndroid &&
      window.SonoraAndroid.moveTracksToFolder &&
      nativeDeviceTracks.length > 0
    ) {
      state.contextTrackIds = trackIds.slice();
      const uris = nativeDeviceTracks.map((t) => t.safUri || t.uri);
      closeModal();
      window.SonoraAndroid.moveTracksToFolder(JSON.stringify(uris));
    } else {
      state.contextTrackIds = trackIds.slice();
      openModal("moveFolderWeb");
    }
  }

  // ==================== IMPORT & ANDROID CALLBACKS (WITH FULL DEDUPLICATION) ====================

  function mergeImportedTracks(incoming, sourceLabel, silent = false) {
    if (!Array.isArray(incoming) || incoming.length === 0) {
      if (!silent) {
        showToast("Аудиофайлы не найдены — попробуйте «Выбрать папку с треками»");
      }
      return;
    }

    const filteredIncoming = silent
      ? incoming.filter(
          (raw) =>
            !state.deletedKeys.has(raw.id) &&
            !(raw.uri && state.deletedKeys.has(raw.uri))
        )
      : incoming;

    if (filteredIncoming.length === 0) {
      return;
    }

    const beforeCount = state.userTracks.length;
    for (const raw of filteredIncoming) {
      if (!silent) {
        state.deletedKeys.delete(raw.id);
        if (raw.uri) state.deletedKeys.delete(raw.uri);
      }
      if (raw.lyrics && String(raw.lyrics).trim() && !state.lyricsMap[raw.id]) {
        setTrackLyricsEntry(raw, {
          raw: String(raw.lyrics).trim(),
          mode: hasLrcTimestamps(raw.lyrics) ? "lrc" : "auto",
          offsetMs: 0,
          source: raw.lyricsSource || sourceLabel || "Теги файла"
        });
      }
    }
    if (!silent) {
      saveDeletedKeys();
    }

    // Combine existing + incoming and deduplicate across MediaStore & SAF fingerprints!
    state.userTracks = deduplicateTracksArray([...state.userTracks, ...filteredIncoming]);
    saveUserTracks();
    saveFavorites();
    savePlaylists();

    const netAdded = Math.max(0, state.userTracks.length - beforeCount);

    if (!engine.getSnapshot().track) {
      const all = getAllTracks();
      if (all.length > 0) {
        state.queueSourceFolder = "Все треки";
        engine.setQueueAndPlay(all, 0, false);
        ensureActiveQueueRecorded("Все треки", "all:Все треки");
      }
    }
    renderAll();
    if (!silent || netAdded > 0) {
      showToast(
        netAdded > 0
          ? `${sourceLabel}: новых треков — ${netAdded} (без дубликатов)`
          : `Синхронизировано без дубликатов (всего ${state.userTracks.length} тр.)`
      );
    }
  }

  window.onAndroidScanComplete = function (tracks, silent) {
    document.getElementById("settings-btn-scan-device")?.classList.remove("loading");
    mergeImportedTracks(tracks, "Сканирование", !!silent);
    scheduleAutoCoverRecovery(450);
    scheduleLegacyTrackCoversEmbedMigration(950);
  };

  window.onAndroidPermissionDenied = function (permanentlyDenied) {
    document.getElementById("settings-btn-scan-device")?.classList.remove("loading");
    if (permanentlyDenied && window.SonoraAndroid && window.SonoraAndroid.openAppPermissionSettings) {
      openModal("audioPermBlocked");
    } else {
      showToast("Разрешите доступ к аудио или выберите файлы вручную");
    }
  };

  window.onAndroidFilesAdded = function (tracks) {
    mergeImportedTracks(tracks, "Импорт");
  };

  window.onAndroidExternalPlay = function (tracks) {
    if (Array.isArray(tracks) && tracks.length > 0) {
      mergeImportedTracks(tracks, "Открыт файл");
      playTrackFromList(tracks, 0, "Открытый файл");
      switchTab("player");
    }
  };

  window.onAndroidMoveComplete = function (res) {
    if (!res || !Array.isArray(res.moved) || res.moved.length === 0) {
      showToast("Перемещение отменено или папка недоступна для записи");
      return;
    }
    const folderName = res.folderName || "Новая папка";
    const movedMap = new Map();
    for (const entry of res.moved) {
      movedMap.set(entry.oldUri, entry.newTrack);
    }

    state.userTracks = deduplicateTracksArray(
      state.userTracks.map((t) => {
        if (movedMap.has(t.uri)) return movedMap.get(t.uri);
        if (t.safUri && movedMap.has(t.safUri)) return movedMap.get(t.safUri);
        return t;
      })
    );
    saveUserTracks();

    const updatedQ = engine.queue.map((t) => {
      if (movedMap.has(t.uri)) return movedMap.get(t.uri);
      if (t.safUri && movedMap.has(t.safUri)) return movedMap.get(t.safUri);
      return t;
    });
    engine.updateQueueWithoutInterrupting(updatedQ, engine.currentIndex);

    if (state.selectionMode) setSelectionMode(false);
    renderAll();
    showToast(`Перемещено в «${folderName}»: ${res.moved.length} тр.`);
  };

  window.onAndroidPrivateStorageMigrated = function (report) {
    const migratedList = report && Array.isArray(report.migrated) ? report.migrated : [];
    let freedBytes = Number((report && report.freedBytes) || 0);

    if (migratedList.length > 0) {
      const uriToNewTrack = new Map();
      const idRemap = new Map();

      for (const entry of migratedList) {
        if (entry && entry.oldUri && entry.newTrack) {
          uriToNewTrack.set(entry.oldUri, entry.newTrack);
        }
      }

      for (const t of state.userTracks) {
        const hit =
          uriToNewTrack.get(t.uri) || (t.safUri ? uriToNewTrack.get(t.safUri) : null);
        if (hit && t.id !== hit.id) {
          idRemap.set(t.id, hit.id);
        }
      }

      if (idRemap.size > 0) {
        let favChanged = false;
        for (const [oldId, newId] of idRemap.entries()) {
          if (state.favorites.has(oldId)) {
            state.favorites.delete(oldId);
            state.favorites.add(newId);
            favChanged = true;
          }
          if (state.trackEdits[oldId]) {
            const prevEd = Object.assign({}, state.trackEdits[oldId]);
            delete state.trackEdits[oldId];
            if (Object.keys(prevEd).length > 0) {
              state.trackEdits[newId] = Object.assign(
                {},
                state.trackEdits[newId] || {},
                prevEd
              );
            }
          }
        }
        if (favChanged) saveFavorites();
        saveTrackEdits();

        for (const pl of state.playlists) {
          pl.trackIds = (pl.trackIds || []).map((id) => idRemap.get(id) || id);
        }
        savePlaylists();

        for (const sq of state.savedQueues) {
          sq.trackIds = (sq.trackIds || []).map((id) => idRemap.get(id) || id);
          sq.preShuffleIds = (sq.preShuffleIds || []).map((id) => idRemap.get(id) || id);
        }
        saveSavedQueues();
      }

      state.userTracks = deduplicateTracksArray(
        state.userTracks.map((t) => {
          if (uriToNewTrack.has(t.uri)) return uriToNewTrack.get(t.uri);
          if (t.safUri && uriToNewTrack.has(t.safUri)) return uriToNewTrack.get(t.safUri);
          return t;
        })
      );
      saveUserTracks();

      const updatedQ = engine.queue.map((t) => {
        if (uriToNewTrack.has(t.uri)) return uriToNewTrack.get(t.uri);
        if (t.safUri && uriToNewTrack.has(t.safUri)) return uriToNewTrack.get(t.safUri);
        return t;
      });
      engine.updateQueueWithoutInterrupting(updatedQ, engine.currentIndex);
    }

    freedBytes += pruneOrphanCustomCovers();
    if (migratedList.length > 0) {
      renderAll();
    }
    if (freedBytes >= 512 * 1024) {
      const mb = (freedBytes / (1024 * 1024)).toFixed(1);
      showToast(`Освобождено ${mb} МБ памяти приложения`);
    }
    scheduleAutoCoverRecovery(500);
  };

  let coverRecoveryTimer = null;
  let coverRecoveryManualMode = false;
  let coverRecoveryRenderTimer = null;
  let coverRecoveryDirty = false;

  function isDownloadedOrRecoverableTrack(tr) {
    if (!tr || tr.isBundled || state.deletedKeys.has(tr.id)) return false;
    if (!tr.uri || (!tr.uri.startsWith("content://") && !tr.uri.startsWith("file://"))) {
      return false;
    }
    const folder = String(tr.folder || "").toLowerCase();
    const album = String(tr.album || "").toLowerCase();
    const art = String(tr.artUrl || "");
    if (
      folder === "скачанные треки" ||
      folder === "sonora downloads" ||
      folder === "из видео"
    ) {
      return true;
    }
    if (
      album.includes("youtube") ||
      album.includes("soundcloud") ||
      album.includes("bandcamp") ||
      album.includes("hitmo") ||
      album.includes("скачанные") ||
      album.includes("из видео")
    ) {
      return true;
    }
    if (!art || art.includes("dl_cov_") || art.includes("ve_cov_")) {
      return true;
    }
    return false;
  }

  function scheduleAutoCoverRecovery(delayMs = 900) {
    if (
      !window.SonoraAndroid ||
      typeof window.SonoraAndroid.restoreMissingCovers !== "function"
    ) {
      return;
    }
    if (coverRecoveryTimer) clearTimeout(coverRecoveryTimer);
    coverRecoveryTimer = setTimeout(() => {
      coverRecoveryTimer = null;
      runMissingCoversRecovery(false);
    }, delayMs);
  }

  function runMissingCoversRecovery(manualTrigger = false) {
    if (
      !window.SonoraAndroid ||
      typeof window.SonoraAndroid.restoreMissingCovers !== "function"
    ) {
      if (manualTrigger) {
        showToast("Восстановление обложек доступно в Android-приложении Sonora");
      }
      return;
    }

    const candidates = [];
    for (const raw of state.userTracks || []) {
      if (!raw || state.deletedKeys.has(raw.id)) continue;
      if (!manualTrigger && !isDownloadedOrRecoverableTrack(raw)) continue;
      if (
        manualTrigger &&
        (!raw.uri || (!raw.uri.startsWith("content://") && !raw.uri.startsWith("file://")))
      ) {
        continue;
      }

      const ov = state.trackEdits[raw.id];
      const ovFn = ov && ov.artUrl ? extractCustomCoverFileName(ov.artUrl) : "";
      // Respect user-chosen manual gallery covers (cov_*) unless manual recheck finds them missing
      if (ovFn && !ovFn.startsWith("dl_cov_") && !ovFn.startsWith("ve_cov_") && !manualTrigger) {
        continue;
      }

      const eff = applyTrackEditsToItem(raw) || raw;
      candidates.push({
        id: raw.id,
        uri: raw.uri,
        albumId: Number(raw.albumId || -1),
        artUrl: String(eff.artUrl || raw.artUrl || ""),
        title: String(eff.title || raw.title || ""),
        artist: String(eff.artist || raw.artist || ""),
        album: String(eff.album || raw.album || ""),
        fileName: String(raw.fileName || "")
      });
    }

    if (candidates.length === 0) {
      if (manualTrigger) {
        showToast("Нет скачанных или локальных треков для проверки обложек");
      }
      return;
    }

    coverRecoveryManualMode = Boolean(manualTrigger);
    if (manualTrigger) {
      document.getElementById("files-btn-restore-covers")?.classList.add("loading");
      showToast(`Проверка и восстановление обложек (${candidates.length} тр.)…`);
    }
    try {
      window.SonoraAndroid.restoreMissingCovers(
        JSON.stringify(candidates),
        Boolean(manualTrigger)
      );
    } catch (_) {
      document.getElementById("files-btn-restore-covers")?.classList.remove("loading");
    }
  }

  window.onAndroidCoverRestoreEvent = function (ev) {
    if (!ev || typeof ev !== "object") return;
    if (ev.status === "busy") {
      if (coverRecoveryManualMode && ev.message) showToast(ev.message);
      return;
    }

    if (ev.status === "restored" && ev.id && ev.artUrl) {
      let matched = false;
      for (const tr of state.userTracks) {
        if (tr && tr.id === ev.id) {
          tr.artUrl = ev.artUrl;
          matched = true;
          break;
        }
      }
      if (ev.artUrl.includes("/custom_art/")) {
        state.trackEdits[ev.id] = Object.assign(
          {},
          state.trackEdits[ev.id] || {},
          { artUrl: ev.artUrl }
        );
      } else {
        const ov = state.trackEdits[ev.id];
        if (ov && ov.artUrl) {
          const fn = extractCustomCoverFileName(ov.artUrl);
          if (!fn || fn.startsWith("dl_cov_") || fn.startsWith("ve_cov_")) {
            delete ov.artUrl;
            if (Object.keys(ov).length === 0) {
              delete state.trackEdits[ev.id];
            }
          }
        }
      }
      if (Array.isArray(engine.queue) && engine.queue.length > 0) {
        let queueTouched = false;
        const nextQueue = engine.queue.map((qt) => {
          if (qt && qt.id === ev.id) {
            queueTouched = true;
            return Object.assign({}, qt, { artUrl: ev.artUrl });
          }
          return qt;
        });
        if (queueTouched) {
          engine.updateQueueWithoutInterrupting(nextQueue, engine.currentIndex);
        }
      }
      if (matched) {
        coverRecoveryDirty = true;
        if (!coverRecoveryRenderTimer) {
          coverRecoveryRenderTimer = setTimeout(() => {
            coverRecoveryRenderTimer = null;
            renderAll();
          }, 320);
        }
      }
      return;
    }

    if (ev.status === "done") {
      document.getElementById("files-btn-restore-covers")?.classList.remove("loading");
      if (coverRecoveryRenderTimer) {
        clearTimeout(coverRecoveryRenderTimer);
        coverRecoveryRenderTimer = null;
      }
      if (coverRecoveryDirty) {
        coverRecoveryDirty = false;
        saveUserTracks();
        saveTrackEdits();
        pruneOrphanCustomCovers();
        renderAll();
      }
      const restored = Number(ev.restoredCount || 0);
      if (coverRecoveryManualMode) {
        coverRecoveryManualMode = false;
        if (restored > 0) {
          showToast(`🖼️ Восстановлено обложек: ${restored}`);
        } else if (!ev.online) {
          showToast("Вшитые обложки проверены. Для .ogg треков включите интернет");
        } else {
          showToast("Все доступные обложки уже на месте");
        }
      } else if (restored > 0) {
        showToast(`🖼️ Обложки треков восстановлены: ${restored}`);
      }
    }
  };

  window.onAndroidDeleteResult = function (ok) {
    if (ok) {
      const idsToRemove = state.contextTrackIds.slice();
      removeTracksFromLibrary(idsToRemove);
      showToast("Файлы удалены с устройства");
    } else {
      showToast("Удаление с устройства отменено");
    }
  };

  function triggerCoverPickForTracks(trackIds, mode = "direct") {
    const ids = Array.isArray(trackIds) ? trackIds.filter(Boolean) : [];
    if (ids.length === 0) return;
    haptic();
    state.coverPickContext = {
      mode, // 'direct' | 'editForm'
      trackIds: ids.slice(),
      playlistId: null,
      rawDataUrl: ""
    };
    state.contextTrackIds = ids.slice();
    if (window.SonoraAndroid && window.SonoraAndroid.pickCoverImage) {
      window.SonoraAndroid.pickCoverImage();
    } else {
      document.getElementById("cover-file-input")?.click();
    }
  }

  function triggerCoverPickForPlaylist(playlistId) {
    if (!playlistId) return;
    haptic();
    state.coverPickContext = {
      mode: "playlist",
      trackIds: [],
      playlistId,
      rawDataUrl: ""
    };
    if (window.SonoraAndroid && window.SonoraAndroid.pickCoverImage) {
      window.SonoraAndroid.pickCoverImage();
    } else {
      document.getElementById("cover-file-input")?.click();
    }
  }

  function applyConfirmedCover(croppedDataUrl) {
    const ctx = state.coverPickContext || {
      mode: state.activeModal === "editTracks" ? "editForm" : "direct",
      trackIds: state.contextTrackIds.slice(),
      playlistId: null
    };

    if (ctx.mode === "videoExtract") {
      state.ve.coverDataUrl = croppedDataUrl || "";
      if (ctx.rawDataUrl) {
        state.ve.rawFrameDataUrl = ctx.rawDataUrl;
      }
      state.ve.selectedSource = ctx.veSource || "gallery";
      state.ve.coverLabel = ctx.veLabel || "Своя обложка (обрезана)";
      state.coverPickContext = null;
      closeModal();
      renderDownloadsTab();
      showToast("✓ Обложка для будущего трека выбрана!");
      return;
    }

    if (ctx.mode === "playlist" && ctx.playlistId) {
      const finalUrl = persistCoverDataUrl(croppedDataUrl);
      if (!finalUrl) {
        showToast("Не удалось сохранить обложку");
        return;
      }
      const pl = state.playlists.find((p) => p.id === ctx.playlistId);
      if (pl) {
        pl.artUrl = finalUrl;
        savePlaylists();
      }
      state.coverPickContext = null;
      renderedTrackKey = "";
      closeModal();
      renderAll();
      showToast("✓ Обложка плейлиста сохранена!");
      return;
    }

    const ids =
      ctx.trackIds && ctx.trackIds.length > 0
        ? ctx.trackIds
        : state.contextTrackIds.slice();

    // Inside "Обложка и теги": keep cover strictly in RAM until "Сохранить" embeds it into the audio file!
    if (ctx.mode === "editForm") {
      if (!croppedDataUrl) {
        showToast("Не удалось подготовить обложку");
        return;
      }
      state.pendingEditCoverUrl = croppedDataUrl;
      state.pendingEditRawCoverUrl = ctx.rawDataUrl || croppedDataUrl;
      state.contextTrackIds = ids.slice();
      state.coverPickContext = null;
      openModal("editTracks");
      renderAll();
      showToast("✓ Обложка выбрана — нажмите «Сохранить изменения»");
      return;
    }

    // Direct quick cover pick: embed directly into audio track files on Android (zero private storage bloat!)
    if (
      window.SonoraAndroid &&
      typeof window.SonoraAndroid.embedTracksMetadataAndCover === "function"
    ) {
      const embedTargets = [];
      for (const id of ids) {
        const tr = findTrackById(id);
        const raw = (state.userTracks || []).find((u) => u && u.id === id);
        const uri = (raw && raw.uri) || (tr && tr.uri) || "";
        if (!uri || (tr && tr.isBundled)) continue;
        embedTargets.push({
          id,
          uri,
          safUri: (raw && raw.safUri) || "",
          albumId: raw && typeof raw.albumId === "number" ? raw.albumId : -1,
          fileName: (raw && raw.fileName) || (tr && tr.fileName) || "",
          title: (tr && tr.title) || "",
          artist: (tr && tr.artist) || "",
          album: (tr && tr.album) || "",
          oldArtUrl: (tr && tr.artUrl) || ""
        });
      }
      state.coverPickContext = null;
      if (state.selectionMode) setSelectionMode(false);
      closeModal();
      if (embedTargets.length > 0) {
        showToast("⏳ Вшиваем обложку в аудиофайл...");
        embedMetadataAndCoversIntoFilesNative({
          coverAction: "set",
          coverDataUrl: croppedDataUrl,
          tracks: embedTargets
        }).then((res) => {
          if (res && res.ok && Array.isArray(res.items) && res.items.length > 0) {
            applyEmbeddedTrackResultsToState(res.items);
            renderedTrackKey = "";
            renderAll();
            showToast("✓ Обложка вшита в аудиофайл!");
          } else if (res && res.denied) {
            showToast("Разрешите изменение аудиофайла для вшивания обложки");
          } else {
            showToast("Не удалось вшить обложку в этот формат файла");
          }
        });
        return;
      }
    }

    // Browser preview / bundled demo fallback (in-memory data URL only)
    for (const id of ids) {
      const curEdit = Object.assign({}, state.trackEdits[id] || {});
      curEdit.artUrl = croppedDataUrl;
      state.trackEdits[id] = curEdit;
      const qt = engine.queue.find((q) => q.id === id);
      if (qt) qt.artUrl = croppedDataUrl;
    }
    saveTrackEdits();
    renderedTrackKey = "";
    state.coverPickContext = null;
    if (state.selectionMode) setSelectionMode(false);
    closeModal();
    renderAll();
    showToast("✓ Обложка успешно изменена!");
  }

  window.onAndroidCoverPicked = function (dataUrl) {
    if (!dataUrl) return;
    if (!state.coverPickContext) {
      const fallbackIds =
        state.contextTrackIds && state.contextTrackIds.length > 0
          ? state.contextTrackIds.slice()
          : engine.getSnapshot().track
          ? [engine.getSnapshot().track.id]
          : [];
      state.coverPickContext = {
        mode: state.activeModal === "editTracks" ? "editForm" : "direct",
        trackIds: fallbackIds,
        playlistId: null,
        rawDataUrl: dataUrl
      };
    } else {
      state.coverPickContext.rawDataUrl = dataUrl;
    }
    // Immediately open the Square Cover Crop & Checkmark (✓) Confirmation modal!
    openModal("coverCropConfirm");
  };

  window.onAndroidCoverSaved = function (ok) {
    if (ok) {
      showToast("✓ Обложка сохранена в Галерею (Pictures/Sonora)");
    } else {
      showToast("У этого трека нет обложки для скачивания");
    }
  };

  async function downloadTrackCover(track, overrideArtUrl) {
    haptic();
    if (!track) return;
    const rawArt =
      overrideArtUrl !== undefined ? overrideArtUrl : track.artUrl || "";
    const cleanArt =
      rawArt && rawArt !== "__none__"
        ? String(rawArt)
            .replace(/([?&])thumb=1(&|$)/, (_, p1, p2) => (p2 ? p1 : ""))
            .replace(/[?&]$/, "")
        : "";
    const hasArt = !!cleanArt;
    const hasNativeUri = !!(window.SonoraAndroid && track.uri);

    if (!hasArt && !hasNativeUri) {
      showToast("У этого трека нет обложки для скачивания");
      return;
    }

    const artistStr = String(track.artist || "").trim();
    const hasKnownArtist =
      artistStr &&
      artistStr !== "Неизвестный исполнитель" &&
      artistStr !== "Unknown Artist";
    const titleStr = String(track.title || "Track").trim() || "Track";
    const safeBase =
      `${hasKnownArtist ? `${artistStr} - ` : ""}${titleStr} (Cover)`
        .replace(/[\\/:*?"<>|\x00-\x1F]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 95) || "Sonora_Cover";

    if (
      window.SonoraAndroid &&
      typeof window.SonoraAndroid.saveCoverToGallery === "function"
    ) {
      window.SonoraAndroid.saveCoverToGallery(
        cleanArt,
        track.uri || "",
        String(track.albumId != null ? track.albumId : -1),
        safeBase
      );
      return;
    }

    if (!hasArt) {
      showToast("У этого трека нет обложки для скачивания");
      return;
    }

    try {
      let resolvedUrl = cleanArt;
      if (
        resolvedUrl.startsWith("idb:") &&
        window.SonoraThemeManager &&
        typeof window.SonoraThemeManager.resolveWallpaperRef === "function"
      ) {
        resolvedUrl = window.SonoraThemeManager.resolveWallpaperRef(resolvedUrl);
      }
      const resp = await fetch(resolvedUrl);
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const blob = await resp.blob();
      if (!blob || blob.size === 0) throw new Error("Empty image");
      const mime = (blob.type || "").toLowerCase();
      const ext = mime.includes("png")
        ? ".png"
        : mime.includes("webp")
        ? ".webp"
        : ".jpg";
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = `${safeBase}${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 4000);
      showToast("✓ Обложка скачана");
    } catch (_) {
      showToast("Не удалось сохранить обложку");
    }
  }

  let _coverZoomKeyHandler = null;

  function isCoverZoomOpen() {
    return !!document.getElementById("sonora-cover-zoom-overlay");
  }

  function closeCoverZoomLightbox() {
    const existing = document.getElementById("sonora-cover-zoom-overlay");
    if (existing) existing.remove();
    if (_coverZoomKeyHandler) {
      window.removeEventListener("keydown", _coverZoomKeyHandler, true);
      _coverZoomKeyHandler = null;
    }
  }

  function bindHoldToEnlargeCover(el, onHold, holdMs = 270) {
    if (!el || typeof onHold !== "function") return;
    let holdTimer = null;
    let startX = 0;
    let startY = 0;
    let holdFired = false;

    const clearHold = () => {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
    };

    el.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
    });

    el.addEventListener(
      "click",
      (ev) => {
        if (el.__suppressClickUntil && performance.now() < el.__suppressClickUntil) {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          el.__suppressClickUntil = 0;
        }
      },
      true
    );

    el.addEventListener("pointerdown", (ev) => {
      if (ev.button !== undefined && ev.button !== 0) return;
      clearHold();
      holdFired = false;
      startX = ev.clientX;
      startY = ev.clientY;
      holdTimer = setTimeout(() => {
        holdTimer = null;
        holdFired = true;
        el.__suppressClickUntil = performance.now() + 900;
        haptic();
        onHold();
      }, holdMs);
    });

    el.addEventListener("pointermove", (ev) => {
      if (!holdTimer) return;
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 10) {
        clearHold();
      }
    });

    const endHold = () => {
      clearHold();
      if (holdFired) {
        el.__suppressClickUntil = performance.now() + 500;
        holdFired = false;
      }
    };
    el.addEventListener("pointerup", endHold);
    el.addEventListener("pointercancel", endHold);
    el.addEventListener("pointerleave", clearHold);
  }

  function upgradePreviewArtUrl(url) {
    if (!url || typeof url !== "string") return "";
    if (
      url.startsWith("idb:") &&
      window.SonoraThemeManager &&
      typeof window.SonoraThemeManager.resolveWallpaperRef === "function"
    ) {
      url = window.SonoraThemeManager.resolveWallpaperRef(url) || "";
    }
    return url
      .replace(/([?&])thumb=1(&|$)/, (_, p1, p2) => (p2 ? p1 : ""))
      .replace(/[?&]$/, "")
      .replace(/\/100x100bb\./i, "/600x600bb.")
      .replace(/\/250x250-000000-80-0-0\./i, "/1000x1000-000000-80-0-0.")
      .replace(/-large\.(jpg|jpeg|png)/i, "-t500x500.$1");
  }

  function openCoverZoomLightbox(opts) {
    const items = Array.isArray(opts && opts.items)
      ? opts.items.filter(
          (x) => x && (x.artUrl || x.thumbUrl || x.customHtml)
        )
      : [];
    if (items.length === 0) return;
    closeCoverZoomLightbox();

    let curIdx = Math.max(0, Math.min(items.length - 1, Number(opts.startIndex) || 0));
    let busy = false;
    const en = isAppEnglish();

    const overlay = document.createElement("div");
    overlay.id = "sonora-cover-zoom-overlay";
    overlay.className = "cover-zoom-overlay";

    const renderSlide = () => {
      const it = items[curIdx] || items[0];
      const hdSrc = upgradePreviewArtUrl(it.artUrl || it.thumbUrl || "");
      const thumbSrc = upgradePreviewArtUrl(it.thumbUrl || "") || hdSrc;
      const hasImgSrc = Boolean(hdSrc);
      const srcName = it.source || it.platformName || "HD";
      const mainTitle = it.title || it.album || (en ? "Cover Preview" : "Предпросмотр обложки");
      const subLine = [it.artist, it.album && it.album !== it.title ? it.album : ""]
        .filter(Boolean)
        .join(" • ");
      const hasMulti = items.length > 1;
      const pickText =
        opts.selectLabel || (en ? "✓ Choose Cover" : "✓ Выбрать");

      overlay.innerHTML = `
        <div class="cover-zoom-card" role="dialog" aria-modal="true">
          <div class="cover-zoom-top">
            <span class="cover-zoom-badge" id="cz-dim-badge">${escapeHtml(srcName)}</span>
            ${
              hasMulti
                ? `<span class="cover-zoom-counter">${curIdx + 1} / ${items.length}</span>`
                : ""
            }
            <button type="button" class="cover-zoom-close-x" id="cz-btn-close-x" title="${
              en ? "Close" : "Закрыть"
            }">✕</button>
          </div>

          <div class="cover-zoom-stage" id="cz-stage">
            ${
              hasImgSrc
                ? `<img class="cz-thumb-bg" id="cz-thumb-bg" src="${escapeHtml(thumbSrc)}" alt="" />
                   <img class="cz-hd-img" id="cz-hd-img" src="${escapeHtml(hdSrc)}" alt="" />`
                : ""
            }
            ${
              it.customHtml
                ? `<div class="cover-zoom-custom" id="cz-custom-fallback" style="${
                    hasImgSrc ? "display:none" : ""
                  }">${it.customHtml}</div>`
                : ""
            }
            ${
              hasMulti
                ? `
                  <button type="button" class="cover-zoom-nav prev" id="cz-nav-prev" aria-label="Previous">‹</button>
                  <button type="button" class="cover-zoom-nav next" id="cz-nav-next" aria-label="Next">›</button>
                `
                : ""
            }
          </div>

          <div class="cover-zoom-meta">
            <div class="cover-zoom-title">${escapeHtml(mainTitle)}</div>
            ${subLine ? `<div class="cover-zoom-sub">${escapeHtml(subLine)}</div>` : ""}
          </div>

          <div class="cover-zoom-actions">
            <button type="button" class="pill-btn" id="cz-btn-cancel">${
              en ? "Close" : "Закрыть"
            }</button>
            ${
              typeof opts.onDownload === "function" && hasImgSrc
                ? `<button type="button" class="pill-btn" id="cz-btn-download">⬇ ${
                    en ? "Save" : "Скачать"
                  }</button>`
                : ""
            }
            ${
              typeof opts.onCrop === "function"
                ? `<button type="button" class="pill-btn" id="cz-btn-crop">✂ ${
                    en ? "Crop" : "Кадр"
                  }</button>`
                : ""
            }
            ${
              typeof opts.onSelect === "function"
                ? `<button type="button" class="pill-btn cz-pick-btn" id="cz-btn-pick">${escapeHtml(
                    pickText
                  )}</button>`
                : ""
            }
          </div>
        </div>
      `;

      const hdImg = overlay.querySelector("#cz-hd-img");
      const thumbImg = overlay.querySelector("#cz-thumb-bg");
      const customFallback = overlay.querySelector("#cz-custom-fallback");
      const dimBadge = overlay.querySelector("#cz-dim-badge");
      if (hdImg) {
        const updateDims = () => {
          if (dimBadge && hdImg.naturalWidth > 0 && hdImg.naturalHeight > 0) {
            dimBadge.textContent = `${srcName} • ${hdImg.naturalWidth}×${hdImg.naturalHeight}`;
          }
        };
        const handleImgError = () => {
          hdImg.style.display = "none";
          if (thumbImg) thumbImg.style.display = "none";
          if (customFallback) customFallback.style.display = "";
          const dlBtn = overlay.querySelector("#cz-btn-download");
          if (dlBtn) dlBtn.style.display = "none";
        };
        if (hdImg.complete) {
          if (hdImg.naturalWidth > 0) updateDims();
          else handleImgError();
        } else {
          hdImg.addEventListener("load", updateDims, { once: true });
          hdImg.addEventListener("error", handleImgError, { once: true });
        }
      }

      overlay.querySelector("#cz-btn-close-x")?.addEventListener("click", () => {
        haptic();
        closeCoverZoomLightbox();
      });
      overlay.querySelector("#cz-btn-download")?.addEventListener("click", () => {
        if (typeof opts.onDownload === "function") {
          opts.onDownload(it, curIdx);
        }
      });
      overlay.querySelector("#cz-btn-cancel")?.addEventListener("click", () => {
        haptic();
        closeCoverZoomLightbox();
      });

      const stepSlide = (delta) => {
        if (busy || items.length <= 1) return;
        haptic();
        curIdx = (curIdx + delta + items.length) % items.length;
        renderSlide();
      };
      overlay.querySelector("#cz-nav-prev")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        stepSlide(-1);
      });
      overlay.querySelector("#cz-nav-next")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        stepSlide(1);
      });

      const stage = overlay.querySelector("#cz-stage");
      if (stage && hasMulti) {
        let sx = 0;
        let sy = 0;
        let tracking = false;
        stage.addEventListener("touchstart", (ev) => {
          ev.stopPropagation();
          if (ev.touches.length === 1) {
            sx = ev.touches[0].clientX;
            sy = ev.touches[0].clientY;
            tracking = true;
          }
        }, { passive: true });
        stage.addEventListener("touchend", (ev) => {
          ev.stopPropagation();
          if (!tracking || !ev.changedTouches.length) return;
          tracking = false;
          const dx = ev.changedTouches[0].clientX - sx;
          const dy = ev.changedTouches[0].clientY - sy;
          if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
            stepSlide(dx < 0 ? 1 : -1);
          }
        }, { passive: true });
      }

      overlay.querySelector("#cz-btn-pick")?.addEventListener("click", async (ev) => {
        if (busy || typeof opts.onSelect !== "function") return;
        busy = true;
        haptic();
        const btn = ev.currentTarget;
        const origTxt = btn.textContent;
        btn.disabled = true;
        btn.textContent = en ? "⏳ Loading..." : "⏳ Загрузка...";
        try {
          const ok = await opts.onSelect(it, curIdx);
          if (ok !== false) {
            closeCoverZoomLightbox();
          } else {
            btn.disabled = false;
            btn.textContent = origTxt;
          }
        } finally {
          busy = false;
        }
      });

      overlay.querySelector("#cz-btn-crop")?.addEventListener("click", async (ev) => {
        if (busy || typeof opts.onCrop !== "function") return;
        busy = true;
        haptic();
        const btn = ev.currentTarget;
        const origTxt = btn.textContent;
        btn.disabled = true;
        btn.textContent = "⏳";
        try {
          const ok = await opts.onCrop(it, curIdx);
          if (ok !== false) {
            closeCoverZoomLightbox();
          } else {
            btn.disabled = false;
            btn.textContent = origTxt;
          }
        } finally {
          busy = false;
        }
      });
    };

    overlay.addEventListener("click", (ev) => {
      if (ev.target === overlay && !busy) {
        closeCoverZoomLightbox();
      }
    });

    _coverZoomKeyHandler = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        closeCoverZoomLightbox();
      } else if (ev.key === "ArrowLeft" && items.length > 1) {
        curIdx = (curIdx - 1 + items.length) % items.length;
        renderSlide();
      } else if (ev.key === "ArrowRight" && items.length > 1) {
        curIdx = (curIdx + 1) % items.length;
        renderSlide();
      }
    };
    window.addEventListener("keydown", _coverZoomKeyHandler, true);

    renderSlide();
    document.body.appendChild(overlay);
  }

  window.handleAndroidBack = function () {
    if (window.SonoraRecap && typeof window.SonoraRecap.isOpen === "function" && window.SonoraRecap.isOpen()) {
      window.SonoraRecap.close();
      return true;
    }
    if (isCoverZoomOpen()) {
      closeCoverZoomLightbox();
      return true;
    }
    if (state.volPopoverOpen) {
      setVolPopoverOpen(false);
      return true;
    }
    if (state.activeModal === "coverCropConfirm") {
      if (state.coverPickContext && state.coverPickContext.mode === "editForm") {
        openModal("editTracks");
        return true;
      }
      closeModal();
      return true;
    }
    if (state.activeModal) {
      closeModal();
      return true;
    }
    if (state.selectionMode) {
      setSelectionMode(false);
      return true;
    }
    if (state.activePlaylistId) {
      state.activePlaylistId = null;
      renderPlaylistsTab();
      return true;
    }
    if (state.libraryGroupSelection) {
      state.libraryGroupSelection = null;
      renderLibraryTab();
      return true;
    }
    if (state.activeTab === "library" && state.libraryFilter === "queue") {
      state.libraryFilter = state.lastNonQueueFilter || "all";
      updateBottomNavUi();
      renderLibraryTab();
      return true;
    }
    if (state.activeTab !== "library") {
      navigateBottomBar("library_all");
      return true;
    }
    return false;
  };

  // ==================== COVER ART & 2x2 COLLAGE MARKUP ====================

  function toThumbArtUrl(url) {
    if (!url || typeof url !== "string") return "";
    if (url.startsWith("data:") || url.startsWith("blob:") || url.startsWith("img/")) {
      return url;
    }
    if (url.includes("/art?") || url.includes("/custom_art/")) {
      if (url.includes("thumb=1")) return url;
      return url + (url.includes("?") ? "&thumb=1" : "?thumb=1");
    }
    return url;
  }

  function buildCoverMarkup(track, isLarge) {
    const [c1, c2, c3] = getTrackPalette(track);
    const hasArt = !!(track && track.artUrl && track.artUrl !== "__none__");
    const resolvedSrc = hasArt
      ? isLarge
        ? track.artUrl
        : toThumbArtUrl(track.artUrl)
      : "";
    const imgAttrs = isLarge
      ? 'decoding="async"'
      : 'loading="lazy" decoding="async" width="48" height="48"';
    const imgHtml = hasArt
      ? `<img class="cover-real-img" src="${escapeHtml(
          resolvedSrc
        )}" ${imgAttrs} alt="" onerror="this.style.display='none'" />`
      : "";
    const noteSize = isLarge ? 54 : 20;
    return `
      <div class="gen-cover" style="background: linear-gradient(135deg, ${c1} 0%, ${c2} 52%, ${c3} 100%);">
        <div class="gen-cover-rings"></div>
        <div class="gen-fallback-note">
          <svg viewBox="0 0 24 24" width="${noteSize}" height="${noteSize}" fill="currentColor">
            <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/>
          </svg>
        </div>
        ${imgHtml}
      </div>
    `;
  }

  function buildPlaylistCoverMarkup(tracks, customArtUrl, isLarge = false) {
    if (customArtUrl && customArtUrl !== "__none__") {
      return buildCoverMarkup(
        { title: "Playlist", artist: "", artUrl: customArtUrl },
        isLarge
      );
    }
    const uniqueArts = [];
    const seen = new Set();
    for (const t of tracks || []) {
      if (t && t.artUrl && t.artUrl !== "__none__" && !seen.has(t.artUrl)) {
        seen.add(t.artUrl);
        uniqueArts.push(t);
        if (uniqueArts.length === 4) break;
      }
    }
    if (uniqueArts.length >= 4) {
      const [c1, c2, c3] = getTrackPalette(uniqueArts[0]);
      return `
        <div class="gen-cover" style="background: linear-gradient(135deg, ${c1} 0%, ${c2} 52%, ${c3} 100%);">
          <div class="cover-collage-grid">
            ${uniqueArts
              .map(
                (ut) => `
              <div class="cover-collage-cell">
                <img src="${escapeHtml(
                  toThumbArtUrl(ut.artUrl)
                )}" loading="lazy" decoding="async" width="36" height="36" alt="" onerror="this.style.display='none'" />
              </div>
            `
              )
              .join("")}
          </div>
        </div>
      `;
    }
    const sample =
      (tracks || []).find((r) => r && r.artUrl && r.artUrl !== "__none__") ||
      (tracks || [])[0] ||
      null;
    return buildCoverMarkup(sample, isLarge);
  }

  // ==================== TABS & PLAYER RENDERING ====================

  function updateBottomNavUi() {
    document.querySelectorAll(".bottom-nav-btn[data-nav-target]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.navTarget === state.activeTab);
    });
  }

  const BOTTOM_TAB_ORDER = ["library", "player", "downloads", "playlists", "settings"];

  function activateTabPanelDom(tabId, swipeDir) {
    document.querySelectorAll(".tab-panel").forEach((el) => {
      const isTarget = el.id === `tab-${tabId}`;
      el.style.transition = "";
      el.style.transform = "";
      el.classList.remove("swipe-from-right", "swipe-from-left");
      el.classList.toggle("active", isTarget);
      if (isTarget && swipeDir === "next") {
        void el.offsetWidth;
        el.classList.add("swipe-from-right");
      } else if (isTarget && swipeDir === "prev") {
        void el.offsetWidth;
        el.classList.add("swipe-from-left");
      }
    });
  }

  function navigateBottomBar(navTarget, swipeDir) {
    haptic();
    setVolPopoverOpen(false);
    if (
      navTarget === "library_all" ||
      navTarget === "library_folders" ||
      navTarget === "library_artists" ||
      navTarget === "library"
    ) {
      state.activeTab = "library";
      if (navTarget === "library_folders") {
        state.libraryFilter = "folders";
        state.lastNonQueueFilter = "folders";
      } else if (navTarget === "library_artists") {
        state.libraryFilter = "artists";
        state.lastNonQueueFilter = "artists";
      }
    } else {
      state.activeTab = navTarget;
    }

    activateTabPanelDom(state.activeTab, swipeDir);
    updateBottomNavUi();
    updateMiniPlayerVisibility();
    renderActiveTabContent();
  }

  function switchTab(tabId, swipeDir) {
    haptic();
    setVolPopoverOpen(false);
    state.activeTab = tabId;
    activateTabPanelDom(tabId, swipeDir);
    updateBottomNavUi();
    updateMiniPlayerVisibility();
    renderActiveTabContent();
  }

  function setVolPopoverOpen(open) {
    state.volPopoverOpen = !!open;
    const pop = document.getElementById("np-volume-popover");
    const btn = document.getElementById("btn-vol-toggle");
    if (pop) {
      pop.classList.toggle("open", state.volPopoverOpen);
      pop.setAttribute("aria-hidden", state.volPopoverOpen ? "false" : "true");
    }
    if (btn) {
      btn.classList.toggle("active", state.volPopoverOpen);
    }
  }

  function updateMiniPlayerVisibility() {
    const mini = document.getElementById("mini-player");
    if (!mini) return;
    const snap = engine.getSnapshot();
    const curId = snap.track ? snap.track.id : "";
    if (snap.playing || (curId && state._lastMiniTrackId && curId !== state._lastMiniTrackId)) {
      state.miniPlayerDismissed = false;
    }
    state._lastMiniTrackId = curId;
    const show = state.activeTab !== "player" && !!snap.track && !state.miniPlayerDismissed;
    mini.classList.toggle("visible", show);
  }

  function renderActiveTabContent() {
    if (state.activeTab === "library") renderLibraryTab();
    else if (state.activeTab === "player") {
      renderNowPlayingMeta();
      renderPlayerControls();
      renderVolumeUi();
    } else if (state.activeTab === "downloads") renderDownloadsTab();
    else if (state.activeTab === "playlists") renderPlaylistsTab();
    else if (state.activeTab === "settings") renderSettingsTab();
  }

  function renderAll() {
    updateBottomNavUi();
    updateQueueHeaderBar();
    renderSortBarUi();
    renderNowPlayingMeta();
    renderPlayerControls();
    renderVolumeUi();
    renderMiniPlayer();
    updateNavDownloadBadge();
    if (window.SonoraRecap && typeof window.SonoraRecap.refreshTopBanner === "function") {
      window.SonoraRecap.refreshTopBanner();
    }
    if (state.activeTab === "library") renderLibraryTab();
    if (state.activeTab === "downloads") renderDownloadsTab();
    if (state.activeTab === "playlists") renderPlaylistsTab();
    if (state.activeTab === "settings") renderSettingsTab();
    updateMiniPlayerVisibility();
    syncLanguageSwitchUi();
    if (window.SonoraI18n && window.SonoraI18n.getLanguage() === "en") {
      window.SonoraI18n.applyDom(document.body);
    }
  }

  function updateQueueHeaderBar() {
    const bar = document.getElementById("queue-header-bar");
    const titleEl = document.getElementById("qhb-title");
    const subEl = document.getElementById("qhb-sub");
    const countPill = document.getElementById("qhb-count-pill");
    const viewBtn = document.getElementById("btn-toggle-queue-view");

    const qLen = engine.queue.length;
    const savedCount = state.savedQueues.length;
    const snap = engine.getSnapshot();
    const viewingQueue = state.libraryFilter === "queue";

    if (bar) {
      bar.classList.toggle("viewing-queue", viewingQueue);
    }
    if (titleEl) {
      const qName = state.queueSourceFolder || (qLen > 0 ? "Текущая очередь" : "Очередь пуста");
      titleEl.textContent = `${state.isQueueShuffled ? "🔀 " : ""}Очередь: ${qName}`;
    }
    if (subEl) {
      if (qLen === 0) {
        subEl.textContent =
          savedCount > 0
            ? `Нажмите для выбора из ${savedCount} очередей`
            : "Выберите любой трек для запуска очереди";
      } else {
        const curNum = snap.index >= 0 && snap.index < qLen ? snap.index + 1 : 1;
        const curName = snap.track ? snap.track.title : "";
        subEl.textContent = curName
          ? `#${curNum} из ${qLen} • ${curName}`
          : `${qLen} ${pluralizeTracks(qLen)} • Список очередей`;
      }
    }
    if (countPill) {
      countPill.textContent = `${Math.max(savedCount, qLen > 0 ? 1 : 0)} ▾`;
    }
    if (viewBtn) {
      viewBtn.textContent = viewingQueue ? "Закрыть" : `Треки (${qLen})`;
    }
  }

  let renderedTrackKey = "";
  let renderedKaraokeKey = "";
  let currentKaraokeSyncData = null;
  let currentKaraokeDomLines = [];
  let lastKaraokeActiveIdx = -2;
  let lastLyricsStageOpenState = null;
  let lyrBloomCleanupTimer = null;
  let userLyricsScrollUntilMs = 0;
  let discRotationDeg = 0;
  let discFreeSpinVel = 0;
  let lastDiscRotatedTrackId = "";
  const discSpinState = {
    isHolding: false,
    isDragging: false,
    isCoastingSeek: false,
    resumeAfterSpin: false,
    coastOriginMs: 0,
    coastTotalDeg: 0,
    coastDurMs: 0,
    lastCoastSeekTs: 0,
    lastCoastCommittedMs: 0,
    hudTimer: null
  };

  function applyCdPrismShimmer(deg) {
    const prismEl = document.getElementById("cd-prism-sheen");
    if (!prismEl) return;
    const rad = (deg * Math.PI) / 180;
    const angle = 26 + Math.sin(rad * 2) * 8.5 + Math.cos(rad * 4) * 3.5;
    prismEl.style.setProperty("--cd-prism-angle", `${angle.toFixed(2)}deg`);
  }

  function setPlayerUiHidden(hidden) {
    state.playerUiHidden = !!hidden;
    document.body.classList.toggle("player-ui-hidden", state.playerUiHidden);
  }

  function renderNowPlayingMeta() {
    const snap = engine.getSnapshot();
    const rawTrack = snap.track;
    const track = rawTrack ? applyTrackEditsToItem(rawTrack) : null;
    const stage = document.getElementById("artwork-stage");
    const titleEl = document.getElementById("np-title");
    const artistEl = document.getElementById("np-artist");
    const albumEl = document.getElementById("np-album");
    const ambientGlow = document.getElementById("np-ambient-glow");

    if (!track) {
      if (stage) stage.innerHTML = "";
      if (titleEl) titleEl.textContent = "Нет активного трека";
      if (artistEl) artistEl.textContent = "Выберите музыку во вкладке «Медиатека»";
      if (albumEl) albumEl.textContent = "Sonora Offline Player";
      return;
    }

    if (lastDiscRotatedTrackId && lastDiscRotatedTrackId !== track.id) {
      discRotationDeg = 0;
      discFreeSpinVel = 0;
    }
    lastDiscRotatedTrackId = track.id;

    const covStyle =
      state.prefs.coverStyle === "circle" ? "cd" : state.prefs.coverStyle || "rounded";

    // Check if the current track has an explicit cover or if active queue is a playlist with a custom cover / 2x2 collage
    const activeSavedQ = state.savedQueues.find((q) => q.id === state.activeQueueId);
    const activePlId =
      activeSavedQ &&
      activeSavedQ.sourceKey &&
      activeSavedQ.sourceKey.startsWith("playlist:")
        ? activeSavedQ.sourceKey.slice("playlist:".length)
        : "";
    const activePl = activePlId
      ? state.playlists.find((p) => p.id === activePlId)
      : null;

    const hasTrackOwnArt = !!(track.artUrl && track.artUrl !== "__none__");
    const usePlaylistArt =
      !hasTrackOwnArt && activePl && (activePl.artUrl || engine.queue.length >= 4);

    const key = `${track.id}|${track.artUrl || ""}|${
      activePl ? activePl.artUrl || "" : ""
    }|${usePlaylistArt ? "pl" : "tr"}|${covStyle}`;

    if (stage && renderedTrackKey !== key) {
      renderedTrackKey = key;
      const artHtml = usePlaylistArt
        ? buildPlaylistCoverMarkup(
            engine.queue.map((qt) => applyTrackEditsToItem(qt)),
            activePl ? activePl.artUrl : "",
            true
          )
        : buildCoverMarkup(track, true);
      stage.innerHTML = `
        <div id="artwork-disc-shell" class="artwork-disc-shell style-${covStyle}${
        discSpinState.isHolding || discSpinState.isDragging ? " is-user-spinning" : ""
      }">
          <div id="np-glow-halo" class="np-glow-halo" aria-hidden="true"></div>
          <div id="vinyl-disc-wrapper" class="artwork-frame style-${covStyle} ${
          snap.playing ? "is-playing" : ""
        }">
            ${artHtml}
          </div>
          <div id="cd-prism-sheen" class="cd-prism-sheen" aria-hidden="true"></div>
          <div class="vinyl-spindle" aria-hidden="true"><span></span></div>
          <div class="cd-hub" aria-hidden="true"><span></span></div>
          <div id="disc-spin-hud" class="disc-spin-hud" aria-hidden="true"></div>
        </div>
      `;
    } else {
      const shell = document.getElementById("artwork-disc-shell");
      if (shell) {
        shell.className = `artwork-disc-shell style-${covStyle}${
          discSpinState.isHolding || discSpinState.isDragging ? " is-user-spinning" : ""
        }`;
      }
      const disc = document.getElementById("vinyl-disc-wrapper");
      if (disc) {
        disc.className = `artwork-frame style-${covStyle} ${
          snap.playing ? "is-playing" : ""
        }`;
      }
    }

    const discEl = document.getElementById("vinyl-disc-wrapper");
    if (discEl) {
      if (covStyle === "vinyl" || covStyle === "cd") {
        discEl.style.transform = `rotate(${discRotationDeg.toFixed(2)}deg)`;
        if (covStyle === "cd") applyCdPrismShimmer(discRotationDeg);
      } else {
        discEl.style.transform = "";
      }
    }

    const [c1, c2] = getTrackPalette(track);
    const haloEl = document.getElementById("np-glow-halo");
    if (haloEl) {
      haloEl.style.setProperty("--glow-c1", c1 || "var(--accent)");
      haloEl.style.setProperty("--glow-c2", c2 || "var(--accent-2)");
      if (state.prefs.visualizerMode === "glow" && !snap.playing) {
        haloEl.style.opacity = "0.34";
        haloEl.style.transform = "translate(-50%, -50%) scale(0.98)";
      } else if (state.prefs.visualizerMode !== "glow") {
        haloEl.style.opacity = "0";
      }
    }

    if (ambientGlow) {
      const glowArt =
        track.artUrl && track.artUrl !== "__none__"
          ? track.artUrl
          : activePl && activePl.artUrl
          ? activePl.artUrl
          : "";
      if (glowArt) {
        ambientGlow.style.backgroundImage = `url("${glowArt.replace(/"/g, '\\"')}")`;
      } else {
        ambientGlow.style.backgroundImage = `radial-gradient(circle, ${c1}66 0%, ${c2}28 55%, transparent 75%)`;
      }
      if (state.prefs.visualizerMode !== "glow") {
        ambientGlow.style.transform = "translateX(-50%)";
        ambientGlow.style.opacity =
          state.prefs.visualizerMode === "off" ? "0.14" : snap.playing ? "0.52" : "0.28";
      }
    }

    if (titleEl) titleEl.textContent = track.title || "Неизвестный трек";
    if (artistEl) artistEl.textContent = track.artist || "Неизвестный исполнитель";
    if (albumEl) {
      const folderPart = track.folder || "Медиатека";
      albumEl.textContent = `${track.album || "Офлайн"} • ${folderPart}`;
    }

    const favBtn = document.getElementById("np-btn-fav");
    if (favBtn) {
      const isFav = state.favorites.has(track.id);
      favBtn.classList.toggle("fav-on", isFav);
      favBtn.title = isFav ? "Убрать из избранного" : "Добавить в избранное";
    }

    const vizWrap = document.getElementById("np-visualizer");
    if (vizWrap) {
      vizWrap.classList.toggle("hidden", state.prefs.visualizerMode !== "bars");
    }

    renderKaraokeStageDom(track, snap);
  }

  function renderKaraokeStageDom(track, snap) {
    const centerStage = document.getElementById("np-center-stage");
    const artStage = document.getElementById("artwork-stage");
    const lyrStage = document.getElementById("np-lyrics-stage");
    const lyrBtn = document.getElementById("np-btn-lyrics");
    const lyrDot = document.getElementById("np-lyrics-dot");

    const entry = track ? getTrackLyricsEntry(track) : null;
    const hasLyrics = !!(entry && entry.raw && entry.raw.trim());

    if (lyrBtn) {
      lyrBtn.classList.toggle("active", !!state.playerLyricsOpen);
      lyrBtn.setAttribute("aria-pressed", state.playerLyricsOpen ? "true" : "false");
      lyrBtn.title = state.playerLyricsOpen
        ? "Вернуть обложку трека"
        : hasLyrics
        ? "Показать синхронный текст (караоке)"
        : "Найти или добавить текст песни";
    }
    if (lyrDot) {
      lyrDot.style.display = hasLyrics && !state.playerLyricsOpen ? "block" : "none";
    }

    const wantOpen = !!state.playerLyricsOpen;
    const stageToggled =
      lastLyricsStageOpenState !== null && lastLyricsStageOpenState !== wantOpen;
    lastLyricsStageOpenState = wantOpen;

    if (centerStage) {
      centerStage.classList.toggle("lyrics-active", wantOpen);
    }
    if (artStage) {
      artStage.style.display = wantOpen ? "none" : "";
      if (stageToggled && !wantOpen) {
        artStage.classList.remove("stage-entering");
        void artStage.offsetWidth;
        artStage.classList.add("stage-entering");
      }
    }
    if (!lyrStage) return;

    if (!wantOpen) {
      lyrStage.style.display = "none";
      lyrStage.classList.remove("stage-entering");
      return;
    }

    lyrStage.style.display = "flex";
    if (stageToggled) {
      lyrStage.classList.remove("stage-entering");
      void lyrStage.offsetWidth;
      lyrStage.classList.add("stage-entering");
    }
    const durMs = (snap && snap.durationMs > 1000 ? snap.durationMs : 0) || getTrackDurationMs(track);
    const rawLyr = entry && entry.raw ? entry.raw : "";
    const hasExplicitLrc = rawLyr ? /\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/.test(rawLyr) : false;
    const durBucket = hasExplicitLrc ? "lrc" : Math.round(durMs / 2000);
    const rawSig = rawLyr
      ? `${rawLyr.length}:${rawLyr.charCodeAt(0)}:${rawLyr.charCodeAt(
          rawLyr.length >> 1
        )}:${rawLyr.charCodeAt(rawLyr.length - 1)}`
      : "0";
    const kKey = track
      ? `${track.id}|${rawSig}|${entry ? entry.mode : ""}|${
          entry ? entry.offsetMs : 0
        }|${entry && entry.vocalStartMs !== null ? entry.vocalStartMs : ""}|${durBucket}`
      : "none";

    const modePill = document.getElementById("np-lyr-mode-pill");
    const srcLabel = document.getElementById("np-lyr-source-label");
    const offMinus = document.getElementById("np-lyr-off-minus");
    const offPlus = document.getElementById("np-lyr-off-plus");
    const offBadge = document.getElementById("np-lyr-off-badge");
    const scrollBox = document.getElementById("np-lyrics-scroll");

    if (renderedKaraokeKey !== kKey) {
      renderedKaraokeKey = kKey;
      lastKaraokeActiveIdx = -2;
      currentKaraokeDomLines = [];
      currentKaraokeSyncData = track ? parseAndSyncLyrics(entry, durMs) : null;

      if (scrollBox) {
        if (!track || !currentKaraokeSyncData || !currentKaraokeSyncData.hasText) {
          scrollBox.innerHTML = `
            <div class="np-lyr-empty">
              <div class="np-lyr-empty-title">Текст песни ещё не добавлен</div>
              <div class="np-lyr-empty-sub">Найдите готовый синхронный LRC онлайн (5 баз) или вставьте свой текст — Sonora разложит его по слогам и тактам песни.</div>
              <div class="np-lyr-empty-btns">
                <button type="button" class="pill-btn accent" id="np-lyr-empty-search">🌐 Найти текст онлайн</button>
                <button type="button" class="pill-btn" id="np-lyr-empty-edit">✎ Вставить / синхрон.</button>
              </div>
            </div>
          `;
        } else {
          const isSynced = currentKaraokeSyncData.isSynced;
          scrollBox.innerHTML = currentKaraokeSyncData.lines
            .map((ln, idx) => {
              const bloomClass = idx < 12 ? " lyr-bloom-in" : "";
              const bloomStyle =
                idx < 12 ? ` style="animation-delay:${idx * 16}ms"` : "";
              if (!isSynced) {
                return `<div class="np-lyr-line plain-static${bloomClass}"${bloomStyle}>${escapeHtml(
                  ln.text
                )}</div>`;
              }
              return `<div class="np-lyr-line${bloomClass}"${bloomStyle} data-lyr-idx="${idx}" data-seek-ms="${
                ln.timeMs
              }">${escapeHtml(ln.text)}</div>`;
            })
            .join("");

          if (isSynced) {
            currentKaraokeDomLines = Array.from(
              scrollBox.querySelectorAll(".np-lyr-line[data-lyr-idx]")
            );
          }

          clearTimeout(lyrBloomCleanupTimer);
          lyrBloomCleanupTimer = setTimeout(() => {
            scrollBox
              .querySelectorAll(".np-lyr-line.lyr-bloom-in")
              .forEach((el) => {
                el.classList.remove("lyr-bloom-in");
                el.style.animationDelay = "";
              });
          }, 480);
        }
      }
    }

    const syncInfo = currentKaraokeSyncData;
    if (modePill) {
      if (!syncInfo || !syncInfo.hasText) {
        modePill.textContent = "Нет текста";
      } else if (syncInfo.syncType === "lrc") {
        modePill.textContent = "● LRC синхрон";
      } else if (syncInfo.syncType === "auto") {
        modePill.textContent = "✦ Авто-ритм";
      } else {
        modePill.textContent = "≡ Текст";
      }
    }
    if (srcLabel) {
      srcLabel.textContent = syncInfo && syncInfo.source ? syncInfo.source : "";
    }

    const showOffsets = !!(syncInfo && syncInfo.hasText && syncInfo.isSynced);
    if (offMinus) offMinus.style.display = showOffsets ? "" : "none";
    if (offPlus) offPlus.style.display = showOffsets ? "" : "none";
    if (offBadge) {
      const offMs = entry ? entry.offsetMs || 0 : 0;
      if (showOffsets && offMs !== 0) {
        const sign = offMs > 0 ? "+" : "";
        offBadge.style.display = "";
        offBadge.textContent = `${sign}${(offMs / 1000).toFixed(1)}с`;
      } else {
        offBadge.style.display = "none";
      }
    }

    updateKaraokeStageLive(snap || engine.getSnapshot(), true);
  }

  function updateKaraokeStageLive(snap, forceScroll = false) {
    // Also update live Tap-Sync clock inside modal if active
    if (state.activeModal === "lyrics" && state.lyricsStudio.tapActive) {
      const tapClock = document.getElementById("lyr-tap-live-clock");
      if (tapClock && snap) {
        tapClock.textContent = `${formatLrcTag(snap.positionMs || 0)} / ${formatTime(
          snap.durationMs || 0
        )}`;
      }
    }

    if (!state.playerLyricsOpen || state.activeTab !== "player") return;
    const syncInfo = currentKaraokeSyncData;
    if (!syncInfo || !syncInfo.hasText || !syncInfo.isSynced) return;
    const lines = syncInfo.lines;
    if (!lines || lines.length === 0) return;

    const posMs = state.isScrubbing ? state.scrubMs : (snap ? snap.positionMs || 0 : 0);
    const lookupMs = posMs + 80;
    let lo = 0;
    let hi = lines.length - 1;
    let activeIdx = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (lookupMs >= lines[mid].timeMs) {
        activeIdx = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }

    const prevIdx = lastKaraokeActiveIdx;
    if (activeIdx === prevIdx && !forceScroll) return;
    lastKaraokeActiveIdx = activeIdx;

    const scrollBox = document.getElementById("np-lyrics-scroll");
    if (!scrollBox) return;
    const domLines =
      currentKaraokeDomLines.length === lines.length
        ? currentKaraokeDomLines
        : (currentKaraokeDomLines = Array.from(
            scrollBox.querySelectorAll(".np-lyr-line[data-lyr-idx]")
          ));
    if (domLines.length === 0) return;

    const activeEl = activeIdx >= 0 && activeIdx < domLines.length ? domLines[activeIdx] : null;
    const shouldScroll =
      activeEl && (forceScroll || Date.now() >= userLyricsScrollUntilMs);

    // Read layout metrics BEFORE mutating classes to prevent synchronous layout thrashing
    let targetTop = 0;
    if (shouldScroll) {
      targetTop = Math.max(
        0,
        activeEl.offsetTop - scrollBox.clientHeight / 2 + activeEl.offsetHeight / 2
      );
    }

    const applyLineState = (idx) => {
      if (idx < 0 || idx >= domLines.length) return;
      const el = domLines[idx];
      el.classList.toggle("is-active", idx === activeIdx);
      el.classList.toggle("is-past", activeIdx >= 0 && idx < activeIdx);
      el.classList.toggle("is-next", idx === activeIdx + 1);
    };

    if (prevIdx === -2) {
      for (let i = 0; i < domLines.length; i++) {
        applyLineState(i);
      }
    } else {
      const minIdx = Math.max(0, Math.min(prevIdx, activeIdx) - 1);
      const maxIdx = Math.min(
        domLines.length - 1,
        Math.max(prevIdx, activeIdx) + 1
      );
      for (let i = minIdx; i <= maxIdx; i++) {
        applyLineState(i);
      }
    }

    if (shouldScroll) {
      if (forceScroll || state.isScrubbing) {
        scrollBox.scrollTop = targetTop;
      } else {
        scrollBox.scrollTo({
          top: targetTop,
          behavior: "smooth"
        });
      }
    }
  }

  function renderPlayerControls() {
    const snap = engine.getSnapshot();
    const step = state.prefs.skipStepSec || 15;

    const playBtn = document.getElementById("btn-play-toggle");
    if (playBtn) {
      playBtn.innerHTML = snap.playing ? ICON_PAUSE_LG : ICON_PLAY_LG;
    }

    const back15 = document.getElementById("btn-skip-back");
    const fwd15 = document.getElementById("btn-skip-fwd");
    if (back15 && fwd15) {
      back15.classList.toggle("hidden-skip", !state.prefs.showSkip15);
      fwd15.classList.toggle("hidden-skip", !state.prefs.showSkip15);
      back15.title = `Назад на ${step} секунд`;
      back15.setAttribute("aria-label", `Назад на ${step} секунд`);
      fwd15.title = `Вперёд на ${step} секунд`;
      fwd15.setAttribute("aria-label", `Вперёд на ${step} секунд`);
    }

    const shufBtn = document.getElementById("btn-shuffle");
    const reshufBtn = document.getElementById("btn-reshuffle-fresh");
    if (shufBtn) {
      shufBtn.classList.toggle("active", !!state.isQueueShuffled);
      shufBtn.setAttribute("aria-pressed", state.isQueueShuffled ? "true" : "false");
      shufBtn.title = state.isQueueShuffled
        ? "Перемешано — нажмите, чтобы вернуть исходный порядок"
        : "Перемешать очередь";
    }
    if (reshufBtn) {
      reshufBtn.style.display =
        state.isQueueShuffled && engine.queue.length > 1 ? "inline-flex" : "none";
    }

    const upNextEl = document.getElementById("np-up-next-pill");
    if (upNextEl) {
      const qLen = engine.queue.length;
      if (qLen <= 1) {
        upNextEl.textContent = qLen === 1 ? "Очередь: 1 трек" : "Очередь пуста";
        upNextEl.classList.remove("is-shuffled");
      } else {
        const curPos =
          snap.index >= 0 && snap.index < qLen ? snap.index : 0;
        const nextIdx = (curPos + 1) % qLen;
        const nextRaw = engine.queue[nextIdx];
        const nextItem = nextRaw ? applyTrackEditsToItem(nextRaw) : null;
        const nextName = nextItem ? nextItem.title : "—";
        upNextEl.classList.toggle("is-shuffled", !!state.isQueueShuffled);
        upNextEl.textContent = `${state.isQueueShuffled ? "🔀 " : ""}#${
          curPos + 1
        }/${qLen} • Далее: ${nextName}`;
      }
    }

    const repBtn = document.getElementById("btn-repeat");
    const repSvgAll = document.getElementById("repeat-svg-all");
    const repSvgOne = document.getElementById("repeat-svg-one");
    const repTitle =
      snap.repeatMode === "one"
        ? "Повтор трека"
        : snap.repeatMode === "all"
        ? "Повтор всех"
        : "Без повтора";
    if (repBtn) {
      repBtn.classList.toggle("active", snap.repeatMode !== "off");
      repBtn.title = repTitle;
      repBtn.setAttribute("aria-label", repTitle);
    }
    if (repSvgAll && repSvgOne) {
      repSvgAll.style.display = snap.repeatMode === "one" ? "none" : "block";
      repSvgOne.style.display = snap.repeatMode === "one" ? "block" : "none";
    }

    const eqBtn = document.getElementById("btn-eq-quick");
    if (eqBtn) {
      eqBtn.classList.toggle("active", !!state.prefs.eqEnabled || snap.speed !== 1);
    }

    const topSleepBadge = document.getElementById("np-sleep-badge");
    const sleepActive = snap.sleepRemainingSec > 0 || snap.stopAtTrackEnd;
    if (topSleepBadge) {
      topSleepBadge.classList.toggle("visible", sleepActive);
      topSleepBadge.textContent =
        snap.sleepRemainingSec > 0
          ? `🌙 ${formatTime(snap.sleepRemainingSec * 1000)}`
          : snap.stopAtTrackEnd
          ? "🌙 Стоп после трека"
          : "";
    }
    updatePlayerAudioDeviceBadge();

    updateProgressUi(snap);
  }

  function updateProgressUi(snap) {
    const pos = state.isScrubbing ? state.scrubMs : snap.positionMs;
    const dur = snap.durationMs || 0;
    const pct = dur > 0 ? Math.max(0, Math.min(100, (pos / dur) * 100)) : 0;

    const fill = document.getElementById("seek-fill");
    const thumb = document.getElementById("seek-thumb");
    const curEl = document.getElementById("time-current");
    const totEl = document.getElementById("time-total");
    const abBar = document.getElementById("seek-ab-range");

    if (fill) fill.style.width = `${pct}%`;
    if (thumb) thumb.style.left = `${pct}%`;
    if (curEl) curEl.textContent = formatTime(pos);
    if (totEl) {
      totEl.textContent =
        state.prefs.showRemainingTime && dur > 0
          ? "-" + formatTime(Math.max(0, dur - pos))
          : formatTime(dur);
    }

    if (abBar) {
      if (dur > 0 && snap.abStartMs >= 0) {
        const startPct = (snap.abStartMs / dur) * 100;
        const endPct =
          snap.abEndMs > snap.abStartMs ? (snap.abEndMs / dur) * 100 : pct;
        abBar.style.display = "block";
        abBar.style.left = `${startPct}%`;
        abBar.style.width = `${Math.max(1, endPct - startPct)}%`;
      } else {
        abBar.style.display = "none";
      }
    }

    const miniFill = document.getElementById("mini-progress-fill");
    if (miniFill) miniFill.style.width = `${pct}%`;

    const wProgFill = document.getElementById("hs-widget-live-prog-fill");
    if (wProgFill) wProgFill.style.width = `${pct.toFixed(2)}%`;
    const wLiveTime = document.getElementById("hs-widget-live-time");
    if (wLiveTime && dur > 0) {
      wLiveTime.textContent = `${formatDuration(pos)} / ${formatDuration(dur)}`;
    }

    updateKaraokeStageLive(snap, false);
  }

  function renderMiniPlayer() {
    const snap = engine.getSnapshot();
    const raw = snap.track;
    if (!raw) return;
    const track = applyTrackEditsToItem(raw);

    const titleEl = document.getElementById("mini-title");
    const artistEl = document.getElementById("mini-artist");
    const coverEl = document.getElementById("mini-cover");
    const playBtn = document.getElementById("mini-play-btn");

    if (titleEl) titleEl.textContent = track.title || "Трек";
    if (artistEl) artistEl.textContent = track.artist || "Исполнитель";
    const mKey = `${track.id}|${track.artUrl || ""}`;
    if (coverEl && coverEl.dataset.mkey !== mKey) {
      coverEl.dataset.mkey = mKey;
      coverEl.innerHTML = buildCoverMarkup(track, false);
    }
    if (playBtn) {
      playBtn.innerHTML = snap.playing ? ICON_PAUSE_SM : ICON_PLAY_SM;
    }
  }

  // ==================== LIBRARY & FOLDER QUEUE ====================

  function getFilteredQueueEntries() {
    const q = state.searchQuery.trim().toLowerCase();
    let entries = engine.queue.map((raw, realQueueIdx) => ({
      track: applyTrackEditsToItem(raw),
      realQueueIdx
    }));

    if (q) {
      entries = entries.filter(
        ({ track }) =>
          (track.title || "").toLowerCase().includes(q) ||
          (track.artist || "").toLowerCase().includes(q) ||
          (track.folder || "").toLowerCase().includes(q)
      );
    }
    return entries;
  }

  function renderLibraryTab() {
    const container = document.getElementById("library-list-container");
    const countBadge = document.getElementById("library-count-badge");
    const pageTitleEl = document.getElementById("library-page-title");
    if (!container) return;

    updateBottomNavUi();
    updateQueueHeaderBar();
    renderSortBarUi();
    updateSelectionHeaderUi();

    document.querySelectorAll(".lib-seg-btn[data-filter]").forEach((segBtn) => {
      segBtn.classList.toggle("active", segBtn.dataset.filter === state.libraryFilter);
    });

    if (pageTitleEl) {
      if (state.libraryFilter === "queue") pageTitleEl.textContent = "Очередь";
      else if (state.libraryFilter === "folders") pageTitleEl.textContent = "Папки";
      else if (state.libraryFilter === "artists") pageTitleEl.textContent = "Исполнители";
      else pageTitleEl.textContent = "Все треки";
    }

    const allTracks = getAllTracks();
    if (countBadge) {
      countBadge.textContent = `${allTracks.length} ${pluralizeTracks(allTracks.length)}`;
    }

    if (state.libraryFilter === "queue") {
      renderLibraryQueueView(container);
      return;
    }

    if (
      (state.libraryFilter === "folders" || state.libraryFilter === "artists") &&
      !state.libraryGroupSelection
    ) {
      const isArtist = state.libraryFilter === "artists";
      const groups = new Map();
      for (const t of allTracks) {
        const key = isArtist
          ? t.artist || "Неизвестный исполнитель"
          : t.folder || "Музыка";
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(t);
      }
      const q = state.searchQuery.trim().toLowerCase();
      let entries = Array.from(groups.entries());

      if (q) {
        entries = entries.filter(([name]) => name.toLowerCase().includes(q));
      }

      const isAsc = state.sortDir === "asc";
      if (state.sortField === "alpha") {
        entries.sort((a, b) => {
          const c = a[0].localeCompare(b[0], "ru", { sensitivity: "base" });
          return isAsc ? c : -c;
        });
      } else if (state.sortField === "date") {
        entries.sort((a, b) => {
          const maxA = Math.max(...a[1].map((x) => x.dateAdded || 0));
          const maxB = Math.max(...b[1].map((x) => x.dateAdded || 0));
          return isAsc ? maxA - maxB : maxB - maxA;
        });
      } else if (state.sortField === "duration") {
        entries.sort((a, b) => {
          const sumA = a[1].reduce((s, x) => s + (x.durationMs || 0), 0);
          const sumB = b[1].reduce((s, x) => s + (x.durationMs || 0), 0);
          return isAsc ? sumA - sumB : sumB - sumA;
        });
      }

      if (entries.length === 0) {
        const hiddenByFilter =
          !state.searchQuery.trim() &&
          state.prefs.folderFilterMode !== "off" &&
          getUnfilteredLibraryTracks().length > 0;
        container.innerHTML = hiddenByFilter
          ? `<div class="empty-state">
              <div class="empty-title">Треки скрыты фильтром папок</div>
              <div class="empty-sub">${
                state.prefs.folderFilterMode === "whitelist"
                  ? "Активен «Белый список» папок — выберите нужные папки в разделе «Файлы» или переключитесь на «Все папки»."
                  : "Активен «Чёрный список» папок — все текущие папки исключены из прослушивания."
              }</div>
              <div class="row-actions-wrap mt-12" style="justify-content:center;">
                <button type="button" class="pill-btn accent" data-jump-folder-filter="1">⚙ Настроить списки папок</button>
                <button type="button" class="pill-btn" data-reset-folder-filter="1">↺ Все папки (выкл. фильтр)</button>
              </div>
            </div>`
          : `<div class="empty-state">
              <div class="empty-title">${
                isArtist ? "Исполнители не найдены" : "Папки не найдены"
              }</div>
              <div class="empty-sub">Добавить музыку и папки можно в разделе «Настройки → Файлы»</div>
            </div>`;
        container.querySelector("[data-jump-folder-filter]")?.addEventListener("click", () => {
          haptic();
          state.settingsSubTab = "files";
          switchTab("settings");
        });
        container.querySelector("[data-reset-folder-filter]")?.addEventListener("click", () => {
          haptic();
          state.prefs.folderFilterMode = "off";
          savePrefs();
          renderAll();
        });
        return;
      }

      container.innerHTML = entries
        .map(([name, items]) => {
          const coverSample = items.find((i) => i.artUrl) || items[0];
          const totalDurMs = items.reduce((s, x) => s + (x.durationMs || 0), 0);
          const isFolderSelected = !isArtist && state.selectionMode && state.selectedFolders.has(name);
          const typeIcon = isArtist ? UI_ICONS.userSm : UI_ICONS.folderSm;
          return `
            <div class="group-card ${isFolderSelected ? "selected-row" : ""}" data-group-type="${
              isArtist ? "artist" : "folder"
            }" data-group-name="${escapeHtml(name)}">
              ${
                !isArtist && state.selectionMode
                  ? `<div class="track-checkbox">${isFolderSelected ? "✓" : ""}</div>`
                  : ""
              }
              <div class="group-avatar">${buildCoverMarkup(coverSample, false)}</div>
              <div class="group-info">
                <div class="group-title"><span class="inline-vec-icon" style="margin-right:5px;color:var(--accent);">${typeIcon}</span>${escapeHtml(
            name
          )}</div>
                <div class="group-sub">${items.length} ${pluralizeTracks(
            items.length
          )} • ${formatTime(totalDurMs)}</div>
              </div>
              ${
                !isArtist && state.selectionMode
                  ? ""
                  : `<div class="group-actions-inline">
                      <button class="icon-btn group-add-pl-btn" data-group-add-pl="${escapeHtml(
                        name
                      )}" title="${
                        isArtist
                          ? "Добавить треки исполнителя в плейлист"
                          : "Добавить содержимое папки в плейлист"
                      }">＋</button>
                      <button class="icon-btn" data-group-play="${escapeHtml(
                        name
                      )}" title="Запустить очередь">${ICON_PLAY_SM}</button>
                    </div>`
              }
            </div>
          `;
        })
        .join("");

      container.querySelectorAll(".group-card").forEach((card) => {
        const type = card.dataset.groupType;
        const name = card.dataset.groupName;

        // Long-press on folder card to enter Folder Multi-Select mode
        if (type === "folder") {
          let lpTimer = null;
          let lpTriggered = false;
          let startX = 0;
          let startY = 0;

          card.addEventListener("pointerdown", (ev) => {
            if (ev.target.closest("button")) return;
            startX = ev.clientX;
            startY = ev.clientY;
            lpTriggered = false;
            clearTimeout(lpTimer);
            lpTimer = setTimeout(() => {
              lpTriggered = true;
              if (!state.selectionMode) {
                setSelectionMode(true, null, name);
              } else {
                toggleSelectFolder(name);
              }
            }, 430);
          });

          card.addEventListener("pointermove", (ev) => {
            if (!lpTimer) return;
            if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 10) {
              clearTimeout(lpTimer);
              lpTimer = null;
            }
          });

          const cancelLp = () => {
            if (lpTimer) {
              clearTimeout(lpTimer);
              lpTimer = null;
            }
          };
          card.addEventListener("pointerup", cancelLp);
          card.addEventListener("pointercancel", cancelLp);

          card.addEventListener("contextmenu", (ev) => {
            ev.preventDefault();
            cancelLp();
            if (!state.selectionMode) {
              setSelectionMode(true, null, name);
            } else {
              toggleSelectFolder(name);
            }
          });

          card.addEventListener(
            "click",
            (ev) => {
              if (lpTriggered) {
                ev.preventDefault();
                ev.stopPropagation();
                lpTriggered = false;
              }
            },
            true
          );
        }

        card.addEventListener("click", (e) => {
          if (type === "folder" && state.selectionMode) {
            e.stopPropagation();
            toggleSelectFolder(name);
            return;
          }

          const addPlBtn = e.target.closest("[data-group-add-pl]");
          const playBtn = e.target.closest("[data-group-play]");
          const groupTracks = sortTracksArray(
            allTracks.filter((t) =>
              type === "artist"
                ? (t.artist || "Неизвестный исполнитель") === name
                : (t.folder || "Музыка") === name
            ),
            state.sortField,
            state.sortDir
          );
          if (addPlBtn) {
            e.stopPropagation();
            haptic();
            if (groupTracks.length === 0) {
              showToast("В этой папке нет треков");
              return;
            }
            state.contextTrackIds = groupTracks.map((t) => t.id);
            state.contextGroupLabel = name;
            openModal("addToPlaylist");
            return;
          }
          if (playBtn) {
            e.stopPropagation();
            const qTitle = `${type === "artist" ? "👤 " : "📁 "}${name}`;
            playTrackFromList(groupTracks, 0, qTitle, `${type}:${name}`);
            state.libraryGroupSelection = { type, name };
            state.libraryFilter = "queue";
            renderAll();
            showToast(`Запущена очередь «${name}»`);
            return;
          }
          state.libraryGroupSelection = { type, name };
          renderLibraryTab();
        });
      });
      return;
    }

    const tracks = getFilteredSortedTracks();
    const snap = engine.getSnapshot();
    const curId = snap.track ? snap.track.id : "";

    let headerHtml = "";
    if (state.libraryGroupSelection) {
      const isFolder = state.libraryGroupSelection.type === "folder";
      const grpLabel = `${isFolder ? "📁 " : "👤 "}${state.libraryGroupSelection.name}`;
      headerHtml = `
        <div class="subview-back-bar">
          <button class="pill-btn" id="btn-back-from-group">← ${
            isFolder ? "Папки" : "Исполнители"
          }</button>
          <span class="subview-title">${escapeHtml(grpLabel)}</span>
          ${
            tracks.length > 0
              ? `<button class="pill-btn" id="btn-add-group-to-pl" title="Добавить все треки папки в плейлист">＋ В плейлист</button>`
              : ""
          }
          ${
            engine.queue.length > 0 && state.queueSourceFolder === grpLabel
              ? `<button class="pill-btn accent" id="btn-jump-folder-queue">Очередь (${engine.queue.length})</button>`
              : `<button class="pill-btn accent" id="btn-play-group-all">▶ Все (${tracks.length})</button>`
          }
        </div>
      `;
    }

    if (tracks.length === 0) {
      const hiddenByFilter =
        !state.searchQuery.trim() &&
        !state.libraryGroupSelection &&
        state.prefs.folderFilterMode !== "off" &&
        getUnfilteredLibraryTracks().length > 0;
      container.innerHTML =
        headerHtml +
        (hiddenByFilter
          ? `<div class="empty-state">
              <div class="empty-title">Треки скрыты фильтром папок</div>
              <div class="empty-sub">${
                state.prefs.folderFilterMode === "whitelist"
                  ? "Активен «Белый список» папок — выберите нужные папки в разделе «Файлы» или переключитесь на «Все папки»."
                  : "Активен «Чёрный список» папок — все текущие папки исключены из прослушивания."
              }</div>
              <div class="row-actions-wrap mt-12" style="justify-content:center;">
                <button type="button" class="pill-btn accent" data-jump-folder-filter="1">⚙ Настроить списки папок</button>
                <button type="button" class="pill-btn" data-reset-folder-filter="1">↺ Все папки (выкл. фильтр)</button>
              </div>
            </div>`
          : `<div class="empty-state">
              <div class="empty-title">Треки не найдены</div>
              <div class="empty-sub">Сканирование и добавление папок находятся в «Настройки → Файлы»</div>
            </div>`);
      container.querySelector("[data-jump-folder-filter]")?.addEventListener("click", () => {
        haptic();
        state.settingsSubTab = "files";
        switchTab("settings");
      });
      container.querySelector("[data-reset-folder-filter]")?.addEventListener("click", () => {
        haptic();
        state.prefs.folderFilterMode = "off";
        savePrefs();
        renderAll();
      });
      bindGroupHeaderEvents(tracks);
      return;
    }

    container.innerHTML =
      headerHtml +
      tracks
        .map((t, idx) => renderTrackRowHtml(t, idx, t.id === curId && snap.playing, curId, null))
        .join("");

    bindGroupHeaderEvents(tracks);
    bindTrackRowsInteraction(container, tracks, false);
  }

  /**
   * Queue track list view — clean track rows ONLY, with no extra shuffle/sort banner!
   */
  function renderLibraryQueueView(container) {
    const snap = engine.getSnapshot();
    const entries = getFilteredQueueEntries();

    if (entries.length === 0) {
      container.innerHTML = `<div class="empty-state">
        <div class="empty-title">Очередь пуста</div>
        <div class="empty-sub">Нажмите на плашку очереди сверху для выбора ранее запущенной очереди или включите любой трек</div>
      </div>`;
      return;
    }

    const curId = snap.track ? snap.track.id : "";
    container.innerHTML = entries
      .map(({ track, realQueueIdx }) =>
        renderTrackRowHtml(
          track,
          realQueueIdx,
          realQueueIdx === snap.index && snap.playing,
          curId,
          realQueueIdx
        )
      )
      .join("");

    bindTrackRowsInteraction(
      container,
      entries.map((e) => e.track),
      true
    );
  }

  function renderTrackRowHtml(track, dataIdx, isActivelyPlaying, curId, queueIdxOrNull) {
    const isCurrent = track.id === curId;
    const isSelected = state.selectedIds.has(track.id);
    const dateStr = formatDateShort(track.dateAdded);
    const inQueueMode = queueIdxOrNull !== null;
    const qPrefix = inQueueMode ? `#${queueIdxOrNull + 1} • ` : "";

    return `
      <div class="track-row ${isCurrent ? "playing" : ""} ${
      isSelected ? "selected-row" : ""
    }" data-idx="${dataIdx}" data-tid="${escapeHtml(track.id)}">
        ${
          state.selectionMode
            ? `<div class="track-checkbox">${isSelected ? "✓" : ""}</div>`
            : ""
        }
        <div class="track-thumb">
          ${buildCoverMarkup(track, false)}
          ${
            isActivelyPlaying
              ? `<div class="playing-bars"><span></span><span></span><span></span></div>`
              : ""
          }
        </div>
        <div class="track-meta">
          <div class="track-title">${qPrefix}${escapeHtml(track.title)}</div>
          <div class="track-sub">${escapeHtml(track.artist)} • ${dateStr} • ${formatTime(
      track.durationMs
    )}</div>
        </div>
        ${
          inQueueMode && !state.selectionMode
            ? `<button class="remove-queue-btn" data-remove-q="${queueIdxOrNull}" title="Убрать из очереди (оставить в папке)">✕</button>`
            : ""
        }
        ${
          !state.selectionMode
            ? `<button class="icon-btn more-inline" data-more="${escapeHtml(
                track.id
              )}" aria-label="Настройки трека">⋮</button>`
            : ""
        }
      </div>
    `;
  }

  function bindGroupHeaderEvents(tracks) {
    document.getElementById("btn-back-from-group")?.addEventListener("click", () => {
      state.libraryGroupSelection = null;
      renderLibraryTab();
    });
    document.getElementById("btn-add-group-to-pl")?.addEventListener("click", () => {
      const grp = state.libraryGroupSelection;
      if (!grp || !tracks || tracks.length === 0) return;
      haptic();
      state.contextTrackIds = tracks.map((t) => t.id);
      state.contextGroupLabel = `${grp.type === "folder" ? "📁 " : "👤 "}${grp.name}`;
      openModal("addToPlaylist");
    });
    document.getElementById("btn-jump-folder-queue")?.addEventListener("click", () => {
      state.libraryFilter = "queue";
      renderLibraryTab();
    });
    document.getElementById("btn-play-group-all")?.addEventListener("click", () => {
      const grp = state.libraryGroupSelection;
      if (!grp) return;
      const isFolder = grp.type === "folder";
      const qLabel = `${isFolder ? "📁 " : "👤 "}${grp.name}`;
      playTrackFromList(tracks, 0, qLabel, `${grp.type}:${grp.name}`);
      state.libraryFilter = "queue";
      renderAll();
      showToast(`Очередь «${grp.name}» запущена`);
    });
  }

  function bindTrackRowsInteraction(container, tracks, isQueueView) {
    container.querySelectorAll(".track-row").forEach((row) => {
      const tid = row.dataset.tid;

      let pressTimer = null;
      let moved = false;
      row.addEventListener("pointerdown", () => {
        if (state.selectionMode) return;
        moved = false;
        pressTimer = setTimeout(() => {
          if (!moved && !state.selectionMode) {
            setSelectionMode(true, tid);
          }
        }, 420);
      });
      row.addEventListener("pointermove", () => {
        moved = true;
        clearTimeout(pressTimer);
      });
      row.addEventListener("pointerup", () => clearTimeout(pressTimer));
      row.addEventListener("pointercancel", () => clearTimeout(pressTimer));

      row.addEventListener("click", (e) => {
        const remQ = e.target.closest("[data-remove-q]");
        if (remQ) {
          e.stopPropagation();
          haptic();
          const qIdx = parseInt(remQ.dataset.removeQ, 10);
          const removedItem = engine.queue[qIdx];
          if (removedItem && state.preShuffleQueueIds.length > 0) {
            state.preShuffleQueueIds = state.preShuffleQueueIds.filter(
              (id) => id !== removedItem.id
            );
          }
          engine.removeQueueAtIndex(qIdx);
          if (engine.queue.length <= 1) {
            state.isQueueShuffled = false;
            state.preShuffleQueueIds = [];
          }
          saveQueueSession();
          renderAll();
          showToast("Убрано из очереди (файл остался в папке)");
          return;
        }

        const moreBtn = e.target.closest("[data-more]");
        if (moreBtn) {
          e.stopPropagation();
          openTrackModal(moreBtn.dataset.more);
          return;
        }

        if (state.selectionMode) {
          toggleSelectTrack(tid);
          return;
        }

        const idx = parseInt(row.dataset.idx, 10);
        if (isQueueView) {
          haptic();
          engine.playIndex(idx);
          saveQueueSession();
          renderAll();
          return;
        }

        if (
          (state.libraryFilter === "folders" || state.libraryFilter === "artists") &&
          state.libraryGroupSelection
        ) {
          const grp = state.libraryGroupSelection;
          const isFolder = grp.type === "folder";
          const qLabel = `${isFolder ? "📁 " : "👤 "}${grp.name}`;
          playTrackFromList(tracks, idx, qLabel, `${grp.type}:${grp.name}`);
          if (isFolder) {
            state.libraryFilter = "queue";
          }
          renderAll();
          showToast(`Очередь «${grp.name}» (${tracks.length} тр.)`);
          return;
        }

        playTrackFromList(tracks, idx, "Все треки", "all:Все треки");
        renderAll();
      });
    });
  }

  // ==================== ONLINE SEARCH, SECURITY VERIFIER & LIVE DOWNLOADER ====================

  const pendingOnlineCallbacks = new Map();
  let onlineReqSeq = 0;

  function saveDownloadedMap() {
    try {
      localStorage.setItem(
        STORAGE_KEYS.DOWNLOADED_MAP,
        JSON.stringify(state.dl.downloadedMap || {})
      );
    } catch (_) {}
  }

  function checkAppOnline() {
    if (
      window.SonoraAndroid &&
      typeof window.SonoraAndroid.isNetworkOnline === "function"
    ) {
      try {
        return !!window.SonoraAndroid.isNetworkOnline();
      } catch (_) {}
    }
    return navigator.onLine !== false;
  }

  function formatBytesMb(bytes) {
    const en = isAppEnglish();
    if (!bytes || bytes <= 0) return en ? "0.0 MB" : "0.0 МБ";
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} ${en ? "KB" : "КБ"}`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} ${en ? "MB" : "МБ"}`;
  }

  function formatSpeedBps(bps) {
    if (!bps || bps <= 0) return "";
    const en = isAppEnglish();
    if (bps < 1024 * 1024) return `${(bps / 1024).toFixed(0)} ${en ? "KB/s" : "КБ/с"}`;
    return `${(bps / (1024 * 1024)).toFixed(2)} ${en ? "MB/s" : "МБ/с"}`;
  }

  function updateNavDownloadBadge() {
    const badge = document.getElementById("nav-dl-active-badge");
    if (!badge) return;
    let activeCount = 0;
    for (const t of state.dl.tasks.values()) {
      if (t.status === "verifying" || t.status === "downloading") {
        activeCount++;
      }
    }
    if (activeCount > 0) {
      badge.style.display = "inline-flex";
      badge.textContent = String(activeCount);
    } else {
      badge.style.display = "none";
    }
  }

  function formatCompactPlays(n) {
    const v = Number(n || 0);
    if (v <= 0) return "";
    const en = isAppEnglish();
    if (v >= 1000000) return `${(v / 1000000).toFixed(1).replace(/\.0$/, "")}M ${en ? "plays" : "просл."}`;
    if (v >= 1000) return `${Math.round(v / 1000)}K ${en ? "plays" : "просл."}`;
    return `${v} ${en ? (v === 1 ? "play" : "plays") : "просл."}`;
  }

  // ==================== MULTI-SOURCE PRE-LISTENING CONTROLLER (NATIVE ANDROID + WEB) ====================
  const scPreviewAudio = window.SonoraAndroid
    ? {
        paused: true,
        preload: "none",
        currentTime: 0,
        duration: 0,
        src: "",
        pause() {},
        play() {
          return Promise.resolve();
        },
        load() {},
        removeAttribute() {},
        addEventListener() {}
      }
    : new Audio();
  if (!window.SonoraAndroid) {
    scPreviewAudio.preload = "auto";
  }
  let scPreviewScrubbing = false;
  let scPreviewPausedByZeroVol = false;
  let scSuggestDebounce = null;

  function hasNativeAndroidPreview() {
    return Boolean(
      window.SonoraAndroid &&
        typeof window.SonoraAndroid.startOnlinePreview === "function"
    );
  }

  function isPreviewCurrentlyPlaying() {
    if (hasNativeAndroidPreview()) {
      return Boolean(state.dl.preview.item && state.dl.preview.playing);
    }
    return Boolean(scPreviewAudio && !scPreviewAudio.paused);
  }

  function pauseActivePreview() {
    if (hasNativeAndroidPreview()) {
      try { window.SonoraAndroid.pauseOnlinePreview(); } catch (_) {}
      if (state.dl.preview.item) {
        state.dl.preview.playing = false;
        state.dl.preview.loading = false;
        renderPreviewCardOnly();
        syncPreviewRowButtons();
      }
      return;
    }
    try { scPreviewAudio.pause(); } catch (_) {}
  }

  function resumeActivePreview() {
    if (!state.dl.preview.item) return;
    if (engine.getSnapshot().playing) engine.pause();
    if (hasNativeAndroidPreview()) {
      try { window.SonoraAndroid.resumeOnlinePreview(); } catch (_) {}
      return;
    }
    scPreviewAudio.play().catch(() => {});
  }

  function seekActivePreview(targetMs) {
    const ms = Math.max(0, Math.round(targetMs || 0));
    state.dl.preview.posMs = ms;
    if (hasNativeAndroidPreview()) {
      try { window.SonoraAndroid.seekOnlinePreview(ms); } catch (_) {}
      return;
    }
    try { scPreviewAudio.currentTime = ms / 1000; } catch (_) {}
  }

  window.onAndroidPreviewEvent = function (ev) {
    if (!ev || !state.dl || !state.dl.preview || !state.dl.preview.item) return;
    const curItem = state.dl.preview.item;
    if (ev.itemId && ev.itemId !== curItem.id) return;

    if (typeof ev.posMs === "number" && !scPreviewScrubbing) {
      state.dl.preview.posMs = Math.max(0, ev.posMs);
    }
    if (typeof ev.durMs === "number" && ev.durMs > 0) {
      state.dl.preview.durMs = ev.durMs;
    }

    const st = ev.status || "";
    if (st === "tick") {
      state.dl.preview.loading = false;
      state.dl.preview.playing = true;
      patchPreviewLiveUi();
      return;
    }
    if (st === "buffering") {
      state.dl.preview.loading = true;
      state.dl.preview.playing = true;
      renderPreviewCardOnly();
      syncPreviewRowButtons();
      return;
    }
    if (st === "playing") {
      state.dl.preview.loading = false;
      state.dl.preview.playing = true;
      renderPreviewCardOnly();
      syncPreviewRowButtons();
      return;
    }
    if (st === "paused") {
      state.dl.preview.loading = false;
      state.dl.preview.playing = false;
      renderPreviewCardOnly();
      syncPreviewRowButtons();
      return;
    }
    if (st === "ended") {
      state.dl.preview.loading = false;
      state.dl.preview.playing = false;
      state.dl.preview.posMs = 0;
      renderPreviewCardOnly();
      syncPreviewRowButtons();
      return;
    }
    if (st === "error") {
      state.dl.preview.loading = false;
      state.dl.preview.playing = false;
      renderPreviewCardOnly();
      syncPreviewRowButtons();
      showToast(ev.error || `Не удалось запустить предпрослушивание (${curItem.platformName || "источник недоступен"})`);
    }
  };

  function buildScStreamParams(item, isDownload) {
    const p = new URLSearchParams();
    p.set("transcodingUrl", item.transcodingUrl || "");
    p.set("trackAuth", item.trackAuth || "");
    p.set("proto", item.transcodingProto || "hls");
    p.set("mime", item.transcodingMime || "audio/mp4");
    p.set("durationMs", String(item.duration || 0));
    if (item.title) p.set("title", item.title);
    if (item.artist) p.set("artist", item.artist);
    if (isDownload && item.sizeBytes > 0) {
      p.set("estBytes", String(item.sizeBytes));
    }
    return p.toString();
  }

  function patchPreviewLiveUi() {
    const prev = state.dl.preview;
    if (!prev.item) return;
    const posEl = document.getElementById("dl-preview-pos");
    const durEl = document.getElementById("dl-preview-dur");
    const slider = document.getElementById("dl-preview-slider");
    const totalMs = prev.durMs > 0 ? prev.durMs : prev.item.duration || 0;
    if (posEl) posEl.textContent = formatDuration(prev.posMs || 0);
    if (durEl) durEl.textContent = formatDuration(totalMs);
    if (slider && !scPreviewScrubbing && totalMs > 0) {
      slider.max = String(totalMs);
      slider.value = String(Math.min(totalMs, Math.max(0, prev.posMs || 0)));
    }
  }

  function renderPreviewCardOnly() {
    const wrap = document.getElementById("dl-preview-wrap");
    if (!wrap) return;
    const prev = state.dl.preview;
    if (!prev.item) {
      wrap.innerHTML = "";
      return;
    }
    const item = prev.item;
    const totalMs = prev.durMs > 0 ? prev.durMs : item.duration || 0;
    const savedTrack = getSavedTrackForRemoteItem(item.id);
    const activeTask = getActiveTaskForItem(item.id);
    const hasArt = item.artUrl && item.artUrl.startsWith("https://");

    wrap.innerHTML = `
      <div class="dl-preview-card">
        <div class="dl-preview-top">
          <div class="dl-preview-cover">
            ${hasArt ? `<img src="${escapeHtml(item.artUrl)}" alt="" />` : buildCoverMarkup(item, false)}
          </div>
          <div class="dl-preview-meta">
            <div class="dl-preview-badge-line">
              ${prev.loading ? `Буферизация (${escapeHtml(item.platformName || "Онлайн")})...` : prev.playing ? `${escapeHtml(item.platformName || "Онлайн")} • Прослушивание` : `Пауза • ${escapeHtml(item.platformName || "Онлайн")}`}
            </div>
            <div class="dl-preview-title">${escapeHtml(item.title)}</div>
            <div class="dl-preview-artist">${escapeHtml(item.artist)}</div>
          </div>
          <div class="dl-card-actions">
            <button type="button" id="btn-sc-prev-toggle" class="dl-preview-btn active" title="${prev.playing ? "Пауза" : "Продолжить"}" style="display:inline-flex;align-items:center;justify-content:center;">
              ${prev.playing ? UI_ICONS.wPause : UI_ICONS.wPlay}
            </button>
            ${
              savedTrack
                ? `<button type="button" id="btn-sc-prev-open-lib" class="dl-action-btn saved" title="Открыть в плеере">✓</button>`
                : activeTask
                ? `<span class="dl-plat-badge sc">⬇ ${activeTask.percent || 0}%</span>`
                : `<button type="button" id="btn-sc-prev-dl" class="dl-action-btn" title="Скачать этот трек">⬇</button>`
            }
            <button type="button" id="btn-sc-prev-close" class="dl-preview-btn" title="Закрыть предпросмотр">✕</button>
          </div>
        </div>
        <div class="dl-preview-seek-row">
          <span id="dl-preview-pos" class="dl-preview-time">${formatDuration(prev.posMs || 0)}</span>
          <input id="dl-preview-slider" type="range" class="dl-preview-slider" min="0" max="${Math.max(1000, totalMs)}" value="${Math.min(totalMs || 1000, prev.posMs || 0)}" />
          <span id="dl-preview-dur" class="dl-preview-time right">${formatDuration(totalMs)}</span>
        </div>
      </div>
    `;

    wrap.querySelector("#btn-sc-prev-toggle")?.addEventListener("click", () => {
      haptic();
      toggleScPreview(item);
    });
    wrap.querySelector("#btn-sc-prev-close")?.addEventListener("click", () => {
      haptic();
      stopScPreview();
    });
    wrap.querySelector("#btn-sc-prev-dl")?.addEventListener("click", () => {
      haptic();
      startTrackDownload(item);
    });
    wrap.querySelector("#btn-sc-prev-open-lib")?.addEventListener("click", () => {
      if (savedTrack) {
        stopScPreview();
        const dlTracks = getAllTracks().filter((x) => x.folder === "Скачанные треки");
        const list = dlTracks.length > 0 ? dlTracks : [savedTrack];
        const i = Math.max(0, list.findIndex((x) => x.id === savedTrack.id));
        playTrackFromList(list, i, "Скачанные треки");
        switchTab("player");
      }
    });

    const slider = wrap.querySelector("#dl-preview-slider");
    if (slider) {
      slider.addEventListener("pointerdown", () => { scPreviewScrubbing = true; });
      slider.addEventListener("input", (e) => {
        const ms = parseInt(e.target.value, 10) || 0;
        const posEl = document.getElementById("dl-preview-pos");
        if (posEl) posEl.textContent = formatDuration(ms);
      });
      const commitSeek = (e) => {
        if (!scPreviewScrubbing) return;
        scPreviewScrubbing = false;
        const ms = parseInt(e.target.value, 10) || 0;
        seekActivePreview(ms);
        patchPreviewLiveUi();
      };
      slider.addEventListener("change", commitSeek);
      slider.addEventListener("pointerup", commitSeek);
    }
  }

  function syncPreviewRowButtons() {
    const activeId = state.dl.preview.item ? state.dl.preview.item.id : "";
    const isPlaying = state.dl.preview.playing;
    const isLoading = state.dl.preview.loading;
    document.querySelectorAll("[data-sc-card-id]").forEach((card) => {
      const cid = card.getAttribute("data-sc-card-id");
      const isCur = cid === activeId;
      card.classList.toggle("previewing", isCur);
      const btn = card.querySelector("[data-preview-btn]");
      if (btn) {
        btn.classList.toggle("active", isCur);
        btn.innerHTML = isCur
          ? isLoading
            ? "..."
            : isPlaying
            ? `<span class="inline-vec-icon" style="margin-right:3px;">${UI_ICONS.wPause.replace('width="16" height="16"', 'width="12" height="12"')}</span>Стоп`
            : `<span class="inline-vec-icon" style="margin-right:3px;">${UI_ICONS.wPlay.replace('width="16" height="16"', 'width="12" height="12"')}</span>Далее`
          : "🎧";
      }
    });
  }

  function stopScPreview() {
    scPreviewPausedByZeroVol = false;
    if (hasNativeAndroidPreview()) {
      try { window.SonoraAndroid.stopOnlinePreview(); } catch (_) {}
    }
    try {
      scPreviewAudio.pause();
      scPreviewAudio.removeAttribute("src");
      scPreviewAudio.load();
    } catch (_) {}
    state.dl.preview = {
      item: null,
      playing: false,
      loading: false,
      posMs: 0,
      durMs: 0
    };
    renderPreviewCardOnly();
    syncPreviewRowButtons();
  }

  function toggleScPreview(item) {
    scPreviewPausedByZeroVol = false;
    if (!item || !item.transcodingUrl) {
      showToast("Поток предпрослушивания недоступен");
      return;
    }
    if (!checkAppOnline()) {
      showToast("Нет подключения к интернету для предпрослушивания");
      return;
    }

    const cur = state.dl.preview.item;
    if (cur && cur.id === item.id) {
      if (hasNativeAndroidPreview()) {
        if (state.dl.preview.loading) {
          stopScPreview();
        } else if (state.dl.preview.playing) {
          pauseActivePreview();
        } else {
          resumeActivePreview();
        }
        return;
      }
      if (scPreviewAudio.paused) {
        if (engine.getSnapshot().playing) engine.pause();
        scPreviewAudio.play().catch(() => {});
      } else {
        scPreviewAudio.pause();
      }
      return;
    }

    // Pause main offline player so both streams never play simultaneously
    if (engine.getSnapshot().playing) {
      engine.pause();
    }

    state.dl.preview = {
      item,
      playing: true,
      loading: true,
      posMs: 0,
      durMs: item.duration || 0
    };
    renderPreviewCardOnly();
    syncPreviewRowButtons();

    if (hasNativeAndroidPreview()) {
      try {
        window.SonoraAndroid.startOnlinePreview(
          JSON.stringify({
            itemId: item.id || "",
            platformName: item.platformName || "Онлайн",
            title: item.title || "",
            artist: item.artist || "",
            transcodingUrl: item.transcodingUrl || "",
            trackAuth: item.trackAuth || "",
            transcodingProto: item.transcodingProto || "direct",
            transcodingMime: item.transcodingMime || "audio/mpeg",
            duration: item.duration || 0
          })
        );
      } catch (_) {
        state.dl.preview.loading = false;
        state.dl.preview.playing = false;
        renderPreviewCardOnly();
        syncPreviewRowButtons();
      }
      return;
    }

    const streamUrl = `/sc-preview?${buildScStreamParams(item, false)}`;
    scPreviewAudio.src = streamUrl;
    scPreviewAudio.play().catch(() => {
      state.dl.preview.loading = false;
      state.dl.preview.playing = false;
      renderPreviewCardOnly();
      syncPreviewRowButtons();
      showToast(`Не удалось запустить предпрослушивание (${item.platformName || "источник недоступен"})`);
    });
  }

  scPreviewAudio.addEventListener("playing", () => {
    if (!state.dl.preview.item) return;
    state.dl.preview.loading = false;
    state.dl.preview.playing = true;
    renderPreviewCardOnly();
    syncPreviewRowButtons();
  });

  scPreviewAudio.addEventListener("pause", () => {
    if (!state.dl.preview.item) return;
    state.dl.preview.playing = false;
    state.dl.preview.loading = false;
    renderPreviewCardOnly();
    syncPreviewRowButtons();
  });

  scPreviewAudio.addEventListener("loadedmetadata", () => {
    if (!state.dl.preview.item) return;
    if (Number.isFinite(scPreviewAudio.duration) && scPreviewAudio.duration > 0) {
      state.dl.preview.durMs = Math.round(scPreviewAudio.duration * 1000);
    }
    patchPreviewLiveUi();
  });

  scPreviewAudio.addEventListener("timeupdate", () => {
    if (!state.dl.preview.item) return;
    state.dl.preview.posMs = Math.round((scPreviewAudio.currentTime || 0) * 1000);
    if (Number.isFinite(scPreviewAudio.duration) && scPreviewAudio.duration > 0) {
      state.dl.preview.durMs = Math.round(scPreviewAudio.duration * 1000);
    }
    patchPreviewLiveUi();
  });

  scPreviewAudio.addEventListener("ended", () => {
    if (!state.dl.preview.item) return;
    state.dl.preview.playing = false;
    state.dl.preview.posMs = 0;
    renderPreviewCardOnly();
    syncPreviewRowButtons();
  });

  function updateNetworkStatusPill() {
    const pill = document.getElementById("dl-net-status-pill");
    const txt = document.getElementById("dl-net-status-text");
    if (!pill || !txt) return;
    const en = isAppEnglish();
    if (state.dl.subMode === "video") {
      pill.classList.remove("offline");
      pill.classList.add("online");
      txt.textContent = en ? "Local ✂" : "Локально ✂";
      return;
    }
    const online = checkAppOnline();
    pill.classList.toggle("offline", !online);
    pill.classList.toggle("online", online);
    txt.textContent = online ? "TLS ✓" : (en ? "Offline" : "Офлайн");
  }

  window.onAndroidOnlineSuggestResult = function (reqId, res) {
    const cb = pendingOnlineCallbacks.get(reqId);
    if (cb) {
      pendingOnlineCallbacks.delete(reqId);
      cb(res);
    }
  };

  function renderSuggestionsBar() {
    const bar = document.getElementById("dl-suggest-bar");
    if (!bar) return;
    const list = state.dl.suggestions || [];
    if (state.dl.platform === "direct" || list.length === 0) {
      bar.style.display = "none";
      bar.innerHTML = "";
      return;
    }
    bar.style.display = "flex";
    bar.innerHTML = list
      .map(
        (s) =>
          `<button type="button" class="dl-suggest-chip" data-sc-sug="${escapeHtml(s)}">🔍 ${escapeHtml(s)}</button>`
      )
      .join("");
    bar.querySelectorAll("[data-sc-sug]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        const val = btn.dataset.scSug || "";
        const inp = document.getElementById("dl-search-input");
        if (inp) inp.value = val;
        state.dl.suggestions = [];
        renderSuggestionsBar();
        runOnlineSearch(val);
      });
    });
  }

  function requestScSuggestions(rawText) {
    clearTimeout(scSuggestDebounce);
    const q = (rawText || "").trim();
    if (q.length < 2 || q.startsWith("http") || !checkAppOnline()) {
      state.dl.suggestions = [];
      renderSuggestionsBar();
      return;
    }
    scSuggestDebounce = setTimeout(() => {
      const apply = (res) => {
        const curInput = (document.getElementById("dl-search-input")?.value || "").trim();
        if (curInput.length < 2) {
          state.dl.suggestions = [];
        } else {
          state.dl.suggestions =
            res && Array.isArray(res.suggestions)
              ? res.suggestions.filter((s) => s.toLowerCase() !== curInput.toLowerCase())
              : [];
        }
        renderSuggestionsBar();
      };
      if (
        window.SonoraAndroid &&
        typeof window.SonoraAndroid.suggestOnlineQueries === "function"
      ) {
        const reqId = `sug_${++onlineReqSeq}_${Date.now()}`;
        pendingOnlineCallbacks.set(reqId, apply);
        window.SonoraAndroid.suggestOnlineQueries(reqId, q);
        return;
      }
      fetch(`/api/online/suggest?q=${encodeURIComponent(q)}`)
        .then((r) => r.json())
        .then(apply)
        .catch(() => {});
    }, 230);
  }

  window.onAndroidOnlineSearchResult = function (reqId, res) {
    const cb = pendingOnlineCallbacks.get(reqId);
    if (cb) {
      pendingOnlineCallbacks.delete(reqId);
      cb(res);
    }
  };

  window.onAndroidUrlSecurityResult = function (reqId, res) {
    const cb = pendingOnlineCallbacks.get(reqId);
    if (cb) {
      pendingOnlineCallbacks.delete(reqId);
      cb(res);
    }
  };

  window.onAndroidLyricsSearchResult = function (reqId, res) {
    const cb = pendingOnlineCallbacks.get(reqId);
    if (cb) {
      pendingOnlineCallbacks.delete(reqId);
      cb(res);
    }
  };

  window.onAndroidCoverSearchResult = function (reqId, res) {
    const cb = pendingOnlineCallbacks.get(reqId);
    if (cb) {
      pendingOnlineCallbacks.delete(reqId);
      cb(res);
    }
  };

  window.onAndroidCoverFetchResult = function (reqId, res) {
    const cb = pendingOnlineCallbacks.get(reqId);
    if (cb) {
      pendingOnlineCallbacks.delete(reqId);
      cb(res);
    }
  };

  window.onAndroidDownloadProgress = function (ev) {
    if (!ev || !ev.taskId) return;
    const task = state.dl.tasks.get(ev.taskId);
    if (!task) return;

    task.status = ev.status || task.status;
    if (typeof ev.stage === "string") task.stage = ev.stage;
    if (typeof ev.percent === "number") task.percent = ev.percent;
    if (typeof ev.downloadedBytes === "number") task.downloadedBytes = ev.downloadedBytes;
    if (typeof ev.totalBytes === "number") task.totalBytes = ev.totalBytes;
    if (typeof ev.speedBps === "number") task.speedBps = ev.speedBps;
    if (ev.platformName) task.platformName = ev.platformName;

    if (ev.status === "completed" && ev.track) {
      task.percent = 100;
      task.savedTrackId = ev.track.id;
      if (task.itemId) {
        state.dl.downloadedMap[task.itemId] = ev.track.id;
        saveDownloadedMap();
      }
      if (
        ev.track.id &&
        ev.track.artUrl &&
        ev.track.artUrl.includes("/custom_art/")
      ) {
        state.trackEdits[ev.track.id] = Object.assign(
          {},
          state.trackEdits[ev.track.id] || {},
          { artUrl: ev.track.artUrl }
        );
        saveTrackEdits();
      }
      let lyrSuffix = "";
      if (ev.track.lyrics && String(ev.track.lyrics).trim()) {
        const synced = hasLrcTimestamps(ev.track.lyrics);
        setTrackLyricsEntry(ev.track, {
          raw: String(ev.track.lyrics).trim(),
          mode: synced ? "lrc" : "auto",
          offsetMs: 0,
          source: ev.track.lyricsSource || task.platformName || "Онлайн"
        });
        lyrSuffix = synced ? " + LRC-текст" : " + текст";
      }
      mergeImportedTracks([ev.track], "Скачанные треки");
      if (!task.fromBatch) {
        showToast(
          `✓ Скачан (${task.platformName || "Онлайн"}): «${
            ev.track.title || task.title
          }»${lyrSuffix}`
        );
      }
      handleBatchItemSettled(task.itemId, true, ev.track.id);
    } else if (ev.status === "error") {
      if (!task.fromBatch) {
        showToast(`🛡 ${task.platformName || "Загрузка"}: ${ev.stage || "Не удалось скачать"}`);
      }
      handleBatchItemSettled(task.itemId, false, "");
    } else if (ev.status === "cancelled") {
      handleBatchItemSettled(task.itemId, false, "");
    }

    updateNavDownloadBadge();
    if (
      ev.status === "completed" ||
      ev.status === "error" ||
      ev.status === "cancelled"
    ) {
      if (state.activeTab === "downloads") renderDownloadsTab();
    } else {
      patchLiveDownloadDom(task);
    }
  };

  function recomputeSourceCountsFromResults(list) {
    const counts = { hitmotop: 0, bandcamp: 0, archive: 0, ytmusic: 0, soundcloud: 0 };
    for (const it of list || []) {
      if (it && it.platformId && counts[it.platformId] !== undefined) {
        counts[it.platformId]++;
      }
    }
    return counts;
  }

  let activeOnlineSearchToken = 0;
  let activeOnlineSearchAbort = null;

  function extractPastedMusicUrl(raw) {
    if (!raw) return "";
    const spUri = String(raw).trim().match(/^spotify:(track|album|playlist|artist):([a-zA-Z0-9]+)$/i);
    if (spUri) {
      return `https://open.spotify.com/${spUri[1].toLowerCase()}/${spUri[2]}`;
    }
    const m = String(raw).match(/https?:\/\/[^\s"'<>]+/i);
    if (m) return m[0];
    if (/^(?:open\.spotify\.com|spotify\.link|spoti\.fi|music\.yandex\.(?:ru|by|kz|com)|music\.youtube\.com|soundcloud\.com|youtu\.be)\/\S+/i.test(raw.trim())) {
      return "https://" + raw.trim();
    }
    return "";
  }

  // ==================== YANDEX MUSIC HYBRID & OAUTH HELPERS (v1.9.29) ====================

  function isAppEnglish() {
    return !!(
      (state.prefs && state.prefs.language === "en") ||
      (window.SonoraI18n && window.SonoraI18n.getLanguage() === "en")
    );
  }

  function sanitizeYmOAuthTokenInput(raw) {
    if (!raw) return "";
    let s = String(raw).trim();
    const m = s.match(/(?:[#?&]|^)access_token=([^&\s"'#]+)/i);
    if (m) s = decodeURIComponent(m[1]);
    if (/^oauth\s+/i.test(s)) s = s.replace(/^oauth\s+/i, "").trim();
    return s.replace(/[\s"'<>]/g, "");
  }

  function initYandexTokenOnBoot() {
    if (
      window.SonoraAndroid &&
      typeof window.SonoraAndroid.getYandexTokenStatus === "function"
    ) {
      try {
        const st = JSON.parse(window.SonoraAndroid.getYandexTokenStatus() || "{}");
        state.dl.ymStatus = Object.assign(state.dl.ymStatus, {
          hasToken: !!st.hasToken,
          masked: st.masked || st.maskedToken || "",
          mode: st.hasToken ? "oauth" : "smart_bridge"
        });
      } catch (_) {}
      renderYmStatusStrip();
      return;
    }

    let saved = "";
    try {
      saved = localStorage.getItem(STORAGE_KEYS.YANDEX_TOKEN) || "";
    } catch (_) {}
    if (saved) {
      fetch("/api/online/yandex-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: saved })
      })
        .then((r) => r.json())
        .then((st) => {
          state.dl.ymStatus = Object.assign(state.dl.ymStatus, {
            hasToken: !!st.hasToken,
            masked: st.masked || "",
            mode: st.hasToken ? "oauth" : "smart_bridge"
          });
          renderYmStatusStrip();
        })
        .catch(() => {});
    } else {
      fetch("/api/online/yandex-token")
        .then((r) => r.json())
        .then((st) => {
          state.dl.ymStatus = Object.assign(state.dl.ymStatus, {
            hasToken: !!st.hasToken,
            masked: st.masked || "",
            mode: st.hasToken ? "oauth" : "smart_bridge"
          });
          renderYmStatusStrip();
        })
        .catch(() => {});
    }
  }

  function verifyAndSaveYandexToken(rawInput, onDone) {
    const clean = sanitizeYmOAuthTokenInput(rawInput);
    state.dl.ymStatus.verifying = true;
    renderYmStatusStrip();

    const finishVerify = (res) => {
      state.dl.ymStatus.verifying = false;
      const hasTok = !!(clean && clean.length >= 12);
      const isRejected = !!(res && (res.valid === false || (clean && res.ok === false)));
      if (isRejected && clean) {
        // Do not persist a dead/rejected token that would break Smart Bridge fallback
        if (window.SonoraAndroid && typeof window.SonoraAndroid.setYandexOAuthToken === "function") {
          window.SonoraAndroid.setYandexOAuthToken("");
        } else {
          try { localStorage.removeItem(STORAGE_KEYS.YANDEX_TOKEN); } catch (_) {}
          fetch("/api/online/yandex-token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: "" })
          }).catch(() => {});
        }
      }
      state.dl.ymStatus.hasToken = hasTok && !isRejected;
      state.dl.ymStatus.mode = state.dl.ymStatus.hasToken ? "oauth" : "smart_bridge";
      if (res && res.login) state.dl.ymStatus.login = res.login;
      if (res && typeof res.hasPlus === "boolean") state.dl.ymStatus.hasPlus = res.hasPlus;
      if (state.dl.ymStatus.hasToken) {
        state.dl.ymStatus.masked = `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
      } else {
        state.dl.ymStatus.masked = "";
        state.dl.ymStatus.login = "";
        state.dl.ymStatus.hasPlus = false;
      }
      renderYmStatusStrip();
      if (state.activeTab === "settings" && state.settingsSubTab === "files") {
        renderSettingsBody();
      }
      if (typeof onDone === "function") onDone(Object.assign({}, res || {}, { rejected: isRejected }));
    };

    if (
      window.SonoraAndroid &&
      typeof window.SonoraAndroid.setYandexOAuthToken === "function"
    ) {
      window.SonoraAndroid.setYandexOAuthToken(clean);
      if (!clean) {
        finishVerify({ ok: true, mode: "smart_bridge" });
        return;
      }
      if (typeof window.SonoraAndroid.verifyYandexToken === "function") {
        const reqId = `ymv_${++onlineReqSeq}_${Date.now()}`;
        pendingOnlineCallbacks.set(reqId, finishVerify);
        window.SonoraAndroid.verifyYandexToken(reqId);
      } else {
        finishVerify({ ok: true, valid: true });
      }
      return;
    }

    try {
      if (clean) localStorage.setItem(STORAGE_KEYS.YANDEX_TOKEN, clean);
      else localStorage.removeItem(STORAGE_KEYS.YANDEX_TOKEN);
    } catch (_) {}

    fetch("/api/online/yandex-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: clean })
    })
      .then(() => {
        if (!clean) return { ok: true, mode: "smart_bridge" };
        return fetch("/api/online/yandex-token?verify=1").then((r) => r.json());
      })
      .then(finishVerify)
      .catch(() => finishVerify({ ok: !!clean, valid: !!clean }));
  }

  function renderYmStatusStrip() {
    const strip = document.getElementById("dl-ym-status-strip");
    if (!strip) return;
    const st = state.dl.ymStatus || {};
    const isOAuth = !!st.hasToken;
    const plusTag = st.login
      ? ` (${escapeHtml(st.login)}${st.hasPlus ? " • Плюс 320" : ""})`
      : st.masked
      ? ` (${escapeHtml(st.masked)})`
      : "";
    strip.innerHTML = `
      <div class="dl-ym-status-left">
        <span class="dl-ym-dot ${isOAuth ? "oauth" : ""}"></span>
        <span>${
          isOAuth
            ? `Яндекс Музыка: Прямой OAuth${plusTag}`
            : "Яндекс Музыка: Умный мост (без входа)"
        }</span>
      </div>
      <button type="button" class="dl-ym-cfg-btn" id="btn-dl-ym-token">⚙ Токен ЯМ</button>
    `;
    strip.querySelector("#btn-dl-ym-token")?.addEventListener("click", () => {
      haptic();
      openModal("yandexAuth");
    });
  }

  function runOnlineSearch(forceQuery, explicitBackendPlat) {
    updateNetworkStatusPill();
    clearTimeout(scSuggestDebounce);
    state.dl.suggestions = [];
    renderSuggestionsBar();

    const rawCandidate =
      typeof forceQuery === "string"
        ? forceQuery.trim()
        : (document.getElementById("dl-search-input")?.value ?? state.dl.query ?? "").trim();

    // Auto-route pasted music/playlist URLs straight to the Link & Playlist resolver!
    const detectedUrl = extractPastedMusicUrl(rawCandidate);
    if (detectedUrl) {
      state.dl.platform = "direct";
      state.dl.loading = false;
      state.dl.error = "";
      renderDownloadsTab();
      const dirInput = document.getElementById("dl-direct-url-input");
      if (dirInput) dirInput.value = detectedUrl;
      verifyDirectUrlSafety(detectedUrl);
      return;
    }

    const searchToken = ++activeOnlineSearchToken;
    if (activeOnlineSearchAbort) {
      try { activeOnlineSearchAbort.abort(); } catch (_) {}
      activeOnlineSearchAbort = null;
    }

    if (!checkAppOnline()) {
      state.dl.loading = false;
      state.dl.error =
        "Нет подключения к интернету. Подключитесь к Wi-Fi или мобильной сети для поиска и предпрослушивания — ранее скачанные треки уже доступны офлайн в «Медиатеке».";
      renderDownloadsTab();
      return;
    }

    const q = rawCandidate;
    state.dl.query = q;
    state.dl.loading = true;
    state.dl.error = "";
    state.dl.initialized = true;

    const backendPlat =
      explicitBackendPlat ||
      (state.dl.platform === "direct" || state.dl.platform === "spotify"
        ? "all"
        : state.dl.platform || "all");
    state.dl.lastFetchMode = backendPlat;
    renderDownloadsTab();

    const applySearchResponse = (res) => {
      if (searchToken !== activeOnlineSearchToken) return;
      state.dl.loading = false;
      if (res && res.ok) {
        const arr = Array.isArray(res.items) ? res.items : [];
        state.dl.results = arr;
        if (backendPlat === "all") {
          state.dl.sourceCounts = recomputeSourceCountsFromResults(arr);
        } else {
          state.dl.sourceCounts = Object.assign(
            {},
            state.dl.sourceCounts || {},
            { [backendPlat]: arr.length }
          );
        }
        state.dl.error = "";
      } else {
        state.dl.results = [];
        state.dl.error = (res && res.error) || "Не удалось выполнить поиск";
      }
      if (state.activeTab === "downloads") renderDownloadsTab();
    };

    if (
      window.SonoraAndroid &&
      typeof window.SonoraAndroid.searchOnlineTracks === "function"
    ) {
      const reqId = `srch_${++onlineReqSeq}_${Date.now()}`;
      pendingOnlineCallbacks.set(reqId, applySearchResponse);
      window.SonoraAndroid.searchOnlineTracks(reqId, backendPlat, q);
      return;
    }

    const abortCtrl = new AbortController();
    activeOnlineSearchAbort = abortCtrl;
    fetch(
      `/api/online/search?platform=${encodeURIComponent(backendPlat)}&q=${encodeURIComponent(q)}`,
      { signal: abortCtrl.signal }
    )
      .then((r) => r.json())
      .then(applySearchResponse)
      .catch((err) => {
        if (err && err.name === "AbortError") return;
        if (searchToken !== activeOnlineSearchToken) return;
        state.dl.loading = false;
        state.dl.error = "Не удалось подключиться к поисковым серверам";
        if (state.activeTab === "downloads") renderDownloadsTab();
      });
  }

  function verifyDirectUrlSafety(rawUrl) {
    const extracted = extractPastedMusicUrl(rawUrl) || (rawUrl || "").trim();
    if (!extracted) {
      showToast("Вставьте ссылку на трек, альбом или плейлист (Яндекс Музыка, YT Music, SoundCloud, Bandcamp, Archive.org)");
      return;
    }
    if (!checkAppOnline()) {
      showToast("Нет подключения к интернету для проверки ссылки");
      return;
    }

    state.dl.directVerdict = { loading: true, rawUrl: extracted };
    const dlScroll = document.getElementById("downloads-scroll-body");
    if (dlScroll) dlScroll.scrollTop = 0;
    renderDirectVerdictBox();

    const handleResult = (res) => {
      const merged = Object.assign({ loading: false, rawUrl: extracted }, res || {});
      if (!Array.isArray(merged.tracks) && Array.isArray(merged.items)) {
        merged.tracks = merged.items;
      }
      if (merged.isCollection && Array.isArray(merged.tracks)) {
        initCollectionPaginationState(merged);
        merged._selectedSet = new Set(merged.tracks.map((t) => t.id));
        merged._autoPlaylist = true;
        merged._playlistName =
          merged.collectionTitle ||
          merged.title ||
          (isAppEnglish() ? "Downloaded Playlist" : "Скачанный плейлист");
      }
      state.dl.directVerdict = merged;
      renderDirectVerdictBox();
    };

    if (
      window.SonoraAndroid &&
      typeof window.SonoraAndroid.verifyDownloadUrl === "function"
    ) {
      const reqId = `ver_${++onlineReqSeq}_${Date.now()}`;
      pendingOnlineCallbacks.set(reqId, handleResult);
      window.SonoraAndroid.verifyDownloadUrl(reqId, extracted);
      return;
    }

    fetch(`/api/online/verify?url=${encodeURIComponent(extracted)}`)
      .then((r) => r.json())
      .then(handleResult)
      .catch((e) => {
        handleResult({ safe: false, reason: e.message || "Сбой проверки ссылки" });
      });
  }

  const COLLECTION_PAGE_SIZE = 100;

  function initCollectionPaginationState(v) {
    if (!v || !Array.isArray(v.tracks)) return;
    if (v._pagesMap instanceof Map) return;
    v._pageSize = COLLECTION_PAGE_SIZE;
    v._pagesMap = new Map();
    const initialSlice = v.tracks.map((tr, i) =>
      Object.assign({}, tr, { _displayNum: i + 1 })
    );
    if (initialSlice.length <= COLLECTION_PAGE_SIZE) {
      v._pagesMap.set(0, initialSlice);
    } else {
      for (let off = 0; off < initialSlice.length; off += COLLECTION_PAGE_SIZE) {
        const pIdx = Math.floor(off / COLLECTION_PAGE_SIZE);
        v._pagesMap.set(pIdx, initialSlice.slice(off, off + COLLECTION_PAGE_SIZE));
      }
    }
    v._activePageIdx = 0;
    v._loadingPageIdx = -1;
    v._loadingAll = false;
    v._stopLoadAll = false;
    v.totalTrackCount = Math.max(
      initialSlice.length,
      Number(v.totalTrackCount) || initialSlice.length
    );
    v.hasMore =
      typeof v.hasMore === "boolean"
        ? v.hasMore
        : v.totalTrackCount > initialSlice.length;
    rebuildCollectionTracksFromPages(v);
  }

  function rebuildCollectionTracksFromPages(v) {
    if (!v || !(v._pagesMap instanceof Map)) return;
    const sortedKeys = Array.from(v._pagesMap.keys()).sort((a, b) => a - b);
    const merged = [];
    const seenIds = new Set();
    let rawSlotCount = 0;
    for (const pIdx of sortedKeys) {
      const arr = v._pagesMap.get(pIdx) || [];
      rawSlotCount += arr.length;
      for (const tr of arr) {
        if (!tr || !tr.id) continue;
        if (!seenIds.has(tr.id)) {
          seenIds.add(tr.id);
          merged.push(tr);
        }
      }
    }
    v.tracks = merged;
    v._loadedSlotCount = rawSlotCount;
    v.totalTrackCount = Math.max(
      rawSlotCount,
      Number(v.totalTrackCount) || rawSlotCount
    );
  }

  function fetchCollectionPageRemote(rawUrl, offset, limit) {
    return new Promise((resolve) => {
      if (
        window.SonoraAndroid &&
        typeof window.SonoraAndroid.fetchCollectionPage === "function"
      ) {
        const reqId = `colpg_${++onlineReqSeq}_${Date.now()}`;
        pendingOnlineCallbacks.set(reqId, (res) => resolve(res || { safe: false }));
        window.SonoraAndroid.fetchCollectionPage(reqId, rawUrl, offset, limit);
        return;
      }
      fetch(
        `/api/online/verify?url=${encodeURIComponent(rawUrl)}&offset=${offset}&limit=${limit}`
      )
        .then((r) => r.json())
        .then((res) => resolve(res || { safe: false }))
        .catch((e) =>
          resolve({ safe: false, reason: e.message || "Ошибка догрузки страницы" })
        );
    });
  }

  async function loadCollectionRangePage(v, pageIdx, autoSelectNew = true, switchActive = true) {
    if (!v || !v.rawUrl) return false;
    initCollectionPaginationState(v);
    if (v._pagesMap.has(pageIdx)) {
      if (switchActive) {
        v._activePageIdx = pageIdx;
        renderDirectVerdictBox();
      }
      return true;
    }
    if (v._loadingPageIdx === pageIdx) return false;

    const offset = pageIdx * COLLECTION_PAGE_SIZE;
    v._loadingPageIdx = pageIdx;
    if (switchActive) v._activePageIdx = pageIdx;
    renderDirectVerdictBox();

    const res = await fetchCollectionPageRemote(v.rawUrl, offset, COLLECTION_PAGE_SIZE);
    if (state.dl.directVerdict !== v) return false;
    v._loadingPageIdx = -1;

    const rawItems = Array.isArray(res.tracks)
      ? res.tracks
      : Array.isArray(res.items)
      ? res.items
      : [];
    if (!res.safe || rawItems.length === 0) {
      if (res && res.hasMore === false) v.hasMore = false;
      renderDirectVerdictBox();
      if (!v._loadingAll) {
        showToast(
          res.reason ||
            (isAppEnglish()
              ? "No additional tracks found in this range"
              : "В этом диапазоне больше нет доступных треков")
        );
      }
      return false;
    }

    const fallbackCover = v.collectionArtUrl || "";
    const stamped = rawItems.map((tr, i) => {
      const copy = Object.assign({}, tr, { _displayNum: offset + i + 1 });
      if (!copy.artUrl && fallbackCover) copy.artUrl = fallbackCover;
      return copy;
    });
    v._pagesMap.set(pageIdx, stamped);
    if (Number(res.totalTrackCount) > 0) {
      v.totalTrackCount = Math.max(v.totalTrackCount || 0, Number(res.totalTrackCount));
    }
    if (typeof res.hasMore === "boolean") {
      v.hasMore = res.hasMore;
    }
    rebuildCollectionTracksFromPages(v);

    if (autoSelectNew && v._selectedSet instanceof Set) {
      for (const tr of stamped) {
        if (tr && tr.id) v._selectedSet.add(tr.id);
      }
    }
    renderDirectVerdictBox();
    return true;
  }

  async function loadAllCollectionPages(v) {
    if (!v || v._loadingAll) return;
    initCollectionPaginationState(v);
    v._loadingAll = true;
    v._stopLoadAll = false;
    renderDirectVerdictBox();

    let loadedNew = 0;
    for (let step = 0; step < 30; step++) {
      if (state.dl.directVerdict !== v || v._stopLoadAll) break;
      const totalKnown = Math.max(v.totalTrackCount || 0, v._loadedSlotCount || 0);
      const expectedPages = Math.max(
        Math.ceil(totalKnown / COLLECTION_PAGE_SIZE),
        v.hasMore ? (v._pagesMap.size + 1) : v._pagesMap.size
      );
      let nextIdx = -1;
      for (let p = 0; p < expectedPages; p++) {
        if (!v._pagesMap.has(p)) {
          nextIdx = p;
          break;
        }
      }
      if (nextIdx < 0) break;
      const ok = await loadCollectionRangePage(v, nextIdx, true, false);
      if (!ok) break;
      loadedNew++;
    }

    if (state.dl.directVerdict === v) {
      v._loadingAll = false;
      v._loadingPageIdx = -1;
      const allExpectedLoaded =
        (v._loadedSlotCount || v.tracks.length) >= (v.totalTrackCount || 0);
      if (allExpectedLoaded) v.hasMore = false;
      renderDirectVerdictBox();
      if (loadedNew > 0) {
        showToast(
          isAppEnglish()
            ? `✓ Loaded ${v.tracks.length} tracks total`
            : `✓ В список загружено треков: ${v.tracks.length}`
        );
      }
    }
  }

  function renderDirectVerdictBox() {
    renderYmStatusStrip();
    const box = document.getElementById("dl-direct-verdict");
    if (!box) return;
    const v = state.dl.directVerdict;
    if (!v) {
      box.innerHTML = "";
      return;
    }
    if (v.loading) {
      box.innerHTML = `
        <div class="dl-verdict-card">
          <div class="dl-verdict-head"><span>🔍 Разбираем ссылку (трек, альбом или плейлист)...</span></div>
          <div class="dl-progress-rail"><div class="dl-progress-fill verifying"></div></div>
        </div>
      `;
      return;
    }

    if (!v.safe) {
      const isYmHint = /яндекс|yandex|регион|vpn|oauth/i.test(
        `${v.reason || ""} ${v.rawUrl || ""}`
      );
      box.innerHTML = `
        <div class="dl-verdict-card unsafe">
          <div class="dl-verdict-head" style="color:#EF4444;">
            <span>⛔ Не удалось открыть ссылку</span>
          </div>
          <div>${escapeHtml(v.reason || "Не удалось подтвердить аудиопоток или плейлист по этой ссылке")}</div>
          <div class="dl-verdict-checks">
            <span class="dl-check-pill ${v.https !== false ? "" : "bad"}">${
        v.https !== false ? "✓ HTTPS" : "✕ Не HTTPS"
      }</span>
            <span class="dl-check-pill bad">✕ Недоступно</span>
          </div>
          ${
            isYmHint
              ? `<div style="margin-top:8px;">
                   <button type="button" class="pill-btn accent" id="btn-verdict-open-ym-auth" style="width:100%;justify-content:center;">
                     ⚙ Настроить OAuth-токен Яндекс Музыки
                   </button>
                 </div>`
              : ""
          }
        </div>
      `;
      box.querySelector("#btn-verdict-open-ym-auth")?.addEventListener("click", () => {
        haptic();
        openModal("yandexAuth");
      });
      return;
    }

    // ==================== MULTI-TRACK PLAYLIST / ALBUM CARD ====================
    if (v.isCollection && Array.isArray(v.tracks) && v.tracks.length > 0) {
      initCollectionPaginationState(v);
      if (!(v._selectedSet instanceof Set)) {
        v._selectedSet = new Set(v.tracks.map((t) => t.id));
      }
      if (typeof v._autoPlaylist !== "boolean") v._autoPlaylist = true;
      if (typeof v._playlistName !== "string") {
        v._playlistName =
          v.collectionTitle ||
          (isAppEnglish() ? "Downloaded Playlist" : "Скачанный плейлист");
      }

      const en = isAppEnglish();
      const loadedCount = v.tracks.length;
      const loadedSlots = v._loadedSlotCount || loadedCount;
      const totalExpected = Math.max(
        loadedSlots,
        Number(v.totalTrackCount) || loadedSlots
      );
      const selCount = v._selectedSet.size;
      const colKindLabel =
        v.collectionType === "album"
          ? en
            ? "Album"
            : "Альбом"
          : en
          ? "Playlist"
          : "Плейлист";
      const platLabel = v.platformName || (en ? "Online" : "Онлайн");
      const ymBadge =
        v.platformId === "yandex"
          ? v.yandexMode === "oauth_direct" || v.yandexMode === "plus_hybrid"
            ? "OAuth • 320 kbps"
            : en
            ? "Smart Bridge"
            : "Умный мост"
          : v.platformId === "spotify"
          ? en
            ? "Smart Bridge"
            : "Умный мост"
          : "";

      const knownPages = Math.max(1, Math.ceil(totalExpected / COLLECTION_PAGE_SIZE));
      const numPages =
        v.hasMore && loadedSlots >= knownPages * COLLECTION_PAGE_SIZE
          ? knownPages + 1
          : knownPages;
      const isLargeCollection =
        numPages > 1 || totalExpected > COLLECTION_PAGE_SIZE || !!v.hasMore;

      let activePageIdx = Number(v._activePageIdx) || 0;
      if (activePageIdx < 0 || activePageIdx >= numPages) {
        activePageIdx = 0;
        v._activePageIdx = 0;
      }

      let unloadedPageCount = 0;
      for (let p = 0; p < numPages; p++) {
        if (!v._pagesMap.has(p)) unloadedPageCount++;
      }
      const hasUnloadedPages = unloadedPageCount > 0 || !!v.hasMore;

      const activePageTracks = v._pagesMap.get(activePageIdx) || [];
      const isPageFetching =
        v._loadingPageIdx === activePageIdx && !v._pagesMap.has(activePageIdx);
      const activeRangeStart = activePageIdx * COLLECTION_PAGE_SIZE + 1;
      const activeRangeEnd =
        activePageTracks.length > 0
          ? activePageIdx * COLLECTION_PAGE_SIZE + activePageTracks.length
          : Math.min(
              Math.max(totalExpected, (activePageIdx + 1) * COLLECTION_PAGE_SIZE),
              (activePageIdx + 1) * COLLECTION_PAGE_SIZE
            );

      const PREVIEW_ROW_CAP = 12;
      const canCollapse = activePageTracks.length > 14;
      const isExpanded = !canCollapse || !!v._expandedAll;
      const visibleTracks = isExpanded
        ? activePageTracks
        : activePageTracks.slice(0, PREVIEW_ROW_CAP);

      const rowsHtml = isPageFetching
        ? `
          <div style="padding:10px 8px;text-align:center;font-size:12px;color:var(--text-muted);">
            <div style="margin-bottom:6px;font-weight:700;color:var(--text-main);">
              ⏳ ${
                en
                  ? `Loading tracks ${activeRangeStart}–${activeRangeEnd}...`
                  : `Загружаем треки ${activeRangeStart}–${activeRangeEnd}...`
              }
            </div>
            <div class="dl-progress-rail"><div class="dl-progress-fill verifying"></div></div>
          </div>
        `
        : visibleTracks
            .map((tr, idx) => {
              const checked = v._selectedSet.has(tr.id);
              const alreadySaved = getSavedTrackForRemoteItem(tr.id);
              const activeTask = getActiveTaskForItem(tr.id);
              const isPrevPlaying =
                state.dl.preview.item &&
                state.dl.preview.item.id === tr.id &&
                (state.dl.preview.playing || state.dl.preview.loading);
              const durTxt = tr.duration > 0 ? formatDuration(tr.duration) : "";
              const dispNum =
                tr._displayNum || activePageIdx * COLLECTION_PAGE_SIZE + idx + 1;
              const quickDlActionHtml = alreadySaved
                ? `<span class="dl-pl-tr-saved" data-pl-play-saved="${escapeHtml(alreadySaved.id)}" title="${
                    en ? "Play in Player" : "Слушать в плеере"
                  }" style="cursor:pointer;">✓ ${en ? "Saved" : "Скачан"}</span>`
                : activeTask
                ? `<button type="button" class="dl-pl-dl-btn is-busy" data-pl-cancel-task="${escapeHtml(
                    activeTask.taskId
                  )}" title="${en ? "Cancel download" : "Отменить загрузку"}">✕</button>`
                : `<button type="button" class="dl-pl-dl-btn" data-pl-dl-id="${escapeHtml(tr.id)}" title="${
                    en ? "Download this track" : "Скачать этот трек"
                  }">⬇</button>`;
              return `
                <div class="dl-pl-row ${checked ? "is-selected" : ""}" data-pl-row-id="${escapeHtml(tr.id)}">
                  <input type="checkbox" data-pl-check="${escapeHtml(tr.id)}" ${checked ? "checked" : ""} />
                  <span class="dl-pl-idx">${dispNum}</span>
                  <div class="dl-pl-tr-meta">
                    <div class="dl-pl-tr-title">${escapeHtml(tr.title || "Track")}</div>
                    <div class="dl-pl-tr-sub">${escapeHtml(tr.artist || platLabel)}${durTxt ? ` • ${durTxt}` : ""}</div>
                  </div>
                  <div class="dl-pl-row-acts">
                    <button type="button" class="dl-pl-prev-btn" data-pl-prev-id="${escapeHtml(tr.id)}" title="${
                en ? "Preview" : "Прослушать"
              }">${isPrevPlaying ? "⏸" : "🎧"}</button>
                    ${quickDlActionHtml}
                  </div>
                </div>
              `;
            })
            .join("");

      let pagesBoxHtml = "";
      if (isLargeCollection) {
        const rangeChipsHtml = Array.from({ length: numPages }, (_, p) => {
          const rStart = p * COLLECTION_PAGE_SIZE + 1;
          const loadedArr = v._pagesMap.get(p);
          const isLoaded = Array.isArray(loadedArr) && loadedArr.length > 0;
          const rEnd = isLoaded
            ? p * COLLECTION_PAGE_SIZE + loadedArr.length
            : totalExpected >= rStart
            ? Math.min(totalExpected, (p + 1) * COLLECTION_PAGE_SIZE)
            : (p + 1) * COLLECTION_PAGE_SIZE;
          const isFetchingChip = v._loadingPageIdx === p;
          const cls = [
            "dl-pl-range-chip",
            isLoaded ? "is-loaded" : "",
            p === activePageIdx ? "is-active" : ""
          ]
            .filter(Boolean)
            .join(" ");
          const mark = isFetchingChip ? " ⏳" : isLoaded ? " ✓" : "";
          return `<button type="button" class="${cls}" data-pl-range-page="${p}">${rStart}–${rEnd}${mark}</button>`;
        }).join("");

        const loadAllBtnLabel =
          totalExpected > loadedSlots
            ? en
              ? `⬇ Load all (${totalExpected})`
              : `⬇ Все ${totalExpected}`
            : en
            ? `⬇ Load all`
            : `⬇ Загрузить все`;

        pagesBoxHtml = `
          <div class="dl-pl-pages-box">
            <div class="dl-pl-pages-top">
              <span class="dl-pl-pages-label">${
                en
                  ? `Loaded: <strong>${loadedCount}</strong> of <strong>${totalExpected}${
                      v.hasMore && totalExpected <= loadedSlots + 1 ? "+" : ""
                    }</strong>`
                  : `В списке: <strong>${loadedCount}</strong> из <strong>${totalExpected}${
                      v.hasMore && totalExpected <= loadedSlots + 1 ? "+" : ""
                    }</strong>`
              }</span>
              <div class="dl-pl-pages-actions">
                ${
                  v._loadingAll
                    ? `<button type="button" class="dl-pl-page-action-btn" id="btn-pl-stop-load-all">⏹ ${
                        en ? "Stop" : "Стоп"
                      }</button>`
                    : hasUnloadedPages
                    ? `
                      <button type="button" class="dl-pl-page-action-btn" id="btn-pl-load-next100" ${
                        v._loadingPageIdx >= 0 ? "disabled" : ""
                      }>+100 ${en ? "tracks" : "тр."}</button>
                      <button type="button" class="dl-pl-page-action-btn primary" id="btn-pl-load-all" ${
                        v._loadingPageIdx >= 0 ? "disabled" : ""
                      }>${loadAllBtnLabel}</button>
                    `
                    : `<span class="dl-check-pill">✓ ${
                        en ? "All tracks loaded" : "Все треки загружены"
                      }</span>`
                }
              </div>
            </div>
            <div class="dl-pl-range-strip" id="dl-pl-range-strip">${rangeChipsHtml}</div>
          </div>
        `;
      }

      const outerScroll = document.getElementById("downloads-scroll-body");
      const prevOuterScroll = outerScroll ? outerScroll.scrollTop : 0;
      const prevStrip = box.querySelector("#dl-pl-range-strip");
      const prevStripScroll = prevStrip ? prevStrip.scrollLeft : -1;

      const dlBtnLabel = en
        ? `⬇ Download ${v._autoPlaylist ? "Playlist" : "Selected"} (${selCount})`
        : `⬇ Скачать ${v._autoPlaylist ? "плейлист" : "выбранные"} (${selCount})`;

      const counterHtml = en
        ? `Selected: <strong>${selCount}</strong> of ${loadedCount}${
            totalExpected > loadedCount ? ` (total ${totalExpected})` : ""
          }`
        : `Выбрано: <strong>${selCount}</strong> из ${loadedCount}${
            totalExpected > loadedCount ? ` (всего ${totalExpected})` : ""
          }`;

      box.innerHTML = `
        <div class="dl-playlist-card">
          <div class="dl-pl-head">
            <div class="dl-pl-cover">${buildPlaylistCoverMarkup(
              v.tracks,
              v.collectionArtUrl || "",
              false
            )}</div>
            <div class="dl-pl-head-meta">
              <div class="dl-pl-badge-row">
                <span class="dl-pl-type-pill">${escapeHtml(colKindLabel)} • ${totalExpected}${
        v.hasMore && totalExpected <= loadedSlots + 1 ? "+" : ""
      }</span>
                <span class="dl-check-pill">✓ ${escapeHtml(platLabel)}</span>
                ${ymBadge ? `<span class="dl-check-pill">${escapeHtml(ymBadge)}</span>` : ""}
              </div>
              <div class="dl-pl-title">${escapeHtml(
                v.collectionTitle || (en ? "Playlist" : "Плейлист")
              )}</div>
              <div class="dl-pl-sub">${escapeHtml(v.collectionAuthor || platLabel)}</div>
            </div>
          </div>

          <div class="dl-pl-auto-box">
            <label class="dl-pl-auto-check">
              <input type="checkbox" id="dl-pl-auto-create" ${v._autoPlaylist ? "checked" : ""} />
              <span>${
                en
                  ? "Assemble downloaded tracks into a Sonora playlist"
                  : "Собрать скачанные треки в плейлист Sonora"
              }</span>
            </label>
            ${
              v._autoPlaylist
                ? `<input type="text" id="dl-pl-custom-name" class="dl-pl-name-input" value="${escapeHtml(
                    v._playlistName
                  )}" placeholder="${
                    en ? "Playlist name in Library" : "Название плейлиста в Медиатеке"
                  }" />`
                : ""
            }
          </div>

          ${pagesBoxHtml}

          <button
            type="button"
            id="btn-dl-start-playlist-batch"
            data-start-pl-batch="1"
            class="pill-btn accent"
            style="width:100%;justify-content:center;padding:10px 14px;font-weight:800;"
            ${selCount === 0 ? "disabled" : ""}
          >
            ${dlBtnLabel}
          </button>

          <div class="dl-pl-toolbar">
            <span id="dl-pl-sel-counter">${counterHtml}</span>
            <div class="dl-pl-toolbar-btns">
              ${
                isLargeCollection && activePageTracks.length > 0
                  ? `<button type="button" class="dl-pl-mini-btn" id="btn-pl-sel-range" title="${
                      en
                        ? "Select only tracks on this page"
                        : "Выбрать только треки текущего диапазона"
                    }">${activeRangeStart}–${activeRangeEnd}</button>`
                  : ""
              }
              <button type="button" class="dl-pl-mini-btn" id="btn-pl-sel-all">${
                isLargeCollection
                  ? en
                    ? "All"
                    : "Все"
                  : en
                  ? "Select all"
                  : "Выбрать все"
              }</button>
              <button type="button" class="dl-pl-mini-btn" id="btn-pl-sel-new">${
                en ? "Only new" : "Новые"
              }</button>
              <button type="button" class="dl-pl-mini-btn" id="btn-pl-sel-none">${
                isLargeCollection
                  ? en
                    ? "None"
                    : "Сброс"
                  : en
                  ? "Clear"
                  : "Снять выбор"
              }</button>
            </div>
          </div>

          <div class="dl-pl-list">${rowsHtml}</div>

          ${
            canCollapse && !isPageFetching
              ? `<button type="button" class="dl-pl-expand-btn" id="btn-pl-toggle-expand">
                   ${
                     isExpanded
                       ? en
                         ? `▲ Collapse list`
                         : `▲ Свернуть список`
                       : isLargeCollection
                       ? en
                         ? `▼ Show all ${activePageTracks.length} in range ${activeRangeStart}–${activeRangeEnd}`
                         : `▼ Показать все в диапазоне ${activeRangeStart}–${activeRangeEnd} (${activePageTracks.length})`
                       : en
                       ? `▼ Show all tracks (${activePageTracks.length})`
                       : `▼ Показать все треки (${activePageTracks.length})`
                   }
                 </button>`
              : ""
          }

          ${
            isExpanded && visibleTracks.length > 8 && !isPageFetching
              ? `<button
                   type="button"
                   data-start-pl-batch="1"
                   class="pill-btn accent"
                   style="width:100%;justify-content:center;padding:10px 14px;font-weight:800;"
                   ${selCount === 0 ? "disabled" : ""}
                 >
                   ${dlBtnLabel}
                 </button>`
              : ""
          }
        </div>
      `;

      if (outerScroll && prevOuterScroll > 0) {
        outerScroll.scrollTop = prevOuterScroll;
      }
      const newStrip = box.querySelector("#dl-pl-range-strip");
      if (newStrip) {
        if (prevStripScroll >= 0) {
          newStrip.scrollLeft = prevStripScroll;
        }
        const activeChip = newStrip.querySelector(".dl-pl-range-chip.is-active");
        if (activeChip) {
          const chipLeft = activeChip.offsetLeft;
          const chipRight = chipLeft + activeChip.offsetWidth;
          if (
            chipLeft < newStrip.scrollLeft ||
            chipRight > newStrip.scrollLeft + newStrip.clientWidth
          ) {
            newStrip.scrollLeft = Math.max(
              0,
              chipLeft - (newStrip.clientWidth - activeChip.offsetWidth) / 2
            );
          }
        }
      }

      const syncPlSelectionDom = () => {
        const curSel = v._selectedSet.size;
        const cntEl = box.querySelector("#dl-pl-sel-counter");
        if (cntEl) {
          cntEl.innerHTML = isAppEnglish()
            ? `Selected: <strong>${curSel}</strong> of ${loadedCount}${
                totalExpected > loadedCount ? ` (total ${totalExpected})` : ""
              }`
            : `Выбрано: <strong>${curSel}</strong> из ${loadedCount}${
                totalExpected > loadedCount ? ` (всего ${totalExpected})` : ""
              }`;
        }
        box.querySelectorAll("[data-pl-check]").forEach((c) => {
          const on = v._selectedSet.has(c.dataset.plCheck);
          c.checked = on;
          c.closest(".dl-pl-row")?.classList.toggle("is-selected", on);
        });
        box.querySelectorAll("[data-start-pl-batch]").forEach((dlBtn) => {
          dlBtn.disabled = curSel === 0;
          dlBtn.textContent = isAppEnglish()
            ? `⬇ Download ${v._autoPlaylist ? "Playlist" : "Selected"} (${curSel})`
            : `⬇ Скачать ${v._autoPlaylist ? "плейлист" : "выбранные"} (${curSel})`;
        });
      };

      box.querySelectorAll("[data-pl-range-page]").forEach((chip) => {
        chip.addEventListener("click", () => {
          haptic();
          const pIdx = parseInt(chip.dataset.plRangePage || "0", 10);
          if (Number.isNaN(pIdx)) return;
          loadCollectionRangePage(v, pIdx, true, true);
        });
      });

      box.querySelector("#btn-pl-load-next100")?.addEventListener("click", async () => {
        haptic();
        let nextP = -1;
        for (let p = 0; p < numPages; p++) {
          if (!v._pagesMap.has(p)) {
            nextP = p;
            break;
          }
        }
        if (nextP < 0 && v.hasMore) nextP = numPages;
        if (nextP >= 0) {
          const ok = await loadCollectionRangePage(v, nextP, true, true);
          if (ok) {
            const chunk = v._pagesMap.get(nextP) || [];
            const sNum = nextP * COLLECTION_PAGE_SIZE + 1;
            const eNum = nextP * COLLECTION_PAGE_SIZE + chunk.length;
            showToast(
              isAppEnglish()
                ? `✓ Loaded tracks ${sNum}–${eNum}`
                : `✓ Догружены треки ${sNum}–${eNum}`
            );
          }
        }
      });

      box.querySelector("#btn-pl-load-all")?.addEventListener("click", () => {
        haptic();
        loadAllCollectionPages(v);
      });

      box.querySelector("#btn-pl-stop-load-all")?.addEventListener("click", () => {
        haptic();
        v._stopLoadAll = true;
      });

      box.querySelector("#dl-pl-auto-create")?.addEventListener("change", (e) => {
        v._autoPlaylist = !!e.target.checked;
        renderDirectVerdictBox();
      });

      box.querySelector("#dl-pl-custom-name")?.addEventListener("input", (e) => {
        v._playlistName = e.target.value;
      });

      box.querySelector("#btn-pl-toggle-expand")?.addEventListener("click", () => {
        haptic();
        v._expandedAll = !v._expandedAll;
        renderDirectVerdictBox();
      });

      box.querySelector("#btn-pl-sel-range")?.addEventListener("click", () => {
        haptic();
        v._selectedSet = new Set(activePageTracks.map((t) => t.id));
        syncPlSelectionDom();
      });

      box.querySelector("#btn-pl-sel-all")?.addEventListener("click", () => {
        haptic();
        v._selectedSet = new Set(v.tracks.map((t) => t.id));
        syncPlSelectionDom();
      });

      box.querySelector("#btn-pl-sel-new")?.addEventListener("click", () => {
        haptic();
        const unsavedIds = v.tracks
          .filter((t) => !getSavedTrackForRemoteItem(t.id))
          .map((t) => t.id);
        v._selectedSet = new Set(unsavedIds);
        syncPlSelectionDom();
        if (unsavedIds.length === 0) {
          showToast(
            isAppEnglish()
              ? "All loaded tracks are already saved"
              : "Все загруженные треки уже скачаны"
          );
        }
      });

      box.querySelector("#btn-pl-sel-none")?.addEventListener("click", () => {
        haptic();
        v._selectedSet = new Set();
        syncPlSelectionDom();
      });

      box.querySelectorAll("[data-pl-check]").forEach((chk) => {
        chk.addEventListener("change", () => {
          const id = chk.dataset.plCheck;
          if (!id) return;
          if (chk.checked) v._selectedSet.add(id);
          else v._selectedSet.delete(id);
          chk.closest(".dl-pl-row")?.classList.toggle("is-selected", chk.checked);
          syncPlSelectionDom();
        });
      });

      box.querySelectorAll("[data-pl-prev-id]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          haptic();
          const pid = btn.dataset.plPrevId || "";
          const item =
            activePageTracks.find((t) => t.id === pid) ||
            v.tracks.find((t) => t.id === pid);
          if (item) toggleScPreview(item);
        });
      });

      box.querySelectorAll("[data-pl-dl-id]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          haptic();
          const pid = btn.dataset.plDlId || "";
          const item =
            activePageTracks.find((t) => t.id === pid) ||
            v.tracks.find((t) => t.id === pid);
          if (item) {
            startTrackDownload(item);
            renderDirectVerdictBox();
          }
        });
      });

      box.querySelectorAll("[data-pl-cancel-task]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          haptic();
          const tid = btn.dataset.plCancelTask || "";
          if (tid) {
            cancelTrackDownload(tid);
            renderDirectVerdictBox();
          }
        });
      });

      box.querySelectorAll("[data-pl-play-saved]").forEach((badge) => {
        badge.addEventListener("click", (e) => {
          e.stopPropagation();
          haptic();
          stopScPreview();
          const savedId = badge.dataset.plPlaySaved || "";
          const tr = findTrackById(savedId);
          if (tr) {
            const dlTracks = getAllTracks().filter((x) => x.folder === "Скачанные треки");
            const list = dlTracks.length > 0 ? dlTracks : [tr];
            const i = Math.max(0, list.findIndex((x) => x.id === tr.id));
            playTrackFromList(list, i, "Скачанные треки");
            switchTab("player");
          }
        });
      });

      box.querySelectorAll("[data-start-pl-batch]").forEach((btn) => {
        btn.addEventListener("click", () => {
          haptic();
          startPlaylistBatchDownload(v);
        });
      });
      return;
    }

    // ==================== SINGLE TRACK VERDICT CARD ====================
    const tr = v.trackItem;
    if (!tr) return;
    const sizeTxt = tr.sizeBytes > 0 ? ` • ~${formatBytesMb(tr.sizeBytes)}` : "";
    const ymModeTxt =
      v.platformId === "yandex" || tr.platformId === "yandex"
        ? v.yandexMode === "oauth_direct" || v.yandexMode === "plus_hybrid"
          ? " • Прямой OAuth 320"
          : " • Умный мост"
        : v.platformId === "spotify" || tr.platformId === "spotify"
        ? " • Умный мост"
        : "";

    box.innerHTML = `
      <div class="dl-verdict-card safe">
        <div class="dl-verdict-head" style="color:#10B981;">
          <span>🛡 Аудиопоток проверен (${escapeHtml(tr.platformName || "HTTPS")}${escapeHtml(ymModeTxt)})</span>
        </div>
        <div style="font-weight:700;margin-bottom:3px;">${escapeHtml(tr.artist)} — ${escapeHtml(tr.title)}</div>
        <div>${escapeHtml(v.verdict || "Защищённый аудиопоток подтверждён")}</div>
        <div class="dl-verdict-checks">
          <span class="dl-check-pill">✓ SSL/TLS</span>
          <span class="dl-check-pill">✓ ${escapeHtml(v.audioFormat || "MP3")}${sizeTxt}</span>
        </div>
        <div style="display:flex;gap:8px;">
          <button id="btn-dl-direct-preview" type="button" class="pill-btn" style="flex:1;justify-content:center;padding:8px 10px;">
            🎧 Прослушать
          </button>
          <button id="btn-dl-direct-confirmed" type="button" class="pill-btn accent" style="flex:1.4;justify-content:center;padding:8px 12px;">
            ⬇ Скачать (${escapeHtml(v.audioFormat || "MP3")})
          </button>
        </div>
      </div>
    `;

    document.getElementById("btn-dl-direct-preview")?.addEventListener("click", () => {
      haptic();
      toggleScPreview(tr);
    });

    document.getElementById("btn-dl-direct-confirmed")?.addEventListener("click", () => {
      haptic();
      startTrackDownload(tr);
    });
  }

  // ==================== CONTROLLED 2-WORKER PLAYLIST BATCH QUEUE ====================

  const BATCH_MAX_CONCURRENCY = 2;

  function syncBatchPlaylistOrder(batch) {
    if (!batch || !batch.targetPlaylistId) return;
    const pl = state.playlists.find((p) => p.id === batch.targetPlaylistId);
    if (!pl) return;
    const orderedSaved = [];
    for (const itemId of batch.orderedItemIds) {
      const tid = batch.savedByItemId[itemId];
      if (tid && !orderedSaved.includes(tid)) {
        orderedSaved.push(tid);
      }
    }
    // Preserve any extra tracks user might have added manually
    for (const existingId of pl.trackIds || []) {
      if (existingId && !orderedSaved.includes(existingId)) {
        orderedSaved.push(existingId);
      }
    }
    pl.trackIds = orderedSaved;
    if (!pl.artUrl && batch.artUrl) pl.artUrl = batch.artUrl;
    savePlaylists();
  }

  function startPlaylistBatchDownload(v) {
    if (!v || !Array.isArray(v.tracks)) return;
    const selSet = v._selectedSet instanceof Set ? v._selectedSet : new Set();
    const chosen = v.tracks.filter((t) => selSet.has(t.id));
    if (chosen.length === 0) {
      showToast("Выберите хотя бы один трек");
      return;
    }

    let targetPl = null;
    const cleanPlName =
      (v._playlistName || v.collectionTitle || "Скачанный плейлист").trim() ||
      "Скачанный плейлист";

    if (v._autoPlaylist !== false) {
      targetPl = state.playlists.find(
        (p) => (p.name || "").trim().toLowerCase() === cleanPlName.toLowerCase()
      );
      if (!targetPl) {
        targetPl = {
          id: "pl_" + Date.now(),
          name: cleanPlName,
          createdAt: Math.floor(Date.now() / 1000),
          trackIds: [],
          artUrl: v.collectionArtUrl || (chosen[0] && chosen[0].artUrl) || ""
        };
        state.playlists.unshift(targetPl);
        savePlaylists();
      }
    }

    const savedByItemId = {};
    const toDownload = [];
    let reusedCount = 0;

    for (const item of chosen) {
      const existing = getSavedTrackForRemoteItem(item.id);
      if (existing) {
        savedByItemId[item.id] = existing.id;
        reusedCount++;
      } else {
        toDownload.push(item);
      }
    }

    const batch = {
      id: "batch_" + Date.now(),
      title: cleanPlName,
      artUrl: v.collectionArtUrl || (chosen[0] && chosen[0].artUrl) || "",
      targetPlaylistId: targetPl ? targetPl.id : "",
      orderedItemIds: chosen.map((t) => t.id),
      savedByItemId,
      queue: toDownload.slice(),
      activeItemIds: new Set(),
      totalCount: chosen.length,
      doneCount: reusedCount,
      failCount: 0,
      cancelled: false,
      finished: toDownload.length === 0
    };

    state.dl.batch = batch;
    syncBatchPlaylistOrder(batch);

    if (toDownload.length === 0) {
      renderAll();
      showToast(
        targetPl
          ? `✓ Все треки уже в памяти — плейлист «${cleanPlName}» собран!`
          : "✓ Все выбранные треки уже скачаны"
      );
      return;
    }

    showToast(
      `⬇ Запуск пакетной загрузки «${cleanPlName}» (${toDownload.length} треков)...`
    );
    v._expandedAll = false;
    pumpBatchDownloadQueue();
    if (state.activeTab === "downloads") {
      renderDownloadsTab();
      setTimeout(() => {
        document
          .getElementById("dl-active-tasks-wrap")
          ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 60);
    }
  }

  function pumpBatchDownloadQueue() {
    const batch = state.dl.batch;
    if (!batch || batch.cancelled || batch.finished) return;

    while (
      batch.activeItemIds.size < BATCH_MAX_CONCURRENCY &&
      batch.queue.length > 0
    ) {
      const nextItem = batch.queue.shift();
      if (!nextItem) break;
      const existing = getSavedTrackForRemoteItem(nextItem.id);
      if (existing) {
        batch.savedByItemId[nextItem.id] = existing.id;
        batch.doneCount++;
        syncBatchPlaylistOrder(batch);
        continue;
      }
      batch.activeItemIds.add(nextItem.id);
      startTrackDownload(nextItem, { fromBatch: true });
    }

    if (batch.activeItemIds.size === 0 && batch.queue.length === 0 && !batch.finished) {
      batch.finished = true;
      syncBatchPlaylistOrder(batch);
      renderAll();
      showToast(
        batch.targetPlaylistId
          ? `✓ Плейлист «${batch.title}» скачан (${batch.doneCount}/${batch.totalCount})!`
          : `✓ Пакетная загрузка завершена (${batch.doneCount}/${batch.totalCount})`
      );
    }
  }

  function handleBatchItemSettled(itemId, ok, savedTrackId) {
    const batch = state.dl.batch;
    if (!batch || !itemId || !batch.activeItemIds.has(itemId)) return;
    batch.activeItemIds.delete(itemId);
    if (ok && savedTrackId) {
      batch.savedByItemId[itemId] = savedTrackId;
      batch.doneCount++;
      syncBatchPlaylistOrder(batch);
    } else {
      batch.failCount++;
    }
    if (!batch.cancelled) {
      pumpBatchDownloadQueue();
    }
    if (state.activeTab === "downloads") {
      renderDownloadsTab();
    }
  }

  function cancelPlaylistBatchDownload() {
    const batch = state.dl.batch;
    if (!batch) return;
    haptic();
    batch.cancelled = true;
    batch.finished = true;
    batch.queue = [];
    const activeIds = Array.from(batch.activeItemIds);
    batch.activeItemIds.clear();
    for (const [taskId, t] of state.dl.tasks.entries()) {
      if (activeIds.includes(t.itemId) && (t.status === "verifying" || t.status === "downloading")) {
        cancelTrackDownload(taskId);
      }
    }
    renderDownloadsTab();
    showToast("Пакетная загрузка остановлена");
  }

  function getActiveTaskForItem(itemId) {
    if (!itemId) return null;
    for (const t of state.dl.tasks.values()) {
      if (
        t.itemId === itemId &&
        (t.status === "verifying" || t.status === "downloading")
      ) {
        return t;
      }
    }
    return null;
  }

  function getSavedTrackForRemoteItem(itemId) {
    const localId = state.dl.downloadedMap && state.dl.downloadedMap[itemId];
    if (!localId) return null;
    return findTrackById(localId);
  }

  async function startTrackDownload(item, opts) {
    const fromBatch = !!(opts && opts.fromBatch);
    if (!item || !item.transcodingUrl) {
      if (fromBatch && item && item.id) handleBatchItemSettled(item.id, false, "");
      return;
    }
    if (!checkAppOnline()) {
      if (!fromBatch) showToast("Нет подключения к интернету для скачивания");
      if (fromBatch && item.id) handleBatchItemSettled(item.id, false, "");
      return;
    }
    if (getActiveTaskForItem(item.id)) {
      if (!fromBatch) showToast("Этот трек уже скачивается");
      return;
    }

    const pName = item.platformName || "Онлайн";
    const taskId = `dl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const task = {
      taskId,
      itemId: item.id || taskId,
      fromBatch,
      title: item.title || "Track",
      artist: item.artist || pName,
      album: item.album || pName,
      platformName: pName,
      transcodingUrl: item.transcodingUrl,
      transcodingProto: item.transcodingProto || "direct",
      transcodingMime: item.transcodingMime || "audio/mpeg",
      trackAuth: item.trackAuth || "",
      artUrl: item.artUrl || "",
      duration: item.duration || 0,
      status: "verifying",
      stage: `Проверка TLS и аудио-сигнатуры (${pName})...`,
      percent: 0,
      downloadedBytes: 0,
      totalBytes: item.sizeBytes > 0 ? item.sizeBytes : -1,
      speedBps: 0,
      savedTrackId: "",
      abortCtrl: null
    };

    state.dl.tasks.set(taskId, task);
    updateNavDownloadBadge();
    if (state.activeTab === "downloads") renderDownloadsTab();

    // Native Android path (Multi-Source HTTPS -> MediaStore Music/Sonora Downloads)
    if (
      window.SonoraAndroid &&
      typeof window.SonoraAndroid.startOnlineDownload === "function"
    ) {
      window.SonoraAndroid.startOnlineDownload(
        JSON.stringify({
          taskId: task.taskId,
          platformName: task.platformName,
          transcodingUrl: task.transcodingUrl,
          transcodingProto: task.transcodingProto,
          transcodingMime: task.transcodingMime,
          trackAuth: task.trackAuth,
          title: task.title,
          artist: task.artist,
          album: task.album,
          artUrl: task.artUrl,
          duration: task.duration,
          sizeBytes: task.totalBytes
        })
      );
      return;
    }

    // Browser Live Preview path (ReadableStream over verified /api/online/download)
    const abortCtrl = new AbortController();
    task.abortCtrl = abortCtrl;

    try {
      const res = await fetch(
        `/api/online/download?${buildScStreamParams(item, true)}`,
        { signal: abortCtrl.signal }
      );
      if (!res.ok) {
        let errMsg = `Код HTTP ${res.status}`;
        try {
          const j = await res.json();
          if (j && j.error) errMsg = j.error;
        } catch (_) {}
        throw new Error(errMsg);
      }

      const verifiedHeader = res.headers.get("X-Sonora-Verified");
      const fmt = (res.headers.get("X-Sonora-Format") || "MP3").toLowerCase();
      if (verifiedHeader !== "true") {
        throw new Error("Поток не прошёл проверку безопасности");
      }

      const cl = parseInt(
        res.headers.get("Content-Length") || res.headers.get("X-Sonora-Est-Bytes") || "-1",
        10
      );
      if (!isNaN(cl) && cl > 0) task.totalBytes = cl;

      task.status = "downloading";
      task.stage = `Загрузка с ${pName} • ${fmt.toUpperCase()}`;
      patchLiveDownloadDom(task);

      const reader = res.body.getReader();
      const chunks = [];
      let received = 0;
      const tStart = performance.now();
      let lastUiTime = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          task.downloadedBytes = received;
          const elapsedSec = Math.max(0.05, (performance.now() - tStart) / 1000);
          task.speedBps = Math.round(received / elapsedSec);
          if (task.totalBytes > 0) {
            task.percent = Math.min(99, Math.round((received * 100) / task.totalBytes));
          } else {
            // Smooth asymptotic progress if server streams chunked without Content-Length
            task.percent = Math.min(
              95,
              Math.round((1 - Math.exp(-received / (3.8 * 1024 * 1024))) * 95)
            );
          }
          const now = performance.now();
          if (now - lastUiTime >= 90) {
            lastUiTime = now;
            patchLiveDownloadDom(task);
          }
        }
      }

      const mime =
        fmt === "flac"
          ? "audio/flac"
          : fmt === "ogg"
          ? "audio/ogg"
          : fmt === "wav"
          ? "audio/wav"
          : fmt === "m4a"
          ? "audio/mp4"
          : "audio/mpeg";
      const blob = new Blob(chunks, { type: mime });
      const fileObj = new File(
        [blob],
        `${task.artist} - ${task.title}.${fmt}`,
        { type: mime }
      );
      const parsed = await window.SonoraAudioEngine.parseLocalBrowserFile(fileObj);
      parsed.id = `dl_track_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      parsed.title = task.title;
      parsed.artist = task.artist;
      parsed.album = task.album || "Скачанные треки";
      parsed.folder = "Скачанные треки";
      if (task.artUrl) parsed.artUrl = task.artUrl;
      if (!parsed.duration && task.duration > 0) parsed.duration = task.duration;

      task.status = "completed";
      task.percent = 100;
      task.totalBytes = received;
      task.stage = `Сохранено в «Скачанные треки» • ${fmt.toUpperCase()}`;
      task.savedTrackId = parsed.id;

      state.dl.downloadedMap[task.itemId] = parsed.id;
      saveDownloadedMap();

      // Add directly to session userTracks so it plays immediately in preview
      state.userTracks = deduplicateTracksArray([parsed, ...state.userTracks]);
      updateNavDownloadBadge();
      if (!task.fromBatch) {
        showToast(`✓ Безопасно скачан: «${parsed.title}»`);
      }
      handleBatchItemSettled(task.itemId, true, parsed.id);
      renderAll();

      // Also auto-fetch lyrics in browser preview mode
      requestOnlineLyricsSearch(parsed, "").then((lRes) => {
        if (lRes && lRes.ok && Array.isArray(lRes.items) && lRes.items.length > 0) {
          const top = lRes.items[0];
          const txt = top.isSynced ? top.syncedLyrics : top.plainLyrics;
          if (txt && txt.trim()) {
            setTrackLyricsEntry(parsed, {
              raw: txt.trim(),
              mode: top.isSynced ? "lrc" : "auto",
              offsetMs: 0,
              source: top.source || "Онлайн"
            });
            renderNowPlayingMeta();
          }
        }
      });
    } catch (err) {
      if (abortCtrl.signal.aborted) {
        task.status = "cancelled";
        task.stage = "Загрузка отменена пользователем";
      } else {
        task.status = "error";
        task.stage = err.message || "Ошибка защищённого скачивания";
        if (!task.fromBatch) showToast(`🛡 ${task.stage}`);
      }
      handleBatchItemSettled(task.itemId, false, "");
      updateNavDownloadBadge();
      if (state.activeTab === "downloads") renderDownloadsTab();
    }
  }

  function cancelTrackDownload(taskId) {
    const task = state.dl.tasks.get(taskId);
    if (!task) return;
    haptic();
    if (
      window.SonoraAndroid &&
      typeof window.SonoraAndroid.cancelOnlineDownload === "function"
    ) {
      window.SonoraAndroid.cancelOnlineDownload(taskId);
    }
    if (task.abortCtrl) {
      task.abortCtrl.abort();
    }
    task.status = "cancelled";
    task.stage = "Загрузка отменена";
    handleBatchItemSettled(task.itemId, false, "");
    updateNavDownloadBadge();
    if (state.activeTab === "downloads") renderDownloadsTab();
  }

  function patchLiveDownloadDom(task) {
    if (state.activeTab !== "downloads") return;
    const pct = Math.max(0, Math.min(100, task.percent || 0));
    const sizeText =
      task.totalBytes > 0
        ? `${formatBytesMb(task.downloadedBytes)} / ${formatBytesMb(task.totalBytes)}`
        : formatBytesMb(task.downloadedBytes);
    const speedText = formatSpeedBps(task.speedBps);

    const card = document.querySelector(`[data-dl-task-card="${CSS.escape(task.taskId)}"]`);
    if (card) {
      const fill = card.querySelector(".dl-progress-fill");
      if (fill) {
        fill.classList.toggle("verifying", task.status === "verifying");
        if (task.status !== "verifying") fill.style.width = `${pct}%`;
      }
      const stEl = card.querySelector(".dl-task-stage");
      if (stEl) stEl.textContent = task.stage || "";
      const pctEl = card.querySelector(".dl-task-pct");
      if (pctEl) pctEl.textContent = task.status === "verifying" ? "Проверка..." : `${pct}%`;
      const bytesEl = card.querySelector(".dl-task-bytes");
      if (bytesEl) {
        bytesEl.textContent = speedText ? `${sizeText} • ${speedText}` : sizeText;
      }
    } else {
      renderDownloadsTab();
      return;
    }

    if (task.itemId) {
      const inlineFill = document.querySelector(
        `[data-dl-inline-fill="${CSS.escape(task.itemId)}"]`
      );
      if (inlineFill) {
        inlineFill.classList.toggle("verifying", task.status === "verifying");
        if (task.status !== "verifying") inlineFill.style.width = `${pct}%`;
      }
      const inlineTxt = document.querySelector(
        `[data-dl-inline-txt="${CSS.escape(task.itemId)}"]`
      );
      if (inlineTxt) {
        inlineTxt.textContent =
          task.status === "verifying"
            ? "🛡 Проверка безопасности платформы и сигнатуры..."
            : `⬇ Скачивание: ${pct}% (${sizeText}${speedText ? ` • ${speedText}` : ""})`;
      }
    }
  }

  // ==================== СТУДИЯ ИЗВЛЕЧЕНИЯ ЗВУКА ИЗ ВИДЕО (v1.9.13) ====================

  let veFrameReqSeq = 0;
  const pendingVeFrameCallbacks = new Map();

  function formatVideoClockMs(ms) {
    const totalSec = Math.max(0, Math.floor((ms || 0) / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (h > 0) {
      return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function triggerPickVideoForExtraction() {
    haptic();
    state.ve.error = "";
    state.ve.savedTrack = null;
    if (
      window.SonoraAndroid &&
      typeof window.SonoraAndroid.pickVideoForExtraction === "function"
    ) {
      window.SonoraAndroid.pickVideoForExtraction();
    } else {
      document.getElementById("video-extract-file-input")?.click();
    }
  }

  window.onAndroidVideoExtractLoading = function (isLoading) {
    state.ve.inspecting = !!isLoading;
    state.ve.error = "";
    state.ve.savedTrack = null;
    if (state.activeTab === "downloads" && state.dl.subMode === "video") {
      renderVideoExtractStudio();
    }
  };

  window.onAndroidVideoInspected = function (res) {
    state.ve.inspecting = false;
    if (!res || !res.ok) {
      state.ve.loaded = false;
      state.ve.error = (res && res.error) || "Не удалось прочитать выбранное видео";
      if (state.activeTab === "downloads" && state.dl.subMode === "video") {
        renderVideoExtractStudio();
      }
      showToast(state.ve.error);
      return;
    }

    const frames = Array.isArray(res.frames) ? res.frames : [];
    const defaultIdx = frames.length >= 2 ? 1 : 0;
    const defFrame = frames[defaultIdx] || frames[0] || null;

    state.ve.loaded = true;
    state.ve.fileName = res.fileName || "video.mp4";
    state.ve.sizeBytes = Number(res.sizeBytes) || 0;
    state.ve.durationMs = Number(res.durationMs) || 0;
    state.ve.width = Number(res.width) || 0;
    state.ve.height = Number(res.height) || 0;
    state.ve.audioInfo = res.audioInfo || "Аудиодорожка";
    state.ve.title = res.suggestedTitle || "Аудио из видео";
    state.ve.artist = res.suggestedArtist || "Неизвестный исполнитель";
    state.ve.album = res.suggestedAlbum || "Из видео";
    state.ve.frames = frames;
    state.ve.selectedSource = defFrame ? "frame" : "none";
    state.ve.selectedFrameIdx = defaultIdx;
    state.ve.scrubberMs = defFrame ? defFrame.timeMs : Math.round((state.ve.durationMs || 0) * 0.25);
    state.ve.rawFrameDataUrl = defFrame ? defFrame.dataUrl : "";
    state.ve.coverDataUrl = defFrame ? defFrame.dataUrl : "";
    state.ve.coverLabel = defFrame
      ? `Кадр из видео (${defFrame.timeLabel})`
      : "Без обложки";
    state.ve.extracting = false;
    state.ve.progressPct = 0;
    state.ve.progressStage = "";
    state.ve.error = "";
    state.ve.savedTrack = null;

    if (state.activeTab === "downloads" && state.dl.subMode === "video") {
      renderVideoExtractStudio();
    }
  };

  window.onAndroidVideoFrameResult = function (reqId, res) {
    const cb = pendingVeFrameCallbacks.get(reqId);
    if (cb) {
      pendingVeFrameCallbacks.delete(reqId);
      cb(res);
    }
  };

  function requestCustomVideoFrameAt(timeMs) {
    const clampedMs = Math.max(0, Math.min(state.ve.durationMs || 0, Math.round(timeMs || 0)));
    state.ve.scrubberMs = clampedMs;
    state.ve.loadingCustomFrame = true;
    renderVideoExtractStudio();

    const applyFrame = (res) => {
      state.ve.loadingCustomFrame = false;
      if (res && res.ok && res.dataUrl) {
        state.ve.selectedSource = "custom_time";
        state.ve.selectedFrameIdx = -1;
        state.ve.rawFrameDataUrl = res.dataUrl;
        state.ve.coverDataUrl = res.dataUrl;
        state.ve.coverLabel = `Свой кадр (${res.timeLabel || formatVideoClockMs(clampedMs)})`;
      } else {
        showToast((res && res.error) || "Не удалось извлечь кадр на этой секунде");
      }
      if (state.activeTab === "downloads" && state.dl.subMode === "video") {
        renderVideoExtractStudio();
      }
    };

    if (
      window.SonoraAndroid &&
      typeof window.SonoraAndroid.extractVideoFrameAt === "function"
    ) {
      const reqId = `vef_${++veFrameReqSeq}_${Date.now()}`;
      pendingVeFrameCallbacks.set(reqId, applyFrame);
      window.SonoraAndroid.extractVideoFrameAt(reqId, clampedMs);
      return;
    }

    if (state.ve.webFile) {
      captureBrowserVideoFrameAt(state.ve.webFile, clampedMs)
        .then((dataUrl) =>
          applyFrame({
            ok: !!dataUrl,
            timeMs: clampedMs,
            timeLabel: formatVideoClockMs(clampedMs),
            dataUrl
          })
        )
        .catch(() => applyFrame({ ok: false }));
    } else {
      applyFrame({ ok: false });
    }
  }

  function patchVideoExtractProgressDom() {
    const fill = document.getElementById("ve-live-prog-fill");
    const txt = document.getElementById("ve-live-prog-stage");
    if (fill) fill.style.width = `${Math.max(4, Math.min(100, state.ve.progressPct || 0))}%`;
    if (txt) txt.textContent = state.ve.progressStage || "Извлекаем звук...";
  }

  window.onAndroidVideoExtractProgress = function (ev) {
    if (!ev) return;
    const st = ev.status || "";
    if (typeof ev.percent === "number") state.ve.progressPct = ev.percent;
    if (typeof ev.stage === "string") state.ve.progressStage = ev.stage;

    if (st === "extracting" || st === "saving") {
      const wasExtracting = state.ve.extracting;
      state.ve.extracting = true;
      state.ve.error = "";
      if (!wasExtracting) {
        renderVideoExtractStudio();
      } else {
        patchVideoExtractProgressDom();
      }
      return;
    }

    if (st === "completed" && ev.track) {
      state.ve.extracting = false;
      state.ve.progressPct = 100;
      state.ve.savedTrack = ev.track;
      // Release heavy Base64 candidate frame buffers in WebView memory once extraction completes
      state.ve.rawFrameDataUrl = "";
      if (
        ev.track.id &&
        ev.track.artUrl &&
        ev.track.artUrl.includes("/custom_art/")
      ) {
        state.trackEdits[ev.track.id] = Object.assign(
          {},
          state.trackEdits[ev.track.id] || {},
          { artUrl: ev.track.artUrl }
        );
        saveTrackEdits();
      }
      mergeImportedTracks([ev.track], "Из видео");
      if (state.activeTab === "downloads" && state.dl.subMode === "video") {
        renderVideoExtractStudio();
      }
      showToast(`✓ Звук вырезан и добавлен: «${ev.track.title || state.ve.title}»`);
      return;
    }

    if (st === "error") {
      state.ve.extracting = false;
      state.ve.error = ev.stage || "Не удалось извлечь звук из видео";
      if (state.activeTab === "downloads" && state.dl.subMode === "video") {
        renderVideoExtractStudio();
      }
      showToast(state.ve.error);
    }
  };

  function syncVideoFormInputsToState() {
    const tEl = document.getElementById("ve-title-input");
    const aEl = document.getElementById("ve-artist-input");
    const alEl = document.getElementById("ve-album-input");
    if (tEl) state.ve.title = tEl.value;
    if (aEl) state.ve.artist = aEl.value;
    if (alEl) state.ve.album = alEl.value;
  }

  function startVideoExtractionFlow() {
    haptic();
    syncVideoFormInputsToState();
    const cleanTitle = (state.ve.title || "").trim() || "Аудио из видео";
    const cleanArtist = (state.ve.artist || "").trim() || "Неизвестный исполнитель";
    const cleanAlbum = (state.ve.album || "").trim() || "Из видео";
    state.ve.title = cleanTitle;
    state.ve.artist = cleanArtist;
    state.ve.album = cleanAlbum;
    state.ve.extracting = true;
    state.ve.progressPct = 5;
    state.ve.progressStage = "Подготовка извлечения звука...";
    state.ve.error = "";
    state.ve.savedTrack = null;
    renderVideoExtractStudio();

    const coverToSend =
      state.ve.selectedSource === "none" ? "" : state.ve.coverDataUrl || "";

    if (
      window.SonoraAndroid &&
      typeof window.SonoraAndroid.startVideoAudioExtraction === "function"
    ) {
      window.SonoraAndroid.startVideoAudioExtraction(
        JSON.stringify({
          title: cleanTitle,
          artist: cleanArtist,
          album: cleanAlbum,
          coverDataUrl: coverToSend
        })
      );
      return;
    }

    if (state.ve.webFile) {
      extractBrowserAudioTrack(state.ve.webFile, cleanTitle, cleanArtist, cleanAlbum, coverToSend);
    } else {
      state.ve.extracting = false;
      state.ve.error = "Сначала выберите видеофайл";
      renderVideoExtractStudio();
    }
  }

  // Browser preview fallback helpers (HTML5 <video> + <canvas> + WebAudio WAV)
  function captureBrowserVideoFrameAt(file, timeMs) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const vid = document.createElement("video");
      vid.preload = "auto";
      vid.muted = true;
      vid.playsInline = true;
      let done = false;
      const finish = (val) => {
        if (done) return;
        done = true;
        try { URL.revokeObjectURL(url); } catch (_) {}
        resolve(val);
      };
      const timer = setTimeout(() => finish(null), 6000);
      vid.onloadedmetadata = () => {
        const targetSec = Math.max(0, Math.min((vid.duration || 1) - 0.05, (timeMs || 0) / 1000));
        vid.currentTime = targetSec;
      };
      vid.onseeked = () => {
        clearTimeout(timer);
        try {
          const vw = vid.videoWidth || 640;
          const vh = vid.videoHeight || 360;
          const scale = Math.min(1, 640 / Math.max(vw, vh));
          const cw = Math.max(1, Math.round(vw * scale));
          const ch = Math.max(1, Math.round(vh * scale));
          const c = document.createElement("canvas");
          c.width = cw;
          c.height = ch;
          c.getContext("2d").drawImage(vid, 0, 0, cw, ch);
          finish(c.toDataURL("image/jpeg", 0.86));
        } catch (_) {
          finish(null);
        }
      };
      vid.onerror = () => {
        clearTimeout(timer);
        finish(null);
      };
      vid.src = url;
    });
  }

  async function inspectBrowserVideoFile(file) {
    state.ve.webFile = file;
    window.onAndroidVideoExtractLoading(true);
    try {
      const meta = await new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const vid = document.createElement("video");
        vid.preload = "metadata";
        vid.muted = true;
        vid.onloadedmetadata = () => {
          const dMs = Math.round((vid.duration || 0) * 1000);
          const vw = vid.videoWidth || 0;
          const vh = vid.videoHeight || 0;
          URL.revokeObjectURL(url);
          resolve({ durationMs: dMs, width: vw, height: vh });
        };
        vid.onerror = () => {
          URL.revokeObjectURL(url);
          reject(new Error("Не удалось прочитать видеофайл"));
        };
        vid.src = url;
      });

      const ratios = [0.08, 0.24, 0.4, 0.56, 0.72, 0.88];
      const frames = [];
      const effDur = Math.max(meta.durationMs, 1000);
      for (let i = 0; i < ratios.length; i++) {
        const tMs = Math.round(effDur * ratios[i]);
        const dUrl = await captureBrowserVideoFrameAt(file, tMs);
        if (dUrl) {
          frames.push({
            index: frames.length,
            timeMs: tMs,
            timeLabel: formatVideoClockMs(tMs),
            dataUrl: dUrl
          });
        }
      }

      const base = (file.name || "video").replace(/\.[^.]+$/, "").trim();
      let sugArtist = "Неизвестный исполнитель";
      let sugTitle = base || "Аудио из видео";
      const sep = base.indexOf(" - ") > 0 ? " - " : base.indexOf(" — ") > 0 ? " — " : "";
      if (sep) {
        const idx = base.indexOf(sep);
        sugArtist = base.slice(0, idx).trim();
        sugTitle = base.slice(idx + sep.length).trim();
      }

      window.onAndroidVideoInspected({
        ok: true,
        fileName: file.name,
        sizeBytes: file.size || 0,
        durationMs: meta.durationMs,
        width: meta.width,
        height: meta.height,
        audioInfo: "Аудиодорожка видео",
        suggestedTitle: sugTitle,
        suggestedArtist: sugArtist,
        suggestedAlbum: "Из видео",
        frames
      });
    } catch (err) {
      window.onAndroidVideoInspected({
        ok: false,
        error: (err && err.message) || "Не удалось открыть видеофайл"
      });
    }
  }

  async function extractBrowserAudioTrack(file, title, artist, album, coverDataUrl) {
    try {
      window.onAndroidVideoExtractProgress({
        status: "extracting",
        stage: "Декодирование аудиодорожки из видео...",
        percent: 25
      });
      const arrayBuf = await file.arrayBuffer();
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const actx = new AudioCtx();
      const audioBuf = await actx.decodeAudioData(arrayBuf.slice(0));
      try { await actx.close(); } catch (_) {}

      window.onAndroidVideoExtractProgress({
        status: "saving",
        stage: "Формирование чистого аудиофайла без видео...",
        percent: 78
      });

      const numCh = Math.min(2, audioBuf.numberOfChannels || 1);
      const sampleRate = audioBuf.sampleRate || 44100;
      const samples = audioBuf.length;
      const wavBytes = 44 + samples * numCh * 2;
      const wavBuf = new ArrayBuffer(wavBytes);
      const view = new DataView(wavBuf);
      const writeAscii = (off, s) => {
        for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
      };
      writeAscii(0, "RIFF");
      view.setUint32(4, wavBytes - 8, true);
      writeAscii(8, "WAVE");
      writeAscii(12, "fmt ");
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, numCh, true);
      view.setUint32(24, sampleRate, true);
      view.setUint32(28, sampleRate * numCh * 2, true);
      view.setUint16(32, numCh * 2, true);
      view.setUint16(34, 16, true);
      writeAscii(36, "data");
      view.setUint32(40, samples * numCh * 2, true);

      const chans = [];
      for (let c = 0; c < numCh; c++) chans.push(audioBuf.getChannelData(c));
      let offset = 44;
      for (let i = 0; i < samples; i++) {
        for (let c = 0; c < numCh; c++) {
          const s = Math.max(-1, Math.min(1, chans[c][i]));
          view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
          offset += 2;
        }
      }

      const audioBlob = new Blob([wavBuf], { type: "audio/wav" });
      const blobUrl = URL.createObjectURL(audioBlob);
      let finalArt = "";
      if (coverDataUrl) {
        finalArt = persistCoverDataUrl(coverDataUrl) || coverDataUrl;
      }

      const newTrack = {
        id: `ve_web_${Date.now()}`,
        uri: blobUrl,
        url: blobUrl,
        fileName: `${artist} - ${title}.wav`,
        title,
        artist,
        album,
        folder: "Из видео",
        duration: Math.round(audioBuf.duration * 1000),
        durationMs: Math.round(audioBuf.duration * 1000),
        sizeBytes: wavBytes,
        artUrl: finalArt
      };

      window.onAndroidVideoExtractProgress({
        status: "completed",
        stage: "Звук извлечён без видео и добавлен в «Медиатеку»",
        percent: 100,
        track: newTrack
      });
    } catch (_) {
      window.onAndroidVideoExtractProgress({
        status: "error",
        stage: "В выбранном видео нет поддерживаемой звуковой дорожки",
        percent: 0
      });
    }
  }

  function normalizeVeMetadataForLang() {
    const en = isAppEnglish();
    if (en) {
      if (state.ve.title === "Аудио из видео") state.ve.title = "Audio from video";
      if (state.ve.artist === "Неизвестный исполнитель") state.ve.artist = "Unknown Artist";
      if (state.ve.album === "Из видео") state.ve.album = "From Video";
      if (state.ve.audioInfo) {
        state.ve.audioInfo = state.ve.audioInfo
          .replace("Аудиодорожка видео", "Video audio track")
          .replace("Аудиодорожка", "Audio track")
          .replace(/кГц/g, "kHz")
          .replace("Стерео", "Stereo")
          .replace("Моно", "Mono");
      }
      if (state.ve.coverLabel) {
        state.ve.coverLabel = state.ve.coverLabel
          .replace(/^Кадр из видео/, "Video frame")
          .replace("Без обложки", "No cover")
          .replace("Своя картинка", "Custom image")
          .replace("Свой фрагмент кадра", "Cropped frame");
      }
    } else {
      if (state.ve.title === "Audio from video") state.ve.title = "Аудио из видео";
      if (state.ve.artist === "Unknown Artist") state.ve.artist = "Неизвестный исполнитель";
      if (state.ve.album === "From Video") state.ve.album = "Из видео";
      if (state.ve.audioInfo) {
        state.ve.audioInfo = state.ve.audioInfo
          .replace("Video audio track", "Аудиодорожка видео")
          .replace("Audio track", "Аудиодорожка")
          .replace(/\bkHz\b/g, "кГц")
          .replace(/\bStereo\b/g, "Стерео")
          .replace(/\bMono\b/g, "Моно");
      }
      if (state.ve.coverLabel) {
        state.ve.coverLabel = state.ve.coverLabel
          .replace(/^Video frame/, "Кадр из видео")
          .replace("No cover", "Без обложки");
      }
    }
  }

  function renderVideoExtractStudio() {
    const wrap = document.getElementById("video-extract-scroll-body");
    if (!wrap) return;
    normalizeVeMetadataForLang();

    if (state.ve.inspecting) {
      wrap.innerHTML = `
        <div class="ve-wrap">
          <div class="ve-card" style="text-align:center;padding:28px 16px;">
            <div style="font-weight:800;color:var(--text);margin-bottom:8px;">Читаем аудиодорожку и кадры видео...</div>
            <div class="dl-progress-rail" style="max-width:220px;margin:0 auto 8px;"><div class="dl-progress-fill verifying"></div></div>
            <div style="font-size:12px;color:var(--text-muted);">Подготавливаем варианты обложки из кадров видео</div>
          </div>
        </div>
      `;
      return;
    }

    if (!state.ve.loaded) {
      wrap.innerHTML = `
        <div class="ve-wrap">
          <div class="ve-card ve-drop-hero" id="btn-ve-pick-hero" role="button" tabindex="0">
            <div class="ve-drop-icon">
              <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                <rect x="2" y="4" width="20" height="16" rx="3"/>
                <polygon points="10 9 15 12 10 15 10 9" fill="currentColor" stroke="none"/>
              </svg>
            </div>
            <div class="ve-drop-title">Выбрать видео из галереи</div>
            <div class="ve-drop-sub">
              Откроется наглядная галерея видеороликов (<code>MP4</code>, <code>MOV</code>, <code>MKV</code>, <code>WebM</code>). Из видео будет вырезан <strong>только чистый звук</strong> — сам ролик в плеере не сохраняется.
            </div>
            <button type="button" class="pill-btn accent" id="btn-ve-pick-cta">🎬 Выбрать видео в галерее</button>
          </div>
          ${
            state.ve.error
              ? `<div class="ve-card" style="border-color:rgba(255,92,122,0.45);color:var(--text);font-size:12.5px;">⚠ ${escapeHtml(state.ve.error)}</div>`
              : ""
          }
          <div class="dl-security-banner">
            <span class="dl-sec-shield">✂</span>
            <div class="dl-sec-texts">
              <div class="dl-sec-title">Работает полностью офлайн • Без потери качества</div>
              <div class="dl-sec-sub">Укажите название, автора и альбом, выберите понравившийся кадр из видео (или любой свой момент на таймлайне / свою картинку) — обложка и теги сразу вшиваются в трек.</div>
            </div>
          </div>
        </div>
      `;
      wrap.querySelector("#btn-ve-pick-hero")?.addEventListener("click", (e) => {
        if (e.target.closest("#btn-ve-pick-cta")) return;
        triggerPickVideoForExtraction();
      });
      wrap.querySelector("#btn-ve-pick-cta")?.addEventListener("click", () => {
        triggerPickVideoForExtraction();
      });
      return;
    }

    const durLabel = formatVideoClockMs(state.ve.durationMs);
    const sizeLabel = state.ve.sizeBytes > 0 ? formatBytesMb(state.ve.sizeBytes) : "";
    const resLabel =
      state.ve.width > 0 && state.ve.height > 0
        ? `${state.ve.width}×${state.ve.height}`
        : "";
    const hasCover = state.ve.selectedSource !== "none" && !!state.ve.coverDataUrl;

    const framesHtml = (state.ve.frames || [])
      .map((f, idx) => {
        const isAct =
          state.ve.selectedSource === "frame" && state.ve.selectedFrameIdx === idx;
        return `
          <button type="button" class="ve-frame-tile ${isAct ? "active" : ""}" data-ve-frame-idx="${idx}" title="Кадр ${escapeHtml(f.timeLabel)}">
            <img src="${f.dataUrl}" alt="Кадр ${escapeHtml(f.timeLabel)}" />
            <span class="ve-frame-time">${escapeHtml(f.timeLabel)}</span>
            ${isAct ? `<span class="ve-frame-check">✓</span>` : ""}
          </button>
        `;
      })
      .join("");

    wrap.innerHTML = `
      <div class="ve-wrap">
        <!-- 1. Выбранное видео -->
        <div class="ve-card">
          <div class="ve-source-bar">
            <div class="ve-source-info">
              <div class="ve-source-name">🎬 ${escapeHtml(state.ve.fileName)}</div>
              <div class="ve-source-meta">
                <span class="ve-badge-pill">${escapeHtml(durLabel)}</span>
                ${state.ve.audioInfo ? `<span>${escapeHtml(state.ve.audioInfo)}</span>` : ""}
                ${resLabel ? `<span>• ${escapeHtml(resLabel)}</span>` : ""}
                ${sizeLabel ? `<span>• ${escapeHtml(sizeLabel)}</span>` : ""}
              </div>
            </div>
            <button type="button" class="pill-btn" id="btn-ve-change-video" ${state.ve.extracting ? "disabled" : ""}>Галерея</button>
          </div>
        </div>

        <!-- 2. Выбор обложки СВЕРХУ: Кадры из видео / Свой момент / Своя картинка -->
        <div class="ve-card">
          <div class="ve-section-title">Обложка трека</div>
          <div class="ve-cover-top">
            <div class="ve-cover-preview">
              ${
                hasCover
                  ? `<img src="${state.ve.coverDataUrl}" alt="Обложка" />`
                  : `<span>🎵</span>`
              }
            </div>
            <div class="ve-cover-actions">
              <div class="ve-cover-status">
                Выбрано: <strong style="color:var(--text);">${escapeHtml(
                  hasCover ? state.ve.coverLabel : "Стандартная иконка без фото"
                )}</strong>
              </div>
              <div class="ve-cover-btns">
                <button type="button" class="ve-mini-btn" id="btn-ve-pick-gallery">🖼 Своя картинка</button>
                ${
                  hasCover
                    ? `<button type="button" class="ve-mini-btn" id="btn-ve-crop-current">✂ Кадрировать</button>`
                    : ""
                }
                ${
                  hasCover
                    ? `<button type="button" class="ve-mini-btn" id="btn-ve-clear-cover">Без фото</button>`
                    : ""
                }
              </div>
            </div>
          </div>

          ${
            framesHtml
              ? `<div class="ve-frames-label">Кадры из видео (нажмите для выбора):</div>
                 <div class="ve-frames-grid">${framesHtml}</div>`
              : ""
          }

          ${
            state.ve.durationMs > 0
              ? `<div class="ve-scrubber-box">
                   <div class="ve-scrubber-head">
                     <span>Свой момент из видео:</span>
                     <span class="ve-scrubber-time" id="ve-scrubber-readout">${escapeHtml(
                       formatVideoClockMs(state.ve.scrubberMs)
                     )} / ${escapeHtml(durLabel)}</span>
                   </div>
                   <div class="ve-scrubber-row">
                     <input
                       id="ve-scrubber-range"
                       type="range"
                       class="ve-scrubber-slider"
                       min="0"
                       max="${Math.max(100, state.ve.durationMs)}"
                       step="100"
                       value="${Math.min(state.ve.durationMs, Math.max(0, state.ve.scrubberMs || 0))}"
                       ${state.ve.loadingCustomFrame ? "disabled" : ""}
                     />
                     <button type="button" class="pill-btn" id="btn-ve-grab-frame" ${
                       state.ve.loadingCustomFrame ? "disabled" : ""
                     }>
                       ${state.ve.loadingCustomFrame ? "Кадр..." : "📸 Взять кадр"}
                     </button>
                   </div>
                 </div>`
              : ""
          }
        </div>

        <!-- 3. Название, Автор и Альбом ПОД окном выбора обложки -->
        <div class="ve-card">
          <div class="ve-section-title">Данные будущего аудиофайла</div>
          <div class="ve-field-group">
            <div>
              <label class="ve-field-label" for="ve-title-input">Название трека</label>
              <input id="ve-title-input" type="text" class="search-box ve-input" value="${escapeHtml(state.ve.title)}" placeholder="Введите название трека" />
            </div>
            <div>
              <label class="ve-field-label" for="ve-artist-input">Исполнитель / Автор</label>
              <input id="ve-artist-input" type="text" class="search-box ve-input" value="${escapeHtml(state.ve.artist)}" placeholder="Введите имя автора" />
            </div>
            <div>
              <label class="ve-field-label" for="ve-album-input">Альбом</label>
              <input id="ve-album-input" type="text" class="search-box ve-input" value="${escapeHtml(state.ve.album)}" placeholder="Из видео" />
            </div>
          </div>
        </div>

        <!-- 4. Кнопка запуска / Прогресс / Готовый трек -->
        ${
          state.ve.extracting
            ? `<div class="ve-card ve-progress-card">
                 <div style="font-weight:800;color:var(--text);margin-bottom:7px;font-size:13px;" id="ve-live-prog-stage">${escapeHtml(
                   state.ve.progressStage || "Извлекаем чистый звук..."
                 )}</div>
                 <div class="dl-progress-rail">
                   <div class="dl-progress-fill" id="ve-live-prog-fill" style="width:${Math.max(
                     5,
                     Math.min(100, state.ve.progressPct || 5)
                   )}%;"></div>
                 </div>
               </div>`
            : `<button type="button" class="pill-btn accent ve-extract-cta" id="btn-ve-run-extract">
                 ✂ Извлечь только звук в Медиатеку
               </button>`
        }

        ${
          state.ve.error
            ? `<div class="ve-card" style="border-color:rgba(255,92,122,0.45);color:var(--text);font-size:12.5px;">⚠ ${escapeHtml(
                state.ve.error
              )}</div>`
            : ""
        }

        ${
          state.ve.savedTrack
            ? `<div class="ve-card ve-done-card">
                 <div style="font-weight:800;color:var(--text);font-size:13.5px;margin-bottom:4px;">
                   ✓ Готово: «${escapeHtml(state.ve.savedTrack.title)}» — ${escapeHtml(
                state.ve.savedTrack.artist
              )}
                 </div>
                 <div style="font-size:12px;color:var(--text-muted);margin-bottom:10px;">
                   Чистый звук с обложкой сохранён в «Медиатеку» (папка «Из видео»), исходное видео не дублировалось.
                 </div>
                 <div style="display:flex;gap:8px;flex-wrap:wrap;">
                   <button type="button" class="pill-btn accent" id="btn-ve-play-extracted">▶ Слушать трек</button>
                   <button type="button" class="pill-btn" id="btn-ve-pick-another">🎬 Другое видео</button>
                 </div>
               </div>`
            : ""
        }
      </div>
    `;

    // Bind live inputs so typing isn't lost when switching cover frames!
    wrap.querySelector("#ve-title-input")?.addEventListener("input", (e) => {
      state.ve.title = e.target.value;
    });
    wrap.querySelector("#ve-artist-input")?.addEventListener("input", (e) => {
      state.ve.artist = e.target.value;
    });
    wrap.querySelector("#ve-album-input")?.addEventListener("input", (e) => {
      state.ve.album = e.target.value;
    });

    wrap.querySelector("#btn-ve-change-video")?.addEventListener("click", () => {
      syncVideoFormInputsToState();
      triggerPickVideoForExtraction();
    });

    wrap.querySelectorAll("[data-ve-frame-idx]").forEach((tile) => {
      tile.addEventListener("click", () => {
        haptic();
        syncVideoFormInputsToState();
        const idx = Number(tile.dataset.veFrameIdx);
        const f = state.ve.frames[idx];
        if (!f) return;
        state.ve.selectedSource = "frame";
        state.ve.selectedFrameIdx = idx;
        state.ve.scrubberMs = f.timeMs;
        state.ve.rawFrameDataUrl = f.dataUrl;
        state.ve.coverDataUrl = f.dataUrl;
        state.ve.coverLabel = `Кадр из видео (${f.timeLabel})`;
        renderVideoExtractStudio();
      });
    });

    const scrubInput = wrap.querySelector("#ve-scrubber-range");
    const scrubReadout = wrap.querySelector("#ve-scrubber-readout");
    scrubInput?.addEventListener("input", (e) => {
      const val = Number(e.target.value) || 0;
      state.ve.scrubberMs = val;
      if (scrubReadout) {
        scrubReadout.textContent = `${formatVideoClockMs(val)} / ${durLabel}`;
      }
    });
    scrubInput?.addEventListener("change", (e) => {
      syncVideoFormInputsToState();
      requestCustomVideoFrameAt(Number(e.target.value) || 0);
    });
    wrap.querySelector("#btn-ve-grab-frame")?.addEventListener("click", () => {
      haptic();
      syncVideoFormInputsToState();
      requestCustomVideoFrameAt(state.ve.scrubberMs || 0);
    });

    wrap.querySelector("#btn-ve-pick-gallery")?.addEventListener("click", () => {
      haptic();
      syncVideoFormInputsToState();
      state.coverPickContext = {
        mode: "videoExtract",
        veSource: "gallery",
        veLabel: "Своя картинка",
        trackIds: [],
        playlistId: null,
        rawDataUrl: ""
      };
      if (window.SonoraAndroid && window.SonoraAndroid.pickCoverImage) {
        window.SonoraAndroid.pickCoverImage();
      } else {
        document.getElementById("cover-file-input")?.click();
      }
    });

    wrap.querySelector("#btn-ve-crop-current")?.addEventListener("click", () => {
      haptic();
      syncVideoFormInputsToState();
      const srcImg = state.ve.rawFrameDataUrl || state.ve.coverDataUrl;
      if (!srcImg) return;
      state.coverPickContext = {
        mode: "videoExtract",
        veSource: state.ve.selectedSource === "gallery" ? "gallery" : "custom_time",
        veLabel: "Свой фрагмент кадра",
        trackIds: [],
        playlistId: null,
        rawDataUrl: srcImg
      };
      openModal("coverCropConfirm");
    });

    wrap.querySelector("#btn-ve-clear-cover")?.addEventListener("click", () => {
      haptic();
      syncVideoFormInputsToState();
      state.ve.selectedSource = "none";
      state.ve.coverDataUrl = "";
      state.ve.coverLabel = "Без обложки";
      renderVideoExtractStudio();
    });

    wrap.querySelector("#btn-ve-run-extract")?.addEventListener("click", () => {
      startVideoExtractionFlow();
    });

    wrap.querySelector("#btn-ve-play-extracted")?.addEventListener("click", () => {
      haptic();
      const savedId = state.ve.savedTrack && state.ve.savedTrack.id;
      const tr = savedId ? findTrackById(savedId) : null;
      if (tr) {
        stopScPreview();
        const veTracks = getAllTracks().filter((x) => x.folder === "Из видео");
        const list = veTracks.length > 0 ? veTracks : [tr];
        const idx = Math.max(0, list.findIndex((x) => x.id === tr.id));
        playTrackFromList(list, idx, "Из видео");
        switchTab("player");
      }
    });

    wrap.querySelector("#btn-ve-pick-another")?.addEventListener("click", () => {
      triggerPickVideoForExtraction();
    });
  }

  function renderDownloadsTab() {
    updateNetworkStatusPill();

    const isVideoMode = state.dl.subMode === "video";
    document.querySelectorAll("#dl-mode-seg-bar [data-dl-mode]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.dlMode === (isVideoMode ? "video" : "online"));
    });

    const onlineHeader = document.getElementById("dl-online-header-wrap");
    const onlineBody = document.getElementById("downloads-scroll-body");
    const videoBody = document.getElementById("video-extract-scroll-body");
    if (onlineHeader) onlineHeader.style.display = isVideoMode ? "none" : "block";
    if (onlineBody) onlineBody.style.display = isVideoMode ? "none" : "block";
    if (videoBody) videoBody.style.display = isVideoMode ? "block" : "none";

    if (isVideoMode) {
      renderVideoExtractStudio();
      return;
    }

    // Auto-load popular verified catalog on first visit when online
    if (!state.dl.initialized && !state.dl.loading && checkAppOnline()) {
      runOnlineSearch("");
      return;
    }

    // Sync platform chips + live counts & search vs direct URL visibility
    const counts = state.dl.sourceCounts || {};
    const totalAllCount =
      (counts.hitmotop || 0) +
      (counts.bandcamp || 0) +
      (counts.archive || 0) +
      (counts.ytmusic || 0) +
      (counts.soundcloud || 0);
    document.querySelectorAll(".dl-plat-chip[data-dl-plat]").forEach((chip) => {
      const p = chip.dataset.dlPlat;
      chip.classList.toggle("active", p === state.dl.platform);
      const baseLbl = chip.dataset.baseLabel || chip.textContent;
      if (state.dl.initialized && p !== "direct" && p !== "spotify") {
        const c = p === "all" ? totalAllCount : counts[p] || 0;
        chip.textContent = c > 0 ? `${baseLbl} · ${c}` : baseLbl;
      } else {
        chip.textContent = baseLbl;
      }
    });

    const isDirect = state.dl.platform === "direct" || state.dl.platform === "spotify";
    const searchForm = document.getElementById("dl-search-form");
    const searchInput = document.getElementById("dl-search-input");
    const quickGenres = document.getElementById("dl-quick-genres");
    const directBox = document.getElementById("dl-direct-box");
    const directUrlInput = document.getElementById("dl-direct-url-input");
    if (searchForm) searchForm.style.display = isDirect ? "none" : "flex";
    if (searchInput && !isDirect) {
      const phMap = {
        all: "Поиск по 5 базам (YT Music, Deltarune OST, Toby Fox, хиты)...",
        ytmusic: "Поиск в YouTube Music (песни, саундтреки, исполнители)...",
        hitmotop: "Поиск в Hitmotop (хиты, рок, электроника)...",
        bandcamp: "Поиск в Bandcamp (OST игр, инди, альбомы)...",
        archive: "Поиск в Archive.org (альбомы, Lossless FLAC)...",
        soundcloud: "Поиск в SoundCloud (ремиксы, саундтреки, треки)..."
      };
      searchInput.placeholder = phMap[state.dl.platform] || phMap.all;
    }
    if (directUrlInput && isDirect) {
      directUrlInput.placeholder =
        state.dl.platform === "spotify"
          ? "https://open.spotify.com/track/... или плейлист / альбом Spotify"
          : "https://open.spotify.com/... или music.yandex.ru / YT Music";
    }
    if (quickGenres) {
      quickGenres.style.display = isDirect ? "none" : "flex";
      quickGenres.querySelectorAll(".dl-quick-chip[data-quick-q]").forEach((qc) => {
        qc.classList.toggle("active", (qc.dataset.quickQ || "") === (state.dl.query || ""));
      });
    }
    if (directBox) {
      directBox.style.display = isDirect ? "block" : "none";
      if (isDirect || state.dl.directVerdict) renderDirectVerdictBox();
    }
    renderSuggestionsBar();
    renderPreviewCardOnly();

    // 1. Render Batch Playlist Banner + Active & Completed Download Progress Cards
    const tasksWrap = document.getElementById("dl-active-tasks-wrap");
    if (tasksWrap) {
      const batch = state.dl.batch;
      let batchBannerHtml = "";
      if (batch) {
        const bPct =
          batch.totalCount > 0
            ? Math.min(100, Math.round(((batch.doneCount + batch.failCount) * 100) / batch.totalCount))
            : 100;
        const queuedLeft = batch.queue ? batch.queue.length : 0;
        const activeLeft = batch.activeItemIds ? batch.activeItemIds.size : 0;
        batchBannerHtml = `
          <div class="dl-batch-banner">
            <div class="dl-batch-top">
              <div class="dl-batch-title">📦 Плейлист «${escapeHtml(batch.title)}»</div>
              <div style="display:flex;gap:6px;flex-shrink:0;">
                ${
                  !batch.finished
                    ? `<button type="button" class="dl-action-btn cancel" id="btn-batch-cancel" title="Остановить пакет">✕</button>`
                    : batch.targetPlaylistId
                    ? `<button type="button" class="dl-action-btn saved" id="btn-batch-open-pl">▶ Открыть плейлист</button>`
                    : `<button type="button" class="dl-pl-mini-btn" id="btn-batch-dismiss">Скрыть</button>`
                }
              </div>
            </div>
            <div class="dl-progress-rail">
              <div class="dl-progress-fill ${batch.finished ? "done" : ""}" style="width:${bPct}%"></div>
            </div>
            <div class="dl-batch-stats">
              <span>${
                batch.cancelled
                  ? `Остановлено • Скачано ${batch.doneCount} из ${batch.totalCount}`
                  : batch.finished
                  ? `✓ Готово: ${batch.doneCount} из ${batch.totalCount} треков`
                  : `Скачано: ${batch.doneCount} / ${batch.totalCount} • В очереди: ${queuedLeft + activeLeft}`
              }</span>
              <span>${bPct}%</span>
            </div>
          </div>
        `;
      }

      const tasksArr = Array.from(state.dl.tasks.values()).reverse();
      if (tasksArr.length === 0 && !batchBannerHtml) {
        tasksWrap.innerHTML = "";
      } else {
        const hasFinished = tasksArr.some(
          (t) =>
            t.status === "completed" ||
            t.status === "error" ||
            t.status === "cancelled"
        );
        const cardsHtml = tasksArr
          .map((t) => {
            const pct = Math.max(0, Math.min(100, t.percent || 0));
            const isVerifying = t.status === "verifying";
            const isActive = isVerifying || t.status === "downloading";
            const isDone = t.status === "completed";
            const isErr = t.status === "error" || t.status === "cancelled";

            const sizeText =
              t.totalBytes > 0
                ? `${formatBytesMb(t.downloadedBytes)} / ${formatBytesMb(t.totalBytes)}`
                : formatBytesMb(t.downloadedBytes);
            const speedText = isActive ? formatSpeedBps(t.speedBps) : "";

            return `
              <div class="dl-task-card ${isDone ? "completed" : isErr ? "error" : ""}" data-dl-task-card="${escapeHtml(t.taskId)}">
                <div class="dl-task-top">
                  <div class="dl-task-meta">
                    <div class="dl-task-title">${escapeHtml(t.title)} — ${escapeHtml(t.artist)}</div>
                    <div class="dl-task-sub">
                      <span class="dl-task-stage">${escapeHtml(t.stage || "")}</span>
                    </div>
                  </div>
                  ${
                    isActive
                      ? `<button type="button" class="dl-action-btn cancel" data-cancel-dl="${escapeHtml(t.taskId)}" title="Отменить скачивание">✕</button>`
                      : isDone && t.savedTrackId
                      ? `<button type="button" class="dl-action-btn saved" data-play-saved="${escapeHtml(t.savedTrackId)}">▶ Слушать</button>`
                      : ""
                  }
                </div>
                <div class="dl-progress-rail">
                  <div class="dl-progress-fill ${
                    isVerifying ? "verifying" : isDone ? "done" : isErr ? "failed" : ""
                  }" style="width:${isVerifying ? 100 : isDone ? 100 : pct}%"></div>
                </div>
                <div class="dl-task-stats">
                  <span class="dl-task-pct">${
                    isVerifying
                      ? "🛡 Проверка..."
                      : isDone
                      ? "✓ 100% • Проверено"
                      : isErr
                      ? "Остановлено"
                      : `${pct}%`
                  }</span>
                  <span class="dl-task-bytes">${
                    speedText ? `${sizeText} • ${speedText}` : sizeText
                  }</span>
                </div>
              </div>
            `;
          })
          .join("");

        tasksWrap.innerHTML = `
          ${batchBannerHtml}
          ${
            tasksArr.length > 0
              ? `<div class="dl-section-header">
                   <span>Загрузки и прогресс (${tasksArr.length})</span>
                   ${
                     hasFinished
                       ? `<button type="button" id="btn-dl-clear-done" class="pill-btn" style="padding:2px 8px;font-size:10.5px;">Очистить завершённые</button>`
                       : ""
                   }
                 </div>
                 ${cardsHtml}`
              : ""
          }
        `;

        tasksWrap.querySelector("#btn-batch-cancel")?.addEventListener("click", () => {
          cancelPlaylistBatchDownload();
        });

        tasksWrap.querySelector("#btn-batch-dismiss")?.addEventListener("click", () => {
          state.dl.batch = null;
          renderDownloadsTab();
        });

        tasksWrap.querySelector("#btn-batch-open-pl")?.addEventListener("click", () => {
          const plId = state.dl.batch && state.dl.batch.targetPlaylistId;
          if (plId) {
            haptic();
            state.activePlaylistId = plId;
            switchTab("playlists");
            renderPlaylistsTab();
          }
        });

        tasksWrap.querySelector("#btn-dl-clear-done")?.addEventListener("click", () => {
          for (const [id, t] of state.dl.tasks.entries()) {
            if (t.status !== "verifying" && t.status !== "downloading") {
              state.dl.tasks.delete(id);
            }
          }
          if (state.dl.batch && state.dl.batch.finished) {
            state.dl.batch = null;
          }
          renderDownloadsTab();
        });

        tasksWrap.querySelectorAll("[data-cancel-dl]").forEach((btn) => {
          btn.addEventListener("click", () => cancelTrackDownload(btn.dataset.cancelDl));
        });

        tasksWrap.querySelectorAll("[data-play-saved]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const tr = findTrackById(btn.dataset.playSaved);
            if (tr) {
              stopScPreview();
              const dlTracks = getAllTracks().filter((x) => x.folder === "Скачанные треки");
              const list = dlTracks.length > 0 ? dlTracks : [tr];
              const idx = Math.max(0, list.findIndex((x) => x.id === tr.id));
              playTrackFromList(list, idx, "Скачанные треки");
              switchTab("player");
            }
          });
        });
      }
    }

    // 2. Render Multi-Source Search Results Catalog
    const resultsWrap = document.getElementById("dl-results-wrap");
    if (!resultsWrap) return;

    const platLabelMap = {
      all: "Все 5 баз",
      ytmusic: "YouTube Music",
      hitmotop: "Hitmotop",
      bandcamp: "Bandcamp",
      archive: "Archive.org",
      soundcloud: "SoundCloud"
    };
    const activePlatName = platLabelMap[state.dl.platform] || "Все 5 баз";

    if (state.dl.loading) {
      const loadingSub =
        state.dl.platform === "ytmusic"
          ? "Опрашиваем каталог YouTube Music (песни, саундтреки и обложки 544×544)..."
          : "Опрашиваем 5 источников: YouTube Music, Hitmotop, Bandcamp, Archive.org и SoundCloud";
      resultsWrap.innerHTML = `
        <div class="dl-empty-box">
          <div style="font-weight:700;color:var(--text);margin-bottom:8px;">Поиск треков (${escapeHtml(activePlatName)})...</div>
          <div class="dl-progress-rail" style="max-width:220px;margin:0 auto 8px;"><div class="dl-progress-fill verifying"></div></div>
          <div>${loadingSub}</div>
        </div>
      `;
      return;
    }

    if (state.dl.error) {
      resultsWrap.innerHTML = `
        <div class="dl-empty-box">
          <div style="font-size:24px;margin-bottom:6px;">📡</div>
          <div style="font-weight:700;color:var(--text);margin-bottom:6px;">${escapeHtml(
            state.dl.error
          )}</div>
          <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;margin-top:10px;">
            ${
              state.dl.platform !== "all"
                ? `<button type="button" id="btn-dl-switch-all" class="pill-btn">🌐 Искать сразу во всех базах</button>`
                : ""
            }
            <button type="button" id="btn-dl-retry" class="pill-btn accent">Повторить</button>
          </div>
        </div>
      `;
      resultsWrap.querySelector("#btn-dl-retry")?.addEventListener("click", () => {
        runOnlineSearch();
      });
      resultsWrap.querySelector("#btn-dl-switch-all")?.addEventListener("click", () => {
        state.dl.platform = "all";
        runOnlineSearch(state.dl.query, "all");
      });
      return;
    }

    const rawAllItems = state.dl.results || [];
    const items =
      state.dl.platform === "all" ||
      state.dl.platform === "direct" ||
      state.dl.platform === "spotify"
        ? rawAllItems
        : rawAllItems.filter((it) => it.platformId === state.dl.platform);

    if (items.length === 0) {
      const scHint =
        state.dl.platform === "ytmusic"
          ? "Каталог YouTube Music не ответил (в РФ для YouTube Music требуется VPN). Выберите <strong>«🌐 Все»</strong>, <strong>«🇷🇺 Hitmotop»</strong>, <strong>«🎸 Bandcamp»</strong> или <strong>«🏛 Archive.org»</strong> — они работают без VPN."
          : state.dl.platform === "soundcloud"
          ? "Каталог SoundCloud не ответил (в РФ для SoundCloud требуется VPN). Выберите фильтр <strong>«🌐 Все»</strong>, <strong>«🇷🇺 Hitmotop»</strong>, <strong>«🎸 Bandcamp»</strong> или <strong>«🏛 Archive.org»</strong> — они работают без VPN."
          : state.dl.platform === "hitmotop"
          ? "По данному запросу в Hitmotop совпадений не найдено. Попробуйте другой запрос или переключитесь на <strong>«🌐 Все»</strong>."
          : "Ничего не найдено. Попробуйте другое название трека, саундтрека или автора (например, <strong>Deltarune OST</strong>, <strong>Toby Fox</strong>, <strong>Synthwave</strong>).";
      resultsWrap.innerHTML = `
        <div class="dl-empty-box">
          <div>${scHint}</div>
          ${
            state.dl.platform !== "all"
              ? `<button type="button" id="btn-dl-empty-all" class="pill-btn accent" style="margin-top:10px;">🌐 Показать результаты из всех баз</button>`
              : ""
          }
        </div>
      `;
      resultsWrap.querySelector("#btn-dl-empty-all")?.addEventListener("click", () => {
        state.dl.platform = "all";
        if (state.dl.lastFetchMode === "all" && rawAllItems.length > 0) {
          renderDownloadsTab();
        } else {
          runOnlineSearch(state.dl.query, "all");
        }
      });
      return;
    }

    const catalogTitle = state.dl.query
      ? `${escapeHtml(activePlatName)}: «${escapeHtml(state.dl.query)}» (${items.length})`
      : `Подборка (${escapeHtml(activePlatName)} • ${items.length})`;

    const activePrevId = state.dl.preview.item ? state.dl.preview.item.id : "";

    const badgeClassFor = (pId) => {
      if (pId === "bandcamp") return "bc";
      if (pId === "archive") return "ia";
      if (pId === "hitmotop") return "hm";
      if (pId === "ytmusic") return "ytm";
      if (pId === "soundcloud") return "sc";
      if (pId === "spotify") return "sp";
      return "";
    };

    const itemsHtml = items
      .map((item, idx) => {
        const activeTask = getActiveTaskForItem(item.id);
        const savedTrack = getSavedTrackForRemoteItem(item.id);
        const durTxt = item.duration > 0 ? formatDuration(item.duration) : "";
        const sizeTxt = item.sizeBytes > 0 ? ` • ~${formatBytesMb(item.sizeBytes)}` : "";
        const playsTxt = formatCompactPlays(item.playbackCount);
        const pName = item.platformName || "Онлайн";
        const qualRaw = (item.qualityLabel || "MP3").toUpperCase();
        const qualTxt = qualRaw.includes("FLAC")
          ? "FLAC"
          : qualRaw.includes("320")
          ? "320k"
          : qualRaw.includes("160")
          ? "AAC"
          : qualRaw.includes("OGG")
          ? "OGG"
          : qualRaw.includes("WAV")
          ? "WAV"
          : qualRaw.includes("AAC") || qualRaw.includes("M4A")
          ? "AAC"
          : "MP3";
        const bCls = badgeClassFor(item.platformId);
        const hasArt = item.artUrl && item.artUrl.startsWith("https://");
        const isPrevThis = activePrevId === item.id;
        const prevBtnLabel = isPrevThis
          ? state.dl.preview.loading
            ? "..."
            : state.dl.preview.playing
            ? `<span class="inline-vec-icon" style="margin-right:3px;">${UI_ICONS.wPause.replace('width="16" height="16"', 'width="12" height="12"')}</span>Стоп`
            : `<span class="inline-vec-icon" style="margin-right:3px;">${UI_ICONS.wPlay.replace('width="16" height="16"', 'width="12" height="12"')}</span>Далее`
          : "🎧";

        let dlBtnHtml = "";
        if (activeTask) {
          dlBtnHtml = `<button type="button" class="dl-action-btn cancel" data-cancel-row="${escapeHtml(
            activeTask.taskId
          )}" title="Отменить скачивание">✕</button>`;
        } else if (savedTrack) {
          dlBtnHtml = `<button type="button" class="dl-action-btn saved" data-play-row="${escapeHtml(
            savedTrack.id
          )}">▶ В плеере</button>`;
        } else {
          dlBtnHtml = `<button type="button" class="dl-action-btn" data-start-dl-idx="${idx}">⬇ Скачать</button>`;
        }

        const inlineProgressHtml = activeTask
          ? `
            <div>
              <div class="dl-progress-rail" style="margin:2px 0 4px;">
                <div class="dl-progress-fill ${
                  activeTask.status === "verifying" ? "verifying" : ""
                }" data-dl-inline-fill="${escapeHtml(item.id)}" style="width:${
              activeTask.status === "verifying" ? 100 : activeTask.percent || 0
            }%"></div>
              </div>
              <div style="font-size:10.5px;color:var(--text-muted);" data-dl-inline-txt="${escapeHtml(
                item.id
              )}">
                ${
                  activeTask.status === "verifying"
                    ? `🛡 Проверка TLS и сигнатуры (${escapeHtml(pName)})...`
                    : `⬇ Скачивание: ${activeTask.percent || 0}%`
                }
              </div>
            </div>
          `
          : "";

        return `
          <div class="dl-track-card ${isPrevThis ? "previewing" : ""}" data-sc-card-id="${escapeHtml(item.id)}">
            <div class="dl-track-main">
              <div class="dl-track-cover" data-preview-cover-idx="${idx}" title="Нажмите для предпрослушивания" style="cursor:pointer;${
                hasArt ? `background-image:url('${escapeHtml(item.artUrl)}')` : ""
              }">
                ${hasArt ? "" : "♪"}
              </div>
              <div class="dl-track-info">
                <div class="dl-track-title">${escapeHtml(item.title)}</div>
                <div class="dl-track-artist">${escapeHtml(item.artist)}</div>
                <div class="dl-track-badges">
                  <span class="dl-plat-badge ${bCls}">${escapeHtml(pName)} • ${escapeHtml(qualTxt)}</span>
                  ${
                    item.worksWithoutVpn
                      ? `<span class="dl-novpn-tag">Без VPN в РФ</span>`
                      : `<span class="dl-vpn-tag">Нужен VPN в РФ</span>`
                  }
                  ${playsTxt ? `<span class="dl-plays-tag">▶ ${escapeHtml(playsTxt)}</span>` : ""}
                  ${durTxt ? `<span class="dl-dur-tag">${durTxt}${sizeTxt}</span>` : ""}
                </div>
              </div>
              <div class="dl-card-actions">
                <button type="button" class="dl-preview-btn ${isPrevThis ? "active" : ""}" data-preview-btn="${idx}" title="Предварительное прослушивание">
                  ${prevBtnLabel}
                </button>
                ${dlBtnHtml}
              </div>
            </div>
            ${inlineProgressHtml}
          </div>
        `;
      })
      .join("");

    const deepFetchHtml =
      state.dl.platform !== "all" &&
      state.dl.platform !== "direct" &&
      state.dl.lastFetchMode === "all"
        ? `
          <div style="text-align:center;padding:8px 0 4px;">
            <button type="button" id="btn-dl-deep-source" class="pill-btn">
              🔍 Найти больше треков только в ${escapeHtml(activePlatName)}
            </button>
          </div>
        `
        : "";

    resultsWrap.innerHTML = `
      <div class="dl-section-header"><span>${catalogTitle}</span></div>
      ${itemsHtml}
      ${deepFetchHtml}
    `;

    resultsWrap.querySelector("#btn-dl-deep-source")?.addEventListener("click", () => {
      haptic();
      runOnlineSearch(state.dl.query, state.dl.platform);
    });

    resultsWrap.querySelectorAll("[data-preview-btn]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        const item = items[parseInt(btn.dataset.previewBtn, 10)];
        if (item) toggleScPreview(item);
      });
    });

    resultsWrap.querySelectorAll("[data-preview-cover-idx]").forEach((cov) => {
      const idx = parseInt(cov.dataset.previewCoverIdx, 10);
      const item = items[idx];
      cov.addEventListener("click", () => {
        haptic();
        if (item) toggleScPreview(item);
      });
      if (item && item.artUrl) {
        bindHoldToEnlargeCover(cov, () => {
          openCoverZoomLightbox({
            items: [
              {
                artUrl: upgradePreviewArtUrl(item.artUrl),
                thumbUrl: item.artUrl,
                title: item.title,
                artist: item.artist,
                source: item.platformName || item.platform || "Online"
              }
            ],
            startIndex: 0,
            selectLabel: isAppEnglish() ? "⬇ Download Track" : "⬇ Скачать трек",
            onSelect: async () => {
              startTrackDownload(item);
              return true;
            }
          });
        });
      }
    });

    resultsWrap.querySelectorAll("[data-start-dl-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        const item = items[parseInt(btn.dataset.startDlIdx, 10)];
        if (item) startTrackDownload(item);
      });
    });

    resultsWrap.querySelectorAll("[data-cancel-row]").forEach((btn) => {
      btn.addEventListener("click", () => cancelTrackDownload(btn.dataset.cancelRow));
    });

    resultsWrap.querySelectorAll("[data-play-row]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        stopScPreview();
        const tr = findTrackById(btn.dataset.playRow);
        if (tr) {
          const dlTracks = getAllTracks().filter((x) => x.folder === "Скачанные треки");
          const list = dlTracks.length > 0 ? dlTracks : [tr];
          const i = Math.max(0, list.findIndex((x) => x.id === tr.id));
          playTrackFromList(list, i, "Скачанные треки");
          switchTab("player");
        }
      });
    });
  }

  // ==================== PLAYLISTS TAB ====================

  function renderPlaylistsTab() {
    const container = document.getElementById("playlists-container");
    if (!container) return;

    if (state.activePlaylistId) {
      renderSinglePlaylistView(container, state.activePlaylistId);
      return;
    }

    const allTracks = getAllTracks();
    const favCount = allTracks.filter((t) => state.favorites.has(t.id)).length;
    const mostPlayedList = getMostPlayedTracks(false);
    const mostPlayedCount = mostPlayedList.length;
    const totalListenMsAll = mostPlayedList.reduce(
      (acc, t) => acc + getTrackListenMs(t.id),
      0
    );

    const smartHtml = `
      <div class="section-heading">Умные подборки</div>
      <div class="smart-grid">
        <div class="smart-pl-card fav-grad" data-open-pl="__favorites__">
          <div class="smart-pl-icon">${UI_ICONS.heartFilled}</div>
          <div class="smart-pl-title">Любимые треки</div>
          <div class="smart-pl-count">${favCount} ${pluralizeTracks(favCount)}</div>
        </div>
        <div class="smart-pl-card top-grad" data-open-pl="__most_played__">
          <div class="smart-pl-icon">${UI_ICONS.starFilled}</div>
          <div class="smart-pl-title">Часто прослушиваемые</div>
          <div class="smart-pl-count">${mostPlayedCount} ${pluralizeTracks(
      mostPlayedCount
    )}${totalListenMsAll > 0 ? ` • ${formatListenedDuration(totalListenMsAll, true)}` : ""}</div>
        </div>
      </div>
      ${
        window.SonoraRecap &&
        typeof window.SonoraRecap.buildPlaylistSmartCardHtml === "function"
          ? window.SonoraRecap.buildPlaylistSmartCardHtml()
          : ""
      }
    `;

    const userHeader = `
      <div class="section-heading-row">
        <span class="section-heading">Мои плейлисты (${state.playlists.length})</span>
        <button class="pill-btn accent" id="btn-create-playlist">+ Создать</button>
      </div>
    `;

    const listHtml =
      state.playlists.length === 0
        ? `<div class="empty-state"><div class="empty-sub">Создайте свой первый офлайн-плейлист</div></div>`
        : state.playlists
            .map((pl) => {
              const resolved = pl.trackIds
                .map((id) => findTrackById(id))
                .filter(Boolean);
              return `
                <div class="group-card" data-open-pl="${escapeHtml(pl.id)}">
                  <div class="group-avatar">${buildPlaylistCoverMarkup(
                    resolved,
                    pl.artUrl,
                    false
                  )}</div>
                  <div class="group-info">
                    <div class="group-title">${escapeHtml(pl.name)}</div>
                    <div class="group-sub">${resolved.length} ${pluralizeTracks(
                resolved.length
              )}</div>
                  </div>
                  <button class="icon-btn" data-pl-cover="${escapeHtml(
                    pl.id
                  )}" title="Сменить обложку плейлиста">${UI_ICONS.image}</button>
                  <button class="icon-btn" data-delete-pl="${escapeHtml(
                    pl.id
                  )}" title="Удалить плейлист">✕</button>
                </div>
              `;
            })
            .join("");

    container.innerHTML = smartHtml + userHeader + listHtml;

    document.getElementById("btn-create-playlist")?.addEventListener("click", () => {
      state.contextTrackIds = [];
      openModal("newPlaylist");
    });

    container.querySelectorAll("[data-open-pl]").forEach((el) => {
      el.addEventListener("click", (e) => {
        const covBtn = e.target.closest("[data-pl-cover]");
        if (covBtn) {
          e.stopPropagation();
          triggerCoverPickForPlaylist(covBtn.dataset.plCover);
          return;
        }
        const delBtn = e.target.closest("[data-delete-pl]");
        if (delBtn) {
          e.stopPropagation();
          state.playlists = state.playlists.filter(
            (p) => p.id !== delBtn.dataset.deletePl
          );
          savePlaylists();
          renderPlaylistsTab();
          showToast("Плейлист удалён");
          return;
        }
        if (el.dataset.openPl === "__recap__") {
          if (window.SonoraRecap && typeof window.SonoraRecap.open === "function") {
            window.SonoraRecap.open();
          }
          return;
        }
        state.activePlaylistId = el.dataset.openPl;
        renderPlaylistsTab();
      });
    });
  }

  function renderMostPlayedView(container, onBack) {
    const isLibraryView = !onBack;
    const tracks = getMostPlayedTracks(isLibraryView);
    const snap = engine.getSnapshot();
    const curId = snap.track ? snap.track.id : "";

    let totalMs = 0;
    let totalPlays = 0;
    for (const t of tracks) {
      totalMs += getTrackListenMs(t.id);
      totalPlays += getTrackPlayCount(t.id);
    }

    const backBarHtml = onBack
      ? `
        <div class="subview-back-bar">
          <button class="pill-btn" id="btn-mp-back">← Назад</button>
          <span class="subview-title" style="display:inline-flex;align-items:center;gap:5px;">Часто прослушиваемые <span class="inline-vec-icon" style="color:var(--accent);">${UI_ICONS.starFilled.replace(
            'width="19" height="19"',
            'width="15" height="15"'
          )}</span></span>
          ${
            tracks.length > 0
              ? `<button class="pill-btn accent" id="btn-mp-play-all">▶ Играть</button>`
              : ""
          }
        </div>
      `
      : "";

    const summaryHtml = `
      <div class="most-played-summary-card">
        <div class="mp-summary-top">
          <span class="mp-summary-title">Статистика прослушиваний</span>
          <span class="mp-summary-totals" id="mp-summary-totals">
            <span class="inline-vec-icon">${UI_ICONS.clockSm}</span> ${formatListenedDuration(
      totalMs
    )} • <span class="inline-vec-icon">${UI_ICONS.repeatSm}</span> ${totalPlays} ${pluralizeTimes(
      totalPlays
    )}
          </span>
        </div>
        <div class="mp-sort-pills">
          <button class="mp-sort-btn ${
            state.mostPlayedSort === "time" ? "active" : ""
          }" data-mp-sort="time">
            <span class="inline-vec-icon" style="margin-right:4px;">${UI_ICONS.clockSm}</span>По времени прослушивания
          </button>
          <button class="mp-sort-btn ${
            state.mostPlayedSort === "count" ? "active" : ""
          }" data-mp-sort="count">
            <span class="inline-vec-icon" style="margin-right:4px;">${UI_ICONS.repeatSm}</span>По количеству раз
          </button>
          <button class="mp-sort-btn" id="btn-mp-open-recap" style="border-color:rgba(var(--accent-rgb),0.45);color:#fff;">
            ✦ Итоги месяца и года
          </button>
        </div>
      </div>
    `;

    if (tracks.length === 0) {
      container.innerHTML =
        backBarHtml +
        summaryHtml +
        `<div class="empty-state">
          <div class="empty-title">Пока нет прослушанных треков</div>
          <div class="empty-sub">Включите любую песню — здесь появятся треки с точным временем и количеством прослушиваний</div>
        </div>`;
    } else {
      container.innerHTML =
        backBarHtml +
        summaryHtml +
        tracks
          .map((t, idx) => {
            const plays = getTrackPlayCount(t.id);
            const lMs = getTrackListenMs(t.id);
            const isCurrent = t.id === curId;
            const isActivelyPlaying = isCurrent && snap.playing;
            const isSelected = state.selectedIds.has(t.id);
            const rankCls = idx < 3 ? `top-${idx + 1}` : "";
            return `
              <div class="track-row most-played-row ${isCurrent ? "playing" : ""} ${
              isSelected ? "selected-row" : ""
            }" data-idx="${idx}" data-tid="${escapeHtml(t.id)}">
                ${
                  state.selectionMode && isLibraryView
                    ? `<div class="track-checkbox">${isSelected ? "✓" : ""}</div>`
                    : `<div class="mp-rank-badge ${rankCls}">${idx + 1}</div>`
                }
                <div class="track-thumb">
                  ${buildCoverMarkup(t, false)}
                  ${
                    isActivelyPlaying
                      ? `<div class="playing-bars"><span></span><span></span><span></span></div>`
                      : ""
                  }
                </div>
                <div class="track-meta">
                  <div class="track-title">${escapeHtml(t.title)}</div>
                  <div class="track-sub">${escapeHtml(t.artist)} • ${formatTime(
              t.durationMs
            )}</div>
                  <div class="mp-stats-line">
                    <span class="mp-stat-pill time-pill" data-mp-time="${escapeHtml(
                      t.id
                    )}" title="Сколько времени слушали трек"><span class="inline-vec-icon">${UI_ICONS.clockSm}</span> Слушали: ${formatListenedDuration(
              lMs
            )}</span>
                    <span class="mp-stat-pill count-pill" data-mp-count="${escapeHtml(
                      t.id
                    )}" title="Сколько раз слушали трек"><span class="inline-vec-icon">${UI_ICONS.repeatSm}</span> ${plays} ${pluralizeTimes(
              plays
            )}</span>
                  </div>
                </div>
                ${
                  !state.selectionMode || !isLibraryView
                    ? `<button class="icon-btn more-inline" data-more="${escapeHtml(
                        t.id
                      )}" aria-label="Настройки трека">⋮</button>`
                    : ""
                }
              </div>
            `;
          })
          .join("");
    }

    document.getElementById("btn-mp-back")?.addEventListener("click", () => {
      onBack();
    });

    document.getElementById("btn-mp-open-recap")?.addEventListener("click", () => {
      if (window.SonoraRecap && typeof window.SonoraRecap.open === "function") {
        window.SonoraRecap.open();
      }
    });

    document.getElementById("btn-mp-play-all")?.addEventListener("click", () => {
      playTrackFromList(
        tracks,
        0,
        "Часто прослушиваемые",
        "playlist:__most_played__"
      );
      switchTab("player");
    });

    container.querySelectorAll("[data-mp-sort]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        state.mostPlayedSort = btn.dataset.mpSort;
        renderMostPlayedView(container, onBack);
      });
    });

    if (isLibraryView) {
      bindTrackRowsInteraction(container, tracks, false);
    } else {
      container.querySelectorAll(".track-row").forEach((row) => {
        row.addEventListener("click", (e) => {
          const more = e.target.closest("[data-more]");
          if (more) {
            e.stopPropagation();
            openTrackModal(more.dataset.more);
            return;
          }
          playTrackFromList(
            tracks,
            parseInt(row.dataset.idx, 10),
            "Часто прослушиваемые",
            "playlist:__most_played__"
          );
          renderAll();
        });
      });
    }
  }

  function updateLiveMostPlayedDom() {
    const timeEls = document.querySelectorAll("[data-mp-time]");
    if (timeEls.length === 0) return;

    timeEls.forEach((el) => {
      const tid = el.getAttribute("data-mp-time");
      if (tid) {
        const nextHtml = `<span class="inline-vec-icon" style="margin-right:3px;">${UI_ICONS.clockSm}</span>Слушали: ${formatListenedDuration(getTrackListenMs(tid))}`;
        if (el.innerHTML !== nextHtml) el.innerHTML = nextHtml;
      }
    });

    document.querySelectorAll("[data-mp-count]").forEach((el) => {
      const tid = el.getAttribute("data-mp-count");
      if (tid) {
        const plays = getTrackPlayCount(tid);
        const nextHtml = `<span class="inline-vec-icon" style="margin-right:3px;">${UI_ICONS.repeatSm}</span>${plays} ${pluralizeTimes(plays)}`;
        if (el.innerHTML !== nextHtml) el.innerHTML = nextHtml;
      }
    });

    const summaryEl = document.getElementById("mp-summary-totals");
    if (summaryEl) {
      const list = getMostPlayedTracks(
        state.activeTab === "library" && state.libraryFilter === "most_played"
      );
      let totalMs = 0;
      let totalPlays = 0;
      for (const t of list) {
        totalMs += getTrackListenMs(t.id);
        totalPlays += getTrackPlayCount(t.id);
      }
      summaryEl.innerHTML = `<span class="inline-vec-icon" style="margin-right:3px;">${UI_ICONS.clockSm}</span>${formatListenedDuration(
        totalMs
      )} • <span class="inline-vec-icon" style="margin-right:3px;">${UI_ICONS.repeatSm}</span>${totalPlays} ${pluralizeTimes(totalPlays)}`;
    }
  }

  function renderSinglePlaylistView(container, plId) {
    let title = "";
    let tracks = [];
    let isCustom = false;

    if (plId === "__most_played__") {
      renderMostPlayedView(container, () => {
        state.activePlaylistId = null;
        renderPlaylistsTab();
      });
      return;
    }

    if (plId === "__favorites__") {
      title = "Любимые треки";
      tracks = getAllTracks().filter((t) => state.favorites.has(t.id));
    } else {
      const pl = state.playlists.find((p) => p.id === plId);
      if (!pl) {
        state.activePlaylistId = null;
        renderPlaylistsTab();
        return;
      }
      isCustom = true;
      title = pl.name;
      tracks = pl.trackIds.map((id) => findTrackById(id)).filter(Boolean);
    }

    const snap = engine.getSnapshot();
    const curId = snap.track ? snap.track.id : "";

    container.innerHTML = `
      <div class="subview-back-bar">
        <button class="pill-btn" id="btn-pl-back">← Назад</button>
        <span class="subview-title" style="display:inline-flex;align-items:center;gap:6px;">${escapeHtml(
          title
        )}${
          plId === "__favorites__"
            ? `<span class="inline-vec-icon" style="color:#EC4899;">${UI_ICONS.heartFilled.replace(
                'width="18" height="18"',
                'width="15" height="15"'
              )}</span>`
            : ""
        }</span>
        ${
          isCustom
            ? `<button class="pill-btn" id="btn-pl-add-folders" title="Добавить содержимое папок в этот плейлист">📁 + Папки</button>`
            : ""
        }
        ${
          tracks.length > 0
            ? `<button class="pill-btn accent" id="btn-pl-play-all">▶ Играть</button>`
            : ""
        }
      </div>
      ${
        tracks.length === 0
          ? `<div class="empty-state">
              <div class="empty-sub">Плейлист пока пуст</div>
              ${
                isCustom
                  ? `<button type="button" class="pill-btn accent" id="btn-pl-empty-add-folders" style="margin-top:12px;">📁 Добавить треки из папок</button>`
                  : ""
              }
            </div>`
          : tracks
              .map(
                (t, idx) => `
              <div class="track-row ${
                t.id === curId ? "playing" : ""
              }" data-idx="${idx}" data-tid="${escapeHtml(t.id)}">
                <div class="track-thumb">${buildCoverMarkup(t, false)}</div>
                <div class="track-meta">
                  <div class="track-title">${escapeHtml(t.title)}</div>
                  <div class="track-sub">${escapeHtml(t.artist)} • ${formatTime(
                  t.durationMs
                )}</div>
                </div>
                ${
                  isCustom
                    ? `<button class="remove-queue-btn" data-remove-from-pl="${escapeHtml(
                        t.id
                      )}" title="Убрать из плейлиста">✕</button>`
                    : ""
                }
                <button class="icon-btn" data-more="${escapeHtml(t.id)}">⋮</button>
              </div>
            `
              )
              .join("")
      }
    `;

    const plQueueName = plId === "__favorites__" ? "Любимые треки" : title;
    const plQueueKey = `playlist:${plId}`;

    document.getElementById("btn-pl-back")?.addEventListener("click", () => {
      state.activePlaylistId = null;
      renderPlaylistsTab();
    });
    const openAddFoldersDialog = () => {
      haptic();
      state.targetPlaylistForFolders = plId;
      openModal("addFoldersToPlaylist");
    };
    document.getElementById("btn-pl-add-folders")?.addEventListener("click", openAddFoldersDialog);
    document.getElementById("btn-pl-empty-add-folders")?.addEventListener("click", openAddFoldersDialog);
    document.getElementById("btn-pl-play-all")?.addEventListener("click", () => {
      playTrackFromList(tracks, 0, plQueueName, plQueueKey);
      switchTab("player");
    });

    container.querySelectorAll(".track-row").forEach((row) => {
      row.addEventListener("click", (e) => {
        const more = e.target.closest("[data-more]");
        if (more) {
          e.stopPropagation();
          openTrackModal(more.dataset.more);
          return;
        }
        const rem = e.target.closest("[data-remove-from-pl]");
        if (rem) {
          e.stopPropagation();
          const pl = state.playlists.find((p) => p.id === plId);
          if (pl) {
            pl.trackIds = pl.trackIds.filter((id) => id !== rem.dataset.removeFromPl);
            savePlaylists();
            renderPlaylistsTab();
          }
          return;
        }
        playTrackFromList(
          tracks,
          parseInt(row.dataset.idx, 10),
          plQueueName,
          plQueueKey
        );
        renderAll();
      });
    });
  }

  // ==================== SETTINGS TAB ====================

  function renderSettingsTab() {
    document.querySelectorAll(".settings-seg-btn[data-subtab]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.subtab === state.settingsSubTab);
    });

    const body = document.getElementById("settings-content");
    if (!body) return;

    if (state.settingsSubTab === "appearance") {
      renderAppearanceSettings(body);
    } else if (state.settingsSubTab === "files") {
      renderFilesImportSettings(body);
    } else if (state.settingsSubTab === "audio") {
      renderAudioPlayerSettings(body);
    } else if (state.settingsSubTab === "changelog") {
      renderChangelogSettings(body);
    }

    if (state.settingsSubTab === "changelog") {
      body.insertAdjacentHTML(
        "afterbegin",
        `<div class="sonora-bugs-notice" id="sonora-bugs-notice" role="note">
          <div class="sonora-bugs-notice-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
              <line x1="12" y1="9" x2="12" y2="13"/>
              <line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
          </div>
          <div class="sonora-bugs-notice-body">
            <div class="sonora-bugs-notice-title">Активная разработка • Возможны баги</div>
            <div class="sonora-bugs-notice-text">Sonora регулярно получает новые функции, поэтому местами возможны небольшие шероховатости или редкие баги. Свежие исправления выходят во вкладке «Версии».</div>
          </div>
        </div>`
      );
    }

    body.querySelectorAll("[data-set-lang]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        setAppLanguagePref(btn.dataset.setLang);
      });
    });
    syncLanguageSwitchUi();
    if (window.SonoraI18n && window.SonoraI18n.getLanguage() === "en") {
      window.SonoraI18n.applyDom(body);
    }
  }

  function renderFilesImportSettings(body) {
    const prevFfScroll = body.querySelector("#folder-filter-scroll-list")?.scrollTop || 0;
    const rawTracks = getUnfilteredLibraryTracks();
    const allTracks = getAllTracks();
    const folderCountsMap = new Map();
    for (const t of rawTracks) {
      const fk = getTrackFolderKey(t);
      folderCountsMap.set(fk, (folderCountsMap.get(fk) || 0) + 1);
    }
    const blSet = new Set(Array.isArray(state.prefs.folderBlacklist) ? state.prefs.folderBlacklist : []);
    const wlSet = new Set(Array.isArray(state.prefs.folderWhitelist) ? state.prefs.folderWhitelist : []);
    for (const savedF of [...blSet, ...wlSet]) {
      const k = String(savedF || "").trim();
      if (k && !folderCountsMap.has(k)) folderCountsMap.set(k, 0);
    }

    const allFolderEntries = Array.from(folderCountsMap.entries()).sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0], "ru", { sensitivity: "base" });
    });
    const totalFoldersCount = new Set(rawTracks.map((t) => getTrackFolderKey(t))).size;
    const activeFoldersCount = new Set(allTracks.map((t) => getTrackFolderKey(t))).size;
    const ffMode = state.prefs.folderFilterMode || "off";
    const en = isAppEnglish();

    const ffSearchQ = String(state.folderFilterSearch || "").trim().toLowerCase();
    const visibleFolderEntries = ffSearchQ
      ? allFolderEntries.filter(([name]) => name.toLowerCase().includes(ffSearchQ))
      : allFolderEntries;

    let ffModeBadge = en ? "All Folders" : "Все папки";
    if (ffMode === "blacklist") ffModeBadge = en ? "Blacklist" : "Чёрный список";
    else if (ffMode === "whitelist") ffModeBadge = en ? "Whitelist" : "Белый список";

    let ffDescHtml = "";
    if (ffMode === "off") {
      ffDescHtml = `<div class="folder-filter-mode-desc">Фильтр отключён — доступны и воспроизводятся треки из всех папок. Настройки чёрного и белого списков сохранены.</div>`;
    } else if (ffMode === "blacklist") {
      ffDescHtml = `<div class="folder-filter-mode-desc is-blacklist">Чёрный список вычёркивает треки из отмеченных папок (например, голосовые, рингтоны или системные звуки).</div>`;
    } else {
      ffDescHtml = `<div class="folder-filter-mode-desc is-whitelist">Белый список показывает и воспроизводит треки только из отмеченных ниже папок.${
        wlSet.size === 0 && allFolderEntries.length > 0
          ? `<div style="margin-top:5px;font-weight:700;color:#FBBF24;">⚠ ${
              en
                ? "Check at least one folder below — while none are selected, no tracks are shown."
                : "Отметьте хотя бы одну папку ниже — сейчас ни одна папка не выбрана, поэтому список треков пуст."
            }</div>`
          : ""
      }</div>`;
    }

    let ffListSectionHtml = "";
    if (ffMode !== "off") {
      const hiddenCount = Math.max(0, rawTracks.length - allTracks.length);
      const statsText =
        ffMode === "blacklist"
          ? en
            ? `Excluded folders: ${blSet.size} • Hidden tracks: ${hiddenCount}`
            : `Исключено папок: ${blSet.size} • Скрыто треков: ${hiddenCount}`
          : en
          ? `Selected folders: ${wlSet.size} • Active tracks: ${allTracks.length} of ${rawTracks.length}`
          : `Выбрано папок: ${wlSet.size} • Доступно треков: ${allTracks.length} из ${rawTracks.length}`;

      const rowsHtml =
        allFolderEntries.length === 0
          ? `<div style="padding:10px 4px;font-size:12px;color:var(--text-muted);">Папки ещё не добавлены — просканируйте память устройства выше.</div>`
          : visibleFolderEntries.length === 0
          ? `<div style="padding:10px 4px;font-size:12px;color:var(--text-muted);">${
              en ? "No matching folders" : "Папки по запросу не найдены"
            }</div>`
          : visibleFolderEntries
              .map(([fname, cnt]) => {
                if (ffMode === "blacklist") {
                  const isBlocked = blSet.has(fname);
                  return `
                    <button type="button" class="folder-filter-row ${
                      isBlocked ? "is-blacklisted" : ""
                    }" data-ff-toggle-folder="${escapeHtml(fname)}">
                      <span class="ff-check-box">${isBlocked ? "✕" : ""}</span>
                      <div class="ff-folder-main">
                        <span style="display:inline-flex;opacity:0.85;">${UI_ICONS.folderSm}</span>
                        <span class="ff-folder-name">${escapeHtml(fname)}</span>
                      </div>
                      <div class="ff-right-meta">
                        <span class="ff-count">${cnt} ${en ? "tr." : "тр."}</span>
                        ${isBlocked ? `<span class="ff-state-pill">Скрыта</span>` : ""}
                      </div>
                    </button>
                  `;
                } else {
                  const isAllowed = wlSet.has(fname);
                  return `
                    <button type="button" class="folder-filter-row ${
                      isAllowed ? "is-whitelisted" : "is-unselected-wl"
                    }" data-ff-toggle-folder="${escapeHtml(fname)}">
                      <span class="ff-check-box">${isAllowed ? "✓" : ""}</span>
                      <div class="ff-folder-main">
                        <span style="display:inline-flex;opacity:0.85;">${UI_ICONS.folderSm}</span>
                        <span class="ff-folder-name">${escapeHtml(fname)}</span>
                      </div>
                      <div class="ff-right-meta">
                        <span class="ff-count">${cnt} ${en ? "tr." : "тр."}</span>
                        <span class="ff-state-pill">${isAllowed ? "Разрешена" : "Вне списка"}</span>
                      </div>
                    </button>
                  `;
                }
              })
              .join("");

      ffListSectionHtml = `
        <div class="folder-filter-toolbar">
          <span class="folder-filter-stats">${escapeHtml(statsText)}</span>
          ${
            allFolderEntries.length > 0
              ? `<div class="folder-filter-quick-btns">
                  <button type="button" class="folder-filter-mini-btn" id="btn-ff-select-all">Выбрать все</button>
                  <button type="button" class="folder-filter-mini-btn" id="btn-ff-clear-all">Снять все</button>
                </div>`
              : ""
          }
        </div>
        ${
          allFolderEntries.length >= 6
            ? `<input type="search" class="folder-filter-search" id="input-folder-filter-search" placeholder="Поиск папки..." value="${escapeHtml(
                state.folderFilterSearch || ""
              )}" />`
            : ""
        }
        <div class="folder-filter-list" id="folder-filter-scroll-list">
          ${rowsHtml}
        </div>
      `;
    }

    const importSummaryLine =
      ffMode === "off"
        ? `В медиатеке сейчас <strong>${allTracks.length} ${pluralizeTracks(
            allTracks.length
          )}</strong> в <strong>${activeFoldersCount}</strong> папках. Добавление треков и сканирование без дубликатов.`
        : en
        ? `Showing <strong>${allTracks.length}</strong> of <strong>${rawTracks.length}</strong> tracks across <strong>${activeFoldersCount}/${totalFoldersCount}</strong> folders (folder filter active).`
        : `Доступно для прослушивания <strong>${allTracks.length}</strong> из <strong>${rawTracks.length} ${pluralizeTracks(
            rawTracks.length
          )}</strong> (папок: <strong>${activeFoldersCount} из ${totalFoldersCount}</strong>, включён фильтр папок).`;

    body.innerHTML = `
      <div class="settings-card" id="settings-import-card">
        <div class="settings-card-title">Импорт музыки и папок</div>
        <div class="settings-card-desc">
          ${importSummaryLine}
        </div>

        <div class="settings-import-stack mt-12">
          <button class="settings-import-big-btn primary" id="settings-btn-scan-device" type="button">
            <div class="sibb-icon">⟳</div>
            <div class="sibb-text">
              <span class="sibb-title">Сканировать память устройства</span>
              <span class="sibb-sub">Найти все аудиофайлы (MP3, FLAC, WAV, M4A, OGG) на телефоне</span>
            </div>
          </button>

          <button class="settings-import-big-btn" id="settings-btn-add-folder" type="button">
            <div class="sibb-icon">${UI_ICONS.folderSm}</div>
            <div class="sibb-text">
              <span class="sibb-title">Выбрать папку с треками</span>
              <span class="sibb-sub">Открыть системный выбор папки и импортировать все треки из неё</span>
            </div>
          </button>

          <button class="settings-import-big-btn" id="settings-btn-add-files" type="button">
            <div class="sibb-icon">＋</div>
            <div class="sibb-text">
              <span class="sibb-title">Добавить отдельные файлы</span>
              <span class="sibb-sub">Выбрать один или несколько аудиофайлов вручную</span>
            </div>
          </button>
        </div>
      </div>

      ${window.SonoraBackupUI ? window.SonoraBackupUI.renderCardHtml() : ""}

      <div class="settings-card" id="settings-folder-filter-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div class="settings-card-title" style="margin-bottom:0;">Фильтр папок для прослушивания</div>
          <span class="muted-badge" style="${
            ffMode !== "off"
              ? "background:rgba(var(--accent-rgb),0.16);color:var(--accent);border-color:rgba(var(--accent-rgb),0.36);"
              : ""
          }">${escapeHtml(ffModeBadge)}</span>
        </div>
        <div class="settings-card-desc" style="margin-top:4px;">Выберите, какие папки участвуют в медиатеке и очередях воспроизведения</div>

        <div class="segmented-options mt-10" id="folder-filter-mode-tabs">
          <button type="button" class="${ffMode === "off" ? "active" : ""}" data-ff-mode="off">Все папки</button>
          <button type="button" class="${ffMode === "blacklist" ? "active" : ""}" data-ff-mode="blacklist">Чёрный список</button>
          <button type="button" class="${ffMode === "whitelist" ? "active" : ""}" data-ff-mode="whitelist">Белый список</button>
        </div>

        ${ffDescHtml}
        ${ffListSectionHtml}
      </div>

      <div class="settings-card">
        <div class="settings-card-title">Управление медиатекой</div>
        <div class="row-actions-wrap mt-10">
          <button class="pill-btn accent" id="files-btn-restore-covers">🖼️ Восстановить обложки треков</button>
          <button class="pill-btn accent" id="files-btn-batch-lyrics">${
            state.lyricsStudio.batchRunning
              ? `⏳ Поиск текстов: ${state.lyricsStudio.batchDone}/${state.lyricsStudio.batchTotal}`
              : "📝 Найти тексты для треков"
          }</button>
          <button class="pill-btn" id="files-btn-dedup-manual">🧹 Проверить и убрать дубликаты</button>
          ${
            state.deletedKeys.size > 0
              ? `<button class="pill-btn" id="files-btn-restore-deleted">Восстановить скрытые (${state.deletedKeys.size})</button>`
              : ""
          }
        </div>
      </div>

      <div class="settings-card">
        <div class="settings-card-title">Яндекс Музыка (Гибридный режим)</div>
        <div class="settings-row">
          <div>
            <div class="settings-row-label">${
              state.dl.ymStatus && state.dl.ymStatus.hasToken
                ? `🟢 Прямой OAuth${
                    state.dl.ymStatus.login
                      ? ` (${escapeHtml(state.dl.ymStatus.login)})`
                      : state.dl.ymStatus.masked
                      ? ` (${escapeHtml(state.dl.ymStatus.masked)})`
                      : ""
                  }`
                : "🟡 Умный мост (без входа)"
            }</div>
            <div class="settings-row-sub">${
              isAppEnglish()
                ? "By default, <code>music.yandex.ru</code> links (tracks, albums &amp; playlists) download without login via Smart Bridge with official Yandex cover art &amp; tags. Optionally connect a personal OAuth token (with Yandex Plus) for direct 320 kbps Yandex CDN downloads."
                : "По умолчанию ссылки <code>music.yandex.ru</code> (треки, альбомы и плейлисты) скачиваются без аккаунта через «Умный мост» с оригинальной обложкой и тегами Яндекс Музыки. При желании подключите личный OAuth-токен (с Яндекс Плюс) для прямой загрузки 320 kbps с CDN Яндекса."
            }</div>
          </div>
        </div>
        <div style="margin-top:8px;">
          <button class="pill-btn accent" id="files-btn-ym-oauth" type="button">
            ⚙ Настроить токен Яндекс Музыки
          </button>
        </div>
      </div>
    `;

    const fileInput = document.getElementById("browser-file-input");
    const ffListEl = body.querySelector("#folder-filter-scroll-list");
    if (ffListEl && prevFfScroll > 0) {
      ffListEl.scrollTop = prevFfScroll;
    }

    if (window.SonoraBackupUI) {
      window.SonoraBackupUI.bindCardEvents(body, {
        state,
        getUnfilteredLibraryTracks,
        findTrackById,
        drainNativeStats: drainNativePlaybackStats,
        savePrefs,
        saveUserTracks,
        saveTrackEdits,
        saveFavorites,
        savePlaylists,
        saveLyrics,
        savePlayStats,
        saveCustomThemePresets,
        applyRuntimePrefs() {
          if (window.SonoraI18n && typeof window.SonoraI18n.setLanguage === "function") {
            window.SonoraI18n.setLanguage(state.prefs.language || "ru");
          }
          window.SonoraThemeManager.apply(state.prefs);
          engine.setTrackGapMs(
            Math.round(
              (typeof state.prefs.trackGapSec === "number" ? state.prefs.trackGapSec : 1.5) * 1000
            )
          );
          engine.setExtendedVolume(
            typeof state.prefs.extendedVolume === "number" ? state.prefs.extendedVolume : 100
          );
          syncStudioDspToEngine();
        },
        rerenderSettings() {
          if (state.activeTab === "settings") renderSettingsTab();
        },
        refreshAllUi() {
          renderedTrackKey = "";
          renderAll();
        },
        showToast,
        haptic
      });
    }

    body.querySelectorAll("[data-ff-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        const nextMode = btn.dataset.ffMode || "off";
        if (state.prefs.folderFilterMode === nextMode) return;
        state.prefs.folderFilterMode = nextMode;
        savePrefs();
        syncPlaybackQueueWithFolderFilter();
        renderAll();
      });
    });

    body.querySelectorAll("[data-ff-toggle-folder]").forEach((row) => {
      row.addEventListener("click", () => {
        haptic();
        const fname = row.dataset.ffToggleFolder || "";
        if (!fname) return;
        const isBl = state.prefs.folderFilterMode === "blacklist";
        const keyProp = isBl ? "folderBlacklist" : "folderWhitelist";
        const curSet = new Set(Array.isArray(state.prefs[keyProp]) ? state.prefs[keyProp] : []);
        if (curSet.has(fname)) curSet.delete(fname);
        else curSet.add(fname);
        state.prefs[keyProp] = Array.from(curSet);
        savePrefs();
        syncPlaybackQueueWithFolderFilter();
        renderAll();
      });
    });

    body.querySelector("#btn-ff-select-all")?.addEventListener("click", () => {
      haptic();
      const allNames = allFolderEntries.map(([n]) => n);
      const keyProp = state.prefs.folderFilterMode === "blacklist" ? "folderBlacklist" : "folderWhitelist";
      state.prefs[keyProp] = allNames;
      savePrefs();
      syncPlaybackQueueWithFolderFilter();
      renderAll();
    });

    body.querySelector("#btn-ff-clear-all")?.addEventListener("click", () => {
      haptic();
      const keyProp = state.prefs.folderFilterMode === "blacklist" ? "folderBlacklist" : "folderWhitelist";
      state.prefs[keyProp] = [];
      savePrefs();
      syncPlaybackQueueWithFolderFilter();
      renderAll();
    });

    const ffSearchInput = body.querySelector("#input-folder-filter-search");
    if (ffSearchInput) {
      ffSearchInput.addEventListener("input", () => {
        const caret = ffSearchInput.selectionStart || 0;
        state.folderFilterSearch = ffSearchInput.value;
        renderSettingsTab();
        const refocused = document.getElementById("input-folder-filter-search");
        if (refocused) {
          refocused.focus();
          try {
            refocused.setSelectionRange(caret, caret);
          } catch (_) {}
        }
      });
    }

    document
      .getElementById("files-btn-ym-oauth")
      ?.addEventListener("click", () => {
        haptic();
        openModal("yandexAuth");
      });

    document
      .getElementById("settings-btn-scan-device")
      ?.addEventListener("click", (e) => {
        haptic();
        if (window.SonoraAndroid) {
          e.currentTarget.classList.add("loading");
          showToast("Сканирование памяти устройства...");
          window.SonoraAndroid.requestAndScanMusic();
        } else {
          fileInput?.click();
        }
      });

    document
      .getElementById("settings-btn-add-folder")
      ?.addEventListener("click", () => {
        haptic();
        if (window.SonoraAndroid) {
          window.SonoraAndroid.openFolderPicker();
        } else {
          fileInput?.click();
        }
      });

    document
      .getElementById("settings-btn-add-files")
      ?.addEventListener("click", () => {
        haptic();
        if (window.SonoraAndroid) {
          window.SonoraAndroid.openFilePicker();
        } else {
          fileInput?.click();
        }
      });

    document
      .getElementById("files-btn-restore-covers")
      ?.addEventListener("click", () => {
        haptic();
        runMissingCoversRecovery(true);
      });

    document
      .getElementById("files-btn-dedup-manual")
      ?.addEventListener("click", () => {
        haptic();
        const removed = cleanExistingDuplicatesOnStartup();
        renderAll();
        showToast(
          removed > 0
            ? `Удалено дубликатов: ${removed}`
            : "Дубликатов в медиатеке не обнаружено"
        );
      });

    document
      .getElementById("files-btn-batch-lyrics")
      ?.addEventListener("click", () => {
        haptic();
        runBatchMissingLyricsFetch();
      });

    document
      .getElementById("files-btn-restore-deleted")
      ?.addEventListener("click", () => {
        state.deletedKeys.clear();
        saveDeletedKeys();
        renderAll();
        showToast("Скрытые треки восстановлены");
      });
  }

  function renderAppearanceSettings(body) {
    const en = isAppEnglish();
    const cbMode = state.prefs.colorblindMode || "off";
    const cbFilterArt = !!state.prefs.colorblindFilterArt;
    const activeTheme = window.SonoraThemeManager.resolveActiveTheme(state.prefs);
    if (!state.themeFolderTab || state.themeFolderTab === "later") {
      state.themeFolderTab =
        state.prefs.themeId === "custom_user"
          ? "custom"
          : activeTheme.category === "tricolor"
          ? "tricolor"
          : "duotone";
    }
    const curFolder = state.themeFolderTab;
    const duotoneThemes = window.SonoraThemeManager.getThemesByFolder("duotone");
    const tricolorThemes = window.SonoraThemeManager.getThemesByFolder("tricolor");
    const shownThemes =
      curFolder === "tricolor"
        ? tricolorThemes
        : curFolder === "duotone"
        ? duotoneThemes
        : [];

    const themeCards = shownThemes
      .map((t) => {
        const selected = state.prefs.themeId === t.id;
        const veilGrad =
          t.id === "sunny_beach"
            ? "linear-gradient(90deg, rgba(7,34,56,0.22), rgba(10,44,68,0.18))"
            : t.id === "aurora_peaks"
            ? "linear-gradient(90deg, rgba(6,14,34,0.26), rgba(16,12,42,0.22))"
            : t.id === "green_room"
            ? "linear-gradient(90deg, rgba(10,34,26,0.28), rgba(16,44,34,0.22))"
            : "linear-gradient(90deg, rgba(6,2,14,0.38), rgba(26,10,54,0.32))";
        const bgPos =
          t.id === "sunny_beach"
            ? "center 52%"
            : "center 48%";
        const dispBg =
          cbMode !== "off"
            ? window.SonoraThemeManager.transformHexForColorblind(t.bg, cbMode, false)
            : t.bg;
        const dispC1 = window.SonoraThemeManager.transformHexForColorblind(
          t.accent,
          cbMode,
          true
        );
        const dispC2 = window.SonoraThemeManager.transformHexForColorblind(
          t.accentSecondary,
          cbMode,
          true
        );
        const dispC3 =
          t.category === "tricolor" && t.accentTertiary
            ? window.SonoraThemeManager.transformHexForColorblind(
                t.accentTertiary,
                cbMode,
                true
              )
            : "";
        const previewBg = t.wallpaper
          ? `background: ${veilGrad}, url('${escapeHtml(t.wallpaper)}') ${bgPos} / cover no-repeat`
          : `background:${dispBg}`;
        const dot3 = dispC3
          ? `<span class="tp-dot" style="background:${dispC3}"></span>`
          : "";
        const wpBadge = t.wallpaper ? `<span class="theme-wp-badge">${en ? "Art" : "Фон"}</span>` : "";
        return `
          <button class="theme-card ${selected ? "selected" : ""}" data-theme-pick="${t.id}">
            <div class="theme-preview" style="${previewBg}; border-color:${t.border};">
              <span class="tp-dot" style="background:${dispC1}"></span>
              <span class="tp-dot" style="background:${dispC2}"></span>
              ${dot3}
              <span class="tp-bar" style="background:${t.bgCard}"></span>
              ${wpBadge}
            </div>
            <div class="theme-name">${escapeHtml(t.name)}</div>
            <div class="theme-sub">${escapeHtml(t.subtitle)}</div>
          </button>
        `;
      })
      .join("");

    const ctCfg = window.SonoraThemeManager.normalizeCustomThemeConfig(
      state.prefs.customTheme
    );
    const isCustomActive = state.prefs.themeId === "custom_user";
    const resolvedCtWp = window.SonoraThemeManager.resolveWallpaperRef(ctCfg.wallpaper);

    let customStudioHtml = "";
    if (curFolder === "custom") {
      const heroBgStyle = resolvedCtWp
        ? `background-image: linear-gradient(180deg, rgba(0,0,0,0.12), rgba(0,0,0,0.45)), url('${escapeHtml(
            resolvedCtWp
          )}');`
        : `background: linear-gradient(135deg, ${ctCfg.colors[0]}, ${
            ctCfg.colors[Math.min(1, ctCfg.colorCount - 1)]
          });`;

      const heroDotsHtml = ctCfg.colors
        .slice(0, ctCfg.colorCount)
        .map((c) => `<span class="ct-hero-dot" style="background:${c}"></span>`)
        .join("");

      const slotNamesRu = ["Цвет 1 (Основной)", "Цвет 2 (Градиент)", "Цвет 3 (Перелив)", "Цвет 4 (Акцент)"];
      const slotNamesEn = ["Color 1 (Primary)", "Color 2 (Gradient)", "Color 3 (Shimmer)", "Color 4 (Highlight)"];

      const colorSlotsHtml = Array.from({ length: ctCfg.colorCount }, (_, idx) => {
        const hex = ctCfg.colors[idx];
        return `
          <label class="ct-color-slot">
            <input type="color" data-ct-color-idx="${idx}" value="${escapeHtml(hex)}" />
            <span class="ct-color-meta">
              <span class="ct-color-title">${en ? slotNamesEn[idx] : slotNamesRu[idx]}</span>
              <span class="ct-color-hex" data-ct-hex-lbl="${idx}">${escapeHtml(hex)}</span>
            </span>
          </label>
        `;
      }).join("");

      const userWpList = Array.isArray(state.customWallpapers)
        ? state.customWallpapers
        : [];
      const userTilesHtml = userWpList
        .map((uwp) => {
          const dispUrl = window.SonoraThemeManager.resolveWallpaperRef(uwp.url);
          const isSel = ctCfg.wallpaper === uwp.url;
          return `
            <div class="ct-wp-tile ${isSel ? "is-selected" : ""}" data-ct-pick-wp="${escapeHtml(
            uwp.url
          )}" style="${dispUrl ? `background-image:url('${escapeHtml(dispUrl)}')` : ""}">
              ${isSel ? `<span class="ct-wp-check">✓</span>` : ""}
              <button type="button" class="ct-wp-del-btn" data-ct-del-wp="${escapeHtml(
                uwp.id
              )}" title="${en ? "Delete wallpaper" : "Удалить фон"}">✕</button>
              <div class="ct-wp-caption">${escapeHtml(uwp.name || (en ? "Photo" : "Фото"))}</div>
            </div>
          `;
        })
        .join("");

      const builtinList = window.SONORA_BUILTIN_WALLPAPERS || [];
      const builtinTilesHtml = builtinList
        .map((bwp) => {
          const isSel = ctCfg.wallpaper === bwp.url;
          return `
            <button type="button" class="ct-wp-tile ${
              isSel ? "is-selected" : ""
            }" data-ct-pick-wp="${escapeHtml(
            bwp.url
          )}" data-ct-preset-colors="${escapeHtml(
            (bwp.colors || []).join(",")
          )}" style="background-image:url('${escapeHtml(bwp.url)}')">
              ${isSel ? `<span class="ct-wp-check">✓</span>` : ""}
              <div class="ct-wp-caption">${escapeHtml(en ? bwp.nameEn || bwp.name : bwp.name)}</div>
            </button>
          `;
        })
        .join("");

      const presetList = Array.isArray(state.customThemePresets)
        ? state.customThemePresets
        : [];
      const presetsGridHtml =
        presetList.length === 0
          ? `<div class="ct-presets-empty">${
              en
                ? "Save your favorite combinations — colors only or colors with a wallpaper — to switch in 1 tap."
                : "Сохраняйте свои пресеты — просто цвета или цвета вместе с картинкой — для переключения в 1 нажатие."
            }</div>`
          : `<div class="themes-grid">${presetList
              .map((pr) => {
                const pCfg = window.SonoraThemeManager.normalizeCustomThemeConfig(pr);
                const pWp = window.SonoraThemeManager.resolveWallpaperRef(pCfg.wallpaper);
                const isSelectedPreset =
                  isCustomActive && state.prefs.activeCustomPresetId === pr.id;
                const pBuilt = window.SonoraThemeManager.buildCustomThemeObject(
                  { customTheme: pCfg },
                  pWp
                );
                const pVeil = pBuilt.isLight
                  ? "linear-gradient(90deg, rgba(255,255,255,0.42), rgba(246,248,255,0.36))"
                  : "linear-gradient(90deg, rgba(6,8,20,0.34), rgba(18,14,40,0.28))";
                const pPreviewBg = pWp
                  ? `background: ${pVeil}, url('${escapeHtml(pWp)}') center 48% / cover no-repeat`
                  : `background: ${pBuilt.bg}`;
                const pDots = pCfg.colors
                  .slice(0, pCfg.colorCount)
                  .map((c) => `<span class="tp-dot" style="background:${c}"></span>`)
                  .join("");
                const pWpBadge = pWp
                  ? `<span class="theme-wp-badge">${en ? "Art" : "Фон"}</span>`
                  : "";
                const surfTag =
                  pCfg.surfaceMode === "amoled"
                    ? "AMOLED"
                    : pCfg.surfaceMode === "light"
                    ? en
                      ? "Light"
                      : "Светлая"
                    : "";
                const modeLabel = pWp
                  ? en
                    ? `${pCfg.colorCount} col. • Image`
                    : `${pCfg.colorCount} цв. • С картинкой`
                  : en
                  ? `${pCfg.colorCount} col. • Colors only`
                  : `${pCfg.colorCount} цв. • Только цвета`;
                const subLine = surfTag ? `${modeLabel} • ${surfTag}` : modeLabel;

                return `
                  <div class="theme-card ct-preset-card ${
                    isSelectedPreset ? "selected" : ""
                  }" data-ct-apply-preset="${escapeHtml(pr.id)}">
                    <div class="theme-preview" style="${pPreviewBg}; border-color:${pBuilt.border};">
                      ${pDots}
                      <span class="tp-bar" style="background:${pBuilt.bgCard}"></span>
                      ${pWpBadge}
                    </div>
                    <div class="ct-preset-head-row">
                      <div class="theme-name">${escapeHtml(
                        pr.name || (en ? "Custom Preset" : "Мой пресет")
                      )}</div>
                      <div class="ct-preset-actions">
                        ${
                          isSelectedPreset
                            ? `<button type="button" class="ct-preset-mini-act upd" data-ct-upd-preset="${escapeHtml(
                                pr.id
                              )}" title="${
                                en
                                  ? "Overwrite preset with current settings"
                                  : "Обновить пресет текущими настройками"
                              }">↻</button>`
                            : ""
                        }
                        <button type="button" class="ct-preset-mini-act" data-ct-del-preset="${escapeHtml(
                          pr.id
                        )}" title="${en ? "Delete preset" : "Удалить пресет"}">✕</button>
                      </div>
                    </div>
                    <div class="theme-sub">${escapeHtml(subLine)}</div>
                  </div>
                `;
              })
              .join("")}</div>`;

      customStudioHtml = `
        <div class="custom-theme-studio">
          <div class="ct-hero-card ${isCustomActive ? "is-active" : ""}">
            <div class="ct-hero-left">
              <div class="ct-hero-swatch" id="ct-hero-swatch" style="${heroBgStyle}">${heroDotsHtml}</div>
              <div style="min-width:0;">
                <div style="font-size:13px;font-weight:800;color:var(--text);">${
                  en ? "Custom Theme" : "Своя тема"
                }</div>
                <div style="font-size:11px;color:var(--text-muted);">${
                  isCustomActive
                    ? en
                      ? `✓ Active • ${ctCfg.colorCount} colors`
                      : `✓ Активна • ${ctCfg.colorCount} цв.`
                    : en
                    ? "Tap Activate or edit below"
                    : "Настройте цвета и фон ниже"
                }</div>
              </div>
            </div>
            <button type="button" class="pill-btn ${
              isCustomActive ? "" : "accent"
            }" id="btn-ct-activate" style="padding:7px 11px;font-size:11.5px;font-weight:800;">
              ${isCustomActive ? (en ? "✓ Active" : "✓ Активна") : en ? "Activate" : "Включить"}
            </button>
          </div>

          <div class="ct-section-label">
            <span>${en ? "My Presets" : "Мои пресеты"} (${presetList.length})</span>
            <button type="button" class="dl-pl-mini-btn" id="btn-ct-save-preset" style="display:inline-flex;align-items:center;gap:4px;">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              <span>${en ? "Save Preset" : "Сохранить пресет"}</span>
            </button>
          </div>
          ${presetsGridHtml}

          <div class="ct-section-label">
            <span>${en ? "Palette Colors (up to 4)" : "Свои цвета темы (до 4 цветов)"}</span>
            ${
              resolvedCtWp
                ? `<button type="button" class="dl-pl-mini-btn" id="btn-ct-auto-palette" style="display:inline-flex;align-items:center;gap:4px;"><svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2z"/></svg><span>${
                    en ? "From image" : "С картинки"
                  }</span></button>`
                : ""
            }
          </div>
          <div class="segmented-options" id="ct-color-count-tabs">
            ${[1, 2, 3, 4]
              .map(
                (cnt) =>
                  `<button type="button" class="${
                    ctCfg.colorCount === cnt ? "active" : ""
                  }" data-ct-count="${cnt}">${
                    en
                      ? `${cnt} ${cnt === 1 ? "Color" : "Colors"}`
                      : cnt === 1
                      ? "1 цвет"
                      : `${cnt} цвета`
                  }</button>`
              )
              .join("")}
          </div>
          <div class="ct-colors-grid">${colorSlotsHtml}</div>

          <div class="ct-section-label">
            <span>${en ? "Card Backdrop Style" : "Подложка интерфейса"}</span>
          </div>
          <div class="segmented-options" id="ct-surface-tabs">
            <button type="button" class="${
              ctCfg.surfaceMode === "dark" ? "active" : ""
            }" data-ct-surface="dark">${en ? "Dark Glass" : "Тёмное стекло"}</button>
            <button type="button" class="${
              ctCfg.surfaceMode === "amoled" ? "active" : ""
            }" data-ct-surface="amoled">AMOLED</button>
            <button type="button" class="${
              ctCfg.surfaceMode === "light" ? "active" : ""
            }" data-ct-surface="light">${en ? "Light Glass" : "Светлая"}</button>
          </div>

          ${
            ctCfg.wallpaper
              ? `
                <div class="widget-opacity-row" style="margin-top:2px;">
                  <div class="widget-opacity-head">
                    <span>${en ? "Wallpaper Dimming" : "Затемнение фоновой картинки"}</span>
                    <span class="widget-opacity-val" id="ct-dim-label">${ctCfg.dimPct}%</span>
                  </div>
                  <input type="range" class="sonora-range" id="slider-ct-dim" min="0" max="75" step="5" value="${ctCfg.dimPct}" />
                </div>
              `
              : ""
          }

          <div class="ct-section-label">
            <span>${en ? "My Wallpapers" : "Мои фоны"} (${userWpList.length})</span>
          </div>
          <div class="ct-section-sub">${
            en
              ? "Uploaded photos stay saved here even when you switch wallpapers"
              : "Все добавленные вами картинки сохраняются здесь для быстрого переключения"
          }</div>
          <input type="file" id="ct-upload-wp-input" accept="image/*" hidden />
          <div class="ct-wp-grid">
            <button type="button" class="ct-wp-tile ct-wp-tile-upload" id="btn-ct-upload-wp">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
              <span>${en ? "Upload Photo" : "Своё фото"}</span>
            </button>
            <button type="button" class="ct-wp-tile ct-wp-tile-none ${
              !ctCfg.wallpaper ? "is-selected" : ""
            }" data-ct-pick-wp="">
              ${!ctCfg.wallpaper ? `<span class="ct-wp-check">✓</span>` : ""}
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="5.7" y1="5.7" x2="18.3" y2="18.3"/></svg>
              <span>${en ? "Colors Only" : "Без картинки"}</span>
            </button>
            ${userTilesHtml}
          </div>

          <div class="ct-section-label" style="margin-top:4px;">
            <span>${en ? "Built-in Wallpapers" : "Встроенные картинки Sonora"} (${builtinList.length})</span>
          </div>
          <div class="ct-wp-grid">${builtinTilesHtml}</div>
        </div>
      `;
    }

    const themesBodyHtml =
      curFolder === "custom"
        ? customStudioHtml
        : `<div class="themes-grid">${themeCards}</div>`;

    const swatches = window.SONORA_ACCENT_SWATCHES.map((s) => {
      const isSelected = (state.prefs.customAccent || "") === s.hex;
      const dispHex =
        s.hex && cbMode !== "off"
          ? window.SonoraThemeManager.transformHexForColorblind(s.hex, cbMode, true)
          : s.hex;
      const bgStyle = dispHex
        ? `background:${dispHex}`
        : `background: conic-gradient(#7C5CFF, #06B6D4, #10B981, #FF5E9A, #7C5CFF)`;
      return `
        <button class="accent-swatch ${isSelected ? "selected" : ""}" data-accent-pick="${
        s.hex
      }" title="${escapeHtml(s.name)}" style="${bgStyle}"></button>
      `;
    }).join("");

    const cbModeLabels = {
      off: "Выкл",
      protanopia: "Протанопия",
      deuteranopia: "Дейтеранопия",
      tritanopia: "Тританопия",
      high_contrast: "Высокий контраст"
    };
    const cbActiveBadgeText = cbModeLabels[cbMode] || "Выкл";

    const wSize = state.prefs.widgetPreviewSize || "4x2";
    const wOpacity =
      typeof state.prefs.widgetOpacity === "number"
        ? Math.max(20, Math.min(100, Math.round(state.prefs.widgetOpacity)))
        : 88;
    const snap = engine.getSnapshot();
    const wTrack = snap.track || getAllTracks()[0] || null;
    const wIsFav = wTrack ? state.favorites.has(wTrack.id) : false;
    const wTitle = wTrack ? wTrack.title : "Sonora • Проигрыватель";
    const wArtist = wTrack ? wTrack.artist : "Нажмите Play для воспроизведения";
    const wCoverHtml =
      wTrack && wTrack.artUrl
        ? `<img src="${escapeHtml(wTrack.artUrl)}" alt="" />`
        : `<span style="color:var(--accent);display:inline-flex;">${UI_ICONS.wDisc}</span>`;
    const wProgPct =
      snap.durationMs > 0
        ? Math.max(4, Math.min(100, Math.round((snap.positionMs / snap.durationMs) * 100)))
        : 38;
    const wRepText =
      snap.repeatMode === "one"
        ? "Повтор 1"
        : snap.repeatMode === "all"
        ? "Повтор всех"
        : "Без повтора";
    const wSubBadge = `${wRepText}${state.isQueueShuffled ? " • Перемешано" : ""}`;
    const wTimeText =
      snap.durationMs > 0
        ? `${formatDuration(snap.positionMs)} / ${formatDuration(snap.durationMs)}`
        : "1:24 / 3:42";
    const wEffectiveTheme =
      cbMode !== "off" && !activeTheme.wallpaper
        ? Object.assign({}, activeTheme, { bg: "var(--bg)", bgCard: "var(--bg-card)" })
        : activeTheme;
    const wBgStyle = buildWidgetBgCssStyle(wEffectiveTheme, wOpacity);

    const curCoverStyle =
      state.prefs.coverStyle === "circle" ? "cd" : state.prefs.coverStyle || "rounded";
    const activeAppIconObj = getActiveAppIconObj();

    body.innerHTML = `
      <div class="settings-card">
        <div class="settings-card-title">Вид обложки трека в плеере</div>
        <div class="segmented-options" data-pref-group="coverStyle">
          <button class="${
            curCoverStyle === "rounded" ? "active" : ""
          }" data-val="rounded">Обложка</button>
          <button class="${
            curCoverStyle === "vinyl" ? "active" : ""
          }" data-val="vinyl">Винил</button>
          <button class="${
            curCoverStyle === "cd" ? "active" : ""
          }" data-val="cd">CD-диск</button>
        </div>
        <div class="toggle-sub" style="margin-top:6px;">
          Виниловую пластинку и CD-диск можно вращать пальцем прямо на экране плеера
        </div>

        <div class="toggle-row mt-14">
          <div>
            <div class="toggle-title">Перемотка вращением диска</div>
            <div class="toggle-sub">Крутите винил или CD по часовой стрелке — вперёд, против — назад</div>
          </div>
          <button class="switch-btn ${
            state.prefs.discSpinSeek ? "on" : ""
          }" id="toggle-disc-spin-seek"><span></span></button>
        </div>

        <div class="${state.prefs.discSpinSeek ? "" : "dimmed"}" style="margin-top:10px;">
          <div class="settings-card-title" style="font-size:12px;margin-bottom:6px;">Перемотка за 1 полный оборот (360°)</div>
          <div class="segmented-options" id="disc-spin-sec-options">
            ${[5, 10, 15, 30]
              .map(
                (s) =>
                  `<button class="${
                    (state.prefs.discSpinSecPerRev || 15) === s ? "active" : ""
                  }" data-spin-sec="${s}">${s} сек</button>`
              )
              .join("")}
          </div>
        </div>

        <div class="settings-card-title mt-14">Аудио-визуализатор</div>
        <div class="segmented-options" data-pref-group="visualizerMode">
          <button class="${
            state.prefs.visualizerMode === "bars" ? "active" : ""
          }" data-val="bars">Спектр волн</button>
          <button class="${
            state.prefs.visualizerMode === "glow" ? "active" : ""
          }" data-val="glow">Свечение</button>
          <button class="${
            state.prefs.visualizerMode === "off" ? "active" : ""
          }" data-val="off">Выкл</button>
        </div>

        <div class="settings-card-title mt-14">Скругление интерфейса</div>
        <div class="segmented-options" data-pref-group="cornerStyle">
          <button class="${
            state.prefs.cornerStyle === "sharp" ? "active" : ""
          }" data-val="sharp">Строгое</button>
          <button class="${
            state.prefs.cornerStyle === "modern" ? "active" : ""
          }" data-val="modern">Стандарт</button>
          <button class="${
            state.prefs.cornerStyle === "soft" ? "active" : ""
          }" data-val="soft">Мягкое</button>
        </div>

        <div class="toggle-row mt-14">
          <div>
            <div class="toggle-title">Компактный список треков</div>
            <div class="toggle-sub">Больше треков на одном экране Медиатеки</div>
          </div>
          <button class="switch-btn ${
            state.prefs.compactList ? "on" : ""
          }" id="toggle-compact-list"><span></span></button>
        </div>

        <div class="toggle-row mt-12">
          <div>
            <div class="toggle-title">Перелистывание разделов свайпом</div>
            <div class="toggle-sub">Горизонтальный жест влево и вправо переключает разделы внизу экрана</div>
          </div>
          <button type="button" class="switch-btn ${
            state.prefs.swipeTabsEnabled !== false ? "on" : ""
          }" id="toggle-swipe-tabs" aria-label="Перелистывание разделов свайпом"><span></span></button>
        </div>
      </div>

      <div class="settings-card">
        <div class="settings-card-title">Темы оформления (${window.SONORA_THEMES.length} пресетов)</div>
        <div class="settings-card-desc">Палитра интерфейса, виджета рабочего стола и системных панелей Android</div>

        <div class="theme-folders-bar" id="theme-folders-bar">
          <button type="button" class="theme-folder-btn ${
            curFolder === "duotone" ? "active" : ""
          }" data-theme-folder="duotone">
            ${UI_ICONS.folderSm}<span>2 цвета (${duotoneThemes.length})</span>
          </button>
          <button type="button" class="theme-folder-btn ${
            curFolder === "tricolor" ? "active" : ""
          }" data-theme-folder="tricolor">
            ${UI_ICONS.folderSm}<span>3 цвета (${tricolorThemes.length})</span>
          </button>
          <button type="button" class="theme-folder-btn ${
            curFolder === "custom" ? "active" : ""
          }" data-theme-folder="custom">
            ${UI_ICONS.folderSm}<span>${en ? "Custom" : "Своя тема"}</span>
          </button>
        </div>

        ${themesBodyHtml}
      </div>

      <div class="settings-card">
        <div class="settings-card-title">Виджет проигрывателя (3×1 • 4×1 • 4×2)</div>
        <div class="settings-card-desc">
          Универсальный растягиваемый виджет для рабочего стола Android: автоматически меняет вид от компактного <strong>3×1</strong> до <strong>4×1</strong> и расширенного <strong>4×2</strong> и синхронизируется с выбранной темой Sonora.
        </div>

        <div class="segmented-options mt-12" id="widget-preview-size-tabs">
          <button type="button" class="${wSize === "3x1" ? "active" : ""}" data-wsize="3x1">3×1 Компакт</button>
          <button type="button" class="${wSize === "4x1" ? "active" : ""}" data-wsize="4x1">4×1 Полоска</button>
          <button type="button" class="${wSize === "4x2" ? "active" : ""}" data-wsize="4x2">4×2 Расширенный</button>
        </div>

        <div class="widget-preview-stage">
          <div class="hs-widget-mock size-${wSize}" id="hs-widget-live-mock">
            <div class="hs-widget-bg-layer" id="hs-widget-bg-layer" style="${wBgStyle}"></div>
            <div class="hs-widget-content">
              ${
                wSize === "3x1" || wSize === "4x1"
                  ? `<div class="hs-widget-top">
                      <div class="hs-widget-cover">${wCoverHtml}</div>
                      <div class="hs-widget-meta">
                        <div class="hs-widget-title">${escapeHtml(wTitle)}</div>
                        <div class="hs-widget-subrow" style="margin-top:1px;">
                          <div class="hs-widget-artist" style="flex:1;min-width:0;">${escapeHtml(wArtist)}</div>
                          <span class="hs-widget-time" id="hs-widget-live-time">${escapeHtml(wTimeText)}</span>
                        </div>
                        <div class="hs-widget-prog" style="margin-top:4px;"><div class="hs-widget-prog-fill" id="hs-widget-live-prog-fill" style="width:${wProgPct}%"></div></div>
                      </div>
                    </div>
                    <div class="hs-widget-compact-bot">
                      <div class="hs-widget-mode-trio">
                        <button type="button" class="hsw-btn mode-circle sm-circle ${
                          wIsFav ? "active" : ""
                        }" data-wact="fav" title="В избранное">${
                      wIsFav ? UI_ICONS.wFavOn : UI_ICONS.wFavOff
                    }</button>
                        <button type="button" class="hsw-btn mode-circle sm-circle ${
                          state.isQueueShuffled ? "active" : ""
                        }" data-wact="shuffle" title="Перемешать">${UI_ICONS.wShuffle}</button>
                        <button type="button" class="hsw-btn mode-circle sm-circle ${
                          snap.repeatMode !== "off" ? "active" : ""
                        }" data-wact="repeat" title="Повтор">${
                      snap.repeatMode === "one" ? UI_ICONS.wRepeatOne : UI_ICONS.wRepeat
                    }</button>
                      </div>
                      <div class="hs-widget-transport-right">
                        <button type="button" class="hsw-btn sm-plain" data-wact="prev" title="Предыдущий">${UI_ICONS.wPrev}</button>
                        <button type="button" class="hsw-btn play-circle sm-play" data-wact="toggle" title="Старт / Пауза">${
                          snap.playing ? UI_ICONS.wPause : UI_ICONS.wPlay
                        }</button>
                        <button type="button" class="hsw-btn sm-plain" data-wact="next" title="Следующий">${UI_ICONS.wNext}</button>
                      </div>
                    </div>`
                  : `<div class="hs-widget-top">
                      <div class="hs-widget-cover">${wCoverHtml}</div>
                      <div class="hs-widget-meta">
                        <div class="hs-widget-title-row">
                          <div class="hs-widget-title">${escapeHtml(wTitle)}</div>
                        </div>
                        <div class="hs-widget-artist">${escapeHtml(wArtist)}</div>
                        <div class="hs-widget-subrow">
                          <span class="hs-widget-subbadge">${escapeHtml(wSubBadge)}</span>
                          <span class="hs-widget-time" id="hs-widget-live-time">${escapeHtml(wTimeText)}</span>
                        </div>
                        <div class="hs-widget-prog"><div class="hs-widget-prog-fill" id="hs-widget-live-prog-fill" style="width:${wProgPct}%"></div></div>
                      </div>
                    </div>`
              }

              ${
                wSize === "4x2"
                  ? `<div class="hs-widget-ext-btns">
                      <div class="hs-widget-mode-trio">
                        <button type="button" class="hsw-btn mode-circle sm-circle ${
                          wIsFav ? "active" : ""
                        }" data-wact="fav" title="В избранное">${
                      wIsFav ? UI_ICONS.wFavOn : UI_ICONS.wFavOff
                    }</button>
                        <button type="button" class="hsw-btn mode-circle sm-circle ${
                          state.isQueueShuffled ? "active" : ""
                        }" data-wact="shuffle" title="Перемешать">${UI_ICONS.wShuffle}</button>
                        <button type="button" class="hsw-btn mode-circle sm-circle ${
                          snap.repeatMode !== "off" ? "active" : ""
                        }" data-wact="repeat" title="Повтор">${
                      snap.repeatMode === "one" ? UI_ICONS.wRepeatOne : UI_ICONS.wRepeat
                    }</button>
                      </div>
                      <div class="hs-widget-transport-right">
                        <button type="button" class="hsw-btn" data-wact="rew" title="Назад ${
                          state.prefs.skipStepSec || 15
                        }с">${UI_ICONS.wRew}</button>
                        <button type="button" class="hsw-btn" data-wact="prev" title="Предыдущий">${UI_ICONS.wPrev}</button>
                        <button type="button" class="hsw-btn play-circle" data-wact="toggle" title="Старт / Пауза">${
                          snap.playing ? UI_ICONS.wPause : UI_ICONS.wPlay
                        }</button>
                        <button type="button" class="hsw-btn" data-wact="next" title="Следующий">${UI_ICONS.wNext}</button>
                        <button type="button" class="hsw-btn" data-wact="ff" title="Вперёд ${
                          state.prefs.skipStepSec || 15
                        }с">${UI_ICONS.wFf}</button>
                      </div>
                    </div>`
                  : ""
              }
            </div>
          </div>
        </div>

        <div class="widget-opacity-row">
          <div class="widget-opacity-head">
            <span>Прозрачность фона виджета</span>
            <span class="widget-opacity-val" id="widget-opacity-label">${wOpacity}%</span>
          </div>
          <input
            type="range"
            class="sonora-range"
            id="slider-widget-opacity"
            min="20"
            max="100"
            step="2"
            value="${wOpacity}"
          />
        </div>

        <button type="button" class="pill-btn accent widget-pin-btn" id="btn-pin-home-widget" style="display:inline-flex;align-items:center;justify-content:center;gap:7px;">
          ${UI_ICONS.wPin}<span>Добавить виджет на рабочий стол</span>
        </button>
      </div>

      <div class="settings-card">
        <div class="settings-card-title">Свой акцентный цвет</div>
        <div class="settings-card-desc">Выберите оттенок или укажите произвольный HEX-цвет</div>
        <div class="swatch-row">
          ${swatches}
          <label class="custom-color-picker" title="Выбрать любой цвет">
            <input type="color" id="input-custom-hex" value="${
              state.prefs.customAccent || "#7C5CFF"
            }" />
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.43-.18-.84-.44-1.13-.29-.29-.44-.65-.44-1.13a1.64 1.64 0 0 1 1.67-1.67h2c3.05 0 5.56-2.5 5.56-5.55C21.97 5.81 17.46 2 12 2z"/></svg>
          </label>
        </div>
      </div>

      <div class="settings-card" id="settings-app-cover-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div class="settings-card-title" style="margin-bottom:0;">Обложка приложения</div>
          <span class="muted-badge" style="background:rgba(var(--accent-rgb),0.16);color:var(--accent);border-color:rgba(var(--accent-rgb),0.36);">${escapeHtml(
            en ? activeAppIconObj.nameEn : activeAppIconObj.name
          )}</span>
        </div>
        <div class="settings-card-desc" style="margin-top:4px;">Выберите оформление иконки приложения Sonora на рабочем столе и внутри плеера</div>
        <div class="app-cover-grid">
          ${APP_ICON_OPTIONS.map((opt) => {
            const isSel = opt.id === activeAppIconObj.id;
            return `
              <button type="button" class="app-cover-slot ${isSel ? "active" : ""}" data-pick-app-icon="${escapeHtml(opt.id)}">
                <div class="app-cover-thumb">
                  <img src="${escapeHtml(opt.src)}" alt="${escapeHtml(opt.name)}" />
                </div>
                <div class="app-cover-name">${escapeHtml(en ? opt.nameEn : opt.name)}</div>
                <div class="app-cover-sub" style="${
                  isSel ? "color:var(--accent);font-weight:700;" : ""
                }">${isSel ? "✓ Активна" : "Выбрать"}</div>
              </button>
            `;
          }).join("")}
        </div>
      </div>

      <div class="settings-card" id="settings-colorblind-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div class="settings-card-title" style="margin-bottom:0;display:inline-flex;align-items:center;gap:7px;">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="var(--accent)" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/>
              <circle cx="12" cy="12" r="3.2"/>
            </svg>
            <span>Режим для дальтоников</span>
          </div>
          <span class="muted-badge" style="${
            cbMode !== "off"
              ? "background:rgba(var(--accent-rgb),0.18);color:var(--accent);border-color:rgba(var(--accent-rgb),0.42);"
              : ""
          }">${escapeHtml(cbActiveBadgeText)}</span>
        </div>
        <div class="settings-card-desc" style="margin-top:5px;">Адаптирует палитру тем, кнопки, статусы и виджет Android для комфортного различения оттенков</div>

        <div class="cb-mode-grid" id="cb-mode-grid">
          <button type="button" class="cb-mode-btn ${
            cbMode === "off" ? "active" : ""
          }" data-cb-pick="off">
            <div class="cb-mode-top">
              <span class="cb-mode-name">Выкл</span>
              <span class="cb-mode-dots" aria-hidden="true">
                <i style="background:#EF4444"></i>
                <i style="background:#10B981"></i>
                <i style="background:#3B82F6"></i>
              </span>
            </div>
            <span class="cb-mode-sub">Стандартная палитра</span>
          </button>

          <button type="button" class="cb-mode-btn ${
            cbMode === "protanopia" ? "active" : ""
          }" data-cb-pick="protanopia">
            <div class="cb-mode-top">
              <span class="cb-mode-name">Протанопия</span>
              <span class="cb-mode-dots" aria-hidden="true">
                <i style="background:#FFB000"></i>
                <i style="background:#38BDF8"></i>
                <i style="background:#638BFF"></i>
              </span>
            </div>
            <span class="cb-mode-sub">Красный спектр (L-колбочки)</span>
          </button>

          <button type="button" class="cb-mode-btn ${
            cbMode === "deuteranopia" ? "active" : ""
          }" data-cb-pick="deuteranopia">
            <div class="cb-mode-top">
              <span class="cb-mode-name">Дейтеранопия</span>
              <span class="cb-mode-dots" aria-hidden="true">
                <i style="background:#E69F00"></i>
                <i style="background:#56B4E9"></i>
                <i style="background:#0072B2"></i>
              </span>
            </div>
            <span class="cb-mode-sub">Зелёный спектр (M-колбочки)</span>
          </button>

          <button type="button" class="cb-mode-btn ${
            cbMode === "tritanopia" ? "active" : ""
          }" data-cb-pick="tritanopia">
            <div class="cb-mode-top">
              <span class="cb-mode-name">Тританопия</span>
              <span class="cb-mode-dots" aria-hidden="true">
                <i style="background:#FF4D6D"></i>
                <i style="background:#00E5C3"></i>
                <i style="background:#2EC4B6"></i>
              </span>
            </div>
            <span class="cb-mode-sub">Сине-жёлтый (S-колбочки)</span>
          </button>

          <button type="button" class="cb-mode-btn is-wide ${
            cbMode === "high_contrast" ? "active" : ""
          }" data-cb-pick="high_contrast">
            <div class="cb-mode-top">
              <span class="cb-mode-name">Высокий контраст</span>
              <span class="cb-mode-dots" aria-hidden="true">
                <i style="background:#FFFFFF"></i>
                <i style="background:#05070D"></i>
                <i style="background:var(--accent)"></i>
              </span>
            </div>
            <span class="cb-mode-sub">Чёткие границы и текст</span>
          </button>
        </div>

        <div class="cb-preview-strip">
          <span class="cb-preview-lbl">Тест различимости:</span>
          <div class="cb-preview-pills">
            <span class="cb-test-pill is-accent">● Акцент</span>
            <span class="cb-test-pill is-ok">✓ Готово</span>
            <span class="cb-test-pill is-err">✕ Ошибка</span>
          </div>
        </div>

        <div class="toggle-row mt-12">
          <div>
            <div class="toggle-title">Корректировать обложки и фоны</div>
            <div class="toggle-sub">Применять светофильтр к обложкам треков, фоновым обоям и фото на виджете</div>
          </div>
          <button type="button" class="switch-btn ${
            cbFilterArt ? "on" : ""
          }" id="toggle-cb-filter-art" aria-label="Корректировать обложки и фоны"><span></span></button>
        </div>
      </div>
    `;

    body.querySelectorAll("[data-pick-app-icon]").forEach((slot) => {
      slot.addEventListener("click", () => {
        haptic();
        const pickedId = slot.dataset.pickAppIcon || "classic";
        const found = APP_ICON_OPTIONS.find((o) => o.id === pickedId) || APP_ICON_OPTIONS[0];
        state.prefs.appIcon = found.id;
        savePrefs();
        applyAppLogoImages(true);
        renderSettingsTab();
        showToast(
          isAppEnglish()
            ? `✓ App icon set: ${found.nameEn}`
            : `✓ Иконка приложения: ${found.name}`
        );
      });
    });

    body.querySelectorAll("[data-cb-pick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        const nextMode = btn.dataset.cbPick || "off";
        state.prefs.colorblindMode = nextMode;
        savePrefs();
        window.SonoraThemeManager.apply(state.prefs);
        renderSettingsTab();
        const toastMap = {
          off: "✓ Режим цветокоррекции выключен",
          protanopia: "✓ Включён режим: Протанопия",
          deuteranopia: "✓ Включён режим: Дейтеранопия",
          tritanopia: "✓ Включён режим: Тританопия",
          high_contrast: "✓ Включён режим: Высокий контраст"
        };
        if (toastMap[nextMode]) {
          showToast(toastMap[nextMode]);
        }
      });
    });

    document.getElementById("toggle-cb-filter-art")?.addEventListener("click", () => {
      haptic();
      state.prefs.colorblindFilterArt = !state.prefs.colorblindFilterArt;
      savePrefs();
      window.SonoraThemeManager.apply(state.prefs);
      renderSettingsTab();
      showToast(
        state.prefs.colorblindFilterArt
          ? "✓ Фильтр обложек и фонов включён"
          : "Фильтр обложек и фонов выключен"
      );
    });

    body.querySelectorAll("[data-theme-folder]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        state.themeFolderTab = btn.dataset.themeFolder;
        renderSettingsTab();
      });
    });

    body.querySelectorAll("[data-theme-pick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        state.prefs.themeId = btn.dataset.themePick;
        state.prefs.customAccent = "";
        savePrefs();
        window.SonoraThemeManager.apply(state.prefs);
        renderSettingsTab();
      });
    });

    document.getElementById("btn-ct-save-preset")?.addEventListener("click", () => {
      openModal("saveCustomPreset");
    });

    body.querySelectorAll("[data-ct-apply-preset]").forEach((cardEl) => {
      cardEl.addEventListener("click", (e) => {
        if (
          e.target &&
          (e.target.closest("[data-ct-del-preset]") ||
            e.target.closest("[data-ct-upd-preset]"))
        ) {
          return;
        }
        haptic();
        const pid = cardEl.dataset.ctApplyPreset;
        const found = (state.customThemePresets || []).find((x) => x && x.id === pid);
        if (!found) return;
        const nextCfg = window.SonoraThemeManager.normalizeCustomThemeConfig(found);
        // Preserve exact empty string "" when preset is colors-only!
        nextCfg.wallpaper = typeof found.wallpaper === "string" ? found.wallpaper : "";
        state.prefs.customTheme = nextCfg;
        state.prefs.themeId = "custom_user";
        state.prefs.activeCustomPresetId = found.id;
        state.prefs.customAccent = "";
        savePrefs();
        window.SonoraThemeManager.apply(state.prefs);
        renderSettingsTab();
        showToast(
          isAppEnglish()
            ? `✓ Preset "${found.name}" applied`
            : `✓ Включён пресет «${found.name}»`
        );
      });
    });

    body.querySelectorAll("[data-ct-upd-preset]").forEach((updBtn) => {
      updBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        e.preventDefault();
        haptic();
        const pid = updBtn.dataset.ctUpdPreset;
        const found = (state.customThemePresets || []).find((x) => x && x.id === pid);
        if (!found) return;
        const curCfg = window.SonoraThemeManager.normalizeCustomThemeConfig(
          state.prefs.customTheme
        );
        found.colorCount = curCfg.colorCount;
        found.colors = curCfg.colors.slice(0, 4);
        found.surfaceMode = curCfg.surfaceMode;
        found.dimPct = curCfg.dimPct;
        found.wallpaper = curCfg.wallpaper;
        saveCustomThemePresets();
        renderSettingsTab();
        showToast(
          isAppEnglish()
            ? `✓ Preset "${found.name}" updated`
            : `✓ Пресет «${found.name}» обновлён`
        );
      });
    });

    body.querySelectorAll("[data-ct-del-preset]").forEach((delBtn) => {
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        e.preventDefault();
        haptic();
        const pid = delBtn.dataset.ctDelPreset;
        const idx = (state.customThemePresets || []).findIndex((x) => x && x.id === pid);
        if (idx === -1) return;
        const removed = state.customThemePresets[idx];
        state.customThemePresets.splice(idx, 1);
        saveCustomThemePresets();
        if (state.prefs.activeCustomPresetId === pid) {
          state.prefs.activeCustomPresetId = "";
          savePrefs();
        }
        // If removed preset held an IDB wallpaper no longer in customWallpapers or other presets, clean IDB
        if (removed && typeof removed.wallpaper === "string" && removed.wallpaper.startsWith("idb:")) {
          const stillUsed =
            (state.customWallpapers || []).some((w) => w && w.url === removed.wallpaper) ||
            (state.customThemePresets || []).some((p) => p && p.wallpaper === removed.wallpaper) ||
            (state.prefs.customTheme && state.prefs.customTheme.wallpaper === removed.wallpaper);
          if (!stillUsed) {
            const wid = removed.wallpaper.slice(4);
            idbDeleteUserWallpaper(wid);
            window.SonoraThemeManager.userWpMemCache.delete(wid);
          }
        }
        pruneOrphanCustomCovers();
        renderSettingsTab();
      });
    });

    document.getElementById("btn-ct-activate")?.addEventListener("click", () => {
      haptic();
      state.prefs.themeId = "custom_user";
      state.prefs.customAccent = "";
      savePrefs();
      window.SonoraThemeManager.apply(state.prefs);
      renderSettingsTab();
    });

    body.querySelectorAll("[data-ct-count]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        const cfg = window.SonoraThemeManager.normalizeCustomThemeConfig(
          state.prefs.customTheme
        );
        cfg.colorCount = Math.max(1, Math.min(4, Number(btn.dataset.ctCount) || 4));
        state.prefs.customTheme = cfg;
        state.prefs.themeId = "custom_user";
        state.prefs.customAccent = "";
        savePrefs();
        window.SonoraThemeManager.apply(state.prefs);
        renderSettingsTab();
      });
    });

    body.querySelectorAll("[data-ct-color-idx]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const idx = Number(inp.dataset.ctColorIdx) || 0;
        const val = String(inp.value || "").toUpperCase();
        if (!/^#[0-9A-F]{6}$/.test(val)) return;
        const cfg = window.SonoraThemeManager.normalizeCustomThemeConfig(
          state.prefs.customTheme
        );
        cfg.colors[idx] = val;
        state.prefs.customTheme = cfg;
        state.prefs.themeId = "custom_user";
        state.prefs.customAccent = "";
        savePrefs();
        window.SonoraThemeManager.apply(state.prefs);
        const lbl = body.querySelector(`[data-ct-hex-lbl="${idx}"]`);
        if (lbl) lbl.textContent = val;
        const dots = body.querySelectorAll("#ct-hero-swatch .ct-hero-dot");
        if (dots[idx]) dots[idx].style.background = val;
      });
      inp.addEventListener("change", () => {
        renderSettingsTab();
      });
    });

    body.querySelectorAll("[data-ct-surface]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        const cfg = window.SonoraThemeManager.normalizeCustomThemeConfig(
          state.prefs.customTheme
        );
        cfg.surfaceMode = btn.dataset.ctSurface || "dark";
        state.prefs.customTheme = cfg;
        state.prefs.themeId = "custom_user";
        state.prefs.customAccent = "";
        savePrefs();
        window.SonoraThemeManager.apply(state.prefs);
        renderSettingsTab();
      });
    });

    document.getElementById("slider-ct-dim")?.addEventListener("input", (e) => {
      const pct = Math.max(0, Math.min(75, Number(e.target.value) || 0));
      const lbl = document.getElementById("ct-dim-label");
      if (lbl) lbl.textContent = `${pct}%`;
      const cfg = window.SonoraThemeManager.normalizeCustomThemeConfig(
        state.prefs.customTheme
      );
      cfg.dimPct = pct;
      state.prefs.customTheme = cfg;
      state.prefs.themeId = "custom_user";
      savePrefs();
      const liveTheme = window.SonoraThemeManager.apply(state.prefs);
      const bgLayer = document.getElementById("hs-widget-bg-layer");
      if (bgLayer && liveTheme) {
        bgLayer.setAttribute(
          "style",
          buildWidgetBgCssStyle(liveTheme, state.prefs.widgetOpacity)
        );
      }
    });

    document.getElementById("btn-ct-upload-wp")?.addEventListener("click", () => {
      haptic();
      document.getElementById("ct-upload-wp-input")?.click();
    });

    document.getElementById("ct-upload-wp-input")?.addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) importUserThemeWallpaperFile(f);
      e.target.value = "";
    });

    body.querySelectorAll("[data-ct-del-wp]").forEach((delBtn) => {
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        e.preventDefault();
        haptic();
        const delId = delBtn.dataset.ctDelWp;
        const idx = (state.customWallpapers || []).findIndex((x) => x && x.id === delId);
        if (idx === -1) return;
        const removed = state.customWallpapers[idx];
        state.customWallpapers.splice(idx, 1);
        saveCustomWallpapersList();
        const usedInPresets =
          removed &&
          (state.customThemePresets || []).some(
            (p) => p && p.wallpaper === removed.url
          );
        if (!usedInPresets) {
          idbDeleteUserWallpaper(delId);
          window.SonoraThemeManager.userWpMemCache.delete(delId);
        }
        const cfg = window.SonoraThemeManager.normalizeCustomThemeConfig(
          state.prefs.customTheme
        );
        if (removed && cfg.wallpaper === removed.url) {
          cfg.wallpaper = "";
          state.prefs.customTheme = cfg;
        }
        savePrefs();
        pruneOrphanCustomCovers();
        window.SonoraThemeManager.apply(state.prefs);
        renderSettingsTab();
      });
    });

    body.querySelectorAll("[data-ct-pick-wp]").forEach((tile) => {
      tile.addEventListener("click", (e) => {
        if (e.target && e.target.closest("[data-ct-del-wp]")) return;
        haptic();
        const wpUrl = tile.dataset.ctPickWp || "";
        const cfg = window.SonoraThemeManager.normalizeCustomThemeConfig(
          state.prefs.customTheme
        );
        cfg.wallpaper = wpUrl;
        state.prefs.customTheme = cfg;
        state.prefs.themeId = "custom_user";
        state.prefs.customAccent = "";
        savePrefs();
        window.SonoraThemeManager.apply(state.prefs);
        renderSettingsTab();
      });
    });

    document.getElementById("btn-ct-auto-palette")?.addEventListener("click", async () => {
      haptic();
      const cfg = window.SonoraThemeManager.normalizeCustomThemeConfig(
        state.prefs.customTheme
      );
      if (!cfg.wallpaper) return;
      // Check if builtin or user wallpaper already has precomputed colors
      const bMatch = (window.SONORA_BUILTIN_WALLPAPERS || []).find(
        (b) => b.url === cfg.wallpaper
      );
      const uMatch = (state.customWallpapers || []).find(
        (u) => u && u.url === cfg.wallpaper
      );
      let palette =
        (bMatch && Array.isArray(bMatch.colors) && bMatch.colors.length >= 4
          ? bMatch.colors
          : null) ||
        (uMatch && Array.isArray(uMatch.colors) && uMatch.colors.length >= 4
          ? uMatch.colors
          : null);
      if (!palette) {
        palette = await extractVibrantPaletteFromUrl(cfg.wallpaper);
      }
      if (Array.isArray(palette) && palette.length > 0) {
        for (let i = 0; i < 4; i++) {
          if (palette[i]) cfg.colors[i] = palette[i].toUpperCase();
        }
        state.prefs.customTheme = cfg;
        state.prefs.themeId = "custom_user";
        state.prefs.customAccent = "";
        savePrefs();
        window.SonoraThemeManager.apply(state.prefs);
        renderSettingsTab();
        showToast(
          isAppEnglish()
            ? "✓ Colors matched from wallpaper"
            : "✓ Палитра подобрана по цветам картинки"
        );
      }
    });

    body.querySelectorAll("[data-accent-pick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        state.prefs.customAccent = btn.dataset.accentPick;
        savePrefs();
        window.SonoraThemeManager.apply(state.prefs);
        renderSettingsTab();
      });
    });

    document.getElementById("input-custom-hex")?.addEventListener("input", (e) => {
      state.prefs.customAccent = e.target.value;
      savePrefs();
      window.SonoraThemeManager.apply(state.prefs);
    });

    body.querySelectorAll("[data-pref-group]").forEach((grp) => {
      const key = grp.dataset.prefGroup;
      grp.querySelectorAll("button").forEach((b) => {
        b.addEventListener("click", () => {
          haptic();
          state.prefs[key] = b.dataset.val;
          savePrefs();
          renderedTrackKey = "";
          window.SonoraThemeManager.apply(state.prefs);
          renderNowPlayingMeta();
          renderSettingsTab();
        });
      });
    });

    document.getElementById("toggle-compact-list")?.addEventListener("click", () => {
      haptic();
      state.prefs.compactList = !state.prefs.compactList;
      savePrefs();
      window.SonoraThemeManager.apply(state.prefs);
      renderSettingsTab();
    });

    document.getElementById("toggle-swipe-tabs")?.addEventListener("click", () => {
      haptic();
      state.prefs.swipeTabsEnabled = state.prefs.swipeTabsEnabled === false;
      savePrefs();
      renderSettingsTab();
      showToast(
        state.prefs.swipeTabsEnabled
          ? "✓ Перелистывание разделов свайпом включено"
          : "Перелистывание разделов свайпом выключено"
      );
    });

    document.getElementById("toggle-disc-spin-seek")?.addEventListener("click", () => {
      haptic();
      state.prefs.discSpinSeek = !state.prefs.discSpinSeek;
      savePrefs();
      renderSettingsTab();
      showToast(
        state.prefs.discSpinSeek
          ? `Перемотка вращением диска включена (${state.prefs.discSpinSecPerRev || 15} сек за оборот)`
          : "Перемотка вращением диска выключена (свободное вращение)"
      );
    });

    body.querySelectorAll("#disc-spin-sec-options button[data-spin-sec]").forEach((b) => {
      b.addEventListener("click", () => {
        haptic();
        const sec = parseInt(b.dataset.spinSec, 10) || 15;
        state.prefs.discSpinSecPerRev = sec;
        if (!state.prefs.discSpinSeek) {
          state.prefs.discSpinSeek = true;
        }
        savePrefs();
        renderSettingsTab();
        showToast(`Вращение диска: ${sec} сек за 1 полный оборот`);
      });
    });

    body.querySelectorAll("#widget-preview-size-tabs button[data-wsize]").forEach((b) => {
      b.addEventListener("click", () => {
        haptic();
        state.prefs.widgetPreviewSize = b.dataset.wsize;
        savePrefs();
        renderSettingsTab();
      });
    });

    document.getElementById("slider-widget-opacity")?.addEventListener("input", (e) => {
      const val = Math.max(20, Math.min(100, parseInt(e.target.value, 10) || 88));
      state.prefs.widgetOpacity = val;
      const lbl = document.getElementById("widget-opacity-label");
      if (lbl) lbl.textContent = `${val}%`;
      const bgLayer = document.getElementById("hs-widget-bg-layer");
      if (bgLayer) bgLayer.style.opacity = (val / 100).toFixed(2);
      savePrefs();
      window.SonoraThemeManager.apply(state.prefs);
    });

    body.querySelectorAll("#hs-widget-live-mock [data-wact]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        haptic();
        const act = btn.dataset.wact;
        if (act === "toggle") engine.togglePlay();
        else if (act === "prev") engine.prev();
        else if (act === "next") engine.next();
        else if (act === "rew") engine.skipSeconds(-(state.prefs.skipStepSec || 15));
        else if (act === "ff") engine.skipSeconds(state.prefs.skipStepSec || 15);
        else if (act === "shuffle") toggleShuffleQueue();
        else if (act === "repeat") cycleRepeatMode();
        else if (act === "fav") {
          const cur = engine.getSnapshot().track || getAllTracks()[0];
          if (cur) toggleFavorite(cur.id);
        }
        setTimeout(() => {
          if (state.activeTab === "settings" && state.settingsSubTab === "appearance") {
            renderSettingsTab();
          }
        }, 60);
      });
    });

    document.getElementById("btn-pin-home-widget")?.addEventListener("click", () => {
      haptic();
      if (window.SonoraAndroid && window.SonoraAndroid.requestPinWidget) {
        const res = window.SonoraAndroid.requestPinWidget();
        if (res === "pinned_dialog") {
          showToast("📌 Подтвердите добавление виджета Sonora в системном окне");
        } else {
          showToast("Зажмите пустое место на рабочем столе → Виджеты → Sonora");
        }
      } else {
        showToast("На телефоне Android: откроется системное добавление виджета Sonora (3×1 – 4×2)");
      }
    });
  }

  function renderAudioPlayerSettings(body) {
    const step = state.prefs.skipStepSec || 15;
    const snap = engine.getSnapshot();
    const freqs = ["31", "63", "125", "250", "500", "1k", "2k", "4k", "8k", "16k"];
    const rustTelem = engine.getRustTelemetry ? engine.getRustTelemetry() : { totalBytes: 20480 };
    const rustKb = Math.max(18, Math.round((rustTelem.totalBytes || 20480) / 1024));
    const eqPresetBtns = Object.entries(window.SONORA_EQ_PRESETS)
      .map(
        ([key, p]) =>
          `<button class="lib-chip ${
            state.prefs.eqPreset === key ? "active" : ""
          }" data-eq-preset="${key}">${escapeHtml(p.name)}</button>`
      )
      .join("");

    const speeds = [0.5, 0.75, 0.9, 1.0, 1.15, 1.25, 1.5, 2.0];
    const sleepOptions = [
      { min: 0, end: false, label: "Выкл" },
      { min: 15, end: false, label: "15 мин" },
      { min: 30, end: false, label: "30 мин" },
      { min: 45, end: false, label: "45 мин" },
      { min: 60, end: false, label: "60 мин" },
      { min: 0, end: true, label: "Конец трека" }
    ];

    const abStatusText =
      snap.abEndMs > snap.abStartMs && snap.abStartMs >= 0
        ? `Активен: ${formatTime(snap.abStartMs)} → ${formatTime(snap.abEndMs)}`
        : snap.abStartMs >= 0
        ? `Точка A: ${formatTime(snap.abStartMs)} (нажмите для точки B)`
        : "Не задан";

    const outInfo = getAudioOutputInfo();
    const outBoxClass =
      outInfo.activeType === "bluetooth"
        ? "is-bluetooth"
        : outInfo.activeType === "wired"
        ? "is-wired"
        : "is-speaker";
    const outIcon =
      outInfo.activeType === "bluetooth"
        ? "🎧"
        : outInfo.activeType === "wired"
        ? "🔌"
        : "🔊";
    const wiredValText = outInfo.wiredConnected
      ? outInfo.wiredName || "Проводная гарнитура (3.5 мм)"
      : "Не подключены";
    const btValText = outInfo.bluetoothConnected
      ? outInfo.bluetoothName || "Bluetooth-наушники"
      : outInfo.btEnabled === false
      ? "Выключен"
      : "Не подключены";

    body.innerHTML = `
      <div class="settings-card highlight-border" id="settings-headphones-card">
        <div class="bb-head">
          <span class="settings-card-title" style="margin:0;">🎧 Наушники и Bluetooth-аудио</span>
          <span class="muted-badge">${escapeHtml(outInfo.activeKindLabel || "Активный вывод звука")}</span>
        </div>

        <div class="headphones-status-box ${outBoxClass}">
          <div class="hp-route-icon" aria-hidden="true">${outIcon}</div>
          <div class="hp-route-meta">
            <div class="hp-route-name">${escapeHtml(outInfo.activeName || "Динамик телефона")}</div>
            <div class="hp-route-sub">Активный вывод звука</div>
          </div>
        </div>

        <div class="hp-chips-row">
          <div class="hp-chip is-wired ${outInfo.wiredConnected ? "is-connected" : ""}">
            <span class="hp-chip-label">Проводные (3.5 мм / USB-C)</span>
            <span class="hp-chip-val">${escapeHtml(wiredValText)}</span>
          </div>
          <div class="hp-chip is-bt ${outInfo.bluetoothConnected ? "is-connected" : ""}">
            <span class="hp-chip-label">Беспроводные (Bluetooth)</span>
            <span class="hp-chip-val">${escapeHtml(btValText)}</span>
          </div>
        </div>

        ${
          window.SonoraAndroid && outInfo.btNeedsRuntimePerm
            ? `<button class="pill-btn accent" id="btn-hp-grant-bt" style="width:100%;justify-content:center;margin-top:10px;">
                Разрешить показ точного имени Bluetooth-наушников
              </button>`
            : ""
        }

        <div class="hp-actions-grid">
          <button class="pill-btn accent" id="btn-hp-output-switcher" type="button">🔈 Устройство вывода</button>
          <button class="pill-btn" id="btn-hp-open-bt" type="button">ᛒ Bluetooth-пары</button>
        </div>

        ${
          window.SonoraAndroid
            ? `<button class="pill-btn" id="btn-hp-app-perms" type="button" style="width:100%;justify-content:center;margin-top:8px;font-size:12px;">
                ⚙️ Разрешения и автозапуск Sonora (Xiaomi / HyperOS)
              </button>`
            : ""
        }

        <div class="hp-signal-monitor ${
          outInfo.lastSignalLabel ? "has-signal" : ""
        }" id="hp-signal-monitor">
          <div class="hp-sig-left">
            <span class="hp-sig-title">Отклик кнопок наушников и кейса</span>
            <span class="hp-sig-val" id="hp-sig-val">${escapeHtml(
              outInfo.lastSignalLabel
                ? `${outInfo.lastSignalLabel}${
                    outInfo.lastSignalSource ? ` • ${outInfo.lastSignalSource}` : ""
                  }`
                : "Нажмите сенсор наушника или кнопку на кейсе для проверки"
            )}</span>
          </div>
          <span class="hp-sig-badge" id="hp-sig-badge">${escapeHtml(
            outInfo.lastSignalTime
              ? `${outInfo.lastSignalTime}${
                  outInfo.signalCount ? ` (#${outInfo.signalCount})` : ""
                }`
              : "Ожидание"
          )}</span>
        </div>

        <div class="toggle-row mt-14">
          <div>
            <div class="toggle-title">Автопауза при отключении наушников</div>
            <div class="toggle-sub">Ставить на паузу при выдёргивании штекера или разрыве Bluetooth, чтобы звук не шёл в динамик</div>
          </div>
          <button class="switch-btn ${
            state.prefs.headphoneAutoPause !== false ? "on" : ""
          }" id="toggle-hp-auto-pause" type="button"><span></span></button>
        </div>

        <div class="toggle-row mt-14">
          <div>
            <div class="toggle-title">Автозапуск при подключении наушников</div>
            <div class="toggle-sub">Плавно продолжать трек при подключении проводных или беспроводных наушников</div>
          </div>
          <button class="switch-btn ${
            state.prefs.headphoneAutoResume ? "on" : ""
          }" id="toggle-hp-auto-resume" type="button"><span></span></button>
        </div>

        <div class="toggle-row mt-14">
          <div>
            <div class="toggle-title">Кнопки и сенсоры гарнитуры</div>
            <div class="toggle-sub">Управление с проводного пульта и сенсоров Bluetooth-наушников даже на заблокированном экране</div>
          </div>
          <button class="switch-btn ${
            state.prefs.headphoneButtonsEnabled !== false ? "on" : ""
          }" id="toggle-hp-buttons" type="button"><span></span></button>
        </div>

        <div class="toggle-row mt-14 ${
          state.prefs.headphoneButtonsEnabled !== false ? "" : "dimmed"
        }">
          <div>
            <div class="toggle-title">Жесты 2× / 3× / 4× нажатия на гарнитуре</div>
            <div class="toggle-sub">1× Пауза/Пуск • 2× Следующий • 3× Предыдущий • 4× Перемотка +${step}с</div>
          </div>
          <button class="switch-btn ${
            state.prefs.headphoneMultiClick !== false ? "on" : ""
          }" id="toggle-hp-multiclick" type="button"><span></span></button>
        </div>
      </div>

      <div class="settings-card highlight-border">
        <div class="bb-head">
          <span class="settings-card-title" style="margin:0;">🕊 Переход тишины между треками</span>
          <strong id="gap-live-lbl">${
            (typeof state.prefs.trackGapSec === "number" ? state.prefs.trackGapSec : 1.5) > 0
              ? `${(typeof state.prefs.trackGapSec === "number" ? state.prefs.trackGapSec : 1.5)} сек`
              : "Выкл"
          }</strong>
        </div>
        <div class="toggle-sub" style="margin-top:4px;margin-bottom:10px;">
          Небольшая пауза тишины после завершения трека, чтобы следующая композиция не начиналась резко
        </div>
        <div class="speed-presets-grid" id="track-gap-options">
          ${[
            { s: 0, lbl: "Выкл" },
            { s: 0.5, lbl: "0.5 с" },
            { s: 1.0, lbl: "1.0 с" },
            { s: 1.5, lbl: "1.5 с" },
            { s: 2.0, lbl: "2.0 с" },
            { s: 3.0, lbl: "3.0 с" }
          ]
            .map((opt) => {
              const curGap =
                typeof state.prefs.trackGapSec === "number"
                  ? state.prefs.trackGapSec
                  : 1.5;
              return `<button class="pill-btn ${
                Math.abs(curGap - opt.s) < 0.05 ? "accent" : ""
              }" data-gap-sec="${opt.s}">${opt.lbl}</button>`;
            })
            .join("")}
        </div>
      </div>

      <div class="settings-card">
        <div class="toggle-row">
          <div>
            <div class="toggle-title">Кнопки перемотки на ${step} секунд</div>
            <div class="toggle-sub">Отображать кнопки «-${step}с» и «+${step}с» на экране плеера</div>
          </div>
          <button class="switch-btn ${
            state.prefs.showSkip15 ? "on" : ""
          }" id="toggle-skip-15"><span></span></button>
        </div>

        <div class="settings-card-title mt-14">Шаг быстрой перемотки</div>
        <div class="segmented-options" id="skip-step-options">
          ${[5, 10, 15, 30]
            .map(
              (s) =>
                `<button class="${step === s ? "active" : ""}" data-step="${s}">${s} сек</button>`
            )
            .join("")}
        </div>

        <div class="toggle-row mt-14">
          <div>
            <div class="toggle-title">💿 Перемотка вращением Винила и CD</div>
            <div class="toggle-sub">Крутите диск на экране плеера для плавной перемотки вперёд и назад</div>
          </div>
          <button class="switch-btn ${
            state.prefs.discSpinSeek ? "on" : ""
          }" id="audio-toggle-disc-spin-seek"><span></span></button>
        </div>

        <div class="${state.prefs.discSpinSeek ? "" : "dimmed"}" style="margin-top:10px;">
          <div class="settings-card-title" style="font-size:12px;margin-bottom:6px;">Время за 1 оборот диска (360°)</div>
          <div class="segmented-options" id="audio-disc-spin-sec-options">
            ${[5, 10, 15, 30]
              .map(
                (s) =>
                  `<button class="${
                    (state.prefs.discSpinSecPerRev || 15) === s ? "active" : ""
                  }" data-spin-sec="${s}">${s} сек</button>`
              )
              .join("")}
          </div>
        </div>
      </div>

      <div class="settings-card">
        <div class="rust-telemetry-banner">
          <div>
            <strong>🦀 Движок Rust Studio DSP v2.0</strong>
            <div style="color:var(--text-muted); margin-top:2px;">
              64-битный Biquad EQ • 1024-pt FFT без разрешений • 64 КБ потоковая запись обложек
            </div>
          </div>
          <span class="rust-telemetry-badge">ОЗУ ядра: ~${rustKb} КБ</span>
        </div>

        <div class="toggle-row mb-10">
          <div>
            <div class="settings-card-title" style="margin:0;">🎚 10-полосный Студийный Эквалайзер и DSP</div>
            <div class="toggle-sub">Параметрический эквалайзер, предусилитель, стерео-сцена и лимитер</div>
          </div>
          <button class="switch-btn ${
            state.prefs.eqEnabled ? "on" : ""
          }" id="settings-eq-toggle"><span></span></button>
        </div>
        <div class="chips-scroll mb-10">${eqPresetBtns}</div>
        <div class="eq-sliders-wrap ${state.prefs.eqEnabled ? "" : "dimmed"}">
          ${freqs
            .map(
              (lbl, idx) => `
            <div class="eq-band-col">
              <span class="eq-db-val" id="eq-val-${idx}">${formatDb(
                state.prefs.eqBands[idx] || 0
              )}</span>
              <input type="range" min="-100" max="100" value="${
                state.prefs.eqBands[idx] || 0
              }" class="eq-vertical-slider" data-band="${idx}" />
              <span class="eq-freq-lbl">${lbl}</span>
            </div>
          `
            )
            .join("")}
        </div>

        <div class="bass-boost-row ${state.prefs.eqEnabled ? "" : "dimmed"}" style="margin-bottom:10px;">
          <div class="bb-head">
            <span>Предусилитель (Preamp Gain)</span>
            <strong id="preamp-val-lbl">${
              (state.prefs.preampDb || 0) > 0
                ? `+${(state.prefs.preampDb || 0).toFixed(1)}`
                : (state.prefs.preampDb || 0).toFixed(1)
            } дБ</strong>
          </div>
          <input type="range" min="-12" max="12" step="0.5" value="${
            state.prefs.preampDb || 0
          }" id="slider-preamp-db" class="full-range" />
        </div>

        <div class="bass-boost-row ${state.prefs.eqEnabled ? "" : "dimmed"}" style="margin-bottom:10px;">
          <div class="bb-head">
            <span>Суб-бас гармоники (Harmonic Sub-Bass)</span>
            <strong id="bb-val-lbl">${state.prefs.bassBoost || 0}%</strong>
          </div>
          <input type="range" min="0" max="100" value="${
            state.prefs.bassBoost || 0
          }" id="slider-bass-boost" class="full-range" />
        </div>

        <div class="bass-boost-row ${state.prefs.eqEnabled ? "" : "dimmed"}" style="margin-bottom:10px;">
          <div class="bb-head">
            <span>Стерео-сцена (M/S Stereo Width)</span>
            <strong id="stereo-width-lbl">${state.prefs.stereoWidth || 100}%</strong>
          </div>
          <input type="range" min="50" max="200" step="5" value="${
            state.prefs.stereoWidth || 100
          }" id="slider-stereo-width" class="full-range" />
        </div>

        <div class="bass-boost-row ${state.prefs.eqEnabled ? "" : "dimmed"}" style="margin-bottom:8px;">
          <div class="bb-head">
            <span>Кроссфид для наушников (Bauer Crossfeed)</span>
            <strong id="crossfeed-lbl">${state.prefs.crossfeed || 0}%</strong>
          </div>
          <input type="range" min="0" max="100" step="5" value="${
            state.prefs.crossfeed || 0
          }" id="slider-crossfeed" class="full-range" />
        </div>

        <div class="toggle-row" style="padding-top:8px;">
          <div>
            <div class="toggle-title">True-Peak Soft Limiter (Защита от хрипа)</div>
            <div class="toggle-sub">Мягкое насыщение Pade-tanh без клиппинга на высокой громкости</div>
          </div>
          <button class="switch-btn ${
            state.prefs.limiterEnabled !== false ? "on" : ""
          }" id="settings-limiter-toggle"><span></span></button>
        </div>
      </div>

      <div class="settings-card">
        <div class="bb-head">
          <span class="settings-card-title" style="margin:0;">⚡ Скорость воспроизведения</span>
          <strong id="spd-live-lbl">${snap.speed.toFixed(2)}x</strong>
        </div>
        <input type="range" min="0.5" max="2.0" step="0.05" value="${
          snap.speed
        }" id="slider-speed" class="full-range mb-10" />
        <div class="speed-presets-grid">
          ${speeds
            .map(
              (s) =>
                `<button class="pill-btn ${
                  Math.abs(snap.speed - s) < 0.02 ? "accent" : ""
                }" data-spd="${s}">${s}x</button>`
            )
            .join("")}
        </div>
      </div>

      <div class="settings-card">
        <div class="bb-head">
          <span class="settings-card-title" style="margin:0;">🌙 Таймер сна</span>
          <span class="toggle-sub">${
            snap.sleepRemainingSec > 0
              ? `Осталось ${formatTime(snap.sleepRemainingSec * 1000)}`
              : snap.stopAtTrackEnd
              ? "Стоп в конце трека"
              : "Выключен"
          }</span>
        </div>
        <div class="sleep-pills-grid mt-10">
          ${sleepOptions
            .map(
              (o) =>
                `<button class="pill-btn" data-sleep-min="${o.min}" data-sleep-end="${o.end}">${o.label}</button>`
            )
            .join("")}
        </div>

        <div class="toggle-row mt-14">
          <div>
            <div class="toggle-title">Повтор отрезка A–B</div>
            <div class="toggle-sub">${abStatusText}</div>
          </div>
          <button class="pill-btn accent" id="btn-settings-ab">
            ${
              snap.abStartMs < 0
                ? "Точка A"
                : snap.abEndMs < 0
                ? "Точка B"
                : "Сбросить"
            }
          </button>
        </div>
      </div>

      <div class="settings-card">
        <div class="toggle-row">
          <div>
            <div class="toggle-title">Умная кнопка «Предыдущий трек»</div>
            <div class="toggle-sub">Если прошло > 3.5 сек — перемотка в начало трека</div>
          </div>
          <button class="switch-btn ${
            state.prefs.smartPrev ? "on" : ""
          }" id="toggle-smart-prev"><span></span></button>
        </div>

        <div class="toggle-row mt-14">
          <div>
            <div class="toggle-title">Показывать оставшееся время (-00:42)</div>
            <div class="toggle-sub">Вместо общей длительности справа от ползунка</div>
          </div>
          <button class="switch-btn ${
            state.prefs.showRemainingTime ? "on" : ""
          }" id="toggle-rem-time"><span></span></button>
        </div>

        <div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:14px;">
          <button class="pill-btn accent" id="btn-dedup-manual">Очистить дубликаты</button>
          ${
            state.deletedKeys.size > 0
              ? `<button class="pill-btn" id="btn-restore-deleted">Вернуть скрытые (${state.deletedKeys.size})</button>`
              : ""
          }
          <button class="pill-btn" id="btn-reset-prefs">Сбросить оформление</button>
          ${
            window.SonoraAndroid
              ? `<button class="pill-btn danger" id="btn-exit-app">✕ Выключить приложение</button>`
              : ""
          }
        </div>
      </div>
    `;

    document.getElementById("btn-hp-output-switcher")?.addEventListener("click", () => {
      haptic();
      if (window.SonoraAndroid && window.SonoraAndroid.openSystemAudioOutputSwitcher) {
        window.SonoraAndroid.openSystemAudioOutputSwitcher();
      } else {
        showToast("В Android APK откроется системная шторка выбора динамика / наушников / Bluetooth");
      }
    });

    document.getElementById("btn-hp-open-bt")?.addEventListener("click", () => {
      haptic();
      if (window.SonoraAndroid && window.SonoraAndroid.openBluetoothSettings) {
        window.SonoraAndroid.openBluetoothSettings();
      } else {
        showToast("В Android APK откроются системные настройки Bluetooth-устройств");
      }
    });

    document.getElementById("btn-hp-grant-bt")?.addEventListener("click", () => {
      haptic();
      if (window.SonoraAndroid && window.SonoraAndroid.requestBluetoothConnectPermission) {
        window.SonoraAndroid.requestBluetoothConnectPermission();
      }
    });

    document.getElementById("btn-hp-app-perms")?.addEventListener("click", () => {
      haptic();
      if (window.SonoraAndroid && window.SonoraAndroid.openAppSystemSettings) {
        window.SonoraAndroid.openAppSystemSettings();
      }
    });

    document.getElementById("toggle-hp-auto-pause")?.addEventListener("click", () => {
      haptic();
      state.prefs.headphoneAutoPause = !(state.prefs.headphoneAutoPause !== false);
      savePrefs();
      syncHeadphonePrefsToEngine();
      renderSettingsTab();
    });

    document.getElementById("toggle-hp-auto-resume")?.addEventListener("click", () => {
      haptic();
      state.prefs.headphoneAutoResume = !state.prefs.headphoneAutoResume;
      savePrefs();
      syncHeadphonePrefsToEngine();
      renderSettingsTab();
    });

    document.getElementById("toggle-hp-buttons")?.addEventListener("click", () => {
      haptic();
      state.prefs.headphoneButtonsEnabled = !(state.prefs.headphoneButtonsEnabled !== false);
      savePrefs();
      syncHeadphonePrefsToEngine();
      renderSettingsTab();
    });

    document.getElementById("toggle-hp-multiclick")?.addEventListener("click", () => {
      haptic();
      state.prefs.headphoneMultiClick = !(state.prefs.headphoneMultiClick !== false);
      if (state.prefs.headphoneMultiClick && state.prefs.headphoneButtonsEnabled === false) {
        state.prefs.headphoneButtonsEnabled = true;
      }
      savePrefs();
      syncHeadphonePrefsToEngine();
      renderSettingsTab();
    });

    document.querySelectorAll("#track-gap-options [data-gap-sec]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        const sec = parseFloat(btn.dataset.gapSec);
        state.prefs.trackGapSec = isNaN(sec) ? 1.5 : sec;
        engine.setTrackGapMs(Math.round(state.prefs.trackGapSec * 1000));
        savePrefs();
        renderSettingsTab();
        showToast(
          state.prefs.trackGapSec > 0
            ? `Переход тишины между треками: ${state.prefs.trackGapSec} сек`
            : "Переход тишины между треками выключен"
        );
      });
    });

    document.getElementById("toggle-skip-15")?.addEventListener("click", () => {
      haptic();
      state.prefs.showSkip15 = !state.prefs.showSkip15;
      savePrefs();
      renderPlayerControls();
      renderSettingsTab();
    });

    body.querySelectorAll("#skip-step-options button").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        const sec = parseInt(btn.dataset.step, 10);
        state.prefs.skipStepSec = sec;
        savePrefs();
        engine.setSkipStepSec(sec);
        renderPlayerControls();
        renderSettingsTab();
      });
    });

    document
      .getElementById("audio-toggle-disc-spin-seek")
      ?.addEventListener("click", () => {
        haptic();
        state.prefs.discSpinSeek = !state.prefs.discSpinSeek;
        savePrefs();
        renderSettingsTab();
        showToast(
          state.prefs.discSpinSeek
            ? `Перемотка вращением диска включена (${state.prefs.discSpinSecPerRev || 15} сек за оборот)`
            : "Перемотка вращением диска выключена (свободное вращение)"
        );
      });

    body
      .querySelectorAll("#audio-disc-spin-sec-options button[data-spin-sec]")
      .forEach((btn) => {
        btn.addEventListener("click", () => {
          haptic();
          const sec = parseInt(btn.dataset.spinSec, 10) || 15;
          state.prefs.discSpinSecPerRev = sec;
          if (!state.prefs.discSpinSeek) {
            state.prefs.discSpinSeek = true;
          }
          savePrefs();
          renderSettingsTab();
          showToast(`Вращение диска: ${sec} сек за 1 полный оборот`);
        });
      });

    document.getElementById("settings-eq-toggle")?.addEventListener("click", () => {
      haptic();
      state.prefs.eqEnabled = !state.prefs.eqEnabled;
      savePrefs();
      syncStudioDspToEngine();
      renderSettingsTab();
    });

    document.getElementById("settings-limiter-toggle")?.addEventListener("click", () => {
      haptic();
      state.prefs.limiterEnabled = state.prefs.limiterEnabled === false;
      savePrefs();
      syncStudioDspToEngine();
      renderSettingsTab();
    });

    body.querySelectorAll("[data-eq-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        const key = btn.dataset.eqPreset;
        const p = window.SONORA_EQ_PRESETS[key];
        if (!p) return;
        state.prefs.eqEnabled = true;
        state.prefs.eqPreset = key;
        state.prefs.eqBands = p.bands.slice();
        state.prefs.bassBoost = p.bass;
        if (typeof p.preampDb === "number") state.prefs.preampDb = p.preampDb;
        if (typeof p.stereoWidth === "number") state.prefs.stereoWidth = p.stereoWidth;
        if (typeof p.crossfeed === "number") state.prefs.crossfeed = p.crossfeed;
        savePrefs();
        syncStudioDspToEngine();
        renderSettingsTab();
      });
    });

    body.querySelectorAll(".eq-vertical-slider").forEach((sl) => {
      sl.addEventListener("input", (e) => {
        const idx = parseInt(sl.dataset.band, 10);
        const val = parseInt(e.target.value, 10);
        state.prefs.eqEnabled = true;
        state.prefs.eqPreset = "custom";
        state.prefs.eqBands[idx] = val;
        const lbl = document.getElementById(`eq-val-${idx}`);
        if (lbl) lbl.textContent = formatDb(val);
        savePrefs();
        syncStudioDspToEngine();
      });
    });

    document.getElementById("slider-preamp-db")?.addEventListener("input", (e) => {
      const val = parseFloat(e.target.value) || 0;
      state.prefs.eqEnabled = true;
      state.prefs.preampDb = val;
      const lbl = document.getElementById("preamp-val-lbl");
      if (lbl) lbl.textContent = `${val > 0 ? `+${val.toFixed(1)}` : val.toFixed(1)} дБ`;
      savePrefs();
      syncStudioDspToEngine();
    });

    document.getElementById("slider-bass-boost")?.addEventListener("input", (e) => {
      const val = parseInt(e.target.value, 10) || 0;
      state.prefs.eqEnabled = true;
      state.prefs.bassBoost = val;
      const lbl = document.getElementById("bb-val-lbl");
      if (lbl) lbl.textContent = `${val}%`;
      savePrefs();
      syncStudioDspToEngine();
    });

    document.getElementById("slider-stereo-width")?.addEventListener("input", (e) => {
      const val = parseInt(e.target.value, 10) || 100;
      state.prefs.eqEnabled = true;
      state.prefs.stereoWidth = val;
      const lbl = document.getElementById("stereo-width-lbl");
      if (lbl) lbl.textContent = `${val}%`;
      savePrefs();
      syncStudioDspToEngine();
    });

    document.getElementById("slider-crossfeed")?.addEventListener("input", (e) => {
      const val = parseInt(e.target.value, 10) || 0;
      state.prefs.eqEnabled = true;
      state.prefs.crossfeed = val;
      const lbl = document.getElementById("crossfeed-lbl");
      if (lbl) lbl.textContent = `${val}%`;
      savePrefs();
      syncStudioDspToEngine();
    });

    document.getElementById("slider-speed")?.addEventListener("input", (e) => {
      const v = parseFloat(e.target.value);
      engine.setSpeed(v);
      const lbl = document.getElementById("spd-live-lbl");
      if (lbl) lbl.textContent = `${v.toFixed(2)}x`;
    });
    body.querySelectorAll("[data-spd]").forEach((b) => {
      b.addEventListener("click", () => {
        haptic();
        engine.setSpeed(parseFloat(b.dataset.spd));
        renderSettingsTab();
      });
    });

    body.querySelectorAll("[data-sleep-min]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        const min = parseInt(btn.dataset.sleepMin, 10);
        const end = btn.dataset.sleepEnd === "true";
        engine.setSleepTimer(min, end);
        renderPlayerControls();
        renderSettingsTab();
        showToast(
          end
            ? "Остановка после текущего трека"
            : min > 0
            ? `Таймер сна: ${min} мин`
            : "Таймер сна выключен"
        );
      });
    });

    document.getElementById("btn-settings-ab")?.addEventListener("click", () => {
      haptic();
      const s = engine.getSnapshot();
      if (s.abStartMs < 0) {
        engine.setAbLoop(s.positionMs, -1);
      } else if (s.abEndMs < 0) {
        if (s.positionMs > s.abStartMs + 500) {
          engine.setAbLoop(s.abStartMs, s.positionMs);
        } else {
          showToast("Точка B должна быть позже точки A");
        }
      } else {
        engine.setAbLoop(-1, -1);
      }
      renderPlayerControls();
      renderSettingsTab();
    });

    document.getElementById("toggle-smart-prev")?.addEventListener("click", () => {
      haptic();
      state.prefs.smartPrev = !state.prefs.smartPrev;
      savePrefs();
      engine.setRestartOnPrev(state.prefs.smartPrev);
      renderSettingsTab();
    });

    document.getElementById("toggle-rem-time")?.addEventListener("click", () => {
      haptic();
      state.prefs.showRemainingTime = !state.prefs.showRemainingTime;
      savePrefs();
      renderPlayerControls();
      renderSettingsTab();
    });

    document.getElementById("btn-dedup-manual")?.addEventListener("click", () => {
      haptic();
      const removed = cleanExistingDuplicatesOnStartup();
      renderAll();
      showToast(
        removed > 0
          ? `Удалено дубликатов: ${removed}`
          : "Дубликатов в медиатеке не обнаружено"
      );
    });

    document.getElementById("btn-restore-deleted")?.addEventListener("click", () => {
      state.deletedKeys.clear();
      saveDeletedKeys();
      renderAll();
      showToast("Скрытые треки восстановлены");
    });

    document.getElementById("btn-reset-prefs")?.addEventListener("click", () => {
      const keepLang = state.prefs.language === "en" ? "en" : "ru";
      state.prefs = Object.assign({}, DEFAULT_PREFS, { language: keepLang });
      savePrefs();
      window.SonoraThemeManager.apply(state.prefs);
      engine.setExtendedVolume(100);
      engine.setEqualizer(false, [0, 0, 0, 0, 0], 0);
      renderedTrackKey = "";
      renderAll();
      showToast("Настройки сброшены по умолчанию");
    });

    document.getElementById("btn-exit-app")?.addEventListener("click", () => {
      if (window.SonoraAndroid && window.SonoraAndroid.exitApp) {
        window.SonoraAndroid.exitApp();
      }
    });
  }

  function renderChangelogSettings(body) {
    const platformLabel = window.SonoraAndroid
      ? "Android Native APK"
      : "Интерактивное Web-превью APK";

    const filterBtns = [
      { id: "all", label: "Все" },
      { id: "new", label: "Новое" },
      { id: "design", label: "Дизайн" },
      { id: "audio", label: "Звук" },
      { id: "improved", label: "Улучшено" },
      { id: "fixed", label: "Исправлено" }
    ]
      .map(
        (f) =>
          `<button class="lib-chip ${
            state.changelogFilter === f.id ? "active" : ""
          }" data-cl-filter="${f.id}">${f.label}</button>`
      )
      .join("");

    const isEn = state.prefs.language === "en";
    const filteredReleases = window.SONORA_CHANGELOG.map((rel) => {
      const items = rel.changes.filter(
        (c) => state.changelogFilter === "all" || c.type === state.changelogFilter
      );
      return items.length > 0 ? { rel, items } : null;
    }).filter(Boolean);

    const visibleEntries = state.showChangelogArchive
      ? filteredReleases
      : filteredReleases.slice(0, 4);
    const hiddenArchiveCount = Math.max(0, filteredReleases.length - visibleEntries.length);

    const releasesHtml = visibleEntries
      .map(({ rel, items }) => {
        const relTitle = isEn && rel.titleEn ? rel.titleEn : rel.title;
        const relSummary = isEn && rel.summaryEn ? rel.summaryEn : rel.summary;
        return `
        <div class="changelog-card ${rel.tagType === "current" ? "current-ver" : ""}">
          <div class="cl-header">
            <div class="cl-ver-row">
              <span class="cl-ver">v${escapeHtml(rel.version)}</span>
              <span class="cl-tag tag-${rel.tagType}">${escapeHtml(rel.tag)}</span>
            </div>
            <span class="cl-date">${escapeHtml(rel.date)}</span>
          </div>
          <div class="cl-title">${escapeHtml(relTitle)}</div>
          <div class="cl-summary">${escapeHtml(relSummary)}</div>
          <ul class="cl-list">
            ${items
              .map(
                (item) => `
              <li>
                <span class="cl-badge badge-${item.type}">${escapeHtml(
                  isEn && item.labelEn ? item.labelEn : item.label
                )}</span>
                <span class="cl-text">${escapeHtml(
                  isEn && item.textEn ? item.textEn : item.text
                )}</span>
              </li>
            `
              )
              .join("")}
          </ul>
        </div>
      `;
      })
      .join("");

    const archiveToggleHtml =
      filteredReleases.length > 4
        ? `<button type="button" class="secondary-wide-btn mt-8" id="btn-toggle-cl-archive">${
            state.showChangelogArchive
              ? isEn
                ? "Collapse older release archive"
                : "Свернуть архив прошлых версий"
              : isEn
              ? `Show older release archive (${hiddenArchiveCount}, RU)`
              : `Показать архив прошлых версий (${hiddenArchiveCount})`
          }</button>`
        : "";

    const ideasHtml = state.ideas
      .map(
        (idea, idx) => `
        <div class="idea-item">
          <span>• ${escapeHtml(idea)}</span>
          <button class="icon-btn" data-del-idea="${idx}" title="Удалить">✕</button>
        </div>
      `
      )
      .join("");

    const otaCardHtml = buildOtaUpdateCardHtml();

    body.innerHTML = `
      <div class="version-hero-card">
        <div class="vh-left">
          <img src="${escapeHtml(getActiveAppLogoSrc())}" alt="Sonora" class="vh-logo" />
          <div>
            <div class="vh-name">Sonora Player</div>
            <div class="vh-meta">Версия ${window.SONORA_APP_VERSION} (сборка #${
      window.SONORA_REAL_BUILD_COUNT ||
      (Array.isArray(window.SONORA_CHANGELOG) ? window.SONORA_CHANGELOG.length : 64)
    }) • ${platformLabel}</div>
          </div>
        </div>
        <span class="vh-pill">ОФЛАЙН</span>
      </div>

      ${otaCardHtml}

      <div class="chips-scroll mb-10">${filterBtns}</div>
      ${releasesHtml}
      ${archiveToggleHtml}

      <div class="settings-card mt-14">
        <div class="settings-card-title">Банк идей для следующих версий (v1.3.0+)</div>
        <div class="settings-card-desc">Записывайте свои идеи прямо здесь</div>
        <div class="idea-input-row">
          <input type="text" id="input-new-idea" placeholder="Например: обрезка рингтона..." />
          <button class="pill-btn accent" id="btn-add-idea">+</button>
        </div>
        <div class="ideas-list">${ideasHtml}</div>
      </div>
    `;

    body.querySelectorAll("[data-cl-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        state.changelogFilter = btn.dataset.clFilter;
        renderSettingsTab();
      });
    });

    document.getElementById("btn-toggle-cl-archive")?.addEventListener("click", () => {
      haptic();
      state.showChangelogArchive = !state.showChangelogArchive;
      renderSettingsTab();
    });

    bindOtaUpdateCardEvents();

    const addIdea = () => {
      const inp = document.getElementById("input-new-idea");
      if (!inp || !inp.value.trim()) return;
      state.ideas.unshift(inp.value.trim());
      saveIdeas();
      renderSettingsTab();
      showToast("Идея сохранена!");
    };
    document.getElementById("btn-add-idea")?.addEventListener("click", addIdea);
    document.getElementById("input-new-idea")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") addIdea();
    });
    body.querySelectorAll("[data-del-idea]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.ideas.splice(parseInt(btn.dataset.delIdea, 10), 1);
        saveIdeas();
        renderSettingsTab();
      });
    });
  }

  // ==================== CENTERED MODAL WINDOWS ====================

  function openTrackModal(trackId, fromPlayer = false) {
    state.trackMenuFromPlayer = !!fromPlayer;
    state.contextTrackIds = trackId ? [trackId] : [];
    openModal("trackMenu");
  }

  function openModal(type) {
    haptic();
    state.activeModal = type;
    const overlay = document.getElementById("center-modal-overlay");
    const card = document.getElementById("center-modal-card");
    if (!overlay || !card) return;
    overlay.classList.add("open");
    renderModalContent(card, type);
    if (window.SonoraI18n && window.SonoraI18n.getLanguage() === "en") {
      window.SonoraI18n.applyDom(card);
    }
  }

  function getFoldersDataList() {
    const allTracks = getAllTracks();
    const map = new Map();
    for (const t of allTracks) {
      const fName = t.folder || "Музыка";
      if (!map.has(fName)) map.set(fName, []);
      map.get(fName).push(t);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0], "ru", { sensitivity: "base" }))
      .map(([name, rawTracks]) => {
        const sorted = sortTracksArray(rawTracks, state.sortField, state.sortDir);
        const totalDurMs = sorted.reduce((s, x) => s + (x.durationMs || 0), 0);
        const sampleTrack = sorted.find((x) => x.artUrl) || sorted[0];
        return {
          name,
          tracks: sorted,
          trackIds: sorted.map((x) => x.id),
          totalDurMs,
          sampleTrack
        };
      });
  }

  function closeModal() {
    closeCoverZoomLightbox();
    state.activeModal = null;
    state.pendingEditCoverUrl = undefined;
    state.pendingEditRawCoverUrl = undefined;
    state.pendingEditDraft = null;
    state.onlineCoverPicker = {
      open: false,
      query: "",
      loading: false,
      error: "",
      items: [],
      selectedId: "",
      autoSearchedKey: ""
    };
    state.contextGroupLabel = "";
    state.trackMenuFromPlayer = false;
    document.getElementById("center-modal-overlay")?.classList.remove("open");
  }

  function renderModalContent(card, type) {
    if (type === "saveCustomPreset") {
      const en = isAppEnglish();
      const cfg = window.SonoraThemeManager.normalizeCustomThemeConfig(
        state.prefs.customTheme
      );
      const hasCurWp = !!cfg.wallpaper;
      let includeWp = hasCurWp;
      const nextIdx = ((state.customThemePresets && state.customThemePresets.length) || 0) + 1;
      const defName = en ? `Preset #${nextIdx}` : `Мой пресет #${nextIdx}`;

      const buildPreviewHtml = (withWp) => {
        const simCfg = Object.assign({}, cfg, { wallpaper: withWp ? cfg.wallpaper : "" });
        const dispWp = withWp
          ? window.SonoraThemeManager.resolveWallpaperRef(cfg.wallpaper)
          : "";
        const built = window.SonoraThemeManager.buildCustomThemeObject(
          { customTheme: simCfg },
          dispWp
        );
        const veil = built.isLight
          ? "linear-gradient(90deg, rgba(255,255,255,0.42), rgba(246,248,255,0.36))"
          : "linear-gradient(90deg, rgba(6,8,20,0.34), rgba(18,14,40,0.28))";
        const bgCss = dispWp
          ? `background: ${veil}, url('${escapeHtml(dispWp)}') center 48% / cover no-repeat`
          : `background: ${built.bg}`;
        const dots = simCfg.colors
          .slice(0, simCfg.colorCount)
          .map((c) => `<span class="tp-dot" style="background:${c}"></span>`)
          .join("");
        const wpBadge = dispWp
          ? `<span class="theme-wp-badge">${en ? "Art" : "Фон"}</span>`
          : `<span class="theme-wp-badge">${en ? "Colors" : "Цвета"}</span>`;
        return `
          <div class="theme-preview" style="${bgCss}; border-color:${built.border}; height:44px;">
            ${dots}
            <span class="tp-bar" style="background:${built.bgCard}"></span>
            ${wpBadge}
          </div>
        `;
      };

      card.innerHTML = `
        <div class="modal-title-row" style="align-items:center;">
          <span class="modal-heading">${en ? "Save Custom Preset" : "Сохранить свой пресет"}</span>
          <button id="modal-close-btn" class="modal-close-x" title="${en ? "Close" : "Закрыть"}">✕</button>
        </div>
        <div class="modal-scroll-inner" style="display:flex;flex-direction:column;gap:12px;">
          <div id="ct-modal-preset-prev">${buildPreviewHtml(includeWp)}</div>

          ${
            hasCurWp
              ? `
                <div>
                  <div style="font-size:11.5px;font-weight:700;color:var(--text-muted);margin-bottom:6px;">
                    ${en ? "What to include in preset" : "Что сохранить в пресете"}
                  </div>
                  <div class="segmented-options" id="ct-modal-wp-mode">
                    <button type="button" class="active" data-preset-wp="with">${
                      en ? "Colors + Image" : "Цвета + картинка"
                    }</button>
                    <button type="button" data-preset-wp="none">${
                      en ? "Colors Only" : "Только цвета"
                    }</button>
                  </div>
                </div>
              `
              : `<div style="font-size:11.5px;color:var(--text-muted);">${
                  en
                    ? `Mode: Colors Only (${cfg.colorCount} colors)`
                    : `Режим: Только цвета (${cfg.colorCount} цв., без фоновой картинки)`
                }</div>`
          }

          <div>
            <div style="font-size:11.5px;font-weight:700;color:var(--text-muted);margin-bottom:6px;">
              ${en ? "Preset Name" : "Название пресета"}
            </div>
            <input
              type="text"
              id="ct-preset-name-inp"
              class="ct-modal-name-input"
              maxlength="32"
              value="${escapeHtml(defName)}"
              placeholder="${en ? "My Preset" : "Например: Неон или Космос"}"
            />
          </div>

          <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:2px;">
            <button type="button" class="pill-btn" id="ct-preset-cancel-btn">${
              en ? "Cancel" : "Отмена"
            }</button>
            <button type="button" class="pill-btn accent" id="ct-preset-confirm-btn">✓ ${
              en ? "Save" : "Сохранить"
            }</button>
          </div>
        </div>
      `;

      document.getElementById("modal-close-btn")?.addEventListener("click", closeModal);
      document.getElementById("ct-preset-cancel-btn")?.addEventListener("click", closeModal);

      card.querySelectorAll("[data-preset-wp]").forEach((b) => {
        b.addEventListener("click", () => {
          haptic();
          includeWp = b.dataset.presetWp === "with";
          card.querySelectorAll("[data-preset-wp]").forEach((x) => {
            x.classList.toggle("active", x === b);
          });
          const prevBox = document.getElementById("ct-modal-preset-prev");
          if (prevBox) prevBox.innerHTML = buildPreviewHtml(includeWp);
        });
      });

      const doSavePreset = () => {
        haptic();
        const inp = document.getElementById("ct-preset-name-inp");
        const cleanTitle = (inp && inp.value.trim() ? inp.value.trim() : defName).slice(0, 32);
        const savedWp = includeWp ? cfg.wallpaper : "";
        const presetObj = {
          id: "cpreset_" + Date.now() + "_" + Math.floor(Math.random() * 900 + 100),
          name: cleanTitle,
          colorCount: cfg.colorCount,
          colors: cfg.colors.slice(0, 4),
          surfaceMode: cfg.surfaceMode,
          dimPct: cfg.dimPct,
          wallpaper: savedWp,
          createdAt: Date.now()
        };
        if (!Array.isArray(state.customThemePresets)) state.customThemePresets = [];
        state.customThemePresets.unshift(presetObj);
        saveCustomThemePresets();

        const nextCfg = Object.assign({}, cfg, { wallpaper: savedWp });
        state.prefs.customTheme = nextCfg;
        state.prefs.themeId = "custom_user";
        state.prefs.activeCustomPresetId = presetObj.id;
        state.prefs.customAccent = "";
        savePrefs();
        window.SonoraThemeManager.apply(state.prefs);
        closeModal();
        renderSettingsTab();
        showToast(
          en
            ? `✓ Preset "${cleanTitle}" saved`
            : `✓ Пресет «${cleanTitle}» сохранён`
        );
      };

      document.getElementById("ct-preset-confirm-btn")?.addEventListener("click", doSavePreset);
      const nameInp = document.getElementById("ct-preset-name-inp");
      nameInp?.addEventListener("keydown", (e) => {
        if (e.key === "Enter") doSavePreset();
      });
      setTimeout(() => {
        nameInp?.focus();
        nameInp?.select();
      }, 40);
      return;
    }

    if (type === "sortPicker") {
      const sortOptions = [
        {
          field: "alpha",
          dir: "asc",
          title: "По алфавиту (А → Я)",
          sub: "Названия треков, папок и исполнителей от А до Я"
        },
        {
          field: "alpha",
          dir: "desc",
          title: "По алфавиту (Я → А)",
          sub: "Названия в обратном алфавитном порядке"
        },
        {
          field: "date",
          dir: "desc",
          title: "Дата создания ↓ (сначала новые)",
          sub: "Недавно скачанные и добавленные треки сверху"
        },
        {
          field: "date",
          dir: "asc",
          title: "Дата создания ↑ (сначала старые)",
          sub: "Давно добавленные треки сверху"
        },
        {
          field: "duration",
          dir: "desc",
          title: "Длительность ↓ (сначала длинные)",
          sub: "От самых продолжительных треков к коротким"
        },
        {
          field: "duration",
          dir: "asc",
          title: "Длительность ↑ (сначала короткие)",
          sub: "От коротких треков к самым длинным"
        }
      ];

      card.innerHTML = `
        <div class="modal-title-row" style="align-items:center;">
          <span class="modal-heading">Выбор сортировки</span>
          <button id="modal-close-btn" class="modal-close-x" title="Закрыть">✕</button>
        </div>
        <div class="modal-scroll-inner">
          <div class="sort-options-list">
            ${sortOptions
              .map((opt) => {
                const isActive =
                  state.sortField === opt.field && state.sortDir === opt.dir;
                return `
                  <button type="button" class="sort-option-item ${
                    isActive ? "active" : ""
                  }" data-pick-sort-field="${opt.field}" data-pick-sort-dir="${opt.dir}">
                    <span class="sort-option-main">
                      <span class="sort-option-title">${opt.title}</span>
                      <span class="sort-option-sub">${opt.sub}</span>
                    </span>
                    <span class="sort-option-check" aria-hidden="true">✓</span>
                  </button>
                `;
              })
              .join("")}
          </div>
        </div>
      `;

      document.getElementById("modal-close-btn")?.addEventListener("click", closeModal);
      card.querySelectorAll("[data-pick-sort-field]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const f = btn.dataset.pickSortField || "alpha";
          const d = btn.dataset.pickSortDir || "asc";
          closeModal();
          applySortSelection(f, d);
        });
      });
      return;
    }

    if (type === "audioPermBlocked") {
      card.innerHTML = `
        <div class="modal-title-row" style="align-items:center;">
          <span class="modal-heading">Доступ к музыке отключён</span>
          <button id="modal-close-btn" class="modal-close-x" title="Закрыть">✕</button>
        </div>
        <div class="modal-scroll-inner">
          <p style="font-size:13px; color:var(--text-muted); line-height:1.45; margin:0 0 12px;">
            Система Android заблокировала повторный запрос доступа к аудиофайлам. Откройте настройки разрешений Sonora и включите пункт <strong>«Музыка и аудио»</strong> (или «Память»), после возврата сканирование запустится автоматически.
          </p>
          <div class="menu-list">
            <button type="button" class="menu-item-btn" id="perm-btn-open-settings" style="border-color:rgba(var(--accent-rgb),0.55); background:rgba(var(--accent-rgb),0.15); color:var(--accent); font-weight:700;">
              <span>⚙️ Открыть настройки разрешений</span>
            </button>
            <button type="button" class="menu-item-btn" id="perm-btn-pick-folder">
              <span>📁 Выбрать папку с треками вручную</span>
            </button>
          </div>
        </div>
      `;
      document.getElementById("modal-close-btn")?.addEventListener("click", closeModal);
      document.getElementById("perm-btn-open-settings")?.addEventListener("click", () => {
        haptic();
        closeModal();
        window.SonoraAndroid?.openAppPermissionSettings?.();
      });
      document.getElementById("perm-btn-pick-folder")?.addEventListener("click", () => {
        haptic();
        closeModal();
        window.SonoraAndroid?.openFolderPicker?.();
      });
      return;
    }

    if (type === "trackMenu") {
      const track = state.contextTrackIds[0]
        ? findTrackById(state.contextTrackIds[0])
        : null;
      const showHideUiOption = !!state.trackMenuFromPlayer || !!state.playerUiHidden;

      if (!track && !showHideUiOption) {
        closeModal();
        return;
      }

      if (!track && showHideUiOption) {
        card.innerHTML = `
          <div class="modal-title-row" style="align-items:center;">
            <span class="modal-heading">Настройки экрана плеера</span>
            <button id="modal-close-btn" class="modal-close-x" title="Закрыть">✕</button>
          </div>
          <div class="modal-scroll-inner">
            <div class="menu-list">
              <button class="menu-item-btn" id="tm-toggle-hide-ui" style="border-color:rgba(var(--accent-rgb),0.48); background:rgba(var(--accent-rgb),0.12);">
                <span class="menu-item-label">${
                  state.playerUiHidden ? UI_ICONS.eyeOn : UI_ICONS.eyeOff
                }<span>${
          state.playerUiHidden ? "Показать интерфейс" : "Скрыть интерфейс"
        }</span></span>
              </button>
            </div>
          </div>
        `;
        document.getElementById("modal-close-btn")?.addEventListener("click", closeModal);
        document.getElementById("tm-toggle-hide-ui")?.addEventListener("click", () => {
          haptic();
          const nextHidden = !state.playerUiHidden;
          setPlayerUiHidden(nextHidden);
          closeModal();
          if (!nextHidden) showToast("Интерфейс показан");
        });
        return;
      }

      const isFav = state.favorites.has(track.id);
      const hideUiBtnHtml = showHideUiOption
        ? `
          <button class="menu-item-btn" id="tm-toggle-hide-ui" style="border-color:rgba(var(--accent-rgb),0.48); background:rgba(var(--accent-rgb),0.12);">
            <span class="menu-item-label">${
              state.playerUiHidden ? UI_ICONS.eyeOn : UI_ICONS.eyeOff
            }<span>${
            state.playerUiHidden ? "Показать интерфейс" : "Скрыть интерфейс"
          }</span></span>
          </button>
        `
        : "";

      card.innerHTML = `
        <div class="tm-header-card">
          <div class="tm-cover-box">${buildCoverMarkup(track, false)}</div>
          <div class="tm-meta-box">
            <div class="tm-track-title">${escapeHtml(track.title)}</div>
            <div class="tm-track-sub">${escapeHtml(track.artist)}</div>
            <div class="tm-track-extra"><span class="inline-vec-icon" style="margin-right:4px;">${UI_ICONS.folderSm}</span>${escapeHtml(
        track.folder || "Музыка"
      )} • ${formatDateShort(track.dateAdded)} • ${formatTime(track.durationMs)}</div>
            <div class="tm-track-extra" style="margin-top:2px; color:var(--accent);"><span class="inline-vec-icon" style="margin-right:3px;">${UI_ICONS.clockSm}</span>Слушали: ${formatListenedDuration(
        getTrackListenMs(track.id)
      )} • <span class="inline-vec-icon" style="margin-right:3px;">${UI_ICONS.repeatSm}</span>${getTrackPlayCount(
        track.id
      )} ${pluralizeTimes(getTrackPlayCount(track.id))}</div>
          </div>
          <div class="tm-corner-actions">
            <button id="modal-corner-fav" class="modal-corner-fav ${
              isFav ? "active" : ""
            }" title="${
        isFav ? "Убрать из избранного" : "Добавить в избранное"
      }">${isFav ? UI_ICONS.heartFilled : UI_ICONS.heartOutline}</button>
            <button id="modal-close-btn" class="modal-close-x" title="Закрыть">✕</button>
          </div>
        </div>

        <div class="modal-scroll-inner">
          <div class="menu-list">
            ${hideUiBtnHtml}
            <button class="menu-item-btn" id="tm-quick-cover" style="border-color:rgba(var(--accent-rgb),0.45); background:rgba(var(--accent-rgb),0.1);">
              <span class="menu-item-label">${UI_ICONS.image}<span>Сменить обложку...</span></span>
            </button>
            ${
              (track.artUrl && track.artUrl !== "__none__") ||
              (window.SonoraAndroid && track.uri)
                ? `<button class="menu-item-btn" id="tm-download-cover">
                    <span class="menu-item-label"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg><span>Скачать обложку</span></span>
                  </button>`
                : ""
            }
            <button class="menu-item-btn" id="tm-edit">
              <span class="menu-item-label">${UI_ICONS.editPen}<span>Название, теги и обложка...</span></span>
            </button>
            <button class="menu-item-btn" id="tm-play-next">
              <span class="menu-item-label">${UI_ICONS.playNext}<span>Включить следующим в очереди</span></span>
            </button>
            <button class="menu-item-btn" id="tm-add-pl">
              <span class="menu-item-label">${UI_ICONS.playlistPlus}<span>Добавить в плейлист...</span></span>
            </button>
            <button class="menu-item-btn" id="tm-multi-select">
              <span class="menu-item-label">${UI_ICONS.checkBox}<span>Выделить несколько треков</span></span>
            </button>
            <button class="menu-item-btn" id="tm-lyrics">
              <span class="menu-item-label">${UI_ICONS.lyricsDoc}<span>Текст песни и синхронизация...</span></span>
            </button>
            <button class="menu-item-btn" id="tm-move-folder">
              <span class="menu-item-label">${UI_ICONS.folderMove}<span>Переместить в другую папку...</span></span>
            </button>
            <button class="menu-item-btn danger" id="tm-delete">
              <span class="menu-item-label">${UI_ICONS.trash}<span>Удалить трек...</span></span>
            </button>
          </div>
        </div>
      `;

      document.getElementById("modal-close-btn")?.addEventListener("click", closeModal);
      document.getElementById("tm-toggle-hide-ui")?.addEventListener("click", () => {
        haptic();
        const nextHidden = !state.playerUiHidden;
        setPlayerUiHidden(nextHidden);
        closeModal();
        if (!nextHidden) showToast("Интерфейс показан");
      });
      document.getElementById("modal-corner-fav")?.addEventListener("click", (e) => {
        const active = toggleFavorite(track.id);
        e.currentTarget.classList.toggle("active", active);
        e.currentTarget.innerHTML = active ? UI_ICONS.heartFilled : UI_ICONS.heartOutline;
      });

      card.querySelector(".tm-cover-box")?.addEventListener("click", () => {
        triggerCoverPickForTracks([track.id], "direct");
      });

      document.getElementById("tm-quick-cover")?.addEventListener("click", () => {
        triggerCoverPickForTracks([track.id], "direct");
      });

      document.getElementById("tm-download-cover")?.addEventListener("click", () => {
        closeModal();
        downloadTrackCover(track, track.artUrl || "");
      });

      document.getElementById("tm-play-next")?.addEventListener("click", () => {
        const q = engine.queue.slice();
        const insertAt = Math.max(0, engine.currentIndex + 1);
        q.splice(insertAt, 0, track);
        engine.updateQueueWithoutInterrupting(q, engine.currentIndex);
        closeModal();
        renderAll();
        showToast("Добавлено в очередь следующим");
      });

      document.getElementById("tm-add-pl")?.addEventListener("click", () => {
        renderModalContent(card, "addToPlaylist");
      });

      document.getElementById("tm-multi-select")?.addEventListener("click", () => {
        closeModal();
        switchTab("library");
        setSelectionMode(true, track.id);
      });

      document.getElementById("tm-edit")?.addEventListener("click", () => {
        state.pendingEditCoverUrl = undefined;
        renderModalContent(card, "editTracks");
      });

      document.getElementById("tm-lyrics")?.addEventListener("click", () => {
        renderModalContent(card, "lyrics");
      });

      document.getElementById("tm-move-folder")?.addEventListener("click", () => {
        triggerMoveTracksFlow([track.id]);
      });

      document.getElementById("tm-delete")?.addEventListener("click", () => {
        renderModalContent(card, "deleteConfirm");
      });
    } else if (type === "coverCropConfirm") {
      const ctx = state.coverPickContext;
      if (!ctx || !ctx.rawDataUrl) {
        closeModal();
        return;
      }

      card.innerHTML = `
        <div class="modal-title-row" style="flex-shrink:0; align-items:center;">
          <button class="modal-close-x" id="btn-cover-crop-cancel" title="Отмена">✕</button>
          <span class="modal-heading" style="font-size:15.5px; text-align:center; flex:1;">Новая обложка</span>
          <button class="cover-confirm-check-btn" id="btn-cover-confirm-check" type="button" title="Подтвердить обложку (✓)" aria-label="Подтвердить обложку">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </button>
        </div>

        <div class="modal-scroll-inner">
          <div class="cover-crop-stage">
            <div class="cover-crop-canvas-wrap" id="cover-crop-wrap">
              <canvas id="cover-crop-canvas" width="600" height="600"></canvas>
            </div>
            <div class="cover-crop-hint">Перетащите картинку пальцем и нажмите зелёную галочку ✓</div>
            <div class="cover-crop-controls">
              <span style="font-size:12px; color:var(--text-muted);">Масштаб</span>
              <input type="range" id="cover-crop-zoom" min="70" max="280" step="1" value="100" />
            </div>
            <div style="display:flex; gap:8px; width:100%; justify-content:center; flex-wrap:wrap;">
              <button class="pill-btn" type="button" id="btn-crop-fit-mode">Вписать целиком</button>
              <button class="pill-btn" type="button" id="btn-crop-repick">🖼 Другое фото</button>
              ${
                ctx.trackIds && ctx.trackIds.length > 0 && ctx.mode !== "videoExtract" && ctx.mode !== "playlist"
                  ? `<button class="pill-btn" type="button" id="btn-crop-search-web">🌐 Из сети</button>`
                  : ""
              }
            </div>
          </div>
        </div>

        <div class="modal-sticky-footer">
          <button class="primary-wide-btn" id="btn-cover-confirm-bottom" type="button" style="background:#10B981; border-color:#10B981;">
            ✓ Подтвердить и сохранить обложку
          </button>
        </div>
      `;

      const canvas = document.getElementById("cover-crop-canvas");
      const wrap = document.getElementById("cover-crop-wrap");
      const zoomInput = document.getElementById("cover-crop-zoom");
      const fitBtn = document.getElementById("btn-crop-fit-mode");
      const c2d = canvas ? canvas.getContext("2d") : null;

      const img = new Image();
      let zoomPct = 100;
      let panX = 0;
      let panY = 0;
      let fitWhole = false;
      let dragging = false;
      let lastPt = { x: 0, y: 0 };
      let imgReady = false;

      const drawCrop = () => {
        if (!c2d || !canvas) return;
        const S = canvas.width; // 600
        c2d.fillStyle = "#11131D";
        c2d.fillRect(0, 0, S, S);
        if (!imgReady || !img.naturalWidth || !img.naturalHeight) return;

        const iw = img.naturalWidth;
        const ih = img.naturalHeight;
        const baseScale = fitWhole
          ? Math.min(S / iw, S / ih)
          : Math.max(S / iw, S / ih);
        const scale = baseScale * (zoomPct / 100);
        const dw = iw * scale;
        const dh = ih * scale;

        // Clamp pan gently so image stays visible
        const maxPanX = Math.max(40, Math.abs(dw - S) / 2 + 40);
        const maxPanY = Math.max(40, Math.abs(dh - S) / 2 + 40);
        panX = Math.max(-maxPanX, Math.min(maxPanX, panX));
        panY = Math.max(-maxPanY, Math.min(maxPanY, panY));

        const dx = (S - dw) / 2 + panX;
        const dy = (S - dh) / 2 + panY;
        c2d.imageSmoothingEnabled = true;
        c2d.imageSmoothingQuality = "high";
        c2d.drawImage(img, dx, dy, dw, dh);
      };

      img.onload = () => {
        imgReady = true;
        drawCrop();
      };
      img.src = ctx.rawDataUrl;

      zoomInput?.addEventListener("input", (e) => {
        zoomPct = parseInt(e.target.value, 10) || 100;
        drawCrop();
      });

      fitBtn?.addEventListener("click", () => {
        haptic();
        fitWhole = !fitWhole;
        panX = 0;
        panY = 0;
        zoomPct = 100;
        if (zoomInput) zoomInput.value = "100";
        fitBtn.textContent = fitWhole ? "Заполнить квадрат" : "Вписать целиком";
        drawCrop();
      });

      if (wrap && canvas) {
        wrap.addEventListener("pointerdown", (e) => {
          dragging = true;
          lastPt = { x: e.clientX, y: e.clientY };
          wrap.setPointerCapture?.(e.pointerId);
        });
        wrap.addEventListener("pointermove", (e) => {
          if (!dragging) return;
          const rect = wrap.getBoundingClientRect();
          const ratio = rect.width > 0 ? canvas.width / rect.width : 2.4;
          panX += (e.clientX - lastPt.x) * ratio;
          panY += (e.clientY - lastPt.y) * ratio;
          lastPt = { x: e.clientX, y: e.clientY };
          drawCrop();
        });
        const stopDrag = () => {
          dragging = false;
        };
        wrap.addEventListener("pointerup", stopDrag);
        wrap.addEventListener("pointercancel", stopDrag);
      }

      const confirmAndSave = () => {
        haptic();
        let exported = ctx.rawDataUrl;
        if (imgReady && canvas) {
          try {
            exported = canvas.toDataURL("image/jpeg", 0.9);
          } catch (_) {
            exported = ctx.rawDataUrl;
          }
        }
        applyConfirmedCover(exported);
      };

      document
        .getElementById("btn-cover-confirm-check")
        ?.addEventListener("click", confirmAndSave);
      document
        .getElementById("btn-cover-confirm-bottom")
        ?.addEventListener("click", confirmAndSave);

      document
        .getElementById("btn-cover-crop-cancel")
        ?.addEventListener("click", () => {
          if (ctx.mode === "editForm") {
            openModal("editTracks");
          } else {
            closeModal();
          }
        });

      document
        .getElementById("btn-crop-repick")
        ?.addEventListener("click", () => {
          if (window.SonoraAndroid && window.SonoraAndroid.pickCoverImage) {
            window.SonoraAndroid.pickCoverImage();
          } else {
            document.getElementById("cover-file-input")?.click();
          }
        });

      document
        .getElementById("btn-crop-search-web")
        ?.addEventListener("click", () => {
          haptic();
          if (ctx.trackIds && ctx.trackIds.length > 0) {
            state.contextTrackIds = ctx.trackIds.slice();
          }
          state.onlineCoverPicker.open = true;
          state.coverPickContext = null;
          openModal("editTracks");
        });
    } else if (type === "editTracks") {
      const tracks = state.contextTrackIds.map((id) => findTrackById(id)).filter(Boolean);
      if (tracks.length === 0) {
        closeModal();
        return;
      }
      const isSingle = tracks.length === 1;
      const first = tracks[0];
      const rawOrig =
        state.userTracks.find((u) => u.id === first.id) ||
        { title: first.title, artist: first.artist, uri: first.uri || "", albumId: first.albumId, artUrl: "" };
      const getEffectiveEditArtUrl = () => {
        if (state.pendingEditCoverUrl === "__reset__") {
          return "__none__";
        }
        if (state.pendingEditCoverUrl !== undefined) {
          return state.pendingEditCoverUrl || "";
        }
        return first.artUrl || "";
      };
      const initArtUrl = getEffectiveEditArtUrl();
      const previewTrackObj = Object.assign({}, first, { artUrl: initArtUrl });
      const canDownloadInit =
        !!(initArtUrl && initArtUrl !== "__none__") ||
        !!(window.SonoraAndroid && first.uri);
      const draft = state.pendingEditDraft;
      const initTitleVal =
        draft && typeof draft.title === "string" ? draft.title : first.title;
      const initArtistVal =
        draft && typeof draft.artist === "string"
          ? draft.artist
          : isSingle
          ? first.artist
          : "";
      const initAlbumVal =
        draft && typeof draft.album === "string"
          ? draft.album
          : isSingle
          ? first.album || ""
          : "";

      const buildPreviewInnerHtml = (artTrack, showCropBtn) => `
        ${buildCoverMarkup(artTrack, true)}
        ${
          showCropBtn
            ? `<button type="button" class="cover-edit-crop-fab" id="btn-edit-crop-current" title="Кадрировать обложку">✂ Кадр</button>`
            : ""
        }
      `;

      const computeDefaultCoverQuery = () => {
        const liveTitle = (
          document.getElementById("edit-inp-title")?.value ?? initTitleVal ?? ""
        ).trim();
        const liveArtist = (
          document.getElementById("edit-inp-artist")?.value ?? initArtistVal ?? ""
        ).trim();
        const cleanArtist =
          liveArtist &&
          !/^(неизвестный исполнитель|unknown artist|<unknown>)$/i.test(liveArtist)
            ? liveArtist
            : "";
        let cleanTitle = liveTitle;
        if (!cleanTitle && first.fileName) {
          cleanTitle = String(first.fileName)
            .replace(/\.[^.]+$/, "")
            .replace(/_/g, " ")
            .trim();
        }
        if (cleanArtist && cleanTitle) {
          if (cleanTitle.toLowerCase().startsWith(cleanArtist.toLowerCase() + " - ")) {
            return cleanTitle;
          }
          return `${cleanArtist} - ${cleanTitle}`;
        }
        return cleanTitle || cleanArtist || (first.album || "").trim();
      };

      const ocp = state.onlineCoverPicker;

      card.innerHTML = `
        <div class="modal-title-row" style="flex-shrink:0; align-items:center;">
          <span class="modal-heading">${
            isSingle ? "Обложка и теги" : `Редактирование (${tracks.length} тр.)`
          }</span>
          <button class="modal-close-x" id="edit-close" title="Закрыть">✕</button>
        </div>

        <div class="modal-scroll-inner">
          <div class="cover-edit-row">
            <div class="cover-edit-preview" id="edit-cover-preview-box" title="Нажмите для выбора из галереи">
              ${buildPreviewInnerHtml(previewTrackObj, !!state.pendingEditRawCoverUrl)}
            </div>
            <div class="cover-edit-actions">
              <button class="pill-btn accent" id="btn-pick-cover" type="button">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>
                <span>Из галереи</span>
              </button>
              <button class="pill-btn cover-web-btn ${
                ocp.open ? "active" : ""
              }" id="btn-online-cover" type="button">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.2" y2="16.2"/></svg>
                <span>Найти в сети</span>
              </button>
              <div class="cover-edit-sub-row">
                <button class="pill-btn cover-dl-btn ${
                  canDownloadInit ? "" : "is-disabled"
                }" id="btn-download-cover" type="button">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                  <span>Скачать</span>
                </button>
                <button class="pill-btn" id="btn-clear-cover" type="button">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><polyline points="3 3 3 8 8 8"/></svg>
                  <span>Сбросить</span>
                </button>
              </div>
            </div>
          </div>

          <div id="edit-online-cover-panel" class="online-cover-panel" style="display:${
            ocp.open ? "block" : "none"
          };">
            <div class="online-cover-search-row">
              <input
                type="search"
                id="edit-cover-search-inp"
                class="full-text-input"
                autocomplete="off"
                placeholder="Исполнитель — трек или ссылка..."
                value="${escapeHtml(ocp.query || "")}"
              />
              <button type="button" class="pill-btn accent" id="btn-edit-cover-search-go">Найти</button>
            </div>
            <div id="edit-online-cover-results"></div>
          </div>

          ${
            isSingle
              ? `
            <div class="form-field">
              <label>Название трека</label>
              <input type="text" id="edit-inp-title" class="full-text-input" value="${escapeHtml(
                initTitleVal
              )}" />
            </div>
          `
              : ""
          }

          <div class="form-field">
            <label>${
              isSingle ? "Исполнитель" : "Общий исполнитель (пусто — не менять)"
            }</label>
            <input type="text" id="edit-inp-artist" class="full-text-input" value="${escapeHtml(
              initArtistVal
            )}" placeholder="${isSingle ? "" : "Не изменять"}" />
          </div>

          <div class="form-field">
            <label>${isSingle ? "Альбом" : "Общий альбом (пусто — не менять)"}</label>
            <input type="text" id="edit-inp-album" class="full-text-input" value="${escapeHtml(
              initAlbumVal
            )}" placeholder="${isSingle ? "" : "Не изменять"}" />
          </div>
        </div>

        <div class="modal-sticky-footer">
          <button class="pill-btn" id="edit-cancel-bottom" type="button" style="flex:0 0 auto; height:42px; padding:0 14px;">Отмена</button>
          <button class="primary-wide-btn" id="btn-save-track-edits" type="button">✓ Сохранить изменения</button>
        </div>
      `;

      const captureEditDraft = () => {
        state.pendingEditDraft = {
          title: document.getElementById("edit-inp-title")?.value ?? initTitleVal,
          artist: document.getElementById("edit-inp-artist")?.value ?? initArtistVal,
          album: document.getElementById("edit-inp-album")?.value ?? initAlbumVal
        };
      };

      const bindCropFab = () => {
        document.getElementById("btn-edit-crop-current")?.addEventListener("click", (ev) => {
          ev.stopPropagation();
          if (!state.pendingEditRawCoverUrl) return;
          haptic();
          captureEditDraft();
          state.coverPickContext = {
            mode: "editForm",
            trackIds: tracks.map((t) => t.id),
            playlistId: null,
            rawDataUrl: state.pendingEditRawCoverUrl
          };
          openModal("coverCropConfirm");
        });
      };
      bindCropFab();

      const refreshEditPreviewBox = () => {
        const prevBox = document.getElementById("edit-cover-preview-box");
        const effArt = getEffectiveEditArtUrl();
        if (prevBox) {
          prevBox.innerHTML = buildPreviewInnerHtml(
            Object.assign({}, first, { artUrl: effArt }),
            !!state.pendingEditRawCoverUrl && state.pendingEditCoverUrl !== "__reset__"
          );
          bindCropFab();
        }
        const dlBtn = document.getElementById("btn-download-cover");
        if (dlBtn) {
          const canDl =
            !!(effArt && effArt !== "__none__") ||
            !!(window.SonoraAndroid && first.uri && state.pendingEditCoverUrl !== "__reset__");
          dlBtn.classList.toggle("is-disabled", !canDl);
        }
      };

      const renderOnlineCoverGrid = () => {
        const hostEl = document.getElementById("edit-online-cover-results");
        if (!hostEl) return;
        const en = isAppEnglish();
        if (ocp.loading) {
          hostEl.innerHTML = `<div class="online-cover-status">${
            en
              ? "⏳ Searching HD covers across iTunes, Deezer, YT Music & SoundCloud..."
              : "⏳ Ищем HD-обложки в iTunes, Deezer, YT Music, SoundCloud и Bandcamp..."
          }</div>`;
          return;
        }
        if (ocp.error) {
          hostEl.innerHTML = `<div class="online-cover-status">${escapeHtml(
            en && window.SonoraI18n ? window.SonoraI18n.t(ocp.error) : ocp.error
          )}</div>`;
          return;
        }
        if (!Array.isArray(ocp.items) || ocp.items.length === 0) {
          hostEl.innerHTML = `<div class="online-cover-status">${
            ocp.autoSearchedKey
              ? en
                ? "No covers found — try refining artist or track title above"
                : "Обложки не найдены — уточните запрос или вставьте прямую HTTPS-ссылку"
              : en
              ? "Enter track or artist name to search covers online"
              : "Введите название трека или исполнителя для поиска обложек"
          }</div>`;
          return;
        }

        hostEl.innerHTML = `
          <div class="online-cover-hint">
            <span>${
              en
                ? "Tap — select • Hold — view larger"
                : "Нажмите — выбрать • Зажмите — увеличить"
            }</span>
            <span>${ocp.items.length}</span>
          </div>
          <div class="online-cover-grid">
            ${ocp.items
              .map((it, idx) => {
                const isSel = ocp.selectedId && ocp.selectedId === it.id;
                const cap = [it.artist, it.title].filter(Boolean).join(" — ") || it.source || "";
                return `
                  <button
                    type="button"
                    class="online-cover-tile ${isSel ? "selected" : ""}"
                    data-oc-idx="${idx}"
                    title="${escapeHtml(cap)}"
                  >
                    <img src="${escapeHtml(
                      it.thumbUrl || it.artUrl
                    )}" loading="lazy" decoding="async" alt="" onerror="this.closest('.online-cover-tile').style.display='none'" />
                    <span class="oc-source-badge">${escapeHtml(it.source || "HD")}</span>
                    <span class="oc-picked-check">✓</span>
                    <span class="oc-caption">${escapeHtml(it.title || it.artist || "")}</span>
                  </button>
                `;
              })
              .join("")}
          </div>
        `;

        const applyOnlineCoverCandidate = async (item, tileEl, openCropAfter) => {
          if (!item || !item.artUrl) return false;
          if (tileEl) tileEl.classList.add("loading");
          const fetched = await requestOnlineCoverDataUrl(item.artUrl);
          if (tileEl) tileEl.classList.remove("loading");
          if (!fetched || !fetched.ok || !(fetched.squareDataUrl || fetched.rawDataUrl)) {
            showToast(
              (fetched && fetched.error) ||
                (isAppEnglish() ? "Failed to load cover image" : "Не удалось загрузить эту обложку")
            );
            return false;
          }
          const rawUrl = fetched.rawDataUrl || fetched.squareDataUrl;
          const sqUrl = fetched.squareDataUrl || fetched.rawDataUrl;
          ocp.selectedId = item.id;
          hostEl.querySelectorAll(".online-cover-tile").forEach((b) => {
            const bIdx = parseInt(b.dataset.ocIdx, 10);
            b.classList.toggle("selected", ocp.items[bIdx] === item);
          });
          if (openCropAfter) {
            captureEditDraft();
            state.pendingEditRawCoverUrl = rawUrl;
            state.coverPickContext = {
              mode: "editForm",
              trackIds: tracks.map((t) => t.id),
              playlistId: null,
              rawDataUrl: rawUrl
            };
            openModal("coverCropConfirm");
            return true;
          }
          state.pendingEditCoverUrl = sqUrl;
          state.pendingEditRawCoverUrl = rawUrl;
          refreshEditPreviewBox();
          showToast(
            isAppEnglish()
              ? "✓ Cover selected — tap 'Save Changes'"
              : "✓ Обложка выбрана — нажмите «Сохранить изменения»"
          );
          return true;
        };

        hostEl.querySelectorAll(".online-cover-tile[data-oc-idx]").forEach((tile) => {
          const idx = parseInt(tile.dataset.ocIdx, 10);
          tile.addEventListener("click", async () => {
            const item = ocp.items[idx];
            if (!item || !item.artUrl || tile.classList.contains("loading")) return;
            haptic();
            await applyOnlineCoverCandidate(item, tile, false);
          });

          bindHoldToEnlargeCover(tile, () => {
            openCoverZoomLightbox({
              items: ocp.items,
              startIndex: idx,
              selectLabel: isAppEnglish() ? "✓ Choose Cover" : "✓ Выбрать",
              onSelect: async (chosenItem, chosenIdx) => {
                const targetTile = hostEl.querySelector(
                  `.online-cover-tile[data-oc-idx="${chosenIdx}"]`
                );
                return applyOnlineCoverCandidate(chosenItem, targetTile, false);
              },
              onCrop: async (chosenItem, chosenIdx) => {
                const targetTile = hostEl.querySelector(
                  `.online-cover-tile[data-oc-idx="${chosenIdx}"]`
                );
                return applyOnlineCoverCandidate(chosenItem, targetTile, true);
              }
            });
          });
        });
      };

      const executeOnlineCoverSearch = async (rawQ) => {
        const q = String(rawQ || "").trim();
        if (!q) {
          showToast(
            isAppEnglish()
              ? "Enter track or artist name"
              : "Введите название трека или исполнителя"
          );
          return;
        }
        if (!checkAppOnline()) {
          ocp.error = isAppEnglish()
            ? "No internet connection"
            : "Нет подключения к интернету";
          ocp.loading = false;
          renderOnlineCoverGrid();
          showToast(ocp.error);
          return;
        }
        ocp.query = q;
        ocp.loading = true;
        ocp.error = "";
        ocp.autoSearchedKey = `${first.id}|${q}`;
        renderOnlineCoverGrid();

        const res = await requestOnlineCoverSearch(q);
        if (state.activeModal !== "editTracks") return;
        ocp.loading = false;
        if (res && res.ok && Array.isArray(res.items)) {
          ocp.items = res.items;
          ocp.error = "";
        } else {
          ocp.items = [];
          ocp.error = (res && res.error) || "Обложки не найдены";
        }
        renderOnlineCoverGrid();
      };

      if (ocp.open) {
        if (!ocp.query) {
          ocp.query = computeDefaultCoverQuery();
          const inpEl = document.getElementById("edit-cover-search-inp");
          if (inpEl) inpEl.value = ocp.query;
        }
        renderOnlineCoverGrid();
        if (ocp.query && ocp.autoSearchedKey !== `${first.id}|${ocp.query}` && !ocp.loading) {
          executeOnlineCoverSearch(ocp.query);
        }
      }

      let saveInFlight = false;
      const commitSave = async () => {
        if (saveInFlight) return;
        haptic();
        const newTitle = document.getElementById("edit-inp-title")?.value.trim();
        const newArtist = document.getElementById("edit-inp-artist")?.value.trim();
        const newAlbum = document.getElementById("edit-inp-album")?.value.trim();

        let coverAction = "keep";
        let coverDataUrl = "";
        if (state.pendingEditCoverUrl !== undefined) {
          if (state.pendingEditCoverUrl === "__reset__") {
            coverAction = "clear";
          } else if (state.pendingEditCoverUrl) {
            coverAction = "set";
            coverDataUrl = state.pendingEditCoverUrl;
          }
        }

        if (
          window.SonoraAndroid &&
          typeof window.SonoraAndroid.embedTracksMetadataAndCover === "function"
        ) {
          const nativeTargets = [];
          const fallbackMemoryTracks = [];
          for (const t of tracks) {
            const raw = (state.userTracks || []).find((u) => u && u.id === t.id);
            const uri = (raw && raw.uri) || t.uri || "";
            const targetTitle = isSingle && newTitle ? newTitle : t.title || "";
            const targetArtist = newArtist ? newArtist : t.artist || "";
            const targetAlbum = newAlbum ? newAlbum : t.album || "";
            if (uri && !t.isBundled) {
              nativeTargets.push({
                id: t.id,
                uri,
                safUri: (raw && raw.safUri) || "",
                albumId: raw && typeof raw.albumId === "number" ? raw.albumId : -1,
                fileName: (raw && raw.fileName) || t.fileName || "",
                title: targetTitle,
                artist: targetArtist,
                album: targetAlbum,
                oldArtUrl: t.artUrl || ""
              });
            } else {
              fallbackMemoryTracks.push(t);
            }
          }

          if (nativeTargets.length > 0) {
            saveInFlight = true;
            const saveBtn = document.getElementById("btn-save-track-edits");
            const origLabel = saveBtn ? saveBtn.textContent : "";
            if (saveBtn) {
              saveBtn.disabled = true;
              saveBtn.textContent = "⏳ Вшиваем в файл...";
            }
            const res = await embedMetadataAndCoversIntoFilesNative({
              coverAction,
              coverDataUrl,
              tracks: nativeTargets
            });
            saveInFlight = false;
            if (res && res.denied && (!res.writtenCount || res.writtenCount === 0)) {
              if (saveBtn) {
                saveBtn.disabled = false;
                saveBtn.textContent = origLabel || "✓ Сохранить изменения";
              }
              showToast("Разрешите изменение аудиофайла, чтобы вшить обложку внутрь трека");
              return;
            }
            if (res && res.ok && Array.isArray(res.items) && res.items.length > 0) {
              applyEmbeddedTrackResultsToState(res.items);
            }
            // Apply metadata to any bundled/non-file tracks if selected alongside
            for (const ft of fallbackMemoryTracks) {
              const curEdit = Object.assign({}, state.trackEdits[ft.id] || {});
              if (isSingle && newTitle) curEdit.title = newTitle;
              if (newArtist) curEdit.artist = newArtist;
              if (newAlbum) curEdit.album = newAlbum;
              if (coverAction === "clear") curEdit.artUrl = "__none__";
              state.trackEdits[ft.id] = curEdit;
            }
            if (fallbackMemoryTracks.length > 0) saveTrackEdits();
            pruneOrphanCustomCovers();
            renderedTrackKey = "";
            if (state.selectionMode) setSelectionMode(false);
            closeModal();
            renderAll();
            showToast(
              res && res.ok
                ? "✓ Обложка и теги вшиты в аудиофайл!"
                : "Не удалось перезаписать контейнер этого файла"
            );
            return;
          }
        }

        // Web preview / bundled demo fallback (zero native disk files)
        for (const t of tracks) {
          const curEdit = Object.assign({}, state.trackEdits[t.id] || {});
          if (isSingle && newTitle) curEdit.title = newTitle;
          if (newArtist) curEdit.artist = newArtist;
          if (newAlbum) curEdit.album = newAlbum;
          if (coverAction === "clear") {
            curEdit.artUrl = "__none__";
          } else if (coverAction === "set" && coverDataUrl) {
            curEdit.artUrl = coverDataUrl;
          }
          state.trackEdits[t.id] = curEdit;

          const merged = findTrackById(t.id);
          const qt = engine.queue.find((q) => q.id === t.id);
          if (qt && merged) {
            qt.title = merged.title;
            qt.artist = merged.artist;
            qt.album = merged.album;
            qt.artUrl = merged.artUrl;
          }
          if (
            merged &&
            window.SonoraAndroid &&
            typeof window.SonoraAndroid.updateTrackMetadata === "function"
          ) {
            window.SonoraAndroid.updateTrackMetadata(
              t.id,
              merged.title,
              merged.artist,
              merged.album,
              merged.artUrl || ""
            );
          }
        }

        saveTrackEdits();
        pruneOrphanCustomCovers();
        renderedTrackKey = "";
        if (state.selectionMode) setSelectionMode(false);
        closeModal();
        renderAll();
        showToast("✓ Обложка и данные сохранены!");
      };

      document.getElementById("edit-close")?.addEventListener("click", closeModal);
      document
        .getElementById("edit-cancel-bottom")
        ?.addEventListener("click", closeModal);
      document
        .getElementById("btn-save-track-edits")
        ?.addEventListener("click", commitSave);

      const startCoverPickFromEdit = () => {
        captureEditDraft();
        triggerCoverPickForTracks(
          tracks.map((t) => t.id),
          "editForm"
        );
      };
      document
        .getElementById("btn-pick-cover")
        ?.addEventListener("click", startCoverPickFromEdit);
      const editPrevBoxEl = document.getElementById("edit-cover-preview-box");
      editPrevBoxEl?.addEventListener("click", startCoverPickFromEdit);
      if (editPrevBoxEl) {
        bindHoldToEnlargeCover(editPrevBoxEl, () => {
          const effArt = getEffectiveEditArtUrl();
          if (!effArt || effArt === "__none__") return;
          openCoverZoomLightbox({
            items: [
              {
                artUrl: state.pendingEditRawCoverUrl || effArt,
                thumbUrl: effArt,
                title: document.getElementById("edit-inp-title")?.value.trim() || first.title,
                artist: document.getElementById("edit-inp-artist")?.value.trim() || first.artist,
                source: isAppEnglish() ? "Current Cover" : "Текущая обложка"
              }
            ],
            startIndex: 0
          });
        });
      }

      document
        .getElementById("btn-online-cover")
        ?.addEventListener("click", () => {
          haptic();
          ocp.open = !ocp.open;
          const panel = document.getElementById("edit-online-cover-panel");
          const btn = document.getElementById("btn-online-cover");
          if (btn) btn.classList.toggle("active", ocp.open);
          if (panel) panel.style.display = ocp.open ? "block" : "none";
          if (ocp.open) {
            const inp = document.getElementById("edit-cover-search-inp");
            const suggested = computeDefaultCoverQuery();
            if (inp && !inp.value.trim() && suggested) {
              inp.value = suggested;
              ocp.query = suggested;
            }
            const qNow = (inp ? inp.value : ocp.query || "").trim();
            renderOnlineCoverGrid();
            if (qNow && (ocp.items.length === 0 || ocp.autoSearchedKey !== `${first.id}|${qNow}`)) {
              executeOnlineCoverSearch(qNow);
            }
          }
        });

      document
        .getElementById("btn-edit-cover-search-go")
        ?.addEventListener("click", () => {
          haptic();
          const inp = document.getElementById("edit-cover-search-inp");
          executeOnlineCoverSearch(inp ? inp.value : "");
        });

      document
        .getElementById("edit-cover-search-inp")
        ?.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") {
            ev.preventDefault();
            haptic();
            executeOnlineCoverSearch(ev.currentTarget.value);
          }
        });

      document.getElementById("btn-clear-cover")?.addEventListener("click", () => {
        haptic();
        state.pendingEditCoverUrl = "__reset__";
        state.pendingEditRawCoverUrl = undefined;
        ocp.selectedId = "";
        refreshEditPreviewBox();
        if (ocp.open) renderOnlineCoverGrid();
        showToast("Обложка сброшена — нажмите «Сохранить изменения»");
      });

      document
        .getElementById("btn-download-cover")
        ?.addEventListener("click", () => {
          const liveTitle =
            document.getElementById("edit-inp-title")?.value.trim() || first.title;
          const liveArtist =
            document.getElementById("edit-inp-artist")?.value.trim() || first.artist;
          const effArt = getEffectiveEditArtUrl();
          downloadTrackCover(
            Object.assign({}, first, { title: liveTitle, artist: liveArtist }),
            effArt
          );
        });
    } else if (type === "quickEq") {
      const snap = engine.getSnapshot();
      const presetsHtml = Object.entries(window.SONORA_EQ_PRESETS || {})
        .map(
          ([k, p]) => `
          <button class="pill-btn ${
            state.prefs.eqPreset === k && state.prefs.eqEnabled ? "accent" : ""
          }" data-qeq-preset="${escapeHtml(k)}">${escapeHtml(p.name)}</button>
        `
        )
        .join("");

      card.innerHTML = `
        <div class="modal-title-row">
          <span class="modal-heading">🦀 Эквалайзер Rust DSP и скорость</span>
          <button class="modal-close-x" id="qeq-close">✕</button>
        </div>
        <div class="modal-scroll-inner">
          <div class="toggle-row" style="padding-top:0;">
            <span>10-полосный Студийный Rust DSP</span>
            <button class="switch-btn ${
              state.prefs.eqEnabled ? "on" : ""
            }" id="qeq-toggle"><span></span></button>
          </div>
          <div class="row-actions-wrap mt-10">${presetsHtml}</div>

          <div class="form-field mt-14">
            <label>Суб-бас гармоники (Sub-Bass): <strong id="qeq-bass-lbl">${
              state.prefs.bassBoost || 0
            }%</strong></label>
            <input type="range" id="qeq-bass-slider" min="0" max="100" step="5" value="${
              state.prefs.bassBoost || 0
            }" style="width:100%; accent-color:var(--accent);" />
          </div>

          <div class="form-field mt-10">
            <label>Стерео-сцена (Stereo Width): <strong id="qeq-stereo-lbl">${
              state.prefs.stereoWidth || 100
            }%</strong></label>
            <input type="range" id="qeq-stereo-slider" min="50" max="200" step="5" value="${
              state.prefs.stereoWidth || 100
            }" style="width:100%; accent-color:var(--accent);" />
          </div>

          <div class="form-field mt-12">
            <label>Скорость воспроизведения: <strong id="qeq-spd-lbl">${snap.speed.toFixed(
              2
            )}x</strong></label>
            <div class="row-actions-wrap mt-6">
              ${[0.75, 0.9, 1.0, 1.15, 1.25, 1.5]
                .map(
                  (sp) =>
                    `<button class="pill-btn ${
                      Math.abs(snap.speed - sp) < 0.02 ? "accent" : ""
                    }" data-qeq-spd="${sp}">${sp}x</button>`
                )
                .join("")}
            </div>
          </div>
        </div>
        <div class="modal-sticky-footer">
          <button class="pill-btn" id="qeq-open-full" type="button">Все 10 полос и DSP</button>
          <button class="pill-btn accent" id="qeq-done" type="button" style="margin-left:auto;">Готово</button>
        </div>
      `;

      document.getElementById("qeq-close")?.addEventListener("click", closeModal);
      document.getElementById("qeq-done")?.addEventListener("click", closeModal);
      document.getElementById("qeq-open-full")?.addEventListener("click", () => {
        closeModal();
        state.settingsSubTab = "audio";
        navigateBottomBar("settings");
      });

      document.getElementById("qeq-toggle")?.addEventListener("click", () => {
        haptic();
        state.prefs.eqEnabled = !state.prefs.eqEnabled;
        savePrefs();
        syncStudioDspToEngine();
        renderPlayerControls();
        renderModalContent(card, "quickEq");
      });

      card.querySelectorAll("[data-qeq-preset]").forEach((btn) => {
        btn.addEventListener("click", () => {
          haptic();
          const key = btn.dataset.qeqPreset;
          const p = window.SONORA_EQ_PRESETS[key];
          if (!p) return;
          state.prefs.eqEnabled = true;
          state.prefs.eqPreset = key;
          state.prefs.eqBands = p.bands.slice();
          state.prefs.bassBoost = p.bass;
          if (typeof p.preampDb === "number") state.prefs.preampDb = p.preampDb;
          if (typeof p.stereoWidth === "number") state.prefs.stereoWidth = p.stereoWidth;
          if (typeof p.crossfeed === "number") state.prefs.crossfeed = p.crossfeed;
          savePrefs();
          syncStudioDspToEngine();
          renderPlayerControls();
          renderModalContent(card, "quickEq");
        });
      });

      document
        .getElementById("qeq-bass-slider")
        ?.addEventListener("input", (e) => {
          const val = parseInt(e.target.value, 10) || 0;
          state.prefs.eqEnabled = true;
          state.prefs.bassBoost = val;
          const lbl = document.getElementById("qeq-bass-lbl");
          if (lbl) lbl.textContent = `${val}%`;
          savePrefs();
          syncStudioDspToEngine();
          renderPlayerControls();
        });

      document
        .getElementById("qeq-stereo-slider")
        ?.addEventListener("input", (e) => {
          const val = parseInt(e.target.value, 10) || 100;
          state.prefs.eqEnabled = true;
          state.prefs.stereoWidth = val;
          const lbl = document.getElementById("qeq-stereo-lbl");
          if (lbl) lbl.textContent = `${val}%`;
          savePrefs();
          syncStudioDspToEngine();
          renderPlayerControls();
        });

      card.querySelectorAll("[data-qeq-spd]").forEach((btn) => {
        btn.addEventListener("click", () => {
          haptic();
          engine.setSpeed(parseFloat(btn.dataset.qeqSpd));
          renderPlayerControls();
          renderModalContent(card, "quickEq");
        });
      });
    } else if (type === "deleteConfirm") {
      const tracks = state.contextTrackIds.map((id) => findTrackById(id)).filter(Boolean);
      if (tracks.length === 0) {
        closeModal();
        return;
      }
      const hasDeviceFiles =
        window.SonoraAndroid &&
        tracks.some((t) => !t.isBundled && (t.safUri || t.uri || "").startsWith("content://"));

      card.innerHTML = `
        <div class="modal-title-row">
          <span class="modal-heading">${
            tracks.length === 1
              ? "Удалить трек?"
              : `Удалить выбранные (${tracks.length} тр.)?`
          }</span>
          <button class="modal-close-x" id="del-close">✕</button>
        </div>
        <div class="settings-card-desc mb-12">
          ${
            tracks.length === 1
              ? `«${escapeHtml(tracks[0].title)}» — ${escapeHtml(tracks[0].artist)}`
              : `Выбрано композиций: ${tracks.length}`
          }
        </div>
        <div class="menu-list">
          <button class="menu-item-btn danger" id="btn-del-from-lib">
            <span>🗑 Убрать из медиатеки плеера</span>
          </button>
          ${
            hasDeviceFiles
              ? `
            <button class="danger-wide-btn mt-10" id="btn-del-from-device">
              Удалить файлы с памяти устройства
            </button>
          `
              : ""
          }
          <button class="menu-item-btn" id="btn-del-cancel">
            <span>Отмена</span>
          </button>
        </div>
      `;

      document.getElementById("del-close")?.addEventListener("click", closeModal);
      document.getElementById("btn-del-cancel")?.addEventListener("click", closeModal);

      document.getElementById("btn-del-from-lib")?.addEventListener("click", () => {
        const ids = state.contextTrackIds.slice();
        closeModal();
        removeTracksFromLibrary(ids);
        showToast(
          ids.length === 1
            ? "Трек удалён из медиатеки"
            : `Удалено треков: ${ids.length}`
        );
      });

      document.getElementById("btn-del-from-device")?.addEventListener("click", () => {
        const uris = tracks
          .filter((t) => {
            if (t.isBundled) return false;
            const u = t.safUri || t.uri || "";
            return u.startsWith("content://") || u.startsWith("file://");
          })
          .map((t) => t.safUri || t.uri);
        closeModal();
        window.SonoraAndroid.deleteTracksFromDevice(JSON.stringify(uris));
      });
    } else if (type === "moveFolderWeb") {
      const tracks = state.contextTrackIds.map((id) => findTrackById(id)).filter(Boolean);
      const existingFolders = Array.from(
        new Set(getAllTracks().map((t) => t.folder || "Музыка"))
      ).sort((a, b) => a.localeCompare(b, "ru"));

      card.innerHTML = `
        <div class="modal-title-row">
          <span class="modal-heading">📁 Переместить (${tracks.length} тр.)</span>
          <button class="modal-close-x" id="mv-close">✕</button>
        </div>
        <div class="modal-scroll-inner">
          <div class="settings-card-desc mb-10">
            ${
              window.SonoraAndroid
                ? "Выберите папку медиатеки или укажите новую:"
                : "На Android открывается системный проводник папок. В превью выберите или создайте папку:"
            }
          </div>
          <div class="menu-list mb-10">
            ${existingFolders
              .map(
                (f) => `
              <button class="menu-item-btn" data-pick-folder="${escapeHtml(f)}">
                <span>📁 ${escapeHtml(f)}</span>
              </button>
            `
              )
              .join("")}
          </div>
        </div>
        <div class="idea-input-row mt-10" style="margin-bottom:0;">
          <input type="text" id="inp-new-folder-name" placeholder="Название новой папки..." />
          <button class="pill-btn accent" id="btn-move-new-folder">ОК</button>
        </div>
      `;

      const applyFolderMove = (targetFolder) => {
        if (!targetFolder) return;
        for (const t of tracks) {
          const curEdit = Object.assign({}, state.trackEdits[t.id] || {});
          curEdit.folder = targetFolder;
          state.trackEdits[t.id] = curEdit;
          const ut = state.userTracks.find((u) => u.id === t.id);
          if (ut) ut.folder = targetFolder;
          const qt = engine.queue.find((q) => q.id === t.id);
          if (qt) qt.folder = targetFolder;
        }
        saveTrackEdits();
        saveUserTracks();
        if (state.selectionMode) setSelectionMode(false);
        closeModal();
        renderAll();
        showToast(`Перемещено в папку «${targetFolder}»`);
      };

      document.getElementById("mv-close")?.addEventListener("click", closeModal);
      card.querySelectorAll("[data-pick-folder]").forEach((btn) => {
        btn.addEventListener("click", () => applyFolderMove(btn.dataset.pickFolder));
      });
      document.getElementById("btn-move-new-folder")?.addEventListener("click", () => {
        const val = document.getElementById("inp-new-folder-name")?.value.trim();
        if (val) applyFolderMove(val);
      });
    } else if (type === "addToPlaylist") {
      const ids = state.contextTrackIds.slice();
      const grpName = state.contextGroupLabel || "";
      const headingTxt = grpName
        ? `${escapeHtml(grpName)} (${ids.length} тр.)`
        : `Добавить (${ids.length} тр.)`;
      card.innerHTML = `
        <div class="modal-title-row">
          <span class="modal-heading">${headingTxt}</span>
          <button class="modal-close-x" id="apl-close">✕</button>
        </div>
        <div class="modal-scroll-inner">
          <div class="menu-list">
            <button class="menu-item-btn" id="btn-append-to-queue">
              <span>☰ В конец текущей очереди</span>
            </button>
            <button class="menu-item-btn" id="btn-new-pl-inline">
              <span>＋ Создать новый плейлист...</span>
            </button>
            ${state.playlists
              .map(
                (pl) => `
              <button class="menu-item-btn" data-pick-pl="${escapeHtml(pl.id)}">
                <span>🎵 ${escapeHtml(pl.name)}</span>
                <small>${pl.trackIds.length} тр.</small>
              </button>
            `
              )
              .join("")}
          </div>
        </div>
      `;

      document.getElementById("apl-close")?.addEventListener("click", closeModal);
      document.getElementById("btn-append-to-queue")?.addEventListener("click", () => {
        const toAdd = ids.map((id) => findTrackById(id)).filter(Boolean);
        const q = engine.queue.concat(toAdd);
        engine.updateQueueWithoutInterrupting(
          q,
          engine.currentIndex >= 0 ? engine.currentIndex : 0
        );
        ensureActiveQueueRecorded();
        saveQueueSession();
        if (state.selectionMode) setSelectionMode(false);
        closeModal();
        renderAll();
        showToast(`Добавлено в очередь: ${toAdd.length} тр.`);
      });
      document.getElementById("btn-new-pl-inline")?.addEventListener("click", () => {
        renderModalContent(card, "newPlaylist");
      });
      card.querySelectorAll("[data-pick-pl]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const pl = state.playlists.find((p) => p.id === btn.dataset.pickPl);
          if (pl) {
            let addedCount = 0;
            for (const id of ids) {
              if (!pl.trackIds.includes(id)) {
                pl.trackIds.push(id);
                addedCount++;
              }
            }
            savePlaylists();
            if (state.selectionMode) setSelectionMode(false);
            closeModal();
            renderAll();
            showToast(
              addedCount > 0
                ? `✓ Добавлено ${addedCount} тр. в «${pl.name}»`
                : `Все эти треки уже есть в «${pl.name}»`
            );
          }
        });
      });
    } else if (type === "addFoldersToPlaylist") {
      const pl = state.playlists.find((p) => p.id === state.targetPlaylistForFolders);
      if (!pl) {
        closeModal();
        return;
      }
      const folders = getFoldersDataList();
      const selectedFolderNames = new Set();
      const existingSet = new Set(pl.trackIds);

      const folderRowsHtml =
        folders.length === 0
          ? `<div class="empty-state" style="padding:18px 8px;"><div class="empty-sub">В медиатеке пока нет папок</div></div>`
          : folders
              .map((f, idx) => {
                const alreadyInPl = f.trackIds.filter((id) => existingSet.has(id)).length;
                const statusTxt =
                  alreadyInPl === f.trackIds.length
                    ? `✓ все ${f.trackIds.length} тр. уже в плейлисте`
                    : alreadyInPl > 0
                    ? `${f.trackIds.length} тр. • уже добавлено ${alreadyInPl}`
                    : `${f.trackIds.length} ${pluralizeTracks(f.trackIds.length)} • ${formatTime(f.totalDurMs)}`;
                return `
                  <div class="folder-pick-row" data-folder-pick-idx="${idx}">
                    <div class="folder-pick-check" data-folder-chk="${idx}">✓</div>
                    <div class="folder-pick-thumb">${buildCoverMarkup(f.sampleTrack, false)}</div>
                    <div class="folder-pick-info">
                      <div class="folder-pick-title">📁 ${escapeHtml(f.name)}</div>
                      <div class="folder-pick-sub">${escapeHtml(statusTxt)}</div>
                    </div>
                  </div>
                `;
              })
              .join("");

      card.innerHTML = `
        <div class="modal-title-row">
          <span class="modal-heading">Папки → «${escapeHtml(pl.name)}»</span>
          <button class="modal-close-x" id="afp-close">✕</button>
        </div>
        <div style="font-size:12px;color:var(--text-muted);margin-bottom:10px;line-height:1.4;">
          Отметьте одну или несколько папок, чтобы смешать их треки в этом плейлисте:
        </div>
        <div class="modal-scroll-inner folder-pick-list" style="max-height:52vh;margin-bottom:12px;">
          ${folderRowsHtml}
        </div>
        <button class="primary-wide-btn" id="btn-confirm-add-folders" ${
          folders.length === 0 ? "disabled" : ""
        }>✓ Выберите папки для добавления</button>
      `;

      document.getElementById("afp-close")?.addEventListener("click", closeModal);
      const confirmBtn = document.getElementById("btn-confirm-add-folders");

      const updateBtnSummary = () => {
        if (!confirmBtn) return;
        if (selectedFolderNames.size === 0) {
          confirmBtn.textContent = "✓ Выберите папки для добавления";
          return;
        }
        const unionNew = new Set();
        for (const f of folders) {
          if (!selectedFolderNames.has(f.name)) continue;
          for (const tid of f.trackIds) {
            if (!existingSet.has(tid)) unionNew.add(tid);
          }
        }
        confirmBtn.textContent =
          unionNew.size > 0
            ? `✓ Добавить из ${selectedFolderNames.size} пап. (+${unionNew.size} тр.)`
            : `✓ Все треки выбранных папок уже добавлены`;
      };

      card.querySelectorAll("[data-folder-pick-idx]").forEach((row) => {
        row.addEventListener("click", () => {
          haptic();
          const idx = parseInt(row.dataset.folderPickIdx, 10);
          const f = folders[idx];
          if (!f) return;
          if (selectedFolderNames.has(f.name)) {
            selectedFolderNames.delete(f.name);
            row.classList.remove("selected");
          } else {
            selectedFolderNames.add(f.name);
            row.classList.add("selected");
          }
          updateBtnSummary();
        });
      });

      confirmBtn?.addEventListener("click", () => {
        if (selectedFolderNames.size === 0) {
          showToast("Отметьте хотя бы одну папку");
          return;
        }
        let added = 0;
        for (const f of folders) {
          if (!selectedFolderNames.has(f.name)) continue;
          for (const tid of f.trackIds) {
            if (!pl.trackIds.includes(tid)) {
              pl.trackIds.push(tid);
              added++;
            }
          }
        }
        savePlaylists();
        closeModal();
        renderAll();
        showToast(
          added > 0
            ? `✓ В «${pl.name}» добавлено ${added} тр.`
            : `Все треки из выбранных папок уже есть в «${pl.name}»`
        );
      });
    } else if (type === "newPlaylist") {
      const hasPresetTracks = state.contextTrackIds && state.contextTrackIds.length > 0;
      const folders = hasPresetTracks ? [] : getFoldersDataList();
      const pickedNewFolders = new Set();

      const folderChecklistHtml =
        !hasPresetTracks && folders.length > 0
          ? `
            <div style="font-size:12px;color:var(--text-muted);margin:2px 0 8px;">
              Сразу наполнить из папок (можно выбрать несколько):
            </div>
            <div class="modal-scroll-inner folder-pick-list" style="max-height:38vh;margin-bottom:12px;">
              ${folders
                .map(
                  (f, idx) => `
                <div class="folder-pick-row" data-npl-folder-idx="${idx}">
                  <div class="folder-pick-check">✓</div>
                  <div class="folder-pick-thumb">${buildCoverMarkup(f.sampleTrack, false)}</div>
                  <div class="folder-pick-info">
                    <div class="folder-pick-title">📁 ${escapeHtml(f.name)}</div>
                    <div class="folder-pick-sub">${f.trackIds.length} ${pluralizeTracks(
                    f.trackIds.length
                  )} • ${formatTime(f.totalDurMs)}</div>
                  </div>
                </div>
              `
                )
                .join("")}
            </div>
          `
          : "";

      const defaultPlName = state.contextGroupLabel
        ? state.contextGroupLabel.replace(/^[📁👤]\s*/, "")
        : "";

      card.innerHTML = `
        <div class="modal-title-row">
          <span class="modal-heading">Новый плейлист</span>
          <button class="modal-close-x" id="npl-close">✕</button>
        </div>
        <input type="text" id="input-pl-name" class="full-text-input mb-12" placeholder="Название плейлиста..." value="${escapeHtml(
          defaultPlName
        )}" />
        ${folderChecklistHtml}
        <button class="primary-wide-btn" id="btn-confirm-create-pl">✓ Создать</button>
      `;
      document.getElementById("npl-close")?.addEventListener("click", closeModal);

      card.querySelectorAll("[data-npl-folder-idx]").forEach((row) => {
        row.addEventListener("click", () => {
          haptic();
          const f = folders[parseInt(row.dataset.nplFolderIdx, 10)];
          if (!f) return;
          if (pickedNewFolders.has(f.name)) {
            pickedNewFolders.delete(f.name);
            row.classList.remove("selected");
          } else {
            pickedNewFolders.add(f.name);
            row.classList.add("selected");
          }
        });
      });

      const create = () => {
        const name = (document.getElementById("input-pl-name")?.value || "").trim();
        if (!name) {
          showToast("Введите название плейлиста");
          return;
        }
        const initialIds = state.contextTrackIds.slice();
        for (const f of folders) {
          if (!pickedNewFolders.has(f.name)) continue;
          for (const tid of f.trackIds) {
            if (!initialIds.includes(tid)) initialIds.push(tid);
          }
        }
        const newPl = {
          id: "pl_" + Date.now(),
          name,
          createdAt: Math.floor(Date.now() / 1000),
          trackIds: initialIds
        };
        state.playlists.unshift(newPl);
        savePlaylists();
        if (state.selectionMode) setSelectionMode(false);
        closeModal();
        renderAll();
        showToast(
          initialIds.length > 0
            ? `✓ Плейлист «${name}» создан (${initialIds.length} тр.)`
            : `✓ Плейлист «${name}» создан`
        );
      };
      document
        .getElementById("btn-confirm-create-pl")
        ?.addEventListener("click", create);
      document.getElementById("input-pl-name")?.addEventListener("keydown", (e) => {
        if (e.key === "Enter") create();
      });
    } else if (type === "queuesManager") {
      ensureActiveQueueRecorded();
      const allMap = new Map(getAllTracks().map((t) => [t.id, t]));
      const queues = state.savedQueues;

      const listHtml =
        queues.length === 0
          ? `<div class="empty-state" style="padding:20px 10px;">
              <div class="empty-title">Нет запущенных очередей</div>
              <div class="empty-sub">Включите трек в «Все треки», папке, у исполнителя или в плейлисте — очередь появится здесь</div>
            </div>`
          : `<div class="queues-modal-list">
              ${queues
                .map((q) => {
                  const isActive =
                    q.id === state.activeQueueId && engine.queue.length > 0;
                  const validTracks = (q.trackIds || [])
                    .map((id) => allMap.get(id))
                    .filter(Boolean);
                  const coverTrack =
                    validTracks.find((t) => t.id === q.currentTrackId) ||
                    validTracks.find((t) => t.artUrl) ||
                    validTracks[0];
                  const curTrackObj =
                    validTracks.find((t) => t.id === q.currentTrackId) ||
                    validTracks[0];
                  const curIdx = curTrackObj
                    ? Math.max(
                        0,
                        validTracks.findIndex((t) => t.id === curTrackObj.id)
                      )
                    : 0;
                  const qTitle = q.title || q.name || "Очередь";

                  return `
                    <div class="queue-saved-card ${
                      isActive ? "active-queue" : ""
                    }" data-switch-qid="${escapeHtml(q.id)}">
                      <div class="qsc-thumb">
                        ${
                          coverTrack
                            ? buildCoverMarkup(coverTrack, false)
                            : `<span>☰</span>`
                        }
                      </div>
                      <div class="qsc-meta">
                        <div class="qsc-title-row">
                          <span class="qsc-title">${
                            q.isShuffled ? "🔀 " : ""
                          }${escapeHtml(qTitle)}</span>
                          ${
                            isActive
                              ? `<span class="qsc-active-badge">Активна</span>`
                              : ""
                          }
                        </div>
                        <div class="qsc-sub">
                          ${validTracks.length} ${pluralizeTracks(validTracks.length)}${
                    curTrackObj
                      ? ` • #${curIdx + 1}: ${escapeHtml(curTrackObj.title)}`
                      : ""
                  }
                        </div>
                      </div>
                      <div class="qsc-actions">
                        <button class="qsc-btn" data-open-qtracks="${escapeHtml(
                          q.id
                        )}" title="Открыть треки этой очереди">Треки</button>
                        <button class="qsc-del-btn" data-delete-qid="${escapeHtml(
                          q.id
                        )}" title="Удалить очередь из списка">✕</button>
                      </div>
                    </div>
                  `;
                })
                .join("")}
            </div>`;

      card.innerHTML = `
        <div class="modal-title-row">
          <span class="modal-heading">Запущенные очереди (${queues.length})</span>
          <button class="modal-close-x" id="qm-close">✕</button>
        </div>
        <div class="settings-card-desc" style="margin-top:-4px;">
          Нажмите на очередь для быстрого переключения (с сохранением позиции) или удалите лишние
        </div>
        <div class="modal-scroll-inner">
          ${listHtml}
        </div>
        <div class="modal-actions-row" style="justify-content:space-between; flex-wrap:wrap;">
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${
              engine.queue.length > 0
                ? `<button class="pill-btn" id="btn-qm-snapshot" title="Сохранить отдельную копию текущей очереди">＋ Копия текущей</button>`
                : ""
            }
            ${
              queues.length > 1
                ? `<button class="pill-btn danger" id="btn-qm-clear-inactive">Очистить неактивные</button>`
                : ""
            }
          </div>
          <button class="pill-btn accent" id="btn-qm-done">Готово</button>
        </div>
      `;

      document.getElementById("qm-close")?.addEventListener("click", closeModal);
      document.getElementById("btn-qm-done")?.addEventListener("click", closeModal);

      document.getElementById("btn-qm-snapshot")?.addEventListener("click", () => {
        duplicateActiveQueueSnapshot();
        renderModalContent(card, "queuesManager");
      });

      document
        .getElementById("btn-qm-clear-inactive")
        ?.addEventListener("click", () => {
          haptic();
          state.savedQueues = state.savedQueues.filter(
            (q) => q.id === state.activeQueueId
          );
          saveSavedQueues();
          renderModalContent(card, "queuesManager");
          renderAll();
          showToast("Неактивные очереди удалены из списка");
        });

      card.querySelectorAll(".queue-saved-card").forEach((qCard) => {
        qCard.addEventListener("click", (e) => {
          const delBtn = e.target.closest("[data-delete-qid]");
          if (delBtn) {
            e.stopPropagation();
            deleteSavedQueue(delBtn.dataset.deleteQid);
            renderModalContent(card, "queuesManager");
            return;
          }
          const openTracksBtn = e.target.closest("[data-open-qtracks]");
          const qid = qCard.dataset.switchQid;
          if (openTracksBtn) {
            e.stopPropagation();
            closeModal();
            switchToSavedQueue(qid, true, true);
            return;
          }
          closeModal();
          switchToSavedQueue(qid, true, false);
        });
      });
    } else if (type === "lyrics") {
      const rawTrack = findTrackById(state.contextTrackIds[0]);
      if (!rawTrack) {
        closeModal();
        return;
      }
      const track = applyTrackEditsToItem(rawTrack);
      const entry = getTrackLyricsEntry(track);
      const durMs = getTrackDurationMs(track);
      const st = state.lyricsStudio;

      if (!st.tab) st.tab = entry ? "sync" : "search";
      const cleanArtist =
        track.artist && !track.artist.includes("Неизвестный") ? track.artist : "";
      const defaultQuery = `${cleanArtist} ${track.title || ""}`.trim();
      if (st.autoSearchedForId !== track.id) {
        st.autoSearchedForId = track.id;
        st.query = defaultQuery;
        st.results = [];
        st.error = "";
        st.tapActive = false;
        if (!entry && st.tab === "search" && checkAppOnline() && defaultQuery) {
          st.loading = true;
          requestOnlineLyricsSearch(track, defaultQuery).then((res) => {
            st.loading = false;
            if (res && res.ok) {
              st.results = Array.isArray(res.items) ? res.items : [];
              st.error = st.results.length === 0 ? "По этому запросу тексты не найдены — попробуйте уточнить название." : "";
            } else {
              st.error = (res && res.error) || "Не удалось выполнить поиск текста";
            }
            if (state.activeModal === "lyrics") renderModalContent(card, "lyrics");
          });
        }
      }

      const activeTab = st.tab;
      const syncParsed = parseAndSyncLyrics(entry, durMs);

      let tabBodyHtml = "";
      if (activeTab === "search") {
        const cardsHtml = (st.results || [])
          .map((it, idx) => {
            const durSec = Number(it.durationSec || 0);
            const diffSec = Number(it.durationDiffSec ?? -1);
            const durBadge =
              durSec > 0
                ? `<span class="lyr-chip ${
                    diffSec >= 0 && diffSec <= 4 ? "dur-exact" : "source"
                  }">${formatTime(durSec * 1000)}${
                    diffSec >= 0 ? (diffSec <= 3 ? " ✓ длина" : ` • Δ ${diffSec}с`) : ""
                  }</span>`
                : "";
            const showStretchBtn = it.isSynced && diffSec > 4 && durMs > 5000;
            return `
              <div class="lyr-cand-card">
                <div class="lyr-cand-top">
                  <div class="lyr-cand-titles">
                    <div class="lyr-cand-name">${escapeHtml(it.trackName || track.title)}</div>
                    <div class="lyr-cand-artist">${escapeHtml(
                      it.artistName || "Неизвестный исполнитель"
                    )}${it.albumName ? ` • ${escapeHtml(it.albumName)}` : ""}</div>
                  </div>
                </div>
                <div class="lyr-cand-badges">
                  <span class="lyr-chip ${it.isSynced ? "synced" : "plain"}">${
              it.isSynced ? "⏱ LRC синхрон" : "📄 Текст (авто-синхрон)"
            }</span>
                  <span class="lyr-chip source">${escapeHtml(it.source || "Онлайн")}</span>
                  ${durBadge}
                </div>
                ${
                  it.preview
                    ? `<div class="lyr-cand-preview">${escapeHtml(it.preview)}</div>`
                    : ""
                }
                <div class="row-actions-wrap" style="margin-top:2px;">
                  <button type="button" class="pill-btn accent" data-lyr-pick="${idx}">✓ Применить</button>
                  ${
                    showStretchBtn
                      ? `<button type="button" class="pill-btn" data-lyr-pick-fit="${idx}">🪄 Применить + подогнать под ${formatTime(
                          durMs
                        )}</button>`
                      : ""
                  }
                </div>
              </div>
            `;
          })
          .join("");

        tabBodyHtml = `
          <div class="dl-search-row" style="margin-bottom:8px;">
            <input id="lyr-online-q" type="search" class="search-box" value="${escapeHtml(
              st.query || defaultQuery
            )}" placeholder="Исполнитель — Название трека..." />
            <button type="button" class="pill-btn accent" id="btn-lyr-run-search">${
              st.loading ? "⏳..." : "Найти"
            }</button>
          </div>
          <div class="settings-card-desc" style="margin-bottom:6px;">
            Поиск по 5 базам текстов (<strong>LRCLIB</strong>, <strong>LrcAPI</strong>, <strong>YT Music</strong>, <strong>NetEase LRC</strong>, <strong>Lyrics.ovh</strong>) • длина вашего трека: <strong>${formatTime(
          durMs
        )}</strong>
          </div>
          ${
            st.loading
              ? `<div class="lyr-sync-card" style="text-align:center;">⏳ Ищем синхронные LRC и тексты песен...</div>`
              : st.error
              ? `<div class="lyr-sync-card">${escapeHtml(st.error)}</div>`
              : cardsHtml
              ? `<div class="lyr-cand-list">${cardsHtml}</div>`
              : `<div class="lyr-sync-card">Нажмите <strong>Найти</strong>, чтобы подобрать готовый синхронный LRC или обычный текст (он автоматически распределится по длительности ${formatTime(
                  durMs
                )}).</div>`
          }
        `;
      } else if (activeTab === "sync") {
        if (!entry || !entry.raw) {
          tabBodyHtml = `
            <div class="lyr-sync-card">
              <div class="lyr-sync-title">Сначала добавьте текст песни</div>
              <div class="lyr-sync-desc">Найдите текст во вкладке «Поиск онлайн» или вставьте свои строки во вкладке «Текст / .LRC», чтобы синхронизировать их с длиной трека (${formatTime(
                durMs
              )}).</div>
              <div class="row-actions-wrap">
                <button type="button" class="pill-btn accent" id="btn-sync-goto-search">🌐 Перейти к поиску</button>
                <button type="button" class="pill-btn" id="btn-sync-goto-edit">✎ Вставить текст</button>
              </div>
            </div>
          `;
        } else if (st.tapActive) {
          const snapNow = engine.getSnapshot();
          const totalTap = Math.max(1, st.tapLines.length);
          const doneDone = st.tapIndex >= st.tapLines.length;
          const pct = Math.min(100, Math.round((st.tapIndex / totalTap) * 100));
          const prevLine =
            st.tapIndex > 0
              ? `${formatLrcTag(st.tapStamps[st.tapIndex - 1])} ${
                  st.tapLines[st.tapIndex - 1]
                }`
              : "Слушайте песню и нажимайте кнопку в начале строки";
          const curLine = !doneDone
            ? st.tapLines[st.tapIndex]
            : "✓ Все строки размечены!";
          const nextLine =
            st.tapIndex + 1 < st.tapLines.length
              ? `Далее: ${st.tapLines[st.tapIndex + 1]}`
              : !doneDone
              ? "Последняя строка песни"
              : "Нажмите зелёную кнопку ниже для сохранения";

          tabBodyHtml = `
            <div class="lyr-sync-card" style="margin-bottom:0;">
              <div class="lyr-sync-title">◉ Живая разметка «Тайм-тап»</div>
              <div class="lyr-tap-stage">
                <div class="lyr-tap-progress-row">
                  <span id="lyr-tap-counter">Строка ${Math.min(
                    st.tapIndex + 1,
                    st.tapLines.length
                  )} / ${st.tapLines.length}</span>
                  <div class="lyr-tap-progress-track">
                    <div id="lyr-tap-prog-fill" class="lyr-tap-progress-fill" style="width:${pct}%"></div>
                  </div>
                  <span id="lyr-tap-live-clock" style="color:var(--accent);">${formatLrcTag(
                    snapNow.positionMs || 0
                  )} / ${formatTime(snapNow.durationMs || durMs)}</span>
                </div>
                <div class="lyr-tap-viewport">
                  <div id="lyr-tap-prev" class="lyr-tap-prev">${escapeHtml(prevLine)}</div>
                  <div class="lyr-tap-cur">
                    <div id="lyr-tap-cur-inner" class="lyr-tap-cur-inner">${escapeHtml(
                      curLine
                    )}</div>
                  </div>
                  <div id="lyr-tap-next" class="lyr-tap-next">${escapeHtml(nextLine)}</div>
                </div>
                <button type="button" class="lyr-tap-stamp-btn${
                  doneDone ? " is-done" : ""
                }" id="btn-lyr-tap-stamp">${
            doneDone
              ? "✓ Сохранить размеченный LRC"
              : "● Отметить начало строки"
          }</button>
                <div class="row-actions-wrap" style="justify-content:center;margin-top:9px;">
                  <button type="button" class="pill-btn" id="btn-lyr-tap-playpause">▶❚❚ Пауза</button>
                  <button type="button" class="pill-btn" id="btn-lyr-tap-back3">« −3с</button>
                  <button type="button" class="pill-btn" id="btn-lyr-tap-undo" ${
                    st.tapIndex === 0 ? "disabled" : ""
                  }>↩ Назад</button>
                  <button type="button" class="pill-btn accent" id="btn-lyr-tap-save-partial" ${
                    st.tapIndex === 0 ? "disabled" : ""
                  }>✓ Готово</button>
                  <button type="button" class="pill-btn danger" id="btn-lyr-tap-cancel">Отмена</button>
                </div>
              </div>
            </div>
          `;
        } else {
          const curMode = syncParsed.syncType;
          const offSec = ((entry.offsetMs || 0) / 1000).toFixed(1);
          const hasLrc = hasLrcTimestamps(entry.raw);
          const vocalBadge =
            Number.isFinite(entry.vocalStartMs) && entry.vocalStartMs >= 0
              ? ` • вход ${formatTime(entry.vocalStartMs)}`
              : "";

          tabBodyHtml = `
            <div class="lyr-sync-card">
              <div class="lyr-sync-title">Режим показа в Караоке</div>
              <div class="lyr-sync-desc">Выберите, как прокручивать строки во время воспроизведения:</div>
              <div class="lyr-mode-choices">
                ${
                  hasLrc
                    ? `<button type="button" class="pill-btn ${
                        curMode === "lrc" ? "accent" : ""
                      }" data-set-lmode="lrc">● Точный LRC</button>`
                    : ""
                }
                <button type="button" class="pill-btn ${
                  curMode === "auto" ? "accent" : ""
                }" data-set-lmode="auto">✦ Авто по слогам (${formatTime(durMs)}${vocalBadge})</button>
                <button type="button" class="pill-btn ${
                  curMode === "plain" ? "accent" : ""
                }" data-set-lmode="plain">≡ Статичный текст</button>
              </div>
            </div>

            <div class="lyr-sync-card">
              <div class="lyr-sync-title">Умная авто-синхронизация (${formatTime(
                durMs
              )})</div>
              <div class="lyr-sync-desc">
                ${
                  hasLrc
                    ? "Адаптирует [мм:сс] таймкоды под длительность вашего файла либо сдвигает весь текст."
                    : "Раскладывает строки по слогам, знакам препинания и паузам между куплетами. Нажмите «◉ Вход вокала» в момент начала пения для идеального попадания!"
                }
              </div>
              <div class="row-actions-wrap">
                <button type="button" class="pill-btn accent" id="btn-lyr-bake-duration">✦ ${
                  hasLrc
                    ? `Подогнать LRC под ${formatTime(durMs)}`
                    : `Создать [мм:сс] по слогам`
                }</button>
                <button type="button" class="pill-btn" id="btn-lyr-mark-vocal-start" title="Отметить текущую секунду плеера как момент вступления вокала">◉ Вход вокала (сейчас)</button>
              </div>
              <div class="row-actions-wrap" style="margin-top:8px;align-items:center;">
                <span style="font-size:11.5px;color:var(--text-muted);">Сдвиг тайминга: <strong>${
                  (entry.offsetMs || 0) > 0 ? "+" : ""
                }${offSec} сек</strong></span>
                <button type="button" class="pill-btn" id="btn-lyr-modal-off-minus">−0.5с</button>
                <button type="button" class="pill-btn" id="btn-lyr-modal-off-zero">0.0с</button>
                <button type="button" class="pill-btn" id="btn-lyr-modal-off-plus">+0.5с</button>
              </div>
            </div>

            <div class="lyr-sync-card">
              <div class="lyr-sync-title">◉ Ручная разметка «Тайм-тап» под музыку</div>
              <div class="lyr-sync-desc">Неподвижное окно без скачков интерфейса: строки плавно сменяются прямо перед глазами, пока вы нажимаете кнопку в ритм.</div>
              <button type="button" class="pill-btn accent" id="btn-lyr-start-tap">▶ Начать разметку под музыку</button>
            </div>
          `;
        }
      } else {
        const rawVal = entry ? entry.raw : "";
        tabBodyHtml = `
          <div class="row-actions-wrap" style="margin-bottom:8px;">
            <button type="button" class="pill-btn" id="btn-lyr-import-file">📂 Импорт .lrc / .txt</button>
            ${
              rawVal
                ? `<button type="button" class="pill-btn" id="btn-lyr-strip-tags">🧹 Убрать [мм:сс]</button>
                   <button type="button" class="pill-btn danger" id="btn-lyr-clear-all">🗑 Удалить</button>`
                : ""
            }
          </div>
          <textarea id="textarea-lyrics" class="lyrics-box" style="min-height:210px;" placeholder="Вставьте обычный текст песни или строки с таймкодами [00:12.50]... Обычный текст автоматически синхронизируется с длиной трека!">${escapeHtml(
            rawVal
          )}</textarea>
        `;
      }

      card.innerHTML = `
        <div class="modal-title-row">
          <span class="modal-heading">Текст песни и караоке</span>
          <button class="modal-close-x" id="lyr-close">✕</button>
        </div>
        <div class="modal-scroll-inner">
          <div class="settings-card-desc mb-8"><strong>${escapeHtml(
            track.title
          )}</strong> — ${escapeHtml(track.artist)}</div>
          <div class="lyr-studio-seg">
            <button type="button" class="lyr-studio-tab-btn ${
              activeTab === "search" ? "active" : ""
            }" data-lyr-tab="search">✦ Поиск</button>
            <button type="button" class="lyr-studio-tab-btn ${
              activeTab === "sync" ? "active" : ""
            }" data-lyr-tab="sync">◉ Синхрон.</button>
            <button type="button" class="lyr-studio-tab-btn ${
              activeTab === "edit" ? "active" : ""
            }" data-lyr-tab="edit">✎ Текст / LRC</button>
          </div>
          ${tabBodyHtml}
        </div>
        ${
          activeTab === "edit"
            ? `<div class="modal-sticky-footer">
                 <button class="primary-wide-btn" id="btn-save-lyrics">✓ Сохранить текст песни</button>
               </div>`
            : ""
        }
      `;

      document.getElementById("lyr-close")?.addEventListener("click", () => {
        st.tapActive = false;
        closeModal();
      });

      card.querySelectorAll("[data-lyr-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          haptic();
          st.tab = btn.dataset.lyrTab;
          st.tapActive = false;
          renderModalContent(card, "lyrics");
        });
      });

      // --- Search Tab Handlers ---
      const triggerModalSearch = () => {
        const qVal = (document.getElementById("lyr-online-q")?.value || "").trim();
        st.query = qVal;
        st.loading = true;
        st.error = "";
        renderModalContent(card, "lyrics");
        requestOnlineLyricsSearch(track, qVal).then((res) => {
          st.loading = false;
          if (res && res.ok) {
            st.results = Array.isArray(res.items) ? res.items : [];
            st.error =
              st.results.length === 0
                ? "Ничего не найдено — попробуйте упростить запрос (только название или исполнитель)."
                : "";
          } else {
            st.error = (res && res.error) || "Ошибка соединения при поиске текста";
          }
          if (state.activeModal === "lyrics") renderModalContent(card, "lyrics");
        });
      };

      document
        .getElementById("btn-lyr-run-search")
        ?.addEventListener("click", triggerModalSearch);
      document
        .getElementById("lyr-online-q")
        ?.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            triggerModalSearch();
          }
        });

      const applyCandidate = (idx, fitToDuration) => {
        const cand = st.results[idx];
        if (!cand) return;
        haptic();
        let rawText = cand.isSynced ? cand.syncedLyrics : cand.plainLyrics;
        if (!rawText) return;
        if (fitToDuration) {
          rawText = buildFittedLrcForDuration(rawText, durMs);
        }
        const syncedNow = hasLrcTimestamps(rawText);
        setTrackLyricsEntry(track, {
          raw: rawText,
          mode: syncedNow ? "lrc" : "auto",
          offsetMs: 0,
          source: cand.source || "Онлайн"
        });
        state.playerLyricsOpen = true;
        renderNowPlayingMeta();
        closeModal();
        showToast(
          syncedNow
            ? `✓ Применён синхронный LRC (${cand.source || "Онлайн"})`
            : `✓ Текст загружен и синхронизирован по длине (${formatTime(durMs)})`
        );
      };

      card.querySelectorAll("[data-lyr-pick]").forEach((btn) => {
        btn.addEventListener("click", () =>
          applyCandidate(parseInt(btn.dataset.lyrPick, 10), false)
        );
      });
      card.querySelectorAll("[data-lyr-pick-fit]").forEach((btn) => {
        btn.addEventListener("click", () =>
          applyCandidate(parseInt(btn.dataset.lyrPickFit, 10), true)
        );
      });

      // --- Sync Tab Handlers ---
      document.getElementById("btn-sync-goto-search")?.addEventListener("click", () => {
        st.tab = "search";
        renderModalContent(card, "lyrics");
      });
      document.getElementById("btn-sync-goto-edit")?.addEventListener("click", () => {
        st.tab = "edit";
        renderModalContent(card, "lyrics");
      });

      card.querySelectorAll("[data-set-lmode]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (!entry) return;
          haptic();
          const m = btn.dataset.setLmode;
          const nextRaw = m === "auto" ? stripLrcTimestamps(entry.raw) : entry.raw;
          setTrackLyricsEntry(track, {
            raw: nextRaw || entry.raw,
            mode: m,
            offsetMs: entry.offsetMs || 0,
            source: entry.source || ""
          });
          renderNowPlayingMeta();
          renderModalContent(card, "lyrics");
        });
      });

      document.getElementById("btn-lyr-bake-duration")?.addEventListener("click", () => {
        if (!entry) return;
        haptic();
        const fitted = buildFittedLrcForDuration(
          entry.raw,
          durMs,
          entry.vocalStartMs
        );
        if (!fitted) return;
        setTrackLyricsEntry(track, {
          raw: fitted,
          mode: "lrc",
          offsetMs: 0,
          vocalStartMs: entry.vocalStartMs,
          source: entry.source ? `${entry.source} • По слогам` : "Авто-ритм"
        });
        renderNowPlayingMeta();
        renderModalContent(card, "lyrics");
        showToast(`✓ Таймкоды разложены по слогам (${formatTime(durMs)})`);
      });

      document.getElementById("btn-lyr-mark-vocal-start")?.addEventListener("click", () => {
        if (!entry) return;
        haptic();
        const snapNow = engine.getSnapshot();
        const curMs =
          snapNow.track && snapNow.track.id === track.id
            ? Math.max(0, Math.round(snapNow.positionMs || 0))
            : 0;
        const plainBase = stripLrcTimestamps(entry.raw) || entry.raw;
        const fitted = buildFittedLrcForDuration(plainBase, durMs, curMs);
        setTrackLyricsEntry(track, {
          raw: fitted || entry.raw,
          mode: fitted ? "lrc" : "auto",
          offsetMs: 0,
          vocalStartMs: curMs,
          source: entry.source || "Авто-ритм"
        });
        state.playerLyricsOpen = true;
        renderNowPlayingMeta();
        renderModalContent(card, "lyrics");
        showToast(`🎤 Вход вокала зафиксирован на ${formatTime(curMs)}!`);
      });

      const shiftModalOffset = (deltaMs, reset = false) => {
        if (!entry) return;
        haptic();
        const nextOff = reset ? 0 : Math.max(-15000, Math.min(15000, (entry.offsetMs || 0) + deltaMs));
        setTrackLyricsEntry(track, {
          raw: entry.raw,
          mode: entry.mode,
          offsetMs: nextOff,
          vocalStartMs: entry.vocalStartMs,
          source: entry.source
        });
        renderNowPlayingMeta();
        renderModalContent(card, "lyrics");
      };
      document
        .getElementById("btn-lyr-modal-off-minus")
        ?.addEventListener("click", () => shiftModalOffset(-500));
      document
        .getElementById("btn-lyr-modal-off-plus")
        ?.addEventListener("click", () => shiftModalOffset(500));
      document
        .getElementById("btn-lyr-modal-off-zero")
        ?.addEventListener("click", () => shiftModalOffset(0, true));

      // Live Stationary Tap-Sync Studio (Zero Layout Shift!)
      document.getElementById("btn-lyr-start-tap")?.addEventListener("click", () => {
        if (!entry) return;
        haptic();
        const cleanLines = stripLrcTimestamps(entry.raw)
          .split("\n")
          .map((s) => s.trim())
          .filter((s) => Boolean(s) && !isLyricsSectionTagOnly(s));
        if (cleanLines.length === 0) {
          showToast("В тексте нет строк для разметки");
          return;
        }
        st.tapActive = true;
        st.tapLines = cleanLines;
        st.tapStamps = [];
        st.tapIndex = 0;

        const snapNow = engine.getSnapshot();
        if (!snapNow.track || snapNow.track.id !== track.id) {
          const all = getAllTracks();
          const idx = all.findIndex((t) => t.id === track.id);
          if (idx >= 0) {
            engine.setQueueAndPlay(all, idx, true);
          } else {
            engine.setQueueAndPlay([track], 0, true);
          }
        } else {
          engine.seekTo(0);
          if (!snapNow.playing) engine.play();
        }
        renderModalContent(card, "lyrics");
      });

      const syncTapDomInPlace = (animateStep = true) => {
        const total = Math.max(1, st.tapLines.length);
        const done = st.tapIndex >= st.tapLines.length;
        const pct = Math.min(100, Math.round((st.tapIndex / total) * 100));

        const counterEl = document.getElementById("lyr-tap-counter");
        if (counterEl) {
          counterEl.textContent = `Строка ${Math.min(
            st.tapIndex + 1,
            st.tapLines.length
          )} / ${st.tapLines.length}`;
        }
        const progEl = document.getElementById("lyr-tap-prog-fill");
        if (progEl) progEl.style.width = `${pct}%`;

        const prevEl = document.getElementById("lyr-tap-prev");
        if (prevEl) {
          prevEl.textContent =
            st.tapIndex > 0
              ? `${formatLrcTag(st.tapStamps[st.tapIndex - 1])} ${
                  st.tapLines[st.tapIndex - 1]
                }`
              : "Слушайте песню и нажимайте кнопку в начале строки";
        }

        const curInner = document.getElementById("lyr-tap-cur-inner");
        if (curInner) {
          curInner.textContent = !done
            ? st.tapLines[st.tapIndex]
            : "✓ Все строки размечены!";
          if (animateStep) {
            curInner.classList.remove("tap-step-anim");
            void curInner.offsetWidth;
            curInner.classList.add("tap-step-anim");
          }
        }

        const nextEl = document.getElementById("lyr-tap-next");
        if (nextEl) {
          nextEl.textContent =
            st.tapIndex + 1 < st.tapLines.length
              ? `Далее: ${st.tapLines[st.tapIndex + 1]}`
              : !done
              ? "Последняя строка песни"
              : "Нажмите зелёную кнопку ниже для сохранения";
        }

        const stampBtn = document.getElementById("btn-lyr-tap-stamp");
        if (stampBtn) {
          stampBtn.classList.toggle("is-done", done);
          stampBtn.textContent = done
            ? "✓ Сохранить размеченный LRC"
            : "● Отметить начало строки";
        }

        const undoBtn = document.getElementById("btn-lyr-tap-undo");
        if (undoBtn) undoBtn.disabled = st.tapIndex === 0;
        const savePartBtn = document.getElementById("btn-lyr-tap-save-partial");
        if (savePartBtn) savePartBtn.disabled = st.tapIndex === 0;
      };

      const finalizeTapSync = () => {
        haptic();
        const stampedCount = st.tapIndex;
        if (stampedCount === 0) return;
        const linesOut = [];
        let remAuto = [];
        if (stampedCount < st.tapLines.length) {
          const lastMs = st.tapStamps[stampedCount - 1] || 0;
          const nextVocalStart = Math.min(durMs - 2000, lastMs + 2800);
          remAuto = computeAutoDistributedLines(
            st.tapLines.slice(stampedCount).join("\n"),
            durMs,
            0,
            nextVocalStart
          );
        }
        for (let i = 0; i < st.tapLines.length; i++) {
          if (i < stampedCount) {
            linesOut.push(`${formatLrcTag(st.tapStamps[i])} ${st.tapLines[i]}`);
          } else {
            const autoItem = remAuto[i - stampedCount];
            const fallbackMs =
              (st.tapStamps[stampedCount - 1] || 0) + (i - stampedCount + 1) * 3100;
            linesOut.push(
              `${formatLrcTag(autoItem ? autoItem.timeMs : fallbackMs)} ${st.tapLines[i]}`
            );
          }
        }
        st.tapActive = false;
        setTrackLyricsEntry(track, {
          raw: linesOut.join("\n"),
          mode: "lrc",
          offsetMs: 0,
          source: "Тайм-тап"
        });
        state.playerLyricsOpen = true;
        renderNowPlayingMeta();
        renderModalContent(card, "lyrics");
        showToast("✓ Живая синхронизация сохранена!");
      };

      document.getElementById("btn-lyr-tap-stamp")?.addEventListener("click", () => {
        if (st.tapIndex >= st.tapLines.length) {
          finalizeTapSync();
          return;
        }
        haptic();
        const snapNow = engine.getSnapshot();
        const stampedMs = Math.max(0, (snapNow.positionMs || 0) - 110);
        st.tapStamps[st.tapIndex] = stampedMs;
        st.tapIndex++;
        syncTapDomInPlace(true);
      });

      document
        .getElementById("btn-lyr-tap-save-partial")
        ?.addEventListener("click", finalizeTapSync);

      document.getElementById("btn-lyr-tap-undo")?.addEventListener("click", () => {
        if (st.tapIndex > 0) {
          haptic();
          st.tapIndex--;
          const prevMs = st.tapIndex > 0 ? Math.max(0, st.tapStamps[st.tapIndex - 1] - 1500) : 0;
          engine.seekTo(prevMs);
          syncTapDomInPlace(true);
        }
      });

      document.getElementById("btn-lyr-tap-back3")?.addEventListener("click", () => {
        haptic();
        engine.skipSeconds(-3);
      });

      document.getElementById("btn-lyr-tap-playpause")?.addEventListener("click", () => {
        haptic();
        engine.togglePlay();
      });

      document.getElementById("btn-lyr-tap-cancel")?.addEventListener("click", () => {
        st.tapActive = false;
        renderModalContent(card, "lyrics");
      });

      // --- Edit / .LRC Tab Handlers ---
      document.getElementById("btn-lyr-import-file")?.addEventListener("click", () => {
        const inp = document.getElementById("lyrics-file-input");
        if (inp) {
          inp.value = "";
          inp.dataset.targetTrackId = track.id;
          inp.click();
        }
      });

      document.getElementById("btn-lyr-strip-tags")?.addEventListener("click", () => {
        const ta = document.getElementById("textarea-lyrics");
        if (ta) {
          ta.value = stripLrcTimestamps(ta.value);
        }
      });

      document.getElementById("btn-lyr-clear-all")?.addEventListener("click", () => {
        haptic();
        setTrackLyricsEntry(track, null);
        renderNowPlayingMeta();
        closeModal();
        showToast("Текст песни удалён");
      });

      document.getElementById("btn-save-lyrics")?.addEventListener("click", () => {
        const val = (document.getElementById("textarea-lyrics")?.value || "").trim();
        if (!val) {
          setTrackLyricsEntry(track, null);
          renderNowPlayingMeta();
          closeModal();
          showToast("Текст очищен");
          return;
        }
        const isLrc = hasLrcTimestamps(val);
        setTrackLyricsEntry(track, {
          raw: val,
          mode: isLrc ? "lrc" : "auto",
          offsetMs: entry ? entry.offsetMs || 0 : 0,
          source: entry && entry.source ? entry.source : "Вручную"
        });
        state.playerLyricsOpen = true;
        renderNowPlayingMeta();
        closeModal();
        showToast(
          isLrc
            ? "✓ LRC-текст сохранён"
            : `✓ Текст сохранён и синхронизирован по длине (${formatTime(durMs)})`
        );
      });
    } else if (type === "aboutUs") {
      const appVer = window.SONORA_APP_VERSION || "1.9.56";
      const buildNum =
        window.SONORA_REAL_BUILD_COUNT ||
        (Array.isArray(window.SONORA_CHANGELOG) ? window.SONORA_CHANGELOG.length : 64);
      const isEn = state.prefs.language === "en";
      card.innerHTML = isEn
        ? `
        <div class="modal-title-row">
          <span class="modal-heading">About Us</span>
          <button class="modal-close-x" id="about-close-x" aria-label="Close">✕</button>
        </div>
        <div class="modal-scroll-inner about-modal-scroll">
          <div class="about-hero-card">
            <img src="${escapeHtml(getActiveAppLogoSrc())}" alt="Sonora" class="about-hero-logo" />
            <div class="about-hero-texts">
              <div class="about-hero-title-row">
                <span class="about-hero-name">Sonora Player</span>
                <span class="about-ver-chip">v${escapeHtml(appVer)} • #${buildNum}</span>
              </div>
              <div class="about-hero-tagline">
                A bespoke music player for Android, born from live dialogue and collaborative craftsmanship between a human creator and an AI agent.
              </div>
            </div>
          </div>

          <div class="about-person-card">
            <div class="about-person-head">
              <div class="about-role-icon creator">
                <svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor">
                  <path d="M3 18h18v2H3v-2zm0-2L5.5 7l4.5 4 2-6 2 6 4.5-4L21 16H3z"/>
                </svg>
              </div>
              <div>
                <div class="about-person-name">Lord of damn</div>
                <div class="about-person-role">Creator • Product &amp; Visual Director</div>
              </div>
            </div>
            <p class="about-person-desc">
              Creator of the vision and driving force behind <strong>Sonora</strong>. <strong>Lord of damn</strong> shaped the character, aesthetics, and ergonomics of the player from the very first build to its finest touches:
            </p>
            <ul class="about-Check-list">
              <li>Refined interface architecture, balanced bottom navigation with Downloads right at the center, and active folder queue bars in the Library.</li>
              <li>Multi-source music search &amp; downloading across 5 catalogs (<strong>YouTube Music</strong>, <strong>Hitmotop</strong>, <strong>Bandcamp</strong>, <strong>Archive.org</strong> &amp; <strong>SoundCloud</strong>) with live previewing, embedded square artwork, and accurate OST discovery.</li>
              <li>Tactile playback details: clean borderless transport controls, dice shuffle indicator, interactive Vinyl &amp; optical CD turntables, Karaoke lyrics stage, and smart zero-volume auto-pause.</li>
              <li>Art direction for illustrated themes including <strong>Scarlet Forest</strong> (inspired by <em>Deltarune</em>) and <strong>Sunny Beach</strong>, plus hands-on real-device testing of every single build.</li>
            </ul>
          </div>

          <div class="about-person-card">
            <div class="about-person-head">
              <div class="about-role-icon agent" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                  <path d="M12 2.5L14.65 9.35L21.5 12L14.65 14.65L12 21.5L9.35 14.65L2.5 12L9.35 9.35Z"/>
                </svg>
              </div>
              <div>
                <div class="about-person-name">Arena.ai Agent</div>
                <div class="about-person-role">AI Co-Author &amp; Engineer • Arena.ai Agent Mode</div>
              </div>
            </div>
            <p class="about-person-desc">
              A helpful agent on <strong>Arena.ai</strong> that turned every idea, sketch, and refinement from <strong>Lord of damn</strong> into clean native code, audio DSP, and graphics.
            </p>
            <ul class="about-Check-list">
              <li>Native Android core (<code>MainActivity</code>, background <code>MusicService</code>, system <code>MediaSession</code> shade, 5-band Equalizer, <code>BassBoost</code>, and extended loudness gain).</li>
              <li>Parallel streaming engine <code>OnlineAudioManager</code> for multi-catalog search, HTTP Range previewing, synced lyrics lookup, and verified MP3 / FLAC / M4A saving.</li>
              <li>Responsive 360px mobile UI, custom artwork rendering, multi-language localization, and automated cryptographically signed APK builds.</li>
            </ul>
          </div>

          <div class="about-person-card platform">
            <div class="about-person-head">
              <div class="about-role-icon arena" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor">
                  <path d="M13.5 2L5 13.2h5.8L9.8 22L19 10.6h-5.9L13.5 2z"/>
                </svg>
              </div>
              <div>
                <div class="about-person-name">Arena.ai Platform</div>
                <div class="about-person-role">Agentic Development Environment • arena.ai</div>
              </div>
            </div>
            <p class="about-person-desc">
              The entire <strong>Sonora</strong> project from the first line of code to signed installable <code>.apk</code> releases was built in <strong>Agent Mode</strong> on <strong>arena.ai</strong>, combining different models with a persistent workspace sandbox, Android SDK build tools (<code>aapt2</code>, <code>javac</code>, <code>d8</code>, <code>apksigner</code>), image generation, and live previewing.
            </p>
          </div>

          <div class="about-person-card">
            <div class="about-person-name" style="margin-bottom:4px;">License &amp; Disclaimer • GNU GPL v3.0</div>
            <p class="about-person-desc" style="margin:0;">
              <strong>Copyright © 2026 Lord of damn (1000OfDead).</strong> Distributed free and open-source <strong>"AS IS"</strong> without warranty of any kind under the <strong>GNU General Public License v3.0</strong> (Sections 15–17). Sonora hosts zero media files; all network lookups run locally at the user's initiative and responsibility. Modifications must preserve original authorship and clearly mark changes.
            </p>
          </div>

          <div class="about-footer-signature">
            <span>Crafted for the love of great music • 2026</span>
            <strong>Lord of damn × Arena.ai Agent • arena.ai</strong>
          </div>
        </div>
        <div class="modal-sticky-footer">
          <button class="primary-wide-btn" id="about-done-btn" type="button">Close</button>
        </div>
      `
        : `
        <div class="modal-title-row">
          <span class="modal-heading">О нас</span>
          <button class="modal-close-x" id="about-close-x" aria-label="Закрыть">✕</button>
        </div>
        <div class="modal-scroll-inner about-modal-scroll">
          <div class="about-hero-card">
            <img src="${escapeHtml(getActiveAppLogoSrc())}" alt="Sonora" class="about-hero-logo" />
            <div class="about-hero-texts">
              <div class="about-hero-title-row">
                <span class="about-hero-name">Sonora Player</span>
                <span class="about-ver-chip">v${escapeHtml(appVer)} • #${buildNum}</span>
              </div>
              <div class="about-hero-tagline">
                Авторский музыкальный плеер для Android, рождённый в живом диалоге и совместной разработке человека и ИИ-агента.
              </div>
            </div>
          </div>

          <div class="about-person-card">
            <div class="about-person-head">
              <div class="about-role-icon creator">
                <svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor">
                  <path d="M3 18h18v2H3v-2zm0-2L5.5 7l4.5 4 2-6 2 6 4.5-4L21 16H3z"/>
                </svg>
              </div>
              <div>
                <div class="about-person-name">Lord of damn</div>
                <div class="about-person-role">Автор идеи • Продуктовый и визуальный директор</div>
              </div>
            </div>
            <p class="about-person-desc">
              Создатель концепции и главный вдохновитель <strong>Sonora</strong>. Именно <strong>Lord of damn</strong> определил характер, эстетику и эргономику плеера от самой первой сборки до финальных штрихов:
            </p>
            <ul class="about-Check-list">
              <li>Выверенный стиль интерфейса <strong>v1.4.0</strong>, удобная нижняя навигация с разделом загрузки ровно по центру и плашка активных очередей в Медиатеке.</li>
              <li>Мультипоиск и скачивание музыки по 5 источникам (<strong>YouTube Music</strong>, <strong>Hitmotop</strong>, <strong>Bandcamp</strong>, <strong>Archive.org</strong> и <strong>SoundCloud</strong>) с предварительным прослушиванием, вшиванием квадратной обложки в файл и точным поиском любимых OST.</li>
              <li>Живые детали управления: минималистичные кнопки перемотки без лишних рамок, круглые режимы с кубиком перемешивания, ровная виниловая пластинка и умная пауза на нулевой громкости с автовозвратом от 1 единицы.</li>
              <li>Художественное направление и референсы для живописных тем <strong>Scarlet Forest</strong> (по мотивам <em>Deltarune</em>) и <strong>Sunny Beach</strong>, а также личное тестирование каждой сборки на реальном устройстве.</li>
            </ul>
          </div>

          <div class="about-person-card">
            <div class="about-person-head">
              <div class="about-role-icon agent" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                  <path d="M12 2.5L14.65 9.35L21.5 12L14.65 14.65L12 21.5L9.35 14.65L2.5 12L9.35 9.35Z"/>
                </svg>
              </div>
              <div>
                <div class="about-person-name">Агент Arena.ai</div>
                <div class="about-person-role">ИИ-соавтор и инженер • Arena.ai Agent Mode</div>
              </div>
            </div>
            <p class="about-person-desc">
              Полезный агент на платформе <strong>Arena.ai</strong>, превративший каждую идею, эскиз и замечание <strong>Lord of damn</strong> в чистый нативный код, звук и графику.
            </p>
            <ul class="about-Check-list">
              <li>Нативное Android-ядро (<code>MainActivity</code>, фоновый <code>MusicService</code>, системная шторка <code>MediaSession</code>, 5-полосный эквалайзер, <code>BassBoost</code> и усиление громкости).</li>
              <li>Потоковый мультидвижок <code>OnlineAudioManager</code> для параллельного поиска, предпрослушивания (HTTP Range), синхронизированных текстов и сохранения треков в MP3 / FLAC / AAC с проверкой целостности.</li>
              <li>Отзывчивый интерфейс, перерисовка растровых иллюстраций и автоматическая сборка криптографически подписанных APK-пакетов.</li>
            </ul>
          </div>

          <div class="about-person-card platform">
            <div class="about-person-head">
              <div class="about-role-icon arena" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor">
                  <path d="M13.5 2L5 13.2h5.8L9.8 22L19 10.6h-5.9L13.5 2z"/>
                </svg>
              </div>
              <div>
                <div class="about-person-name">Платформа Arena.ai</div>
                <div class="about-person-role">Среда агентной разработки • arena.ai</div>
              </div>
            </div>
            <p class="about-person-desc">
              Весь проект <strong>Sonora</strong> от первой строчки кода до готовых установочных <code>.apk</code> был написан и собран в режиме <strong>Agent Mode</strong> на платформе <strong>arena.ai</strong>. В этом режиме используются различные модели в связке с общей файловой песочницей, инструментами Android SDK (<code>aapt2</code>, <code>javac</code>, <code>d8</code>, <code>apksigner</code>), генерацией изображений и мгновенным живым превью.
            </p>
          </div>

          <div class="about-person-card">
            <div class="about-person-name" style="margin-bottom:4px;">Лицензия и отказ от ответственности • GNU GPL v3.0</div>
            <p class="about-person-desc" style="margin:0;">
              <strong>Copyright © 2026 Lord of damn (1000OfDead).</strong> Распространяется бесплатно с открытым кодом на условиях <strong>GNU General Public License v3.0</strong> («КАК ЕСТЬ», разделы 15–17). Sonora не хранит и не размещает медиафайлы на серверах; все сетевые запросы выполняются локально по инициативе и под ответственность пользователя. При модификациях обязательно сохранение авторства и пометка внесённых изменений.
            </p>
          </div>

          <div class="about-footer-signature">
            <span>Сделано с любовью к хорошей музыке • 2026</span>
            <strong>Lord of damn × Агент Arena.ai • arena.ai</strong>
          </div>
        </div>
        <div class="modal-sticky-footer">
          <button class="primary-wide-btn" id="about-done-btn" type="button">Закрыть</button>
        </div>
      `;

      document.getElementById("about-close-x")?.addEventListener("click", closeModal);
      document.getElementById("about-done-btn")?.addEventListener("click", closeModal);
      return;
    }

    if (type === "yandexAuth") {
      const isEn = isAppEnglish();
      const st = state.dl.ymStatus || {};
      const oauthUrl =
        "https://oauth.yandex.ru/authorize?response_type=token&client_id=23cabbbdc6cd418abb4b39c32c41195d";

      card.innerHTML = isEn
        ? `
        <div class="modal-title-row">
          <span class="modal-heading">Yandex Music (Hybrid Mode)</span>
          <button class="modal-close-x" id="ym-auth-close-x" aria-label="Close">✕</button>
        </div>
        <div class="modal-scroll-inner" style="display:flex;flex-direction:column;gap:10px;">
          <div class="dl-security-banner" style="margin:0;">
            <span class="dl-sec-shield">${st.hasToken ? "🟢" : "🟡"}</span>
            <div class="dl-sec-texts">
              <div class="dl-sec-title">${
                st.hasToken
                  ? `Direct OAuth Connected${st.login ? ` (${escapeHtml(st.login)})` : st.masked ? ` (${escapeHtml(st.masked)})` : ""}`
                  : "Smart Bridge Active (No Login Needed)"
              }</div>
              <div class="dl-sec-sub">
                Without a token, Sonora fetches official Yandex Music metadata &amp; cover art and downloads the full track via open mirrors. With a personal OAuth token (and Yandex Plus), Sonora downloads full 320 kbps audio directly from Yandex servers.
              </div>
            </div>
          </div>

          <div style="font-size:12px;color:var(--text-muted);line-height:1.45;">
            <strong>Optional OAuth token:</strong> Tap <em>Get Token</em>, sign in to Yandex, and copy either the token (<code>y0_...</code>) or the entire redirect URL containing <code>#access_token=...</code> — Sonora extracts it automatically and stores it only on your device.
          </div>

          <a href="${oauthUrl}" target="_blank" rel="noopener noreferrer" class="pill-btn" style="justify-content:center;text-decoration:none;text-align:center;">
            🔑 Open Yandex OAuth Page (Get Token)
          </a>

          <input
            type="password"
            id="ym-token-modal-input"
            class="ym-modal-token-input"
            placeholder="y0_AgAAAA... or https://music.yandex.ru/#access_token=..."
            autocomplete="off"
          />

          <div id="ym-auth-modal-feedback" style="font-size:12px;color:var(--text-muted);min-height:16px;"></div>
        </div>
        <div class="modal-sticky-footer" style="display:flex;gap:8px;">
          ${
            st.hasToken
              ? `<button class="pill-btn" id="ym-btn-clear-token" type="button" style="flex:1;justify-content:center;">🗑 Remove Token</button>`
              : ""
          }
          <button class="primary-wide-btn" id="ym-btn-save-token" type="button" style="flex:1.4;">💾 Save &amp; Verify</button>
        </div>
      `
        : `
        <div class="modal-title-row">
          <span class="modal-heading">Яндекс Музыка (Гибрид)</span>
          <button class="modal-close-x" id="ym-auth-close-x" aria-label="Закрыть">✕</button>
        </div>
        <div class="modal-scroll-inner" style="display:flex;flex-direction:column;gap:10px;">
          <div class="dl-security-banner" style="margin:0;">
            <span class="dl-sec-shield">${st.hasToken ? "🟢" : "🟡"}</span>
            <div class="dl-sec-texts">
              <div class="dl-sec-title">${
                st.hasToken
                  ? `Прямой OAuth подключён${st.login ? ` (${escapeHtml(st.login)})` : st.masked ? ` (${escapeHtml(st.masked)})` : ""}`
                  : "Активен «Умный мост» (без входа)"
              }</div>
              <div class="dl-sec-sub">
                Без токена Sonora берёт точные названия, альбомы, плейлисты и обложки с Яндекс Музыки и скачивает полную версию через открытые источники. С личным OAuth-токеном (и подпиской Плюс) идёт прямая загрузка 320 kbps с серверов Яндекса.
              </div>
            </div>
          </div>

          <div style="font-size:12px;color:var(--text-muted);line-height:1.45;">
            <strong>Как получить токен (по желанию):</strong> нажмите кнопку ниже, войдите в Яндекс и скопируйте либо сам токен (<code>y0_...</code>), либо целиком адресную строку с <code>#access_token=...</code>. Токен хранится строго локально на вашем устройстве.
          </div>

          <a href="${oauthUrl}" target="_blank" rel="noopener noreferrer" class="pill-btn" style="justify-content:center;text-decoration:none;text-align:center;">
            🔑 Получить OAuth-токен Яндекс Музыки
          </a>

          <input
            type="password"
            id="ym-token-modal-input"
            class="ym-modal-token-input"
            placeholder="y0_AgAAAA... или ссылка с #access_token=..."
            autocomplete="off"
          />

          <div id="ym-auth-modal-feedback" style="font-size:12px;color:var(--text-muted);min-height:16px;"></div>
        </div>
        <div class="modal-sticky-footer" style="display:flex;gap:8px;">
          ${
            st.hasToken
              ? `<button class="pill-btn" id="ym-btn-clear-token" type="button" style="flex:1;justify-content:center;">🗑 Удалить токен</button>`
              : ""
          }
          <button class="primary-wide-btn" id="ym-btn-save-token" type="button" style="flex:1.4;">💾 Сохранить и проверить</button>
        </div>
      `;

      document.getElementById("ym-auth-close-x")?.addEventListener("click", closeModal);

      document.getElementById("ym-btn-clear-token")?.addEventListener("click", () => {
        haptic();
        verifyAndSaveYandexToken("", () => {
          closeModal();
          showToast(
            isEn
              ? "Token removed • Switched to Smart Bridge mode"
              : "Токен удалён • Включён режим «Умный мост»"
          );
        });
      });

      document.getElementById("ym-btn-save-token")?.addEventListener("click", () => {
        haptic();
        const inp = document.getElementById("ym-token-modal-input");
        const fb = document.getElementById("ym-auth-modal-feedback");
        const val = sanitizeYmOAuthTokenInput(inp ? inp.value : "");
        if (!val || val.length < 12) {
          if (fb) {
            fb.style.color = "#EF4444";
            fb.textContent = isEn
              ? "Paste a valid y0_... token or #access_token=... URL"
              : "Вставьте корректный токен y0_... или адрес с #access_token=...";
          }
          return;
        }
        if (fb) {
          fb.style.color = "var(--text-muted)";
          fb.textContent = isEn ? "Verifying Yandex account..." : "Проверяем аккаунт Яндекс Музыки...";
        }
        verifyAndSaveYandexToken(val, (res) => {
          if (res && (res.rejected || res.valid === false || res.ok === false)) {
            if (fb) {
              fb.style.color = "#EF4444";
              fb.textContent =
                res.error ||
                (isEn ? "Token rejected by Yandex API" : "Яндекс отклонил этот токен");
            }
            return;
          }
          closeModal();
          const plusMsg =
            res && res.hasPlus
              ? isEn
                ? " (Yandex Plus 320 kbps active)"
                : " (Подписка Плюс • 320 kbps)"
              : "";
          showToast(
            isEn
              ? `✓ Yandex OAuth saved${plusMsg}`
              : `✓ Токен Яндекс Музыки подключён${plusMsg}`
          );
        });
      });
    }
  }

  function formatDb(pct) {
    const db = ((pct / 100) * 12).toFixed(1);
    return (pct > 0 ? "+" : "") + db;
  }

  function pluralizeTracks(n) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return "трек";
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return "трека";
    return "треков";
  }

  // ==================== VISUALIZER LOOP ====================

  function startVisualizerLoop() {
    const container = document.getElementById("np-visualizer");
    if (!container) return;
    container.innerHTML = new Array(22)
      .fill(0)
      .map(() => `<span class="viz-bar"></span>`)
      .join("");
    const bars = Array.from(container.querySelectorAll(".viz-bar"));
    let lastTs = performance.now();
    let lastVizPaintTs = 0;
    let smoothGlow = 0.25;
    let barsAtRest = false;
    let rafId = 0;

    function frame(nowTs) {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      const dtSec = Math.max(0, Math.min(0.1, (nowTs - lastTs) / 1000));
      lastTs = nowTs;

      const snap = engine.getSnapshot();
      const covStyle =
        state.prefs.coverStyle === "circle" ? "cd" : state.prefs.coverStyle || "rounded";

      // Continuous Vinyl & CD rotation + bidirectional inertia spin-seek + hold-to-freeze
      if (covStyle === "vinyl" || covStyle === "cd") {
        if (!discSpinState.isHolding && !discSpinState.isDragging) {
          if (discSpinState.isCoastingSeek) {
            discFreeSpinVel *= Math.exp(-1.65 * dtSec);
            if (Math.abs(discFreeSpinVel) > 6 && discSpinState.coastDurMs > 0) {
              const coastStepDeg = dtSec * discFreeSpinVel;
              discRotationDeg =
                (((discRotationDeg + coastStepDeg) % 360) + 360) % 360;
              discSpinState.coastTotalDeg += coastStepDeg;

              const secPerRev = state.prefs.discSpinSecPerRev || 15;
              const deltaMs = Math.round(
                (discSpinState.coastTotalDeg / 360) * secPerRev * 1000
              );
              const targetMs = Math.max(
                0,
                Math.min(
                  discSpinState.coastDurMs,
                  discSpinState.coastOriginMs + deltaMs
                )
              );

              if (
                (targetMs <= 0 && discFreeSpinVel < 0) ||
                (targetMs >= discSpinState.coastDurMs && discFreeSpinVel > 0)
              ) {
                discFreeSpinVel *= Math.exp(-6.0 * dtSec);
              }

              state.isScrubbing = true;
              state.scrubMs = targetMs;
              updateProgressUi(snap);

              const effSec = (targetMs - discSpinState.coastOriginMs) / 1000;
              const arrow = effSec >= 0 ? "↻ +" : "↺ −";
              discSpinState.updateHud?.(
                `${arrow}${Math.abs(effSec).toFixed(1)}с • ${formatTime(targetMs)}`
              );

              const notch = Math.trunc(discSpinState.coastTotalDeg / 90);
              if (notch !== discSpinState.lastCoastNotch) {
                discSpinState.lastCoastNotch = notch;
                haptic();
              }

              if (
                nowTs - discSpinState.lastCoastSeekTs >= 210 &&
                Math.abs(targetMs - discSpinState.lastCoastCommittedMs) >= 500
              ) {
                discSpinState.lastCoastSeekTs = nowTs;
                discSpinState.lastCoastCommittedMs = targetMs;
                engine.seekTo(targetMs);
              }

              if (state.activeTab === "player" && !state.playerLyricsOpen) {
                const discEl = document.getElementById("vinyl-disc-wrapper");
                if (discEl) {
                  discEl.style.transform = `rotate(${discRotationDeg.toFixed(2)}deg)`;
                }
                if (covStyle === "cd") applyCdPrismShimmer(discRotationDeg);
              }
            } else {
              const finalMs = state.isScrubbing
                ? state.scrubMs
                : discSpinState.coastOriginMs;
              discSpinState.isCoastingSeek = false;
              discFreeSpinVel = 0;
              state.isScrubbing = false;
              engine.seekTo(finalMs);
              lastKaraokeActiveIdx = -2;
              const snapAfter = engine.getSnapshot();
              updateProgressUi(snapAfter);
              updateKaraokeStageLive(snapAfter, true);
              if (discSpinState.resumeAfterSpin) {
                discSpinState.resumeAfterSpin = false;
                engine.play();
              }
              discSpinState.hideHud?.(480);
            }
          } else if (!state.playerLyricsOpen) {
            const baseVel = snap.playing ? 22.5 : 0;
            if (Math.abs(discFreeSpinVel) > 0.5) {
              discFreeSpinVel *= Math.exp(-1.65 * dtSec);
            } else {
              discFreeSpinVel = 0;
            }
            const totalVel = baseVel + discFreeSpinVel;
            if (Math.abs(totalVel) > 0.01) {
              discRotationDeg =
                (((discRotationDeg + dtSec * totalVel) % 360) + 360) % 360;
              if (state.activeTab === "player") {
                const discEl = document.getElementById("vinyl-disc-wrapper");
                if (discEl) {
                  discEl.style.transform = `rotate(${discRotationDeg.toFixed(2)}deg)`;
                }
                if (covStyle === "cd") applyCdPrismShimmer(discRotationDeg);
              }
            }
          }
        }
      }

      if (state.activeTab === "player" && !state.playerUiHidden) {
        const vizMode = state.prefs.visualizerMode;
        if (vizMode === "bars") {
          if (snap.playing) {
            if (nowTs - lastVizPaintTs >= 30) {
              lastVizPaintTs = nowTs;
              barsAtRest = false;
              const vals = engine.getSpectrumBars(bars.length);
              for (let i = 0; i < bars.length; i++) {
                bars[i].style.transform = `scaleY(${vals[i].toFixed(3)})`;
              }
            }
          } else if (!barsAtRest) {
            barsAtRest = true;
            for (let i = 0; i < bars.length; i++) {
              bars[i].style.transform = "scaleY(0.1)";
            }
          }
        } else if (vizMode === "glow" && !state.playerLyricsOpen) {
          if (nowTs - lastVizPaintTs >= 32) {
            lastVizPaintTs = nowTs;
            const haloEl = document.getElementById("np-glow-halo");
            const ambientEl = document.getElementById("np-ambient-glow");
            if (snap.playing) {
              const vals = engine.getSpectrumBars(12);
              let sum = 0;
              let peak = 0;
              for (let i = 0; i < vals.length; i++) {
                const w = i < 4 ? 1.35 : 0.85;
                sum += vals[i] * w;
                if (vals[i] > peak) peak = vals[i];
              }
              const rawEnergy = Math.min(1, (sum / (vals.length * 1.02)) * 0.65 + peak * 0.45);
              smoothGlow += (rawEnergy - smoothGlow) * (rawEnergy > smoothGlow ? 0.28 : 0.12);
            } else {
              const idlePulse = 0.22 + 0.05 * Math.sin(nowTs * 0.0022);
              smoothGlow += (idlePulse - smoothGlow) * 0.08;
            }

            if (haloEl) {
              const sc = 0.94 + smoothGlow * 0.36;
              const op = snap.playing
                ? Math.min(0.96, 0.34 + smoothGlow * 0.64)
                : 0.30;
              haloEl.style.transform = `translate(-50%, -50%) scale(${sc.toFixed(3)})`;
              haloEl.style.opacity = op.toFixed(3);
            }
            if (ambientEl) {
              const ambScale = 0.95 + smoothGlow * 0.24;
              const ambOp = snap.playing
                ? Math.min(0.82, 0.26 + smoothGlow * 0.54)
                : 0.24;
              ambientEl.style.transform = `translateX(-50%) scale(${ambScale.toFixed(3)})`;
              ambientEl.style.opacity = ambOp.toFixed(3);
            }
          }
        }
      }
      rafId = requestAnimationFrame(frame);
    }

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && !rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(frame);
      }
    });
    rafId = requestAnimationFrame(frame);
  }

  // ==================== STATIC DOM EVENTS ====================

  function bindStaticEvents() {
    document.querySelectorAll(".bottom-nav-btn[data-nav-target]").forEach((btn) => {
      btn.addEventListener("click", () => navigateBottomBar(btn.dataset.navTarget));
    });

    document.querySelectorAll(".settings-seg-btn[data-subtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        state.settingsSubTab = btn.dataset.subtab;
        renderSettingsTab();
      });
    });

    document.getElementById("btn-open-about-us")?.addEventListener("click", () => {
      haptic();
      openModal("aboutUs");
    });

    document
      .querySelectorAll("#settings-header-lang-switch [data-set-lang]")
      .forEach((btn) => {
        btn.addEventListener("click", () => {
          haptic();
          setAppLanguagePref(btn.dataset.setLang);
        });
      });

    // Multi-Select Controls
    document
      .getElementById("btn-toggle-select-mode")
      ?.addEventListener("click", () => {
        setSelectionMode(!state.selectionMode);
      });

    document.getElementById("btn-bulk-cancel")?.addEventListener("click", () => {
      setSelectionMode(false);
    });

    document.getElementById("btn-bulk-select-all")?.addEventListener("click", () => {
      haptic();
      if (isFolderListViewActive()) {
        const allTracks = getAllTracks();
        const q = state.searchQuery.trim().toLowerCase();
        const folderNames = Array.from(
          new Set(allTracks.map((t) => t.folder || "Музыка"))
        ).filter((fn) => !q || fn.toLowerCase().includes(q));
        const allFoldersSelected =
          folderNames.length > 0 &&
          folderNames.every((fn) => state.selectedFolders.has(fn));
        if (allFoldersSelected) {
          state.selectedFolders.clear();
        } else {
          folderNames.forEach((fn) => state.selectedFolders.add(fn));
        }
        syncSelectedIdsFromFolders();
        updateSelectionHeaderUi();
        renderLibraryTab();
        return;
      }

      const visible = getCurrentlyVisibleLibraryTracks();
      const allAlreadySelected =
        visible.length > 0 && visible.every((t) => state.selectedIds.has(t.id));
      if (allAlreadySelected) {
        state.selectedIds.clear();
      } else {
        visible.forEach((t) => state.selectedIds.add(t.id));
      }
      updateSelectionHeaderUi();
      renderLibraryTab();
    });

    const requireSelection = () => {
      if (state.selectedIds.size === 0) {
        showToast(
          isFolderListViewActive()
            ? "Отметьте хотя бы одну папку"
            : "Отметьте хотя бы один трек"
        );
        return null;
      }
      return Array.from(state.selectedIds);
    };

    document.getElementById("btn-bulk-edit")?.addEventListener("click", () => {
      const ids = requireSelection();
      if (!ids) return;
      state.contextTrackIds = ids;
      state.pendingEditCoverUrl = undefined;
      openModal("editTracks");
    });

    document.getElementById("btn-bulk-move")?.addEventListener("click", () => {
      const ids = requireSelection();
      if (!ids) return;
      triggerMoveTracksFlow(ids);
    });

    document.getElementById("btn-bulk-fav")?.addEventListener("click", () => {
      const ids = requireSelection();
      if (!ids) return;
      haptic();
      const allFav = ids.every((id) => state.favorites.has(id));
      for (const id of ids) {
        if (allFav) state.favorites.delete(id);
        else state.favorites.add(id);
      }
      saveFavorites();
      setSelectionMode(false);
      renderAll();
      showToast(
        allFav
          ? `Убрано из Избранного (${ids.length})`
          : `Добавлено в Избранное (${ids.length})`
      );
    });

    document.getElementById("btn-bulk-playlist")?.addEventListener("click", () => {
      const ids = requireSelection();
      if (!ids) return;
      state.contextTrackIds = ids;
      openModal("addToPlaylist");
    });

    document.getElementById("btn-bulk-delete")?.addEventListener("click", () => {
      const ids = requireSelection();
      if (!ids) return;
      state.contextTrackIds = ids;
      openModal("deleteConfirm");
    });

    const abortDiscCoast = () => {
      if (discSpinState.isCoastingSeek) {
        discSpinState.isCoastingSeek = false;
        discSpinState.resumeAfterSpin = false;
        discFreeSpinVel = 0;
        state.isScrubbing = false;
        discSpinState.hideHud?.(150);
      }
    };

    // Player Transport Controls
    document.getElementById("btn-play-toggle")?.addEventListener("click", () => {
      abortDiscCoast();
      haptic();
      engine.togglePlay();
    });
    document.getElementById("btn-prev")?.addEventListener("click", () => {
      abortDiscCoast();
      haptic();
      engine.prev();
    });
    document.getElementById("btn-next")?.addEventListener("click", () => {
      abortDiscCoast();
      haptic();
      engine.next();
    });
    document.getElementById("btn-skip-back")?.addEventListener("click", () => {
      haptic();
      const s = state.prefs.skipStepSec || 15;
      engine.skipSeconds(-s);
      showToast(`⏪ -${s} сек`);
    });
    document.getElementById("btn-skip-fwd")?.addEventListener("click", () => {
      haptic();
      const s = state.prefs.skipStepSec || 15;
      engine.skipSeconds(s);
      showToast(`⏩ +${s} сек`);
    });

    // Latched Shuffle -> 1st press shuffles (current=#1), 2nd press restores pre-shuffle queue!
    document
      .getElementById("btn-shuffle")
      ?.addEventListener("click", toggleShuffleQueue);
    document
      .getElementById("btn-reshuffle-fresh")
      ?.addEventListener("click", reshuffleQueueFresh);
    document
      .getElementById("np-up-next-pill")
      ?.addEventListener("click", () => {
        haptic();
        state.lastNonQueueFilter =
          state.libraryFilter === "queue"
            ? state.lastNonQueueFilter || "all"
            : state.libraryFilter || "all";
        state.libraryFilter = "queue";
        switchTab("library");
      });
    document.getElementById("btn-repeat")?.addEventListener("click", cycleRepeatMode);

    // Player Action Row: ♡ (Favorite) | ⓘ (Cover & Tags) | ≡+ (Add to Playlist) | [•••] (Menu)
    document.getElementById("np-btn-fav")?.addEventListener("click", () => {
      const snap = engine.getSnapshot();
      if (snap.track) toggleFavorite(snap.track.id);
    });

    document.getElementById("np-btn-info")?.addEventListener("click", () => {
      const snap = engine.getSnapshot();
      if (!snap.track) return;
      state.contextTrackIds = [snap.track.id];
      state.pendingEditCoverUrl = undefined;
      openModal("editTracks");
    });

    // Interactive Vinyl & CD Turntable Physics: Hold-to-Freeze, Bidirectional Scrub & Inertia Spin-Seek!
    const artStageEl = document.getElementById("artwork-stage");
    if (artStageEl) {
      let coverHoldTimer = null;
      let activeSpin = null;

      const showDiscSpinHud = (text, autoHideMs = 0) => {
        const hud = document.getElementById("disc-spin-hud");
        if (!hud) return;
        clearTimeout(discSpinState.hudTimer);
        hud.textContent = text;
        hud.classList.add("visible");
        if (autoHideMs > 0) {
          discSpinState.hudTimer = setTimeout(() => {
            const h2 = document.getElementById("disc-spin-hud");
            if (
              h2 &&
              !discSpinState.isHolding &&
              !discSpinState.isDragging &&
              !discSpinState.isCoastingSeek
            ) {
              h2.classList.remove("visible");
            }
          }, autoHideMs);
        }
      };

      const hideDiscSpinHud = (delayMs = 380) => {
        clearTimeout(discSpinState.hudTimer);
        discSpinState.hudTimer = setTimeout(() => {
          const hud = document.getElementById("disc-spin-hud");
          if (
            hud &&
            !discSpinState.isHolding &&
            !discSpinState.isDragging &&
            !discSpinState.isCoastingSeek
          ) {
            hud.classList.remove("visible");
          }
        }, delayMs);
      };

      discSpinState.updateHud = showDiscSpinHud;
      discSpinState.hideHud = hideDiscSpinHud;

      // Prevent Android WebView gesture recognizer / tab-swipe from hijacking touches in the cover zone
      artStageEl.addEventListener(
        "touchstart",
        (e) => {
          if (!state.playerLyricsOpen) {
            e.stopPropagation();
          }
        },
        { passive: true }
      );
      artStageEl.addEventListener(
        "touchmove",
        (e) => {
          if (!state.playerLyricsOpen) {
            e.stopPropagation();
            if (activeSpin && e.cancelable) {
              e.preventDefault();
            }
          }
        },
        { passive: false }
      );
      artStageEl.addEventListener(
        "touchend",
        (e) => {
          if (!state.playerLyricsOpen) {
            e.stopPropagation();
          }
        },
        { passive: true }
      );

      let discHoldEngageTimer = null;
      let roundedPress = null;

      const openNowPlayingCoverShowcase = () => {
        const snap = engine.getSnapshot();
        const rawTrack = snap.track;
        if (!rawTrack) return;
        const track = applyTrackEditsToItem(rawTrack);
        const en = isAppEnglish();

        const activeSavedQ = state.savedQueues.find(
          (sq) => sq.id === state.activeQueueId
        );
        const activePlId =
          activeSavedQ &&
          activeSavedQ.sourceKey &&
          activeSavedQ.sourceKey.startsWith("playlist:")
            ? activeSavedQ.sourceKey.slice("playlist:".length)
            : "";
        const activePl = activePlId
          ? state.playlists.find((p) => p.id === activePlId)
          : null;

        const hasTrackOwnArt = !!(track.artUrl && track.artUrl !== "__none__");
        const usePlaylistArt =
          !hasTrackOwnArt &&
          activePl &&
          (activePl.artUrl || engine.queue.length >= 4);

        const fallbackMarkup = usePlaylistArt
          ? buildPlaylistCoverMarkup(
              engine.queue.map((qt) => applyTrackEditsToItem(qt)),
              activePl ? activePl.artUrl : "",
              true
            )
          : buildCoverMarkup(track, true);

        const stageImg = artStageEl.querySelector(
          "#vinyl-disc-wrapper > .gen-cover > .cover-real-img"
        );
        const stageImgBroken = Boolean(
          stageImg &&
            (stageImg.style.display === "none" ||
              (stageImg.complete && stageImg.naturalWidth === 0))
        );

        let effectiveArtUrl = "";
        if (hasTrackOwnArt && !stageImgBroken) {
          effectiveArtUrl = track.artUrl;
        } else if (
          usePlaylistArt &&
          activePl &&
          activePl.artUrl &&
          activePl.artUrl !== "__none__" &&
          !stageImgBroken
        ) {
          effectiveArtUrl = activePl.artUrl;
        }

        openCoverZoomLightbox({
          items: [
            {
              artUrl: effectiveArtUrl,
              thumbUrl: effectiveArtUrl,
              customHtml: fallbackMarkup,
              title: track.title,
              artist: track.artist,
              album: track.album,
              source: en ? "Cover" : "Обложка"
            }
          ],
          onDownload: effectiveArtUrl
            ? () => downloadTrackCover(track, effectiveArtUrl)
            : undefined
        });
      };

      const engageDiscHold = (spin) => {
        if (!spin || spin.engaged) return;
        spin.engaged = true;
        clearTimeout(discHoldEngageTimer);
        discHoldEngageTimer = null;

        const snapNow = engine.getSnapshot();
        const durNow =
          snapNow.durationMs ||
          (snapNow.track ? snapNow.track.durationMs || 0 : 0);
        const posNow =
          discSpinState.isCoastingSeek && state.isScrubbing
            ? state.scrubMs
            : snapNow.positionMs || 0;

        spin.durMs = durNow;
        spin.basePosMs = posNow;
        spin.lastCommittedMs = posNow;

        const seekMode = Boolean(state.prefs.discSpinSeek);
        const shouldResume =
          seekMode && Boolean(snapNow.playing || discSpinState.resumeAfterSpin);
        discSpinState.isHolding = true;
        discSpinState.isCoastingSeek = false;
        discSpinState.resumeAfterSpin = shouldResume;
        discFreeSpinVel = 0;
        if (seekMode && snapNow.playing) {
          engine.pause();
        }
        document
          .getElementById("artwork-disc-shell")
          ?.classList.add("is-user-spinning");
      };

      artStageEl.addEventListener("pointerdown", (e) => {
        if (e.button && e.button !== 0) return;
        clearTimeout(coverHoldTimer);
        clearTimeout(discHoldEngageTimer);
        discHoldEngageTimer = null;

        const covStyle =
          state.prefs.coverStyle === "circle"
            ? "cd"
            : state.prefs.coverStyle || "rounded";

        if (state.playerLyricsOpen) {
          activeSpin = null;
          roundedPress = null;
          return;
        }

        // Simple cover style: tap opens full-size cover viewer; long-press opens cover picker
        if (covStyle !== "vinyl" && covStyle !== "cd") {
          activeSpin = null;
          roundedPress = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            moved: false,
            holdFired: false
          };
          coverHoldTimer = setTimeout(() => {
            if (!roundedPress || roundedPress.moved) return;
            roundedPress.holdFired = true;
            haptic();
            const snap = engine.getSnapshot();
            if (snap.track) {
              triggerCoverPickForTracks([snap.track.id], "direct");
            }
          }, 520);
          return;
        }

        roundedPress = null;
        const shell = document.getElementById("artwork-disc-shell");
        if (!shell) {
          activeSpin = null;
          return;
        }
        const rect = shell.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
          activeSpin = null;
          return;
        }

        const snap = engine.getSnapshot();
        const durMs =
          snap.durationMs || (snap.track ? snap.track.durationMs || 0 : 0);
        const startPosMs =
          discSpinState.isCoastingSeek && state.isScrubbing
            ? state.scrubMs
            : snap.positionMs || 0;

        try {
          artStageEl.setPointerCapture?.(e.pointerId);
        } catch (_) {}

        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        const r = Math.hypot(dx, dy);
        const nowTs = performance.now();

        activeSpin = {
          pointerId: e.pointerId,
          engaged: false,
          startX: e.clientX,
          startY: e.clientY,
          prevX: e.clientX,
          prevY: e.clientY,
          cx,
          cy,
          covStyle,
          lastAngleDeg: r >= 18 ? Math.atan2(dy, dx) * (180 / Math.PI) : 0,
          lastAngleValid: r >= 18,
          accumulatedDeg: 0,
          basePosMs: startPosMs,
          durMs,
          lastMoveTs: nowTs,
          lastRealMoveTs: 0,
          angVel: 0,
          lastNotch: 0,
          lastLiveSeekTs: 0,
          lastCommittedMs: startPosMs
        };

        // If platter is currently coasting from a manual flick, catch it immediately;
        // otherwise ignore quick accidental taps (< 185ms without drag) so playback & spin never hiccup!
        if (
          discSpinState.isCoastingSeek ||
          Math.abs(discFreeSpinVel) > 25
        ) {
          engageDiscHold(activeSpin);
        } else {
          const pendingSpin = activeSpin;
          discHoldEngageTimer = setTimeout(() => {
            if (activeSpin === pendingSpin && !pendingSpin.engaged) {
              engageDiscHold(pendingSpin);
            }
          }, 185);
        }
      });

      artStageEl.addEventListener("pointermove", (e) => {
        if (!activeSpin) {
          if (roundedPress && e.pointerId === roundedPress.pointerId) {
            if (
              Math.hypot(
                e.clientX - roundedPress.startX,
                e.clientY - roundedPress.startY
              ) > 10
            ) {
              roundedPress.moved = true;
              clearTimeout(coverHoldTimer);
            }
          }
          return;
        }
        if (e.pointerId !== activeSpin.pointerId) return;

        const moveDist = Math.hypot(
          e.clientX - activeSpin.startX,
          e.clientY - activeSpin.startY
        );
        if (!discSpinState.isDragging && moveDist <= 5.5) {
          return;
        }

        // Filter out capacitive touchscreen micro-jitter while a finger is held stationary on the disc
        const stepPx = Math.hypot(
          e.clientX - activeSpin.prevX,
          e.clientY - activeSpin.prevY
        );
        if (discSpinState.isDragging && stepPx < 1.35) {
          const idleDt = Math.max(
            0,
            (performance.now() - activeSpin.lastMoveTs) / 1000
          );
          if (idleDt > 0.02) {
            activeSpin.angVel *= Math.exp(-18 * idleDt);
            if (Math.abs(activeSpin.angVel) < 4) activeSpin.angVel = 0;
          }
          return;
        }

        const shell = document.getElementById("artwork-disc-shell");
        const discWrap = document.getElementById("vinyl-disc-wrapper");
        if (!shell || !discWrap) return;

        const rect = shell.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          activeSpin.cx = rect.left + rect.width / 2;
          activeSpin.cy = rect.top + rect.height / 2;
        }
        const dx = e.clientX - activeSpin.cx;
        const dy = e.clientY - activeSpin.cy;
        const r = Math.hypot(dx, dy);
        const nowTs = performance.now();

        if (!discSpinState.isDragging) {
          engageDiscHold(activeSpin);
          discSpinState.isDragging = true;
          discFreeSpinVel = 0;
          activeSpin.prevX = e.clientX;
          activeSpin.prevY = e.clientY;
          if (r >= 18) {
            activeSpin.lastAngleDeg = Math.atan2(dy, dx) * (180 / Math.PI);
            activeSpin.lastAngleValid = true;
          } else {
            activeSpin.lastAngleValid = false;
          }
          activeSpin.lastMoveTs = nowTs;
          return;
        }

        const rawGapSec = Math.max(0.004, (nowTs - activeSpin.lastMoveTs) / 1000);
        // Decay prior velocity if finger paused before moving again
        if (rawGapSec > 0.045) {
          activeSpin.angVel *= Math.exp(-16 * rawGapSec);
        }
        const dtSec = Math.min(0.15, rawGapSec);

        if (r >= 18) {
          const curAngle = Math.atan2(dy, dx) * (180 / Math.PI);
          if (activeSpin.lastAngleValid) {
            let deltaDeg = curAngle - activeSpin.lastAngleDeg;
            if (deltaDeg > 180) deltaDeg -= 360;
            if (deltaDeg < -180) deltaDeg += 360;

            if (Math.abs(deltaDeg) < 0.28) {
              return;
            }

            activeSpin.prevX = e.clientX;
            activeSpin.prevY = e.clientY;
            activeSpin.lastMoveTs = nowTs;
            activeSpin.lastRealMoveTs = nowTs;

            discRotationDeg =
              (((discRotationDeg + deltaDeg) % 360) + 360) % 360;
            discWrap.style.transform = `rotate(${discRotationDeg.toFixed(2)}deg)`;
            if (activeSpin.covStyle === "cd") {
              applyCdPrismShimmer(discRotationDeg);
            }

            const instVel = Math.max(-1350, Math.min(1350, deltaDeg / dtSec));
            activeSpin.angVel = activeSpin.angVel * 0.52 + instVel * 0.48;
            activeSpin.accumulatedDeg += deltaDeg;

            const notch = Math.trunc(activeSpin.accumulatedDeg / 60);
            if (notch !== activeSpin.lastNotch) {
              activeSpin.lastNotch = notch;
              haptic();
            }

            if (state.prefs.discSpinSeek && activeSpin.durMs > 0) {
              const secPerRev = state.prefs.discSpinSecPerRev || 15;
              const deltaMs = Math.round(
                (activeSpin.accumulatedDeg / 360) * secPerRev * 1000
              );
              const targetMs = Math.max(
                0,
                Math.min(activeSpin.durMs, activeSpin.basePosMs + deltaMs)
              );
              const effectiveDeltaSec = (targetMs - activeSpin.basePosMs) / 1000;
              const arrow = effectiveDeltaSec >= 0 ? "↻ +" : "↺ −";
              const absSecStr = Math.abs(effectiveDeltaSec).toFixed(1);

              state.isScrubbing = true;
              state.scrubMs = targetMs;
              updateProgressUi(engine.getSnapshot());
              showDiscSpinHud(
                `${arrow}${absSecStr}с • ${formatTime(targetMs)}`
              );

              if (
                nowTs - activeSpin.lastLiveSeekTs >= 170 &&
                Math.abs(targetMs - activeSpin.lastCommittedMs) >= 450
              ) {
                activeSpin.lastLiveSeekTs = nowTs;
                activeSpin.lastCommittedMs = targetMs;
                engine.seekTo(targetMs);
              }
            }
          } else {
            activeSpin.prevX = e.clientX;
            activeSpin.prevY = e.clientY;
            activeSpin.lastMoveTs = nowTs;
          }
          activeSpin.lastAngleDeg = curAngle;
          activeSpin.lastAngleValid = true;
        } else {
          activeSpin.prevX = e.clientX;
          activeSpin.prevY = e.clientY;
          activeSpin.lastMoveTs = nowTs;
          activeSpin.lastAngleValid = false;
        }
      });

      const finishDiscPointer = (e) => {
        clearTimeout(coverHoldTimer);
        clearTimeout(discHoldEngageTimer);
        discHoldEngageTimer = null;

        if (!activeSpin) {
          if (roundedPress && (!e || e.pointerId === roundedPress.pointerId)) {
            const rp = roundedPress;
            roundedPress = null;
            if (
              e &&
              e.type === "pointerup" &&
              !rp.moved &&
              !rp.holdFired &&
              !state.playerLyricsOpen
            ) {
              haptic();
              openNowPlayingCoverShowcase();
            }
          }
          return;
        }

        if (e && e.pointerId !== activeSpin.pointerId) {
          return;
        }
        const spin = activeSpin;
        activeSpin = null;

        try {
          if (e && e.pointerId !== undefined) {
            artStageEl.releasePointerCapture?.(e.pointerId);
          }
        } catch (_) {}

        // Quick accidental tap (< 185ms without drag): never engaged, so do nothing at all!
        if (!spin.engaged) {
          return;
        }

        const wasDragging = discSpinState.isDragging;
        const isCancel = Boolean(e && e.type === "pointercancel");
        discSpinState.isHolding = false;
        discSpinState.isDragging = false;
        document
          .getElementById("artwork-disc-shell")
          ?.classList.remove("is-user-spinning");

        // Only launch coasting inertia on a genuine fast flick right at lift-off (never after holding still!)
        const nowReleaseTs = performance.now();
        const idleSec =
          spin.lastRealMoveTs > 0
            ? (nowReleaseTs - spin.lastRealMoveTs) / 1000
            : 999;
        const flickVel =
          !isCancel &&
          wasDragging &&
          idleSec < 0.065 &&
          Math.abs(spin.angVel) >= 75
            ? Math.max(-1320, Math.min(1320, spin.angVel))
            : 0;

        if (state.prefs.discSpinSeek && spin.durMs > 0) {
          if (Math.abs(flickVel) >= 75) {
            // Smooth bidirectional inertia spin-seek: platter keeps coasting AND computing seek time!
            discFreeSpinVel = flickVel;
            discSpinState.isCoastingSeek = true;
            discSpinState.coastOriginMs = spin.basePosMs;
            discSpinState.coastTotalDeg = spin.accumulatedDeg;
            discSpinState.coastDurMs = spin.durMs;
            discSpinState.lastCoastSeekTs = nowReleaseTs;
            discSpinState.lastCoastCommittedMs = state.isScrubbing
              ? state.scrubMs
              : spin.basePosMs;
            discSpinState.lastCoastNotch = Math.trunc(spin.accumulatedDeg / 90);
            return;
          }

          const finalMs = state.isScrubbing ? state.scrubMs : spin.basePosMs;
          state.isScrubbing = false;
          discFreeSpinVel = 0;
          if (wasDragging && Math.abs(spin.accumulatedDeg) >= 2) {
            engine.seekTo(finalMs);
            lastKaraokeActiveIdx = -2;
            const snapAfter = engine.getSnapshot();
            updateProgressUi(snapAfter);
            updateKaraokeStageLive(snapAfter, true);
          }
          if (discSpinState.resumeAfterSpin) {
            discSpinState.resumeAfterSpin = false;
            engine.play();
          }
          hideDiscSpinHud(420);
        } else {
          discFreeSpinVel = flickVel;
          state.isScrubbing = false;
          if (discSpinState.resumeAfterSpin) {
            discSpinState.resumeAfterSpin = false;
            engine.play();
          }
        }
      };

      artStageEl.addEventListener("pointerup", finishDiscPointer);
      artStageEl.addEventListener("pointercancel", finishDiscPointer);
    }

    document.getElementById("np-btn-add-pl")?.addEventListener("click", () => {
      const snap = engine.getSnapshot();
      if (!snap.track) return;
      state.contextTrackIds = [snap.track.id];
      openModal("addToPlaylist");
    });

    // Karaoke Lyrics Stage Toggle (on Cover Stage) & Quick Controls
    document.getElementById("np-btn-lyrics")?.addEventListener("click", () => {
      haptic();
      state.playerLyricsOpen = !state.playerLyricsOpen;
      renderNowPlayingMeta();
    });

    const nudgeStageLyricsOffset = (deltaMs, reset = false) => {
      const snap = engine.getSnapshot();
      if (!snap.track) return;
      const track = applyTrackEditsToItem(snap.track);
      const entry = getTrackLyricsEntry(track);
      if (!entry) return;
      haptic();
      const nextOff = reset
        ? 0
        : Math.max(-15000, Math.min(15000, (entry.offsetMs || 0) + deltaMs));
      setTrackLyricsEntry(track, {
        raw: entry.raw,
        mode: entry.mode,
        offsetMs: nextOff,
        source: entry.source
      });
      renderNowPlayingMeta();
      const sign = nextOff > 0 ? "+" : "";
      showToast(
        nextOff === 0
          ? "Сдвиг текста сброшен (0.0с)"
          : `Сдвиг текста: ${sign}${(nextOff / 1000).toFixed(1)} сек`
      );
    };

    document
      .getElementById("np-lyr-off-minus")
      ?.addEventListener("click", () => nudgeStageLyricsOffset(-500));
    document
      .getElementById("np-lyr-off-plus")
      ?.addEventListener("click", () => nudgeStageLyricsOffset(500));
    document
      .getElementById("np-lyr-off-badge")
      ?.addEventListener("click", () => nudgeStageLyricsOffset(0, true));

    document.getElementById("np-lyr-open-studio")?.addEventListener("click", () => {
      const snap = engine.getSnapshot();
      if (!snap.track) return;
      haptic();
      const track = applyTrackEditsToItem(snap.track);
      const entry = getTrackLyricsEntry(track);
      state.contextTrackIds = [snap.track.id];
      state.lyricsStudio.tab = entry ? "sync" : "search";
      state.lyricsStudio.autoSearchedForId = "";
      openModal("lyrics");
    });

    const lyrScrollEl = document.getElementById("np-lyrics-scroll");
    if (lyrScrollEl) {
      const markManualScroll = () => {
        userLyricsScrollUntilMs = Date.now() + 3200;
      };
      lyrScrollEl.addEventListener("touchmove", markManualScroll, { passive: true });
      lyrScrollEl.addEventListener("wheel", markManualScroll, { passive: true });

      lyrScrollEl.addEventListener("click", (e) => {
        const searchBtn = e.target.closest("#np-lyr-empty-search");
        if (searchBtn) {
          const snap = engine.getSnapshot();
          if (!snap.track) return;
          haptic();
          state.contextTrackIds = [snap.track.id];
          state.lyricsStudio.tab = "search";
          state.lyricsStudio.autoSearchedForId = "";
          openModal("lyrics");
          return;
        }
        const editBtn = e.target.closest("#np-lyr-empty-edit");
        if (editBtn) {
          const snap = engine.getSnapshot();
          if (!snap.track) return;
          haptic();
          state.contextTrackIds = [snap.track.id];
          state.lyricsStudio.tab = "edit";
          openModal("lyrics");
          return;
        }
        const lineEl = e.target.closest(".np-lyr-line[data-seek-ms]");
        if (lineEl) {
          const ms = parseInt(lineEl.dataset.seekMs, 10);
          if (Number.isFinite(ms) && ms >= 0) {
            haptic();
            userLyricsScrollUntilMs = 0;
            lastKaraokeActiveIdx = -2;
            engine.seekTo(ms);
            const snapAfter = engine.getSnapshot();
            updateProgressUi(snapAfter);
            updateKaraokeStageLive(snapAfter, true);
          }
        }
      });
    }

    document.getElementById("lyrics-file-input")?.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const targetId = e.target.dataset.targetTrackId || state.contextTrackIds[0];
      const track = findTrackById(targetId);
      const reader = new FileReader();
      reader.onload = () => {
        const content = String(reader.result || "").trim();
        if (!content) {
          showToast("Файл пуст");
          return;
        }
        const ta = document.getElementById("textarea-lyrics");
        if (ta) {
          ta.value = content;
        }
        if (track) {
          const isLrc = hasLrcTimestamps(content);
          setTrackLyricsEntry(track, {
            raw: content,
            mode: isLrc ? "lrc" : "auto",
            offsetMs: 0,
            source: file.name.toLowerCase().endsWith(".lrc") ? "Файл .LRC" : "Файл .TXT"
          });
          state.playerLyricsOpen = true;
          renderNowPlayingMeta();
          showToast(`✓ Загружен файл «${file.name}»`);
          const modalCard = document.getElementById("center-modal-card");
          if (state.activeModal === "lyrics" && modalCard) {
            renderModalContent(modalCard, "lyrics");
          }
        }
      };
      reader.readAsText(file, "UTF-8");
    });

    // Transport Side Buttons: 🔈 (Extended Volume Popover) & ılı (Quick Equalizer)
    document.getElementById("btn-vol-toggle")?.addEventListener("click", (e) => {
      e.stopPropagation();
      haptic();
      setVolPopoverOpen(!state.volPopoverOpen);
    });

    document
      .getElementById("btn-close-vol-popover")
      ?.addEventListener("click", (e) => {
        e.stopPropagation();
        setVolPopoverOpen(false);
      });

    document.getElementById("tab-player")?.addEventListener("click", (e) => {
      if (
        state.volPopoverOpen &&
        !e.target.closest("#np-volume-popover") &&
        !e.target.closest("#btn-vol-toggle")
      ) {
        setVolPopoverOpen(false);
      }
    });

    document.getElementById("btn-eq-quick")?.addEventListener("click", () => {
      openModal("quickEq");
    });

    // Extended Volume Slider (-100 .. 0 .. 100 .. +100)
    document
      .getElementById("vol-extended-slider")
      ?.addEventListener("input", (e) => {
        setExtendedVolumeUiAndEngine(parseInt(e.target.value, 10));
      });

    document.getElementById("btn-vol-step-down")?.addEventListener("click", () => {
      haptic();
      const cur = state.prefs.extendedVolume ?? 100;
      const delta = cur <= 0 ? 3 : 5;
      setExtendedVolumeUiAndEngine(cur - delta);
    });

    document.getElementById("btn-vol-step-up")?.addEventListener("click", () => {
      haptic();
      const cur = state.prefs.extendedVolume ?? 100;
      const delta = cur < 0 ? 3 : 5;
      setExtendedVolumeUiAndEngine(cur + delta);
    });

    document.querySelectorAll(".vol-tick[data-vol-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        setExtendedVolumeUiAndEngine(parseInt(btn.dataset.volJump, 10));
      });
    });

    document.getElementById("np-more-btn")?.addEventListener("click", () => {
      const snap = engine.getSnapshot();
      openTrackModal(snap.track ? snap.track.id : "", true);
    });

    document.getElementById("time-total")?.addEventListener("click", () => {
      state.prefs.showRemainingTime = !state.prefs.showRemainingTime;
      savePrefs();
      renderPlayerControls();
    });

    // Scrub bar
    const seekTrack = document.getElementById("seek-bar-area");
    if (seekTrack) {
      let activeScrubPointerId = null;
      const getEffectiveDurationMs = () => {
        const snap = engine.getSnapshot();
        return snap.durationMs || (snap.track ? snap.track.durationMs || 0 : 0);
      };
      const calcMs = (clientX) => {
        const rect = seekTrack.getBoundingClientRect();
        if (rect.width <= 0) return engine.getSnapshot().positionMs || 0;
        const dur = getEffectiveDurationMs();
        if (dur <= 0) return engine.getSnapshot().positionMs || 0;
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        return Math.round(ratio * dur);
      };
      seekTrack.addEventListener("pointerdown", (e) => {
        if (e.button && e.button !== 0) return;
        if (getEffectiveDurationMs() <= 0) return;
        activeScrubPointerId = e.pointerId;
        state.isScrubbing = true;
        state.scrubMs = calcMs(e.clientX);
        try {
          seekTrack.setPointerCapture?.(e.pointerId);
        } catch (_) {}
        updateProgressUi(engine.getSnapshot());
      });
      seekTrack.addEventListener("pointermove", (e) => {
        if (!state.isScrubbing || e.pointerId !== activeScrubPointerId) return;
        state.scrubMs = calcMs(e.clientX);
        updateProgressUi(engine.getSnapshot());
      });
      const finishScrub = (e) => {
        if (!state.isScrubbing) return;
        if (e && activeScrubPointerId !== null && e.pointerId !== activeScrubPointerId) {
          return;
        }
        const targetMs = state.scrubMs;
        activeScrubPointerId = null;
        state.isScrubbing = false;
        if (getEffectiveDurationMs() > 0 && Number.isFinite(targetMs)) {
          userLyricsScrollUntilMs = 0;
          lastKaraokeActiveIdx = -2;
          engine.seekTo(targetMs);
          const snapAfter = engine.getSnapshot();
          updateProgressUi(snapAfter);
          updateKaraokeStageLive(snapAfter, true);
        }
      };
      seekTrack.addEventListener("pointerup", finishScrub);
      seekTrack.addEventListener("pointercancel", finishScrub);
    }

    // Mini Player (Tap + Swipe Left/Right for Next/Prev + Pull Down to Stop Playback)
    const miniPlayerEl = document.getElementById("mini-player");
    if (miniPlayerEl) {
      let mpPtrId = null;
      let mpStartX = 0;
      let mpStartY = 0;
      let mpDx = 0;
      let mpDy = 0;
      let mpAxis = null;
      let mpSwallowClick = false;

      miniPlayerEl.addEventListener("pointerdown", (e) => {
        if (e.button && e.button !== 0) return;
        if (e.target.closest("button")) return;
        mpPtrId = e.pointerId;
        mpStartX = e.clientX;
        mpStartY = e.clientY;
        mpDx = 0;
        mpDy = 0;
        mpAxis = null;
        miniPlayerEl.classList.remove("gesture-anim");
        try {
          miniPlayerEl.setPointerCapture?.(e.pointerId);
        } catch (_) {}
      });

      miniPlayerEl.addEventListener("pointermove", (e) => {
        if (mpPtrId === null || e.pointerId !== mpPtrId) return;
        mpDx = e.clientX - mpStartX;
        mpDy = e.clientY - mpStartY;
        if (!mpAxis && Math.hypot(mpDx, mpDy) > 8) {
          mpAxis = Math.abs(mpDx) >= Math.abs(mpDy) ? "x" : "y";
        }
        if (mpAxis === "x") {
          const tx = Math.max(-112, Math.min(112, mpDx * 0.74));
          const op = Math.max(0.58, 1 - Math.abs(tx) / 260);
          miniPlayerEl.style.transform = `translate3d(${tx.toFixed(1)}px, 0, 0)`;
          miniPlayerEl.style.opacity = String(op);
        } else if (mpAxis === "y") {
          if (mpDy > 0) {
            const ty = Math.min(96, mpDy * 0.82);
            const op = Math.max(0.25, 1 - ty / 115);
            miniPlayerEl.style.transform = `translate3d(0, ${ty.toFixed(1)}px, 0)`;
            miniPlayerEl.style.opacity = String(op);
          } else {
            const ty = Math.max(-28, mpDy * 0.35);
            miniPlayerEl.style.transform = `translate3d(0, ${ty.toFixed(1)}px, 0)`;
            miniPlayerEl.style.opacity = "1";
          }
        }
      });

      const finishMiniGesture = (e) => {
        if (mpPtrId === null || e.pointerId !== mpPtrId) return;
        try {
          miniPlayerEl.releasePointerCapture?.(e.pointerId);
        } catch (_) {}
        const axis = mpAxis;
        const dx = mpDx;
        const dy = mpDy;
        mpPtrId = null;
        mpAxis = null;
        miniPlayerEl.classList.add("gesture-anim");

        if (axis === "y" && dy >= 38) {
          mpSwallowClick = true;
          haptic();
          state.miniPlayerDismissed = true;
          engine.pause();
          engine.seekTo(0);
          miniPlayerEl.style.transform = "translate3d(0, 76px, 0)";
          miniPlayerEl.style.opacity = "0";
          setTimeout(() => {
            miniPlayerEl.classList.remove("visible", "gesture-anim");
            miniPlayerEl.style.transform = "";
            miniPlayerEl.style.opacity = "";
          }, 200);
          showToast(isAppEnglish() ? "Playback stopped" : "Воспроизведение остановлено");
          return;
        }

        if (axis === "x" && dx <= -42) {
          mpSwallowClick = true;
          haptic();
          miniPlayerEl.style.transform = "translate3d(-68px, 0, 0)";
          miniPlayerEl.style.opacity = "0.45";
          setTimeout(() => {
            engine.next();
            miniPlayerEl.classList.remove("gesture-anim");
            miniPlayerEl.style.transform = "translate3d(34px, 0, 0)";
            requestAnimationFrame(() => {
              miniPlayerEl.classList.add("gesture-anim");
              miniPlayerEl.style.transform = "";
              miniPlayerEl.style.opacity = "";
            });
          }, 115);
          return;
        }

        if (axis === "x" && dx >= 42) {
          mpSwallowClick = true;
          haptic();
          miniPlayerEl.style.transform = "translate3d(68px, 0, 0)";
          miniPlayerEl.style.opacity = "0.45";
          setTimeout(() => {
            engine.prev();
            miniPlayerEl.classList.remove("gesture-anim");
            miniPlayerEl.style.transform = "translate3d(-34px, 0, 0)";
            requestAnimationFrame(() => {
              miniPlayerEl.classList.add("gesture-anim");
              miniPlayerEl.style.transform = "";
              miniPlayerEl.style.opacity = "";
            });
          }, 115);
          return;
        }

        if (axis === "y" && dy <= -40) {
          mpSwallowClick = true;
          haptic();
          miniPlayerEl.style.transform = "";
          miniPlayerEl.style.opacity = "";
          switchTab("player");
          return;
        }

        if (axis) {
          mpSwallowClick = true;
          setTimeout(() => {
            mpSwallowClick = false;
          }, 60);
        }
        miniPlayerEl.style.transform = "";
        miniPlayerEl.style.opacity = "";
      };

      miniPlayerEl.addEventListener("pointerup", finishMiniGesture);
      miniPlayerEl.addEventListener("pointercancel", finishMiniGesture);

      miniPlayerEl.addEventListener("click", (e) => {
        if (mpSwallowClick) {
          e.preventDefault();
          e.stopPropagation();
          mpSwallowClick = false;
          return;
        }
        if (e.target.closest("#mini-play-btn")) {
          e.stopPropagation();
          haptic();
          engine.togglePlay();
          return;
        }
        if (e.target.closest("#mini-next-btn")) {
          e.stopPropagation();
          haptic();
          engine.next();
          return;
        }
        if (e.target.closest("#mini-close-btn")) {
          e.stopPropagation();
          haptic();
          state.miniPlayerDismissed = true;
          engine.pause();
          engine.seekTo(0);
          miniPlayerEl.classList.remove("visible");
          showToast(isAppEnglish() ? "Playback stopped" : "Воспроизведение остановлено");
          return;
        }
        switchTab("player");
      });
    }

    // Horizontal touch swipe navigation between bottom sections (enabled by default in state.prefs.swipeTabsEnabled)
    const tabsViewportEl = document.getElementById("tabs-viewport");
    if (tabsViewportEl) {
      let swActive = false;
      let swStartX = 0;
      let swStartY = 0;
      let swDx = 0;
      let swDy = 0;
      let swStartTime = 0;
      let swAxis = null;
      let swTrackedPanel = null;
      let swSwallowClickUntil = 0;

      const isInsideHorizontalInteractiveArea = (target, clientX, clientY) => {
        if (!target || typeof target.closest !== "function") return true;
        if (
          target.closest(
            'input, textarea, select, [contenteditable="true"], #player-seek-track, #dl-preview-slider, #mini-player, #bottom-nav, #np-volume-popover'
          )
        ) {
          return true;
        }
        // Unconditionally exclude touches inside the player cover / CD / Vinyl zone from section swipe
        if (
          !state.playerLyricsOpen &&
          target.closest("#artwork-stage, #artwork-disc-shell, .artwork-frame")
        ) {
          return true;
        }
        if (
          state.activeTab === "player" &&
          !state.playerLyricsOpen &&
          typeof clientX === "number" &&
          typeof clientY === "number"
        ) {
          const coverEl =
            document.getElementById("artwork-disc-shell") ||
            document.getElementById("artwork-stage");
          if (coverEl) {
            const cr = coverEl.getBoundingClientRect();
            if (
              cr.width > 0 &&
              cr.height > 0 &&
              clientX >= cr.left - 8 &&
              clientX <= cr.right + 8 &&
              clientY >= cr.top - 8 &&
              clientY <= cr.bottom + 8
            ) {
              return true;
            }
          }
        }
        let el = target instanceof Element ? target : target.parentElement;
        while (el && el !== tabsViewportEl && el !== document.body) {
          if (el.scrollWidth > el.clientWidth + 6) {
            const ox = window.getComputedStyle(el).overflowX;
            if (ox === "auto" || ox === "scroll") {
              return true;
            }
          }
          el = el.parentElement;
        }
        return false;
      };

      const resetTrackedPanelTransform = () => {
        if (swTrackedPanel) {
          swTrackedPanel.style.transition = "";
          swTrackedPanel.style.transform = "";
          swTrackedPanel = null;
        }
      };

      tabsViewportEl.addEventListener(
        "touchstart",
        (e) => {
          if (state.prefs.swipeTabsEnabled === false) return;
          if (discSpinState.isHolding || discSpinState.isDragging) {
            swActive = false;
            resetTrackedPanelTransform();
            return;
          }
          if (!e.touches || e.touches.length !== 1) {
            swActive = false;
            resetTrackedPanelTransform();
            return;
          }
          if (state.activeModal || state.volPopoverOpen) return;
          const t = e.touches[0];
          const vw = window.innerWidth || document.documentElement.clientWidth || 360;
          // Respect Android system edge back-gestures
          if (t.clientX < 22 || t.clientX > vw - 22) return;
          if (isInsideHorizontalInteractiveArea(e.target, t.clientX, t.clientY)) return;

          swActive = true;
          swStartX = t.clientX;
          swStartY = t.clientY;
          swDx = 0;
          swDy = 0;
          swStartTime = Date.now();
          swAxis = null;
          swTrackedPanel = document.getElementById(`tab-${state.activeTab}`);
        },
        { passive: true }
      );

      tabsViewportEl.addEventListener(
        "touchmove",
        (e) => {
          if (!swActive || !e.touches || e.touches.length !== 1) return;
          if (
            state.prefs.swipeTabsEnabled === false ||
            state.activeModal ||
            discSpinState.isHolding ||
            discSpinState.isDragging
          ) {
            swActive = false;
            resetTrackedPanelTransform();
            return;
          }
          const t = e.touches[0];
          swDx = t.clientX - swStartX;
          swDy = t.clientY - swStartY;

          if (!swAxis) {
            if (Math.hypot(swDx, swDy) < 12) return;
            swAxis = Math.abs(swDx) > Math.abs(swDy) * 1.35 ? "x" : "y";
          }

          if (swAxis === "x" && swTrackedPanel) {
            const curIdx = BOTTOM_TAB_ORDER.indexOf(state.activeTab);
            const hasNeighbor =
              swDx < 0
                ? curIdx >= 0 && curIdx < BOTTOM_TAB_ORDER.length - 1
                : curIdx > 0;
            const damp = hasNeighbor ? 0.25 : 0.07;
            const tx = Math.max(-52, Math.min(52, swDx * damp));
            swTrackedPanel.style.transition = "none";
            swTrackedPanel.style.transform = `translate3d(${tx.toFixed(1)}px, 0, 0)`;
          }
        },
        { passive: true }
      );

      const finishTabSwipe = () => {
        if (!swActive) return;
        const axis = swAxis;
        const dx = swDx;
        const dt = Math.max(1, Date.now() - swStartTime);
        swActive = false;
        swAxis = null;
        resetTrackedPanelTransform();

        if (axis !== "x" || state.prefs.swipeTabsEnabled === false || state.activeModal) {
          return;
        }
        const absDx = Math.abs(dx);
        const vel = absDx / dt;
        if (absDx < 54 && !(absDx >= 32 && vel >= 0.38)) {
          return;
        }

        const curIdx = BOTTOM_TAB_ORDER.indexOf(state.activeTab);
        if (curIdx < 0) return;

        if (dx < 0 && curIdx < BOTTOM_TAB_ORDER.length - 1) {
          swSwallowClickUntil = Date.now() + 280;
          navigateBottomBar(BOTTOM_TAB_ORDER[curIdx + 1], "next");
        } else if (dx > 0 && curIdx > 0) {
          swSwallowClickUntil = Date.now() + 280;
          navigateBottomBar(BOTTOM_TAB_ORDER[curIdx - 1], "prev");
        }
      };

      tabsViewportEl.addEventListener("touchend", finishTabSwipe, { passive: true });
      tabsViewportEl.addEventListener(
        "touchcancel",
        () => {
          swActive = false;
          swAxis = null;
          resetTrackedPanelTransform();
        },
        { passive: true }
      );

      tabsViewportEl.addEventListener(
        "click",
        (e) => {
          if (Date.now() < swSwallowClickUntil) {
            e.preventDefault();
            e.stopPropagation();
            swSwallowClickUntil = 0;
          }
        },
        true
      );
    }

    // Queue Header Bar, Search, Two-Way Sort, Library Tabs
    document
      .getElementById("btn-open-queues-modal")
      ?.addEventListener("click", () => {
        haptic();
        openModal("queuesManager");
      });

    document
      .getElementById("btn-toggle-queue-view")
      ?.addEventListener("click", (e) => {
        e.stopPropagation();
        haptic();
        if (state.libraryFilter === "queue") {
          state.libraryFilter = state.lastNonQueueFilter || "all";
        } else {
          state.lastNonQueueFilter = state.libraryFilter || "all";
          state.libraryFilter = "queue";
        }
        renderLibraryTab();
      });

    document.getElementById("lib-search-input")?.addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      renderLibraryTab();
    });

    document.getElementById("btn-jump-import-scan")?.addEventListener("click", () => {
      jumpToFilesImportCard();
    });

    document.getElementById("btn-open-sort-menu")?.addEventListener("click", () => {
      openModal("sortPicker");
    });

    document.querySelectorAll(".lib-seg-btn[data-filter]").forEach((segBtn) => {
      segBtn.addEventListener("click", () => {
        haptic();
        const nextFilter = segBtn.dataset.filter;
        if (state.selectionMode && state.libraryFilter !== nextFilter) {
          state.selectionMode = false;
          state.selectedIds.clear();
          state.selectedFolders.clear();
        }
        state.libraryFilter = nextFilter;
        state.lastNonQueueFilter = nextFilter;
        state.libraryGroupSelection = null;
        renderLibraryTab();
      });
    });

    // Online Downloads vs Video Audio Extractor Mode Switcher
    document.querySelectorAll("#dl-mode-seg-bar [data-dl-mode]").forEach((modeBtn) => {
      modeBtn.addEventListener("click", () => {
        haptic();
        const nextMode = modeBtn.dataset.dlMode === "video" ? "video" : "online";
        if (state.dl.subMode === nextMode) return;
        state.dl.subMode = nextMode;
        if (nextMode === "video") {
          stopScPreview();
        }
        renderDownloadsTab();
      });
    });

    document.getElementById("video-extract-file-input")?.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      inspectBrowserVideoFile(file);
      e.target.value = "";
    });

    // Online Downloads Tab Controls (Center Bottom-Bar Section)
    document.querySelectorAll(".dl-plat-chip[data-dl-plat]").forEach((chip) => {
      chip.addEventListener("click", () => {
        haptic();
        const nextPlat = chip.dataset.dlPlat;
        state.dl.platform = nextPlat;
        state.dl.error = "";
        if (nextPlat === "direct" || nextPlat === "spotify") {
          renderDownloadsTab();
          if (nextPlat === "spotify") {
            setTimeout(() => {
              document.getElementById("dl-direct-url-input")?.focus();
            }, 60);
          }
          return;
        }
        // Instant client-side filter if we already have unified results with items for this source!
        if (nextPlat === "all" && state.dl.lastFetchMode === "all" && state.dl.results.length > 0) {
          renderDownloadsTab();
          return;
        }
        if (
          nextPlat !== "all" &&
          state.dl.lastFetchMode === "all" &&
          state.dl.results.some((it) => it.platformId === nextPlat)
        ) {
          renderDownloadsTab();
          return;
        }
        runOnlineSearch(undefined, nextPlat);
      });
    });

    document.querySelectorAll(".dl-quick-chip[data-quick-q]").forEach((qChip) => {
      qChip.addEventListener("click", () => {
        haptic();
        const presetQ = qChip.dataset.quickQ || "";
        const inp = document.getElementById("dl-search-input");
        if (inp) inp.value = presetQ;
        if (state.dl.platform === "direct") state.dl.platform = "all";
        runOnlineSearch(presetQ, state.dl.platform);
      });
    });

    document.getElementById("btn-dl-search-go")?.addEventListener("click", () => {
      haptic();
      runOnlineSearch();
    });

    document.getElementById("dl-search-input")?.addEventListener("input", (e) => {
      requestScSuggestions(e.target.value || "");
    });

    document.getElementById("dl-search-input")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        haptic();
        runOnlineSearch();
      }
    });

    document.getElementById("btn-dl-verify-url")?.addEventListener("click", () => {
      haptic();
      const raw = document.getElementById("dl-direct-url-input")?.value || "";
      verifyDirectUrlSafety(raw);
    });

    document.getElementById("dl-direct-url-input")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        haptic();
        verifyDirectUrlSafety(e.target.value || "");
      }
    });

    window.addEventListener("online", () => {
      updateNetworkStatusPill();
      if (state.activeTab === "downloads" && state.dl.error) {
        runOnlineSearch();
      }
    });

    window.addEventListener("offline", () => {
      updateNetworkStatusPill();
    });

    // Global hidden file & cover inputs (triggered from Settings -> Файлы and Cover Picker)
    const fileInput = document.getElementById("browser-file-input");
    const coverInput = document.getElementById("cover-file-input");

    fileInput?.addEventListener("change", async (e) => {
      const files = Array.from(e.target.files || []);
      if (files.length === 0) return;
      showToast(`Чтение тегов и обложек (${files.length})...`);
      const parsed = [];
      for (const f of files) {
        parsed.push(await window.SonoraAudioEngine.parseLocalBrowserFile(f));
      }
      mergeImportedTracks(parsed, "Локальные файлы");
      fileInput.value = "";
    });

    coverInput?.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          window.onAndroidCoverPicked(reader.result);
        }
      };
      reader.readAsDataURL(file);
      coverInput.value = "";
    });

    document
      .getElementById("center-modal-overlay")
      ?.addEventListener("click", (e) => {
        if (e.target.id === "center-modal-overlay") {
          closeModal();
        }
      });

    window.addEventListener("keydown", (e) => {
      if (
        e.target.tagName === "INPUT" ||
        e.target.tagName === "TEXTAREA" ||
        e.target.tagName === "SELECT"
      ) {
        return;
      }
      if (e.key === "Escape" && state.activeModal) {
        closeModal();
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        engine.togglePlay();
      } else if (e.code === "ArrowRight") {
        engine.skipSeconds(state.prefs.skipStepSec || 15);
      } else if (e.code === "ArrowLeft") {
        engine.skipSeconds(-(state.prefs.skipStepSec || 15));
      } else if (e.key === "n" || e.key === "N") {
        engine.next();
      } else if (e.key === "p" || e.key === "P") {
        engine.prev();
      }
    });
  }

  engine.onChange((event, snap) => {
    if (snap && snap.playing && state.dl.preview && state.dl.preview.playing) {
      stopScPreview();
    }
    if (window.SonoraAndroid && window.SonoraAndroid.drainPlaybackStats) {
      // Drain accurate native foreground/background listening time & play counts (throttled on ticks)
      if (
        (event !== "tick" && event !== "seek" && event !== "seek_changed") ||
        ++state.statsSaveCounter % 20 === 0
      ) {
        drainNativePlaybackStats();
      }
    } else {
      // Browser preview fallback: accurate wall-clock listen time + per-load/loop play counts
      const now = performance.now();
      if (event === "track_loaded" || event === "track_looped") {
        state.webLoadCounted = false;
      }
      if (snap.playing && snap.track) {
        if (!state.webLoadCounted) {
          state.webLoadCounted = true;
          state.playCounts[snap.track.id] =
            (state.playCounts[snap.track.id] || 0) + 1;
          if (window.SonoraRecap && typeof window.SonoraRecap.recordPlaybackDelta === "function") {
            window.SonoraRecap.recordPlaybackDelta(snap.track.id, 0, 1);
            window.SonoraRecap.refreshTopBanner();
          }
          savePlayStats();
        }
        if (state.lastWebTickNow > 0) {
          const delta = now - state.lastWebTickNow;
          if (delta > 0 && delta < 3000) {
            const roundedDelta = Math.round(delta);
            state.listenTimeMs[snap.track.id] =
              (state.listenTimeMs[snap.track.id] || 0) + roundedDelta;
            if (window.SonoraRecap && typeof window.SonoraRecap.recordPlaybackDelta === "function") {
              window.SonoraRecap.recordPlaybackDelta(snap.track.id, roundedDelta, 0);
            }
            if (++state.statsSaveCounter % 8 === 0) {
              savePlayStats();
            }
          }
        }
        state.lastWebTickNow = now;
      } else {
        if (state.lastWebTickNow > 0) {
          savePlayStats();
        }
        state.lastWebTickNow = 0;
      }
    }

    if (event === "sleep_triggered") {
      showToast("🌙 Таймер сна остановил воспроизведение");
    }

    if (event === "headset_button_event") {
      const info = getAudioOutputInfo();
      const mon = document.getElementById("hp-signal-monitor");
      const valEl = document.getElementById("hp-sig-val");
      const badgeEl = document.getElementById("hp-sig-badge");
      if (mon && valEl && badgeEl && info.lastSignalLabel) {
        mon.classList.add("has-signal", "pulse");
        valEl.textContent = `${info.lastSignalLabel}${
          info.lastSignalSource ? ` • ${info.lastSignalSource}` : ""
        }`;
        badgeEl.textContent = info.lastSignalTime
          ? `${info.lastSignalTime}${
              info.signalCount ? ` (#${info.signalCount})` : ""
            }`
          : "Принято";
        setTimeout(() => mon.classList.remove("pulse"), 550);
      }
    }

    if (
      event === "audio_devices_changed" ||
      event === "headphone_connected" ||
      event === "headphone_connected_resumed" ||
      event === "headphone_disconnected" ||
      event === "headphone_disconnected_paused"
    ) {
      updatePlayerAudioDeviceBadge();
      if (state.activeTab === "settings" && state.settingsSubTab === "audio") {
        renderSettingsTab();
      }
      if (event === "headphone_connected") {
        const info = getAudioOutputInfo();
        showToast(`🎧 Подключено: ${info.activeName}`);
      } else if (event === "headphone_connected_resumed") {
        const info = getAudioOutputInfo();
        showToast(`🎧 Автозапуск в наушниках: ${info.activeName}`);
      } else if (event === "headphone_disconnected_paused") {
        if (isPreviewCurrentlyPlaying()) {
          pauseActivePreview();
        }
        showToast("⏸ Пауза: наушники отключены");
      } else if (event === "headphone_disconnected") {
        showToast("🔌 Наушники отключены");
      }
    }

    if (event === "system_volume_zero_paused") {
      scPreviewPausedByZeroVol = false;
      if (isPreviewCurrentlyPlaying()) {
        pauseActivePreview();
      }
      showToast("🔇 Громкость 0 — пауза");
    } else if (event === "system_volume_zero_idle") {
      if (isPreviewCurrentlyPlaying()) {
        scPreviewPausedByZeroVol = true;
        pauseActivePreview();
        showToast("🔇 Громкость 0 — предпрослушивание на паузе");
      }
    } else if (event === "system_volume_resumed") {
      scPreviewPausedByZeroVol = false;
      showToast("🔊 Воспроизведение продолжено");
    } else if (event === "system_volume_restored_idle") {
      if (
        scPreviewPausedByZeroVol &&
        state.dl &&
        state.dl.preview &&
        state.dl.preview.item
      ) {
        scPreviewPausedByZeroVol = false;
        if (!engine.getSnapshot().playing) {
          resumeActivePreview();
          showToast("🔊 Предпрослушивание продолжено");
        }
      }
    }

    if (event === "tick") {
      updateProgressUi(snap);
      updateLiveMostPlayedDom();
      if (snap.playing && Date.now() - lastQueueSessionSaveMs >= 6000) {
        saveQueueSession(true);
      }
      if (state.activeTab === "player" && !state.playerLyricsOpen) {
        const disc = document.getElementById("vinyl-disc-wrapper");
        if (disc) disc.classList.toggle("is-playing", snap.playing);
      }
      return;
    }

    if (event === "seek" || event === "seek_changed") {
      updateProgressUi(snap);
      if (Date.now() - lastQueueSessionSaveMs >= 1500) {
        saveQueueSession(true);
      }
      return;
    }

    if (
      event === "track_loaded" ||
      event === "queue_changed" ||
      event === "state_changed"
    ) {
      saveQueueSession(event === "state_changed");
    }

    if (event === "widget_favorite_changed") {
      drainPendingWidgetFavorites();
    }

    if (
      event === "widget_shuffle_changed" ||
      event === "service_resumed" ||
      event === "service_connected"
    ) {
      if (typeof engine.widgetShuffled === "boolean") {
        state.isQueueShuffled = engine.widgetShuffled && engine.queue.length > 1;
      }
      saveQueueSession();
    }

    updateQueueHeaderBar();
    renderNowPlayingMeta();
    renderPlayerControls();
    renderMiniPlayer();
    if (
      state.activeTab === "settings" &&
      state.settingsSubTab === "appearance" &&
      event !== "seek" &&
      event !== "volume_changed"
    ) {
      renderSettingsTab();
    }
    if (state.activeTab === "library" && event !== "seek" && event !== "volume_changed") {
      renderLibraryTab();
    }
    if (
      state.activeTab === "playlists" &&
      event !== "seek" &&
      event !== "volume_changed"
    ) {
      renderPlaylistsTab();
    }
  });

  const ICON_PLAY_LG = `<svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor"><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11-6.86a1 1 0 0 0 0-1.7l-11-6.86A1 1 0 0 0 8 5.14z"/></svg>`;
  const ICON_PAUSE_LG = `<svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>`;
  const ICON_PLAY_SM = `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>`;
  const ICON_PAUSE_SM = `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>`;

  window.onAndroidOpenTab = (tabId) => {
    if (tabId && ["library", "player", "downloads", "playlists", "settings"].includes(tabId)) {
      switchTab(tabId);
    }
  };

  window.onAndroidCheckWidgetSync = () => {
    if (drainPendingWidgetFavorites()) {
      renderAll();
    }
  };

  // ==================== IN-APP OTA SELF-UPDATER (v1.9.20+) ====================

  function formatBytesCompact(bytes) {
    const b = Number(bytes || 0);
    if (b <= 0) return "";
    if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} МБ`;
    if (b >= 1024) return `${Math.round(b / 1024)} КБ`;
    return `${b} Б`;
  }

  function syncOtaBadges() {
    const show = Boolean(state.ota.hasUpdate);
    const navBadge = document.getElementById("nav-ota-badge");
    const subDot = document.getElementById("ota-subtab-dot");
    if (navBadge) navBadge.style.display = show ? "inline-flex" : "none";
    if (subDot) subDot.style.display = show ? "inline-block" : "none";
  }

  function buildOtaUpdateCardHtml() {
    const ota = state.ota;
    const isDownloading = ota.status === "downloading";
    const isChecking = ota.status === "checking";
    const isReady = ota.status === "ready_to_install" || ota.status === "awaiting_permission";
    const sizeText = ota.sizeBytes > 0 ? ` • ${formatBytesCompact(ota.sizeBytes)}` : "";

    let statusLine = "Канал релизов подключён. Новые сборки загружаются и ставятся прямо внутри Sonora.";
    if (isChecking) {
      statusLine = "Проверяем наличие новой сборки на GitHub Releases…";
    } else if (ota.status === "error" && ota.error) {
      statusLine = `⚠ ${escapeHtml(ota.error)}`;
    } else if (ota.status === "up_to_date") {
      const realBld =
        window.SONORA_REAL_BUILD_COUNT ||
        (Array.isArray(window.SONORA_CHANGELOG) ? window.SONORA_CHANGELOG.length : 64);
      statusLine = `✓ У вас установлена самая свежая версия Sonora v${escapeHtml(
        window.SONORA_APP_VERSION
      )} (сборка #${realBld}).`;
    } else if (ota.hasUpdate && !isDownloading && !isReady) {
      statusLine = "Найдена более свежая сборка! Нажмите «Скачать и обновить» для автоматической установки поверх.";
    } else if (ota.status === "awaiting_permission") {
      statusLine = "Включите переключатель «Разрешить из этого источника» — окно установки откроется само.";
    } else if (isReady) {
      statusLine = "✓ Пакет обновления скачан и проверен по SHA-256. Готов к установке!";
    }

    let releaseBoxHtml = "";
    if (ota.hasUpdate) {
      const notesList = Array.isArray(ota.notes) && ota.notes.length > 0
        ? `<ul class="ota-rel-notes">${ota.notes
            .slice(0, 5)
            .map((n) => `<li>${escapeHtml(String(n))}</li>`)
            .join("")}</ul>`
        : "";
      const remoteDisplayBuild =
        ota.remoteRealBuildCount ||
        (ota.remoteCode >= 232 ? ota.remoteCode - 169 : ota.remoteCode);
      releaseBoxHtml = `
        <div class="ota-release-box">
          <div class="ota-rel-ver">Доступна Sonora v${escapeHtml(ota.remoteVersion)}${
        remoteDisplayBuild ? ` (сборка #${remoteDisplayBuild})` : ""
      }${sizeText}</div>
          ${ota.title ? `<div class="ota-rel-title">${escapeHtml(ota.title)}</div>` : ""}
          ${ota.summary ? `<div class="ota-rel-summary">${escapeHtml(ota.summary)}</div>` : ""}
          ${notesList}
        </div>
      `;
    }

    let progressHtml = "";
    if (isDownloading) {
      const pct = ota.percent >= 0 ? Math.min(100, Math.max(2, ota.percent)) : 25;
      const dlText = formatBytesCompact(ota.downloadedBytes) || "0 КБ";
      const totText = ota.totalBytes > 0 ? ` / ${formatBytesCompact(ota.totalBytes)}` : "";
      const spdText = ota.speedBps > 0 ? ` • ${formatBytesCompact(ota.speedBps)}/с` : "";
      progressHtml = `
        <div class="ota-progress-wrap" id="ota-live-progress">
          <div class="ota-progress-bar">
            <div class="ota-progress-fill" id="ota-progress-fill" style="width:${pct}%"></div>
          </div>
          <div class="ota-progress-meta">
            <span id="ota-progress-stage">${escapeHtml(ota.stage || "Скачивание APK…")}</span>
            <span id="ota-progress-nums">${
              ota.percent >= 0 ? `${ota.percent}% • ` : ""
            }${dlText}${totText}${spdText}</span>
          </div>
        </div>
      `;
    }

    let actionBtnsHtml = "";
    if (isDownloading) {
      actionBtnsHtml = `
        <button class="pill-btn" id="btn-ota-cancel" type="button">Отменить скачивание</button>
      `;
    } else if (isReady) {
      actionBtnsHtml = `
        <button class="pill-btn accent ota-primary-btn" id="btn-ota-install-ready" type="button">📦 Установить обновление</button>
        <button class="pill-btn" id="btn-ota-check" type="button">Перепроверить</button>
      `;
    } else if (ota.hasUpdate) {
      actionBtnsHtml = `
        <button class="pill-btn accent ota-primary-btn" id="btn-ota-download" type="button">⬇ Скачать и обновить (v${escapeHtml(
          ota.remoteVersion
        )})</button>
        <button class="pill-btn" id="btn-ota-check" type="button">⟳</button>
      `;
    } else {
      actionBtnsHtml = `
        <button class="pill-btn accent ota-primary-btn" id="btn-ota-check" type="button" ${
          isChecking ? "disabled" : ""
        }>${isChecking ? "Проверка обновлений…" : "↻ Проверить обновления"}</button>
      `;
    }

    return `
      <div class="ota-update-card ${ota.hasUpdate ? "has-update" : ""}" id="ota-update-card">
        <div class="ota-head-row">
          <div class="ota-head-title">
            <span>Обновление приложения</span>
          </div>
          <span class="ota-repo-pill">GitHub • ${escapeHtml(
            (state.prefs.updateSource || "").includes("/rust/update-rust.json")
              ? "1000OfDead/Sonora (rust)"
              : state.prefs.updateSource || "1000OfDead/Sonora (rust)"
          )}</span>
        </div>
        <div class="ota-status-line" id="ota-status-line">${statusLine}</div>
        ${releaseBoxHtml}
        ${progressHtml}
        <div class="ota-actions-row">
          ${actionBtnsHtml}
        </div>
        <div class="toggle-row" style="margin-top:12px; padding-top:10px; border-top:1px solid var(--border);">
          <div>
            <div class="toggle-title" style="font-size:12.5px;">Проверять обновления при запуске</div>
            <div class="toggle-sub" style="font-size:11px;">Автоматически уведомлять о выходе новой версии Sonora</div>
          </div>
          <button class="switch-btn ${
            state.prefs.autoCheckUpdates !== false ? "on" : ""
          }" id="ota-toggle-autocheck" type="button"><span></span></button>
        </div>
      </div>
    `;
  }

  function bindOtaUpdateCardEvents() {
    document.getElementById("btn-ota-check")?.addEventListener("click", () => {
      haptic();
      triggerAppUpdateCheck(false);
    });
    document.getElementById("btn-ota-download")?.addEventListener("click", () => {
      haptic();
      triggerAppUpdateDownload();
    });
    document.getElementById("btn-ota-cancel")?.addEventListener("click", () => {
      haptic();
      if (window.SonoraAndroid && typeof window.SonoraAndroid.cancelAppUpdateDownload === "function") {
        window.SonoraAndroid.cancelAppUpdateDownload();
      }
    });
    document.getElementById("btn-ota-install-ready")?.addEventListener("click", () => {
      haptic();
      if (window.SonoraAndroid && typeof window.SonoraAndroid.installReadyAppUpdate === "function") {
        window.SonoraAndroid.installReadyAppUpdate();
      } else if (state.ota.apkUrl) {
        window.location.href = state.ota.apkUrl;
      }
    });
    document.getElementById("ota-toggle-autocheck")?.addEventListener("click", () => {
      haptic();
      state.prefs.autoCheckUpdates = state.prefs.autoCheckUpdates === false;
      savePrefs();
      renderSettingsTab();
    });
  }

  function refreshOtaCardIfVisible() {
    syncOtaBadges();
    if (state.activeTab === "settings" && state.settingsSubTab === "changelog") {
      renderSettingsTab();
    }
  }

  function triggerAppUpdateCheck(silent = false) {
    const src = state.prefs.updateSource || "1000OfDead/Sonora";
    if (!silent) {
      state.ota.status = "checking";
      state.ota.error = "";
      refreshOtaCardIfVisible();
    }
    if (window.SonoraAndroid && typeof window.SonoraAndroid.checkAppUpdate === "function") {
      window.SonoraAndroid.checkAppUpdate(src, Boolean(silent));
      return;
    }
    // Browser preview fallback (/api/app-update)
    fetch("/api/app-update", { cache: "no-store" })
      .then((r) => r.json())
      .then((m) => {
        const remoteCode = Number(m.versionCode || 0);
        const localCode = Number(window.SONORA_BUILD_NUMBER || 0);
        window.onAndroidAppUpdateEvent({
          status: "check_result",
          ok: true,
          silent: Boolean(silent),
          hasUpdate: remoteCode > localCode,
          localCode,
          localVersion: window.SONORA_APP_VERSION,
          remoteCode,
          remoteVersion: m.versionName || window.SONORA_APP_VERSION,
          title: m.title || "",
          summary: m.summary || "",
          notes: m.notes || [],
          apkUrl: m.apkUrl || "/Sonora-v1.9.20.apk",
          sizeBytes: Number(m.sizeBytes || 0),
          sha256: m.sha256 || ""
        });
      })
      .catch((err) => {
        if (!silent) {
          window.onAndroidAppUpdateEvent({
            status: "check_error",
            ok: false,
            error: err.message || "Сервер обновлений недоступен"
          });
        }
      });
  }

  function triggerAppUpdateDownload() {
    if (!state.ota.apkUrl) {
      showToast("Ссылка на пакет обновления не найдена");
      return;
    }
    if (window.SonoraAndroid && typeof window.SonoraAndroid.downloadAppUpdate === "function") {
      state.ota.status = "downloading";
      state.ota.percent = 0;
      state.ota.downloadedBytes = 0;
      state.ota.stage = "Подготовка скачивания…";
      refreshOtaCardIfVisible();
      window.SonoraAndroid.downloadAppUpdate(
        state.ota.apkUrl,
        state.ota.sha256 || "",
        Number(state.ota.remoteCode || 0)
      );
    } else {
      window.location.href = state.ota.apkUrl;
    }
  }

  window.onAndroidAppUpdateEvent = function (ev) {
    if (!ev || typeof ev !== "object") return;
    const st = ev.status || "";

    if (st === "checking") {
      state.ota.status = "checking";
      state.ota.error = "";
      refreshOtaCardIfVisible();
      return;
    }

    if (st === "check_result") {
      state.ota.lastCheckedAt = Date.now();
      state.ota.hasUpdate = Boolean(ev.hasUpdate);
      state.ota.remoteVersion = String(ev.remoteVersion || "");
      state.ota.remoteCode = Number(ev.remoteCode || 0);
      state.ota.title = String(ev.title || "");
      state.ota.summary = String(ev.summary || "");
      state.ota.notes = Array.isArray(ev.notes) ? ev.notes : [];
      state.ota.apkUrl = String(ev.apkUrl || "");
      state.ota.sizeBytes = Number(ev.sizeBytes || 0);
      state.ota.sha256 = String(ev.sha256 || "");
      state.ota.error = "";
      state.ota.status = state.ota.hasUpdate ? "available" : "up_to_date";
      refreshOtaCardIfVisible();

      if (state.ota.hasUpdate) {
        showToast(`⬆ Доступна Sonora v${state.ota.remoteVersion}! Откройте «Настройки → Версии»`);
      } else if (!ev.silent) {
        showToast(`✓ Установлена актуальная версия v${window.SONORA_APP_VERSION}`);
      }
      return;
    }

    if (st === "downloading") {
      const wasDownloading = state.ota.status === "downloading";
      state.ota.status = "downloading";
      state.ota.percent = Number(ev.percent ?? 0);
      state.ota.downloadedBytes = Number(ev.downloadedBytes || 0);
      state.ota.totalBytes = Number(ev.totalBytes || state.ota.sizeBytes || 0);
      state.ota.speedBps = Number(ev.speedBps || 0);
      state.ota.stage = String(ev.stage || "Скачивание APK…");

      // Fast in-place progress bar update if already mounted
      const fillEl = document.getElementById("ota-progress-fill");
      const stageEl = document.getElementById("ota-progress-stage");
      const numsEl = document.getElementById("ota-progress-nums");
      if (wasDownloading && fillEl && stageEl && numsEl) {
        const pct = state.ota.percent >= 0 ? Math.min(100, Math.max(2, state.ota.percent)) : 25;
        fillEl.style.width = `${pct}%`;
        stageEl.textContent = state.ota.stage;
        const dlText = formatBytesCompact(state.ota.downloadedBytes) || "0 КБ";
        const totText = state.ota.totalBytes > 0 ? ` / ${formatBytesCompact(state.ota.totalBytes)}` : "";
        const spdText = state.ota.speedBps > 0 ? ` • ${formatBytesCompact(state.ota.speedBps)}/с` : "";
        numsEl.textContent = `${state.ota.percent >= 0 ? `${state.ota.percent}% • ` : ""}${dlText}${totText}${spdText}`;
      } else {
        refreshOtaCardIfVisible();
      }
      return;
    }

    if (st === "ready_to_install" || st === "installer_launched") {
      state.ota.status = "ready_to_install";
      state.ota.percent = 100;
      refreshOtaCardIfVisible();
      if (st === "ready_to_install") {
        showToast("✓ Обновление скачано — подтвердите установку в окне Android");
      }
      return;
    }

    if (st === "awaiting_install_permission") {
      state.ota.status = "awaiting_permission";
      refreshOtaCardIfVisible();
      return;
    }

    if (st === "cancelled") {
      state.ota.status = state.ota.hasUpdate ? "available" : "idle";
      refreshOtaCardIfVisible();
      showToast("Скачивание обновления отменено");
      return;
    }

    if (st === "check_error" || st === "download_error") {
      state.ota.status = "error";
      state.ota.error = String(ev.error || "Ошибка обновления");
      refreshOtaCardIfVisible();
      showToast(`⚠ ${state.ota.error}`);
    }
  };

  function getActiveAppIconObj() {
    const curId = state.prefs && state.prefs.appIcon ? state.prefs.appIcon : "classic";
    return APP_ICON_OPTIONS.find((o) => o.id === curId) || APP_ICON_OPTIONS[0];
  }

  function getActiveAppLogoSrc() {
    return getActiveAppIconObj().src;
  }

  function applyAppLogoImages(syncNative) {
    const iconObj = getActiveAppIconObj();
    const fav = document.getElementById("app-favicon");
    if (fav) fav.href = iconObj.src;
    const dpb = document.getElementById("dpb-app-logo");
    if (dpb) dpb.src = iconObj.src;
    document.querySelectorAll(".vh-logo, .about-hero-logo").forEach((img) => {
      img.src = iconObj.src;
    });
    if (window.SonoraAndroid && typeof window.SonoraAndroid.setAppIcon === "function") {
      try {
        if (syncNative) {
          window.SonoraAndroid.setAppIcon(iconObj.id);
        } else if (typeof window.SonoraAndroid.getAppIcon === "function") {
          const nativeCur = String(window.SonoraAndroid.getAppIcon() || "classic");
          if (nativeCur !== iconObj.id) {
            window.SonoraAndroid.setAppIcon(iconObj.id);
          }
        }
      } catch (_) {}
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (window.SonoraAndroid) {
      document.body.classList.add("is-native-android");
    } else {
      document.body.classList.add("is-browser-preview");
    }
    applyInitialEngineSettings();
    applyAppLogoImages(false);
    bindStaticEvents();
    initYandexTokenOnBoot();
    if (window.SonoraRecap && typeof window.SonoraRecap.init === "function") {
      window.SonoraRecap.init({
        state,
        getAllTracks,
        findTrackById,
        buildCoverMarkup,
        playTrackFromList,
        switchTab,
        savePlaylists,
        renderPlaylistsTab,
        drainNativeStats: drainNativePlaybackStats,
        showToast
      });
    }
    renderAll();
    startVisualizerLoop();
    scheduleAutoCoverRecovery(900);
    if (state.prefs.autoCheckUpdates !== false) {
      setTimeout(() => triggerAppUpdateCheck(true), 2200);
    }
  });
})();
