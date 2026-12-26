"""ICTC ProClip Studio — Versioning & GitHub Releases Auto-Updater."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path
from typing import Any, Dict, Tuple

import httpx

ROOT_DIR = Path(sys.executable).resolve().parent if getattr(sys, "frozen", False) else Path(__file__).resolve().parent.parent
VERSION_FILE = ROOT_DIR / "version.json"


def read_version_info() -> Dict[str, Any]:
    if VERSION_FILE.exists():
        try:
            return json.loads(VERSION_FILE.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {
        "app_name": "ICTC ProClip Studio",
        "version": "1.0.0",
        "build_date": "2026-12-26",
        "publisher": "ICTC Technology",
        "github_repo": "huyictc-source/ICTC-ProClip-Studio",
        "trial_days": 7,
    }


def _parse_semver(v: str) -> Tuple[int, int, int]:
    cleaned = (v or "0.0.0").strip().lstrip("vV")
    parts = cleaned.split(".")
    nums = []
    for p in parts[:3]:
        digits = "".join(ch for ch in p if ch.isdigit())
        nums.append(int(digits) if digits else 0)
    while len(nums) < 3:
        nums.append(0)
    return (nums[0], nums[1], nums[2])


async def check_for_updates() -> Dict[str, Any]:
    info = read_version_info()
    current = info.get("version", "1.0.0")
    repo = info.get("github_repo", "huyictc-source/ICTC-ProClip-Studio")
    api_url = f"https://api.github.com/repos/{repo}/releases/latest"

    result = {
        "app_name": info.get("app_name", "ICTC ProClip Studio"),
        "current_version": current,
        "latest_version": current,
        "has_update": False,
        "github_repo": repo,
        "release_url": f"https://github.com/{repo}/releases",
        "release_notes": "Bạn đang dùng phiên bản mới nhất.",
        "download_url": "",
        "can_git_pull": (ROOT_DIR / ".git").exists(),
        "checked_ok": False,
    }

    try:
        async with httpx.AsyncClient(timeout=8.0, follow_redirects=True) as client:
            r = await client.get(api_url, headers={"Accept": "application/vnd.github+json"})
            if r.status_code == 200:
                data = r.json()
                tag = str(data.get("tag_name") or current)
                latest = tag.lstrip("vV")
                result["latest_version"] = latest
                result["has_update"] = _parse_semver(latest) > _parse_semver(current)
                result["release_url"] = data.get("html_url") or result["release_url"]
                result["release_notes"] = (data.get("body") or "Bản phát hành mới trên GitHub.").strip()[:600]
                assets = data.get("assets") or []
                if assets:
                    result["download_url"] = assets[0].get("browser_download_url") or ""
                result["checked_ok"] = True
            elif r.status_code == 404:
                result["checked_ok"] = True
                result["release_notes"] = "Chưa có bản phát hành mới hơn trên GitHub Releases."
    except Exception as exc:
        result["release_notes"] = f"Không kiểm tra được cập nhật (offline): {exc}"

    return result


def apply_git_update() -> Dict[str, Any]:
    """Pull latest release from GitHub if running in a git-tracked PC installation."""
    if not (ROOT_DIR / ".git").exists():
        return {"ok": False, "detail": "Ứng dụng không cài qua Git. Vui lòng tải bản cài mới từ GitHub Releases."}
    proc = subprocess.run(
        ["git", "pull", "--ff-only"],
        cwd=str(ROOT_DIR),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        timeout=60,
    )
    out = proc.stdout.decode("utf-8", errors="ignore").strip()
    err = proc.stderr.decode("utf-8", errors="ignore").strip()
    if proc.returncode != 0:
        return {"ok": False, "detail": err or out or "git pull thất bại."}
    return {"ok": True, "output": out or "Đã đồng bộ mã nguồn mới nhất từ GitHub."}
