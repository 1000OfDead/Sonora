/**
 * Universal Cross-Edition Backup, Migration & Cover-Pack Controller
 * Works identically in both Sonora (v1.9.x) and SonoraRust (v2.0.x-rs).
 */
(function () {
  const uiState = {
    // Export options
    expSettings: true,
    expLibraryMeta: true,
    expStats: true,
    expAudioFiles: false,
    expCoverMode: "all", // 'all' | 'custom_only' | 'standalone_images' | 'none'

    // Import options
    impCoverMode: "missing_only", // 'missing_only' | 'all' | 'none'
    impStats: true,
    impLibraryMeta: true,
    impSettings: true,
    impAudioFiles: true,

    // Live status / progress
    busy: false,
    progressText: "",
    progressPct: 0,
    lastResultMsg: "",
    lastResultIsError: false
  };

  let activeCtx = null;

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function isRustEdition() {
    const ver = String(window.SONORA_APP_VERSION || "");
    return ver.includes("-rs") || Number(window.SONORA_BUILD_NUMBER || 0) >= 300;
  }

  function formatDateStamp() {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  function normalizeMatchKey(s) {
    return String(s || "")
      .trim()
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/\s+/g, " ");
  }

  function extractTrackFileName(t) {
    if (!t) return "";
    if (t.fileName && String(t.fileName).trim()) return String(t.fileName).trim();
    const u = String(t.safUri || t.uri || "");
    if (!u) return "";
    try {
      const dec = decodeURIComponent(u);
      const idx = Math.max(dec.lastIndexOf("/"), dec.lastIndexOf(":"));
      return idx >= 0 ? dec.slice(idx + 1) : dec;
    } catch (_) {
      return "";
    }
  }

  function stripExt(fn) {
    const s = String(fn || "");
    const dot = s.lastIndexOf(".");
    return dot > 0 ? s.slice(0, dot).trim() : s.trim();
  }

  function buildExportPayload(ctx, overrideOpts) {
    ctx.drainNativeStats();
    const state = ctx.state;
    const rawTracks = ctx.getUnfilteredLibraryTracks();

    const opts = Object.assign(
      {
        includeSettings: uiState.expSettings,
        includeLibraryMeta: uiState.expLibraryMeta,
        includeStats: uiState.expStats,
        coverMode: uiState.expCoverMode,
        includeAudioFiles: uiState.expAudioFiles
      },
      overrideOpts || {}
    );

    const tracksCatalog = rawTracks.map((raw) => {
      const ov = (state.trackEdits && state.trackEdits[raw.id]) || {};
      const customArtUrl =
        ov.artUrl && (ov.artUrl.includes("/custom_art/") || ov.artUrl.startsWith("data:image/"))
          ? ov.artUrl
          : raw.artUrl && (raw.artUrl.includes("/custom_art/") || raw.artUrl.startsWith("data:image/"))
          ? raw.artUrl
          : "";
      return {
        id: raw.id || "",
        uri: raw.uri || "",
        safUri: raw.safUri || "",
        albumId: typeof raw.albumId === "number" ? raw.albumId : -1,
        fileName: extractTrackFileName(raw),
        title: raw.title || "",
        artist: raw.artist || "",
        album: raw.album || "",
        folder: raw.folder || "Музыка",
        durationMs: Number(raw.durationMs || 0),
        artUrl: ov.artUrl || raw.artUrl || "",
        customArtUrl,
        editTitle: ov.title || "",
        editArtist: ov.artist || "",
        editAlbum: ov.album || ""
      };
    });

    const payload = {
      format: "sonora-universal-backup",
      schemaVersion: 2,
      sourceEdition: isRustEdition() ? "sonora-rust" : "sonora",
      sourceVersion: String(window.SONORA_APP_VERSION || ""),
      exportedAt: new Date().toISOString(),
      exportMode: (overrideOpts && overrideOpts.exportMode) || "full_migration",
      options: opts,
      tracksCatalog
    };

    if (opts.includeSettings) {
      payload.settings = {
        prefs: Object.assign({}, state.prefs),
        customThemePresets: Array.isArray(state.customThemePresets)
          ? state.customThemePresets
          : [],
        customWallpapers: Array.isArray(state.customWallpapers)
          ? state.customWallpapers.map((w) => ({
              id: w.id,
              name: w.name,
              src: w.src && !w.src.startsWith("data:") ? w.src : ""
            }))
          : []
      };
    }

    if (opts.includeLibraryMeta) {
      payload.libraryMeta = {
        favorites: Array.from(state.favorites || []),
        playlists: Array.isArray(state.playlists)
          ? state.playlists.map((pl) => Object.assign({}, pl))
          : [],
        trackEdits: Object.assign({}, state.trackEdits || {}),
        lyricsMap: Object.assign({}, state.lyricsMap || {}),
        savedQueues: Array.isArray(state.savedQueues) ? state.savedQueues : []
      };
    } else if (opts.coverMode === "standalone_images" && Array.isArray(state.playlists)) {
      payload.libraryMeta = {
        playlists: state.playlists.map((pl) => ({
          id: pl.id,
          name: pl.name,
          artUrl: pl.artUrl || pl.cover || ""
        }))
      };
    }

    if (opts.includeStats) {
      payload.stats = {
        playCounts: Object.assign({}, state.playCounts || {}),
        listenTimeMs: Object.assign({}, state.listenTimeMs || {}),
        periodStats:
          window.SonoraRecap &&
          typeof window.SonoraRecap.exportPeriodStats === "function"
            ? window.SonoraRecap.exportPeriodStats()
            : {}
      };
    }

    return payload;
  }

  function buildTargetTracksSnapshot(ctx) {
    const state = ctx.state;
    const rawTracks = ctx.getUnfilteredLibraryTracks();
    return rawTracks.map((raw) => {
      const ov = (state.trackEdits && state.trackEdits[raw.id]) || {};
      return {
        id: raw.id || "",
        uri: raw.uri || "",
        safUri: raw.safUri || "",
        albumId: typeof raw.albumId === "number" ? raw.albumId : -1,
        fileName: extractTrackFileName(raw),
        title: raw.title || "",
        artist: raw.artist || "",
        editTitle: ov.title || "",
        editArtist: ov.artist || "",
        durationMs: Number(raw.durationMs || 0),
        currentArtUrl: ov.artUrl || raw.artUrl || ""
      };
    });
  }

  function matchTracksInJsFallback(backupCatalog, targetTracks) {
    const byId = new Map();
    const byUri = new Map();
    const byFn = new Map();
    const byStem = new Map();
    const byTitleArtist = new Map();
    const byTitleDur = new Map();

    for (const t of targetTracks) {
      if (t.id) byId.set(t.id, t);
      if (t.uri) byUri.set(t.uri, t);
      const fn = normalizeMatchKey(t.fileName);
      if (fn) {
        if (!byFn.has(fn)) byFn.set(fn, t);
        const st = stripExt(fn);
        if (st && !byStem.has(st)) byStem.set(st, t);
      }
      for (const [ti, ar] of [
        [t.title, t.artist],
        [t.editTitle, t.editArtist]
      ]) {
        const nt = normalizeMatchKey(ti);
        const na = normalizeMatchKey(ar);
        if (nt) {
          if (na && !byTitleArtist.has(`${nt}|${na}`)) {
            byTitleArtist.set(`${nt}|${na}`, t);
          }
          const dBucket = Math.round((t.durationMs || 0) / 2000);
          if (dBucket > 0 && !byTitleDur.has(`${nt}#${dBucket}`)) {
            byTitleDur.set(`${nt}#${dBucket}`, t);
          }
        }
      }
    }

    const idMap = {};
    for (const b of backupCatalog || []) {
      if (!b) continue;
      let hit =
        (b.id && byId.get(b.id)) ||
        (b.uri && byUri.get(b.uri)) ||
        (b.fileName && byFn.get(normalizeMatchKey(b.fileName))) ||
        null;

      if (!hit) {
        for (const ti of [b.title, b.editTitle]) {
          const nt = normalizeMatchKey(ti);
          if (!nt) continue;
          for (const ar of [b.artist, b.editArtist]) {
            const na = normalizeMatchKey(ar);
            if (na && byTitleArtist.has(`${nt}|${na}`)) {
              hit = byTitleArtist.get(`${nt}|${na}`);
              break;
            }
          }
          if (hit) break;
        }
      }
      if (!hit && b.fileName) {
        const st = stripExt(normalizeMatchKey(b.fileName));
        if (st && byStem.has(st)) hit = byStem.get(st);
      }
      if (!hit && b.durationMs > 0) {
        const dBucket = Math.round(b.durationMs / 2000);
        const nt = normalizeMatchKey(b.title || b.editTitle);
        if (nt) {
          hit =
            byTitleDur.get(`${nt}#${dBucket}`) ||
            byTitleDur.get(`${nt}#${dBucket - 1}`) ||
            byTitleDur.get(`${nt}#${dBucket + 1}`) ||
            null;
        }
      }
      if (hit && b.id && hit.id) {
        idMap[b.id] = hit.id;
      }
    }
    return idMap;
  }

  function adaptEqBandsForCurrentEdition(incomingBands) {
    const rust = isRustEdition();
    const targetLen = rust ? 10 : 5;
    if (!Array.isArray(incomingBands) || incomingBands.length === 0) {
      return new Array(targetLen).fill(0);
    }
    const clean = incomingBands.map((v) =>
      Math.max(-100, Math.min(100, Math.round(Number(v) || 0)))
    );
    if (clean.length === targetLen) return clean;
    if (rust && clean.length === 5) {
      const [b0, b1, b2, b3, b4] = clean;
      return [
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
    }
    if (!rust && clean.length >= 10) {
      return [clean[0], clean[3], clean[5], clean[7], clean[9]];
    }
    return clean.slice(0, targetLen);
  }

  function applyImportDataToApp(ctx, data) {
    const state = ctx.state;
    const idMap = data.idMap || {};
    const appliedCovers = data.appliedCovers || {};
    const importedTracks = Array.isArray(data.importedAudioTracks)
      ? data.importedAudioTracks
      : [];

    // 1. Add newly imported audio tracks (if audio files were included in archive)
    let addedTracksCount = 0;
    if (importedTracks.length > 0 && uiState.impAudioFiles) {
      const existingUris = new Set(
        ctx.getUnfilteredLibraryTracks().map((t) => t.uri).filter(Boolean)
      );
      for (const nt of importedTracks) {
        if (!nt || !nt.uri || existingUris.has(nt.uri)) continue;
        state.userTracks.push(nt);
        existingUris.add(nt.uri);
        addedTracksCount++;
      }
      if (addedTracksCount > 0) {
        ctx.saveUserTracks();
      }
    }

    // 2. Apply imported covers (missing_only or all)
    let coversCount = 0;
    for (const [targetId, coverUrl] of Object.entries(appliedCovers)) {
      if (!targetId || !coverUrl) continue;
      if (!state.trackEdits[targetId]) state.trackEdits[targetId] = {};
      state.trackEdits[targetId].artUrl = coverUrl;
      coversCount++;
    }

    // 3. Apply Library Metadata: Favorites, Playlists, Track Edits, Lyrics
    let favAddedCount = 0;
    let playlistsImportedCount = 0;
    const libMeta = data.libraryMeta;
    if (libMeta && uiState.impLibraryMeta) {
      if (Array.isArray(libMeta.favorites)) {
        for (const oldId of libMeta.favorites) {
          const targetId = idMap[oldId];
          if (targetId && !state.favorites.has(targetId)) {
            state.favorites.add(targetId);
            favAddedCount++;
          }
        }
        ctx.saveFavorites();
      }

      if (libMeta.trackEdits && typeof libMeta.trackEdits === "object") {
        for (const [oldId, editObj] of Object.entries(libMeta.trackEdits)) {
          const targetId = idMap[oldId];
          if (!targetId || !editObj || typeof editObj !== "object") continue;
          const cur = Object.assign({}, state.trackEdits[targetId] || {});
          if (editObj.title) cur.title = editObj.title;
          if (editObj.artist) cur.artist = editObj.artist;
          if (editObj.album) cur.album = editObj.album;
          // Note: artUrl is controlled strictly by appliedCovers (respecting missing_only / all / none)
          state.trackEdits[targetId] = cur;
        }
      }

      if (libMeta.lyricsMap && typeof libMeta.lyricsMap === "object") {
        for (const [k, lyrVal] of Object.entries(libMeta.lyricsMap)) {
          if (!lyrVal) continue;
          if (k.startsWith("sig::")) {
            if (!state.lyricsMap[k]) state.lyricsMap[k] = lyrVal;
          } else {
            const targetId = idMap[k];
            if (targetId) {
              state.lyricsMap[targetId] = lyrVal;
            }
          }
        }
        ctx.saveLyrics();
      }

      if (Array.isArray(libMeta.playlists)) {
        for (const srcPl of libMeta.playlists) {
          if (!srcPl || !srcPl.name) continue;
          const mappedTrackIds = (Array.isArray(srcPl.trackIds) ? srcPl.trackIds : [])
            .map((oid) => idMap[oid] || (ctx.findTrackById(oid) ? oid : ""))
            .filter(Boolean);

          const existingPl = state.playlists.find(
            (p) =>
              normalizeMatchKey(p.name) === normalizeMatchKey(srcPl.name)
          );
          if (existingPl) {
            for (const tid of mappedTrackIds) {
              if (!existingPl.trackIds.includes(tid)) {
                existingPl.trackIds.push(tid);
              }
            }
            if (!existingPl.artUrl && (srcPl.artUrl || srcPl.cover)) {
              const c = srcPl.artUrl || srcPl.cover;
              if (c.includes("/custom_art/") || c.startsWith("data:image/")) {
                existingPl.artUrl = c;
              }
            }
            playlistsImportedCount++;
          } else {
            const c = srcPl.artUrl || srcPl.cover || "";
            state.playlists.push({
              id: "pl_imp_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
              name: srcPl.name,
              createdAt: srcPl.createdAt || Math.floor(Date.now() / 1000),
              trackIds: Array.from(new Set(mappedTrackIds)),
              artUrl:
                c.includes("/custom_art/") || c.startsWith("data:image/") ? c : ""
            });
            playlistsImportedCount++;
          }
        }
        ctx.savePlaylists();
      }
    }

    if (coversCount > 0 || (libMeta && uiState.impLibraryMeta)) {
      ctx.saveTrackEdits();
    }

    // 4. Apply Listen Time & Play Counts (non-destructive max merge!)
    let statsMergedCount = 0;
    const stats = data.stats;
    if (stats && uiState.impStats) {
      if (stats.listenTimeMs && typeof stats.listenTimeMs === "object") {
        for (const [oldId, ms] of Object.entries(stats.listenTimeMs)) {
          const targetId = idMap[oldId];
          const val = Math.max(0, Math.floor(Number(ms) || 0));
          if (targetId && val > 0) {
            state.listenTimeMs[targetId] = Math.max(
              Number(state.listenTimeMs[targetId] || 0),
              val
            );
            statsMergedCount++;
          }
        }
      }
      if (stats.playCounts && typeof stats.playCounts === "object") {
        for (const [oldId, cnt] of Object.entries(stats.playCounts)) {
          const targetId = idMap[oldId];
          const val = Math.max(0, Math.floor(Number(cnt) || 0));
          if (targetId && val > 0) {
            state.playCounts[targetId] = Math.max(
              Number(state.playCounts[targetId] || 0),
              val
            );
          }
        }
      }
      ctx.savePlayStats();
      if (
        window.SonoraRecap &&
        typeof window.SonoraRecap.importPeriodStats === "function"
      ) {
        window.SonoraRecap.importPeriodStats(
          stats.periodStats || null,
          idMap,
          state.listenTimeMs,
          state.playCounts
        );
      }
    }

    // 5. Apply Player Settings & Theme (preserving edition-specific OTA update source!)
    const settings = data.settings;
    if (settings && settings.prefs && uiState.impSettings) {
      const keepUpdateSource = state.prefs.updateSource;
      const keepAutoCheck = state.prefs.autoCheckUpdates;
      const incoming = Object.assign({}, settings.prefs);
      delete incoming.updateSource;
      delete incoming.autoCheckUpdates;

      if (Array.isArray(incoming.eqBands)) {
        incoming.eqBands = adaptEqBandsForCurrentEdition(incoming.eqBands);
      }
      if (!isRustEdition()) {
        delete incoming.preampDb;
        delete incoming.stereoWidth;
        delete incoming.crossfeed;
        delete incoming.limiterEnabled;
      }

      if (Array.isArray(settings.customThemePresets) && settings.customThemePresets.length > 0) {
        const existingPresetIds = new Set(
          (state.customThemePresets || []).map((p) => p.id)
        );
        for (const pr of settings.customThemePresets) {
          if (pr && pr.id && !existingPresetIds.has(pr.id)) {
            state.customThemePresets.push(pr);
          }
        }
        ctx.saveCustomThemePresets();
      }

      Object.assign(state.prefs, incoming, {
        updateSource: keepUpdateSource,
        autoCheckUpdates: keepAutoCheck
      });
      ctx.savePrefs();
      ctx.applyRuntimePrefs();
    }

    ctx.refreshAllUi();

    const parts = [];
    parts.push(`треков сопоставлено: ${Object.keys(idMap).length}`);
    if (coversCount > 0) parts.push(`обложек применено: ${coversCount}`);
    if (playlistsImportedCount > 0) parts.push(`плейлистов: ${playlistsImportedCount}`);
    if (favAddedCount > 0) parts.push(`в избранное: +${favAddedCount}`);
    if (statsMergedCount > 0) parts.push(`статистика: ${statsMergedCount} тр.`);
    if (addedTracksCount > 0) parts.push(`аудиофайлов: +${addedTracksCount}`);

    const msg = `✓ Импорт успешно выполнен (${parts.join(" • ")})`;
    uiState.lastResultMsg = msg;
    uiState.lastResultIsError = false;
    ctx.showToast(msg);
  }

  function triggerExport(ctx, presetOverride) {
    if (uiState.busy) return;
    activeCtx = ctx;
    ctx.haptic();

    const editionTag = isRustEdition() ? "SonoraRust" : "Sonora";
    const dateTag = formatDateStamp();
    let suggestedName = `${editionTag}_Backup_${dateTag}.zip`;
    let overrideOpts = null;

    if (presetOverride === "missing_covers_pack") {
      suggestedName = `${editionTag}_CoversForMissing_${dateTag}.zip`;
      overrideOpts = {
        exportMode: "missing_covers_pack",
        includeSettings: false,
        includeLibraryMeta: false,
        includeStats: false,
        coverMode: "all",
        includeAudioFiles: false
      };
    } else if (presetOverride === "standalone_images") {
      suggestedName = `${editionTag}_AllIcons_${dateTag}.zip`;
      overrideOpts = {
        exportMode: "standalone_covers_zip",
        includeSettings: false,
        includeLibraryMeta: false,
        includeStats: false,
        coverMode: "standalone_images",
        includeAudioFiles: false
      };
    }

    const payload = buildExportPayload(ctx, overrideOpts);

    if (
      window.SonoraAndroid &&
      typeof window.SonoraAndroid.startBackupExport === "function"
    ) {
      uiState.busy = true;
      uiState.progressText = "Выберите папку для сохранения файла…";
      uiState.progressPct = 5;
      ctx.rerenderSettings();
      window.SonoraAndroid.startBackupExport(suggestedName, JSON.stringify(payload));
      return;
    }

    // Browser preview fallback: instant .sonorabackup.json download
    const jsonBytes = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonBytes], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = suggestedName.replace(/\.zip$/i, ".sonorabackup.json");
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 800);
    uiState.lastResultMsg = `✓ Файл переноса сохранён (${payload.tracksCatalog.length} треков в каталоге)`;
    uiState.lastResultIsError = false;
    ctx.rerenderSettings();
    ctx.showToast(uiState.lastResultMsg);
  }

  function triggerImport(ctx) {
    if (uiState.busy) return;
    activeCtx = ctx;
    ctx.haptic();

    const importOpts = {
      coverImportMode: uiState.impCoverMode,
      importStats: uiState.impStats,
      importLibraryMeta: uiState.impLibraryMeta,
      importSettings: uiState.impSettings,
      importAudioFiles: uiState.impAudioFiles,
      existingTracks: buildTargetTracksSnapshot(ctx)
    };

    if (
      window.SonoraAndroid &&
      typeof window.SonoraAndroid.startBackupImport === "function"
    ) {
      uiState.busy = true;
      uiState.progressText = "Выберите архив переноса (.zip / .json)…";
      uiState.progressPct = 5;
      ctx.rerenderSettings();
      window.SonoraAndroid.startBackupImport(JSON.stringify(importOpts));
      return;
    }

    // Browser preview fallback: <input type="file"> for .json backup
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.onchange = () => {
      const file = input.files && input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const manifest = JSON.parse(String(reader.result || "{}"));
          const idMap = matchTracksInJsFallback(
            manifest.tracksCatalog || [],
            importOpts.existingTracks
          );
          const appliedCovers = {};
          if (uiState.impCoverMode !== "none") {
            for (const b of manifest.tracksCatalog || []) {
              const targetId = idMap[b.id];
              const art = b.customArtUrl || b.artUrl || "";
              if (!targetId || !art.startsWith("data:image/")) continue;
              const existing = importOpts.existingTracks.find((x) => x.id === targetId);
              const alreadyHas =
                existing &&
                existing.currentArtUrl &&
                existing.currentArtUrl.startsWith("data:image/");
              if (uiState.impCoverMode === "all" || !alreadyHas) {
                appliedCovers[targetId] = art;
              }
            }
          }
          applyImportDataToApp(ctx, {
            ok: true,
            idMap,
            appliedCovers,
            importedAudioTracks: [],
            settings: manifest.settings,
            libraryMeta: manifest.libraryMeta,
            stats: manifest.stats
          });
          ctx.rerenderSettings();
        } catch (err) {
          uiState.lastResultMsg = "Ошибка чтения файла резервной копии";
          uiState.lastResultIsError = true;
          ctx.rerenderSettings();
          ctx.showToast(uiState.lastResultMsg);
        }
      };
      reader.readAsText(file);
    };
    input.click();
  }

  window.onAndroidBackupEvent = function (ev) {
    if (!ev || !activeCtx) return;
    const type = ev.type || "";

    if (type === "export_progress" || type === "import_progress") {
      const total = Math.max(1, Number(ev.total || 1));
      const done = Math.min(total, Math.max(0, Number(ev.done || 0)));
      uiState.busy = true;
      uiState.progressPct = Math.max(5, Math.min(98, Math.round((done / total) * 100)));
      const stagePrefix =
        type === "export_progress" ? "Упаковка копии" : "Распаковка и сверка";
      uiState.progressText = `${stagePrefix}: ${done} / ${total}${
        ev.detail ? ` • ${ev.detail}` : ""
      }`;
      const statusEl = document.getElementById("sonora-backup-live-status");
      const barEl = document.getElementById("sonora-backup-live-bar");
      if (statusEl) statusEl.textContent = uiState.progressText;
      if (barEl) barEl.style.width = `${uiState.progressPct}%`;
      return;
    }

    if (type === "export_cancelled" || type === "import_cancelled") {
      uiState.busy = false;
      uiState.progressText = "";
      uiState.progressPct = 0;
      activeCtx.rerenderSettings();
      return;
    }

    if (type === "export_done") {
      uiState.busy = false;
      uiState.progressText = "";
      uiState.progressPct = 0;
      const parts = [`каталог: ${ev.tracksCount || 0} тр.`];
      if (ev.coversExported > 0) parts.push(`обложек: ${ev.coversExported}`);
      if (ev.audioFilesExported > 0) parts.push(`аудиофайлов: ${ev.audioFilesExported}`);
      uiState.lastResultMsg = `✓ Архив успешно сохранён (${parts.join(" • ")})`;
      uiState.lastResultIsError = false;
      activeCtx.rerenderSettings();
      activeCtx.showToast(uiState.lastResultMsg);
      return;
    }

    if (type === "import_done") {
      uiState.busy = false;
      uiState.progressText = "";
      uiState.progressPct = 0;
      try {
        applyImportDataToApp(activeCtx, ev);
      } catch (err) {
        uiState.lastResultMsg = `Ошибка применения данных: ${err.message || err}`;
        uiState.lastResultIsError = true;
        activeCtx.showToast(uiState.lastResultMsg);
      }
      activeCtx.rerenderSettings();
      return;
    }

    if (type.endsWith("error")) {
      uiState.busy = false;
      uiState.progressText = "";
      uiState.progressPct = 0;
      uiState.lastResultMsg = `Ошибка: ${ev.error || "не удалось выполнить операцию"}`;
      uiState.lastResultIsError = true;
      activeCtx.rerenderSettings();
      activeCtx.showToast(uiState.lastResultMsg);
    }
  };

  function renderCardHtml() {
    const otherEdition = isRustEdition() ? "обычной Sonora" : "SonoraRust";
    return `
      <div class="settings-card highlight-border" id="settings-backup-migration-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div class="settings-card-title" style="margin:0;">📦 Перенос данных и Обложек (Sonora ↔ SonoraRust)</div>
          <span class="muted-badge">Универсальный .zip</span>
        </div>
        <div class="settings-card-desc" style="margin-top:5px;">
          Перенесите время прослушивания, избранное, плейлисты, настройки и обложки в <strong>${otherEdition}</strong> — даже если ваши треки уже лежат на телефоне (без дублирования музыки).
        </div>

        ${
          uiState.busy
            ? `<div style="margin-top:10px;padding:10px 12px;border-radius:var(--r-md);background:var(--bg-input);border:1px solid var(--border);">
                <div id="sonora-backup-live-status" style="font-size:12px;font-weight:600;margin-bottom:6px;">${escapeHtml(
                  uiState.progressText || "Обработка…"
                )}</div>
                <div style="height:6px;border-radius:999px;background:rgba(255,255,255,0.08);overflow:hidden;">
                  <div id="sonora-backup-live-bar" style="height:100%;width:${
                    uiState.progressPct
                  }%;background:var(--accent);transition:width 0.15s;"></div>
                </div>
              </div>`
            : ""
        }

        ${
          !uiState.busy && uiState.lastResultMsg
            ? `<div style="margin-top:10px;padding:9px 12px;border-radius:var(--r-md);font-size:12px;font-weight:600;background:${
                uiState.lastResultIsError
                  ? "rgba(239,68,68,0.14)"
                  : "rgba(34,197,94,0.14)"
              };border:1px solid ${
                uiState.lastResultIsError
                  ? "rgba(239,68,68,0.4)"
                  : "rgba(34,197,94,0.4)"
              };">${escapeHtml(uiState.lastResultMsg)}</div>`
            : ""
        }

        <!-- ==================== ЭКСПОРТ ==================== -->
        <div style="margin-top:12px;padding:11px;border-radius:var(--r-md);background:var(--bg-input);border:1px solid var(--border);">
          <div style="font-weight:700;font-size:13px;margin-bottom:8px;">📤 Экспорт (сохранение в файл)</div>

          <div class="toggle-row" style="padding:5px 0;">
            <span style="font-size:12.5px;">Настройки плеера, тема и эквалайзер</span>
            <button type="button" class="switch-btn ${
              uiState.expSettings ? "on" : ""
            }" data-bk-toggle="expSettings"><span></span></button>
          </div>
          <div class="toggle-row" style="padding:5px 0;">
            <span style="font-size:12.5px;">Избранное, плейлисты, тексты и названия</span>
            <button type="button" class="switch-btn ${
              uiState.expLibraryMeta ? "on" : ""
            }" data-bk-toggle="expLibraryMeta"><span></span></button>
          </div>
          <div class="toggle-row" style="padding:5px 0;">
            <span style="font-size:12.5px;">Время прослушивания и счётчики треков</span>
            <button type="button" class="switch-btn ${
              uiState.expStats ? "on" : ""
            }" data-bk-toggle="expStats"><span></span></button>
          </div>
          <div class="toggle-row" style="padding:5px 0;">
            <div>
              <div style="font-size:12.5px;">Включить сами аудиофайлы треков (по желанию)</div>
              <div style="font-size:11px;color:var(--text-muted);">Оставьте выключенным, если музыка уже есть на телефоне</div>
            </div>
            <button type="button" class="switch-btn ${
              uiState.expAudioFiles ? "on" : ""
            }" data-bk-toggle="expAudioFiles"><span></span></button>
          </div>

          <div style="margin-top:8px;">
            <div style="font-size:11.5px;color:var(--text-muted);margin-bottom:6px;">Режим обложек (иконок) в пакете:</div>
            <div class="row-actions-wrap" style="gap:6px;">
              <button type="button" class="pill-btn ${
                uiState.expCoverMode === "all" ? "accent" : ""
              }" data-bk-exp-cov="all">Все обложки</button>
              <button type="button" class="pill-btn ${
                uiState.expCoverMode === "custom_only" ? "accent" : ""
              }" data-bk-exp-cov="custom_only">Только свои</button>
              <button type="button" class="pill-btn ${
                uiState.expCoverMode === "none" ? "accent" : ""
              }" data-bk-exp-cov="none">Без обложек</button>
            </div>
          </div>

          <div class="settings-import-stack mt-10" style="gap:7px;">
            <button type="button" class="settings-import-big-btn primary" id="btn-bk-export-main" ${
              uiState.busy ? "disabled" : ""
            }>
              <div class="sibb-icon">📤</div>
              <div class="sibb-text">
                <span class="sibb-title">Сохранить пакет переноса (.zip)</span>
                <span class="sibb-sub">Сохраняет отмеченные выше данные для импорта в Sonora или SonoraRust</span>
              </div>
            </button>

            <div class="row-actions-wrap" style="gap:6px;">
              <button type="button" class="pill-btn accent" id="btn-bk-export-missing-pack" ${
                uiState.busy ? "disabled" : ""
              }>🎨 Файл иконок для треков без обложек</button>
              <button type="button" class="pill-btn" id="btn-bk-export-standalone-imgs" ${
                uiState.busy ? "disabled" : ""
              }>🖼 Сохранить все иконки просто так (.zip)</button>
            </div>
          </div>
        </div>

        <!-- ==================== ИМПОРТ ==================== -->
        <div style="margin-top:12px;padding:11px;border-radius:var(--r-md);background:var(--bg-input);border:1px solid var(--border);">
          <div style="font-weight:700;font-size:13px;margin-bottom:6px;">📥 Импорт в этот плеер</div>
          <div style="font-size:11.5px;color:var(--text-muted);margin-bottom:8px;">
            Автоматически находит ваши треки по названию, исполнителю и имени файла:
          </div>

          <div style="margin-bottom:8px;">
            <div style="font-size:11.5px;color:var(--text-muted);margin-bottom:6px;">Как применять иконки (обложки) треков:</div>
            <div class="row-actions-wrap" style="gap:6px;">
              <button type="button" class="pill-btn ${
                uiState.impCoverMode === "missing_only" ? "accent" : ""
              }" data-bk-imp-cov="missing_only">Только где ещё нет обложек</button>
              <button type="button" class="pill-btn ${
                uiState.impCoverMode === "all" ? "accent" : ""
              }" data-bk-imp-cov="all">Заменить все</button>
              <button type="button" class="pill-btn ${
                uiState.impCoverMode === "none" ? "accent" : ""
              }" data-bk-imp-cov="none">Пропустить</button>
            </div>
          </div>

          <div class="toggle-row" style="padding:5px 0;">
            <span style="font-size:12.5px;">Время прослушивания и счётчики</span>
            <button type="button" class="switch-btn ${
              uiState.impStats ? "on" : ""
            }" data-bk-toggle="impStats"><span></span></button>
          </div>
          <div class="toggle-row" style="padding:5px 0;">
            <span style="font-size:12.5px;">Избранное, плейлисты и тексты песен</span>
            <button type="button" class="switch-btn ${
              uiState.impLibraryMeta ? "on" : ""
            }" data-bk-toggle="impLibraryMeta"><span></span></button>
          </div>
          <div class="toggle-row" style="padding:5px 0;">
            <span style="font-size:12.5px;">Настройки плеера, тема и эквалайзер</span>
            <button type="button" class="switch-btn ${
              uiState.impSettings ? "on" : ""
            }" data-bk-toggle="impSettings"><span></span></button>
          </div>
          <div class="toggle-row" style="padding:5px 0;">
            <span style="font-size:12.5px;">Добавить вложенные аудиофайлы (если есть в архиве)</span>
            <button type="button" class="switch-btn ${
              uiState.impAudioFiles ? "on" : ""
            }" data-bk-toggle="impAudioFiles"><span></span></button>
          </div>

          <button type="button" class="settings-import-big-btn primary mt-10" id="btn-bk-import-run" style="width:100%;" ${
            uiState.busy ? "disabled" : ""
          }>
            <div class="sibb-icon">📥</div>
            <div class="sibb-text">
              <span class="sibb-title">Импортировать резервную копию / иконки</span>
              <span class="sibb-sub">Выбрать .zip пакет переноса, файл обложек или архив картинок</span>
            </div>
          </button>
        </div>
      </div>
    `;
  }

  function bindCardEvents(body, ctx) {
    activeCtx = ctx;
    if (!body) return;

    body.querySelectorAll("[data-bk-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.bkToggle;
        if (!key || !(key in uiState)) return;
        ctx.haptic();
        uiState[key] = !uiState[key];
        ctx.rerenderSettings();
      });
    });

    body.querySelectorAll("[data-bk-exp-cov]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ctx.haptic();
        uiState.expCoverMode = btn.dataset.bkExpCov || "all";
        ctx.rerenderSettings();
      });
    });

    body.querySelectorAll("[data-bk-imp-cov]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ctx.haptic();
        uiState.impCoverMode = btn.dataset.bkImpCov || "missing_only";
        ctx.rerenderSettings();
      });
    });

    document
      .getElementById("btn-bk-export-main")
      ?.addEventListener("click", () => triggerExport(ctx, null));

    document
      .getElementById("btn-bk-export-missing-pack")
      ?.addEventListener("click", () => triggerExport(ctx, "missing_covers_pack"));

    document
      .getElementById("btn-bk-export-standalone-imgs")
      ?.addEventListener("click", () => triggerExport(ctx, "standalone_images"));

    document
      .getElementById("btn-bk-import-run")
      ?.addEventListener("click", () => triggerImport(ctx));
  }

  window.SonoraBackupUI = {
    renderCardHtml,
    bindCardEvents
  };
})();
