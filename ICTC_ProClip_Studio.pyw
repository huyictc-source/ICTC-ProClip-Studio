"""ICTC ProClip Studio — Windows PC Desktop Application Launcher (Single-Port Native Window)."""

from __future__ import annotations

import os
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND_DIR = ROOT / "backend"
VENV_PY = BACKEND_DIR / ".venv" / "Scripts" / "python.exe"
APP_URL = "http://127.0.0.1:8001"


def _is_server_ready() -> bool:
    try:
        with urllib.request.urlopen(f"{APP_URL}/api/health", timeout=1.2) as r:
            return r.status == 200
    except Exception:
        return False


def _find_edge_or_chrome() -> str | None:
    candidates = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    ]
    for path in candidates:
        if os.path.exists(path):
            return path
    return None


def main() -> None:
    server_proc = None
    if not _is_server_ready():
        py_exe = str(VENV_PY) if VENV_PY.exists() else sys.executable
        creation_flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        server_proc = subprocess.Popen(
            [py_exe, "main.py"],
            cwd=str(BACKEND_DIR),
            creationflags=creation_flags,
        )
        for _ in range(40):
            if _is_server_ready():
                break
            time.sleep(0.25)

    browser = _find_edge_or_chrome()
    if browser:
        profile_dir = Path(os.environ.get("APPDATA", str(Path.home()))) / "ICTC_ProClip_Studio" / "desktop_profile"
        profile_dir.mkdir(parents=True, exist_ok=True)
        win_proc = subprocess.Popen(
            [
                browser,
                f"--app={APP_URL}",
                f"--user-data-dir={profile_dir}",
                "--window-size=1440,900",
                "--disable-features=Translate",
            ]
        )
        win_proc.wait()
        if server_proc and server_proc.poll() is None:
            server_proc.terminate()
    else:
        webbrowser.open(APP_URL)


if __name__ == "__main__":
    main()
