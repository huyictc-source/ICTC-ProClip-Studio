"""Build ICTC_ProClip_Studio.exe (Desktop Launcher) and ICTC_ProClip_Studio_Setup_v1.1.0.exe (Windows Installer)."""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INSTALLER_DIR = ROOT / "installer"
BUILD_TMP = INSTALLER_DIR / "build_tmp"
RELEASE_DIR = ROOT / "release"
PYINSTALLER = shutil.which("pyinstaller") or r"C:\Users\nguye\AppData\Local\Programs\Python\Python312\Scripts\pyinstaller.exe"


def run(cmd: list[str], cwd: Path = ROOT) -> None:
    print(">>>", " ".join(cmd))
    subprocess.run(cmd, cwd=str(cwd), check=True)


def main() -> None:
    ver_info = json.loads((ROOT / "version.json").read_text(encoding="utf-8"))
    version = ver_info.get("version", "1.1.0")

    BUILD_TMP.mkdir(parents=True, exist_ok=True)
    RELEASE_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Build Frontend production bundle
    run(["cmd", "/c", "npm run build"], cwd=ROOT / "frontend")

    # 2. Build standalone ICTC_ProClip_Studio.exe launcher
    launcher_dist = BUILD_TMP / "launcher_dist"
    run([
        PYINSTALLER,
        "--noconfirm",
        "--onefile",
        "--windowed",
        "--name",
        "ICTC_ProClip_Studio",
        "--distpath",
        str(launcher_dist),
        "--workpath",
        str(BUILD_TMP / "launcher_work"),
        "--specpath",
        str(BUILD_TMP),
        str(ROOT / "ICTC_ProClip_Studio.pyw"),
    ])

    launcher_exe = launcher_dist / "ICTC_ProClip_Studio.exe"
    shutil.copy2(launcher_exe, RELEASE_DIR / "ICTC_ProClip_Studio.exe")

    # 3. Create app_payload.zip containing everything needed for a clean PC install
    payload_zip = BUILD_TMP / "app_payload.zip"
    with zipfile.ZipFile(payload_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        zf.write(launcher_exe, "ICTC_ProClip_Studio.exe")
        for rel in ("version.json", "README.md", "Launch_ICTC_ProClip_Studio.bat", "ICTC_ProClip_Studio.pyw"):
            p = ROOT / rel
            if p.exists():
                zf.write(p, rel)

        # Backend python source + requirements
        for p in (ROOT / "backend").glob("*.py"):
            zf.write(p, f"backend/{p.name}")
        zf.write(ROOT / "backend" / "requirements.txt", "backend/requirements.txt")

        # Admin license key tool
        for p in (ROOT / "tools").glob("*.py"):
            zf.write(p, f"tools/{p.name}")

        # Compiled frontend/dist
        dist_root = ROOT / "frontend" / "dist"
        for p in dist_root.rglob("*"):
            if p.is_file():
                zf.write(p, f"frontend/dist/{p.relative_to(dist_root).as_posix()}")

    # 4. Build single-file Windows GUI Setup Installer EXE
    setup_name = f"ICTC_ProClip_Studio_Setup_v{version}"
    run([
        PYINSTALLER,
        "--noconfirm",
        "--onefile",
        "--windowed",
        "--name",
        setup_name,
        "--add-data",
        f"{payload_zip}{os.pathsep}.",
        "--distpath",
        str(RELEASE_DIR),
        "--workpath",
        str(BUILD_TMP / "setup_work"),
        "--specpath",
        str(BUILD_TMP),
        str(INSTALLER_DIR / "setup_wizard.py"),
    ])

    final_setup = RELEASE_DIR / f"{setup_name}.exe"
    print(f"\n[OK] Built Desktop App EXE : {RELEASE_DIR / 'ICTC_ProClip_Studio.exe'}")
    print(f"[OK] Built Setup Installer : {final_setup} ({final_setup.stat().st_size / (1024*1024):.2f} MB)")


if __name__ == "__main__":
    main()
