"""ICTC ProClip Studio — Windows GUI Setup Installer (.exe)."""

from __future__ import annotations

import os
import subprocess
import sys
import threading
import tkinter as tk
from pathlib import Path
from tkinter import filedialog, messagebox, ttk
import zipfile

APP_NAME = "ICTC Film"
APP_VERSION = "3.0.0"


def _payload_path() -> Path:
    base = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
    return base / "app_payload.zip"


def _icon_path() -> Path:
    base = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
    p = base / "ictc_film.ico"
    return p if p.exists() else Path(__file__).resolve().parent.parent / "assets" / "brand" / "ictc_film.ico"


def _create_shortcut(target_exe: Path, shortcut_path: Path, working_dir: Path, icon_path: Path | None = None) -> None:
    icon_line = f'$s.IconLocation = "{icon_path},0"; ' if icon_path and icon_path.exists() else ""
    ps = (
        f'$ws = New-Object -ComObject WScript.Shell; '
        f'$s = $ws.CreateShortcut("{shortcut_path}"); '
        f'$s.TargetPath = "{target_exe}"; '
        f'$s.WorkingDirectory = "{working_dir}"; '
        f'{icon_line}'
        f'$s.Description = "{APP_NAME} v{APP_VERSION}"; '
        f'$s.Save()'
    )
    subprocess.run(
        ["powershell", "-NoProfile", "-WindowStyle", "Hidden", "-Command", ps],
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        timeout=15,
    )


class SetupWizard(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title(f"Cài đặt {APP_NAME} v{APP_VERSION}")
        self.geometry("560x400")
        self.resizable(False, False)
        self.configure(bg="#060b18")
        ico = _icon_path()
        if ico.exists():
            try:
                self.iconbitmap(str(ico))
            except Exception:
                pass

        default_dir = Path(os.environ.get("LOCALAPPDATA", str(Path.home()))) / "ICTC_Film"
        self.install_dir = tk.StringVar(value=str(default_dir))
        self.create_desktop = tk.BooleanVar(value=True)
        self.launch_after = tk.BooleanVar(value=True)
        self.status_var = tk.StringVar(value="Sẵn sàng cài đặt lên máy tính Windows.")

        # Header banner
        hdr = tk.Frame(self, bg="#0b152e", height=84)
        hdr.pack(fill="x")
        hdr.pack_propagate(False)
        tk.Label(
            hdr,
            text=f"ICTC PROCLIP STUDIO  v{APP_VERSION}",
            fg="#22d3ee",
            bg="#0b152e",
            font=("Segoe UI", 16, "bold"),
        ).pack(anchor="w", padx=22, pady=(16, 2))
        tk.Label(
            hdr,
            text="Phần mềm Dựng Phim Đa Track • Thư viện Intro • FFmpeg MP4 • Whisper AI",
            fg="#cbd5e1",
            bg="#0b152e",
            font=("Segoe UI", 9),
        ).pack(anchor="w", padx=22)

        body = tk.Frame(self, bg="#060b18")
        body.pack(fill="both", expand=True, padx=22, pady=18)

        tk.Label(body, text="Thư mục cài đặt:", fg="#e2e8f0", bg="#060b18", font=("Segoe UI", 10, "bold")).pack(anchor="w")
        row = tk.Frame(body, bg="#060b18")
        row.pack(fill="x", pady=(6, 14))
        tk.Entry(
            row,
            textvariable=self.install_dir,
            bg="#0f172a",
            fg="#f8fafc",
            insertbackground="#22d3ee",
            relief="flat",
            font=("Segoe UI", 9),
        ).pack(side="left", fill="x", expand=True, ipady=6, padx=(0, 8))
        tk.Button(
            row,
            text="Chọn...",
            command=self._browse,
            bg="#1e293b",
            fg="#e2e8f0",
            relief="flat",
            padx=12,
            pady=4,
            cursor="hand2",
        ).pack(side="right")

        tk.Checkbutton(
            body,
            text="Tạo biểu tượng (Shortcut) ngoài Desktop & Start Menu",
            variable=self.create_desktop,
            fg="#cbd5e1",
            bg="#060b18",
            selectcolor="#0f172a",
            activebackground="#060b18",
            activeforeground="#ffffff",
            font=("Segoe UI", 9),
        ).pack(anchor="w", pady=2)

        tk.Checkbutton(
            body,
            text=f"Khởi chạy {APP_NAME} ngay sau khi cài đặt hoàn tất",
            variable=self.launch_after,
            fg="#cbd5e1",
            bg="#060b18",
            selectcolor="#0f172a",
            activebackground="#060b18",
            activeforeground="#ffffff",
            font=("Segoe UI", 9),
        ).pack(anchor="w", pady=2)

        self.progress = ttk.Progressbar(body, mode="determinate", maximum=100)
        self.progress.pack(fill="x", pady=(20, 6))
        tk.Label(body, textvariable=self.status_var, fg="#94a3b8", bg="#060b18", font=("Segoe UI", 9)).pack(anchor="w")

        footer = tk.Frame(self, bg="#081024", height=58)
        footer.pack(fill="x", side="bottom")
        footer.pack_propagate(False)

        self.btn_install = tk.Button(
            footer,
            text="Cài đặt ngay",
            command=self._start_install,
            bg="#fbbf24",
            fg="#020617",
            font=("Segoe UI", 10, "bold"),
            relief="flat",
            padx=20,
            pady=6,
            cursor="hand2",
        )
        self.btn_install.pack(side="right", padx=20, pady=12)

        tk.Button(
            footer,
            text="Hủy",
            command=self.destroy,
            bg="#1e293b",
            fg="#e2e8f0",
            font=("Segoe UI", 9),
            relief="flat",
            padx=14,
            pady=6,
            cursor="hand2",
        ).pack(side="right", pady=12)

    def _browse(self):
        chosen = filedialog.askdirectory(initialdir=self.install_dir.get())
        if chosen:
            self.install_dir.set(chosen)

    def _start_install(self):
        self.btn_install.configure(state="disabled", text="Đang cài đặt...")
        threading.Thread(target=self._run_install, daemon=True).start()

    def _set_progress(self, val: int, text: str):
        self.after(0, lambda: (self.progress.configure(value=val), self.status_var.set(text)))

    def _run_install(self):
        try:
            dest = Path(self.install_dir.get()).expanduser().resolve()
            dest.mkdir(parents=True, exist_ok=True)
            payload = _payload_path()
            if not payload.exists():
                raise FileNotFoundError(f"Không tìm thấy gói dữ liệu cài đặt: {payload}")

            self._set_progress(15, "Đang giải nén ICTC ProClip Studio...")
            with zipfile.ZipFile(payload, "r") as zf:
                members = zf.infolist()
                total = max(1, len(members))
                for idx, m in enumerate(members, 1):
                    zf.extract(m, dest)
                    if idx % 5 == 0 or idx == total:
                        pct = 15 + int((idx / total) * 45)
                        self._set_progress(pct, f"Đang giải nén ({idx}/{total})...")

            # Standalone Full Bundle already ships ICTC_Film_Server.exe + bin/ffmpeg.exe (zero Python/pip needed!)
            server_exe = dest / "ICTC_Film_Server.exe"
            if not server_exe.exists():
                venv_py = dest / "backend" / ".venv" / "Scripts" / "python.exe"
                if not venv_py.exists():
                    self._set_progress(65, "Đang thiết lập môi trường Python Backend (lần đầu ~30s)...")
                    subprocess.run(
                        ["python", "-m", "venv", str(dest / "backend" / ".venv")],
                        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                        check=False,
                    )
                    if venv_py.exists():
                        self._set_progress(75, "Đang cài đặt thư viện FastAPI, Edge-TTS, Whisper...")
                        subprocess.run(
                            [str(venv_py), "-m", "pip", "install", "-q", "-r", str(dest / "backend" / "requirements.txt")],
                            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                            check=False,
                        )
            else:
                self._set_progress(84, "Đã giải nén trọn gói ICTC Film Server & FFmpeg độc lập!")

            exe_path = dest / "ICTC_Film.exe"
            ico_dest = dest / "assets" / "brand" / "ictc_film.ico"
            if self.create_desktop.get() and exe_path.exists():
                self._set_progress(92, "Đang tạo Shortcut Desktop & Start Menu...")
                desktop = Path(os.environ.get("USERPROFILE", str(Path.home()))) / "Desktop"
                if desktop.exists():
                    _create_shortcut(exe_path, desktop / f"{APP_NAME}.lnk", dest, ico_dest)
                start_menu = (
                    Path(os.environ.get("APPDATA", str(Path.home())))
                    / "Microsoft"
                    / "Windows"
                    / "Start Menu"
                    / "Programs"
                )
                if start_menu.exists():
                    _create_shortcut(exe_path, start_menu / f"{APP_NAME}.lnk", dest, ico_dest)

            self._set_progress(100, f"✅ Cài đặt hoàn tất tại {dest}")

            def _done():
                messagebox.showinfo(
                    "Hoàn tất cài đặt",
                    f"{APP_NAME} v{APP_VERSION} đã được cài đặt thành công!\n\nThư mục: {dest}",
                )
                if self.launch_after.get() and exe_path.exists():
                    subprocess.Popen([str(exe_path)], cwd=str(dest))
                self.destroy()

            self.after(0, _done)
        except Exception as exc:
            self.after(
                0,
                lambda: (
                    messagebox.showerror("Lỗi cài đặt", str(exc)),
                    self.btn_install.configure(state="normal", text="Thử lại"),
                    self.status_var.set(f"Lỗi: {exc}"),
                ),
            )


if __name__ == "__main__":
    SetupWizard().mainloop()
