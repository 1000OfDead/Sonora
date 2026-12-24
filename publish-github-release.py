#!/usr/bin/env python3
"""
Автоматическая синхронизация открытого исходного кода Sonora в ветку `main`
и публикация сборок APK + update.json в GitHub Releases (1000OfDead/Sonora).
Токен читается из переменной окружения GITHUB_PAT или локального ~/.git-credentials
(никогда не попадает ни в репозиторий, ни в APK).
"""
import base64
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

REPO = os.environ.get("SONORA_GITHUB_REPO", "1000OfDead/Sonora")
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
        "User-Agent": "Sonora-OpenSource-Publisher/1.1",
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
    """
    Возвращает словарь {rel_posix_path: (raw_bytes, git_mode)} для всех открытых
    исходных файлов проекта (без ключей подписи, кэшей и бинарных сборок APK).
    """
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
            is_exec = fname.endswith(".sh") or os.access(full_path, os.X_OK)
            # Keep regular text/image files 100644, shell scripts 100755
            mode = "100755" if fname.endswith(".sh") else ("100755" if is_exec and fname.endswith(".py") else "100644")
            collected[rel_path] = (raw, mode)

    if extra_files:
        for rel_path, (raw, mode) in extra_files.items():
            collected[rel_path] = (raw, mode)

    # Also mirror /home/user/SonoraRust into SonoraRust/ on main so both editions
    # are directly visible in the default branch of 1000OfDead/Sonora
    rust_dir = "/home/user/SonoraRust"
    if os.path.isdir(rust_dir):
        for root, dirs, files in os.walk(rust_dir):
            dirs[:] = sorted(d for d in dirs if d not in EXCLUDED_DIRS)
            for fname in sorted(files):
                full_path = os.path.join(root, fname)
                sub_rel = os.path.relpath(full_path, rust_dir).replace(os.sep, "/")
                if not should_include_file(sub_rel):
                    continue
                with open(full_path, "rb") as rf:
                    raw = rf.read()
                is_exec = fname.endswith(".sh") or os.access(full_path, os.X_OK)
                mode = "100755" if fname.endswith(".sh") else ("100755" if is_exec and fname.endswith(".py") else "100644")
                collected[f"SonoraRust/{sub_rel}"] = (raw, mode)

    return collected


def sync_source_tree_to_github(pat, ver_name, ver_code, extra_files=None, custom_message=None):
    files_map = collect_project_files(extra_files=extra_files)

    ref_info = gh_request("GET", f"https://api.github.com/repos/{REPO}/git/ref/heads/main", pat)
    head_commit_sha = ref_info["object"]["sha"]
    commit_info = gh_request("GET", f"https://api.github.com/repos/{REPO}/git/commits/{head_commit_sha}", pat)
    base_tree_sha = commit_info["tree"]["sha"]
    tree_info = gh_request(
        "GET",
        f"https://api.github.com/repos/{REPO}/git/trees/{base_tree_sha}?recursive=1",
        pat,
    )

    remote_blobs = {}
    remote_modes = {}
    for item in tree_info.get("tree", []):
        if item.get("type") == "blob":
            remote_blobs[item["path"]] = item["sha"]
            remote_modes[item["path"]] = item.get("mode", "100644")

    to_upload = []
    final_entries = {}
    for rel_path, (raw, mode) in sorted(files_map.items()):
        local_sha = git_blob_sha1(raw)
        if remote_blobs.get(rel_path) == local_sha:
            final_entries[rel_path] = (local_sha, mode)
        else:
            to_upload.append((rel_path, raw, mode))

    same_paths = set(files_map.keys()) == set(remote_blobs.keys())
    same_modes = all(remote_modes.get(p) == m for p, (_, m) in files_map.items())
    if not to_upload and same_paths and same_modes:
        print(f"✓ Исходный код в {REPO}@main уже полностью синхронизирован ({len(files_map)} файлов).")
        return head_commit_sha

    print(
        f"[Git Sync] Выгрузка исходного кода в {REPO}@main: "
        f"всего файлов {len(files_map)}, новых/изменённых блобов {len(to_upload)}..."
    )

    def upload_one(entry):
        rel_path, raw, mode = entry
        res = gh_request(
            "POST",
            f"https://api.github.com/repos/{REPO}/git/blobs",
            pat,
            {
                "content": base64.b64encode(raw).decode("ascii"),
                "encoding": "base64",
            },
        )
        return rel_path, res["sha"], mode

    if to_upload:
        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
            futures = [pool.submit(upload_one, item) for item in to_upload]
            for fut in concurrent.futures.as_completed(futures):
                rel_path, blob_sha, mode = fut.result()
                final_entries[rel_path] = (blob_sha, mode)

    tree_payload = [
        {
            "path": rel_path,
            "mode": mode,
            "type": "blob",
            "sha": blob_sha,
        }
        for rel_path, (blob_sha, mode) in sorted(final_entries.items())
    ]

    created_tree = gh_request(
        "POST",
        f"https://api.github.com/repos/{REPO}/git/trees",
        pat,
        {"tree": tree_payload},
    )
    commit_msg = custom_message or f"release: Sonora v{ver_name} (build #{ver_code}) — full open-source sync"
    created_commit = gh_request(
        "POST",
        f"https://api.github.com/repos/{REPO}/git/commits",
        pat,
        {
            "message": commit_msg,
            "tree": created_tree["sha"],
            "parents": [head_commit_sha],
        },
    )
    new_commit_sha = created_commit["sha"]
    gh_request(
        "PATCH",
        f"https://api.github.com/repos/{REPO}/git/refs/heads/main",
        pat,
        {"sha": new_commit_sha, "force": False},
    )
    print(f"✓ Код опубликован в https://github.com/{REPO} (commit {new_commit_sha[:7]}, файлов: {len(tree_payload)})")
    return new_commit_sha


def parse_manifest_version():
    with open(MANIFEST_XML, "r", encoding="utf-8") as f:
        xml = f.read()
    code_m = re.search(r'android:versionCode="(\d+)"', xml)
    name_m = re.search(r'android:versionName="([^"]+)"', xml)
    if not code_m or not name_m:
        raise RuntimeError("Не удалось прочитать versionCode/versionName из AndroidManifest.xml")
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
    title = title_m.group(1) if title_m else f"Sonora v{ver_name}"
    summary = sum_m.group(1) if sum_m else ""
    notes = [f"{lbl}: {txt}" for lbl, txt in labels[:6]]
    return title, summary, notes, real_builds


def main():
    if len(sys.argv) < 2:
        print("Usage: publish-github-release.py <path-to-apk | --sync-code-only>")
        sys.exit(1)

    pat = load_pat()
    if not pat:
        print("[GitHub OTA] Пропуск автопубликации: токен GITHUB_PAT не задан.")
        return

    ver_code, ver_name = parse_manifest_version()

    if sys.argv[1] == "--sync-code-only":
        extra = {}
        for candidate in (os.path.join(PROJECT_ROOT, "update.json"), "/home/user/update.json"):
            if os.path.isfile(candidate):
                with open(candidate, "rb") as uf:
                    extra["update.json"] = (uf.read(), "100644")
                break
        sync_source_tree_to_github(
            pat,
            ver_name,
            ver_code,
            extra_files=extra,
            custom_message=os.environ.get(
                "SONORA_COMMIT_MSG",
                f"feat(open-source): publish full Sonora v{ver_name} + SonoraRust source code (GPL-3.0)",
            ),
        )
        return

    apk_path = sys.argv[1]
    if not os.path.isfile(apk_path):
        print(f"[GitHub OTA] APK не найден: {apk_path}")
        sys.exit(1)

    title, summary, notes, real_builds = parse_latest_changelog(ver_name)
    apk_filename = f"Sonora-v{ver_name}.apk"
    tag_name = f"v{ver_name}"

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
    for out_manifest in (os.path.join(PROJECT_ROOT, "update.json"), "/home/user/update.json"):
        try:
            if os.path.isdir(os.path.dirname(out_manifest)):
                with open(out_manifest, "wb") as uf:
                    uf.write(update_json_bytes)
        except Exception:
            pass

    md_lines = [
        f"### {title}",
        "",
        summary,
        "",
        "#### Что нового:",
    ]
    for n in notes:
        md_lines.append(f"- {n}")
    md_lines.extend([
        "",
        f"- **Версия:** `{ver_name}` (реальная сборка `#{real_builds}`, `versionCode={ver_code}`)",
        f"- **Размер APK:** `{size_bytes / (1024 * 1024):.2f} МБ`",
        f"- **SHA-256:** `{sha256_hex}`",
    ])
    release_body = "\n".join(md_lines)

    print(f"[7/7] Синхронизация кода и публикация релиза {tag_name} (сборка #{real_builds}, versionCode={ver_code}) в GitHub ({REPO})...")

    try:
        # 1. Sync full open-source project tree + update.json to 'main'
        sync_source_tree_to_github(
            pat,
            ver_name,
            ver_code,
            extra_files={"update.json": (update_json_bytes, "100644")},
            custom_message=f"release: Sonora v{ver_name} (build #{real_builds}, versionCode={ver_code})",
        )

        # 2. Create or update GitHub Release for tag_name
        release = None
        try:
            release = gh_request(
                "GET",
                f"https://api.github.com/repos/{REPO}/releases/tags/{tag_name}",
                pat,
            )
        except urllib.error.HTTPError as e:
            if e.code != 404:
                raise

        if release and release.get("id"):
            rel_id = release["id"]
            release = gh_request(
                "PATCH",
                f"https://api.github.com/repos/{REPO}/releases/{rel_id}",
                pat,
                {
                    "tag_name": tag_name,
                    "name": f"Sonora v{ver_name} — {title[:72]}",
                    "body": release_body,
                    "draft": False,
                    "prerelease": False,
                    "make_latest": "true",
                },
            )
        else:
            release = gh_request(
                "POST",
                f"https://api.github.com/repos/{REPO}/releases",
                pat,
                {
                    "tag_name": tag_name,
                    "target_commitish": "main",
                    "name": f"Sonora v{ver_name} — {title[:72]}",
                    "body": release_body,
                    "draft": False,
                    "prerelease": False,
                    "make_latest": "true",
                },
            )

        rel_id = release["id"]
        existing_assets = release.get("assets", [])

        def upload_or_replace_asset(asset_name, payload_bytes, ctype):
            for a in existing_assets:
                if a.get("name") == asset_name:
                    gh_request("DELETE", f"https://api.github.com/repos/{REPO}/releases/assets/{a['id']}", pat)
            up_url = (
                f"https://uploads.github.com/repos/{REPO}/releases/{rel_id}/assets?name="
                + urllib.parse.quote(asset_name)
            )
            return gh_request("POST", up_url, pat, payload_bytes, content_type=ctype)

        upload_or_replace_asset(apk_filename, apk_bytes, "application/vnd.android.package-archive")
        upload_or_replace_asset("update.json", update_json_bytes, "application/json")
        rust_manifest_path = "/home/user/SonoraRust/update-rust.json"
        if os.path.isfile(rust_manifest_path):
            with open(rust_manifest_path, "rb") as rmf:
                upload_or_replace_asset("update-rust.json", rmf.read(), "application/json")

        print(f"✓ Релиз опубликован: https://github.com/{REPO}/releases/tag/{tag_name}")
        print(f"✓ Прямая ссылка APK: {apk_download_url}")
        print(f"✓ SHA-256: {sha256_hex}")
    except urllib.error.HTTPError as e:
        err_body = ""
        try:
            err_body = e.read().decode("utf-8", errors="ignore")
        except Exception:
            pass
        print(f"[GitHub OTA] Ошибка GitHub API для {REPO} (HTTP {e.code}: {err_body})")


if __name__ == "__main__":
    main()
