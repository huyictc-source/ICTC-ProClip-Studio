"""ICTC Admin Tool — Generate Official License Keys for ICTC ProClip Studio.

Usage:
  python tools/generate_ictc_key.py                          # Universal Lifetime PRO key
  python tools/generate_ictc_key.py --machine ICTC-A1B2-C3D4 # Locked to a specific PC
  python tools/generate_ictc_key.py --expiry 20271231        # Expires on 2027-12-31
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))
from license_engine import generate_license_key, get_machine_id  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description="ICTC ProClip Studio License Key Generator")
    parser.add_argument("--machine", default="ANY", help="Machine ID (e.g. ICTC-1234-ABCD) or ANY for universal key")
    parser.add_argument("--tier", default="PRO", choices=["PRO", "VIP", "ENTERPRISE"], help="License tier")
    parser.add_argument("--expiry", default="LIFE", help="LIFE for lifetime or YYYYMMDD (e.g. 20271231)")
    args = parser.parse_args()

    key = generate_license_key(machine_id=args.machine, tier=args.tier, expiry=args.expiry)
    print("=" * 62)
    print("  ICTC PROCLIP STUDIO — LICENSE KEY GENERATOR")
    print("=" * 62)
    print(f"  Current PC ID : {get_machine_id()}")
    print(f"  Target Scope  : {args.machine}")
    print(f"  Tier / Expiry : {args.tier} / {args.expiry}")
    print(f"  LICENSE KEY   : {key}")
    print("=" * 62)


if __name__ == "__main__":
    main()
