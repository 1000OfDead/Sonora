/**
 * Sonora Sound Capsule — Original Monthly & Yearly Recap ("Итоги месяца и года")
 * Works identically in both Sonora (v1.9.60+) and SonoraRust (v2.0.7-rs+).
 *
 * Key capabilities:
 *  - Time-bucketed playback ledger (YYYY-MM -> YYYY) with smart baseline seeding & cross-edition backup sync
 *  - Automatic end-of-month top-of-screen banner (last 7 days of each month + first 3 days of new month)
 *  - Automatic vibrant accent color extraction from #1 Track cover art + live user-editable Color Studio
 *  - 3 original Sonora Sound Capsule views: Overview Bento & Vinyl Spotlight, Top-10 Tracks, Top-10 Artists
 *  - High-resolution 1080x1920 PNG Story Poster export to Android Gallery (Pictures/Sonora) or browser download
 */
(function () {
  const STORAGE_PERIOD_STATS = "sonora_period_stats_v1";
  const STORAGE_RECAP_PREFS = "sonora_recap_prefs_v1";

  const CURATED_SWATCHES = [
    { hex: "#FF3B6B", ru: "Рубин", en: "Ruby" },
    { hex: "#8B5CF6", ru: "Аметист", en: "Violet" },
    { hex: "#06B6D4", ru: "Неон-циан", en: "Cyan" },
    { hex: "#F59E0B", ru: "Янтарь", en: "Amber" },
    { hex: "#10B981", ru: "Изумруд", en: "Emerald" },
    { hex: "#EC4899", ru: "Фуксия", en: "Magenta" },
    { hex: "#3B82F6", ru: "Индиго", en: "Indigo" },
    { hex: "#F97316", ru: "Закат", en: "Sunset" }
  ];

  const MONTHS_RU_NOM = [
    "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
    "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"
  ];
  const MONTHS_RU_GEN = [
    "Января", "Февраля", "Марта", "Апреля", "Мая", "Июня",
    "Июля", "Августа", "Сентября", "Октября", "Ноября", "Декабря"
  ];
  const MONTHS_EN = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  let appCtx = null;
  let saveTimer = null;
  const coverColorCache = new Map();

  let ledger = {
    seededV1: false,
    months: {} // { "YYYY-MM": { ms: { [trackId]: number }, plays: { [trackId]: number } } }
  };

  let prefs = {
    colorMode: "auto", // "auto" | "custom"
    customColor: "#FF3B6B",
    dismissedBannerPeriod: "",
    trackMetric: "plays" // "plays" | "time"
  };

  const ui = {
    isOpen: false,
    mode: "month", // "month" | "year" | "all"
    selectedMonth: "",
    selectedYear: "",
    activeSlide: "overview", // "overview" | "tracks" | "artists"
    colorPanelOpen: false,
    resolvedAutoHex: "#7C5CFF",
    exportBusy: false
  };

  function isEn() {
    if (window.SonoraI18n && typeof window.SonoraI18n.getLanguage === "function") {
      return window.SonoraI18n.getLanguage() === "en";
    }
    return !!(
      appCtx &&
      appCtx.state &&
      appCtx.state.prefs &&
      appCtx.state.prefs.language === "en"
    );
  }

  function tr(ru, en) {
    return isEn() ? en : ru;
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getNowMonthKey(dateObj) {
    const d = dateObj || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
  }

  function getPrevMonthKey(dateObj) {
    const d = dateObj ? new Date(dateObj.getTime()) : new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - 1);
    return getNowMonthKey(d);
  }

  function formatMonthLabel(ym, genitive) {
    const parts = String(ym || "").split("-");
    const y = Number(parts[0]) || new Date().getFullYear();
    const mIdx = Math.max(0, Math.min(11, (Number(parts[1]) || 1) - 1));
    if (isEn()) {
      return `${MONTHS_EN[mIdx]} ${y}`;
    }
    return `${genitive ? MONTHS_RU_GEN[mIdx] : MONTHS_RU_NOM[mIdx]} ${y}`;
  }

  function formatMonthNameOnly(ym, genitive) {
    const parts = String(ym || "").split("-");
    const mIdx = Math.max(0, Math.min(11, (Number(parts[1]) || 1) - 1));
    if (isEn()) return MONTHS_EN[mIdx];
    return genitive ? MONTHS_RU_GEN[mIdx] : MONTHS_RU_NOM[mIdx];
  }

  function normalizeHex(hex, fallback) {
    const raw = String(hex || "").trim();
    if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toUpperCase();
    if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
      return (
        "#" +
        raw[1] + raw[1] +
        raw[2] + raw[2] +
        raw[3] + raw[3]
      ).toUpperCase();
    }
    return fallback || "#7C5CFF";
  }

  function hexToRgbObj(hex) {
    const clean = normalizeHex(hex, "#7C5CFF").slice(1);
    return {
      r: parseInt(clean.slice(0, 2), 16) || 124,
      g: parseInt(clean.slice(2, 4), 16) || 92,
      b: parseInt(clean.slice(4, 6), 16) || 255
    };
  }

  function rgbToHsl(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case rn:
          h = (gn - bn) / d + (gn < bn ? 6 : 0);
          break;
        case gn:
          h = (bn - rn) / d + 2;
          break;
        default:
          h = (rn - gn) / d + 4;
          break;
      }
      h /= 6;
    }
    return { h, s, l };
  }

  function hslToHex(h, s, l) {
    function hue2rgb(p, q, t) {
      let tt = t;
      if (tt < 0) tt += 1;
      if (tt > 1) tt -= 1;
      if (tt < 1 / 6) return p + (q - p) * 6 * tt;
      if (tt < 1 / 2) return q;
      if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
      return p;
    }
    let r, g, b;
    if (s === 0) {
      r = g = b = l;
    } else {
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1 / 3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1 / 3);
    }
    const toHex = (x) =>
      Math.max(0, Math.min(255, Math.round(x * 255)))
        .toString(16)
        .padStart(2, "0");
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
  }

  function getSecondaryAccentHex(primaryHex) {
    const { r, g, b } = hexToRgbObj(primaryHex);
    const hsl = rgbToHsl(r, g, b);
    const shiftedH = (hsl.h + 0.11) % 1;
    const boostedS = Math.max(0.68, Math.min(0.96, hsl.s));
    const boostedL = Math.max(0.56, Math.min(0.7, hsl.l + 0.05));
    return hslToHex(shiftedH, boostedS, boostedL);
  }

  function getActiveAccentHex() {
    if (prefs.colorMode === "custom" && prefs.customColor) {
      return normalizeHex(prefs.customColor, "#FF3B6B");
    }
    return normalizeHex(ui.resolvedAutoHex, getThemeFallbackAccent());
  }

  function getThemeFallbackAccent() {
    try {
      const cs = getComputedStyle(document.documentElement);
      const v = cs.getPropertyValue("--accent").trim();
      if (/^#[0-9a-fA-F]{3,6}$/.test(v)) return normalizeHex(v, "#7C5CFF");
    } catch (_) {}
    return "#7C5CFF";
  }

  function deterministicTrackAccent(seedStr) {
    const s = String(seedStr || "Sonora");
    let hash = 2166136261;
    for (let i = 0; i < s.length; i++) {
      hash ^= s.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const hue = ((hash >>> 0) % 360) / 360;
    return hslToHex(hue, 0.82, 0.6);
  }

  function extractVibrantHexFromImageUrl(artUrl, seedFallback) {
    return new Promise((resolve) => {
      if (!artUrl) {
        resolve(deterministicTrackAccent(seedFallback));
        return;
      }
      if (coverColorCache.has(artUrl)) {
        resolve(coverColorCache.get(artUrl));
        return;
      }

      let settled = false;
      const finish = (hex) => {
        if (settled) return;
        settled = true;
        const clean = normalizeHex(hex, deterministicTrackAccent(seedFallback));
        if (coverColorCache.size > 48) {
          const firstKey = coverColorCache.keys().next().value;
          coverColorCache.delete(firstKey);
        }
        coverColorCache.set(artUrl, clean);
        resolve(clean);
      };

      const timer = setTimeout(() => {
        finish(deterministicTrackAccent(seedFallback));
      }, 1500);

      try {
        const img = new Image();
        if (/^https?:/i.test(artUrl)) {
          img.crossOrigin = "anonymous";
        }
        img.onload = () => {
          clearTimeout(timer);
          try {
            const c = document.createElement("canvas");
            c.width = 24;
            c.height = 24;
            const cx = c.getContext("2d", { willReadFrequently: true });
            cx.drawImage(img, 0, 0, 24, 24);
            const data = cx.getImageData(0, 0, 24, 24).data;
            let bestWeight = 0;
            let sumR = 0;
            let sumG = 0;
            let sumB = 0;
            for (let i = 0; i < data.length; i += 4) {
              const a = data[i + 3];
              if (a < 150) continue;
              const r = data[i];
              const g = data[i + 1];
              const b = data[i + 2];
              const hsl = rgbToHsl(r, g, b);
              if (hsl.l < 0.12 || hsl.l > 0.9) continue;
              const weight =
                Math.pow(hsl.s + 0.08, 1.8) *
                (1 - Math.abs(hsl.l - 0.54) * 1.35);
              if (weight > 0.02) {
                sumR += r * weight;
                sumG += g * weight;
                sumB += b * weight;
                bestWeight += weight;
              }
            }
            if (bestWeight > 0.05) {
              const avgR = sumR / bestWeight;
              const avgG = sumG / bestWeight;
              const avgB = sumB / bestWeight;
              const finalHsl = rgbToHsl(avgR, avgG, avgB);
              const vividS = Math.max(0.68, Math.min(0.94, finalHsl.s * 1.18));
              const vividL = Math.max(0.56, Math.min(0.66, finalHsl.l));
              finish(hslToHex(finalHsl.h, vividS, vividL));
              return;
            }
          } catch (_) {}
          finish(deterministicTrackAccent(seedFallback));
        };
        img.onerror = () => {
          clearTimeout(timer);
          finish(deterministicTrackAccent(seedFallback));
        };
        img.src = artUrl;
      } catch (_) {
        clearTimeout(timer);
        finish(deterministicTrackAccent(seedFallback));
      }
    });
  }

  function loadStorage() {
    try {
      const rawStats = localStorage.getItem(STORAGE_PERIOD_STATS);
      if (rawStats) {
        const parsed = JSON.parse(rawStats);
        if (parsed && typeof parsed === "object") {
          ledger.seededV1 = !!parsed.seededV1;
          ledger.months =
            parsed.months && typeof parsed.months === "object"
              ? parsed.months
              : {};
        }
      }
    } catch (_) {}

    try {
      const rawPrefs = localStorage.getItem(STORAGE_RECAP_PREFS);
      if (rawPrefs) {
        const parsedP = JSON.parse(rawPrefs);
        if (parsedP && typeof parsedP === "object") {
          if (parsedP.colorMode === "custom" || parsedP.colorMode === "auto") {
            prefs.colorMode = parsedP.colorMode;
          }
          if (parsedP.customColor) {
            prefs.customColor = normalizeHex(parsedP.customColor, "#FF3B6B");
          }
          if (typeof parsedP.dismissedBannerPeriod === "string") {
            prefs.dismissedBannerPeriod = parsedP.dismissedBannerPeriod;
          }
          if (parsedP.trackMetric === "time" || parsedP.trackMetric === "plays") {
            prefs.trackMetric = parsedP.trackMetric;
          }
        }
      }
    } catch (_) {}
  }

  function flushLedgerNow() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    try {
      localStorage.setItem(STORAGE_PERIOD_STATS, JSON.stringify(ledger));
    } catch (_) {}
  }

  function scheduleSaveLedger() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      flushLedgerNow();
    }, 1600);
  }

  function saveRecapPrefs() {
    try {
      localStorage.setItem(STORAGE_RECAP_PREFS, JSON.stringify(prefs));
    } catch (_) {}
  }

  function ensureMonthBucket(ym) {
    if (!ledger.months[ym] || typeof ledger.months[ym] !== "object") {
      ledger.months[ym] = { ms: {}, plays: {} };
    }
    if (!ledger.months[ym].ms) ledger.months[ym].ms = {};
    if (!ledger.months[ym].plays) ledger.months[ym].plays = {};
    return ledger.months[ym];
  }

  /**
   * One-time baseline seeding for existing Sonora / SonoraRust listeners upgrading
   * with pre-existing 2026 listening history in state.listenTimeMs / state.playCounts.
   */
  function seedInitialHistoryIfNeeded() {
    if (ledger.seededV1 || !appCtx || !appCtx.state) return;
    const allMs = appCtx.state.listenTimeMs || {};
    const allPlays = appCtx.state.playCounts || {};
    const hasExistingMonths = Object.keys(ledger.months).length > 0;

    if (!hasExistingMonths) {
      const now = new Date();
      const seedYm = now.getFullYear() === 2026 ? getNowMonthKey(now) : "2026-12";
      let wroteAny = false;
      const bucket = ensureMonthBucket(seedYm);

      for (const [tid, msVal] of Object.entries(allMs)) {
        const cleanMs = Math.max(0, Math.floor(Number(msVal) || 0));
        if (tid && cleanMs > 0) {
          bucket.ms[tid] = cleanMs;
          wroteAny = true;
        }
      }
      for (const [tid, cntVal] of Object.entries(allPlays)) {
        const cleanCnt = Math.max(0, Math.floor(Number(cntVal) || 0));
        if (tid && cleanCnt > 0) {
          bucket.plays[tid] = cleanCnt;
          wroteAny = true;
        }
      }
      if (!wroteAny) {
        delete ledger.months[seedYm];
      }
    }

    ledger.seededV1 = true;
    flushLedgerNow();
  }

  function recordPlaybackDelta(trackId, deltaMs, deltaPlays) {
    if (!trackId) return;
    const addMs = Math.max(0, Math.floor(Number(deltaMs) || 0));
    const addPlays = Math.max(0, Math.floor(Number(deltaPlays) || 0));
    if (addMs <= 0 && addPlays <= 0) return;

    const ym = getNowMonthKey();
    const bucket = ensureMonthBucket(ym);
    if (addMs > 0) {
      bucket.ms[trackId] = (Number(bucket.ms[trackId]) || 0) + addMs;
    }
    if (addPlays > 0) {
      bucket.plays[trackId] = (Number(bucket.plays[trackId]) || 0) + addPlays;
    }
    scheduleSaveLedger();
  }

  function mergeTrackIds(keepId, dropId) {
    if (!keepId || !dropId || keepId === dropId) return;
    let touched = false;
    for (const ym of Object.keys(ledger.months)) {
      const b = ledger.months[ym];
      if (!b) continue;
      if (b.ms && b.ms[dropId]) {
        b.ms[keepId] = (Number(b.ms[keepId]) || 0) + Number(b.ms[dropId] || 0);
        delete b.ms[dropId];
        touched = true;
      }
      if (b.plays && b.plays[dropId]) {
        b.plays[keepId] =
          (Number(b.plays[keepId]) || 0) + Number(b.plays[dropId] || 0);
        delete b.plays[dropId];
        touched = true;
      }
    }
    if (touched) scheduleSaveLedger();
  }

  function exportPeriodStats() {
    flushLedgerNow();
    const copy = {};
    for (const [ym, b] of Object.entries(ledger.months)) {
      if (!b) continue;
      copy[ym] = {
        ms: Object.assign({}, b.ms || {}),
        plays: Object.assign({}, b.plays || {})
      };
    }
    return copy;
  }

  function importPeriodStats(incomingMonths, idMap, mergedAllTimeMs, mergedAllTimePlays) {
    const mapId = (oldId) => (idMap && idMap[oldId]) || oldId;

    if (incomingMonths && typeof incomingMonths === "object" && Object.keys(incomingMonths).length > 0) {
      for (const [ym, b] of Object.entries(incomingMonths)) {
        if (!/^\d{4}-\d{2}$/.test(ym) || !b || typeof b !== "object") continue;
        const targetBucket = ensureMonthBucket(ym);
        if (b.ms && typeof b.ms === "object") {
          for (const [oldId, val] of Object.entries(b.ms)) {
            const tid = mapId(oldId);
            const clean = Math.max(0, Math.floor(Number(val) || 0));
            if (tid && clean > 0) {
              targetBucket.ms[tid] = Math.max(Number(targetBucket.ms[tid] || 0), clean);
            }
          }
        }
        if (b.plays && typeof b.plays === "object") {
          for (const [oldId, val] of Object.entries(b.plays)) {
            const tid = mapId(oldId);
            const clean = Math.max(0, Math.floor(Number(val) || 0));
            if (tid && clean > 0) {
              targetBucket.plays[tid] = Math.max(Number(targetBucket.plays[tid] || 0), clean);
            }
          }
        }
      }
    } else if (mergedAllTimeMs || mergedAllTimePlays) {
      // Imported backup from an older Sonora (< v1.9.60) without monthly buckets:
      // capture any unbucketed delta into the current YYYY-MM bucket so Recap lights up immediately!
      const summedMs = {};
      const summedPlays = {};
      for (const b of Object.values(ledger.months)) {
        if (!b) continue;
        for (const [tid, v] of Object.entries(b.ms || {})) {
          summedMs[tid] = (summedMs[tid] || 0) + (Number(v) || 0);
        }
        for (const [tid, v] of Object.entries(b.plays || {})) {
          summedPlays[tid] = (summedPlays[tid] || 0) + (Number(v) || 0);
        }
      }
      const fallbackYm = getNowMonthKey();
      const bucket = ensureMonthBucket(fallbackYm);
      for (const [tid, totalV] of Object.entries(mergedAllTimeMs || {})) {
        const diff = Math.floor((Number(totalV) || 0) - (summedMs[tid] || 0));
        if (tid && diff > 0) {
          bucket.ms[tid] = (Number(bucket.ms[tid]) || 0) + diff;
        }
      }
      for (const [tid, totalC] of Object.entries(mergedAllTimePlays || {})) {
        const diff = Math.floor((Number(totalC) || 0) - (summedPlays[tid] || 0));
        if (tid && diff > 0) {
          bucket.plays[tid] = (Number(bucket.plays[tid]) || 0) + diff;
        }
      }
    }

    ledger.seededV1 = true;
    flushLedgerNow();
    refreshTopBanner();
  }

  function getAvailableMonths() {
    const curYm = getNowMonthKey();
    const set = new Set([curYm]);
    for (const [ym, b] of Object.entries(ledger.months)) {
      if (!/^\d{4}-\d{2}$/.test(ym) || !b) continue;
      const hasData =
        Object.keys(b.ms || {}).length > 0 ||
        Object.keys(b.plays || {}).length > 0;
      if (hasData) set.add(ym);
    }
    return Array.from(set).sort().reverse();
  }

  function getAvailableYears() {
    const curY = String(new Date().getFullYear());
    const set = new Set([curY]);
    for (const ym of getAvailableMonths()) {
      const y = ym.slice(0, 4);
      if (/^\d{4}$/.test(y)) set.add(y);
    }
    return Array.from(set).sort().reverse();
  }

  function splitTrackArtists(rawArtist) {
    const fallback = tr("Неизвестный исполнитель", "Unknown Artist");
    const str = String(rawArtist || "").trim();
    if (!str) return [fallback];
    const parts = str
      .split(/\s*(?:;|,|\bfeat\.?\b|\bft\.?\b|\bуч\.?\b)\s*/i)
      .map((s) => s.trim())
      .filter(Boolean);
    return parts.length > 0 ? parts : [str];
  }

  function formatHoursAndMins(ms, compactHoursOnly) {
    const totalMins = Math.max(0, Math.floor((Number(ms) || 0) / 60000));
    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    if (compactHoursOnly && hours >= 10) {
      return isEn() ? `${hours} hrs` : `${hours} ч`;
    }
    if (hours > 0) {
      if (mins === 0) return isEn() ? `${hours} hr` : `${hours} ч`;
      return isEn() ? `${hours}h ${mins}m` : `${hours} ч ${mins} мин`;
    }
    if (totalMins > 0) {
      return isEn() ? `${totalMins} min` : `${totalMins} мин`;
    }
    const secs = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    return isEn() ? `${secs} sec` : `${secs} сек`;
  }

  function pluralizePlaysRu(n) {
    const abs = Math.abs(n) % 100;
    const n1 = abs % 10;
    if (abs > 10 && abs < 20) return "запусков";
    if (n1 > 1 && n1 < 5) return "запуска";
    if (n1 === 1) return "запуск";
    return "запусков";
  }

  function formatPlaysLabel(n) {
    const c = Math.max(0, Math.floor(Number(n) || 0));
    if (isEn()) return `${c} ${c === 1 ? "play" : "plays"}`;
    return `${c} ${pluralizePlaysRu(c)}`;
  }

  function computeRecapSnapshot(mode, periodValue) {
    const allTracks = appCtx ? appCtx.getAllTracks() : [];
    const trackMap = new Map();
    for (const t of allTracks) {
      if (t && t.id) trackMap.set(t.id, t);
    }

    const rawMs = {};
    const rawPlays = {};

    if (mode === "all") {
      const sMs = (appCtx && appCtx.state && appCtx.state.listenTimeMs) || {};
      const sPlays = (appCtx && appCtx.state && appCtx.state.playCounts) || {};
      Object.assign(rawMs, sMs);
      Object.assign(rawPlays, sPlays);
    } else if (mode === "year") {
      const prefix = `${periodValue}-`;
      for (const [ym, b] of Object.entries(ledger.months)) {
        if (!ym.startsWith(prefix) || !b) continue;
        for (const [tid, v] of Object.entries(b.ms || {})) {
          rawMs[tid] = (rawMs[tid] || 0) + (Number(v) || 0);
        }
        for (const [tid, v] of Object.entries(b.plays || {})) {
          rawPlays[tid] = (rawPlays[tid] || 0) + (Number(v) || 0);
        }
      }
    } else {
      const b = ledger.months[periodValue];
      if (b) {
        Object.assign(rawMs, b.ms || {});
        Object.assign(rawPlays, b.plays || {});
      }
    }

    const candidateIds = new Set([
      ...Object.keys(rawMs),
      ...Object.keys(rawPlays)
    ]);

    let totalMs = 0;
    let totalPlays = 0;
    const trackEntries = [];
    const artistAgg = new Map();
    const folderSet = new Set();

    for (const tid of candidateIds) {
      const t = trackMap.get(tid);
      if (!t) continue;
      let ms = Math.max(0, Math.floor(Number(rawMs[tid]) || 0));
      let plays = Math.max(0, Math.floor(Number(rawPlays[tid]) || 0));
      if (ms <= 0 && plays <= 0) continue;

      if (ms <= 0 && plays > 0) {
        ms = plays * Math.max(60000, Number(t.durationMs) || 180000);
      }
      if (plays <= 0 && ms >= 15000) {
        const dur = Math.max(90000, Number(t.durationMs) || 180000);
        plays = Math.max(1, Math.round(ms / dur));
      }

      totalMs += ms;
      totalPlays += plays;
      if (t.folder) folderSet.add(t.folder);

      trackEntries.push({
        track: t,
        ms,
        plays
      });

      const artists = splitTrackArtists(t.artist);
      const splitMs = ms / artists.length;
      for (const arName of artists) {
        const normKey = arName.toLowerCase().replace(/ё/g, "е");
        let entry = artistAgg.get(normKey);
        if (!entry) {
          entry = {
            name: arName,
            ms: 0,
            rawMs: 0,
            plays: 0,
            trackIds: new Set(),
            leadTrack: t,
            leadTrackScore: 0
          };
          artistAgg.set(normKey, entry);
        }
        entry.ms += splitMs;
        entry.rawMs += ms;
        entry.plays += plays;
        entry.trackIds.add(t.id);
        const score = ms + plays * 120000 + (t.artUrl ? 50000 : 0);
        if (score > entry.leadTrackScore) {
          entry.leadTrack = t;
          entry.leadTrackScore = score;
        }
      }
    }

    const byPlaysThenMs = [...trackEntries].sort((a, b) => {
      if (prefs.trackMetric === "time") {
        return b.ms - a.ms || b.plays - a.plays;
      }
      return b.plays - a.plays || b.ms - a.ms;
    });

    const topTracks = byPlaysThenMs.slice(0, 10);
    const top25Tracks = byPlaysThenMs.slice(0, 25).map((e) => e.track);
    const maxTrackMetric =
      topTracks.length > 0
        ? Math.max(
            1,
            prefs.trackMetric === "time" ? topTracks[0].ms : topTracks[0].plays
          )
        : 1;

    for (const item of topTracks) {
      const val = prefs.trackMetric === "time" ? item.ms : item.plays;
      item.barPct = Math.max(8, Math.min(100, Math.round((val / maxTrackMetric) * 100)));
      item.sharePct = totalMs > 0 ? (item.ms / totalMs) * 100 : 0;
    }

    const sortedArtists = Array.from(artistAgg.values()).sort(
      (a, b) => b.ms - a.ms || b.plays - a.plays
    );
    const topArtists = sortedArtists.slice(0, 10);
    const maxArtistMs = topArtists.length > 0 ? Math.max(1, topArtists[0].ms) : 1;

    for (const ar of topArtists) {
      ar.trackCount = ar.trackIds.size;
      ar.sharePct = totalMs > 0 ? (ar.ms / totalMs) * 100 : 0;
      ar.barPct = Math.max(8, Math.min(100, Math.round((ar.ms / maxArtistMs) * 100)));
    }

    let periodTitle = "";
    let periodBadge = "";
    if (mode === "month") {
      periodTitle = tr(
        `Итоги ${formatMonthNameOnly(periodValue, true)}`,
        `${formatMonthNameOnly(periodValue, false)} Recap`
      );
      periodBadge = formatMonthLabel(periodValue, false).toUpperCase();
    } else if (mode === "year") {
      periodTitle = tr(`Итоги ${periodValue} года`, `${periodValue} Year Recap`);
      periodBadge = tr(`ИТОГИ ${periodValue} ГОДА`, `${periodValue} SOUND CAPSULE`);
    } else {
      periodTitle = tr("Звуковая капсула • Всё время", "All-Time Sound Capsule");
      periodBadge = tr("ЗА ВСЁ ВРЕМЯ", "ALL TIME");
    }

    // Listener Archetype ("Музыкальный почерк Sonora")
    const leadShare = topArtists[0] ? topArtists[0].sharePct : 0;
    const leadPlays = topTracks[0] ? topTracks[0].plays : 0;
    const hoursFloat = totalMs / 3600000;
    let archetypeTitle = tr("Ценитель чистого звука", "Pure Sound Connoisseur");
    let archetypeDesc = tr(
      "Сбалансированный музыкальный вкус и внимание к любимой коллекции",
      "Balanced listening taste across your offline library"
    );

    if (hoursFloat >= 80) {
      archetypeTitle = tr("Марафонец звука", "Sonic Marathoner");
      archetypeDesc = tr(
        "Музыка сопровождает вас почти каждый день — внушительный запас часов!",
        "Music accompanies nearly every hour of your day."
      );
    } else if (leadShare >= 26 && topArtists[0]) {
      archetypeTitle = tr("Преданный слушатель", "Devoted Listener");
      archetypeDesc = tr(
        `${topArtists[0].name} занимает ${leadShare.toFixed(1)}% вашего эфира`,
        `${topArtists[0].name} commands ${leadShare.toFixed(1)}% of your listening time`
      );
    } else if (leadPlays >= 25 && topTracks[0]) {
      archetypeTitle = tr("Мастер репита", "Repeat Alchemist");
      archetypeDesc = tr(
        `Главный хит включался ${formatPlaysLabel(leadPlays)} — проверено на прочность`,
        `Your #1 anthem hit ${formatPlaysLabel(leadPlays)} on repeat`
      );
    } else if (trackEntries.length >= 45) {
      archetypeTitle = tr("Исследователь фонотеки", "Crate Explorer");
      archetypeDesc = tr(
        `Широкий охват: ${trackEntries.length} разных треков и ${artistAgg.size} исполнителей`,
        `Wide musical horizon across ${trackEntries.length} tracks and ${artistAgg.size} artists`
      );
    }

    return {
      mode,
      periodValue,
      periodTitle,
      periodBadge,
      totalMs,
      totalPlays,
      uniqueTracksCount: trackEntries.length,
      uniqueArtistsCount: artistAgg.size,
      uniqueFoldersCount: folderSet.size,
      topTracks,
      top25Tracks,
      topArtists,
      archetypeTitle,
      archetypeDesc
    };
  }

  /**
   * Determines whether the top-of-screen End-of-Month Banner should appear right now.
   * Appears during the last 7 days of every month (e.g. 25th-31st of a 31-day month,
   * 24th-30th of a 30-day month, 22nd-28th of Feb) OR during the first 3 days of a new month
   * for the just-completed previous month, unless dismissed for that YYYY-MM period.
   */
  function resolveBannerTargetMonth(nowDate) {
    const now = nowDate || new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const day = now.getDate();
    const lastDay = new Date(y, m + 1, 0).getDate();
    const daysLeft = lastDay - day;

    let candidateYm = "";
    let isYearEnd = false;
    let isPrevMonthWrap = false;

    if (daysLeft <= 6) {
      candidateYm = getNowMonthKey(now);
      isYearEnd = m === 11; // December -> highlight both Month & Year Recap!
    } else if (day <= 3) {
      candidateYm = getPrevMonthKey(now);
      isPrevMonthWrap = true;
      isYearEnd = candidateYm.endsWith("-12");
    } else {
      return null;
    }

    if (prefs.dismissedBannerPeriod === candidateYm) {
      return null;
    }

    const snap = computeRecapSnapshot("month", candidateYm);
    if (snap.uniqueTracksCount <= 0) {
      return null;
    }

    return {
      ym: candidateYm,
      isYearEnd,
      isPrevMonthWrap,
      snap
    };
  }

  function applyAccentCssVariables(targetEl, hex) {
    if (!targetEl) return;
    const primary = normalizeHex(hex, "#7C5CFF");
    const secondary = getSecondaryAccentHex(primary);
    const rgb = hexToRgbObj(primary);
    targetEl.style.setProperty("--recap-accent", primary);
    targetEl.style.setProperty("--recap-accent-2", secondary);
    targetEl.style.setProperty("--recap-rgb", `${rgb.r}, ${rgb.g}, ${rgb.b}`);
  }

  function syncAutoColorForSnapshot(snap, onUpdated) {
    const heroTrack =
      (snap && snap.topTracks && snap.topTracks[0] && snap.topTracks[0].track) ||
      null;
    if (!heroTrack) {
      ui.resolvedAutoHex = getThemeFallbackAccent();
      if (onUpdated) onUpdated(getActiveAccentHex());
      return;
    }
    const seed = `${heroTrack.title || ""}|${heroTrack.artist || ""}`;
    extractVibrantHexFromImageUrl(heroTrack.artUrl || "", seed).then((hex) => {
      ui.resolvedAutoHex = hex;
      if (onUpdated) onUpdated(getActiveAccentHex());
    });
  }

  function refreshTopBanner() {
    const slot = document.getElementById("recap-top-banner-slot");
    if (!slot || !appCtx) return;

    const bannerInfo = resolveBannerTargetMonth();
    if (!bannerInfo) {
      slot.style.display = "none";
      slot.innerHTML = "";
      return;
    }

    const { ym, isYearEnd, snap } = bannerInfo;
    const leadTrack = snap.topTracks[0] ? snap.topTracks[0].track : null;
    const yearStr = ym.slice(0, 4);

    const titleText = isYearEnd
      ? tr(
          `Итоги ${formatMonthNameOnly(ym, true)} и ${yearStr} года готовы`,
          `${formatMonthNameOnly(ym, false)} & ${yearStr} Recap is ready`
        )
      : tr(
          `Ваши итоги ${formatMonthNameOnly(ym, true)} готовы`,
          `Your ${formatMonthNameOnly(ym, false)} Recap is ready`
        );

    const subText = tr(
      `${formatHoursAndMins(snap.totalMs, false)} • ${snap.uniqueTracksCount} треков — открыть полностью`,
      `${formatHoursAndMins(snap.totalMs, false)} • ${snap.uniqueTracksCount} tracks — tap to open`
    );

    syncAutoColorForSnapshot(snap, (resolvedHex) => {
      applyAccentCssVariables(slot, resolvedHex);
    });
    applyAccentCssVariables(slot, getActiveAccentHex());

    slot.style.display = "block";
    slot.innerHTML = `
      <div class="recap-top-banner" id="recap-top-banner-card" role="button" tabindex="0">
        <div class="rtb-glow" aria-hidden="true"></div>
        <div class="rtb-thumb">
          ${leadTrack ? appCtx.buildCoverMarkup(leadTrack, false) : `<span class="rtb-spark">✦</span>`}
        </div>
        <div class="rtb-body">
          <div class="rtb-title"><span class="rtb-dot"></span>${escapeHtml(titleText)}</div>
          <div class="rtb-sub">${escapeHtml(subText)}</div>
        </div>
        <span class="rtb-open-pill">${tr("Итоги", "Open")} →</span>
        <button class="rtb-close-btn" id="btn-dismiss-recap-banner" aria-label="${tr("Скрыть плашку", "Dismiss banner")}" title="${tr("Скрыть до конца следующего месяца", "Dismiss")}">✕</button>
      </div>
    `;

    const card = document.getElementById("recap-top-banner-card");
    const closeBtn = document.getElementById("btn-dismiss-recap-banner");

    if (closeBtn) {
      closeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        prefs.dismissedBannerPeriod = ym;
        saveRecapPrefs();
        slot.style.display = "none";
        slot.innerHTML = "";
      });
    }

    if (card) {
      card.addEventListener("click", () => {
        openRecap({
          mode: isYearEnd ? "year" : "month",
          period: isYearEnd ? yearStr : ym
        });
      });
    }
  }

  function buildPlaylistSmartCardHtml() {
    const now = new Date();
    const curYm = getNowMonthKey(now);
    const curYear = String(now.getFullYear());
    const monthSnap = computeRecapSnapshot("month", curYm);
    const yearSnap = computeRecapSnapshot("year", curYear);
    const activeSnap = yearSnap.totalMs > monthSnap.totalMs ? yearSnap : monthSnap;

    const subtitle =
      activeSnap.uniqueTracksCount > 0
        ? tr(
            `${formatMonthNameOnly(curYm, false)} и ${curYear} год • ${formatHoursAndMins(yearSnap.totalMs, false)}`,
            `${formatMonthNameOnly(curYm, false)} & ${curYear} • ${formatHoursAndMins(yearSnap.totalMs, false)}`
          )
        : tr(
            "Топ треков, исполнителей, часы и открытка PNG",
            "Top tracks, artists, hours & shareable PNG card"
          );

    return `
      <div class="recap-pl-hero-card" data-open-pl="__recap__">
        <div class="rphc-icon">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 2l2.4 5.2L20 9.6l-5.6 2.4L12 17.2 9.6 12 4 9.6l5.6-2.4L12 2z"/>
            <path d="M19 15l1.1 2.4L22.5 18.5l-2.4 1.1L19 22l-1.1-2.4-2.4-1.1 2.4-1.1L19 15z"/>
          </svg>
        </div>
        <div class="rphc-meta">
          <div class="rphc-title">${tr("Итоги месяца и года", "Month & Year Recap")}</div>
          <div class="rphc-sub">${escapeHtml(subtitle)}</div>
        </div>
        <span class="recap-entry-chip">${curYear} →</span>
      </div>
    `;
  }

  function openRecap(opts) {
    if (!appCtx) return;
    if (typeof appCtx.drainNativeStats === "function") {
      appCtx.drainNativeStats();
    }

    const months = getAvailableMonths();
    const years = getAvailableYears();

    if (opts && opts.mode) {
      ui.mode = opts.mode;
    } else if (!ui.selectedMonth && !ui.selectedYear) {
      ui.mode = "month";
    }

    if (!ui.selectedMonth || !months.includes(ui.selectedMonth)) {
      ui.selectedMonth = months[0] || getNowMonthKey();
    }
    if (!ui.selectedYear || !years.includes(ui.selectedYear)) {
      ui.selectedYear = years[0] || String(new Date().getFullYear());
    }

    if (opts && opts.period) {
      if (ui.mode === "month" && /^\d{4}-\d{2}$/.test(opts.period)) {
        ui.selectedMonth = opts.period;
      } else if (ui.mode === "year" && /^\d{4}$/.test(opts.period)) {
        ui.selectedYear = opts.period;
      }
    }

    if (opts && opts.slide) {
      ui.activeSlide = opts.slide;
    }

    ui.isOpen = true;
    renderRecapOverlay();
  }

  function closeRecap() {
    ui.isOpen = false;
    ui.colorPanelOpen = false;
    const overlay = document.getElementById("recap-fullscreen-overlay");
    if (overlay) {
      overlay.classList.remove("open");
      setTimeout(() => {
        if (!ui.isOpen && overlay) {
          overlay.innerHTML = "";
        }
      }, 220);
    }
  }

  function getActivePeriodKey() {
    if (ui.mode === "month") return ui.selectedMonth || getNowMonthKey();
    if (ui.mode === "year") return ui.selectedYear || String(new Date().getFullYear());
    return "all";
  }

  function renderRecapOverlay() {
    const overlay = document.getElementById("recap-fullscreen-overlay");
    if (!overlay || !ui.isOpen || !appCtx) return;

    const months = getAvailableMonths();
    const years = getAvailableYears();
    const activePeriod = getActivePeriodKey();
    const snap = computeRecapSnapshot(ui.mode, activePeriod);

    syncAutoColorForSnapshot(snap, (resolvedHex) => {
      applyAccentCssVariables(overlay, resolvedHex);
      const topSlot = document.getElementById("recap-top-banner-slot");
      if (topSlot) applyAccentCssVariables(topSlot, resolvedHex);
      const autoDot = overlay.querySelector(".recap-auto-swatch-dot");
      if (autoDot) autoDot.style.background = ui.resolvedAutoHex;
    });

    applyAccentCssVariables(overlay, getActiveAccentHex());
    overlay.classList.add("open");

    const periodSelectorHtml =
      ui.mode === "month"
        ? `<div class="recap-period-scroller">
            ${months
              .map(
                (ym) => `
              <button class="recap-period-chip ${
                ym === ui.selectedMonth ? "active" : ""
              }" data-recap-ym="${escapeHtml(ym)}">
                ${escapeHtml(formatMonthLabel(ym, false))}
              </button>
            `
              )
              .join("")}
          </div>`
        : ui.mode === "year"
        ? `<div class="recap-period-scroller">
            ${years
              .map(
                (yr) => `
              <button class="recap-period-chip ${
                yr === ui.selectedYear ? "active" : ""
              }" data-recap-yr="${escapeHtml(yr)}">
                ${escapeHtml(tr(`${yr} год`, `${yr}`))}
              </button>
            `
              )
              .join("")}
          </div>`
        : "";

    const colorStudioHtml = ui.colorPanelOpen
      ? `
        <div class="recap-color-studio">
          <div class="rcs-header">
            <span class="rcs-label">${tr(
              "Акцент итогов (выбирается автоматически по обложке №1 или вручную):",
              "Recap accent (auto-picked from #1 cover or custom):"
            )}</span>
          </div>
          <div class="rcs-row">
            <button class="rcs-auto-btn ${
              prefs.colorMode === "auto" ? "active" : ""
            }" id="btn-recap-color-auto">
              <span class="recap-auto-swatch-dot" style="background:${escapeHtml(
                ui.resolvedAutoHex
              )}"></span>
              ${tr("Авто", "Auto")}
            </button>
            ${CURATED_SWATCHES.map((sw) => {
              const isSel =
                prefs.colorMode === "custom" &&
                normalizeHex(prefs.customColor) === sw.hex;
              return `<button class="rcs-swatch ${
                isSel ? "active" : ""
              }" data-recap-swatch="${sw.hex}" style="--sw:${
                sw.hex
              }" title="${escapeHtml(tr(sw.ru, sw.en))}"></button>`;
            }).join("")}
            <label class="rcs-custom-picker ${
              prefs.colorMode === "custom" &&
              !CURATED_SWATCHES.some(
                (s) => s.hex === normalizeHex(prefs.customColor)
              )
                ? "active"
                : ""
            }" title="${tr("Выбрать любой оттенок", "Pick any custom color")}">
              <input type="color" id="recap-custom-color-input" value="${escapeHtml(
                getActiveAccentHex()
              )}" />
              <span>🎨 ${tr("Свой", "Custom")}</span>
            </label>
          </div>
        </div>
      `
      : "";

    let slideBodyHtml = "";
    if (snap.uniqueTracksCount === 0) {
      slideBodyHtml = `
        <div class="recap-empty-card">
          <div class="recap-empty-orb">✦</div>
          <div class="recap-empty-title">${tr(
            "Капсула этого периода ещё наполняется",
            "This Sound Capsule is still warming up"
          )}</div>
          <div class="recap-empty-sub">${tr(
            "Включите любимые треки в плеере — Sonora автоматически соберёт часы прослушивания, топ треков, доли исполнителей и персональную открытку.",
            "Play any tracks in Sonora — listening hours, top tracks, artist shares, and your story card will appear automatically."
          )}</div>
        </div>
      `;
    } else if (ui.activeSlide === "overview") {
      slideBodyHtml = buildOverviewSlideHtml(snap);
    } else if (ui.activeSlide === "tracks") {
      slideBodyHtml = buildTracksSlideHtml(snap);
    } else {
      slideBodyHtml = buildArtistsSlideHtml(snap);
    }

    overlay.innerHTML = `
      <div class="recap-stage">
        <div class="recap-aurora recap-aurora-1" aria-hidden="true"></div>
        <div class="recap-aurora recap-aurora-2" aria-hidden="true"></div>
        <div class="recap-vinyl-rings" aria-hidden="true"></div>

        <header class="recap-topbar">
          <button class="recap-icon-btn" id="btn-recap-close" aria-label="${tr("Закрыть", "Close")}">←</button>
          <div class="recap-brand-center">
            <span class="recap-kicker">SONORA SOUND CAPSULE</span>
            <span class="recap-main-heading">${escapeHtml(snap.periodTitle)}</span>
          </div>
          <button class="recap-color-toggle-btn ${
            ui.colorPanelOpen ? "active" : ""
          }" id="btn-recap-toggle-color" title="${tr(
      "Настроить цвет итогов",
      "Customize recap color"
    )}">
            <span class="rct-dot"></span>
            <span>${tr("Цвет", "Color")}</span>
          </button>
        </header>

        ${colorStudioHtml}

        <div class="recap-controls-bar">
          <div class="recap-mode-seg">
            <button class="recap-mode-btn ${
              ui.mode === "month" ? "active" : ""
            }" data-recap-mode="month">${tr("Месяц", "Month")}</button>
            <button class="recap-mode-btn ${
              ui.mode === "year" ? "active" : ""
            }" data-recap-mode="year">${tr("Год", "Year")}</button>
            <button class="recap-mode-btn ${
              ui.mode === "all" ? "active" : ""
            }" data-recap-mode="all">${tr("Всё время", "All Time")}</button>
          </div>
          ${periodSelectorHtml}
        </div>

        <div class="recap-slide-tabs">
          <button class="recap-slide-tab ${
            ui.activeSlide === "overview" ? "active" : ""
          }" data-recap-slide="overview">✦ ${tr("Сводка", "Overview")}</button>
          <button class="recap-slide-tab ${
            ui.activeSlide === "tracks" ? "active" : ""
          }" data-recap-slide="tracks">🎵 ${tr("Топ треков", "Top Tracks")}</button>
          <button class="recap-slide-tab ${
            ui.activeSlide === "artists" ? "active" : ""
          }" data-recap-slide="artists">🎤 ${tr("Исполнители", "Top Artists")}</button>
        </div>

        <div class="recap-scroll-body" id="recap-scroll-body">
          ${slideBodyHtml}
        </div>

        ${
          snap.uniqueTracksCount > 0
            ? `
          <footer class="recap-footer-bar">
            <button class="recap-action-btn secondary" id="btn-recap-play-top">
              ▶ ${tr("Слушать Топ", "Play Top")}
            </button>
            <button class="recap-action-btn secondary" id="btn-recap-save-playlist" title="${tr(
              "Сохранить Топ-25 треков как отдельный плейлист",
              "Save Top-25 tracks as playlist"
            )}">
              ＋ ${tr("В плейлист", "Save Playlist")}
            </button>
            <button class="recap-action-btn primary" id="btn-recap-export-png" ${
              ui.exportBusy ? "disabled" : ""
            }>
              ${
                ui.exportBusy
                  ? tr("Рендер…", "Rendering…")
                  : `📸 ${tr("Открытка PNG", "Save PNG")}`
              }
            </button>
          </footer>
        `
            : ""
        }
      </div>
    `;

    bindRecapOverlayEvents(overlay, snap);
  }

  function buildOverviewSlideHtml(snap) {
    const heroItem = snap.topTracks[0] || null;
    const heroArtist = snap.topArtists[0] || null;
    const top3Artists = snap.topArtists.slice(0, 3);

    return `
      <div class="recap-hero-prism" ${
        heroItem ? `data-recap-play-tid="${escapeHtml(heroItem.track.id)}"` : ""
      }>
        <div class="rhp-badge-row">
          <span class="rhp-period-pill">${escapeHtml(snap.periodBadge)}</span>
          <span class="rhp-rank-tag">№1 ${tr("ГЛАВНЫЙ ТРЕК", "TOP TRACK")}</span>
        </div>
        ${
          heroItem
            ? `
          <div class="rhp-main-row">
            <div class="rhp-vinyl-wrap">
              <div class="rhp-vinyl-disc" aria-hidden="true"></div>
              <div class="rhp-cover-box">
                ${appCtx.buildCoverMarkup(heroItem.track, true)}
              </div>
            </div>
            <div class="rhp-track-info">
              <div class="rhp-track-title">${escapeHtml(heroItem.track.title)}</div>
              <div class="rhp-track-artist">${escapeHtml(heroItem.track.artist)}</div>
              <div class="rhp-track-metrics">
                <span class="rhp-metric-chip accent">${formatPlaysLabel(
                  heroItem.plays
                )}</span>
                <span class="rhp-metric-chip">${formatHoursAndMins(
                  heroItem.ms,
                  false
                )}</span>
              </div>
            </div>
          </div>
        `
            : ""
        }
      </div>

      <div class="recap-bento-grid">
        <div class="recap-bento-tile highlight">
          <span class="rbt-kicker">${tr("ВРЕМЯ В МУЗЫКЕ", "LISTENING TIME")}</span>
          <span class="rbt-value">${escapeHtml(
            formatHoursAndMins(snap.totalMs, false)
          )}</span>
          <span class="rbt-sub">${tr("чистого звучания", "of pure audio")}</span>
        </div>
        <div class="recap-bento-tile">
          <span class="rbt-kicker">${tr("ЗАПУСКОВ", "TOTAL PLAYS")}</span>
          <span class="rbt-value">${snap.totalPlays}</span>
          <span class="rbt-sub">${tr("включений треков", "track plays")}</span>
        </div>
        <div class="recap-bento-tile">
          <span class="rbt-kicker">${tr("РАЗНЫХ ТРЕКОВ", "UNIQUE TRACKS")}</span>
          <span class="rbt-value">${snap.uniqueTracksCount}</span>
          <span class="rbt-sub">${tr(
            `в ${Math.max(1, snap.uniqueFoldersCount)} папках`,
            `across ${Math.max(1, snap.uniqueFoldersCount)} folders`
          )}</span>
        </div>
        <div class="recap-bento-tile">
          <span class="rbt-kicker">${tr("ИСПОЛНИТЕЛЕЙ", "ARTISTS")}</span>
          <span class="rbt-value">${snap.uniqueArtistsCount}</span>
          <span class="rbt-sub">${
            heroArtist
              ? escapeHtml(
                  `${tr("Лидер", "Lead")}: ${heroArtist.sharePct.toFixed(0)}%`
                )
              : ""
          }</span>
        </div>
      </div>

      ${
        heroArtist
          ? `
        <div class="recap-lead-artist-card" data-recap-goto-slide="artists">
          <div class="rlac-avatar">
            ${
              heroArtist.leadTrack
                ? appCtx.buildCoverMarkup(heroArtist.leadTrack, false)
                : ""
            }
          </div>
          <div class="rlac-meta">
            <div class="rlac-kicker">${tr(
              "ИСПОЛНИТЕЛЬ №1 ПЕРИОДА",
              "#1 ARTIST OF THE PERIOD"
            )}</div>
            <div class="rlac-name">${escapeHtml(heroArtist.name)}</div>
            <div class="rlac-sub">${formatHoursAndMins(
              heroArtist.ms,
              false
            )} • ${heroArtist.trackCount} ${tr("треков", "tracks")}</div>
          </div>
          <div class="rlac-pct-orb">${heroArtist.sharePct.toFixed(1)}%</div>
        </div>
      `
          : ""
      }

      ${
        top3Artists.length > 1
          ? `
        <div class="recap-mini-pills-row">
          ${top3Artists
            .map(
              (a, i) => `
            <span class="recap-mini-artist-pill">
              <strong>#${i + 1}</strong> ${escapeHtml(a.name)} <em>${a.sharePct.toFixed(
                1
              )}%</em>
            </span>
          `
            )
            .join("")}
        </div>
      `
          : ""
      }

      <div class="recap-archetype-card">
        <div class="rac-icon">✦</div>
        <div class="rac-body">
          <div class="rac-kicker">${tr(
            "МУЗЫКАЛЬНЫЙ ПОЧЕРК SONORA",
            "SONORA LISTENING ARCHETYPE"
          )}</div>
          <div class="rac-title">${escapeHtml(snap.archetypeTitle)}</div>
          <div class="rac-desc">${escapeHtml(snap.archetypeDesc)}</div>
        </div>
      </div>
    `;
  }

  function buildTracksSlideHtml(snap) {
    const topArtistsRibbon = snap.topArtists.slice(0, 3);
    return `
      <div class="recap-ribbon-summary">
        <span class="rrs-pill accent">⏱ ${escapeHtml(
          formatHoursAndMins(snap.totalMs, false)
        )}</span>
        ${topArtistsRibbon
          .map(
            (ar) => `
          <span class="rrs-pill">${escapeHtml(ar.name)} <strong>${ar.sharePct.toFixed(
              1
            )}%</strong></span>
        `
          )
          .join("")}
      </div>

      <div class="recap-metric-switch-row">
        <span class="rms-title">${tr("Топ-10 треков периода", "Top 10 Tracks")}</span>
        <div class="rms-pills">
          <button class="rms-btn ${
            prefs.trackMetric === "plays" ? "active" : ""
          }" data-recap-metric="plays">${tr("По запускам", "By Plays")}</button>
          <button class="rms-btn ${
            prefs.trackMetric === "time" ? "active" : ""
          }" data-recap-metric="time">${tr("По времени", "By Time")}</button>
        </div>
      </div>

      <div class="recap-ranked-list">
        ${snap.topTracks
          .map((item, idx) => {
            const rank = idx + 1;
            const badgeText =
              prefs.trackMetric === "time"
                ? formatHoursAndMins(item.ms, false)
                : `${item.plays}×`;
            const subStat =
              prefs.trackMetric === "time"
                ? formatPlaysLabel(item.plays)
                : formatHoursAndMins(item.ms, false);
            return `
              <div class="recap-track-card rank-${rank <= 3 ? rank : "rest"}" data-recap-play-tid="${escapeHtml(
              item.track.id
            )}">
                <div class="rtc-bar" style="width:${item.barPct}%" aria-hidden="true"></div>
                <div class="rtc-rank">${rank}</div>
                <div class="rtc-cover">
                  ${appCtx.buildCoverMarkup(item.track, false)}
                </div>
                <div class="rtc-meta">
                  <div class="rtc-title">${escapeHtml(item.track.title)}</div>
                  <div class="rtc-sub">${escapeHtml(
                    item.track.artist
                  )} • ${escapeHtml(subStat)}</div>
                </div>
                <div class="rtc-stat-capsule">${escapeHtml(badgeText)}</div>
              </div>
            `;
          })
          .join("")}
      </div>
    `;
  }

  function buildArtistsSlideHtml(snap) {
    return `
      <div class="recap-ribbon-summary">
        <span class="rrs-pill accent">⏱ ${escapeHtml(
          formatHoursAndMins(snap.totalMs, false)
        )}</span>
        <span class="rrs-pill">🎤 ${snap.uniqueArtistsCount} ${tr(
      "исполнителей",
      "artists"
    )}</span>
      </div>

      <div class="recap-ranked-list artists-list">
        ${snap.topArtists
          .map((ar, idx) => {
            const rank = idx + 1;
            return `
              <div class="recap-artist-card rank-${rank <= 3 ? rank : "rest"}" ${
              ar.leadTrack
                ? `data-recap-play-tid="${escapeHtml(ar.leadTrack.id)}"`
                : ""
            }>
                <div class="rac-rank">${rank}</div>
                <div class="rac-avatar">
                  ${
                    ar.leadTrack
                      ? appCtx.buildCoverMarkup(ar.leadTrack, false)
                      : `<span>🎤</span>`
                  }
                </div>
                <div class="rac-info">
                  <div class="rac-top-line">
                    <span class="rac-artist-name">${escapeHtml(ar.name)}</span>
                    <span class="rac-share-badge">${ar.sharePct.toFixed(1)}%</span>
                  </div>
                  <div class="rac-meter-track">
                    <div class="rac-meter-fill" style="width:${ar.barPct}%"></div>
                  </div>
                  <div class="rac-bottom-line">
                    <span>${escapeHtml(formatHoursAndMins(ar.ms, false))}</span>
                    <span>•</span>
                    <span>${ar.trackCount} ${tr("треков", "tracks")}</span>
                    <span>•</span>
                    <span>${escapeHtml(formatPlaysLabel(ar.plays))}</span>
                  </div>
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    `;
  }

  function bindRecapOverlayEvents(overlay, snap) {
    document
      .getElementById("btn-recap-close")
      ?.addEventListener("click", () => closeRecap());

    document
      .getElementById("btn-recap-toggle-color")
      ?.addEventListener("click", () => {
        ui.colorPanelOpen = !ui.colorPanelOpen;
        renderRecapOverlay();
      });

    document
      .getElementById("btn-recap-color-auto")
      ?.addEventListener("click", () => {
        prefs.colorMode = "auto";
        saveRecapPrefs();
        renderRecapOverlay();
        refreshTopBanner();
      });

    overlay.querySelectorAll("[data-recap-swatch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        prefs.colorMode = "custom";
        prefs.customColor = normalizeHex(btn.dataset.recapSwatch, "#FF3B6B");
        saveRecapPrefs();
        renderRecapOverlay();
        refreshTopBanner();
      });
    });

    const colorInput = document.getElementById("recap-custom-color-input");
    if (colorInput) {
      colorInput.addEventListener("input", (e) => {
        prefs.colorMode = "custom";
        prefs.customColor = normalizeHex(e.target.value, "#FF3B6B");
        applyAccentCssVariables(overlay, prefs.customColor);
        const topSlot = document.getElementById("recap-top-banner-slot");
        if (topSlot) applyAccentCssVariables(topSlot, prefs.customColor);
      });
      colorInput.addEventListener("change", (e) => {
        prefs.colorMode = "custom";
        prefs.customColor = normalizeHex(e.target.value, "#FF3B6B");
        saveRecapPrefs();
        renderRecapOverlay();
        refreshTopBanner();
      });
    }

    overlay.querySelectorAll("[data-recap-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.mode = btn.dataset.recapMode;
        renderRecapOverlay();
      });
    });

    overlay.querySelectorAll("[data-recap-ym]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.selectedMonth = btn.dataset.recapYm;
        renderRecapOverlay();
      });
    });

    overlay.querySelectorAll("[data-recap-yr]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.selectedYear = btn.dataset.recapYr;
        renderRecapOverlay();
      });
    });

    overlay.querySelectorAll("[data-recap-slide]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.activeSlide = btn.dataset.recapSlide;
        renderRecapOverlay();
      });
    });

    overlay.querySelectorAll("[data-recap-goto-slide]").forEach((el) => {
      el.addEventListener("click", () => {
        ui.activeSlide = el.dataset.recapGotoSlide;
        renderRecapOverlay();
      });
    });

    overlay.querySelectorAll("[data-recap-metric]").forEach((btn) => {
      btn.addEventListener("click", () => {
        prefs.trackMetric = btn.dataset.recapMetric;
        saveRecapPrefs();
        renderRecapOverlay();
      });
    });

    overlay.querySelectorAll("[data-recap-play-tid]").forEach((card) => {
      card.addEventListener("click", () => {
        const tid = card.dataset.recapPlayTid;
        if (!tid || !snap.top25Tracks || snap.top25Tracks.length === 0) return;
        const idx = snap.top25Tracks.findIndex((t) => t.id === tid);
        const list = idx >= 0 ? snap.top25Tracks : [appCtx.findTrackById(tid)].filter(Boolean);
        if (list.length > 0) {
          appCtx.playTrackFromList(
            list,
            Math.max(0, idx),
            snap.periodTitle,
            `recap:${snap.mode}:${snap.periodValue}`
          );
          appCtx.showToast(`▶ ${list[Math.max(0, idx)].title}`);
        }
      });
    });

    document
      .getElementById("btn-recap-play-top")
      ?.addEventListener("click", () => {
        if (!snap.top25Tracks || snap.top25Tracks.length === 0) return;
        appCtx.playTrackFromList(
          snap.top25Tracks,
          0,
          snap.periodTitle,
          `recap:${snap.mode}:${snap.periodValue}`
        );
        closeRecap();
        if (typeof appCtx.switchTab === "function") {
          appCtx.switchTab("player");
        }
      });

    document
      .getElementById("btn-recap-save-playlist")
      ?.addEventListener("click", () => {
        if (!snap.top25Tracks || snap.top25Tracks.length === 0) return;
        const plName =
          snap.mode === "month"
            ? tr(
                `Итоги: ${formatMonthLabel(snap.periodValue, false)}`,
                `Recap: ${formatMonthLabel(snap.periodValue, false)}`
              )
            : snap.mode === "year"
            ? tr(`Итоги ${snap.periodValue}`, `Recap ${snap.periodValue}`)
            : tr("Топ за всё время", "All-Time Top");

        const trackIds = snap.top25Tracks.map((t) => t.id);
        const leadArt = snap.top25Tracks[0]?.artUrl || "";
        const existing = appCtx.state.playlists.find((p) => p.name === plName);
        if (existing) {
          existing.trackIds = trackIds;
          if (leadArt && !existing.artUrl) existing.artUrl = leadArt;
        } else {
          appCtx.state.playlists.unshift({
            id: "pl_recap_" + Date.now(),
            name: plName,
            createdAt: Math.floor(Date.now() / 1000),
            trackIds,
            artUrl: leadArt
          });
        }
        appCtx.savePlaylists();
        if (typeof appCtx.renderPlaylistsTab === "function") {
          appCtx.renderPlaylistsTab();
        }
        appCtx.showToast(
          tr(
            `Плейлист «${plName}» сохранён (${trackIds.length} треков)`,
            `Saved playlist "${plName}" (${trackIds.length} tracks)`
          )
        );
      });

    document
      .getElementById("btn-recap-export-png")
      ?.addEventListener("click", async () => {
        if (ui.exportBusy) return;
        ui.exportBusy = true;
        renderRecapOverlay();
        try {
          await exportRecapPosterPng(snap);
        } finally {
          ui.exportBusy = false;
          if (ui.isOpen) renderRecapOverlay();
        }
      });
  }

  // ==================== 1080x1920 ORIGINAL SONORA POSTER GENERATOR ====================

  function drawRoundRect(ctx2d, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx2d.beginPath();
    ctx2d.moveTo(x + rad, y);
    ctx2d.arcTo(x + w, y, x + w, y + h, rad);
    ctx2d.arcTo(x + w, y + h, x, y + h, rad);
    ctx2d.arcTo(x, y + h, x, y, rad);
    ctx2d.arcTo(x, y, x + w, y, rad);
    ctx2d.closePath();
  }

  function fitTextWithEllipsis(ctx2d, text, maxW) {
    const str = String(text || "");
    if (ctx2d.measureText(str).width <= maxW) return str;
    let lo = 0;
    let hi = str.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (ctx2d.measureText(str.slice(0, mid) + "…").width <= maxW) {
        lo = mid;
      } else {
        hi = mid - 1;
      }
    }
    return str.slice(0, Math.max(1, lo)) + "…";
  }

  function loadCanvasImage(url) {
    return new Promise((resolve) => {
      if (!url) {
        resolve(null);
        return;
      }
      const img = new Image();
      if (/^https?:/i.test(url)) img.crossOrigin = "anonymous";
      const t = setTimeout(() => resolve(null), 1800);
      img.onload = () => {
        clearTimeout(t);
        resolve(img);
      };
      img.onerror = () => {
        clearTimeout(t);
        resolve(null);
      };
      img.src = url;
    });
  }

  async function exportRecapPosterPng(snap) {
    const W = 1080;
    const H = 1920;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const cx = canvas.getContext("2d");

    const accentHex = getActiveAccentHex();
    const secondaryHex = getSecondaryAccentHex(accentHex);
    const rgb = hexToRgbObj(accentHex);
    const rgb2 = hexToRgbObj(secondaryHex);

    // 1. Deep Sonora Midnight Base + Dual Aurora Glow
    cx.fillStyle = "#080A14";
    cx.fillRect(0, 0, W, H);

    const g1 = cx.createRadialGradient(W * 0.84, H * 0.12, 20, W * 0.84, H * 0.12, 760);
    g1.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.42)`);
    g1.addColorStop(0.55, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.12)`);
    g1.addColorStop(1, "rgba(8, 10, 20, 0)");
    cx.fillStyle = g1;
    cx.fillRect(0, 0, W, H);

    const g2 = cx.createRadialGradient(W * 0.14, H * 0.88, 20, W * 0.14, H * 0.88, 700);
    g2.addColorStop(0, `rgba(${rgb2.r}, ${rgb2.g}, ${rgb2.b}, 0.28)`);
    g2.addColorStop(1, "rgba(8, 10, 20, 0)");
    cx.fillStyle = g2;
    cx.fillRect(0, 0, W, H);

    // Decorative Sonora acoustic rings
    cx.save();
    cx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.09)`;
    cx.lineWidth = 2;
    for (const radius of [220, 340, 470]) {
      cx.beginPath();
      cx.arc(W - 90, 170, radius, 0, Math.PI * 2);
      cx.stroke();
    }
    cx.restore();

    // 2. Brand Header
    const logoImg = await loadCanvasImage(
      document.getElementById("dpb-app-logo")?.src || "img/logo.png"
    );
    if (logoImg) {
      cx.save();
      drawRoundRect(cx, 68, 68, 72, 72, 20);
      cx.clip();
      cx.drawImage(logoImg, 68, 68, 72, 72);
      cx.restore();
    }

    cx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.95)`;
    cx.font = "700 22px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    cx.fillText("SONORA SOUND CAPSULE", logoImg ? 160 : 68, 98);

    cx.fillStyle = "#F5F7FF";
    cx.font = "800 52px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    const posterModeTitle =
      ui.activeSlide === "artists"
        ? tr("Топ исполнителей", "Top Artists")
        : tr("Топ треков", "Top Tracks");
    cx.fillText(
      fitTextWithEllipsis(cx, `${posterModeTitle} • ${snap.periodTitle}`, W - 140),
      logoImg ? 160 : 68,
      152
    );

    // 3. Bento Summary Ribbon Pills
    const ribbonY = 198;
    const pills = [
      { text: `⏱ ${formatHoursAndMins(snap.totalMs, false)}`, primary: true },
      { text: `▶ ${formatPlaysLabel(snap.totalPlays)}`, primary: false },
      { text: `🎵 ${snap.uniqueTracksCount} ${tr("треков", "tracks")}`, primary: false }
    ];
    if (snap.topArtists[0] && ui.activeSlide !== "artists") {
      pills.push({
        text: `${snap.topArtists[0].name} • ${snap.topArtists[0].sharePct.toFixed(1)}%`,
        primary: false
      });
    }

    cx.font = "700 25px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    let pillX = 68;
    for (const p of pills) {
      const tw = cx.measureText(p.text).width;
      const pw = tw + 44;
      if (pillX + pw > W - 68) break;
      drawRoundRect(cx, pillX, ribbonY, pw, 54, 27);
      if (p.primary) {
        cx.fillStyle = accentHex;
        cx.fill();
        cx.fillStyle = "#FFFFFF";
      } else {
        cx.fillStyle = "rgba(255, 255, 255, 0.08)";
        cx.fill();
        cx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.35)`;
        cx.lineWidth = 1.5;
        cx.stroke();
        cx.fillStyle = "#EEF2FF";
      }
      cx.fillText(p.text, pillX + 22, ribbonY + 36);
      pillX += pw + 16;
    }

    // 4. Ranked List (Top-10 Artists OR Top-10 Tracks)
    const startY = 286;
    const rowH = 136;
    const rowGap = 14;

    if (ui.activeSlide === "artists") {
      const items = snap.topArtists.slice(0, 10);
      const imgs = await Promise.all(
        items.map((a) => loadCanvasImage(a.leadTrack?.artUrl || ""))
      );

      items.forEach((ar, i) => {
        const y = startY + i * (rowH + rowGap);
        drawRoundRect(cx, 68, y, W - 136, rowH, 28);
        cx.fillStyle =
          i === 0
            ? `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.17)`
            : "rgba(22, 27, 46, 0.84)";
        cx.fill();
        cx.strokeStyle =
          i === 0
            ? `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.55)`
            : "rgba(255, 255, 255, 0.07)";
        cx.lineWidth = 2;
        cx.stroke();

        // Rank
        cx.fillStyle = i < 3 ? accentHex : "#8E97BF";
        cx.font = "800 34px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
        cx.textAlign = "center";
        cx.fillText(String(i + 1), 114, y + 80);
        cx.textAlign = "left";

        // Circular Avatar
        const avX = 156;
        const avY = y + 20;
        const avS = 96;
        cx.save();
        cx.beginPath();
        cx.arc(avX + avS / 2, avY + avS / 2, avS / 2, 0, Math.PI * 2);
        cx.clip();
        if (imgs[i]) {
          cx.drawImage(imgs[i], avX, avY, avS, avS);
        } else {
          cx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.3)`;
          cx.fillRect(avX, avY, avS, avS);
        }
        cx.restore();

        // Artist Name + Share Badge
        const pctStr = `${ar.sharePct.toFixed(1)}%`;
        cx.font = "800 28px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
        const badgeW = cx.measureText(pctStr).width + 38;
        const badgeX = W - 68 - 26 - badgeW;

        drawRoundRect(cx, badgeX, y + 24, badgeW, 48, 24);
        cx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.24)`;
        cx.fill();
        cx.fillStyle = "#FFFFFF";
        cx.fillText(pctStr, badgeX + 19, y + 57);

        cx.fillStyle = "#F6F8FF";
        cx.font = "700 33px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
        cx.fillText(
          fitTextWithEllipsis(cx, ar.name, badgeX - 280),
          276,
          y + 56
        );

        // Progress Meter
        const meterW = W - 68 - 26 - 276;
        drawRoundRect(cx, 276, y + 76, meterW, 14, 7);
        cx.fillStyle = "rgba(255, 255, 255, 0.09)";
        cx.fill();

        const fillW = Math.max(18, (meterW * ar.barPct) / 100);
        const grad = cx.createLinearGradient(276, 0, 276 + fillW, 0);
        grad.addColorStop(0, accentHex);
        grad.addColorStop(1, secondaryHex);
        drawRoundRect(cx, 276, y + 76, fillW, 14, 7);
        cx.fillStyle = grad;
        cx.fill();

        cx.fillStyle = "#9BA4CB";
        cx.font = "600 22px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
        cx.fillText(
          `${formatHoursAndMins(ar.ms, false)} • ${ar.trackCount} ${tr("треков", "tracks")}`,
          276,
          y + 118
        );
      });
    } else {
      const items = snap.topTracks.slice(0, 10);
      const imgs = await Promise.all(
        items.map((it) => loadCanvasImage(it.track.artUrl || ""))
      );

      items.forEach((item, i) => {
        const y = startY + i * (rowH + rowGap);
        drawRoundRect(cx, 68, y, W - 136, rowH, 28);
        cx.fillStyle =
          i === 0
            ? `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.18)`
            : "rgba(22, 27, 46, 0.84)";
        cx.fill();

        // Subtle proportional bar inside card
        const innerBarW = Math.max(90, ((W - 136) * item.barPct) / 100);
        cx.save();
        drawRoundRect(cx, 68, y, W - 136, rowH, 28);
        cx.clip();
        cx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.09)`;
        cx.fillRect(68, y, innerBarW, rowH);
        cx.restore();

        cx.strokeStyle =
          i === 0
            ? `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.55)`
            : "rgba(255, 255, 255, 0.07)";
        cx.lineWidth = 2;
        drawRoundRect(cx, 68, y, W - 136, rowH, 28);
        cx.stroke();

        // Rank
        cx.fillStyle = i < 3 ? accentHex : "#8E97BF";
        cx.font = "800 34px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
        cx.textAlign = "center";
        cx.fillText(String(i + 1), 114, y + 80);
        cx.textAlign = "left";

        // Rounded Square Cover
        const cvX = 156;
        const cvY = y + 18;
        const cvS = 100;
        cx.save();
        drawRoundRect(cx, cvX, cvY, cvS, cvS, 20);
        cx.clip();
        if (imgs[i]) {
          cx.drawImage(imgs[i], cvX, cvY, cvS, cvS);
        } else {
          cx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.32)`;
          cx.fillRect(cvX, cvY, cvS, cvS);
        }
        cx.restore();

        // Right Capsule Metric
        const metricText =
          prefs.trackMetric === "time"
            ? formatHoursAndMins(item.ms, false)
            : `${item.plays}×`;
        cx.font = "800 28px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
        const pillW = Math.max(96, cx.measureText(metricText).width + 42);
        const pillRightX = W - 68 - 24 - pillW;

        drawRoundRect(cx, pillRightX, y + 40, pillW, 56, 28);
        cx.fillStyle = accentHex;
        cx.fill();
        cx.fillStyle = "#FFFFFF";
        cx.textAlign = "center";
        cx.fillText(metricText, pillRightX + pillW / 2, y + 78);
        cx.textAlign = "left";

        // Title & Artist
        const maxTextW = pillRightX - 280 - 20;
        cx.fillStyle = "#F6F8FF";
        cx.font = "700 32px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
        cx.fillText(
          fitTextWithEllipsis(cx, item.track.title, maxTextW),
          280,
          y + 62
        );

        cx.fillStyle = "#A0A9CF";
        cx.font = "500 25px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
        const subLine = `${item.track.artist} • ${formatHoursAndMins(item.ms, false)}`;
        cx.fillText(fitTextWithEllipsis(cx, subLine, maxTextW), 280, y + 102);
      });
    }

    // 5. Clean Sonora Footer Signature
    cx.fillStyle = "rgba(255, 255, 255, 0.45)";
    cx.font = "600 23px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    cx.textAlign = "center";
    cx.fillText(
      `SONORA OFFLINE AUDIO • ${snap.archetypeTitle.toUpperCase()}`,
      W / 2,
      H - 52
    );
    cx.textAlign = "left";

    const dataUrl = canvas.toDataURL("image/png");
    const fileStem = `Sonora_Recap_${snap.periodValue}_${ui.activeSlide}`;

    if (
      window.SonoraAndroid &&
      typeof window.SonoraAndroid.saveCoverToGallery === "function"
    ) {
      window.SonoraAndroid.saveCoverToGallery(dataUrl, "", "", fileStem);
    } else {
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `${fileStem}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      appCtx.showToast(
        tr("Открытка итогов скачана в PNG", "Recap PNG poster downloaded")
      );
    }
  }

  function init(ctx) {
    appCtx = ctx;
    loadStorage();
    seedInitialHistoryIfNeeded();

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        flushLedgerNow();
      }
    });
    window.addEventListener("pagehide", flushLedgerNow);
    window.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && ui.isOpen) {
        ev.preventDefault();
        closeRecap();
      }
    });

    refreshTopBanner();
  }

  window.SonoraRecap = {
    init,
    open: openRecap,
    close: closeRecap,
    isOpen: () => ui.isOpen,
    recordPlaybackDelta,
    mergeTrackIds,
    exportPeriodStats,
    importPeriodStats,
    refreshTopBanner,
    buildPlaylistSmartCardHtml
  };
})();
