#!/usr/bin/env python3
"""
Автоматическая публикация исходного кода и OTA-обновления SonoraRust в GitHub (1000OfDead/Sonora):
1. Синхронизирует ветку `rust` И папку `SonoraRust/` в ветке `main`;
2. Публикует версионный релиз `v2.x.y-rs` (`SonoraRust-v2.x.y-rs.apk` + `update-rust.json`);
3. Обновляет постоянный канал `rust-latest` (`https://github.com/1000OfDead/Sonora/releases/download/rust-latest/update-rust.json`)
   и прикрепляет свежий `update-rust.json` + APK к текущему `Latest` релизу (не затрагивая `update.json` стандартной Sonora),
   чтобы SonoraRust докачивала обновления через GitHub Releases точно так же надёжно и без лимитов, как стандартная версия!
"""
import base64
import concurrent.futures
import datetime
import hashlib
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request

REPO = os.environ.get("SONORA_GITHUB_REPO", "1000OfDead/Sonora")
BRANCH = "rust"
CREDS_FILE = os.path.expanduser("~/.git-credentials")
PROJECT_ROOT = os.path.dirname(os.path.abspath(__file__))
MANIFEST_XML = os.path.join(PROJECT_ROOT, "android", "AndroidManifest.xml")
CHANGELOG_JS = os.path.join(PROJECT_ROOT, "android", "assets", "www", "js", "changelog.js")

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
        "User-Agent": "SonoraRust-OpenSource-Publisher/2.1",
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

    if not to_upload and set(local_files.keys()) == set(existing_shas.keys()):
        print(f"✓ Ветка '{BRANCH}' уже актуальна ({len(final_entries)} файлов)")
        return parent_commit_sha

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
            "message": f"release(rust): SonoraRust v{ver_name} (versionCode={ver_code}) — Native Rust DSP & In-App OTA",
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

    print(f"✓ Ветка '{BRANCH}' опубликована: https://github.com/{REPO}/tree/{BRANCH} (commit {new_sha[:7]})")
    return new_sha


def parse_manifest_version():
    with open(MANIFEST_XML, "r", encoding="utf-8") as f:
        xml = f.read()
    code_m = re.search(r'android:versionCode="(\d+)"', xml)
    name_m = re.search(r'android:versionName="([^"]+)"', xml)
    return int(code_m.group(1)), name_m.group(1)


def parse_latest_changelog(ver_name):
    with open(CHANGELOG_JS, "r", encoding="utf-8") as f:
        js = f.read()
    real_builds = len(re.findall(r'version:\s*"[^"]+"', js))
    idx = js.find(f'version: "{ver_name}"')
    chunk = js[idx : idx + 3500] if idx >= 0 else js[:3500]
    title_m = re.search(r'title:\s*"([^"]+)"', chunk)
    sum_m = re.search(r'summary:\s*"([^"]+)"', chunk)
    labels = re.findall(r'label:\s*"([^"]+)"\s*,\s*text:\s*"([^"]+)"', chunk)
    title = title_m.group(1) if title_m else f"SonoraRust v{ver_name}"
    summary = sum_m.group(1) if sum_m else ""
    notes = [f"{lbl}: {txt}" for lbl, txt in labels[:6]]
    return title, summary, notes, real_builds


def upsert_release_and_assets(pat, tag_name, target_branch, name, body, prerelease, assets_to_upload, remove_old_rust_apks=False):
    release = None
    try:
        release = gh_request("GET", f"https://api.github.com/repos/{REPO}/releases/tags/{tag_name}", pat)
    except urllib.error.HTTPError as e:
        if e.code != 404:
            raise

    payload = {
        "tag_name": tag_name,
        "target_commitish": target_branch,
        "name": name,
        "body": body,
        "draft": False,
        "prerelease": prerelease,
        "make_latest": "false",
    }

    if release and release.get("id"):
        release = gh_request("PATCH", f"https://api.github.com/repos/{REPO}/releases/{release['id']}", pat, payload)
    else:
        release = gh_request("POST", f"https://api.github.com/repos/{REPO}/releases", pat, payload)

    rel_id = release["id"]
    existing_assets = release.get("assets", [])
    upload_names = {n for n, _, _ in assets_to_upload}

    for a in existing_assets:
        aname = a.get("name", "")
        if aname in upload_names or (remove_old_rust_apks and aname.startswith("SonoraRust-") and aname.endswith(".apk")):
            gh_request("DELETE", f"https://api.github.com/repos/{REPO}/releases/assets/{a['id']}", pat)

    for asset_name, raw_bytes, ctype in assets_to_upload:
        up_url = f"https://uploads.github.com/repos/{REPO}/releases/{rel_id}/assets?name=" + urllib.parse.quote(asset_name)
        gh_request("POST", up_url, pat, raw_bytes, content_type=ctype)

    return release


def main():
    if len(sys.argv) < 2:
        print("Usage: publish-rust-github.py <path-to-SonoraRust-apk>")
        sys.exit(1)

    apk_path = sys.argv[1]
    pat = load_pat()
    if not pat:
        print("[GitHub OTA] Пропуск: GITHUB_PAT не задан.")
        return

    ver_code, ver_name = parse_manifest_version()
    title, summary, notes, real_builds = parse_latest_changelog(ver_name)
    tag_name = f"v{ver_name}"
    apk_filename = f"SonoraRust-v{ver_name}.apk"

    with open(apk_path, "rb") as f:
        apk_bytes = f.read()
    sha256_hex = hashlib.sha256(apk_bytes).hexdigest()
    size_bytes = len(apk_bytes)
    published_at = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    apk_download_url = f"https://github.com/{REPO}/releases/download/{tag_name}/{apk_filename}"

    update_manifest = {
        "versionName": ver_name,
        "versionCode": ver_code,
        "realBuildCount": real_builds,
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

    release_body = f"""### 🦀 SonoraRust `v{ver_name}` — {title}

{summary}

---

### 🔍 Список отличий `SonoraRust` от обычной `Sonora`

| Возможность | Обычная **Sonora (`com.sonora.player`)** | **SonoraRust (`com.sonora.rust`, `v{ver_name}`)** |
|---|---|---|
| **Пакет Android** | `com.sonora.player` | `com.sonora.rust` *(устанавливается параллельно)* |
| **Звуковой движок** | Системный `MediaPlayer` | Потоковый `MediaExtractor` + `MediaCodec` (`8/16/24/32-bit`, `Float`, прямой `WAV`) → **`libsonora_rs.so` (Rust)** → `AudioTrack` + авто-резерв `MediaPlayer` |
| **Эквалайзер и DSP** | 5-полосный системный эквалайзер + `BassBoost` | **10-полосный Студийный Rust Biquad EQ (`f64`, `31 Гц – 16 кГц`)**, `Preamp (-12..+12 дБ)`, суб-бас гармоники, стерео `M/S (50–200%)`, кроссфид Бауэра и мягкий анти-клиппер `True-Peak Pade-tanh` |
| **Спектральный анализатор** | Огибающая / WebAudio | **Реальное 1024-точечное БПФ (`Radix-2 FFT`, окно Ханна)** прямо из PCM-буфера **без разрешения на микрофон (`RECORD_AUDIO`)** |
| **Запись обложек и тегов** | Через память JVM | **Потоковый Rust-движок чанками по `64 КБ`** (`MP3 ID3v2.3`, `FLAC VORBIS_COMMENT + PICTURE`, `WAV RIFF/ID3`) |
| **Поисковый индекс** | Поиск строк в JS | **Непрерывный аренный UTF-8 буфер в Rust** (`0` нагрузки на GC) |
| **Память и размер** | `~3.8 МБ` APK | **`{size_bytes / (1024 * 1024):.2f} МБ` APK** (`0` сторонних крейтов, статика DSP-ядра **`~18–20 КБ` ОЗУ**, `0` аллокаций/сек) |
| **Автообновление (OTA)** | Каскад `GitHub Releases` (`update.json`) | **Такой же каскад `GitHub Releases` (`rust-latest` / `update-rust.json`)** с прямой докачкой APK и запуском системного установщика Android |

- **Исходный код в `main`:** [`https://github.com/{REPO}/tree/main/SonoraRust`](https://github.com/{REPO}/tree/main/SonoraRust)
- **Документ со списком отличий:** [`SONORA_RUST_DIFFERENCES.md`](https://github.com/{REPO}/blob/main/SONORA_RUST_DIFFERENCES.md)
- **Версия:** `{ver_name}` (`versionCode={ver_code}`)
- **Размер APK:** `{size_bytes / (1024 * 1024):.2f} МБ`
- **SHA-256:** `{sha256_hex}`
"""

    # 1. Sync `rust` branch
    rust_commit_sha = sync_rust_branch(pat, ver_name, ver_code, {"update-rust.json": (update_json_bytes, "100644")})

    # 2. Mirror SonoraRust/ onto `main` branch via sonora-player/publish-github-release.py if present
    main_pub = "/home/user/sonora-player/publish-github-release.py"
    if os.path.isfile(main_pub):
        env = os.environ.copy()
        env["SONORA_COMMIT_MSG"] = f"release(SonoraRust): SonoraRust v{ver_name} (versionCode={ver_code}) — In-App OTA & Rust Audio Core"
        subprocess.run(["python3", main_pub, "--sync-code-only"], env=env, check=True)

    # 3. Publish versioned release v2.x.y-rs
    upsert_release_and_assets(
        pat,
        tag_name=tag_name,
        target_branch=BRANCH,
        name=f"🦀 SonoraRust v{ver_name} — {title[:68]}",
        body=release_body,
        prerelease=False,
        assets_to_upload=[
            (apk_filename, apk_bytes, "application/vnd.android.package-archive"),
            ("update-rust.json", update_json_bytes, "application/json"),
        ],
    )

    # 4. Update permanent zero-rate-limit rolling OTA channel `rust-latest` (on github.com/releases/download/rust-latest/update-rust.json)
    #    Move tag `rust-latest` to latest rust_commit_sha if it already exists
    try:
        gh_request(
            "PATCH",
            f"https://api.github.com/repos/{REPO}/git/refs/tags/rust-latest",
            pat,
            {"sha": rust_commit_sha, "force": True},
        )
    except urllib.error.HTTPError:
        pass

    upsert_release_and_assets(
        pat,
        tag_name="rust-latest",
        target_branch=BRANCH,
        name=f"🦀 SonoraRust Rolling OTA Channel (актуальная: v{ver_name})",
        body=f"Постоянный релизный канал автообновления (OTA) для **SonoraRust** (`com.sonora.rust`). Актуальная сборка: **`v{ver_name}`** (`versionCode={ver_code}`).",
        prerelease=True,
        assets_to_upload=[
            ("update-rust.json", update_json_bytes, "application/json"),
            (apk_filename, apk_bytes, "application/vnd.android.package-archive"),
        ],
        remove_old_rust_apks=True,
    )

    # 5. Also refresh `update-rust.json` + latest SonoraRust APK on the current `Latest` release so front-page & fallback step 2 stay current
    try:
        latest_rel = gh_request("GET", f"https://api.github.com/repos/{REPO}/releases/latest", pat)
        lat_id = latest_rel["id"]
        for a in latest_rel.get("assets", []):
            aname = a.get("name", "")
            if aname == "update-rust.json" or (aname.startswith("SonoraRust-") and aname.endswith(".apk")):
                gh_request("DELETE", f"https://api.github.com/repos/{REPO}/releases/assets/{a['id']}", pat)
        for asset_name, raw_b, ctype in [
            (apk_filename, apk_bytes, "application/vnd.android.package-archive"),
            ("update-rust.json", update_json_bytes, "application/json"),
        ]:
            up_url = f"https://uploads.github.com/repos/{REPO}/releases/{lat_id}/assets?name=" + urllib.parse.quote(asset_name)
            gh_request("POST", up_url, pat, raw_b, content_type=ctype)
    except Exception as e:
        print(f"[Warn] Не удалось обновить доп. ассет в Latest: {e}")

    print(f"✓ Релиз SonoraRust опубликован: https://github.com/{REPO}/releases/tag/{tag_name}")
    print(f"✓ Канал OTA rust-latest: https://github.com/{REPO}/releases/download/rust-latest/update-rust.json")
    print(f"✓ Прямая ссылка APK: {apk_download_url}")
    print(f"✓ SHA-256: {sha256_hex}")


if __name__ == "__main__":
    main()
