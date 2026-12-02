from __future__ import annotations

import base64
import hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PARTS = [
    ROOT / "checkpoints.safetensors.b64.part01",
    ROOT / "checkpoints.safetensors.b64.part02",
    ROOT / "checkpoints.safetensors.b64.part03",
    ROOT / "checkpoints.safetensors.b64.part04",
]
EXPECTED_SHA256 = "35ea8c9f20b61b14ad78e613a7ee6e19e3c676ac3755f57d72d38d9c5845a3b5"


def main() -> None:
    encoded = "".join(part.read_text(encoding="ascii").strip() for part in PARTS)
    payload = base64.b64decode(encoded, validate=True)
    actual = hashlib.sha256(payload).hexdigest()
    if actual != EXPECTED_SHA256:
        raise SystemExit(f"checkpoint checksum mismatch: {actual}")
    target = ROOT / "checkpoints.safetensors"
    target.write_bytes(payload)
    print(f"restored {target.name}: {len(payload)} bytes, sha256={actual}")


if __name__ == "__main__":
    main()
