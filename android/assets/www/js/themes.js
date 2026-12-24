/**
 * Sonora Theme & Customization Engine
 * 3 раздела тем:
 *  1) 2 цвета (duotone): сначала темы с фоном в порядке их создания, далее обычные 2-цветные
 *  2) 3 цвета (tricolor): сначала темы с фоном в порядке их создания, далее обычные 3-цветные
 *  3) Своя тема (custom): до 4 собственных цветов + встроенные фоны + галерея загруженных фонов пользователя
 */
window.SONORA_THEMES = [
  // ==================== РАЗДЕЛ 1: ДВУХЦВЕТНЫЕ (СНАЧАЛА С ФОНОМ ПО ОЧЕРЕДИ СОЗДАНИЯ) ====================
  {
    id: "scarlet_forest",
    category: "duotone",
    wallpaperCreatedOrder: 1,
    name: "Scarlet Forest",
    subtitle: "Багровый лес • Deltarune",
    isLight: false,
    wallpaper: "img/scarlet_forest_bg.jpg",
    statusHex: "#05010B",
    navHex: "#1A0A36",
    bg: "#07020F",
    bgElevated: "rgba(24, 9, 48, 0.84)",
    bgCard: "rgba(38, 14, 70, 0.66)",
    bgInput: "rgba(18, 6, 38, 0.76)",
    text: "#FFF1F7",
    textMuted: "#CFA8EB",
    border: "rgba(255, 56, 112, 0.26)",
    accent: "#FF2456",
    accentSecondary: "#A838FF"
  },
  {
    id: "sunny_beach",
    category: "duotone",
    wallpaperCreatedOrder: 2,
    name: "Sunny Beach",
    subtitle: "Солнечный пляж • Море и песок",
    isLight: false,
    wallpaper: "img/sunny_beach_bg.jpg?v=207",
    statusHex: "#155FA8",
    navHex: "#0D2A3D",
    bg: "#0B293E",
    bgElevated: "rgba(10, 40, 62, 0.84)",
    bgCard: "rgba(12, 46, 70, 0.68)",
    bgInput: "rgba(8, 32, 50, 0.76)",
    text: "#FFFDF7",
    textMuted: "#BFE4F0",
    border: "rgba(245, 192, 106, 0.34)",
    accent: "#0FB9D8",
    accentSecondary: "#F5B041"
  },
  {
    id: "obsidian_neon",
    category: "duotone",
    name: "Obsidian Neon",
    subtitle: "Глубокий индиго и неон",
    isLight: false,
    bg: "#0B0D17",
    bgElevated: "#131728",
    bgCard: "#191E34",
    bgInput: "#101425",
    text: "#F3F5FF",
    textMuted: "#949BC0",
    border: "rgba(255, 255, 255, 0.08)",
    accent: "#7C5CFF",
    accentSecondary: "#00D2FF"
  },
  {
    id: "amoled_emerald",
    category: "duotone",
    name: "AMOLED Black",
    subtitle: "Чистый чёрный для OLED",
    isLight: false,
    bg: "#000000",
    bgElevated: "#0A0C0F",
    bgCard: "#12151B",
    bgInput: "#0D1015",
    text: "#F5F7FA",
    textMuted: "#86909E",
    border: "rgba(255, 255, 255, 0.09)",
    accent: "#10B981",
    accentSecondary: "#34D399"
  },
  {
    id: "sakura_dusk",
    category: "duotone",
    name: "Sakura Dusk",
    subtitle: "Сумеречный сливово-розовый",
    isLight: false,
    bg: "#140D18",
    bgElevated: "#1F1426",
    bgCard: "#2A1B33",
    bgInput: "#191020",
    text: "#FDF2F8",
    textMuted: "#B89EC4",
    border: "rgba(255, 210, 240, 0.09)",
    accent: "#FF5E9A",
    accentSecondary: "#FFA26B"
  },
  {
    id: "cyber_amber",
    category: "duotone",
    name: "Hi-Fi Amber",
    subtitle: "Тёплое ламповое золото",
    isLight: false,
    bg: "#11100E",
    bgElevated: "#1B1815",
    bgCard: "#25211C",
    bgInput: "#161411",
    text: "#FAF6F0",
    textMuted: "#A89F91",
    border: "rgba(255, 225, 180, 0.09)",
    accent: "#F59E0B",
    accentSecondary: "#FB7185"
  },
  {
    id: "ocean_abyss",
    category: "duotone",
    name: "Ocean Abyss",
    subtitle: "Морская глубина и циан",
    isLight: false,
    bg: "#07131D",
    bgElevated: "#0D1E2D",
    bgCard: "#13293D",
    bgInput: "#0A1824",
    text: "#ECFEFF",
    textMuted: "#84A9C0",
    border: "rgba(165, 243, 252, 0.09)",
    accent: "#06B6D4",
    accentSecondary: "#3B82F6"
  },
  {
    id: "forest_moss",
    category: "duotone",
    name: "Nordic Pine",
    subtitle: "Хвойный лес и шалфей",
    isLight: false,
    bg: "#0B1410",
    bgElevated: "#122019",
    bgCard: "#1A2D24",
    bgInput: "#0E1A14",
    text: "#ECFDF5",
    textMuted: "#8EB3A0",
    border: "rgba(167, 243, 208, 0.09)",
    accent: "#22C55E",
    accentSecondary: "#A3E635"
  },
  {
    id: "nordic_frost",
    category: "duotone",
    name: "Nordic Frost",
    subtitle: "Светлая воздушная тема",
    isLight: true,
    bg: "#F4F6FB",
    bgElevated: "#FFFFFF",
    bgCard: "#FFFFFF",
    bgInput: "#EAEFF8",
    text: "#121726",
    textMuted: "#5E6782",
    border: "rgba(18, 23, 38, 0.09)",
    accent: "#4F46E5",
    accentSecondary: "#0EA5E9"
  },
  {
    id: "warm_latte",
    category: "duotone",
    name: "Warm Latte",
    subtitle: "Мягкая кремовая бумага",
    isLight: true,
    bg: "#F8F3EB",
    bgElevated: "#FFFDF9",
    bgCard: "#FFFDF9",
    bgInput: "#EFE7DA",
    text: "#231C14",
    textMuted: "#736555",
    border: "rgba(35, 28, 20, 0.09)",
    accent: "#D97706",
    accentSecondary: "#EA580C"
  },

  // ==================== РАЗДЕЛ 2: ТРЁХЦВЕТНЫЕ (СНАЧАЛА С ФОНОМ ПО ОЧЕРЕДИ СОЗДАНИЯ) ====================
  {
    id: "aurora_peaks",
    category: "tricolor",
    wallpaperCreatedOrder: 1,
    name: "Aurora Fjord",
    subtitle: "Сияние фьорда • Изумруд, фиолет и золото",
    isLight: false,
    wallpaper: "img/aurora_peaks_bg.jpg?v=207",
    statusHex: "#061028",
    navHex: "#08142C",
    bg: "#071126",
    bgElevated: "rgba(10, 22, 48, 0.84)",
    bgCard: "rgba(14, 28, 58, 0.68)",
    bgInput: "rgba(8, 18, 40, 0.78)",
    text: "#F4FBFF",
    textMuted: "#B6D2EE",
    border: "rgba(0, 229, 168, 0.30)",
    accent: "#00E5A8",
    accentSecondary: "#8B5CF6",
    accentTertiary: "#FFB347"
  },
  {
    id: "starlight_pines",
    category: "tricolor",
    wallpaperCreatedOrder: 2,
    name: "Starlight Galaxy",
    subtitle: "Млечный путь • Аметист, роза и сапфир",
    isLight: false,
    wallpaper: "img/starlight_pines_bg.jpg?v=225",
    statusHex: "#070516",
    navHex: "#0C0922",
    bg: "#08061A",
    bgElevated: "rgba(16, 11, 38, 0.84)",
    bgCard: "rgba(24, 16, 54, 0.68)",
    bgInput: "rgba(12, 9, 30, 0.78)",
    text: "#FAF5FF",
    textMuted: "#D2BCEB",
    border: "rgba(192, 132, 252, 0.30)",
    accent: "#C084FC",
    accentSecondary: "#F472B6",
    accentTertiary: "#38BDF8"
  },
  {
    id: "green_room",
    category: "tricolor",
    wallpaperCreatedOrder: 3,
    name: "Green Room",
    subtitle: "Зелёная комната • Deltarune",
    isLight: false,
    wallpaper: "img/green_room_bg.jpg?v=225",
    statusHex: "#0D241E",
    navHex: "#122D25",
    bg: "#0E2620",
    bgElevated: "rgba(16, 44, 36, 0.85)",
    bgCard: "rgba(21, 54, 44, 0.72)",
    bgInput: "rgba(12, 34, 28, 0.80)",
    text: "#F6FFF9",
    textMuted: "#BCE6D1",
    border: "rgba(52, 211, 153, 0.34)",
    accent: "#34D399",
    accentSecondary: "#FBBF24",
    accentTertiary: "#FB7185"
  },
  {
    id: "nacre_stars",
    category: "tricolor",
    wallpaperCreatedOrder: 4,
    name: "Pearl Stars",
    subtitle: "Перламутр • Опал, сапфир и персик",
    isLight: false,
    wallpaper: "img/nacre_stars_bg.jpg?v=226",
    statusHex: "#040A24",
    navHex: "#071034",
    bg: "#050C28",
    bgElevated: "rgba(9, 18, 54, 0.84)",
    bgCard: "rgba(13, 25, 70, 0.68)",
    bgInput: "rgba(7, 15, 44, 0.78)",
    text: "#F9F7FF",
    textMuted: "#C6CEF0",
    border: "rgba(232, 121, 249, 0.30)",
    accent: "#E879F9",
    accentSecondary: "#60A5FA",
    accentTertiary: "#FDBA74"
  },
  {
    id: "sunset_synth",
    category: "tricolor",
    name: "Sunset Vapor",
    subtitle: "Закатный неон • Малина, фиолет и мандарин",
    isLight: false,
    bg: "#12091C",
    bgElevated: "#1C102B",
    bgCard: "#26163A",
    bgInput: "#160C22",
    text: "#FFF5FA",
    textMuted: "#C4A7D6",
    border: "rgba(255, 46, 147, 0.16)",
    accent: "#FF2E93",
    accentSecondary: "#8B5CF6",
    accentTertiary: "#FF9F1C"
  },
  {
    id: "prism_cyber",
    category: "tricolor",
    name: "Cyber Prism",
    subtitle: "Кибер-призма • Циан, кобальт и лайм",
    isLight: false,
    bg: "#071019",
    bgElevated: "#0D1B2A",
    bgCard: "#13263B",
    bgInput: "#0A1521",
    text: "#F0FAFF",
    textMuted: "#8FB3CC",
    border: "rgba(0, 240, 255, 0.14)",
    accent: "#00E5FF",
    accentSecondary: "#3B82F6",
    accentTertiary: "#A3E635"
  },
  {
    id: "tropical_breeze",
    category: "tricolor",
    name: "Tropical Reef",
    subtitle: "Тропический риф • Бирюза, коралл и солнце",
    isLight: false,
    bg: "#071719",
    bgElevated: "#0E2427",
    bgCard: "#153236",
    bgInput: "#0B1D20",
    text: "#F2FFFD",
    textMuted: "#92BDB9",
    border: "rgba(20, 184, 166, 0.16)",
    accent: "#14B8A6",
    accentSecondary: "#FB7185",
    accentTertiary: "#FACC15"
  },
  {
    id: "pastel_prism",
    category: "tricolor",
    name: "Pastel Prism",
    subtitle: "Светлая пастель • Лаванда, роза и небо",
    isLight: true,
    bg: "#F6F5FC",
    bgElevated: "#FFFFFF",
    bgCard: "#FFFFFF",
    bgInput: "#ECEAF8",
    text: "#18152E",
    textMuted: "#656085",
    border: "rgba(99, 102, 241, 0.14)",
    accent: "#6366F1",
    accentSecondary: "#EC4899",
    accentTertiary: "#06B6D4"
  }
];

/**
 * Встроенная коллекция фоновых картинок для раздела «Своя тема» (6 фирменных обоев Sonora).
 */
window.SONORA_BUILTIN_WALLPAPERS = [
  {
    id: "wp_nacre_stars",
    url: "img/nacre_stars_bg.jpg?v=226",
    name: "Перламутровые звёзды",
    nameEn: "Pearl Stars",
    colors: ["#E879F9", "#60A5FA", "#FDBA74", "#F472B6"]
  },
  {
    id: "wp_starlight_pines",
    url: "img/starlight_pines_bg.jpg?v=225",
    name: "Млечный путь",
    nameEn: "Starlight Galaxy",
    colors: ["#C084FC", "#F472B6", "#38BDF8", "#FDE047"]
  },
  {
    id: "wp_green_room_art",
    url: "img/green_room_bg.jpg?v=225",
    name: "Green Room • Арт",
    nameEn: "Green Room • Art",
    colors: ["#34D399", "#FBBF24", "#FB7185", "#38BDF8"]
  },
  {
    id: "wp_scarlet_forest",
    url: "img/scarlet_forest_bg.jpg",
    name: "Scarlet Forest",
    nameEn: "Scarlet Forest",
    colors: ["#FF2456", "#A838FF", "#FB7185", "#C084FC"]
  },
  {
    id: "wp_aurora_peaks",
    url: "img/aurora_peaks_bg.jpg?v=207",
    name: "Aurora Fjord",
    nameEn: "Aurora Fjord",
    colors: ["#00E5A8", "#8B5CF6", "#FFB347", "#38BDF8"]
  },
  {
    id: "wp_sunny_beach",
    url: "img/sunny_beach_bg.jpg?v=207",
    name: "Sunny Beach",
    nameEn: "Sunny Beach",
    colors: ["#0FB9D8", "#F5B041", "#38BDF8", "#FDE68A"]
  }
];

window.SONORA_ACCENT_SWATCHES = [
  { name: "По теме", hex: "" },
  { name: "Алый лес", hex: "#FF2456" },
  { name: "Индиго", hex: "#7C5CFF" },
  { name: "Циан", hex: "#06B6D4" },
  { name: "Изумруд", hex: "#10B981" },
  { name: "Сакура", hex: "#FF5E9A" },
  { name: "Коралл", hex: "#F43F5E" },
  { name: "Янтарь", hex: "#F59E0B" },
  { name: "Лайм", hex: "#84CC16" },
  { name: "Кобальт", hex: "#3B82F6" },
  { name: "Пурпур", hex: "#A855F7" }
];

window.SONORA_EQ_PRESETS = {
  flat: {
    name: "Плоский (0 dB)",
    bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    bass: 0,
    preampDb: 0,
    stereoWidth: 100,
    crossfeed: 0
  },
  deep_bass: {
    name: "Глубокий Sub-Bass",
    bands: [78, 66, 42, 12, -8, -4, 10, 22, 28, 24],
    bass: 68,
    preampDb: -1.5,
    stereoWidth: 108,
    crossfeed: 0
  },
  hifi_studio: {
    name: "Hi-Fi Студия (Rust)",
    bands: [34, 26, 8, -4, 0, 8, 20, 32, 42, 38],
    bass: 28,
    preampDb: 0.5,
    stereoWidth: 122,
    crossfeed: 18
  },
  pop: {
    name: "Поп / Драйв",
    bands: [-8, 14, 30, 42, 34, 18, 26, 32, 14, -4],
    bass: 22,
    preampDb: 0,
    stereoWidth: 112,
    crossfeed: 0
  },
  rock: {
    name: "Рок / Гитары",
    bands: [56, 46, 22, -12, -18, 12, 38, 52, 56, 48],
    bass: 40,
    preampDb: -1.0,
    stereoWidth: 118,
    crossfeed: 10
  },
  electronic: {
    name: "Электроника / EDM",
    bands: [70, 54, 20, -10, -14, 6, 26, 44, 58, 52],
    bass: 58,
    preampDb: -1.5,
    stereoWidth: 132,
    crossfeed: 0
  },
  vocal: {
    name: "Чистый вокал",
    bands: [-24, -14, 4, 24, 48, 58, 44, 24, 12, 6],
    bass: 0,
    preampDb: 1.0,
    stereoWidth: 100,
    crossfeed: 22
  },
  jazz: {
    name: "Тёплый Винил / Джаз",
    bands: [36, 30, 18, 6, -8, -4, 16, 28, 32, 20],
    bass: 26,
    preampDb: 0,
    stereoWidth: 115,
    crossfeed: 30
  }
};

window.SonoraThemeManager = {
  userWpMemCache: new Map(),

  resolveWallpaperRef(wp) {
    if (!wp || typeof wp !== "string") return "";
    if (wp.startsWith("idb:")) {
      return this.userWpMemCache.get(wp.slice(4)) || "";
    }
    return wp;
  },

  hexToRgb(hex) {
    const clean = (hex || "#7C5CFF").replace("#", "").trim();
    const full = clean.length === 3
      ? clean.split("").map((c) => c + c).join("")
      : clean.padEnd(6, "0").slice(0, 6);
    const num = parseInt(full, 16);
    return {
      r: (num >> 16) & 255,
      g: (num >> 8) & 255,
      b: num & 255
    };
  },

  rgbToHex(r, g, b) {
    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
    return (
      "#" +
      [clamp(r), clamp(g), clamp(b)]
        .map((x) => x.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase()
    );
  },

  transformHexForColorblind(hex, mode, isAccentRole = true) {
    if (!hex || typeof hex !== "string" || !hex.startsWith("#") || !mode || mode === "off") {
      return hex;
    }
    const { r, g, b } = this.hexToRgb(hex);
    let nr = r;
    let ng = g;
    let nb = b;

    if (mode === "protanopia") {
      // L-cone deficiency compensation (rowSum = 1.0): lift confusable reds toward luminous amber
      // and shift greens toward crisp azure-cyan so red vs green never merge.
      nr = 0.88 * r + 0.12 * g;
      ng = 0.36 * r + 0.64 * g;
      nb = -0.24 * r + 0.24 * g + 1.0 * b;
      if (isAccentRole) {
        if (r > 175 && r - g > 55) {
          ng = Math.max(ng, Math.min(220, r * 0.56));
          nb = Math.min(nb, 72);
        } else if (g > 140 && g - r > 30) {
          nb = Math.max(nb, Math.min(255, g * 0.82));
        }
      }
    } else if (mode === "deuteranopia") {
      // M-cone deficiency compensation (Okabe-Ito vermilion/gold vs sky-blue separation)
      nr = 1.0 * r;
      ng = 0.28 * r + 0.72 * g;
      nb = -0.30 * r + 0.30 * g + 1.0 * b;
      if (isAccentRole) {
        if (g > 140 && g - r > 25) {
          nr = Math.min(nr, 48);
          nb = Math.max(nb, Math.min(255, g * 0.88));
        } else if (r > 175 && r - g > 45) {
          ng = Math.max(ng, Math.min(205, r * 0.48));
          nb = Math.min(nb, 56);
        }
      }
    } else if (mode === "tritanopia") {
      // S-cone deficiency compensation: separate blue vs yellow along crimson-coral / turquoise axis
      nr = 1.0 * r + 0.18 * g - 0.18 * b;
      ng = 0.82 * g + 0.18 * b;
      nb = -0.16 * g + 1.16 * b;
      if (isAccentRole) {
        if (r > 190 && g > 165 && b < 115) {
          // Yellows shift to unmistakable warm coral-crimson
          ng = Math.min(ng, 96);
          nb = Math.max(nb, 118);
        } else if (b > 150 && b > r) {
          // Blues shift toward bright cyan-teal
          ng = Math.max(ng, Math.min(235, b * 0.78));
        }
      }
    } else if (mode === "high_contrast") {
      if (isAccentRole) {
        const mx = Math.max(r, g, b, 1);
        const boost = mx < 235 ? 245 / mx : 1.04;
        nr = r * boost;
        ng = g * boost;
        nb = b * boost;
      }
    }

    return this.rgbToHex(nr, ng, nb);
  },

  getSemanticColors(mode, isLight) {
    if (mode === "protanopia" || mode === "deuteranopia") {
      // Okabe-Ito Sky Cyan for Success vs Vivid Amber-Orange for Alert/Danger
      return isLight
        ? { ok: "#0077B6", okBg: "rgba(0, 119, 182, 0.16)", err: "#D9480F", errBg: "rgba(217, 72, 15, 0.16)", warn: "#B45309" }
        : { ok: "#38BDF8", okBg: "rgba(56, 189, 248, 0.20)", err: "#FF8C42", errBg: "rgba(255, 140, 66, 0.22)", warn: "#FBBF24" };
    }
    if (mode === "tritanopia") {
      // Crisp Teal-Cyan for Success vs Vivid Rose-Crimson for Alert/Danger
      return isLight
        ? { ok: "#0D9488", okBg: "rgba(13, 148, 136, 0.16)", err: "#E11D48", errBg: "rgba(225, 29, 72, 0.16)", warn: "#C2410C" }
        : { ok: "#2DD4BF", okBg: "rgba(45, 212, 191, 0.20)", err: "#FB7185", errBg: "rgba(251, 113, 133, 0.22)", warn: "#FF6B6B" };
    }
    if (mode === "high_contrast") {
      return isLight
        ? { ok: "#005F73", okBg: "rgba(0, 95, 115, 0.20)", err: "#AE2012", errBg: "rgba(174, 32, 18, 0.20)", warn: "#9B2226" }
        : { ok: "#00F5D4", okBg: "rgba(0, 245, 212, 0.24)", err: "#FFD60A", errBg: "rgba(255, 214, 10, 0.24)", warn: "#FF9F1C" };
    }
    return {
      ok: "#10B981",
      okBg: "rgba(16, 185, 129, 0.16)",
      err: "#EF4444",
      errBg: "rgba(239, 68, 68, 0.18)",
      warn: "#F59E0B"
    };
  },

  normalizeCustomThemeConfig(raw) {
    const cfg = raw && typeof raw === "object" ? raw : {};
    const countNum = Number(cfg.colorCount);
    const colorCount =
      countNum >= 1 && countNum <= 4 ? Math.round(countNum) : 4;
    const defaults = ["#38BDF8", "#F59E0B", "#8B5CF6", "#EC4899"];
    const inColors = Array.isArray(cfg.colors) ? cfg.colors : [];
    const colors = [0, 1, 2, 3].map((i) => {
      const c = String(inColors[i] || "").trim();
      return /^#[0-9a-fA-F]{6}$/.test(c) ? c.toUpperCase() : defaults[i];
    });
    const surfaceMode =
      cfg.surfaceMode === "light" || cfg.surfaceMode === "amoled"
        ? cfg.surfaceMode
        : "dark";
    const dimPct =
      typeof cfg.dimPct === "number"
        ? Math.max(0, Math.min(80, Math.round(cfg.dimPct)))
        : 32;
    let wallpaper =
      typeof cfg.wallpaper === "string"
        ? cfg.wallpaper
        : "img/nacre_stars_bg.jpg?v=226";
    if (wallpaper.includes("prism_stars_bg.jpg")) {
      wallpaper = "img/nacre_stars_bg.jpg?v=226";
    } else if (wallpaper.includes("cosmic_rings_bg.jpg")) {
      wallpaper = "img/starlight_pines_bg.jpg?v=225";
    } else if (wallpaper.includes("green_room_pixel_bg.jpg")) {
      wallpaper = "img/green_room_bg.jpg?v=225";
    }
    return { colorCount, colors, surfaceMode, dimPct, wallpaper };
  },

  buildCustomThemeObject(prefs, resolvedWallpaperUrl) {
    const cfg = this.normalizeCustomThemeConfig(prefs && prefs.customTheme);
    const c1 = cfg.colors[0];
    const c2 = cfg.colorCount >= 2 ? cfg.colors[1] : c1;
    const c3 = cfg.colorCount >= 3 ? cfg.colors[2] : c2;
    const c4 = cfg.colorCount >= 4 ? cfg.colors[3] : c3;
    const rgb1 = this.hexToRgb(c1);
    const rgb2 = this.hexToRgb(c2);
    const wpUrl =
      typeof resolvedWallpaperUrl === "string"
        ? resolvedWallpaperUrl
        : this.resolveWallpaperRef(cfg.wallpaper);
    const hasWp = !!wpUrl;
    const isLight = cfg.surfaceMode === "light";
    const isAmoled = cfg.surfaceMode === "amoled";

    let bg, bgElevated, bgCard, bgInput, statusHex, navHex, text, textMuted, border, cardSolidHex;
    if (isLight) {
      const tintR = Math.round(246 + (rgb1.r - 246) * 0.06);
      const tintG = Math.round(247 + (rgb1.g - 247) * 0.06);
      const tintB = Math.round(252 + (rgb1.b - 252) * 0.06);
      bg = this.rgbToHex(tintR, tintG, tintB);
      statusHex = bg;
      navHex = "#FFFFFF";
      cardSolidHex = "#FFFFFF";
      bgElevated = hasWp ? "rgba(255, 255, 255, 0.86)" : "#FFFFFF";
      bgCard = hasWp ? "rgba(255, 255, 255, 0.76)" : "#FFFFFF";
      bgInput = hasWp ? "rgba(238, 242, 250, 0.84)" : "#ECEFF7";
      text = "#141826";
      textMuted = "#5B647E";
      border = `rgba(${rgb1.r}, ${rgb1.g}, ${rgb1.b}, 0.24)`;
    } else if (isAmoled) {
      bg = "#000000";
      statusHex = "#000000";
      navHex = "#07080C";
      cardSolidHex = "#10131A";
      bgElevated = hasWp ? "rgba(6, 8, 12, 0.86)" : "#090B10";
      bgCard = hasWp ? "rgba(12, 15, 22, 0.72)" : "#12151E";
      bgInput = hasWp ? "rgba(8, 10, 15, 0.82)" : "#0C0F16";
      text = "#F7F9FF";
      textMuted = "#9BA5BE";
      border = `rgba(${rgb1.r}, ${rgb1.g}, ${rgb1.b}, 0.28)`;
    } else {
      const dr = Math.round(8 + rgb1.r * 0.07 + rgb2.r * 0.03);
      const dg = Math.round(9 + rgb1.g * 0.07 + rgb2.g * 0.03);
      const db = Math.round(16 + rgb1.b * 0.08 + rgb2.b * 0.04);
      const cr = Math.min(60, dr + 12);
      const cg = Math.min(60, dg + 12);
      const cb = Math.min(72, db + 16);
      bg = this.rgbToHex(dr, dg, db);
      statusHex = bg;
      navHex = this.rgbToHex(dr + 4, dg + 4, db + 6);
      cardSolidHex = this.rgbToHex(cr, cg, cb);
      bgElevated = hasWp
        ? `rgba(${dr + 6}, ${dg + 6}, ${db + 10}, 0.84)`
        : this.rgbToHex(dr + 7, dg + 7, db + 11);
      bgCard = hasWp
        ? `rgba(${cr}, ${cg}, ${cb}, 0.70)`
        : cardSolidHex;
      bgInput = hasWp
        ? `rgba(${dr + 3}, ${dg + 3}, ${db + 6}, 0.78)`
        : this.rgbToHex(dr + 4, dg + 4, db + 8);
      text = "#F7F8FF";
      textMuted = "#BCC4DC";
      border = `rgba(${rgb1.r}, ${rgb1.g}, ${rgb1.b}, 0.30)`;
    }

    return {
      id: "custom_user",
      category: "custom",
      colorCount: cfg.colorCount,
      name: "Своя тема",
      subtitle: `${cfg.colorCount} цв.${hasWp ? " • Свой фон" : ""}`,
      isLight,
      wallpaper: wpUrl,
      dimPct: cfg.dimPct,
      statusHex,
      navHex,
      cardSolidHex,
      bg,
      bgElevated,
      bgCard,
      bgInput,
      text,
      textMuted,
      border,
      accent: c1,
      accentSecondary: c2,
      accentTertiary: c3,
      accentQuaternary: c4
    };
  },

  resolveActiveTheme(prefs, resolvedWallpaperUrl) {
    if (prefs && prefs.themeId === "custom_user") {
      return this.buildCustomThemeObject(prefs, resolvedWallpaperUrl);
    }
    const wantedId =
      prefs && prefs.themeId === "nebula_velvet"
        ? "sunset_synth"
        : prefs && prefs.themeId;
    return (
      window.SONORA_THEMES.find((t) => t.id === wantedId) ||
      window.SONORA_THEMES.find((t) => t.id === "obsidian_neon") ||
      window.SONORA_THEMES[0]
    );
  },

  /**
   * Возвращает темы выбранного раздела («duotone» | «tricolor»),
   * строго гарантируя порядок:
   *  1. Сначала все темы с фоном (wallpaper) по порядку их создания (wallpaperCreatedOrder 1, 2, ...)
   *  2. Далее обычные темы без фона в исходном порядке.
   */
  getThemesByFolder(folder) {
    const cat = folder === "tricolor" ? "tricolor" : "duotone";
    const list = window.SONORA_THEMES
      .map((t, idx) => ({ t, idx }))
      .filter((item) => (item.t.category || "duotone") === cat);

    list.sort((a, b) => {
      const aHasWp = !!a.t.wallpaper;
      const bHasWp = !!b.t.wallpaper;
      if (aHasWp && !bHasWp) return -1;
      if (!aHasWp && bHasWp) return 1;
      if (aHasWp && bHasWp) {
        const ao = typeof a.t.wallpaperCreatedOrder === "number" ? a.t.wallpaperCreatedOrder : 999;
        const bo = typeof b.t.wallpaperCreatedOrder === "number" ? b.t.wallpaperCreatedOrder : 999;
        if (ao !== bo) return ao - bo;
      }
      return a.idx - b.idx;
    });

    return list.map((item) => item.t);
  },

  apply(prefs, resolvedCustomWpUrl) {
    const safePrefs = prefs || {};
    const cbMode = safePrefs.colorblindMode || "off";
    const cbArt = !!safePrefs.colorblindFilterArt;
    const isCustom = safePrefs.themeId === "custom_user";
    const rawTheme = this.resolveActiveTheme(safePrefs, resolvedCustomWpUrl);

    let bgHex = rawTheme.bg;
    let bgElevated = rawTheme.bgElevated;
    let bgCard = rawTheme.bgCard;
    let bgInput = rawTheme.bgInput;
    let textHex = rawTheme.text;
    let mutedHex = rawTheme.textMuted;
    let borderCss = rawTheme.border;
    let cardSolidHex = rawTheme.cardSolidHex || "";

    const rawPrimary =
      !isCustom && safePrefs.customAccent && safePrefs.customAccent.startsWith("#")
        ? safePrefs.customAccent
        : rawTheme.accent;

    const cCount = isCustom
      ? rawTheme.colorCount || 4
      : rawTheme.category === "tricolor" && rawTheme.accentTertiary
      ? 3
      : 2;

    const rawC2 = cCount >= 2 ? rawTheme.accentSecondary || rawPrimary : rawPrimary;
    const rawC3 = cCount >= 3 ? rawTheme.accentTertiary || rawC2 : rawC2;
    const rawC4 = cCount >= 4 ? rawTheme.accentQuaternary || rawC3 : rawC3;

    let activeAccent = this.transformHexForColorblind(rawPrimary, cbMode, true);
    let c2 = this.transformHexForColorblind(rawC2, cbMode, true);
    let c3 = this.transformHexForColorblind(rawC3, cbMode, true);
    let c4 = this.transformHexForColorblind(rawC4, cbMode, true);

    if (cbMode === "high_contrast") {
      const hasWp = !!rawTheme.wallpaper;
      if (rawTheme.isLight) {
        bgHex = "#FFFFFF";
        cardSolidHex = "#F1F5FB";
        bgElevated = hasWp ? "rgba(255, 255, 255, 0.94)" : "#FFFFFF";
        bgCard = hasWp ? "rgba(244, 247, 252, 0.90)" : "#F1F5FB";
        bgInput = "#E6ECF6";
        textHex = "#060911";
        mutedHex = "#20293C";
        borderCss = "rgba(6, 9, 17, 0.44)";
        activeAccent = "#0052CC";
        c2 = "#B83300";
        c3 = "#006D77";
        c4 = "#7B2CBF";
      } else {
        bgHex = "#05070D";
        cardSolidHex = "#101522";
        bgElevated = hasWp ? "rgba(6, 9, 16, 0.92)" : "#090D18";
        bgCard = hasWp ? "rgba(14, 19, 32, 0.86)" : "#101522";
        bgInput = hasWp ? "rgba(10, 14, 24, 0.90)" : "#0B101B";
        textHex = "#FFFFFF";
        mutedHex = "#D6DFEE";
        const ar = this.hexToRgb(activeAccent);
        borderCss = `rgba(${ar.r}, ${ar.g}, ${ar.b}, 0.62)`;
      }
    } else if (cbMode !== "off") {
      bgHex = this.transformHexForColorblind(bgHex, cbMode, false);
      if (cardSolidHex && cardSolidHex.startsWith("#")) {
        cardSolidHex = this.transformHexForColorblind(cardSolidHex, cbMode, false);
      }
      if (bgCard && bgCard.startsWith("#")) {
        bgCard = this.transformHexForColorblind(bgCard, cbMode, false);
      }
      if (bgElevated && bgElevated.startsWith("#")) {
        bgElevated = this.transformHexForColorblind(bgElevated, cbMode, false);
      }
      if (bgInput && bgInput.startsWith("#")) {
        bgInput = this.transformHexForColorblind(bgInput, cbMode, false);
      }
      const ar = this.hexToRgb(activeAccent);
      borderCss = `rgba(${ar.r}, ${ar.g}, ${ar.b}, ${rawTheme.isLight ? "0.28" : "0.34"})`;
    }

    const rgb = this.hexToRgb(activeAccent);
    const rgb2 = this.hexToRgb(c2);
    const rgb3 = this.hexToRgb(c3);
    const rgb4 = this.hexToRgb(c4);
    const sem = this.getSemanticColors(cbMode, !!rawTheme.isLight);

    const root = document.documentElement;
    root.style.setProperty("--bg", bgHex);
    root.style.setProperty("--bg-elevated", bgElevated);
    root.style.setProperty("--bg-card", bgCard);
    root.style.setProperty("--bg-input", bgInput);
    root.style.setProperty("--text", textHex);
    root.style.setProperty("--text-muted", mutedHex);
    root.style.setProperty("--border", borderCss);
    root.style.setProperty("--accent", activeAccent);
    root.style.setProperty("--accent-2", c2);
    root.style.setProperty("--accent-3", c3);
    root.style.setProperty("--accent-4", c4);
    root.style.setProperty("--accent-rgb", `${rgb.r}, ${rgb.g}, ${rgb.b}`);
    root.style.setProperty("--accent-2-rgb", `${rgb2.r}, ${rgb2.g}, ${rgb2.b}`);
    root.style.setProperty("--accent-3-rgb", `${rgb3.r}, ${rgb3.g}, ${rgb3.b}`);
    root.style.setProperty("--accent-4-rgb", `${rgb4.r}, ${rgb4.g}, ${rgb4.b}`);
    root.style.setProperty("--cb-ok", sem.ok);
    root.style.setProperty("--cb-ok-bg", sem.okBg);
    root.style.setProperty("--cb-err", sem.err);
    root.style.setProperty("--cb-err-bg", sem.errBg);
    root.style.setProperty("--cb-warn", sem.warn);

    const grad135 =
      cCount >= 4
        ? `linear-gradient(135deg, ${activeAccent} 0%, ${c2} 34%, ${c3} 68%, ${c4} 100%)`
        : cCount === 3
        ? `linear-gradient(135deg, ${activeAccent} 0%, ${c2} 52%, ${c3} 100%)`
        : `linear-gradient(135deg, ${activeAccent} 0%, ${c2} 100%)`;

    const grad90 =
      cCount >= 4
        ? `linear-gradient(90deg, ${activeAccent} 0%, ${c2} 34%, ${c3} 68%, ${c4} 100%)`
        : cCount === 3
        ? `linear-gradient(90deg, ${activeAccent} 0%, ${c2} 52%, ${c3} 100%)`
        : `linear-gradient(90deg, ${activeAccent} 0%, ${c2} 100%)`;

    root.style.setProperty("--accent-grad", grad135);
    root.style.setProperty("--accent-grad-horiz", grad90);
    root.style.setProperty(
      "--shadow-card",
      rawTheme.isLight
        ? "0 8px 24px rgba(18, 23, 38, 0.06)"
        : "0 10px 30px rgba(0, 0, 0, 0.35)"
    );

    if (isCustom && typeof rawTheme.dimPct === "number") {
      root.style.setProperty("--wp-dim-alpha", (rawTheme.dimPct / 100).toFixed(2));
    } else {
      root.style.setProperty("--wp-dim-alpha", "0.28");
    }

    // Corner radius customization
    const radiusMap = {
      sharp: { sm: "6px", md: "10px", lg: "14px", xl: "18px" },
      modern: { sm: "10px", md: "14px", lg: "20px", xl: "26px" },
      soft: { sm: "14px", md: "20px", lg: "28px", xl: "36px" }
    };
    const rad = radiusMap[safePrefs.cornerStyle] || radiusMap.modern;
    root.style.setProperty("--r-sm", rad.sm);
    root.style.setProperty("--r-md", rad.md);
    root.style.setProperty("--r-lg", rad.lg);
    root.style.setProperty("--r-xl", rad.xl);

    const normCoverStyle =
      safePrefs.coverStyle === "circle" ? "cd" : safePrefs.coverStyle || "rounded";

    document.body.dataset.theme = rawTheme.id;
    document.body.dataset.hasWallpaper = rawTheme.wallpaper ? "true" : "false";
    document.body.dataset.palette =
      cCount >= 4 ? "quadcolor" : cCount === 3 ? "tricolor" : "duotone";
    document.body.dataset.light = rawTheme.isLight ? "true" : "false";
    document.body.dataset.density = safePrefs.compactList ? "compact" : "comfortable";
    document.body.dataset.coverStyle = normCoverStyle;
    document.body.dataset.viz = safePrefs.visualizerMode || "bars";
    document.body.dataset.cbMode = cbMode;
    document.body.dataset.cbArt = cbMode !== "off" && cbArt ? "true" : "false";
    document.body.classList.toggle("theme-is-light", !!rawTheme.isLight);

    const wpEl = document.getElementById("theme-wallpaper-layer");
    if (wpEl) {
      if (rawTheme.wallpaper) {
        const safeCssUrl = String(rawTheme.wallpaper).replace(/"/g, '\\"');
        wpEl.style.backgroundImage = `url("${safeCssUrl}")`;
        wpEl.classList.add("visible");
      } else {
        wpEl.style.backgroundImage = "";
        wpEl.classList.remove("visible");
      }
    }

    // Sync Android native status bar & navigation bar colors
    if (window.SonoraAndroid && window.SonoraAndroid.setSystemBars) {
      try {
        const statusHex =
          cbMode !== "off"
            ? bgHex
            : rawTheme.statusHex || bgHex;
        const navHex =
          cbMode !== "off" && bgElevated && bgElevated.startsWith("#")
            ? bgElevated
            : rawTheme.navHex && cbMode === "off"
            ? rawTheme.navHex
            : bgHex;
        window.SonoraAndroid.setSystemBars(statusHex, navHex, !!rawTheme.isLight);
      } catch (_) {}
    }

    // Sync Android Home Screen Player Widget theme, wallpaper & colorblind mode in real time
    if (window.SonoraAndroid && window.SonoraAndroid.syncWidgetTheme) {
      try {
        const rawCardHex =
          cardSolidHex ||
          (bgCard && bgCard.startsWith("#")
            ? bgCard
            : rawTheme.id === "scarlet_forest"
            ? "#260E46"
            : rawTheme.id === "sunny_beach"
            ? "#0D314A"
            : rawTheme.id === "aurora_peaks"
            ? "#0E1C3A"
            : rawTheme.id === "starlight_pines"
            ? "#181036"
            : rawTheme.id === "green_room"
            ? "#15362C"
            : rawTheme.id === "nacre_stars"
            ? "#0D1946"
            : bgHex);
        const effCardHex =
          cbMode !== "off" && cbMode !== "high_contrast"
            ? this.transformHexForColorblind(rawCardHex, cbMode, false)
            : rawCardHex;
        const opacityPct =
          typeof safePrefs.widgetOpacity === "number"
            ? Math.max(20, Math.min(100, Math.round(safePrefs.widgetOpacity)))
            : 88;
        window.SonoraAndroid.syncWidgetTheme(
          JSON.stringify({
            themeId: rawTheme.id,
            wallpaperUrl: rawTheme.wallpaper || "",
            dimPct: typeof rawTheme.dimPct === "number" ? rawTheme.dimPct : 32,
            bgHex,
            cardHex: effCardHex,
            textHex,
            mutedHex,
            accentHex: activeAccent,
            accent2Hex: c2,
            accent3Hex: cCount >= 3 ? c3 : "",
            accent4Hex: cCount >= 4 ? c4 : "",
            isLight: !!rawTheme.isLight,
            opacityPct,
            cornerStyle: safePrefs.cornerStyle || "modern",
            colorblindMode: cbMode,
            colorblindFilterArt: cbArt
          })
        );
      } catch (_) {}
    }

    return Object.assign({}, rawTheme, {
      bg: bgHex,
      bgElevated,
      bgCard,
      bgInput,
      text: textHex,
      textMuted: mutedHex,
      border: borderCss,
      accent: activeAccent,
      accentSecondary: c2,
      accentTertiary: c3,
      accentQuaternary: c4
    });
  }
};
