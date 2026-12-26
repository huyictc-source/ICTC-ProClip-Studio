"""Build Full Standalone ICTC Film Windows Installer (bundles ICTC_Film.exe + ICTC_Film_Server.exe + FFmpeg/FFprobe + UI).
Target PC requires ZERO Python, ZERO Node.js, and ZERO FFmpeg pre-installation!
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INSTALLER_DIR = ROOT / "installer"
BUILD_TMP = Path(tempfile.gettempdir()) / "ictc_film_build"
RELEASE_DIR = ROOT / "release"
VENV_PYINSTALLER = ROOT / "backend" / ".venv" / "Scripts" / "pyinstaller.exe"
SYS_PYINSTALLER = shutil.which("pyinstaller") or r"C:\Users\nguye\AppData\Local\Programs\Python\Python312\Scripts\pyinstaller.exe"


def run(cmd: list[str], cwd: Path = ROOT) -> None:
    print(">>>", " ".join(cmd))
    subprocess.run(cmd, cwd=str(cwd), check=True)


def main() -> None:
    ver_info = json.loads((ROOT / "version.json").read_text(encoding="utf-8"))
    version = ver_info.get("version", "2.5.0")

    BUILD_TMP.mkdir(parents=True, exist_ok=True)
    RELEASE_DIR.mkdir(parents=True, exist_ok=True)

    icon_file = ROOT / "assets" / "brand" / "ictc_film.ico"
    icon_args = ["--icon", str(icon_file)] if icon_file.exists() else []

    # 1. Build Frontend production bundle
    run(["cmd", "/c", "npm run build"], cwd=ROOT / "frontend")

    # 2. Build standalone ICTC_Film.exe GUI launcher
    launcher_dist = BUILD_TMP / "launcher_dist"
    run([
        SYS_PYINSTALLER,
        "--noconfirm",
        "--onefile",
        "--windowed",
        *icon_args,
        "--name",
        "ICTC_Film",
        "--distpath",
        str(launcher_dist),
        "--workpath",
        str(BUILD_TMP / "launcher_work"),
        "--specpath",
        str(BUILD_TMP),
        str(ROOT / "ICTC_ProClip_Studio.pyw"),
    ])
    launcher_exe = launcher_dist / "ICTC_Film.exe"
    shutil.copy2(launcher_exe, RELEASE_DIR / "ICTC_Film.exe")

    # 3. Build standalone ICTC_Film_Server.exe (bundles Python + FastAPI + Uvicorn + Edge-TTS + Faster-Whisper)
    server_dist = BUILD_TMP / "server_dist"
    pyinst_backend = str(VENV_PYINSTALLER) if VENV_PYINSTALLER.exists() else SYS_PYINSTALLER
    run([
        pyinst_backend,
        "--noconfirm",
        "--onefile",
        "--windowed",
        *icon_args,
        "--name",
        "ICTC_Film_Server",
        "--paths",
        str(ROOT / "backend"),
        "--collect-all",
        "faster_whisper",
        "--collect-all",
        "ctranslate2",
        "--collect-all",
        "edge_tts",
        "--collect-submodules",
        "uvicorn",
        "--hidden-import",
        "multipart",
        "--distpath",
        str(server_dist),
        "--workpath",
        str(BUILD_TMP / "server_work"),
        "--specpath",
        str(BUILD_TMP),
        str(ROOT / "backend" / "main.py"),
    ])
    server_exe = server_dist / "ICTC_Film_Server.exe"

    # 4. Pack Full Standalone app_payload.zip (including ffmpeg.exe + ffprobe.exe!)
    ffmpeg_src = shutil.which("ffmpeg")
    ffprobe_src = shutil.which("ffprobe")
    if not ffmpeg_src or not ffprobe_src:
        raise RuntimeError("Không tìm thấy ffmpeg.exe / ffprobe.exe trong PATH để đóng gói.")

    payload_zip = BUILD_TMP / "app_payload.zip"
    print(f">>> Packing standalone payload zip with FFmpeg ({ffmpeg_src})...")
    with zipfile.ZipFile(payload_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=5) as zf:
        zf.write(launcher_exe, "ICTC_Film.exe")
        zf.write(server_exe, "ICTC_Film_Server.exe")
        zf.write(ffmpeg_src, "bin/ffmpeg.exe")
        zf.write(ffprobe_src, "bin/ffprobe.exe")

        for rel in ("version.json", "README.md"):
            p = ROOT / rel
            if p.exists():
                zf.write(p, rel)

        brand_root = ROOT / "assets" / "brand"
        if brand_root.exists():
            for p in brand_root.rglob("*"):
                if p.is_file():
                    zf.write(p, f"assets/brand/{p.relative_to(brand_root).as_posix()}")

        dist_root = ROOT / "frontend" / "dist"
        for p in dist_root.rglob("*"):
            if p.is_file():
                zf.write(p, f"frontend/dist/{p.relative_to(dist_root).as_posix()}")

    # 5. Build single-file Full Standalone Windows GUI Setup Installer EXE
    setup_name = f"ICTC_Film_Full_Setup_v{version}"
    extra_data = ["--add-data", f"{payload_zip}{os.pathsep}."]
    if icon_file.exists():
        extra_data += ["--add-data", f"{icon_file}{os.pathsep}."]
    run([
        SYS_PYINSTALLER,
        "--noconfirm",
        "--onefile",
        "--windowed",
        *icon_args,
        "--name",
        setup_name,
        *extra_data,
        "--distpath",
        str(RELEASE_DIR),
        "--workpath",
        str(BUILD_TMP / "setup_work"),
        "--specpath",
        str(BUILD_TMP),
        str(INSTALLER_DIR / "setup_wizard.py"),
    ])

    final_setup = RELEASE_DIR / f"{setup_name}.exe"
    print(f"\n[OK] Built Desktop Launcher    : {RELEASE_DIR / 'ICTC_Film.exe'}")
    print(f"[OK] Built Standalone Server   : {server_exe} ({server_exe.stat().st_size / (1024*1024):.2f} MB)")
    print(f"[OK] Built FULL Setup Installer: {final_setup} ({final_setup.stat().st_size / (1024*1024):.2f} MB)")


if __name__ == "__main__":
    main()
