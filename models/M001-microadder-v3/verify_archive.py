from __future__ import annotations

import argparse
import hashlib
from pathlib import Path

EXPECTED_SIZE = 37587
EXPECTED_SHA256 = "9cd9f697150a50c76d61cb4d719d81f443052da6ba096a5ffa3a681ef75c0e7a"

def main() -> None:
    parser = argparse.ArgumentParser(description="Verify the recovered MicroAdder V3 source archive.")
    parser.add_argument("archive", type=Path)
    path = parser.parse_args().archive
    payload = path.read_bytes()
    digest = hashlib.sha256(payload).hexdigest()
    if len(payload) != EXPECTED_SIZE or digest != EXPECTED_SHA256:
        raise SystemExit(f"verification failed: bytes={len(payload)} sha256={digest}")
    print(f"verified: bytes={len(payload)} sha256={digest}")

if __name__ == "__main__":
    main()
