"""ICTC ProClip Studio — License Key & 7-Day Free Trial Engine (Offline HMAC-SHA256)."""

from __future__ import annotations

import datetime as dt
import hashlib
import hmac
import json
import os
import platform
import uuid
from pathlib import Path
from typing import Any, Dict

_SECRET = b"ICTC-PROCLIP-STUDIO-2026-HMAC-KEY-V1"
TRIAL_DAYS = 7


def _license_dir() -> Path:
    base = os.environ.get("APPDATA") or str(Path.home())
    d = Path(base) / "ICTC_ProClip_Studio"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _license_file() -> Path:
    return _license_dir() / "license.json"


def get_machine_id() -> str:
    """Return a stable, human-readable 12-char Machine ID (ICTC-XXXX-XXXX)."""
    raw = f"{platform.node()}-{uuid.getnode()}"
    try:
        import winreg

        with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Cryptography") as k:
            guid, _ = winreg.QueryValueEx(k, "MachineGuid")
            if guid:
                raw = str(guid)
    except Exception:
        pass
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest().upper()
    return f"ICTC-{digest[:4]}-{digest[4:8]}"


def _sign_payload(machine_id: str, tier: str, expiry: str) -> str:
    msg = f"{machine_id.upper()}|{tier.upper()}|{expiry}".encode("utf-8")
    return hmac.new(_SECRET, msg, hashlib.sha256).hexdigest().upper()[:12]


def generate_license_key(machine_id: str = "ANY", tier: str = "PRO", expiry: str = "LIFE") -> str:
    """Generate a verifiable ICTC ProClip Studio license key.
    Format: ICTC-<TIER>-<EXPIRY>-<SIG4>-<SIG4>-<SIG4>
    Example: ICTC-PRO-LIFE-A1B2-C3D4-E5F6 (works on any PC if machine_id='ANY', or locked to a specific Machine ID).
    """
    sig = _sign_payload(machine_id, tier, expiry)
    return f"ICTC-{tier.upper()}-{expiry.upper()}-{sig[:4]}-{sig[4:8]}-{sig[8:12]}"


def verify_license_key(key: str, machine_id: str) -> Dict[str, Any]:
    cleaned = (key or "").strip().upper()
    parts = cleaned.split("-")
    if len(parts) != 6 or parts[0] != "ICTC":
        return {"valid": False, "reason": "Định dạng key không hợp lệ (mẫu: ICTC-PRO-LIFE-XXXX-XXXX-XXXX)."}

    _, tier, expiry, s1, s2, s3 = parts
    provided_sig = f"{s1}{s2}{s3}"
    if len(provided_sig) != 12:
        return {"valid": False, "reason": "Mã xác thực key không đúng độ dài."}

    # Check both Machine-bound key and Universal ('ANY') key
    valid_machine = hmac.compare_digest(provided_sig, _sign_payload(machine_id, tier, expiry))
    valid_any = hmac.compare_digest(provided_sig, _sign_payload("ANY", tier, expiry))
    if not (valid_machine or valid_any):
        return {"valid": False, "reason": "Key bản quyền không hợp lệ hoặc không khớp với Machine ID máy này."}

    if expiry != "LIFE":
        try:
            exp_date = dt.datetime.strptime(expiry, "%Y%m%d").date()
            if dt.date.today() > exp_date:
                return {"valid": False, "reason": f"Key bản quyền đã hết hạn vào ngày {exp_date.isoformat()}."}
        except ValueError:
            return {"valid": False, "reason": "Thông tin thời hạn trong key không hợp lệ."}

    return {
        "valid": True,
        "tier": tier,
        "expiry": expiry,
        "scope": "MACHINE" if valid_machine else "UNIVERSAL",
        "key": cleaned,
    }


def _load_state() -> Dict[str, Any]:
    lf = _license_file()
    if lf.exists():
        try:
            return json.loads(lf.read_text(encoding="utf-8"))
        except Exception:
            pass
    now_iso = dt.datetime.now(dt.timezone.utc).isoformat()
    state = {"trial_started_at": now_iso, "license_key": ""}
    lf.write_text(json.dumps(state, indent=2), encoding="utf-8")
    return state


def _save_state(state: Dict[str, Any]) -> None:
    _license_file().write_text(json.dumps(state, indent=2), encoding="utf-8")


def get_license_status() -> Dict[str, Any]:
    machine_id = get_machine_id()
    state = _load_state()
    key = state.get("license_key") or ""

    if key:
        check = verify_license_key(key, machine_id)
        if check["valid"]:
            return {
                "status": "licensed",
                "tier": check["tier"],
                "expiry": check["expiry"],
                "scope": check["scope"],
                "machine_id": machine_id,
                "masked_key": f"{key[:14]}••••-{key[-4:]}",
                "trial_days_left": 0,
                "can_export_hd": True,
            }

    # Evaluate 7-day trial
    try:
        started = dt.datetime.fromisoformat(state["trial_started_at"])
    except Exception:
        started = dt.datetime.now(dt.timezone.utc)
    elapsed_days = max(0.0, (dt.datetime.now(dt.timezone.utc) - started).total_seconds() / 86400.0)
    days_left = max(0, int(TRIAL_DAYS - elapsed_days + 0.999))

    if elapsed_days <= TRIAL_DAYS:
        return {
            "status": "trial",
            "tier": "TRIAL",
            "expiry": (started + dt.timedelta(days=TRIAL_DAYS)).date().isoformat(),
            "scope": "TRIAL",
            "machine_id": machine_id,
            "masked_key": "",
            "trial_days_left": days_left,
            "can_export_hd": True,
        }

    return {
        "status": "expired",
        "tier": "EXPIRED",
        "expiry": (started + dt.timedelta(days=TRIAL_DAYS)).date().isoformat(),
        "scope": "EXPIRED",
        "machine_id": machine_id,
        "masked_key": "",
        "trial_days_left": 0,
        "can_export_hd": False,
    }


def activate_license(key: str) -> Dict[str, Any]:
    machine_id = get_machine_id()
    check = verify_license_key(key, machine_id)
    if not check["valid"]:
        return {"ok": False, "detail": check["reason"]}
    state = _load_state()
    state["license_key"] = check["key"]
    _save_state(state)
    return {"ok": True, "license": get_license_status()}


def deactivate_license() -> Dict[str, Any]:
    state = _load_state()
    state["license_key"] = ""
    _save_state(state)
    return {"ok": True, "license": get_license_status()}
