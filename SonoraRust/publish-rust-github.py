#!/usr/bin/env python3
"""
Публикация открытого исходного кода SonoraRust в ветку `rust` репозитория 1000OfDead/Sonora
и выпуск релиза `v2.0.x-rs` (с полным списком отличий от обычной Sonora и манифестом update-rust.json,
при этом make_latest="false", чтобы не затрагивать автообновление классической версии Sonora).
"""
import concurrent.futures
import datetime
import hashlib
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import base64

REPO = os.environ.get("SONORA_GITHUB_REPO", "1000OfDead/Sonora")
BRANCH = "rust"
CREDS_FILE = os.path.expanduser("~/.git-credentials")
PROJECT_ROOT = os.path.dirname(os.path.abspath(__file__))
MANIFEST_XML = os.path.join(PROJECT_ROOT, "android", "AndroidManifest.xml")

EXCLUDED_DIRS = {
    ".git",
    ".cache",
    ".idea",
    ".vscode",
    "__pycache__",
    "build",
    "dist",
    "node_modules",
    "out",
    "target",
    "native-libs",
}
EXCLUDED_EXTS = {
    ".jks",
    ".keystore",
    ".apk",
    ".idsig",
    ".pyc",
    ".pyo",
    ".so",
}
EXCLUDED_NAMES = {
    ".git-credentials",
    ".env",
    ".DS_Store",
    "Thumbs.db",
}


def load_pat():
    env_pat = os.environ.get("GITHUB_PAT", "").strip()
    if env_pat:
        return env_pat
    if not os.path.isfile(CREDS_FILE):
        return ""
    with open(CREDS_FILE, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line.startswith("GITHUB_PAT="):
                return line.split("=", 1)[1].strip()
    return ""


def gh_request(method, url, pat, data=None, content_type="application/json"):
    headers = {
        "Authorization": f"Bearer {pat}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "SonoraRust-OpenSource-Publisher/2.0",
    }
    body = None
    if data is not None:
        if isinstance(data, (bytes, bytearray)):
            body = data
            headers["Content-Type"] = content_type
        else:
            body = json.dumps(data, ensure_ascii=False).encode("utf-8")
            headers["Content-Type"] = "application/json; charset=utf-8"

    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=180) as resp:
        raw = resp.read()
        return json.loads(raw.decode("utf-8")) if raw else {}


def git_blob_sha1(raw_bytes):
    header = f"blob {len(raw_bytes)}\0".encode("ascii")
    return hashlib.sha1(header + raw_bytes).hexdigest()


def should_include_file(rel_path):
    parts = rel_path.split("/")
    for part in parts[:-1]:
        if part in EXCLUDED_DIRS:
            return False
    fname = parts[-1]
    if fname in EXCLUDED_NAMES or fname.startswith(".env."):
        return False
    _, ext = os.path.splitext(fname)
    if ext.lower() in EXCLUDED_EXTS:
        return False
    return True


def collect_project_files(extra_files=None):
    collected = {}
    for root, dirs, files in os.walk(PROJECT_ROOT):
        dirs[:] = sorted(d for d in dirs if d not in EXCLUDED_DIRS)
        for fname in sorted(files):
            full_path = os.path.join(root, fname)
            rel_path = os.path.relpath(full_path, PROJECT_ROOT).replace(os.sep, "/")
            if not should_include_file(rel_path):
                continue
            with open(full_path, "rb") as rf:
                raw = rf.read()
            mode = "100755" if fname.endswith((".sh", ".py")) else "100644"
            collected[rel_path] = (raw, mode)
    if extra_files:
        for rel_path, (raw, mode) in extra_files.items():
            collected[rel_path] = (raw, mode)
    return collected


def sync_rust_branch(pat, ver_name, ver_code, extra_files):
    # Check if branch `rust` already exists; if not, branch off `main` head
    parent_commit_sha = None
    existing_shas = {}
    branch_exists = False

    try:
        ref = gh_request("GET", f"https://api.github.com/repos/{REPO}/git/ref/heads/{BRANCH}", pat)
        parent_commit_sha = ref["object"]["sha"]
        branch_exists = True
    except urllib.error.HTTPError as e:
        if e.code != 404:
            raise

    if not parent_commit_sha:
        main_ref = gh_request("GET", f"https://api.github.com/repos/{REPO}/git/ref/heads/main", pat)
        parent_commit_sha = main_ref["object"]["sha"]

    commit_obj = gh_request("GET", f"https://api.github.com/repos/{REPO}/git/commits/{parent_commit_sha}", pat)
    base_tree_sha = commit_obj["tree"]["sha"]
    tree_resp = gh_request("GET", f"https://api.github.com/repos/{REPO}/git/trees/{base_tree_sha}?recursive=1", pat)
    for item in tree_resp.get("tree", []):
        if item.get("type") == "blob":
            existing_shas[item["path"]] = item["sha"]

    local_files = collect_project_files(extra_files=extra_files)
    to_upload = []
    final_entries = {}

    for rel_path, (raw_bytes, mode) in local_files.items():
        local_sha = git_blob_sha1(raw_bytes)
        if existing_shas.get(rel_path) == local_sha:
            final_entries[rel_path] = (local_sha, mode)
        else:
            to_upload.append((rel_path, raw_bytes, mode))

    def upload_blob(item):
        rel_p, raw_b, md = item
        b64 = base64.b64encode(raw_b).decode("ascii")
        created = gh_request(
            "POST",
            f"https://api.github.com/repos/{REPO}/git/blobs",
            pat,
            {"content": b64, "encoding": "base64"},
        )
        return rel_p, created["sha"], md

    if to_upload:
        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
            for rel_p, blob_sha, md in pool.map(upload_blob, to_upload):
                final_entries[rel_p] = (blob_sha, md)

    tree_payload = [
        {"path": rel_p, "mode": md, "type": "blob", "sha": sha}
        for rel_p, (sha, md) in sorted(final_entries.items())
    ]

    created_tree = gh_request(
        "POST",
        f"https://api.github.com/repos/{REPO}/git/trees",
        pat,
        {"tree": tree_payload},
    )
    created_commit = gh_request(
        "POST",
        f"https://api.github.com/repos/{REPO}/git/commits",
        pat,
        {
            "message": f"release(rust): SonoraRust v{ver_name} (versionCode={ver_code}) — Native Zero-Bloat Rust Audio Core",
            "tree": created_tree["sha"],
            "parents": [parent_commit_sha],
        },
    )
    new_sha = created_commit["sha"]

    if branch_exists:
        gh_request(
            "PATCH",
            f"https://api.github.com/repos/{REPO}/git/refs/heads/{BRANCH}",
            pat,
            {"sha": new_sha, "force": False},
        )
    else:
        gh_request(
            "POST",
            f"https://api.github.com/repos/{REPO}/git/refs",
            pat,
            {"ref": f"refs/heads/{BRANCH}", "sha": new_sha},
        )

    print(f"✓ Ветка '{BRANCH}' опубликована: https://github.com/{REPO}/tree/{BRANCH} (commit {new_sha[:7]}, файлов: {len(tree_payload)})")
    return new_sha


def parse_manifest_version():
    with open(MANIFEST_XML, "r", encoding="utf-8") as f:
        xml = f.read()
    code_m = re.search(r'android:versionCode="(\d+)"', xml)
    name_m = re.search(r'android:versionName="([^"]+)"', xml)
    return int(code_m.group(1)), name_m.group(1)


def main():
    if len(sys.argv) < 2:
        print("Usage: publish-rust-github.py <path-to-SonoraRust-apk>")
        sys.exit(1)

    apk_path = sys.argv[1]
    pat = load_pat()
    if not pat:
        print("GITHUB_PAT not found")
        sys.exit(1)

    ver_code, ver_name = parse_manifest_version()
    tag_name = f"v{ver_name}"
    apk_filename = f"SonoraRust-v{ver_name}.apk"

    with open(apk_path, "rb") as f:
        apk_bytes = f.read()
    sha256_hex = hashlib.sha256(apk_bytes).hexdigest()
    size_bytes = len(apk_bytes)
    published_at = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    apk_download_url = f"https://github.com/{REPO}/releases/download/{tag_name}/{apk_filename}"

    title = "Гибридное издание Sonora на Rust: 10-полосный Студийный DSP, 1024-pt FFT без разрешений и перенос медиатеки"
    summary = (
        "Альтернативное издание SonoraRust (com.sonora.rust — устанавливается рядом с обычной Sonora без конфликта) "
        "с аудио-ядром на чистом Rust (0 сторонних крейтов, ~18 КБ ОЗУ ядра, 64 КБ потоковый теггер) и универсальным переносом данных."
    )
    notes = [
        "10-полосный Студийный Rust Biquad EQ (31 Гц – 16 кГц), Preamp (-12..+12 дБ), суб-бас гармоники, расширение стерео M/S, кроссфид Бауэра и мягкий лимитер Pade-tanh",
        "Реальный 1024-точечный анализатор спектра БПФ (Radix-2 FFT) прямо из PCM-потока без разрешения RECORD_AUDIO",
        "Потоковая перезапись обложек и тегов MP3/FLAC/WAV фиксированными порциями по 64 КБ без загрузки тяжёлых файлов в ОЗУ",
        "Универсальный Экспорт и Импорт (Sonora ↔ SonoraRust): время прослушивания, избранное, плейлисты, настройки, файл иконок для треков без обложек, архив обложек картинками и треки по желанию",
    ]

    update_manifest = {
        "versionName": ver_name,
        "versionCode": ver_code,
        "realBuildCount": 3,
        "title": title,
        "summary": summary,
        "notes": notes,
        "sizeBytes": size_bytes,
        "sha256": sha256_hex,
        "apkUrl": apk_download_url,
        "publishedAt": published_at,
    }
    update_json_bytes = json.dumps(update_manifest, ensure_ascii=False, indent=2).encode("utf-8")
    with open(os.path.join(PROJECT_ROOT, "update-rust.json"), "wb") as uf:
        uf.write(update_json_bytes)

    release_body = f"""### 🦀 SonoraRust `v{ver_name}` — Гибридная версия Sonora с аудио-ядром на Rust

`SonoraRust` имеет отдельное имя пакета **`com.sonora.rust`**, поэтому **устанавливается рядом с обычной `Sonora` (`com.sonora.player`)** на один телефон без перезаписи и конфликтов.

---

### 🔍 Список отличий `SonoraRust` от обычной `Sonora`

| Возможность | Обычная **Sonora (`v1.9.57`)** | **SonoraRust (`v{ver_name}`)** |
|---|---|---|
| **Имя пакета Android** | `com.sonora.player` | `com.sonora.rust` *(ставится параллельно)* |
| **Звуковой движок** | Системный `MediaPlayer` Android | Потоковый `MediaExtractor` + `MediaCodec` (`8/16/24/32-bit`, `Float`, прямой `WAV`) → **`libsonora_rs.so` (Rust)** → `AudioTrack` + авто-резерв `MediaPlayer` |
| **Эквалайзер и обработка звука** | 5-полосный системный эквалайзер + `BassBoost` | **10-полосный Студийный Rust Biquad EQ (`f64`, `31 Гц – 16 кГц`)**, предусилитель `Preamp (-12..+12 дБ)`, генератор суб-гармоник баса, стерео-сцена `M/S (50–200%)`, кроссфид Бауэра для наушников и `True-Peak Pade-tanh Soft Limiter` |
| **Спектральный анализатор** | Плавная огибающая / WebAudio | **Настоящее 1024-точечное БПФ (`Radix-2 FFT`, окно Ханна)** прямо из PCM-потока **без запроса разрешения на микрофон (`RECORD_AUDIO`)** |
| **Вшивание обложек и тегов** | Обработка в памяти JVM | **Потоковый Rust-движок с буфером `64 КБ`** (`MP3 ID3v2.3`, `FLAC VORBIS_COMMENT + PICTURE`, `WAV RIFF/ID3`) — даже тяжёлые FLAC не загружаются целиком в ОЗУ |
| **Поисковый индекс медиатеки** | Фильтрация строк в JS | **Единый непрерывный аренный UTF-8 буфер в Rust** (мгновенный поиск по кириллице и латинице без нагрузки на GC) |
| **Потребление памяти и размер** | `~3.9 МБ` APK | **`{size_bytes / (1024 * 1024):.2f} МБ` APK** (`0` сторонних крейтов, статика аудио-ядра **`~18–20 КБ` ОЗУ**, `0` аллокаций в секунду) |

---

### 📦 Перенос медиатеки, обложек и статистики (`Sonora ↔ SonoraRust`)

В обеих версиях (**«Настройки → Файлы → Перенос данных и Обложек»**) работает единый потоковый формат `.zip`:
- **Без повторного копирования треков** (если музыка уже лежит на телефоне) или **с сохранением самих аудиофайлов по желанию**;
- **Умный режим обложек «Только где ещё нет обложек»** — заполняет недостающие иконки трекам на `SonoraRust`, не затирая уже существующие;
- **Отдельная выгрузка всех иконок просто картинками (`.zip`)** (`Обложки треков/Исполнитель - Трек.jpg`) или отдельным файлом пакета иконок;
- Полный перенос **времени прослушивания**, **счётчиков**, **избранного**, **плейлистов**, **текстов песен** и **настроек плеера** (с авто-адаптацией 5 ↔ 10 полос эквалайзера).

---

- **Исходный код ветки Rust:** [`https://github.com/{REPO}/tree/{BRANCH}`](https://github.com/{REPO}/tree/{BRANCH})
- **Версия:** `{ver_name}` (`versionCode={ver_code}`)
- **Размер APK:** `{size_bytes / (1024 * 1024):.2f} МБ`
- **SHA-256:** `{sha256_hex}`
"""

    sync_rust_branch(pat, ver_name, ver_code, {"update-rust.json": (update_json_bytes, "100644")})

    release = None
    try:
        release = gh_request("GET", f"https://api.github.com/repos/{REPO}/releases/tags/{tag_name}", pat)
    except urllib.error.HTTPError as e:
        if e.code != 404:
            raise

    payload = {
        "tag_name": tag_name,
        "target_commitish": BRANCH,
        "name": f"🦀 SonoraRust v{ver_name} — Студийный 10-полосный Rust DSP и перенос данных",
        "body": release_body,
        "draft": False,
        "prerelease": False,
        "make_latest": "false",
    }

    if release and release.get("id"):
        release = gh_request("PATCH", f"https://api.github.com/repos/{REPO}/releases/{release['id']}", pat, payload)
    else:
        release = gh_request("POST", f"https://api.github.com/repos/{REPO}/releases", pat, payload)

    rel_id = release["id"]
    existing_assets = release.get("assets", [])

    def upload_asset(name, raw_bytes, ctype):
        for a in existing_assets:
            if a.get("name") == name:
                gh_request("DELETE", f"https://api.github.com/repos/{REPO}/releases/assets/{a['id']}", pat)
        up_url = f"https://uploads.github.com/repos/{REPO}/releases/{rel_id}/assets?name=" + urllib.parse.quote(name)
        return gh_request("POST", up_url, pat, raw_bytes, content_type=ctype)

    upload_asset(apk_filename, apk_bytes, "application/vnd.android.package-archive")
    upload_asset("update-rust.json", update_json_bytes, "application/json")

    print(f"✓ Релиз SonoraRust опубликован: https://github.com/{REPO}/releases/tag/{tag_name}")
    print(f"✓ Прямая ссылка APK: {apk_download_url}")
    print(f"✓ SHA-256: {sha256_hex}")


if __name__ == "__main__":
    main()
