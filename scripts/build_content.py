#!/usr/bin/env python3
"""
Validate all vocabulary clusters against taxonomy.json and generate content/manifest.json.
Usage: python3 scripts/build_content.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TAXONOMY_PATH = ROOT / "content" / "taxonomy.json"
CLUSTERS_DIR = ROOT / "content" / "clusters"
MANIFEST_PATH = ROOT / "content" / "manifest.json"

VALID_CATEGORIES = {"RU", "SD", "FW", "Others"}
VALID_STATUSES = {"seed", "sprout", "evergreen"}
VALID_TOYS = {"zoom-lens", "direction-compass", "logic-switch", "context-mixer"}
STAGE_ORDER = {"evergreen": 0, "sprout": 1, "seed": 2}
CAT_ORDER = {"RU": 0, "SD": 1, "FW": 2, "Others": 3}


def main() -> int:
    if not TAXONOMY_PATH.exists():
        print(f"ERROR: Missing {TAXONOMY_PATH}", file=sys.stderr)
        return 1

    taxonomy = json.loads(TAXONOMY_PATH.read_text(encoding="utf-8"))
    valid_rus = {"cross-ru"}
    for domain in taxonomy.get("domains", []):
        for ru in domain.get("rus", []):
            valid_rus.add(ru["slug"])

    cluster_files = sorted(CLUSTERS_DIR.glob("*.json"))
    if not cluster_files:
        print(f"ERROR: No cluster JSON files found in {CLUSTERS_DIR}", file=sys.stderr)
        return 1

    errors: list[str] = []
    entries: list[dict] = []

    for path in cluster_files:
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            errors.append(f"{path.name}: Invalid JSON ({exc})")
            continue

        cid = data.get("id")
        if cid != path.stem:
            errors.append(f"{path.name}: 'id' ({cid!r}) must match filename stem ({path.stem!r})")

        cat = data.get("category")
        if cat not in VALID_CATEGORIES:
            errors.append(f"{path.name}: invalid category {cat!r}")

        ru = data.get("ru")
        if ru not in valid_rus:
            errors.append(f"{path.name}: unknown ru {ru!r}")

        for rel in data.get("related_rus", []):
            if rel not in valid_rus:
                errors.append(f"{path.name}: unknown related_ru {rel!r}")

        status = data.get("status")
        if status not in VALID_STATUSES:
            errors.append(f"{path.name}: invalid status {status!r}")

        macro = data.get("macro")
        if not isinstance(macro, dict) or not macro.get("word"):
            errors.append(f"{path.name}: missing macro.word")

        micros = data.get("micros")
        if not isinstance(micros, list) or len(micros) == 0:
            errors.append(f"{path.name}: 'micros' must be a non-empty list")

        toy = data.get("toy")
        if toy is not None:
            toy_type = toy.get("type")
            if toy_type not in VALID_TOYS:
                errors.append(f"{path.name}: unknown toy.type {toy_type!r}")
        elif status in {"sprout", "evergreen"}:
            errors.append(f"{path.name}: status={status!r} requires a 'toy' configuration")

        entries.append(
            {
                "id": cid,
                "file": path.name,
                "category": cat,
                "ru": ru,
                "status": status,
                "macro": macro.get("word", "") if isinstance(macro, dict) else "",
                "toy": toy.get("type") if isinstance(toy, dict) else None,
            }
        )

    if errors:
        print("Content validation FAILED:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    entries.sort(key=lambda e: (STAGE_ORDER.get(e["status"], 9), CAT_ORDER.get(e["category"], 9), e["id"]))

    manifest = {
        "version": taxonomy.get("version", "1.0"),
        "total_clusters": len(entries),
        "total_rus": len(valid_rus) - 1,
        "clusters": entries,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"OK: Validated {len(entries)} clusters across {len(valid_rus) - 1} RUs -> {MANIFEST_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
