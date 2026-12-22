#!/usr/bin/env python3
"""从 GitHub Releases 同步群晖 SPK 套件清单到 spk/manifest.json，供 Cloudflare Pages Functions 套件源读取。"""

from datetime import datetime, timezone
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen
import hashlib
import json
import os
import re
import sys

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUTPUT = ROOT / "spk" / "manifest.json"
RELEASES_API = "https://api.github.com/repos/margrop/wrong-notebook/releases?per_page=10"
SOURCE_URL = "https://www.ponynote.com/spk/"
REPOSITORY = "margrop/wrong-notebook"
OS_MIN_VER = "7.2.1-69057"

VERSION_PATTERN = re.compile(r"^(\d{4})\.(\d{1,2})\.(\d{1,2})(?:-(\d+))?$")

ARCHS = {
    "x86_64": {
        "label": "x86_64 (Intel / AMD)",
        "aliases": [
            "x86_64", "apollolake", "avoton", "braswell", "broadwell",
            "broadwellnk", "broadwellnkv2", "broadwellntb", "broadwellntbap",
            "bromolow", "cedarview", "coffeelake", "denverton", "epyc7002",
            "geminilake", "geminilakenk", "grantley", "icelaked", "kvmx64",
            "purley", "r1000", "r1000nk", "skylaked", "v1000", "v1000nk",
        ],
    },
    "arm64": {
        "label": "ARM64 (ARMv8)",
        "aliases": [
            "armv8", "aarch64", "rtd1296", "rtd1619", "rtd1619b", "armada37xx",
        ],
    },
}


def synology_version(raw: str) -> str:
    """与主仓库 scripts/package/nas-version.mjs 保持一致：正式版补 -9999，预览版保留 -n。"""
    version = raw[1:] if raw.startswith("v") else raw
    match = VERSION_PATTERN.match(version)
    if not match:
        raise ValueError(f"无法识别的版本号：{version}")
    year, month, day, preview = match.groups()
    feature = f"{year}.{int(month)}.{int(day)}"
    return f"{feature}-{preview if preview is not None else '9999'}"


def detect_arch(filename: str) -> str:
    match = re.search(r"-([A-Za-z0-9_]+)\.spk$", filename, re.IGNORECASE)
    if not match:
        return "noarch"
    suffix = match.group(1).lower()
    if suffix in {"x86_64", "x64", "amd64"}:
        return "x86_64"
    if suffix in {"arm64", "armv8", "aarch64"}:
        return "arm64"
    return "noarch"


def github_headers() -> dict[str, str]:
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "Mozilla/5.0 (compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)",
    }
    token = os.environ.get("GITHUB_TOKEN", "").strip()
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return headers


def fetch_releases() -> list[dict]:
    req = Request(RELEASES_API, headers=github_headers())
    with urlopen(req, timeout=20) as resp:
        data = json.loads(resp.read().decode("utf-8"))
        return data if isinstance(data, list) else []


def load_cached_md5(manifest_path: Path) -> dict[tuple[str, str, int], str]:
    if not manifest_path.is_file():
        return {}
    try:
        data = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    cache: dict[tuple[str, str, int], str] = {}
    for build in data.get("builds", []):
        tag = str(build.get("tag") or "")
        filename = str(build.get("filename") or "")
        size = int(build.get("size") or 0)
        md5 = str(build.get("md5") or "")
        if tag and filename and size > 0 and len(md5) == 32:
            cache[(tag, filename, size)] = md5
    return cache


def compute_remote_md5(url: str) -> str:
    req = Request(url, headers={"User-Agent": github_headers()["User-Agent"]})
    digest = hashlib.md5()
    with urlopen(req, timeout=180) as resp:
        while True:
            chunk = resp.read(1024 * 1024)
            if not chunk:
                break
            digest.update(chunk)
    return digest.hexdigest()


def select_target_releases(releases: list[dict]) -> list[dict]:
    """选取最新正式版，以及比它更新的最新预览版（若有），供 stable 与 beta 通道使用。"""
    selected: list[dict] = []
    latest_stable: dict | None = None
    latest_beta: dict | None = None

    for rel in releases:
        if rel.get("draft"):
            continue
        assets = [a for a in rel.get("assets", []) if str(a.get("name", "")).endswith(".spk")]
        if not assets:
            continue
        tag = str(rel.get("tag_name") or "").strip()
        if not VERSION_PATTERN.match(tag[1:] if tag.startswith("v") else tag):
            continue
        is_beta = bool(rel.get("prerelease")) or bool(re.search(r"-\d+$", tag))
        if is_beta:
            if latest_beta is None and latest_stable is None:
                latest_beta = rel
        else:
            if latest_stable is None:
                latest_stable = rel
                break

    if latest_stable is not None:
        selected.append(latest_stable)
    if latest_beta is not None:
        selected.append(latest_beta)
    return selected


def build_spk_manifest(releases: list[dict], md5_cache: dict[tuple[str, str, int], str]) -> dict:
    target_releases = select_target_releases(releases)
    if not target_releases:
        raise ValueError("未在 GitHub Releases 中找到包含 .spk 资产的发布版本")

    builds: list[dict] = []
    for rel in target_releases:
        tag = str(rel.get("tag_name") or "").strip()
        release_version = tag[1:] if tag.startswith("v") else tag
        spk_ver = synology_version(release_version)
        is_beta = bool(rel.get("prerelease")) or bool(re.search(r"-\d+$", release_version))
        published_at = str(rel.get("published_at") or "").strip()

        spk_assets = [a for a in rel.get("assets", []) if str(a.get("name", "")).endswith(".spk")]
        for asset in spk_assets:
            filename = str(asset["name"])
            size = int(asset["size"])
            download_url = str(asset["browser_download_url"])
            arch = detect_arch(filename)
            arch_meta = ARCHS.get(arch)

            cache_key = (tag, filename, size)
            md5 = md5_cache.get(cache_key)
            if not md5:
                print(f"计算 {filename} 的 MD5 校验和（{size / (1024 * 1024):.1f} MB）...", flush=True)
                md5 = compute_remote_md5(download_url)

            builds.append({
                "package": "wrongnotebook",
                "version": spk_ver,
                "releaseVersion": release_version,
                "tag": tag,
                "beta": is_beta,
                "arch": arch,
                "archLabel": arch_meta["label"] if arch_meta else "All Architectures (noarch)",
                "osMinVer": OS_MIN_VER,
                "filename": filename,
                "link": download_url,
                "md5": md5,
                "size": size,
                "publishedAt": published_at,
            })

    arch_order = {"x86_64": 0, "arm64": 1, "noarch": 2}
    builds.sort(key=lambda b: (b["beta"], arch_order.get(b["arch"], 99), b["filename"]))

    icon_std = f"{SOURCE_URL}icons/PACKAGE_ICON.PNG"
    icon_ret = f"{SOURCE_URL}icons/PACKAGE_ICON_256.PNG"

    return {
        "schemaVersion": 1,
        "generatedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "source": {
            "name": "小马错题本 群晖套件源",
            "nameEn": "PonyNote Synology Package Source",
            "url": SOURCE_URL,
            "repository": REPOSITORY,
            "maintainer": "margrop",
            "maintainerUrl": f"https://github.com/{REPOSITORY}",
            "distributor": "margrop",
            "distributorUrl": f"https://github.com/{REPOSITORY}",
        },
        "package": {
            "id": "wrongnotebook",
            "displayName": {
                "default": "小马错题本",
                "chs": "小马错题本",
                "cht": "小马错题本",
                "enu": "PonyNote",
            },
            "description": {
                "default": "面向中小学生的智能错题本与试卷整理工具，基于 Container Manager 运行 Docker 镜像，默认访问端口 39300。",
                "chs": "面向中小学生的智能错题本与试卷整理工具，基于 Container Manager 运行 Docker 镜像，默认访问端口 39300。",
                "cht": "面向中小学生的智能错题本与试卷整理工具，基于 Container Manager 运行 Docker 镜像，默认访问端口 39300。",
                "enu": "AI-powered error notebook and exam review tool for students. Runs via Container Manager on port 39300.",
            },
            "osMinVer": OS_MIN_VER,
            "deppkgs": {
                "ContainerManager": {"min": "20.10.23-1432"},
            },
            "flags": {
                "startable": "yes",
                "qinst": False,
                "qstart": False,
                "qupgrade": True,
            },
            "thumbnail": [icon_std, icon_std, icon_std],
            "thumbnailRetina": [icon_ret, icon_ret],
            "snapshot": [],
        },
        "archs": ARCHS,
        "builds": builds,
    }


def main() -> int:
    output = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_OUTPUT
    cache = load_cached_md5(output)
    try:
        releases = fetch_releases()
        manifest = build_spk_manifest(releases, cache)
    except (URLError, TimeoutError, OSError, ValueError, json.JSONDecodeError) as exc:
        if output.is_file():
            print(f"同步群晖 SPK 清单失败（{exc}），保留现有 {output}", file=sys.stderr)
            return 0
        print(f"同步群晖 SPK 清单失败且不存在回退文件：{exc}", file=sys.stderr)
        return 1

    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"已更新 {output.relative_to(ROOT)}：{len(manifest['builds'])} 个 SPK 套件条目")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
