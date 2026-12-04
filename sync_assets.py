#!/usr/bin/env python3
"""Stage authoritative PTE media for static simulator deployment."""
import hashlib
import json
import shutil
from pathlib import Path

SIM = Path(__file__).parent
ROOT = SIM.parent
questions = json.loads((SIM / "questions.json").read_text(encoding="utf-8"))

groups = {
    "audio": ({int(x["id"]) for x in questions if "audio_path" in x}, ROOT / "content/audio", ".m4a"),
    "images": ({int(x["id"]) for x in questions if "image_path" in x}, ROOT / "content/images", ".png"),
}
manifest = {"files": {}}

for group, (expected, source_dir, suffix) in groups.items():
    target_dir = SIM / "assets" / group
    target_dir.mkdir(parents=True, exist_ok=True)
    expected_names = {f"pte_{qid}{suffix}" for qid in expected}
    for stale in target_dir.glob(f"pte_*{suffix}"):
        if stale.name not in expected_names:
            stale.unlink()
    missing = []
    for qid in sorted(expected):
        name = f"pte_{qid}{suffix}"
        src, dst = source_dir / name, target_dir / name
        if not src.exists():
            missing.append(name)
            continue
        source_hash = hashlib.sha256(src.read_bytes()).hexdigest()
        if not dst.exists() or hashlib.sha256(dst.read_bytes()).hexdigest() != source_hash:
            shutil.copy2(src, dst)
        manifest["files"][f"{group}/{name}"] = {"sha256": source_hash, "bytes": src.stat().st_size}
    manifest[group] = {"expected": len(expected), "staged": len(expected) - len(missing), "missing": missing}

(SIM / "assets/manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
print(f"audio {manifest['audio']['staged']}/{manifest['audio']['expected']}; images {manifest['images']['staged']}/{manifest['images']['expected']}")
if manifest["audio"]["missing"] or manifest["images"]["missing"]:
    raise SystemExit(2)
