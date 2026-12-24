#!/usr/bin/env node
/**
 * Live Preview Server for Sonora Music Player v1.9.0 (Multi-Source RF-Friendly)
 * - Serves /Sonora-v1.9.0.apk and static WebView UI assets with HTTP Range support
 * - Unified parallel search across Bandcamp, Archive.org, Hitmotop, and SoundCloud
 * - Instant Bandcamp JSON autocomplete, Range-capable pre-listening (/sc-preview),
 *   universal HTTPS URL safety verifier, and verified binary stream downloader
 */
const http = require("http");
const https = require("https");
const dns = require("dns");
const net = require("net");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT || 3000);
const WWW_ROOT = path.join(__dirname, "android", "assets", "www");
const APK_PATH = fs.existsSync("/home/user/Sonora-v1.9.52.apk")
  ? "/home/user/Sonora-v1.9.52.apk"
  : path.join(__dirname, "dist", "Sonora-v1.9.52.apk");

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const NATIVE_APP_UA = "SonoraPlayer/1.9 (Android 14)";
const VISIONOS_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const IOS_YT_UA =
  "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)";
const ANDROID_YT_UA =
  "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip";
const ANDROID_VR_YT_UA =
  "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip";

let cachedYtVisitorData = "";
let cachedYtVisitorAtMs = 0;

const HITMO_MIRRORS = [
  "https://rus.hitmotop.com",
  "https://ru.hitmox.net",
  "https://ru.hitmox.org"
];

let cachedClientId = "EIaYzZALUWVfppZ7Y5MXb70vtNM4b2D3";
const bandcampStreamCache = new Map();
const hostCookieJar = new Map();

const MIME_MAP = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
  ".flac": "audio/flac",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
  ".apk": "application/vnd.android.package-archive"
};

const BLOCKED_EXTS = [
  ".apk", ".dex", ".jar", ".exe", ".msi", ".bat", ".cmd", ".sh", ".ps1",
  ".js", ".vbs", ".scr", ".dll", ".so", ".elf", ".zip", ".rar", ".7z",
  ".tar", ".gz", ".iso", ".dmg"
];

function userAgentForUrl(rawUrl, host) {
  const h = (host || "").toLowerCase();
  if (h.endsWith(".googlevideo.com")) {
    const u = String(rawUrl || "");
    if (u.includes("c=IOS")) return IOS_YT_UA;
    if (u.includes("c=ANDROID_VR")) return ANDROID_VR_YT_UA;
    if (u.includes("c=ANDROID")) return ANDROID_YT_UA;
    return VISIONOS_UA;
  }
  return userAgentForHost(host);
}

function userAgentForHost(host) {
  const h = (host || "").toLowerCase();
  if (h.endsWith(".googlevideo.com")) return VISIONOS_UA;
  const pId = identifyTrustedPlatformId(host);
  return pId === "bandcamp" || pId === "archive" ? NATIVE_APP_UA : UA;
}

function identifyTrustedPlatformId(host) {
  const h = (host || "").toLowerCase();
  if (h === "bandcamp.com" || h.endsWith(".bandcamp.com") || h.endsWith(".bcbits.com")) {
    return "bandcamp";
  }
  if (h === "archive.org" || h.endsWith(".archive.org")) {
    return "archive";
  }
  if (h === "itunes.apple.com" || h.endsWith(".itunes.apple.com") || h.endsWith(".mzstatic.com")) {
    return "itunes";
  }
  if (h === "api.deezer.com" || h === "deezer.com" || h.endsWith(".deezer.com") || h.endsWith(".dzcdn.net")) {
    return "deezer";
  }
  if (
    h === "hitmotop.com" || h.endsWith(".hitmotop.com") ||
    h === "hitmox.net" || h.endsWith(".hitmox.net") ||
    h === "hitmox.org" || h.endsWith(".hitmox.org") ||
    h === "deliciousoranges.com" || h.endsWith(".deliciousoranges.com") || h.endsWith(".deliciouspeaches.com")
  ) {
    return "hitmotop";
  }
  if (
    h === "soundcloud.com" || h.endsWith(".soundcloud.com") ||
    h.endsWith(".sndcdn.com") || h.endsWith(".soundcloud.cloud")
  ) {
    return "soundcloud";
  }
  if (
    h === "youtube.com" || h.endsWith(".youtube.com") ||
    h === "youtu.be" || h.endsWith(".googlevideo.com") ||
    h.endsWith(".ytimg.com") || h.endsWith(".googleusercontent.com") ||
    h.endsWith(".ggpht.com")
  ) {
    return "ytmusic";
  }
  if (
    h === "music.yandex.ru" || h === "music.yandex.com" ||
    h === "music.yandex.by" || h === "music.yandex.kz" ||
    h === "music.yandex.uz" || h === "api.music.yandex.net" ||
    h === "api.music.yandex.ru" || h === "avatars.yandex.net" ||
    h.endsWith(".music.yandex.net") || h.endsWith(".music.yandex.ru") ||
    h.endsWith(".storage.yandex.net") || h.endsWith(".strm.yandex.net")
  ) {
    return "yandex";
  }
  if (
    h === "open.spotify.com" || h === "spotify.com" ||
    h.endsWith(".spotify.com") || h === "spotify.link" ||
    h.endsWith(".spotify.link") || h === "spoti.fi" ||
    h.endsWith(".scdn.co") || h.endsWith(".spotifycdn.com")
  ) {
    return "spotify";
  }
  if (h === "lrclib.net" || h.endsWith(".lrclib.net")) return "lyrics_lrclib";
  if (h === "api.lrc.cx" || h === "lrc.cx" || h.endsWith(".lrc.cx")) return "lyrics_lrccx";
  if (h === "music.163.com" || h.endsWith(".music.163.com")) return "lyrics_netease";
  if (h === "api.lyrics.ovh" || h === "lyrics.ovh") return "lyrics_ovh";
  return null;
}

function platformDisplayName(pId) {
  if (pId === "bandcamp") return "Bandcamp";
  if (pId === "archive") return "Archive.org";
  if (pId === "hitmotop") return "Hitmotop";
  if (pId === "soundcloud") return "SoundCloud";
  if (pId === "ytmusic") return "YT Music";
  if (pId === "yandex") return "Яндекс Музыка";
  if (pId === "spotify") return "Spotify";
  return "HTTPS Аудио";
}

function extractCleanHttpsUrl(rawInput) {
  if (!rawInput || typeof rawInput !== "string") return "";
  let s = rawInput.trim();
  const spUri = s.match(/spotify:(track|album|playlist|artist):([a-zA-Z0-9]+)/i);
  if (spUri) {
    return `https://open.spotify.com/${spUri[1].toLowerCase()}/${spUri[2]}`;
  }
  const m = s.match(/(https?:\/\/[^\s"'<>]+)/i);
  if (m) s = m[1].replace(/[.,;!?)]+$/, "");
  else if (/^(?:open\.spotify\.com|spotify\.link|spoti\.fi)\/\S+/i.test(s)) {
    s = "https://" + s.replace(/[.,;!?)]+$/, "");
  }
  if (/^http:\/\/(?:music\.yandex\.|open\.spotify\.com)/i.test(s)) {
    s = "https://" + s.slice(7);
  }
  return s;
}

function isPrivateIp(ip) {
  if (!ip) return true;
  if (net.isIPv4(ip)) {
    const p = ip.split(".").map(Number);
    if (p[0] === 0 || p[0] === 10 || p[0] === 127) return true;
    if (p[0] === 169 && p[1] === 254) return true;
    if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;
    if (p[0] === 192 && p[1] === 168) return true;
    if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return true;
    if (p[0] >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const low = ip.toLowerCase();
    if (low === "::1" || low === "::" || low.startsWith("fe80:") || low.startsWith("fc") || low.startsWith("fd")) {
      return true;
    }
    if (low.startsWith("::ffff:")) {
      return isPrivateIp(low.slice(7));
    }
    return false;
  }
  return true;
}

async function validateOnlineUrlSafety(rawUrl, allowAnyDirectHttps = true) {
  if (!rawUrl || typeof rawUrl !== "string") {
    return { safe: false, reason: "Пустая ссылка" };
  }
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { safe: false, reason: "Некорректный формат ссылки" };
  }
  if (parsed.protocol !== "https:") {
    return {
      safe: false,
      https: false,
      reason: "Заблокировано: разрешён только защищённый протокол HTTPS (TLS)"
    };
  }
  if (parsed.username || parsed.password) {
    return { safe: false, https: true, reason: "Ссылки с авторизацией в URL заблокированы" };
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".local")) {
    return { safe: false, https: true, reason: "Локальные адреса заблокированы" };
  }
  const pathnameLow = parsed.pathname.toLowerCase();
  for (const bad of BLOCKED_EXTS) {
    if (pathnameLow.endsWith(bad)) {
      return { safe: false, https: true, reason: `Заблокировано опасное расширение (${bad})` };
    }
  }
  const trustedId = identifyTrustedPlatformId(host);
  if (!trustedId) {
    if (!allowAnyDirectHttps) {
      return { safe: false, https: true, reason: "Неразрешённый домен источника" };
    }
    if (pathnameLow.endsWith(".html") || pathnameLow.endsWith(".htm") || pathnameLow.endsWith(".php")) {
      return { safe: false, https: true, reason: "Заблокирована веб-страница вместо прямого аудиофайла" };
    }
  }
  try {
    const records = await dns.promises.lookup(host, { all: true });
    if (!records || records.length === 0) {
      return { safe: false, https: true, reason: `Не удалось разрешить DNS (${host})` };
    }
    for (const r of records) {
      if (isPrivateIp(r.address)) {
        return { safe: false, https: true, reason: "Частные и локальные IP-адреса заблокированы" };
      }
    }
  } catch {
    return { safe: false, https: true, reason: `Сервер недоступен (${host})` };
  }
  const pId = trustedId || "direct";
  return {
    safe: true,
    https: true,
    url: parsed.toString(),
    host,
    platformId: pId,
    platformName: platformDisplayName(pId),
    trustedPlatform: Boolean(trustedId)
  };
}

function inspectMagicBytesFormat(buf) {
  if (!buf || buf.length < 4) return null;
  let k = 0;
  while (k < buf.length && (buf[k] === 0x20 || buf[k] === 0x09 || buf[k] === 0x0d || buf[k] === 0x0a)) k++;
  if (k < buf.length && (buf[k] === 0x3c || buf[k] === 0x7b || buf[k] === 0x5b)) return null;
  if (
    (buf[0] === 0x4d && buf[1] === 0x5a) ||
    (buf[0] === 0x50 && buf[1] === 0x4b) ||
    (buf[0] === 0x7f && buf[1] === 0x45) ||
    (buf[0] === 0x23 && buf[1] === 0x21)
  ) {
    return null;
  }
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) return "mp3";
  if (buf.length >= 8 && buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) return "m4a";
  if (buf[0] === 0x66 && buf[1] === 0x4c && buf[2] === 0x61 && buf[3] === 0x43) return "flac";
  if (buf[0] === 0x4f && buf[1] === 0x67 && buf[2] === 0x67 && buf[3] === 0x53) return "ogg";
  if (
    buf.length >= 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WAVE"
  ) {
    return "wav";
  }
  const lim = Math.min(buf.length - 3, 2048);
  for (let i = 0; i <= lim; i++) {
    if (buf[i] === 0x49 && buf[i + 1] === 0x44 && buf[i + 2] === 0x33) return "mp3";
    if (buf[i] === 0xff && (buf[i + 1] & 0xe0) === 0xe0) {
      const ver = (buf[i + 1] >> 3) & 0x03;
      const layer = (buf[i + 1] >> 1) & 0x03;
      const br = (buf[i + 2] >> 4) & 0x0f;
      const sr = (buf[i + 2] >> 2) & 0x03;
      if (ver !== 1 && layer !== 0 && br !== 0 && br !== 0x0f && sr !== 0x03) return "mp3";
    }
  }
  return null;
}

function mimeForExt(ext) {
  const e = String(ext || "").toLowerCase();
  if (e === "flac") return "audio/flac";
  if (e === "ogg") return "audio/ogg";
  if (e === "wav") return "audio/wav";
  if (e === "m4a") return "audio/mp4";
  return "audio/mpeg";
}

function unescapeHtml(s) {
  return String(s || "")
    .replace(/&quot;/g, '"')
    .replace(/&#34;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function parseDurationMs(s) {
  if (!s) return 0;
  const v = String(s).trim();
  if (!v) return 0;
  if (v.includes(":")) {
    let sec = 0;
    for (const p of v.split(":")) sec = sec * 60 + (parseFloat(p) || 0);
    return Math.round(sec * 1000);
  }
  const num = parseFloat(v);
  return Number.isFinite(num) && num > 0 ? Math.round(num * 1000) : 0;
}

function patchInitMp4Duration(origBuf, durationMs) {
  if (!origBuf || origBuf.length < 36 || !durationMs || durationMs <= 0) return origBuf;
  const buf = Buffer.from(origBuf);
  let mvhdTs = 1000;
  function walk(start, end) {
    let pos = start;
    while (pos + 8 <= end) {
      const sz = buf.readUInt32BE(pos);
      if (sz < 8 || pos + sz > end) break;
      const typ = buf.toString("latin1", pos + 4, pos + 8);
      if (typ === "mvhd") {
        if (buf[pos + 8] === 0 && sz >= 28) {
          mvhdTs = buf.readUInt32BE(pos + 20) || 1000;
          buf.writeUInt32BE(Math.round((durationMs * mvhdTs) / 1000), pos + 24);
        }
      } else if (typ === "tkhd") {
        if (buf[pos + 8] === 0 && sz >= 32) {
          buf.writeUInt32BE(Math.round((durationMs * mvhdTs) / 1000), pos + 28);
        }
      } else if (typ === "elst") {
        if (buf[pos + 8] === 0 && sz >= 28) {
          const entryCount = buf.readUInt32BE(pos + 12);
          if (entryCount >= 1 && buf.readUInt32BE(pos + 16) === 0) {
            buf.writeUInt32BE(Math.round((durationMs * mvhdTs) / 1000), pos + 16);
          }
        }
      } else if (typ === "mdhd") {
        if (buf[pos + 8] === 0 && sz >= 28) {
          const mdTs = buf.readUInt32BE(pos + 20) || 44100;
          buf.writeUInt32BE(Math.round((durationMs * mdTs) / 1000), pos + 24);
        }
      } else if (typ === "moov" || typ === "trak" || typ === "mdia" || typ === "edts") {
        walk(pos + 8, pos + sz);
      }
      pos += sz;
    }
  }
  walk(0, buf.length);
  return buf;
}

function findMoofStartOffset(segBuf) {
  if (!segBuf) return 0;
  let pos = 0;
  while (pos + 8 <= segBuf.length) {
    const sz = segBuf.readUInt32BE(pos);
    if (sz < 8 || pos + sz > segBuf.length) break;
    const typ = segBuf.toString("latin1", pos + 4, pos + 8);
    if (typ === "styp" || typ === "sidx") pos += sz;
    else break;
  }
  return pos;
}

function captureSetCookie(host, headers) {
  const sc = headers && headers["set-cookie"];
  if (!sc || !sc.length) return;
  const map = new Map();
  const prev = hostCookieJar.get(host) || "";
  for (const part of prev.split(/;\s*/)) {
    const eq = part.indexOf("=");
    if (eq > 0) map.set(part.slice(0, eq), part.slice(eq + 1));
  }
  for (const raw of sc) {
    const pair = String(raw).split(";")[0].trim();
    const eq = pair.indexOf("=");
    if (eq > 0) map.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
  const merged = Array.from(map.entries()).map(([k, v]) => `${k}=${v}`).join("; ");
  if (merged) hostCookieJar.set(host, merged);
}

function openSafeHttpsStream(rawUrl, headers = {}, timeoutMs = 12000, redirectsLeft = 6) {
  return new Promise(async (resolve, reject) => {
    const check = await validateOnlineUrlSafety(rawUrl, true);
    if (!check.safe) return reject(new Error(check.reason || "Небезопасный адрес"));
    const cookie = hostCookieJar.get(check.host);
    const reqHeaders = {
      "User-Agent": userAgentForUrl(check.url, check.host),
      Accept: "*/*",
      "Accept-Language": "ru-RU,ru;q=0.9,en-US;q=0.8",
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers
    };
    const req = https.get(
      check.url,
      { headers: reqHeaders, timeout: timeoutMs },
      (res) => {
        captureSetCookie(check.host, res.headers);
        const code = res.statusCode || 0;
        if ([301, 302, 303, 307, 308].includes(code) && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) return reject(new Error("Слишком много перенаправлений"));
          let nextUrl;
          try {
            nextUrl = new URL(res.headers.location, check.url).toString();
          } catch {
            return reject(new Error("Некорректный редирект"));
          }
          return openSafeHttpsStream(nextUrl, headers, timeoutMs, redirectsLeft - 1).then(resolve, reject);
        }
        resolve({ res, finalUrl: check.url });
      }
    );
    req.on("timeout", () => req.destroy(new Error("Таймаут ответа сервера")));
    req.on("error", reject);
  });
}

async function fetchBufferSafe(url, maxBytes = 5 * 1024 * 1024, headers = {}, timeoutMs = 10000) {
  const { res } = await openSafeHttpsStream(url, headers, timeoutMs);
  return new Promise((resolve, reject) => {
    const code = res.statusCode || 0;
    if (code < 200 || code >= 300) {
      res.resume();
      return reject(new Error(`HTTP ${code}`));
    }
    const chunks = [];
    let total = 0;
    res.on("data", (c) => {
      total += c.length;
      if (total > maxBytes) {
        res.destroy(new Error("Превышен лимит ответа"));
        return;
      }
      chunks.push(c);
    });
    res.on("end", () => resolve(Buffer.concat(chunks)));
    res.on("error", reject);
  });
}

function postJsonSafe(rawUrl, bodyObj, extraOrTimeout = 7500, maybeTimeout = 7500) {
  const extraHeaders =
    extraOrTimeout && typeof extraOrTimeout === "object" ? extraOrTimeout : {};
  const timeoutMs =
    typeof extraOrTimeout === "number"
      ? extraOrTimeout
      : typeof maybeTimeout === "number"
      ? maybeTimeout
      : 7500;
  return new Promise(async (resolve, reject) => {
    const check = await validateOnlineUrlSafety(rawUrl, false);
    if (!check.safe) return reject(new Error(check.reason || "Небезопасный API"));
    const payload = Buffer.from(JSON.stringify(bodyObj), "utf8");
    const u = new URL(check.url);
    const req = https.request(
      {
        hostname: u.hostname,
        port: u.port || 443,
        path: u.pathname + u.search,
        method: "POST",
        timeout: timeoutMs,
        headers: {
          "User-Agent": userAgentForHost(u.hostname),
          "Content-Type": "application/json; charset=utf-8",
          Accept: "application/json",
          "Content-Length": payload.length,
          ...extraHeaders
        }
      },
      (res) => {
        const chunks = [];
        let total = 0;
        res.on("data", (c) => {
          total += c.length;
          if (total <= 3 * 1024 * 1024) chunks.push(c);
        });
        res.on("end", () => {
          if ((res.statusCode || 0) < 200 || (res.statusCode || 0) >= 300) {
            return reject(new Error(`HTTP ${res.statusCode}`));
          }
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
          } catch (e) {
            reject(e);
          }
        });
        res.on("error", reject);
      }
    );
    req.on("timeout", () => req.destroy(new Error("Таймаут POST")));
    req.on("error", reject);
    req.write(payload);
    req.end();
  });
}

function scoreTrack(item, query, idx) {
  const q = (query || "").trim().toLowerCase();
  const pop = Math.log10((item.playbackCount || 0) + 10) * 2.6 + Math.log10((item.likesCount || 0) + 5) * 1.1;
  const pos = Math.max(0, 24 - idx * 0.8);
  if (!q) return pos + pop;
  const title = (item.title || "").toLowerCase();
  const artist = (item.artist || "").toLowerCase();
  const alb = (item.album || "").toLowerCase();
  const comb = `${title} ${artist} ${alb}`;
  let m = 0;
  if (title === q) m += 34;
  else if (title.includes(q)) m += 22;
  else if (comb.includes(q)) m += 14;
  const toks = q.split(/\s+/).filter((t) => t.length >= 2);
  let hit = 0;
  for (const t of toks) {
    if (title.includes(t)) { hit++; m += 6.5; }
    else if (comb.includes(t)) { hit++; m += 3.5; }
  }
  if (toks.length > 1 && hit === toks.length) m += 12;
  return pos + m + pop;
}

// ==================== PROVIDER 1: BANDCAMP ====================

async function queryBandcamp(query) {
  const root = await postJsonSafe(
    "https://bandcamp.com/api/bcsearch_public_api/1/autocomplete_elastic",
    { search_text: query, search_filter: "t", full_page: true, fan_id: null },
    7500
  );
  const results = (root && root.auto && Array.isArray(root.auto.results)) ? root.auto.results : [];
  const out = [];
  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    if (!r || r.type !== "t") continue;
    const trackUrl = String(r.item_url_path || "").trim();
    if (!trackUrl.startsWith("https://") || !trackUrl.includes(".bandcamp.com/track/")) continue;
    const art = r.art_id
      ? `https://f4.bcbits.com/img/a${r.art_id}_16.jpg`
      : String(r.img || "").replace(/^http:\/\//i, "https://");
    const album = r.album_name ? String(r.album_name).trim() : "Bandcamp";
    const item = {
      id: `bc_${r.id || Math.abs(trackUrl.length * 997)}`,
      platformId: "bandcamp",
      platformName: "Bandcamp",
      worksWithoutVpn: true,
      trustedPlatform: true,
      title: String(r.name || "Bandcamp Track").trim(),
      artist: String(r.band_name || "Bandcamp").trim(),
      uploader: String(r.band_name || "Bandcamp").trim(),
      album,
      duration: 0,
      sizeBytes: 0,
      playbackCount: 0,
      qualityLabel: "MP3 128 kbps",
      artUrl: art,
      permalinkUrl: trackUrl,
      transcodingUrl: trackUrl,
      transcodingProto: "bandcamp_page",
      transcodingMime: "audio/mpeg",
      trackAuth: ""
    };
    let sc = scoreTrack(item, query, i) + 4;
    if (/ost|soundtrack/i.test(album)) sc += 7;
    out.push({ item, score: sc });
  }
  return out;
}

async function resolveBandcampPageItems(bcUrl) {
  const html = (await fetchBufferSafe(bcUrl, 3 * 1024 * 1024, { Referer: "https://bandcamp.com/" }, 9000)).toString("utf8");
  const m = html.match(/data-tralbum="([^"]+)"/);
  if (!m) throw new Error("На странице Bandcamp не найден аудиопоток");
  const tr = JSON.parse(unescapeHtml(m[1]));
  const artist = String(tr.artist || "Bandcamp").trim();
  const albumTitle = (tr.current && tr.current.title) ? String(tr.current.title).trim() : "Bandcamp";
  const artUrl = tr.art_id ? `https://f4.bcbits.com/img/a${tr.art_id}_16.jpg` : "";
  const origin = new URL(bcUrl).origin;
  const tracks = Array.isArray(tr.trackinfo) ? tr.trackinfo : [];
  const items = [];
  for (let i = 0; i < Math.min(100, tracks.length); i++) {
    const t = tracks[i];
    const mp3 = t && t.file && t.file["mp3-128"] ? String(t.file["mp3-128"]).replace(/^\/\//, "https://") : "";
    if (!mp3) continue;
    const durSec = Number(t.duration || 0);
    const durMs = durSec > 0 ? Math.round(durSec * 1000) : 0;
    const pageUrl = t.title_link
      ? (t.title_link.startsWith("http") ? t.title_link : `${origin}${t.title_link}`)
      : bcUrl;
    bandcampStreamCache.set(pageUrl, { streamUrl: mp3, durMs, exp: Date.now() + 15 * 60 * 1000 });
    items.push({
      id: `bc_${t.track_id || t.id || i + 1}`,
      platformId: "bandcamp",
      platformName: "Bandcamp",
      worksWithoutVpn: true,
      trustedPlatform: true,
      title: String(t.title || albumTitle).trim(),
      artist,
      uploader: artist,
      album: albumTitle,
      duration: durMs,
      sizeBytes: durSec > 0 ? Math.round(durSec * 16000) : 0,
      qualityLabel: "MP3 128 kbps",
      artUrl,
      permalinkUrl: pageUrl,
      transcodingUrl: pageUrl,
      transcodingProto: "bandcamp_page",
      transcodingMime: "audio/mpeg",
      trackAuth: ""
    });
  }
  return items;
}

async function resolveBandcampStreamUrl(pageUrl) {
  const c = bandcampStreamCache.get(pageUrl);
  if (c && c.exp > Date.now() && c.streamUrl) return c.streamUrl;
  const items = await resolveBandcampPageItems(pageUrl);
  const c2 = bandcampStreamCache.get(pageUrl);
  if (c2 && c2.streamUrl) return c2.streamUrl;
  if (items.length > 0) {
    const c3 = bandcampStreamCache.get(items[0].transcodingUrl);
    if (c3 && c3.streamUrl) return c3.streamUrl;
  }
  throw new Error("Поток Bandcamp недоступен");
}

// ==================== PROVIDER 2: INTERNET ARCHIVE ====================

function encodePathSegs(s) {
  return String(s || "").split("/").map((p) => encodeURIComponent(p)).join("/");
}

async function fetchArchiveItemTracks(doc, docIdx, rawQuery, qTokens, preferFlac) {
  try {
    const identifier = String(doc.identifier || "").trim();
    if (!identifier) return [];
    const itemTitle = String(doc.title || identifier).trim();
    const itemCreator = Array.isArray(doc.creator)
      ? String(doc.creator[0] || "Archive.org")
      : String(doc.creator || "Archive.org").trim();
    const downloads = Number(doc.downloads || 0);

    const fBuf = await fetchBufferSafe(
      `https://archive.org/metadata/${encodeURIComponent(identifier)}/files`,
      2 * 1024 * 1024,
      {},
      4000
    );
    const fRoot = JSON.parse(fBuf.toString("utf8"));
    const files = Array.isArray(fRoot.result) ? fRoot.result : [];
    const byBase = new Map();
    for (const f of files) {
      if (!f || !f.name) continue;
      const low = String(f.name).toLowerCase();
      if (low.endsWith("_64kb.mp3") || low.includes("spectrogram")) continue;
      const isMp3 = low.endsWith(".mp3");
      const isFlac = low.endsWith(".flac");
      const isOgg = low.endsWith(".ogg");
      const isM4a = low.endsWith(".m4a");
      if (!isMp3 && !isFlac && !isOgg && !isM4a) continue;
      const base = low.replace(/\.[^.]+$/, "");
      const prev = byBase.get(base);
      if (!prev) byBase.set(base, f);
      else {
        const prevLow = String(prev.name).toLowerCase();
        if (preferFlac && isFlac && !prevLow.endsWith(".flac")) byBase.set(base, f);
        else if (!preferFlac && isMp3 && !prevLow.endsWith(".mp3")) byBase.set(base, f);
      }
    }

    const cands = Array.from(byBase.values());
    cands.sort((a, b) => {
      const ha = `${a.title || ""} ${a.name || ""}`.toLowerCase();
      const hb = `${b.title || ""} ${b.name || ""}`.toLowerCase();
      let sa = 0, sb = 0;
      for (const t of qTokens) {
        if (t.length >= 2 && ha.includes(t)) sa++;
        if (t.length >= 2 && hb.includes(t)) sb++;
      }
      return sb - sa;
    });

    const out = [];
    const maxTracks = rawQuery ? 3 : 100;
    for (let k = 0; k < Math.min(maxTracks, cands.length); k++) {
      const f = cands[k];
      const low = String(f.name).toLowerCase();
      const ext = low.endsWith(".flac") ? "FLAC" : low.endsWith(".ogg") ? "OGG" : low.endsWith(".m4a") ? "M4A" : "MP3";
      const trackTitle = (f.title && String(f.title).trim()) ||
        (cands.length === 1 ? itemTitle : String(f.name).replace(/\.[^.]+$/, "").replace(/_/g, " "));
      const artist = String(f.artist || f.creator || itemCreator).trim() || itemCreator;
      const durMs = parseDurationMs(f.length);
      const sizeBytes = parseInt(f.size || "0", 10) || 0;
      const streamUrl = `https://archive.org/download/${encodePathSegs(identifier)}/${encodePathSegs(f.name)}`;
      const itemHash = crypto.createHash("sha1").update(`${identifier}/${f.name}`).digest("hex").slice(0, 16);
      const item = {
        id: `ia_${itemHash}`,
        platformId: "archive",
        platformName: "Archive.org",
        worksWithoutVpn: true,
        trustedPlatform: true,
        title: trackTitle,
        artist,
        uploader: itemCreator,
        album: itemTitle,
        duration: durMs,
        sizeBytes,
        playbackCount: downloads,
        qualityLabel: ext === "FLAC" ? "FLAC Lossless" : ext,
        artUrl: `https://archive.org/services/img/${encodePathSegs(identifier)}`,
        permalinkUrl: `https://archive.org/details/${identifier}`,
        transcodingUrl: streamUrl,
        transcodingProto: "direct",
        transcodingMime: mimeForExt(ext),
        trackAuth: ""
      };
      out.push({ item, score: scoreTrack(item, rawQuery, docIdx * 2 + k) });
    }
    return out;
  } catch {
    return [];
  }
}

async function queryArchiveOrg(query) {
  const cleanQ = query.replace(/["():\\]/g, " ").replace(/\s+/g, " ").trim();
  if (!cleanQ) return [];
  const qTokens = cleanQ.toLowerCase().split(/\s+/).filter(Boolean);
  const termExpr = qTokens.length > 0 ? qTokens.join(" AND ") : cleanQ;
  const lucene =
    `((title:("${cleanQ}") OR creator:("${cleanQ}") OR subject:("${cleanQ}"))` +
    ` OR (title:(${termExpr}) OR creator:(${termExpr})))` +
    ` AND mediatype:(audio) AND NOT collection:(podcasts) AND NOT collection:(librivoxaudio) AND NOT collection:(oldtimeradio)`;
  const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(lucene)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=downloads&sort[]=downloads+desc&rows=6&output=json`;
  const buf = await fetchBufferSafe(url, 1024 * 1024, {}, 7000);
  const root = JSON.parse(buf.toString("utf8"));
  const docs = (root && root.response && Array.isArray(root.response.docs)) ? root.response.docs : [];
  const preferFlac = /flac|lossless/i.test(query);
  const parts = await Promise.all(
    docs.slice(0, 5).map((d, idx) => fetchArchiveItemTracks(d, idx, query, qTokens, preferFlac))
  );
  return parts.flat();
}

// ==================== PROVIDER 3: HITMOTOP / HITMOX ====================

function parseHitmoHtml(html, origin, query) {
  const out = [];
  if (!html) return out;
  const re = /<li[^>]*data-musmeta=(?:'([^']+)'|"([^"]+)")[^>]*>([\s\S]*?)<\/li>/gi;
  let m;
  let idx = 0;
  while ((m = re.exec(html)) !== null && idx < 28) {
    try {
      const rawMeta = m[1] || m[2];
      const body = m[3] || "";
      const meta = JSON.parse(unescapeHtml(rawMeta));
      const dlM = body.match(/href="([^"]+\/(?:get\/music|get\/cuts)\/[^"]+)"/);
      let href = dlM ? unescapeHtml(dlM[1]) : String(meta.url || "").trim();
      if (!href) continue;
      if (href.startsWith("//")) href = `https:${href}`;
      else if (href.startsWith("/")) href = `${origin}${href}`;
      href = href.replace(/^http:\/\//i, "https://");

      let img = String(meta.img || "").trim();
      if (img.startsWith("//")) img = `https:${img}`;
      else if (img.startsWith("/")) img = `${origin}${img}`;
      img = img.replace(/^http:\/\//i, "https://");
      if (img.includes("no-cover")) img = "";

      const tm = body.match(/class="[^"]*track__fulltime[^"]*"[^>]*>\s*([0-9:]+)\s*</);
      const durMs = tm ? parseDurationMs(tm[1]) : 0;
      if (durMs > 0 && durMs < 25000) continue;

      const item = {
        id: `hm_${Buffer.from(href).toString("base64url").slice(-16)}`,
        platformId: "hitmotop",
        platformName: "Hitmotop",
        worksWithoutVpn: true,
        trustedPlatform: true,
        title: String(meta.title || "Трек").trim(),
        artist: String(meta.artist || "Исполнитель").trim(),
        uploader: "Hitmotop",
        album: "Hitmotop MP3",
        duration: durMs,
        sizeBytes: durMs > 0 ? Math.round((durMs * 256 * 1000) / 8000) : 0,
        playbackCount: 0,
        qualityLabel: "MP3 320 kbps",
        artUrl: img,
        permalinkUrl: href,
        transcodingUrl: href,
        transcodingProto: "hitmo",
        transcodingMime: "audio/mpeg",
        trackAuth: `${origin}/`
      };
      out.push({ item, score: scoreTrack(item, query, idx) + 5 });
      idx++;
    } catch {}
  }
  return out;
}

async function queryHitmotop(query, isDefaultPopular) {
  for (const origin of HITMO_MIRRORS) {
    try {
      const p = isDefaultPopular || !query ? "/songs/top-today" : `/search?q=${encodeURIComponent(query)}`;
      const html = (await fetchBufferSafe(`${origin}${p}`, 3 * 1024 * 1024, { Referer: `${origin}/` }, 5000)).toString("utf8");
      const parsed = parseHitmoHtml(html, origin, query);
      if (parsed.length > 0) return parsed;
    } catch {}
  }
  return [];
}

// ==================== PROVIDER 4: SOUNDCLOUD ====================

async function ensureClientId(forceRefresh = false, timeoutMs = 6000) {
  if (!forceRefresh && cachedClientId) return cachedClientId;
  const html = (await fetchBufferSafe("https://soundcloud.com/", 2 * 1024 * 1024, {}, timeoutMs)).toString("utf8");
  const scripts = html.match(/https:\/\/a-v2\.sndcdn\.com\/assets\/[^"'\s]+\.js/g) || [];
  for (let i = scripts.length - 1; i >= 0; i--) {
    try {
      const js = (await fetchBufferSafe(scripts[i], 4 * 1024 * 1024, {}, timeoutMs)).toString("utf8");
      const m = js.match(/client_id\s*:\s*"([a-zA-Z0-9]{32})"/) || js.match(/client_id=([a-zA-Z0-9]{32})/);
      if (m && m[1]) {
        cachedClientId = m[1];
        return cachedClientId;
      }
    } catch {}
  }
  if (cachedClientId) return cachedClientId;
  throw new Error("Не удалось обновить ключ SoundCloud");
}

async function fetchScJson(urlWithoutCid, timeoutMs = 5500) {
  const cid = await ensureClientId(false, timeoutMs);
  const sep = urlWithoutCid.includes("?") ? "&" : "?";
  try {
    const buf = await fetchBufferSafe(`${urlWithoutCid}${sep}client_id=${encodeURIComponent(cid)}`, 4 * 1024 * 1024, {}, timeoutMs);
    return JSON.parse(buf.toString("utf8"));
  } catch (e) {
    if (String(e.message).includes("401") || String(e.message).includes("403")) {
      const fresh = await ensureClientId(true, timeoutMs);
      const buf = await fetchBufferSafe(`${urlWithoutCid}${sep}client_id=${encodeURIComponent(fresh)}`, 4 * 1024 * 1024, {}, timeoutMs);
      return JSON.parse(buf.toString("utf8"));
    }
    throw e;
  }
}

function parseScTrack(d) {
  if (!d || !d.media || !Array.isArray(d.media.transcodings)) return null;
  let chosen = null;
  let bestRank = -1;
  for (const tr of d.media.transcodings) {
    if (!tr || tr.snipped || !tr.format) continue;
    const proto = String(tr.format.protocol || "");
    const mime = String(tr.format.mime_type || "").toLowerCase();
    const preset = String(tr.preset || "").toLowerCase();
    if (proto !== "hls" && proto !== "progressive") continue;
    if (mime.includes("mpegurl")) continue;
    let rank = 0;
    if (proto === "hls" && mime.includes("mp4") && preset.includes("160")) rank = 40;
    else if (proto === "progressive" && mime.includes("mpeg")) rank = 35;
    else if (proto === "hls" && mime.includes("mp4")) rank = 30;
    else if (proto === "hls" && mime.includes("mpeg")) rank = 20;
    if (rank > bestRank) { bestRank = rank; chosen = tr; }
  }
  if (!chosen || !d.id) return null;
  const user = d.user || {};
  const pub = d.publisher_metadata || {};
  const uploader = user.username || "SoundCloud";
  const artist = (pub.artist && String(pub.artist).trim()) || uploader;
  const duration = Math.max(0, Number(d.duration || 0));
  const plays = Math.max(0, Number(d.playback_count || 0));
  const likes = Math.max(0, Number(d.likes_count || 0));
  let art = d.artwork_url || user.avatar_url || "";
  if (art) art = String(art).replace("-large.", "-t500x500.").replace(/^http:\/\//i, "https://");
  const proto = chosen.format.protocol || "hls";
  const mime = chosen.format.mime_type || "audio/mp4";
  const preset = String(chosen.preset || "aac").toLowerCase();
  const kbps = preset.includes("160") ? 160 : (preset.includes("128") || proto === "progressive" ? 128 : 96);
  const sizeBytes = duration > 0 ? Math.round((duration * kbps * 1000) / 8000) : 0;

  return {
    id: `sc_${d.id}`,
    scId: d.id,
    platformId: "soundcloud",
    platformName: "SoundCloud",
    worksWithoutVpn: false,
    trustedPlatform: true,
    title: String(d.title || "SoundCloud Track").trim(),
    artist,
    uploader,
    album: d.genre ? `${d.genre} • SoundCloud` : "SoundCloud",
    duration,
    sizeBytes,
    playbackCount: plays,
    likesCount: likes,
    qualityLabel: preset.includes("160") ? "HQ 160 kbps" : (mime.includes("mp4") ? "AAC" : "MP3"),
    artUrl: art,
    permalinkUrl: d.permalink_url || "",
    transcodingUrl: chosen.url || "",
    transcodingProto: proto,
    transcodingMime: mime,
    trackAuth: d.track_authorization || ""
  };
}

async function querySoundCloud(query, timeoutMs = 4500) {
  const root = await fetchScJson(
    `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(query)}&limit=24`,
    timeoutMs
  );
  const coll = Array.isArray(root.collection) ? root.collection : [];
  return coll
    .map((raw, idx) => {
      const item = parseScTrack(raw);
      return item ? { item, score: scoreTrack(item, query, idx) } : null;
    })
    .filter(Boolean);
}

// ==================== PROVIDER 5: YOUTUBE MUSIC (INNERTUBE SONGS + M4A AAC) ====================

function upgradeYtThumb(raw) {
  if (!raw) return "";
  let u = String(raw).trim();
  if (u.startsWith("//")) u = `https:${u}`;
  if (u.includes("googleusercontent.com/") || u.includes("ggpht.com/")) {
    if (/=w\d+-h\d+/.test(u)) return u.replace(/=w\d+-h\d+[^?]*/, "=w544-h544-l90-rj");
    if (/=s\d+/.test(u)) return u.replace(/=s\d+[^?]*/, "=w544-h544-l90-rj");
  }
  return u;
}

function cleanYtArtist(raw) {
  const a = String(raw || "")
    .replace(/\s*-\s*Topic$/i, "")
    .replace(/\s*VEVO$/i, "")
    .trim();
  return a || "YouTube Music";
}

function parseCompactYtPlays(txt) {
  const low = String(txt || "").toLowerCase().replace(/\u00a0/g, " ");
  const m = low.match(/([0-9]+(?:[.,][0-9]+)?)/);
  if (!m) return 0;
  let v = parseFloat(m[1].replace(",", "."));
  if (low.includes("млрд") || low.includes("b")) v *= 1e9;
  else if (low.includes("млн") || low.includes("m")) v *= 1e6;
  else if (low.includes("тыс") || low.includes("k")) v *= 1e3;
  return Math.round(v);
}

function isValidYtVisitorData(vd) {
  return typeof vd === "string" && vd.length >= 8 && vd.length <= 160 && !vd.includes(" ");
}

async function ensureYtVisitorData(timeoutMs = 4500) {
  if (isValidYtVisitorData(cachedYtVisitorData) && Date.now() - cachedYtVisitorAtMs < 25 * 60000) {
    return cachedYtVisitorData;
  }
  if (!isValidYtVisitorData(cachedYtVisitorData)) cachedYtVisitorData = "";
  try {
    const resp = await postInnerTube(
      "https://music.youtube.com/youtubei/v1/guide?prettyPrint=false",
      {
        context: {
          client: {
            clientName: "WEB_REMIX",
            clientVersion: "1.20260101.01.00",
            hl: "ru",
            gl: "US"
          }
        }
      },
      { Origin: "https://music.youtube.com" },
      timeoutMs
    );
    const vd = resp?.responseContext?.visitorData || "";
    if (isValidYtVisitorData(vd)) {
      cachedYtVisitorData = vd;
      cachedYtVisitorAtMs = Date.now();
    }
  } catch (_) {}
  return isValidYtVisitorData(cachedYtVisitorData) ? cachedYtVisitorData : "";
}

async function postInnerTube(urlStr, payload, headersExtra = {}, timeoutMs = 8000) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(urlStr, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": UA,
        ...headersExtra
      },
      body: JSON.stringify(payload),
      signal: ac.signal
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

function parseYtMusicShelfItem(renderer) {
  if (!renderer) return null;
  let videoId = renderer?.playlistItemData?.videoId || "";
  const flexCols = renderer?.flexColumns || [];
  const runs0 = flexCols[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
  const title = String(runs0[0]?.text || "").trim();
  if (!videoId) videoId = runs0[0]?.navigationEndpoint?.watchEndpoint?.videoId || "";
  if (videoId.length !== 11 || !title) return null;

  let artistRaw = "";
  let album = "";
  let duration = 0;
  const runs1 = flexCols[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
  let bulletSection = 0;
  for (const run of runs1) {
    const rt = String(run?.text || "");
    if (rt.includes("•")) {
      bulletSection++;
      continue;
    }
    if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(rt.trim())) {
      duration = parseDurationMs(rt.trim());
      continue;
    }
    const pageType =
      run?.navigationEndpoint?.browseEndpoint?.browseEndpointContextSupportedConfigs
        ?.browseEndpointContextMusicConfig?.pageType || "";
    if (pageType === "MUSIC_PAGE_TYPE_ALBUM") {
      album = rt.trim();
    } else if (pageType === "MUSIC_PAGE_TYPE_ARTIST" || bulletSection === 0) {
      if (!/^(песня|song|видео|video)$/i.test(rt.trim())) {
        artistRaw += rt;
      }
    } else if (bulletSection === 1 && !album) {
      album = rt.trim();
    }
  }

  const runs2 = flexCols[2]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
  const plays = runs2[0]?.text ? parseCompactYtPlays(runs2[0].text) : 0;

  const thumbs = renderer?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
  const thumbUrl = thumbs.length
    ? upgradeYtThumb(thumbs[thumbs.length - 1].url)
    : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  const watchUrl = `https://music.youtube.com/watch?v=${videoId}`;
  return {
    id: `ytm_${videoId}`,
    platformId: "ytmusic",
    platformName: "YT Music",
    worksWithoutVpn: false,
    trustedPlatform: true,
    title,
    artist: cleanYtArtist(artistRaw),
    album: album || "YouTube Music",
    duration,
    sizeBytes: duration > 0 ? Math.round((duration * 16400) / 1000) : 0,
    playbackCount: plays,
    likesCount: 0,
    qualityLabel: "M4A AAC",
    artUrl: thumbUrl,
    permalinkUrl: watchUrl,
    transcodingUrl: watchUrl,
    transcodingProto: "ytmusic",
    transcodingMime: "audio/mp4",
    trackAuth: videoId
  };
}

async function queryYouTubeMusic(query, timeoutMs = 4500) {
  const root = await postInnerTube(
    "https://music.youtube.com/youtubei/v1/search?prettyPrint=false",
    {
      context: { client: { clientName: "WEB_REMIX", clientVersion: "1.20260101.01.00", hl: "ru", gl: "US" } },
      query,
      params: "EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D"
    },
    { Origin: "https://music.youtube.com", Referer: "https://music.youtube.com/" },
    timeoutMs
  );
  if (root?.responseContext?.visitorData) {
    cachedYtVisitorData = root.responseContext.visitorData;
    cachedYtVisitorAtMs = Date.now();
  }
  const out = [];
  const tabs = root?.contents?.tabbedSearchResultsRenderer?.tabs || [];
  for (const t of tabs) {
    const sections = t?.tabRenderer?.content?.sectionListRenderer?.contents || [];
    for (const sec of sections) {
      const items = sec?.musicShelfRenderer?.contents || [];
      for (const row of items) {
        const parsed = parseYtMusicShelfItem(row?.musicResponsiveListItemRenderer);
        if (parsed) {
          out.push({ item: parsed, score: scoreTrack(parsed, query, out.length) + 3.0 });
        }
      }
    }
  }
  return out;
}

function extractYouTubeVideoId(urlOrId) {
  const s = String(urlOrId || "").trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.hostname.toLowerCase() === "youtu.be") {
      const seg = u.pathname.replace(/^\/+/, "").split("/")[0];
      if (/^[a-zA-Z0-9_-]{11}$/.test(seg)) return seg;
    }
    const mPath = u.pathname.match(/^\/(?:shorts|embed|live)\/([a-zA-Z0-9_-]{11})/);
    if (mPath) return mPath[1];
    const v = u.searchParams.get("v");
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
  } catch (_) {}
  return "";
}

function hasPlayableYtAudioJs(pj) {
  if (pj?.playabilityStatus?.status !== "OK") return false;
  const afs = pj?.streamingData?.adaptiveFormats || [];
  return afs.some((f) => f?.url && (f.itag === 140 || String(f.mimeType || "").startsWith("audio/")));
}

function decodeYtVisitorHeader(vd) {
  if (!isValidYtVisitorData(vd)) return "";
  try {
    return vd.includes("%") ? decodeURIComponent(vd) : vd;
  } catch {
    return vd;
  }
}

async function fetchYtPlayerResponse(videoId, timeoutMs = 8000) {
  let lastResp = null;
  let lastErr = null;
  let visitorData = await ensureYtVisitorData(Math.min(4500, timeoutMs));

  const tryClient = async (ua, clientObj, vd) => {
    const cleanHdrVd = decodeYtVisitorHeader(vd);
    const pj = await postInnerTube(
      "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
      {
        videoId,
        context: { client: { ...clientObj, ...(isValidYtVisitorData(vd) ? { visitorData: vd } : {}) } },
        contentCheckOk: true,
        racyCheckOk: true
      },
      {
        "User-Agent": ua,
        ...(cleanHdrVd ? { "X-Goog-Visitor-Id": cleanHdrVd } : {})
      },
      timeoutMs
    );
    const rVd = pj?.responseContext?.visitorData || "";
    if (isValidYtVisitorData(rVd) && !isValidYtVisitorData(cachedYtVisitorData)) {
      cachedYtVisitorData = rVd;
      cachedYtVisitorAtMs = Date.now();
    }
    return pj;
  };

  const visionClient = {
    clientName: "VISIONOS",
    clientVersion: "0.1",
    deviceMake: "Apple",
    deviceModel: "RealityDevice14,1",
    osName: "VisionOS",
    osVersion: "1.3.21O771",
    hl: "ru",
    gl: "US"
  };

  // 1. VISIONOS + clean visitorData (uncapped full-track M4A AAC without poToken 1MB limit)
  try {
    const pj = await tryClient(VISIONOS_UA, visionClient, visitorData);
    if (hasPlayableYtAudioJs(pj)) return pj;
    lastResp = pj;
  } catch (e) {
    lastErr = e;
  }

  // 2. Refresh visitorData once if stale and retry VISIONOS
  try {
    cachedYtVisitorData = "";
    visitorData = await ensureYtVisitorData(Math.min(4500, timeoutMs));
    if (isValidYtVisitorData(visitorData)) {
      const pj = await tryClient(VISIONOS_UA, visionClient, visitorData);
      if (hasPlayableYtAudioJs(pj)) return pj;
      lastResp = pj;
    }
  } catch (e) {
    lastErr = e;
  }

  // 3. ANDROID_VR fallback (also uncapped full-track stream)
  try {
    const pj = await tryClient(
      ANDROID_VR_YT_UA,
      {
        clientName: "ANDROID_VR",
        clientVersion: "1.60.19",
        deviceMake: "Oculus",
        deviceModel: "Quest 3",
        androidSdkVersion: 32,
        osName: "Android",
        osVersion: "12L",
        hl: "ru",
        gl: "US"
      },
      visitorData
    );
    if (hasPlayableYtAudioJs(pj)) return pj;
    lastResp = pj;
  } catch (e) {
    lastErr = e;
  }

  if (lastResp) return lastResp;
  throw lastErr || new Error("Сервер YouTube Music не ответил");
}

function extractYouTubeListId(rawUrl) {
  if (!rawUrl) return "";
  try {
    const u = new URL(rawUrl.trim());
    if (u.pathname.startsWith("/browse/")) {
      const seg = u.pathname.slice("/browse/".length).split(/[/?#]/)[0];
      if (seg.startsWith("MPREb_") || seg.startsWith("VL")) return seg;
    }
    const listVal = u.searchParams.get("list") || "";
    if (/^[a-zA-Z0-9_-]{4,120}$/.test(listVal)) return listVal;
  } catch {}
  return "";
}

function joinedRunsText(textObj) {
  if (!textObj) return "";
  if (textObj.simpleText) return String(textObj.simpleText).trim();
  if (Array.isArray(textObj.runs)) {
    return textObj.runs.map((r) => r?.text || "").join("").trim();
  }
  return "";
}

const ytPlCacheJs = new Map();

function walkYtPlaylistNodesJs(node, outItems, seenVids, contTokens, headerMeta) {
  if (!node || outItems.length >= 5000) return;
  if (Array.isArray(node)) {
    for (const child of node) {
      walkYtPlaylistNodesJs(child, outItems, seenVids, contTokens, headerMeta);
      if (outItems.length >= 5000) break;
    }
    return;
  }
  if (typeof node !== "object") return;

  if (!headerMeta.title || !headerMeta.totalCount) {
    const mHdr = node.musicResponsiveHeaderRenderer || node.musicDetailHeaderRenderer;
    if (mHdr) {
      const t = joinedRunsText(mHdr.title);
      if (t && !headerMeta.title) headerMeta.title = t;
      const sub = joinedRunsText(mHdr.straplineTextOne) || joinedRunsText(mHdr.subtitle);
      if (sub && !headerMeta.author) headerMeta.author = sub;
      const sec = joinedRunsText(mHdr.secondSubtitle);
      const cntM = sec.match(/([\d\s,\u00A0]+)\s*(?:трек|пес|композиц|видео|track|song|item)/i);
      if (cntM && !headerMeta.totalCount) {
        const n = parseInt(cntM[1].replace(/\D/g, ""), 10);
        if (n > 0) headerMeta.totalCount = n;
      }
    }
    if (node.playlistMetadataRenderer?.title && !headerMeta.title) {
      headerMeta.title = String(node.playlistMetadataRenderer.title).trim();
    }
  }

  if (node.musicResponsiveListItemRenderer) {
    const parsed = parseYtMusicShelfItem(node.musicResponsiveListItemRenderer);
    if (parsed && parsed.trackAuth && !seenVids.has(parsed.trackAuth)) {
      seenVids.add(parsed.trackAuth);
      if (!parsed.duration && Array.isArray(node.musicResponsiveListItemRenderer.fixedColumns)) {
        for (const fc of node.musicResponsiveListItemRenderer.fixedColumns) {
          const ft = fc?.musicResponsiveListItemFixedColumnRenderer?.text;
          const d = parseDurationMs(joinedRunsText(ft));
          if (d > 0) {
            parsed.duration = d;
            parsed.sizeBytes = Math.round((d * 16400) / 1000);
            break;
          }
        }
      }
      if (!headerMeta.cover && parsed.artUrl) headerMeta.cover = parsed.artUrl;
      outItems.push(parsed);
    }
    return;
  }

  if (node.playlistVideoRenderer) {
    const pv = node.playlistVideoRenderer;
    const vid = pv.videoId || "";
    const title = joinedRunsText(pv.title);
    if (
      pv.isPlayable !== false &&
      vid.length === 11 &&
      title &&
      title !== "[Deleted video]" &&
      title !== "[Private video]" &&
      !seenVids.has(vid)
    ) {
      seenVids.add(vid);
      const durMs =
        (Number(pv.lengthSeconds) || 0) * 1000 ||
        parseDurationMs(joinedRunsText(pv.lengthText));
      const thumbs = pv?.thumbnail?.thumbnails || [];
      const thumbUrl = thumbs.length
        ? upgradeYtThumb(thumbs[thumbs.length - 1].url)
        : `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
      if (!headerMeta.cover) headerMeta.cover = thumbUrl;
      const watchUrl = `https://music.youtube.com/watch?v=${vid}`;
      outItems.push({
        id: `ytm_${vid}`,
        platformId: "ytmusic",
        platformName: "YT Music",
        worksWithoutVpn: false,
        trustedPlatform: true,
        title,
        artist: cleanYtArtist(joinedRunsText(pv.shortBylineText)),
        album: headerMeta.title || "YouTube Music",
        duration: durMs,
        sizeBytes: durMs > 0 ? Math.round((durMs * 16400) / 1000) : 0,
        qualityLabel: "M4A AAC",
        artUrl: thumbUrl,
        permalinkUrl: watchUrl,
        transcodingUrl: watchUrl,
        transcodingProto: "ytmusic",
        transcodingMime: "audio/mp4",
        trackAuth: vid
      });
    }
    return;
  }

  if (node.continuationCommand?.token && !contTokens.includes(node.continuationCommand.token)) {
    contTokens.push(node.continuationCommand.token);
  }
  if (node.nextContinuationData?.continuation && !contTokens.includes(node.nextContinuationData.continuation)) {
    contTokens.push(node.nextContinuationData.continuation);
  }

  for (const k of Object.keys(node)) {
    walkYtPlaylistNodesJs(node[k], outItems, seenVids, contTokens, headerMeta);
    if (outItems.length >= 5000) break;
  }
}

async function resolveYouTubeUrlCollection(ytUrl, offset = 0, limit = 100) {
  const videoId = extractYouTubeVideoId(ytUrl);
  const listId = extractYouTubeListId(ytUrl);
  const isPlPath = ytUrl.includes("/playlist") || ytUrl.includes("/browse/");
  const isRealList =
    !!listId &&
    (listId.startsWith("PL") ||
      listId.startsWith("OLAK5uy_") ||
      listId.startsWith("RDCLAK5uy_") ||
      listId.startsWith("VL") ||
      listId.startsWith("MPREb_") ||
      listId.startsWith("UU") ||
      listId.startsWith("FL") ||
      !videoId);

  if ((isPlPath || isRealList) && listId) {
    const safeOff = Math.max(0, Number(offset) || 0);
    const safeLim = Math.max(1, Math.min(Number(limit) || 100, 200));
    const needUntil = safeOff + safeLim;
    let visitorData = isValidYtVisitorData(cachedYtVisitorData) ? cachedYtVisitorData : "";
    const browseId = listId.startsWith("VL") || listId.startsWith("MPREb_") ? listId : `VL${listId}`;

    let st = safeOff > 0 ? ytPlCacheJs.get(browseId) : null;
    if (!st) {
      st = {
        collected: [],
        seenVids: new Set(),
        contTokens: [],
        headerMeta: { title: "", author: "", cover: "", totalCount: 0 },
        useWeb: false,
        visitorData: ""
      };
      try {
        const ctx = { client: { clientName: "WEB_REMIX", clientVersion: "1.20260101.01.00", hl: "ru", gl: "US" } };
        const raw = await postJsonSafe(
          "https://music.youtube.com/youtubei/v1/browse?prettyPrint=false",
          { context: ctx, browseId },
          { Origin: "https://music.youtube.com" },
          9000
        );
        const rVd = raw?.responseContext?.visitorData || "";
        if (isValidYtVisitorData(rVd)) {
          visitorData = rVd;
          cachedYtVisitorData = rVd;
          cachedYtVisitorAtMs = Date.now();
        }
        st.visitorData = visitorData;
        walkYtPlaylistNodesJs(raw, st.collected, st.seenVids, st.contTokens, st.headerMeta);
      } catch {}

      if (st.collected.length === 0 && !browseId.startsWith("MPREb_")) {
        st.useWeb = true;
        st.contTokens = [];
        const ctx = { client: { clientName: "WEB", clientVersion: "2.20260101.00.00", hl: "ru", gl: "US" } };
        const raw = await postJsonSafe(
          "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false",
          { context: ctx, browseId },
          { Origin: "https://www.youtube.com" },
          9000
        );
        const rVd = raw?.responseContext?.visitorData || "";
        if (isValidYtVisitorData(rVd)) {
          visitorData = rVd;
          cachedYtVisitorData = rVd;
          cachedYtVisitorAtMs = Date.now();
        }
        st.visitorData = visitorData;
        walkYtPlaylistNodesJs(raw, st.collected, st.seenVids, st.contTokens, st.headerMeta);
      }
      ytPlCacheJs.set(browseId, st);
    } else if (st.visitorData) {
      visitorData = st.visitorData;
    }

    let pages = 0;
    while (st.contTokens.length > 0 && st.collected.length < needUntil && pages < 8) {
      const tok = st.contTokens.shift();
      pages++;
      try {
        const vd = isValidYtVisitorData(visitorData) ? visitorData : undefined;
        const ctx = st.useWeb
          ? { client: { clientName: "WEB", clientVersion: "2.20260101.00.00", hl: "ru", gl: "US", ...(vd ? { visitorData: vd } : {}) } }
          : { client: { clientName: "WEB_REMIX", clientVersion: "1.20260101.01.00", hl: "ru", gl: "US", ...(vd ? { visitorData: vd } : {}) } };
        const hostOrigin = st.useWeb ? "https://www.youtube.com" : "https://music.youtube.com";
        const cRaw = await postJsonSafe(
          `${hostOrigin}/youtubei/v1/browse?prettyPrint=false&ctoken=${encodeURIComponent(tok)}&continuation=${encodeURIComponent(tok)}`,
          { context: ctx, continuation: tok },
          { Origin: hostOrigin, ...(vd ? { "X-Goog-Visitor-Id": vd } : {}) },
          9000
        );
        walkYtPlaylistNodesJs(cRaw, st.collected, st.seenVids, st.contTokens, st.headerMeta);
      } catch {
        break;
      }
    }

    if (!st.collected.length) {
      throw new Error("Плейлист YouTube пуст или скрыт настройками приватности");
    }
    const plTitle = st.headerMeta.title || "YouTube Music Playlist";
    for (const it of st.collected) {
      if (it.album === "YouTube Music") it.album = plTitle;
    }
    const sliced = st.collected.slice(safeOff, needUntil);
    const hasMore = st.collected.length > needUntil || st.contTokens.length > 0;
    const totalCount = Math.max(st.headerMeta.totalCount || 0, st.collected.length + (st.contTokens.length > 0 ? 1 : 0));
    return {
      isCollection: true,
      collectionType: listId.startsWith("OLAK5uy_") || listId.startsWith("MPREb_") ? "album" : "playlist",
      collectionTitle: plTitle,
      collectionAuthor: st.headerMeta.author || "YouTube Music",
      collectionArtUrl: st.headerMeta.cover || "",
      pageOffset: safeOff,
      totalTrackCount: totalCount,
      hasMore,
      nextOffset: safeOff + sliced.length,
      items: sliced
    };
  }

  const single = await resolveYouTubeSingleTrackItems(ytUrl);
  return { isCollection: false, collectionType: "single", items: single };
}

async function resolveYouTubeUrlItems(ytUrl) {
  return (await resolveYouTubeUrlCollection(ytUrl)).items;
}

async function resolveYouTubeSingleTrackItems(ytUrl) {
  const videoId = extractYouTubeVideoId(ytUrl);
  if (!videoId) throw new Error("В ссылке YouTube Music не найден ID трека (v=...) или плейлиста (list=...)");
  const pj = await fetchYtPlayerResponse(videoId, 9000);
  if (pj?.playabilityStatus?.status !== "OK") {
    throw new Error(`YouTube Music: ${pj?.playabilityStatus?.reason || "трек недоступен"}`);
  }
  const vd = pj.videoDetails || {};
  const durMs = (Number(vd.lengthSeconds) || 0) * 1000;
  const thumbs = vd?.thumbnail?.thumbnails || [];
  const thumbUrl = thumbs.length
    ? upgradeYtThumb(thumbs[thumbs.length - 1].url)
    : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  const af140 = (pj?.streamingData?.adaptiveFormats || []).find((f) => f.itag === 140);
  const contentLen = Number(af140?.contentLength) || 0;
  const watchUrl = `https://music.youtube.com/watch?v=${videoId}`;
  return [{
    id: `ytm_${videoId}`,
    platformId: "ytmusic",
    platformName: "YT Music",
    worksWithoutVpn: false,
    trustedPlatform: true,
    title: vd.title || "YouTube Music Track",
    artist: cleanYtArtist(vd.author),
    album: "YouTube Music",
    duration: durMs,
    sizeBytes: contentLen || Math.round((durMs * 16400) / 1000),
    playbackCount: Number(vd.viewCount) || 0,
    likesCount: 0,
    qualityLabel: "M4A AAC",
    artUrl: thumbUrl,
    permalinkUrl: watchUrl,
    transcodingUrl: watchUrl,
    transcodingProto: "ytmusic",
    transcodingMime: "audio/mp4",
    trackAuth: videoId
  }];
}

function sanitizeYtReasonJs(raw) {
  const s = String(raw || "").trim();
  if (!s) return "аудиопоток недоступен через текущее соединение";
  const low = s.toLowerCase();
  if (low.includes("войдите в аккаунт") || low.includes("sign in") || low.includes("не бот") || low.includes("not a bot") || low.includes("login")) {
    return "прямой поток YouTube ограничен для текущего IP-соединения";
  }
  return s;
}

async function resolveYtMusicMedia(transcodingUrl, trackAuth) {
  const videoId = extractYouTubeVideoId(trackAuth || transcodingUrl) || extractYouTubeVideoId(transcodingUrl);
  if (!videoId) throw new Error("Некорректный ID трека YouTube Music");
  const pj = await fetchYtPlayerResponse(videoId, 9000);
  const afs = pj?.streamingData?.adaptiveFormats || [];
  const chosen =
    afs.find((f) => f.itag === 140 && f.url) ||
    afs.find((f) => String(f.mimeType || "").startsWith("audio/mp4") && f.url) ||
    afs.find((f) => String(f.mimeType || "").startsWith("audio/") && f.url);
  if (!chosen) {
    throw new Error(`YouTube Music: ${sanitizeYtReasonJs(pj?.playabilityStatus?.reason)}`);
  }
  const totalBytes = Number(chosen.contentLength) || 0;
  if (!totalBytes) {
    return { isHls: false, isRawByteSlices: false, directUrl: chosen.url, referer: null, initMapUrl: null, segmentUrls: [], totalBytes: 0 };
  }
  const sliceSize = 512 * 1024;
  const segmentUrls = [];
  for (let pos = 0; pos < totalBytes; pos += sliceSize) {
    const end = Math.min(totalBytes - 1, pos + sliceSize - 1);
    segmentUrls.push(`${chosen.url}&range=${pos}-${end}`);
  }
  return { isHls: true, isRawByteSlices: true, directUrl: chosen.url, referer: null, initMapUrl: null, segmentUrls, totalBytes };
}

let previewYmOAuthToken = "";
const ymPreviewBridgeCache = new Map();

function normalizeYmToken(raw) {
  if (!raw || typeof raw !== "string") return "";
  let s = raw.trim();
  const fragM = s.match(/access_token=([^&\s"']+)/i);
  if (fragM) s = fragM[1].trim();
  s = s.replace(/^(OAuth|Bearer)\s+/i, "").replace(/\s+/g, "");
  return s;
}

async function requestYmApi(pathAndQuery, postForm = null) {
  const url = `https://api.music.yandex.net${pathAndQuery.startsWith("/") ? pathAndQuery : "/" + pathAndQuery}`;
  const headers = {
    "User-Agent": "YandexMusicAndroid/24023621",
    "X-Yandex-Music-Client": "YandexMusicAndroid/24023621",
    Accept: "application/json",
    "Accept-Language": "ru",
    ...(previewYmOAuthToken ? { Authorization: `OAuth ${previewYmOAuthToken}` } : {}),
    ...(postForm ? { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" } : {})
  };
  const buf = await new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request(
      {
        hostname: u.hostname,
        port: 443,
        path: u.pathname + u.search,
        method: postForm ? "POST" : "GET",
        headers,
        timeout: 9000
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve(Buffer.concat(chunks)));
      }
    );
    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy(new Error("Таймаут Яндекс Музыки"));
    });
    if (postForm) req.write(postForm);
    req.end();
  });
  const json = JSON.parse(buf.toString("utf8"));
  if (json.error) {
    const ename = String(json.error.name || "");
    if (/legal|region/i.test(ename)) {
      throw new Error("Яндекс Музыка недоступна с зарубежного IP сервера превью без российского подключения или OAuth-токена (на Android-устройстве в РФ работает напрямую)");
    }
    throw new Error(`Яндекс Музыка: ${json.error.message || ename}`);
  }
  return json;
}

function buildYmCoverUrl(coverUri, size = "600x600") {
  if (!coverUri) return "";
  const u = String(coverUri).trim().replace("%%", size);
  if (u.startsWith("//")) return `https:${u}`;
  if (u.startsWith("http://")) return `https://${u.slice(7)}`;
  return u.startsWith("https://") ? u : `https://${u}`;
}

function convertYmTrackJs(tr, fallbackAlbum = "", fallbackCover = "") {
  if (!tr || !tr.id || !tr.title) return null;
  const tid = String(tr.id);
  let title = String(tr.title).trim();
  if (tr.version && !title.toLowerCase().includes(String(tr.version).toLowerCase())) {
    title += ` (${tr.version})`;
  }
  const artist = Array.isArray(tr.artists) && tr.artists.length
    ? tr.artists.map((a) => a?.name).filter(Boolean).join(", ")
    : "Яндекс Музыка";
  const alb = Array.isArray(tr.albums) && tr.albums[0] ? tr.albums[0] : null;
  const albumTitle = alb?.title || fallbackAlbum || "Яндекс Музыка";
  const albumId = alb?.id || 0;
  const artUrl = buildYmCoverUrl(tr.coverUri || tr.ogImage || alb?.coverUri || "", "600x600") || fallbackCover;
  const durMs = Number(tr.durationMs) || 0;
  const permalink = albumId ? `https://music.yandex.ru/album/${albumId}/track/${tid}` : `https://music.yandex.ru/track/${tid}`;
  return {
    id: `ym_${tid}`,
    platformId: "yandex",
    platformName: "Яндекс Музыка",
    worksWithoutVpn: true,
    trustedPlatform: true,
    title,
    artist,
    album: albumTitle,
    duration: durMs,
    sizeBytes: Number(tr.fileSize) || Math.round((durMs * 28000) / 1000),
    qualityLabel: previewYmOAuthToken ? "MP3 320 / Мост" : "Умный мост",
    artUrl,
    permalinkUrl: permalink,
    transcodingUrl: `https://music.yandex.ru/track/${tid}`,
    transcodingProto: "yandex_hybrid",
    transcodingMime: "audio/mpeg",
    trackAuth: JSON.stringify({ trackId: tid, albumId, title, artist, durationMs: durMs })
  };
}

const ymPlCacheJs = new Map();

async function resolveYandexUrlCollectionJs(ymUrl, offset = 0, limit = 100) {
  const safeOff = Math.max(0, Number(offset) || 0);
  const safeLim = Math.max(1, Math.min(Number(limit) || 100, 200));
  const u = new URL(ymUrl);
  const combinedPath = u.pathname + (u.hash ? `/${u.hash.slice(1)}` : "");
  const trM = combinedPath.match(/(?:\/album\/(\d+))?\/track\/(\d+)/) || combinedPath.match(/(?:iframe\/|#)track\/(\d+)/);
  if (trM) {
    const tid = trM[2] || trM[1];
    const resp = await requestYmApi(`/tracks/${tid}`);
    const tr = Array.isArray(resp.result) ? resp.result[0] : resp.result;
    const item = convertYmTrackJs(tr);
    if (!item) throw new Error("Трек Яндекс Музыки не найден");
    return { isCollection: false, collectionType: "single", yandexMode: previewYmOAuthToken ? "plus_hybrid" : "smart_bridge", items: [item] };
  }
  const uuidM = combinedPath.match(/\/playlists\/([a-zA-Z0-9._-]+)/);
  const userPlM = combinedPath.match(/(?:\/users\/([^/?#]+)\/playlists\/|(?:\biframe\/|#)playlist\/([^/?#]+)\/)([a-zA-Z0-9_-]+)/);
  if (uuidM || userPlM) {
    const apiPath = uuidM
      ? `/playlist/${encodeURIComponent(uuidM[1])}`
      : `/users/${encodeURIComponent(userPlM[1] || userPlM[2])}/playlists/${encodeURIComponent(userPlM[3])}`;
    let pl = safeOff > 0 ? ymPlCacheJs.get(apiPath) : null;
    if (!pl) {
      const resp = await requestYmApi(apiPath);
      pl = resp.result;
      if (pl) ymPlCacheJs.set(apiPath, pl);
    }
    if (!pl) throw new Error("Плейлист Яндекс Музыки не найден или закрыт");
    const plTitle = pl.title || "Плейлист Яндекс Музыки";
    const plCover = buildYmCoverUrl(pl.cover?.uri || pl.cover?.itemsUri?.[0] || pl.ogImage || "");
    const allRaw = Array.isArray(pl.tracks) ? pl.tracks : [];
    const totalAll = Math.max(allRaw.length, Number(pl.trackCount) || 0);
    const rawTracks = allRaw.slice(safeOff, safeOff + safeLim);
    const byId = new Map();
    const missing = [];
    const order = [];
    for (const slot of rawTracks) {
      const inner = slot?.track;
      const tid = String(inner?.id || slot?.id || "");
      if (!tid) continue;
      order.push(tid);
      if (inner?.title) byId.set(tid, inner);
      else missing.push(slot?.albumId ? `${tid}:${slot.albumId}` : tid);
    }
    for (let i = 0; i < missing.length; i += 75) {
      const chunk = missing.slice(i, i + 75);
      const bResp = await requestYmApi("/tracks", `track-ids=${encodeURIComponent(chunk.join(","))}`).catch(() => null);
      for (const bTr of bResp?.result || []) {
        if (bTr?.id) byId.set(String(bTr.id), bTr);
      }
    }
    const items = order.map((id) => convertYmTrackJs(byId.get(id), plTitle, plCover)).filter(Boolean);
    if (!items.length && safeOff === 0) throw new Error("В плейлисте Яндекс Музыки нет доступных треков");
    return {
      isCollection: true,
      collectionType: "playlist",
      collectionTitle: plTitle,
      collectionAuthor: pl.owner?.name || pl.owner?.login || "Яндекс Музыка",
      collectionArtUrl: plCover || items[0]?.artUrl || "",
      yandexMode: previewYmOAuthToken ? "plus_hybrid" : "smart_bridge",
      pageOffset: safeOff,
      totalTrackCount: totalAll,
      hasMore: safeOff + rawTracks.length < allRaw.length,
      nextOffset: safeOff + rawTracks.length,
      items
    };
  }
  const albM = combinedPath.match(/(?:^|\/|#)album\/(\d+)/);
  if (albM) {
    const albPath = `/albums/${albM[1]}/with-tracks`;
    let alb = safeOff > 0 ? ymPlCacheJs.get(albPath) : null;
    if (!alb) {
      const resp = await requestYmApi(albPath);
      alb = resp.result;
      if (alb) ymPlCacheJs.set(albPath, alb);
    }
    const albTitle = alb?.title || "Альбом Яндекс Музыки";
    const albCover = buildYmCoverUrl(alb?.coverUri || "");
    const flatAll = (alb?.volumes || []).flat();
    const items = flatAll.slice(safeOff, safeOff + safeLim).map((t) => convertYmTrackJs(t, albTitle, albCover)).filter(Boolean);
    if (!items.length && safeOff === 0) throw new Error("В альбоме Яндекс Музыки нет доступных треков");
    return {
      isCollection: flatAll.length > 1,
      collectionType: "album",
      collectionTitle: albTitle,
      collectionAuthor: (alb?.artists || []).map((a) => a?.name).filter(Boolean).join(", ") || "Яндекс Музыка",
      collectionArtUrl: albCover,
      yandexMode: previewYmOAuthToken ? "plus_hybrid" : "smart_bridge",
      pageOffset: safeOff,
      totalTrackCount: flatAll.length,
      hasMore: safeOff + safeLim < flatAll.length,
      nextOffset: Math.min(flatAll.length, safeOff + safeLim),
      items
    };
  }
  throw new Error("Нераспознанный формат ссылки Яндекс Музыки");
}

async function resolveYandexHybridMediaJs(transcodingUrl, trackAuth) {
  const crypto = require("crypto");
  let meta = {};
  try {
    if (trackAuth && trackAuth.startsWith("{")) meta = JSON.parse(trackAuth);
  } catch {}
  const trackId = meta.trackId || (transcodingUrl.match(/\/track\/(\d+)/) || [])[1] || "";

  if (trackId && previewYmOAuthToken) {
    try {
      const dlResp = await requestYmApi(`/tracks/${encodeURIComponent(trackId)}/download-info`);
      const variants = (dlResp.result || []).filter((v) => v && !v.preview && v.downloadInfoUrl);
      variants.sort((a, b) => (b.bitrateInKbps || 0) + (b.codec === "mp3" ? 1000 : 0) - ((a.bitrateInKbps || 0) + (a.codec === "mp3" ? 1000 : 0)));
      if (variants.length > 0) {
        const best = variants[0];
        const infoUrl = best.downloadInfoUrl.replace(/^http:\/\//i, "https://") + (best.downloadInfoUrl.includes("?") ? "&" : "?") + "format=json";
        const locJson = JSON.parse((await fetchBufferSafe(infoUrl, 64 * 1024, {}, 8000)).toString("utf8"));
        if (locJson.host && locJson.path && locJson.ts && locJson.s) {
          const sign = crypto.createHash("md5").update("XGRlBW9FXlekgbPrRHuSiA" + locJson.path.slice(1) + locJson.s).digest("hex");
          return {
            isHls: false,
            directUrl: `https://${locJson.host}/get-mp3/${sign}/${locJson.ts}${locJson.path}`,
            referer: "https://music.yandex.ru/",
            initMapUrl: null,
            segmentUrls: []
          };
        }
      }
    } catch {}
  }

  const q = `${meta.artist || ""} ${meta.title || ""}`.trim();
  if (!q) throw new Error("Не удалось определить название трека Яндекс Музыки");
  return resolveSmartBridgeMediaJs("ym|" + q, q, String(meta.artist || ""), String(meta.title || ""), Number(meta.durationMs) || 0);
}

async function resolveSmartBridgeMediaJs(cacheKey, q, cleanArtist, cleanTitle, targetDur) {
  const cached = ymPreviewBridgeCache.get(cacheKey);
  if (cached) {
    try {
      return await resolveTranscodingMedia(cached.transcodingUrl, cached.trackAuth, cached.transcodingProto);
    } catch {
      ymPreviewBridgeCache.delete(cacheKey);
    }
  }
  const parts = await Promise.all([
    queryYouTubeMusic(q).catch(() => []),
    queryHitmotop(q, false).catch(() => []),
    querySoundCloud(q).catch(() => []),
    queryArchiveOrg(q).catch(() => []),
    queryBandcamp(q).catch(() => [])
  ]);
  let all = parts.flat().map((r) => r.item || r).filter(Boolean);
  if (!all.length) {
    const simpler = `${cleanArtist.split(",")[0].trim()} ${cleanTitle.replace(/\([^)]*\)|\[[^\]]*\]/g, "").replace(/\s*-\s*(?:\d{4}\s*)?remaster(?:ed)?.*$/i, "").trim()}`.trim();
    if (simpler && simpler !== q) {
      const fb = await Promise.all([
        queryYouTubeMusic(simpler).catch(() => []),
        queryHitmotop(simpler, false).catch(() => []),
        querySoundCloud(simpler).catch(() => []),
        queryArchiveOrg(simpler).catch(() => [])
      ]);
      all = fb.flat().map((r) => r.item || r).filter(Boolean);
    }
  }
  const scored = [];
  for (let i = 0; i < all.length; i++) {
    const c = all[i];
    if (targetDur > 48000 && c.duration > 0 && c.duration < 36000) continue;
    let sc = scoreTrack(c, q, i);
    if (targetDur > 15000 && c.duration > 15000) {
      const diff = Math.abs(c.duration - targetDur);
      if (diff <= 5000) sc += 30;
      else if (diff <= 15000) sc += 16;
      else if (diff > 60000) sc -= 35;
    }
    scored.push({ c, sc });
  }
  scored.sort((a, b) => b.sc - a.sc);
  let lastErr = null;
  for (let idx = 0; idx < Math.min(6, scored.length); idx++) {
    const cand = scored[idx].c;
    try {
      const media = await resolveTranscodingMedia(cand.transcodingUrl, cand.trackAuth, cand.transcodingProto);
      ymPreviewBridgeCache.set(cacheKey, cand);
      return media;
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(`Не удалось подобрать аудиопоток для «${q}»${lastErr ? " (" + lastErr.message + ")" : ""}`);
}

function upgradeSpotifyCoverJs(url) {
  if (!url) return "";
  return String(url)
    .replace("ab67616d00001e02", "ab67616d0000b273")
    .replace("ab67616d00004851", "ab67616d0000b273");
}

function extractBestSpotifyCoverJs(entity) {
  let bestUrl = "";
  let bestW = -1;
  const imgs = entity?.visualIdentity?.image || entity?.coverArt?.sources || [];
  for (const im of imgs) {
    const u = im?.url || "";
    const w = Math.max(im?.maxWidth || 0, im?.width || 0);
    if (u && w >= bestW) {
      bestW = w;
      bestUrl = u;
    }
  }
  return upgradeSpotifyCoverJs(bestUrl);
}

function buildSpotifyTrackItemJs(tid, title, artist, albumTitle, durMs, artUrl, previewUrl) {
  const cleanTitle = String(title || "").replace(/\u00A0/g, " ").trim();
  const cleanArtist = String(artist || "Spotify").replace(/\u00A0/g, " ").trim() || "Spotify";
  if (!cleanTitle) return null;
  const cleanId = tid || Buffer.from(`${cleanArtist}|${cleanTitle}`).toString("hex").slice(0, 14);
  const permalink = `https://open.spotify.com/track/${cleanId}`;
  return {
    id: `sp_${cleanId}`,
    platformId: "spotify",
    platformName: "Spotify",
    worksWithoutVpn: false,
    trustedPlatform: true,
    title: cleanTitle,
    artist: cleanArtist,
    album: albumTitle || "Spotify",
    duration: Number(durMs) || 0,
    sizeBytes: durMs > 0 ? Math.round((durMs * 28000) / 1000) : 0,
    qualityLabel: "Умный мост",
    artUrl: artUrl || "",
    permalinkUrl: permalink,
    transcodingUrl: permalink,
    transcodingProto: "spotify_bridge",
    transcodingMime: "audio/mpeg",
    trackAuth: JSON.stringify({ trackId: cleanId, title: cleanTitle, artist: cleanArtist, durationMs: Number(durMs) || 0, previewUrl: previewUrl || "" })
  };
}

const SP_BASE62_JS = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
let cachedSpAnonTokJs = "";
let cachedSpAnonExpMsJs = 0;
const scPlCacheJs = new Map();

function spBase62ToHex32Js(b62) {
  if (!b62) return "";
  let val = 0n;
  for (let i = 0; i < b62.length; i++) {
    const idx = SP_BASE62_JS.indexOf(b62[i]);
    if (idx < 0) return "";
    val = val * 62n + BigInt(idx);
  }
  return val.toString(16).padStart(32, "0").slice(-32);
}

function spHex32ToBase62Js(hex32) {
  if (!hex32) return "";
  let val;
  try {
    val = BigInt("0x" + String(hex32).trim());
  } catch {
    return "";
  }
  const chars = new Array(22);
  for (let i = 21; i >= 0; i--) {
    chars[i] = SP_BASE62_JS[Number(val % 62n)];
    val /= 62n;
  }
  return chars.join("");
}

async function fetchSpclientJsonJs(pathAndQuery, bearerToken) {
  const bases = ["https://spclient.wg.spotify.com", "https://gew4-spclient.spotify.com"];
  let lastErr = null;
  for (const base of bases) {
    try {
      const buf = await fetchBufferSafe(
        `${base}${pathAndQuery.startsWith("/") ? pathAndQuery : "/" + pathAndQuery}`,
        4 * 1024 * 1024,
        {
          Authorization: `Bearer ${bearerToken}`,
          Accept: "application/json",
          Origin: "https://open.spotify.com",
          Referer: "https://open.spotify.com/"
        },
        10000
      );
      return JSON.parse(buf.toString("utf8"));
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("Spotify spclient error");
}

async function fetchSpTrackMetaBatchJs(trackIds, fallbackAlbum, bearerToken) {
  const results = new Array(trackIds.length).fill(null);
  let cursor = 0;
  const workerCount = Math.min(10, trackIds.length);
  const workers = Array.from({ length: workerCount }, async () => {
    while (cursor < trackIds.length) {
      const idx = cursor++;
      const tid = trackIds[idx];
      try {
        const hex32 = spBase62ToHex32Js(tid);
        if (!hex32) continue;
        const mj = await fetchSpclientJsonJs(`/metadata/4/track/${hex32}?market=from_token`, bearerToken);
        const title = String(mj?.name || "").replace(/\u00A0/g, " ").trim();
        if (!title) continue;
        const artist = (mj?.artist || []).map((a) => a?.name).filter(Boolean).join(", ") || "Spotify";
        const albName = mj?.album?.name || fallbackAlbum || "Spotify";
        let coverUrl = "";
        const imgs = mj?.album?.cover_group?.image || [];
        let bestW = -1;
        for (const im of imgs) {
          if (im?.file_id && (im?.width || 0) >= bestW) {
            bestW = im.width || 0;
            coverUrl = upgradeSpotifyCoverJs(`https://i.scdn.co/image/${im.file_id}`);
          }
        }
        results[idx] = buildSpotifyTrackItemJs(tid, title, artist, albName, Number(mj?.duration) || 0, coverUrl, "");
      } catch {}
    }
  });
  await Promise.all(workers);
  return results.filter(Boolean);
}

async function fetchSpotifyEmbedStateJs(entityType, entityId) {
  const embedHtml = (await fetchBufferSafe(`https://open.spotify.com/embed/${entityType}/${entityId}`, 2 * 1024 * 1024, {
    Referer: "https://open.spotify.com/"
  }, 10000)).toString("utf8");
  const nextM = embedHtml.match(/<script[^>]+id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!nextM) throw new Error("Не удалось прочитать метаданные Spotify");
  const root = JSON.parse(nextM[1]);
  const sess = root?.props?.pageProps?.state?.settings?.session;
  if (sess?.accessToken) {
    cachedSpAnonTokJs = sess.accessToken;
    cachedSpAnonExpMsJs = Number(sess.accessTokenExpirationTimestampMs) || Date.now() + 25 * 60000;
  }
  const entity = root?.props?.pageProps?.state?.data?.entity;
  if (!entity) throw new Error("Объект Spotify не найден или является приватным");
  return entity;
}

async function ensureSpAnonTokenJs(entityType, entityId, force = false) {
  if (!force && cachedSpAnonTokJs && cachedSpAnonExpMsJs - Date.now() > 60000) {
    return cachedSpAnonTokJs;
  }
  await fetchSpotifyEmbedStateJs(entityType, entityId);
  if (!cachedSpAnonTokJs) throw new Error("Не удалось получить гостевой токен Spotify");
  return cachedSpAnonTokJs;
}

async function resolveSpotifyUrlCollectionJs(spUrl, offset = 0, limit = 100) {
  const safeOff = Math.max(0, Number(offset) || 0);
  const safeLim = Math.max(1, Math.min(Number(limit) || 100, 200));
  let targetUrl = spUrl;
  const parsed0 = new URL(targetUrl);
  if (parsed0.hostname === "spotify.link" || parsed0.hostname.endsWith(".spotify.link") || parsed0.hostname === "spoti.fi") {
    const { res, finalUrl } = await openSafeHttpsStream(targetUrl);
    res.resume();
    targetUrl = finalUrl;
  }
  const u = new URL(targetUrl);
  const m = u.pathname.match(/\/(?:intl-[a-zA-Z-]+\/)?(?:embed\/)?(track|album|playlist|artist)\/([a-zA-Z0-9]+)/i);
  if (!m) throw new Error("Нераспознанный формат ссылки Spotify (поддерживаются track, album, playlist и artist)");
  const entityType = m[1].toLowerCase();
  const entityId = m[2];

  if (safeOff > 0 && (entityType === "playlist" || entityType === "album")) {
    let tok = await ensureSpAnonTokenJs(entityType, entityId, false);
    let pageItems = [];
    let totalAll = 0;
    if (entityType === "playlist") {
      let spPl;
      try {
        spPl = await fetchSpclientJsonJs(`/playlist/v2/playlist/${entityId}?from=${safeOff}&length=${safeLim}`, tok);
      } catch {
        tok = await ensureSpAnonTokenJs(entityType, entityId, true);
        spPl = await fetchSpclientJsonJs(`/playlist/v2/playlist/${entityId}?from=${safeOff}&length=${safeLim}`, tok);
      }
      totalAll = Number(spPl?.length) || 0;
      const trackIds = (spPl?.contents?.items || [])
        .map((it) => (String(it?.uri || "").match(/spotify:track:([a-zA-Z0-9]+)/) || [])[1])
        .filter(Boolean);
      pageItems = await fetchSpTrackMetaBatchJs(trackIds, "Spotify", tok);
    } else {
      const albHex = spBase62ToHex32Js(entityId);
      const spAlb = await fetchSpclientJsonJs(`/metadata/4/album/${albHex}?market=from_token`, tok);
      const allIds = [];
      for (const d of spAlb?.disc || []) {
        for (const tr of d?.track || []) {
          const b62 = spHex32ToBase62Js(tr?.gid);
          if (b62) allIds.push(b62);
        }
      }
      totalAll = allIds.length;
      pageItems = await fetchSpTrackMetaBatchJs(allIds.slice(safeOff, safeOff + safeLim), spAlb?.name || "Spotify", tok);
    }
    const nextOff = safeOff + pageItems.length;
    return {
      isCollection: true,
      collectionType: entityType === "album" ? "album" : "playlist",
      spotifyMode: "smart_bridge",
      pageOffset: safeOff,
      totalTrackCount: Math.max(totalAll, nextOff),
      hasMore: nextOff < totalAll && pageItems.length > 0,
      nextOffset: nextOff,
      items: pageItems
    };
  }

  const entity = await fetchSpotifyEmbedStateJs(entityType, entityId);
  const coverUrl = extractBestSpotifyCoverJs(entity);

  if (entityType === "track") {
    const tid = entity.id || entityId;
    const title = entity.title || entity.name || "";
    const artist = (entity.artists || []).map((a) => a?.name).filter(Boolean).join(", ") || entity.subtitle || "Spotify";
    const durMs = Number(entity.duration) || 0;
    const prevUrl = entity.audioPreview?.url || "";
    const item = buildSpotifyTrackItemJs(tid, title, artist, "Spotify", durMs, coverUrl, prevUrl);
    if (!item) throw new Error("Трек Spotify не найден");
    return { isCollection: false, collectionType: "single", spotifyMode: "smart_bridge", items: [item] };
  }

  const colTitle = String(entity.name || entity.title || "Spotify").replace(/\u00A0/g, " ").trim();
  const colAuthor = String(entity.subtitle || "Spotify").replace(/\u00A0/g, " ").trim() || "Spotify";
  const items = (entity.trackList || []).slice(0, 200).map((t, idx) => {
    const uriM = String(t?.uri || "").match(/spotify:track:([a-zA-Z0-9]+)/);
    const tid = uriM ? uriM[1] : (t?.uid || String(idx + 1));
    return buildSpotifyTrackItemJs(
      tid,
      t?.title || t?.name || "",
      t?.subtitle || colAuthor,
      entityType === "album" ? colTitle : "Spotify",
      t?.duration || 0,
      coverUrl,
      t?.audioPreview?.url || ""
    );
  }).filter(Boolean);

  if (!items.length) throw new Error("В подборке Spotify нет доступных треков");

  let totalTrackCount = items.length;
  if (items.length >= 100 && cachedSpAnonTokJs) {
    try {
      if (entityType === "playlist") {
        const spHead = await fetchSpclientJsonJs(`/playlist/v2/playlist/${entityId}?from=0&length=1`, cachedSpAnonTokJs);
        totalTrackCount = Math.max(totalTrackCount, Number(spHead?.length) || totalTrackCount);
      } else if (entityType === "album") {
        const albHex = spBase62ToHex32Js(entityId);
        const spAlb = await fetchSpclientJsonJs(`/metadata/4/album/${albHex}?market=from_token`, cachedSpAnonTokJs);
        const cnt = (spAlb?.disc || []).reduce((acc, d) => acc + ((d?.track || []).length), 0);
        totalTrackCount = Math.max(totalTrackCount, cnt);
      }
    } catch {}
  }

  return {
    isCollection: true,
    collectionType: entityType === "album" ? "album" : "playlist",
    collectionTitle: colTitle,
    collectionAuthor: colAuthor,
    collectionArtUrl: coverUrl,
    spotifyMode: "smart_bridge",
    pageOffset: 0,
    totalTrackCount,
    hasMore: totalTrackCount > items.length,
    nextOffset: items.length,
    items
  };
}

async function resolveSpotifyBridgeMediaJs(transcodingUrl, trackAuth) {
  let meta = {};
  try {
    if (trackAuth && trackAuth.startsWith("{")) meta = JSON.parse(trackAuth);
  } catch {}
  if (!meta.title && transcodingUrl) {
    const trM = transcodingUrl.match(/\/track\/([a-zA-Z0-9]+)/);
    if (trM) {
      const col = await resolveSpotifyUrlCollectionJs(`https://open.spotify.com/track/${trM[1]}`);
      if (col.items[0]) {
        meta.title = col.items[0].title;
        meta.artist = col.items[0].artist;
        meta.durationMs = col.items[0].duration;
      }
    }
  }
  const cleanArtist = String(meta.artist || "").replace(/\u00A0/g, " ").trim();
  const cleanTitle = String(meta.title || "").replace(/\u00A0/g, " ").trim();
  const q = `${cleanArtist && cleanArtist !== "Spotify" ? cleanArtist : ""} ${cleanTitle}`.trim();
  if (!q) throw new Error("Не удалось определить название трека Spotify");
  return resolveSmartBridgeMediaJs("sp|" + q, q, cleanArtist, cleanTitle, Number(meta.durationMs) || 0);
}

async function resolveAnyUrlCollection(rawInput, offset = 0, limit = 100) {
  const safeOff = Math.max(0, Number(offset) || 0);
  const safeLim = Math.max(1, Math.min(Number(limit) || 100, 200));
  const cleaned = extractCleanHttpsUrl(rawInput);
  const check = await validateOnlineUrlSafety(cleaned, true);
  if (!check.safe) throw new Error(check.reason || "Недопустимая ссылка");
  const u = check.url;
  if (check.platformId === "yandex") {
    return resolveYandexUrlCollectionJs(u, safeOff, safeLim);
  }
  if (check.platformId === "spotify") {
    return resolveSpotifyUrlCollectionJs(u, safeOff, safeLim);
  }
  if (check.platformId === "bandcamp" && !u.includes("bcbits.com")) {
    const items = await resolveBandcampPageItems(u);
    const isAlb = u.includes("/album/") || items.length > 1;
    return {
      isCollection: isAlb && items.length > 1,
      collectionType: isAlb ? "album" : "single",
      collectionTitle: items[0]?.album || "Bandcamp Album",
      collectionAuthor: items[0]?.artist || "Bandcamp",
      collectionArtUrl: items[0]?.artUrl || "",
      items
    };
  }
  if (check.platformId === "soundcloud") {
    let target = u;
    if (target.startsWith("https://on.soundcloud.com/")) {
      const { res, finalUrl } = await openSafeHttpsStream(target);
      res.resume();
      target = finalUrl;
    }
    let obj = safeOff > 0 ? scPlCacheJs.get(target) : null;
    if (!obj) {
      obj = await fetchScJson(`https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(target)}`, 8000);
      if (obj?.kind === "playlist") scPlCacheJs.set(target, obj);
    }
    if (obj.kind === "track") {
      const t = parseScTrack(obj);
      return { isCollection: false, collectionType: "single", items: t ? [t] : [] };
    }
    if (obj.kind === "playlist" && Array.isArray(obj.tracks)) {
      const allRaw = obj.tracks;
      const totalAll = Math.max(allRaw.length, Number(obj.track_count) || 0);
      const sliced = allRaw.slice(safeOff, safeOff + safeLim);
      const byId = new Map();
      const stubs = [];
      const order = [];
      for (const rt of sliced) {
        if (!rt?.id) continue;
        order.push(rt.id);
        const parsed = parseScTrack(rt);
        if (parsed) byId.set(rt.id, parsed);
        else stubs.push(rt.id);
      }
      for (let s = 0; s < stubs.length; s += 45) {
        const idsCsv = stubs.slice(s, s + 45).join(",");
        const hydrated = await fetchScJson(`https://api-v2.soundcloud.com/tracks?ids=${idsCsv}`, 8000).catch(() => []);
        for (const h of hydrated || []) {
          const p = parseScTrack(h);
          if (h?.id && p) byId.set(h.id, p);
        }
      }
      const plTitle = obj.title || "SoundCloud Playlist";
      const items = order.map((id) => {
        const it = byId.get(id);
        if (it && it.album === "SoundCloud") it.album = plTitle;
        return it;
      }).filter(Boolean);
      const plArt = (obj.artwork_url || obj.user?.avatar_url || "").replace("-large.", "-t500x500.");
      return {
        isCollection: true,
        collectionType: obj.is_album ? "album" : "playlist",
        collectionTitle: plTitle,
        collectionAuthor: obj.user?.username || "SoundCloud",
        collectionArtUrl: plArt || items[0]?.artUrl || "",
        pageOffset: safeOff,
        totalTrackCount: totalAll,
        hasMore: safeOff + sliced.length < allRaw.length,
        nextOffset: safeOff + sliced.length,
        items
      };
    }
    if (obj.kind === "user" && obj.id) {
      const uTracks = await fetchScJson(`https://api-v2.soundcloud.com/users/${obj.id}/tracks?limit=50`, 8000).catch(() => ({}));
      const items = (uTracks?.collection || []).map((t) => parseScTrack(t)).filter(Boolean);
      const uArt = (obj.avatar_url || "").replace("-large.", "-t500x500.");
      return {
        isCollection: items.length > 1,
        collectionType: "playlist",
        collectionTitle: obj.username || "SoundCloud Artist",
        collectionAuthor: obj.username || "SoundCloud",
        collectionArtUrl: uArt || items[0]?.artUrl || "",
        items
      };
    }
    return { isCollection: false, collectionType: "single", items: [] };
  }
  if (check.platformId === "ytmusic") {
    return resolveYouTubeUrlCollection(u, safeOff, safeLim);
  }
  if (check.platformId === "archive" && u.includes("/details/")) {
    const id = u.split("/details/")[1].split(/[/?#]/)[0];
    const ranked = await fetchArchiveItemTracks({ identifier: id, title: id, creator: "Archive.org" }, 0, "", [], false);
    const items = ranked.map((r) => r.item);
    return {
      isCollection: items.length > 1,
      collectionType: "album",
      collectionTitle: items[0]?.album || id,
      collectionAuthor: items[0]?.artist || "Archive.org",
      collectionArtUrl: items[0]?.artUrl || "",
      items
    };
  }
  const parsed = new URL(u);
  const baseName = path.basename(parsed.pathname).replace(/\.[^.]+$/, "").replace(/_/g, " ") || parsed.hostname;
  return {
    isCollection: false,
    collectionType: "single",
    items: [{
      id: `url_${Buffer.from(u).toString("base64url").slice(-16)}`,
      platformId: check.platformId,
      platformName: check.platformName,
      worksWithoutVpn: true,
      trustedPlatform: check.trustedPlatform,
      title: baseName,
      artist: parsed.hostname,
      album: "Прямая загрузка HTTPS",
      duration: 0,
      sizeBytes: 0,
      qualityLabel: "HTTPS Аудио",
      artUrl: "",
      permalinkUrl: u,
      transcodingUrl: u,
      transcodingProto: check.platformId === "hitmotop" ? "hitmo" : "direct",
      transcodingMime: "audio/mpeg",
      trackAuth: `${parsed.origin}/`
    }]
  };
}

async function resolveAnyUrlItems(rawUrl) {
  return (await resolveAnyUrlCollection(rawUrl)).items;
}

async function resolveTranscodingMedia(transcodingUrl, trackAuth, proto) {
  if (!transcodingUrl) throw new Error("Отсутствует адрес потока");
  const p = String(proto || "direct").toLowerCase();
  if (p === "direct") {
    return { isHls: false, directUrl: transcodingUrl, referer: null, initMapUrl: null, segmentUrls: [] };
  }
  if (p === "yandex_hybrid") {
    return resolveYandexHybridMediaJs(transcodingUrl, trackAuth);
  }
  if (p === "spotify_bridge") {
    return resolveSpotifyBridgeMediaJs(transcodingUrl, trackAuth);
  }
  if (p === "ytmusic") {
    return resolveYtMusicMedia(transcodingUrl, trackAuth);
  }
  if (p === "bandcamp_page") {
    const streamUrl = await resolveBandcampStreamUrl(transcodingUrl);
    return { isHls: false, directUrl: streamUrl, referer: "https://bandcamp.com/", initMapUrl: null, segmentUrls: [] };
  }
  if (p === "hitmo") {
    const ref = trackAuth && trackAuth.startsWith("https://") ? trackAuth : "https://rus.hitmotop.com/";
    return { isHls: false, directUrl: transcodingUrl, referer: ref, initMapUrl: null, segmentUrls: [] };
  }

  let u = transcodingUrl;
  if (trackAuth) {
    u += (u.includes("?") ? "&" : "?") + `track_authorization=${encodeURIComponent(trackAuth)}`;
  }
  const info = await fetchScJson(u, 8000);
  const streamUrl = info && info.url;
  if (!streamUrl) throw new Error("SoundCloud не вернул адрес потока");
  if (p === "progressive") {
    return { isHls: false, directUrl: streamUrl, referer: null, initMapUrl: null, segmentUrls: [] };
  }
  const m3u8 = (await fetchBufferSafe(streamUrl, 1024 * 1024, {}, 8000)).toString("utf8");
  const mapM = m3u8.match(/#EXT-X-MAP:URI="([^"]+)"/);
  const initMapUrl = mapM ? mapM[1] : null;
  const segmentUrls = m3u8.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  if (segmentUrls.length === 0) throw new Error("Пустой HLS-плейлист");
  return { isHls: true, directUrl: null, referer: null, initMapUrl, segmentUrls };
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(body)
  });
  res.end(body);
}

async function streamOnlineAudioToResponse(req, res, params, isDownload) {
  const transUrl = params.get("transcodingUrl") || "";
  const trackAuth = params.get("trackAuth") || "";
  const proto = params.get("proto") || params.get("transcodingProto") || "direct";
  const mime = params.get("mime") || "audio/mpeg";
  const durationMs = parseInt(params.get("durationMs") || "0", 10) || 0;
  const estBytes = parseInt(params.get("estBytes") || "0", 10) || 0;

  let aborted = false;
  req.on("close", () => { aborted = true; });

  const media = await resolveTranscodingMedia(transUrl, trackAuth, proto);
  const isMp4 = media.isHls && mime.toLowerCase().includes("mp4");

  if (!media.isHls) {
    const upHeaders = {};
    if (media.referer) upHeaders.Referer = media.referer;
    if (!isDownload && req.headers.range) upHeaders.Range = req.headers.range;

    const { res: upRes } = await openSafeHttpsStream(media.directUrl, upHeaders, 15000);
    const upStatus = upRes.statusCode || 200;

    // If it's a Range seek request during preview (206), forward directly with Range headers!
    if (!isDownload && upStatus === 206) {
      const h = {
        "Content-Type": upRes.headers["content-type"] || mime || "audio/mpeg",
        "Accept-Ranges": "bytes",
        "Cache-Control": "no-store"
      };
      if (upRes.headers["content-range"]) h["Content-Range"] = upRes.headers["content-range"];
      if (upRes.headers["content-length"]) h["Content-Length"] = upRes.headers["content-length"];
      res.writeHead(206, h);
      upRes.pipe(res);
      return;
    }

    let checked = false;
    let headBuf = Buffer.alloc(0);
    upRes.on("data", (c) => {
      if (aborted) { upRes.destroy(); return; }
      if (!checked) {
        headBuf = Buffer.concat([headBuf, c]);
        if (headBuf.length < 512) return;
        checked = true;
        const fmt = inspectMagicBytesFormat(headBuf);
        if (!fmt) {
          upRes.destroy();
          sendJson(res, 415, { error: "Файл не прошёл проверку аудио-сигнатуры" });
          return;
        }
        const headers = {
          "Content-Type": mimeForExt(fmt),
          "Accept-Ranges": "bytes",
          "Cache-Control": "no-store",
          "X-Sonora-Verified": "true",
          "X-Sonora-Format": fmt.toUpperCase()
        };
        if (upRes.headers["content-length"]) headers["Content-Length"] = upRes.headers["content-length"];
        res.writeHead(200, headers);
        res.write(headBuf);
        headBuf = null;
      } else {
        res.write(c);
      }
    });
    upRes.on("end", () => {
      if (!checked && headBuf && headBuf.length > 0) {
        const fmt = inspectMagicBytesFormat(headBuf);
        if (!fmt) {
          if (!res.headersSent) sendJson(res, 415, { error: "Неверная аудио-сигнатура" });
          return;
        }
        res.writeHead(200, {
          "Content-Type": mimeForExt(fmt),
          "X-Sonora-Verified": "true",
          "X-Sonora-Format": fmt.toUpperCase()
        });
        res.write(headBuf);
      }
      if (!res.writableEnded) res.end();
    });
    upRes.on("error", () => { if (!res.headersSent) sendJson(res, 502, { error: "Обрыв потока" }); else res.destroy(); });
    return;
  }

  let initPatched = null;
  let fmt = isMp4 ? "m4a" : "mp3";
  if (media.initMapUrl) {
    const rawInit = await fetchBufferSafe(media.initMapUrl, 512 * 1024);
    const detected = inspectMagicBytesFormat(rawInit);
    if (!detected) {
      sendJson(res, 415, { error: "Заголовок потока не прошёл проверку сигнатуры" });
      return;
    }
    fmt = detected;
    initPatched = isMp4 ? patchInitMp4Duration(rawInit, durationMs) : rawInit;
  }

  const headers = {
    "Content-Type": isMp4 ? "audio/mp4" : "audio/mpeg",
    "Cache-Control": "no-store",
    "X-Sonora-Verified": "true",
    "X-Sonora-Format": fmt.toUpperCase(),
    "X-Sonora-Segments": String(media.segmentUrls.length)
  };
  if (media.isRawByteSlices && media.totalBytes > 0) {
    headers["Content-Length"] = String(media.totalBytes);
  } else if (isDownload && estBytes > 0) {
    headers["X-Sonora-Est-Bytes"] = String(estBytes);
  }
  res.writeHead(200, headers);

  if (initPatched && !aborted) res.write(initPatched);

  for (let i = 0; i < media.segmentUrls.length; i++) {
    if (aborted) break;
    const segBuf = await fetchBufferSafe(media.segmentUrls[i], 5 * 1024 * 1024);
    if (i === 0 && !initPatched) {
      const detected = inspectMagicBytesFormat(segBuf);
      if (!detected) break;
    }
    const off = isMp4 && !media.isRawByteSlices ? findMoofStartOffset(segBuf) : 0;
    const slice = off > 0 ? segBuf.subarray(off) : segBuf;
    if (!aborted) {
      const ok = res.write(slice);
      if (!ok) await new Promise((r) => res.once("drain", r));
    }
  }
  if (!res.writableEnded) res.end();
}

const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");

  const parsedUrl = new URL(req.url || "/", `http://localhost:${PORT}`);
  const cleanUrl = decodeURIComponent(parsedUrl.pathname);

  // ==================== BANDCAMP AUTOCOMPLETE SUGGESTIONS ====================
  if (cleanUrl === "/api/online/suggest") {
    const q = (parsedUrl.searchParams.get("q") || "").trim();
    if (q.length < 2 || q.startsWith("http")) {
      sendJson(res, 200, { ok: true, suggestions: [] });
      return;
    }
    try {
      const root = await postJsonSafe(
        "https://bandcamp.com/api/bcsearch_public_api/1/autocomplete_elastic",
        { search_text: q, search_filter: "t", full_page: false, fan_id: null },
        3200
      );
      const results = (root && root.auto && Array.isArray(root.auto.results)) ? root.auto.results : [];
      const seen = new Set();
      const suggestions = [];
      for (const r of results) {
        if (!r || suggestions.length >= 6) break;
        const name = String(r.name || "").trim();
        const band = String(r.band_name || "").trim();
        const cand = band && !name.toLowerCase().includes(band.toLowerCase()) ? `${band} - ${name}` : name;
        const key = cand.toLowerCase();
        if (cand && !seen.has(key)) {
          seen.add(key);
          suggestions.push(cand);
        }
      }
      sendJson(res, 200, { ok: true, suggestions });
    } catch {
      sendJson(res, 200, { ok: false, suggestions: [] });
    }
    return;
  }

  // ==================== UNIFIED MULTI-SOURCE SEARCH ====================
  if (cleanUrl === "/api/online/search") {
    const plat = (parsedUrl.searchParams.get("platform") || "all").toLowerCase();
    const q = (parsedUrl.searchParams.get("q") || "").trim();
    try {
      if (q.startsWith("https://")) {
        const items = await resolveAnyUrlItems(q);
        sendJson(res, 200, { ok: true, online: true, query: q, items });
        return;
      }

      const isDefaultPopular = !q;
      const effectiveQ = isDefaultPopular ? "synthwave soundtrack ost" : q;

      const wantHitmo = plat === "all" || plat === "hitmotop" || plat === "popular";
      const wantBandcamp = plat === "all" || plat === "bandcamp" || plat === "popular";
      const wantArchive = plat === "all" || plat === "archive" || plat === "popular";
      const wantSc = plat === "all" || plat === "soundcloud" || plat === "popular";
      const wantYtm = plat === "all" || plat === "ytmusic" || plat === "popular";

      const jobs = [];
      if (wantHitmo) jobs.push(queryHitmotop(q, isDefaultPopular).catch(() => []));
      if (wantBandcamp) jobs.push(queryBandcamp(effectiveQ).catch(() => []));
      if (wantArchive) jobs.push(queryArchiveOrg(effectiveQ).catch(() => []));
      if (wantSc) jobs.push(querySoundCloud(effectiveQ, plat === "soundcloud" ? 8000 : 4200).catch(() => []));
      if (wantYtm) jobs.push(queryYouTubeMusic(effectiveQ, plat === "ytmusic" ? 9000 : 4500).catch(() => []));

      const parts = await Promise.all(jobs);
      const sourceCounts = { hitmotop: 0, bandcamp: 0, archive: 0, soundcloud: 0, ytmusic: 0 };
      const isMulti = plat === "all" || plat === "popular";
      const combined = [];
      for (const part of parts) {
        if (part && part.length > 0) {
          part.sort((a, b) => b.score - a.score);
          const sliced = part.slice(0, isMulti ? 18 : 40);
          sliced.forEach((rt, idx) => {
            const boost = isMulti && idx < 6 ? 12 - idx * 2 : 0;
            combined.push({ item: rt.item, score: rt.score + boost });
          });
        }
      }
      combined.sort((a, b) => b.score - a.score);
      const items = combined.slice(0, 90).map((r) => r.item);
      for (const it of items) {
        if (it && it.platformId && sourceCounts[it.platformId] !== undefined) {
          sourceCounts[it.platformId]++;
        }
      }
      sendJson(res, 200, { ok: true, online: true, query: q, sourceCounts, items });
    } catch (err) {
      sendJson(res, 200, { ok: false, online: true, error: err.message || "Ошибка поиска", items: [] });
    }
    return;
  }

  // ==================== MULTI-SOURCE LYRICS SEARCH (/api/online/lyrics) ====================
  if (cleanUrl === "/api/online/lyrics") {
    const rawTitle = (parsedUrl.searchParams.get("title") || "").trim();
    const rawArtist = (parsedUrl.searchParams.get("artist") || "").trim();
    const album = (parsedUrl.searchParams.get("album") || "").trim();
    const durationMs = Number(parsedUrl.searchParams.get("durationMs") || 0);
    const customQ = (parsedUrl.searchParams.get("q") || "").trim();

    const normTitleArtist = (tIn, aIn) => {
      let t = String(tIn || "")
        .replace(/\.(mp3|m4a|flac|ogg|wav|aac|opus)$/i, "")
        .replace(/[\(\[](?:official\s*(?:music\s*)?(?:video|audio|lyric[s]?)|lyric[s]?\s*video|audio|visualizer|hd|4k|hq|remaster(?:ed)?[^\)\]]*)[\)\]]/gi, "")
        .trim();
      let a = aIn && !aIn.includes("Неизвестный") ? String(aIn).trim() : "";
      if (!a) {
        const m = t.match(/^(.+?)\s+[-—–]\s+(.+)$/);
        if (m) {
          a = m[1].trim();
          t = m[2].trim();
        }
      } else if (t.toLowerCase().startsWith(`${a.toLowerCase()} - `)) {
        t = t.slice(a.length + 3).trim();
      }
      return [t, a];
    };

    const [title, cleanArtist] = normTitleArtist(rawTitle, rawArtist);
    const effectiveQ = customQ || `${cleanArtist} ${title}`.trim();
    const targetSec = durationMs > 0 ? Math.round(durationMs / 1000) : 0;

    if (!effectiveQ) {
      sendJson(res, 200, { ok: false, error: "Введите название трека для поиска текста", items: [] });
      return;
    }

    const hasLrcTags = (s) => /\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/.test(s || "");
    const cleanExternalLrc = (s) =>
      String(s || "")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => {
          if (!l) return false;
          if (/^\[(?:Verse|Chorus|Intro|Outro|Bridge|Pre-Chorus|Hook|Instrumental|Solo|Куплет|Припев|Вступление|Проигрыш)[^\]]*\]$/i.test(l)) {
            return false;
          }
          const plain = l.replace(/\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/g, "").trim();
          if (/^(?:作词|作曲|编曲|制作人|混音|母带)/.test(plain)) return false;
          return true;
        })
        .join("\n")
        .trim();
    const stripTags = (s) =>
      String(s || "")
        .split(/\r?\n/)
        .filter((l) => !/^\[(?:ti|ar|al|by|offset|length|re|ve):.*\]$/i.test(l.trim()))
        .map((l) => l.replace(/\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/g, "").trim())
        .filter(Boolean)
        .join("\n");
    const makePreview = (plain) =>
      String(plain || "")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 2)
        .map((l) => (l.length > 58 ? l.slice(0, 58) + "…" : l))
        .join(" • ");

    try {
      const jobs = [];

      // 1. LRCLIB search
      jobs.push(
        (async () => {
          const buf = await fetchBufferSafe(
            `https://lrclib.net/api/search?q=${encodeURIComponent(effectiveQ)}`,
            2 * 1024 * 1024,
            { "User-Agent": "SonoraPlayer/1.9.27 (https://github.com/1000OfDead/Sonora)" },
            5500
          );
          const arr = JSON.parse(buf.toString("utf8"));
          if (!Array.isArray(arr)) return [];
          return arr
            .filter((o) => o && !o.instrumental && (o.syncedLyrics || o.plainLyrics))
            .slice(0, 14)
            .map((o, idx) => {
              const synced = String(o.syncedLyrics || "").trim();
              const isSynced = Boolean(synced && hasLrcTags(synced));
              const plain = String(o.plainLyrics || "").trim() || (isSynced ? stripTags(synced) : "");
              const durSec = Math.round(Number(o.duration || 0));
              const diffSec = targetSec > 0 && durSec > 0 ? Math.abs(durSec - targetSec) : -1;
              let sc = (isSynced ? 42 : 12) + Math.max(0, 16 - idx);
              if (diffSec >= 0) {
                if (diffSec <= 3) sc += 25;
                else if (diffSec <= 8) sc += 15;
              }
              return {
                score: sc,
                item: {
                  id: `lrc_${o.id || idx}`,
                  source: "LRCLIB",
                  trackName: String(o.trackName || o.name || "Трек").trim(),
                  artistName: String(o.artistName || "").trim(),
                  albumName: String(o.albumName || "").trim(),
                  durationSec: durSec,
                  durationDiffSec: diffSec,
                  isSynced,
                  syncedLyrics: isSynced ? synced : "",
                  plainLyrics: plain,
                  preview: makePreview(plain)
                }
              };
            });
        })().catch(() => [])
      );

      // 2. LrcAPI (api.lrc.cx multi-catalog synced LRC: Apple Music / Musixmatch / QQ)
      jobs.push(
        (async () => {
          let [qTitle, qArtist] = [title, cleanArtist];
          if (customQ && (!title || !customQ.toLowerCase().includes(title.toLowerCase()))) {
            [qTitle, qArtist] = normTitleArtist(customQ, "");
          }
          if (!qTitle) return [];
          const url = `https://api.lrc.cx/jsonapi?title=${encodeURIComponent(qTitle)}${
            qArtist ? `&artist=${encodeURIComponent(qArtist)}` : ""
          }`;
          const buf = await fetchBufferSafe(
            url,
            2 * 1024 * 1024,
            { "User-Agent": "SonoraPlayer/1.9.27 (https://github.com/1000OfDead/Sonora)" },
            4200
          );
          const arr = JSON.parse(buf.toString("utf8"));
          if (!Array.isArray(arr)) return [];
          return arr
            .slice(0, 8)
            .map((o, idx) => {
              const rawLrc = cleanExternalLrc(o && o.lrc);
              if (!rawLrc) return null;
              const isSynced = hasLrcTags(rawLrc);
              const plain = isSynced ? stripTags(rawLrc) : rawLrc;
              if (plain.length < 16) return null;
              const durSec = Math.round(Number((o && o.duration) || 0));
              const diffSec = targetSec > 0 && durSec > 0 ? Math.abs(durSec - targetSec) : -1;
              let sc = (isSynced ? 40 : 12) + Math.max(0, 12 - idx * 2);
              if (diffSec >= 0) {
                if (diffSec <= 3) sc += 25;
                else if (diffSec <= 8) sc += 15;
              }
              return {
                score: sc,
                item: {
                  id: `lcx_${(o && o.id) || idx}`,
                  source: "LrcAPI",
                  trackName: String((o && o.title) || qTitle).trim(),
                  artistName: String((o && o.artist) || qArtist).trim(),
                  albumName: String((o && o.album) || "").trim(),
                  durationSec: durSec,
                  durationDiffSec: diffSec,
                  isSynced,
                  syncedLyrics: isSynced ? rawLrc : "",
                  plainLyrics: plain,
                  preview: makePreview(plain)
                }
              };
            })
            .filter(Boolean);
        })().catch(() => [])
      );

      // 3. NetEase Cloud LRC
      jobs.push(
        (async () => {
          const sBuf = await fetchBufferSafe(
            `https://music.163.com/api/search/get?type=1&limit=3&offset=0&s=${encodeURIComponent(effectiveQ)}`,
            512 * 1024,
            { Referer: "https://music.163.com/", "User-Agent": "Mozilla/5.0" },
            3800
          );
          const sJson = JSON.parse(sBuf.toString("utf8"));
          const songs = (sJson && sJson.result && sJson.result.songs) || [];
          const out = [];
          for (let i = 0; i < Math.min(2, songs.length); i++) {
            const s = songs[i];
            if (!s || !s.id) continue;
            const lBuf = await fetchBufferSafe(
              `https://music.163.com/api/song/lyric?os=pc&id=${s.id}&lv=-1&kv=-1&tv=-1`,
              512 * 1024,
              { Referer: "https://music.163.com/", "User-Agent": "Mozilla/5.0" },
              3500
            );
            const lJson = JSON.parse(lBuf.toString("utf8"));
            const rawLrc = cleanExternalLrc(lJson && lJson.lrc && lJson.lrc.lyric);
            if (!rawLrc) continue;
            const isSynced = hasLrcTags(rawLrc);
            const plain = isSynced ? stripTags(rawLrc) : rawLrc;
            if (plain.length < 16) continue;
            const durSec = Math.round(Number(s.duration || 0) / 1000);
            const diffSec = targetSec > 0 && durSec > 0 ? Math.abs(durSec - targetSec) : -1;
            let sc = (isSynced ? 38 : 10) + (i === 0 ? 8 : 4);
            if (diffSec >= 0 && diffSec <= 4) sc += 22;
            out.push({
              score: sc,
              item: {
                id: `ne_${s.id}`,
                source: "NetEase LRC",
                trackName: String(s.name || "Трек").trim(),
                artistName: String((s.artists && s.artists[0] && s.artists[0].name) || "").trim(),
                albumName: String((s.album && s.album.name) || "").trim(),
                durationSec: durSec,
                durationDiffSec: diffSec,
                isSynced,
                syncedLyrics: isSynced ? rawLrc : "",
                plainLyrics: plain,
                preview: makePreview(plain)
              }
            });
          }
          return out;
        })().catch(() => [])
      );

      // 2. Lyrics.ovh fallback (only when customQ was not overridden to a different song)
      const useOvh =
        cleanArtist &&
        title &&
        (!customQ || customQ.toLowerCase().includes(title.toLowerCase()));
      if (useOvh) {
        jobs.push(
          (async () => {
            const buf = await fetchBufferSafe(
              `https://api.lyrics.ovh/v1/${encodeURIComponent(cleanArtist)}/${encodeURIComponent(title)}`,
              1024 * 1024,
              {},
              2500
            );
            const obj = JSON.parse(buf.toString("utf8"));
            const plain = String(obj.lyrics || "")
              .replace(/\r\n/g, "\n")
              .replace(/^Paroles de la chanson[^\n]*\n+/i, "")
              .trim();
            if (plain.length < 20) return [];
            return [
              {
                score: 28,
                item: {
                  id: `ovh_${Date.now()}`,
                  source: "Lyrics.ovh",
                  trackName: title,
                  artistName: cleanArtist,
                  albumName: album,
                  durationSec: 0,
                  durationDiffSec: -1,
                  isSynced: false,
                  syncedLyrics: "",
                  plainLyrics: plain,
                  preview: makePreview(plain)
                }
              }
            ];
          })().catch(() => [])
        );
      }

      const parts = await Promise.all(jobs);
      const merged = parts.flat().sort((a, b) => b.score - a.score).map((x) => x.item);
      sendJson(res, 200, { ok: true, query: effectiveQ, items: merged.slice(0, 18) });
    } catch (err) {
      sendJson(res, 200, { ok: false, error: err.message || "Ошибка поиска текста", items: [] });
    }
    return;
  }

  // ==================== MULTI-SOURCE ONLINE COVER ART SEARCH (/api/online/covers & /api/online/cover-data) ====================
  if (cleanUrl === "/api/online/covers") {
    const q = (parsedUrl.searchParams.get("q") || "").trim();
    if (!q) {
      sendJson(res, 200, { ok: false, error: "Введите название трека или исполнителя", items: [] });
      return;
    }
    try {
      if (q.startsWith("https://")) {
        const cleanHttps = extractCleanHttpsUrl(q);
        const items = [];
        const seen = new Set();
        try {
          const resolved = await resolveAnyUrlItems(cleanHttps);
          for (const tr of resolved || []) {
            if (tr && tr.artUrl && tr.artUrl.startsWith("https://") && !seen.has(tr.artUrl) && items.length < 18) {
              seen.add(tr.artUrl);
              items.push({
                id: `url_cov_${items.length}`,
                title: tr.title || "Обложка по ссылке",
                artist: tr.artist || "",
                source: tr.platformName || "Ссылка",
                thumbUrl: tr.artUrl,
                artUrl: tr.artUrl
              });
            }
          }
        } catch {}
        if (cleanHttps.startsWith("https://") && !seen.has(cleanHttps)) {
          let host = "";
          try { host = new URL(cleanHttps).host; } catch {}
          items.push({
            id: "direct_img_0",
            title: "Прямое изображение",
            artist: host,
            source: "HTTPS",
            thumbUrl: cleanHttps,
            artUrl: cleanHttps
          });
        }
        sendJson(res, 200, { ok: true, online: true, query: q, items });
        return;
      }

      const fetchJsonQuick = async (url, timeout = 4500) => {
        const buf = await fetchBufferSafe(url, 2 * 1024 * 1024, { Accept: "application/json" }, timeout);
        return JSON.parse(buf.toString("utf8"));
      };

      const itunesJob = (async () => {
        const out = [];
        const seenBase = new Set();
        for (const entity of ["song", "album"]) {
          try {
            const lim = entity === "song" ? 10 : 6;
            const root = await fetchJsonQuick(
              `https://itunes.apple.com/search?media=music&entity=${entity}&limit=${lim}&term=${encodeURIComponent(q)}`
            );
            for (const [idx, r] of (root.results || []).entries()) {
              const art100 = String((r && r.artworkUrl100) || "").trim();
              if (!art100.startsWith("https://")) continue;
              const base = art100.replace("100x100bb", "");
              if (seenBase.has(base)) continue;
              seenBase.add(base);
              const hdUrl = art100.replace("100x100bb", "600x600bb");
              out.push({
                score: 95 - idx,
                item: {
                  id: `it_${entity}_${idx}`,
                  title: r.trackName || r.collectionName || "",
                  artist: r.artistName || "",
                  album: r.collectionName || "",
                  source: "iTunes HD",
                  thumbUrl: art100.replace("100x100bb", "300x300bb"),
                  artUrl: hdUrl
                }
              });
            }
          } catch {}
        }
        return out;
      })();

      const deezerJob = (async () => {
        const out = [];
        try {
          const root = await fetchJsonQuick(`https://api.deezer.com/search?limit=12&q=${encodeURIComponent(q)}`);
          const seenAlb = new Set();
          for (const [idx, r] of (root.data || []).entries()) {
            const alb = r && r.album;
            if (!alb) continue;
            if (alb.id && seenAlb.has(alb.id)) continue;
            if (alb.id) seenAlb.add(alb.id);
            const hdUrl = String(alb.cover_xl || alb.cover_big || "").trim();
            if (!hdUrl.startsWith("https://")) continue;
            out.push({
              score: 92 - idx,
              item: {
                id: `dz_${alb.id || idx}`,
                title: r.title || alb.title || "",
                artist: (r.artist && r.artist.name) || "",
                album: alb.title || "",
                source: "Deezer HD",
                thumbUrl: String(alb.cover_medium || hdUrl).trim(),
                artUrl: hdUrl
              }
            });
          }
        } catch {}
        return out;
      })();

      const providerWrap = async (fn, source, baseScore) => {
        try {
          const list = await fn();
          const out = [];
          const seen = new Set();
          for (const [idx, rt] of (list || []).slice(0, 8).entries()) {
            const it = rt && rt.item;
            if (!it || !it.artUrl || !String(it.artUrl).startsWith("https://")) continue;
            let art = String(it.artUrl).trim();
            if (source === "SoundCloud") art = art.replace("-large.", "-t500x500.");
            if (seen.has(art)) continue;
            seen.add(art);
            out.push({
              score: baseScore - idx,
              item: {
                id: `${source}_${idx}`,
                title: it.title || "",
                artist: it.artist || "",
                album: "",
                source,
                thumbUrl: art,
                artUrl: art
              }
            });
          }
          return out;
        } catch {
          return [];
        }
      };

      const parts = await Promise.all([
        itunesJob,
        deezerJob,
        providerWrap(() => queryBandcamp(q), "Bandcamp", 84),
        providerWrap(() => queryHitmotop(q, false), "Hitmotop", 82),
        providerWrap(() => querySoundCloud(q), "SoundCloud", 80),
        providerWrap(() => queryYouTubeMusic(q), "YT Music", 78)
      ]);
      const merged = parts.flat().sort((a, b) => b.score - a.score);
      const items = [];
      const seenUrls = new Set();
      for (const entry of merged) {
        if (items.length >= 24) break;
        const key = entry.item.artUrl.replace(/\?.*$/, "").toLowerCase();
        if (seenUrls.has(key)) continue;
        seenUrls.add(key);
        items.push(entry.item);
      }
      sendJson(res, 200, { ok: true, online: true, query: q, items });
    } catch (err) {
      sendJson(res, 200, { ok: false, error: err.message || "Ошибка поиска обложек", items: [] });
    }
    return;
  }

  if (cleanUrl === "/api/online/cover-data") {
    const rawUrl = extractCleanHttpsUrl(parsedUrl.searchParams.get("url") || "");
    if (!rawUrl.startsWith("https://")) {
      sendJson(res, 200, { ok: false, error: "Некорректная HTTPS-ссылка" });
      return;
    }
    try {
      const check = await validateOnlineUrlSafety(rawUrl, true);
      if (!check.safe) {
        sendJson(res, 200, { ok: false, error: check.reason || "Небезопасный адрес" });
        return;
      }
      const { res: upRes } = await openSafeHttpsStream(rawUrl, { Accept: "image/*,*/*;q=0.8" }, 9000);
      const code = upRes.statusCode || 0;
      if (code < 200 || code >= 300) {
        upRes.resume();
        sendJson(res, 200, { ok: false, error: `HTTP ${code}` });
        return;
      }
      const ctype = String(upRes.headers["content-type"] || "image/jpeg").split(";")[0].trim();
      const mime = ctype.startsWith("image/") ? ctype : "image/jpeg";
      const chunks = [];
      let total = 0;
      await new Promise((resolve, reject) => {
        upRes.on("data", (c) => {
          total += c.length;
          if (total > 6 * 1024 * 1024) {
            upRes.destroy(new Error("Слишком большой файл изображения"));
            return;
          }
          chunks.push(c);
        });
        upRes.on("end", resolve);
        upRes.on("error", reject);
      });
      const buf = Buffer.concat(chunks);
      if (buf.length < 32) {
        sendJson(res, 200, { ok: false, error: "Пустой ответ сервера" });
        return;
      }
      const dataUrl = `data:${mime};base64,${buf.toString("base64")}`;
      sendJson(res, 200, { ok: true, rawDataUrl: dataUrl, squareDataUrl: dataUrl });
    } catch (err) {
      sendJson(res, 200, { ok: false, error: err.message || "Ошибка загрузки изображения" });
    }
    return;
  }

  // ==================== YANDEX MUSIC OAUTH TOKEN ENDPOINT (PREVIEW) ====================
  if (cleanUrl === "/api/online/yandex-token") {
    if (req.method === "POST") {
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        try {
          const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
          previewYmOAuthToken = normalizeYmToken(body.token || "");
        } catch {}
        const hasToken = !!previewYmOAuthToken;
        const maskedToken = hasToken
          ? previewYmOAuthToken.length > 10
            ? `${previewYmOAuthToken.slice(0, 5)}•••${previewYmOAuthToken.slice(-4)}`
            : "••••••"
          : "";
        sendJson(res, 200, {
          ok: true,
          hasToken,
          masked: maskedToken,
          maskedToken,
          mode: hasToken ? "oauth" : "smart_bridge"
        });
      });
      return;
    }
    if (parsedUrl.searchParams.get("verify") === "1") {
      try {
        if (!previewYmOAuthToken) {
          sendJson(res, 200, { ok: false, valid: false, hasToken: false, error: "Токен не задан (активен «Умный мост» без входа)" });
          return;
        }
        const st = await requestYmApi("/account/status");
        const acc = st?.result?.account || {};
        const hasPlus = !!st?.result?.plus?.hasPlus;
        const valid = !!(acc.uid || acc.login);
        sendJson(res, 200, {
          ok: valid,
          valid,
          hasToken: valid,
          login: acc.login || `uid:${acc.uid || ""}`,
          displayName: acc.displayName || acc.login || "",
          hasPlus
        });
      } catch (e) {
        sendJson(res, 200, { ok: false, valid: false, hasToken: false, error: e.message });
      }
      return;
    }
    const hasToken = !!previewYmOAuthToken;
    const maskedToken = hasToken
      ? previewYmOAuthToken.length > 10
        ? `${previewYmOAuthToken.slice(0, 5)}•••${previewYmOAuthToken.slice(-4)}`
        : "••••••"
      : "";
    sendJson(res, 200, {
      ok: true,
      hasToken,
      masked: maskedToken,
      maskedToken,
      mode: hasToken ? "oauth" : "smart_bridge"
    });
    return;
  }

  // ==================== UNIVERSAL HTTPS URL VERIFIER ====================
  if (cleanUrl === "/api/online/verify") {
    const rawUrl = extractCleanHttpsUrl(parsedUrl.searchParams.get("url") || "");
    const reqOff = Math.max(0, parseInt(parsedUrl.searchParams.get("offset") || "0", 10) || 0);
    const reqLim = Math.max(1, Math.min(parseInt(parsedUrl.searchParams.get("limit") || "100", 10) || 100, 200));
    try {
      const check = await validateOnlineUrlSafety(rawUrl, true);
      if (!check.safe) {
        sendJson(res, 200, check);
        return;
      }
      const col = await resolveAnyUrlCollection(rawUrl, reqOff, reqLim);
      const items = col.items || [];
      if (reqOff > 0) {
        const totalCount = Math.max(reqOff + items.length, Number(col.totalTrackCount) || reqOff + items.length);
        const nextOff = Number(col.nextOffset) || reqOff + items.length;
        sendJson(res, 200, {
          ...check,
          safe: true,
          isCollection: true,
          isPageChunk: true,
          pageOffset: reqOff,
          tracks: items,
          items,
          trackCount: items.length,
          totalTrackCount: totalCount,
          hasMore: typeof col.hasMore === "boolean" ? col.hasMore : nextOff < totalCount && items.length > 0,
          nextOffset: nextOff
        });
        return;
      }
      if (!items.length) {
        sendJson(res, 200, { ...check, safe: false, reason: "На странице не найден доступный аудиопоток" });
        return;
      }
      const first = items[0];
      const isCollection = !!col.isCollection || items.length > 1;
      if (isCollection) {
        const cType = col.collectionType || "playlist";
        const pName = first.platformName || check.platformName || "HTTPS";
        const totalCount = Math.max(items.length, Number(col.totalTrackCount) || items.length);
        const hasMore = typeof col.hasMore === "boolean" ? col.hasMore : totalCount > items.length;
        const nextOff = Number(col.nextOffset) || items.length;
        const modeNote =
          check.platformId === "yandex"
            ? col.yandexMode === "plus_hybrid"
              ? " • OAuth Яндекс Плюс / Гибрид"
              : " • Умный мост + обложки ЯМ"
            : check.platformId === "spotify"
              ? " • Умный мост + обложки Spotify"
              : "";
        sendJson(res, 200, {
          ...check,
          safe: true,
          tlsVerified: true,
          magicVerified: true,
          isCollection: true,
          collectionType: cType,
          collectionTitle: col.collectionTitle || pName,
          collectionAuthor: col.collectionAuthor || pName,
          collectionArtUrl: col.collectionArtUrl || first.artUrl || "",
          yandexMode: col.yandexMode || "",
          spotifyMode: col.spotifyMode || "",
          pageOffset: 0,
          tracks: items,
          items,
          trackCount: items.length,
          totalTrackCount: totalCount,
          hasMore,
          nextOffset: nextOff,
          trackItem: first,
          verdict: `${cType === "album" ? "Альбом" : "Плейлист"} ${pName} • ${totalCount} тр.${modeNote}`
        });
        return;
      }

      const media = await resolveTranscodingMedia(first.transcodingUrl, first.trackAuth, first.transcodingProto);
      const probeUrl = media.isHls ? (media.initMapUrl || media.segmentUrls[0]) : media.directUrl;
      const probeHeaders = { ...(media.referer ? { Referer: media.referer } : {}) };
      if (!media.isRawByteSlices) probeHeaders.Range = "bytes=0-2047";
      const headBuf = await fetchBufferSafe(
        probeUrl,
        600 * 1024,
        probeHeaders,
        9000
      );
      const fmt = inspectMagicBytesFormat(headBuf);
      if (!fmt) {
        sendJson(res, 200, { ...check, safe: false, reason: "Поток не прошёл бинарную проверку аудио-сигнатуры" });
        return;
      }
      first.qualityLabel = fmt.toUpperCase();
      sendJson(res, 200, {
        ...check,
        safe: true,
        tlsVerified: true,
        magicVerified: true,
        audioFormat: fmt.toUpperCase(),
        sizeBytes: first.sizeBytes,
        trackItem: first,
        verdict: `Источник: ${first.platformName} • SSL/TLS защищён • Подтверждён формат ${fmt.toUpperCase()}`
      });
    } catch (err) {
      sendJson(res, 200, { safe: false, reason: `Ошибка проверки: ${err.message}` });
    }
    return;
  }

  // ==================== PRE-LISTENING & STREAMING DOWNLOAD ====================
  if (cleanUrl === "/sc-preview" || cleanUrl === "/api/online/download") {
    try {
      await streamOnlineAudioToResponse(
        req,
        res,
        parsedUrl.searchParams,
        cleanUrl === "/api/online/download"
      );
    } catch (err) {
      if (!res.headersSent) {
        sendJson(res, 502, { error: err.message || "Ошибка аудиопотока" });
      } else {
        res.destroy();
      }
    }
    return;
  }

  // ==================== OTA APP UPDATE MANIFEST ====================
  if (cleanUrl === "/api/app-update") {
    const crypto = require("crypto");
    let sizeBytes = 0;
    let sha256 = "";
    if (fs.existsSync(APK_PATH)) {
      const buf = fs.readFileSync(APK_PATH);
      sizeBytes = buf.length;
      sha256 = crypto.createHash("sha256").update(buf).digest("hex");
    }
    const manifest = {
      versionName: "1.9.52",
      versionCode: 242,
      realBuildCount: 73,
      title: "Онлайн-поиск обложек треков, чистое окно тегов и перелистывание разделов свайпом",
      summary: "В окне «Обложка и теги» добавлен мгновенный поиск HD-обложек из интернета (iTunes HD, Deezer HD, YT Music, SoundCloud, Bandcamp, Hitmotop), убрана дублирующая зелёная галочка сверху и повторы слова «обложку» на кнопках, а также включено по умолчанию перелистывание между разделами свайпом.",
      notes: [
        "Онлайн-поиск квадратных HD-обложек в «Обложка и теги» по 6 базам и по прямой HTTPS-ссылке с возможностью кадрирования",
        "Чистая шапка без дублирующей верхней зелёной галочки и лаконичные кнопки «Из галереи», «Найти в сети», «Скачать», «Сбросить»",
        "Плавное горизонтальное перелистывание между разделами приложения свайпом (включено по умолчанию, настраивается в «Настройки → Темы»)"
      ],
      sizeBytes,
      sha256,
      apkUrl: "/Sonora-v1.9.52.apk",
      publishedAt: new Date().toISOString()
    };
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    });
    res.end(JSON.stringify(manifest, null, 2));
    return;
  }

  // ==================== DIRECT APK DOWNLOAD ====================
  if (cleanUrl.endsWith(".apk")) {
    if (!fs.existsSync(APK_PATH)) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("APK файл ещё не собран");
      return;
    }
    const stat = fs.statSync(APK_PATH);
    res.writeHead(200, {
      "Content-Type": MIME_MAP[".apk"],
      "Content-Length": stat.size,
      "Content-Disposition": 'attachment; filename="Sonora-v1.9.52.apk"'
    });
    fs.createReadStream(APK_PATH).pipe(res);
    return;
  }

  // ==================== STATIC WEB ASSETS ====================
  const relPath = cleanUrl === "/" ? "/index.html" : cleanUrl;
  const safePath = path.normalize(path.join(WWW_ROOT, relPath));
  if (!safePath.startsWith(WWW_ROOT)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.stat(safePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }

    const ext = path.extname(safePath).toLowerCase();
    const contentType = MIME_MAP[ext] || "application/octet-stream";
    const range = req.headers.range;

    if (range) {
      const match = /bytes=(\d*)-(\d*)/.exec(range);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? parseInt(match[2], 10) : stat.size - 1;
        if (start >= stat.size || end >= stat.size || start > end) {
          res.writeHead(416, { "Content-Range": `bytes */${stat.size}` });
          res.end();
          return;
        }
        res.writeHead(206, {
          "Content-Range": `bytes ${start}-${end}/${stat.size}`,
          "Accept-Ranges": "bytes",
          "Content-Length": end - start + 1,
          "Content-Type": contentType
        });
        fs.createReadStream(safePath, { start, end }).pipe(res);
        return;
      }
    }

    res.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": stat.size,
      "Accept-Ranges": "bytes",
      "Cache-Control": "no-cache"
    });
    fs.createReadStream(safePath).pipe(res);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Sonora Preview Server v1.9.27 (Multi-Language RU/EN + Turntable Inertia Seek + CD Prism + LrcAPI) listening on http://0.0.0.0:${PORT}`);
});
