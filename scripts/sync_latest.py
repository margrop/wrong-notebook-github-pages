#!/usr/bin/env python3
"""从 GitHub Releases 同步最新正式版清单到 latest.json，供应用内更新提醒读取。"""

from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen
import json
import os
import re
import sys

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUTPUT = ROOT / "latest.json"
RELEASE_API = "https://api.github.com/repos/margrop/wrong-notebook/releases/latest"
DOWNLOAD_URL = "https://www.ponynote.com/download/"
MAX_HIGHLIGHTS = 5


def extract_highlights(body: str) -> list[str]:
    """从 Release 说明中提取前几条核心功能亮点。"""
    if not body:
        return []
    lines = body.splitlines()
    # 优先截取「新功能」段落下的条目，若无则回退到全文条目
    feature_lines: list[str] = []
    in_feature_section = False
    for raw in lines:
        stripped = raw.strip()
        if re.match(r"^#{1,4}\s*", stripped) or stripped.startswith(("✨", "🛠", "🐛", "⚡", "📝")):
            if "新功能" in stripped or "Features" in stripped or stripped.startswith("✨"):
                in_feature_section = True
                continue
            if in_feature_section:
                break
        if in_feature_section:
            feature_lines.append(stripped)

    candidates = feature_lines if feature_lines else [line.strip() for line in lines]
    highlights: list[str] = []
    for line in candidates:
        match = re.match(r"^[-*]\s+(.+)$", line)
        if not match:
            continue
        item = match.group(1).strip()
        # 去掉末尾 PR 链接或 commit hash 等冗余信息
        item = re.sub(r"\s*\(\[#\d+\]\([^)]+\)\)\s*$", "", item)
        item = re.sub(r"\s*\[[^\]]+\]\([^)]+\)\s*$", "", item)
        item = re.sub(r"\s*\(#\d+\)\s*$", "", item).strip()
        if item and item not in highlights:
            highlights.append(item)
        if len(highlights) >= MAX_HIGHLIGHTS:
            break
    return highlights


def build_manifest(release: dict) -> dict:
    tag = str(release.get("tag_name") or "").strip()
    version = tag[1:] if tag.startswith("v") else tag
    if not version:
        raise ValueError("Release 缺少有效的 tag_name")
    published_at = str(release.get("published_at") or "").strip()
    release_url = str(release.get("html_url") or f"https://github.com/margrop/wrong-notebook/releases/tag/{tag}").strip()
    highlights = extract_highlights(str(release.get("body") or ""))
    return {
        "version": version,
        "tag": tag,
        "publishedAt": published_at,
        "downloadUrl": DOWNLOAD_URL,
        "releaseUrl": release_url,
        "highlights": highlights,
    }


def fetch_latest_release() -> dict:
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "wrong-notebook-pages-sync",
    }
    token = os.environ.get("GITHUB_TOKEN", "").strip()
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = Request(RELEASE_API, headers=headers)
    with urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main() -> int:
    output = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_OUTPUT
    try:
        release = fetch_latest_release()
        manifest = build_manifest(release)
    except (URLError, TimeoutError, OSError, ValueError, json.JSONDecodeError) as exc:
        if output.is_file():
            print(f"同步最新正式版失败（{exc}），保留现有 {output.name}", file=sys.stderr)
            return 0
        print(f"同步最新正式版失败且不存在回退文件：{exc}", file=sys.stderr)
        return 1

    output.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"已更新 {output.name}：{manifest['tag']}（{len(manifest['highlights'])} 条亮点）")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
