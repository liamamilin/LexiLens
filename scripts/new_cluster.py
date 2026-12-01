#!/usr/bin/env python3
"""
Generate a starter cluster JSON template under content/clusters/<id>.json.
Usage: python3 scripts/new_cluster.py <word_id> <RU|SD|FW|Others> <ru_slug|cross-ru> <zoom-lens|direction-compass|logic-switch|context-mixer>
Example: python3 scripts/new_cluster.py cook SD daily-life direction-compass
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CLUSTERS_DIR = ROOT / "content" / "clusters"


def main() -> int:
    if len(sys.argv) != 5:
        print("Usage: python3 scripts/new_cluster.py <word_id> <RU|SD|FW|Others> <ru_slug|cross-ru> <toy_type>")
        return 1

    cid, cat, ru, toy_type = sys.argv[1:5]
    target = CLUSTERS_DIR / f"{cid}.json"
    if target.exists():
        print(f"ERROR: {target} already exists.", file=sys.stderr)
        return 1

    template = {
        "id": cid,
        "category": cat,
        "ru": ru,
        "related_rus": [],
        "status": "seed",
        "macro": {
            "word": cid,
            "phonetic": "",
            "zh": f"{cid}（大词 · 兜底锚点）",
            "en_gloss": "Fallback macro word.",
            "zh_gloss": "高频兜底大词说明。",
            "example": {"en": f"Example sentence with {cid}.", "zh": "中文例句。"},
        },
        "micros": [
            {
                "word": f"{cid}_micro",
                "phonetic": "",
                "level": 2,
                "zh": "精准小词",
                "tag": "场景标签",
                "en_gloss": "Precise micro nuance.",
                "zh_gloss": "精准小词说明。",
                "when_to_use": "适用场景。",
                "when_awkward": "避免误用场景。",
                "example": {"en": "Example sentence.", "zh": "中文例句。"},
            }
        ],
        "links": {"RU": [], "SD": [], "FW": [], "Others": [], "notes_zh": ""},
        "toy": {"type": toy_type},
    }

    target.write_text(json.dumps(template, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Created starter template: {target}")
    print("Next: fill in micro words + toy payload, then run `python3 scripts/build_content.py`.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
