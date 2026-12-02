#!/usr/bin/env python3
"""
Deep-validate all vocabulary clusters against taxonomy.json and generate content/manifest.json.
Checks:
  1. Required top-level schema fields & matching filename/id
  2. Valid category, RU slug, related_rus, and growth status
  3. Toy internal payload integrity (zoom-lens, direction-compass, logic-switch, context-mixer)
  4. Cross-cluster links (no broken target IDs)
  5. No accidental Chinese characters inside English fields
Usage: python3 scripts/build_content.py
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TAXONOMY_PATH = ROOT / "content" / "taxonomy.json"
SERIES_PATH = ROOT / "content" / "series.json"
TOOLKIT_PATH = ROOT / "content" / "toolkit.json"
CLUSTERS_DIR = ROOT / "content" / "clusters"
MANIFEST_PATH = ROOT / "content" / "manifest.json"
BUNDLE_PATH = ROOT / "content" / "bundle.json"

VALID_CATEGORIES = {"RU", "SD", "FW", "Others"}
VALID_STATUSES = {"seed", "sprout", "evergreen"}
VALID_TOYS = {"zoom-lens", "direction-compass", "logic-switch", "context-mixer"}
STAGE_ORDER = {"evergreen": 0, "sprout": 1, "seed": 2}
CAT_ORDER = {"RU": 0, "SD": 1, "FW": 2, "Others": 3}
ZH_RE = re.compile(r"[\u4e00-\u9fff]")


def scan_english_fields(obj, path: str, fname: str, errors: list[str]) -> None:
    if isinstance(obj, dict):
        for k, v in obj.items():
            if isinstance(v, str) and (k.endswith("_en") or k in {"en", "en_gloss"}):
                if ZH_RE.search(v):
                    errors.append(f"{fname}: Chinese char found in English field {path}.{k}")
            else:
                scan_english_fields(v, f"{path}.{k}", fname, errors)
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            scan_english_fields(v, f"{path}[{i}]", fname, errors)


def validate_toy(toy: dict, fname: str, errors: list[str]) -> None:
    t = toy.get("type")
    if t not in VALID_TOYS:
        errors.append(f"{fname}: unknown toy.type {t!r}")
        return
    if t == "zoom-lens":
        steps = toy.get("steps")
        if not isinstance(steps, list) or len(steps) < 2:
            errors.append(f"{fname}: zoom-lens requires >= 2 steps")
            return
        levels = {s.get("level") for s in steps}
        for i, ch in enumerate(toy.get("challenges", [])):
            if ch.get("target_level") not in levels:
                errors.append(f"{fname}: zoom-lens challenge[{i}] target_level not in steps")
    elif t == "direction-compass":
        if "{verb}" not in toy.get("template_en", "") or "{zh_verb}" not in toy.get("template_zh", ""):
            errors.append(f"{fname}: direction-compass missing {{verb}} or {{zh_verb}} template placeholder")
        points = toy.get("points")
        if not isinstance(points, list) or len(points) < 2:
            errors.append(f"{fname}: direction-compass requires >= 2 points")
    elif t == "logic-switch":
        scenarios = toy.get("scenarios")
        if not isinstance(scenarios, list) or not scenarios:
            errors.append(f"{fname}: logic-switch requires >= 1 scenario")
        else:
            for i, sc in enumerate(scenarios):
                if not sc.get("switches"):
                    errors.append(f"{fname}: logic-switch scenario[{i}] has no switches")
    elif t == "context-mixer":
        channels = toy.get("channels")
        if not isinstance(channels, list) or len(channels) < 2:
            errors.append(f"{fname}: context-mixer requires >= 2 channels")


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
    parsed: dict[str, tuple[Path, dict]] = {}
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
            validate_toy(toy, path.name, errors)
        elif status in {"sprout", "evergreen"}:
            errors.append(f"{path.name}: status={status!r} requires a 'toy' configuration")

        scan_english_fields(data, "", path.name, errors)
        if cid:
            parsed[cid] = (path, data)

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

    # Cross-link integrity check
    for cid, (path, data) in parsed.items():
        links = data.get("links") or {}
        for cat in ("RU", "SD", "FW", "Others"):
            for target in links.get(cat, []):
                if target not in parsed:
                    errors.append(f"{path.name}: broken link {cat} -> {target!r}")

    # Curated series validation (strictly validated when present)
    total_series = 0
    if SERIES_PATH.exists():
        try:
            series_data = json.loads(SERIES_PATH.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            errors.append(f"series.json: Invalid JSON ({exc})")
            series_data = {}
        series_list = series_data.get("series", [])
        if not isinstance(series_list, list):
            errors.append("series.json: 'series' must be a list")
        else:
            seen_sids: set[str] = set()
            for s in series_list:
                sid = s.get("id")
                if not sid or sid in seen_sids:
                    errors.append(f"series.json: missing or duplicate series id {sid!r}")
                else:
                    seen_sids.add(sid)
                for req in ("title_zh", "title_en", "desc_zh", "desc_en", "sections"):
                    if not s.get(req):
                        errors.append(f"series.json ({sid}): missing {req}")
                seen_in_series: set[str] = set()
                for sec in s.get("sections", []):
                    for cid in sec.get("cluster_ids", []):
                        if cid not in parsed:
                            errors.append(f"series.json ({sid}): unknown cluster_id {cid!r}")
                        if cid in seen_in_series:
                            errors.append(f"series.json ({sid}): duplicate cluster_id {cid!r} within series")
                        seen_in_series.add(cid)
                scan_english_fields(s, f"series[{sid}]", "series.json", errors)
            total_series = len(series_list)

    if errors:
        print("Content validation FAILED:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    entries.sort(key=lambda e: (STAGE_ORDER.get(e["status"], 9), CAT_ORDER.get(e["category"], 9), e["id"]))

    # Toolkit validation (dates, numbers, irregular verbs)
    total_irregular_verbs = 0
    if TOOLKIT_PATH.exists():
        try:
            tk_data = json.loads(TOOLKIT_PATH.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            errors.append(f"toolkit.json: Invalid JSON ({exc})")
            tk_data = {}
        seen_verbs: set[str] = set()
        for fam in tk_data.get("irregular_verbs", {}).get("families", []):
            fid = fam.get("id")
            for v in fam.get("verbs", []):
                base = v.get("base", "").strip().lower()
                if not base or base in seen_verbs:
                    errors.append(f"toolkit.json ({fid}): missing or duplicate verb {base!r}")
                else:
                    seen_verbs.add(base)
                for req in ("past", "pp", "phonetic", "zh", "ex_base", "ex_past", "ex_pp"):
                    if not v.get(req):
                        errors.append(f"toolkit.json ({fid}/{base}): missing {req}")
        scan_english_fields(tk_data, "toolkit", "toolkit.json", errors)
        total_irregular_verbs = len(seen_verbs)
        if errors:
            print("Content validation FAILED:", file=sys.stderr)
            for err in errors:
                print(f"  - {err}", file=sys.stderr)
            return 1

    manifest = {
        "version": taxonomy.get("version", "1.0"),
        "total_clusters": len(entries),
        "total_rus": len(valid_rus) - 1,
        "total_series": total_series,
        "total_irregular_verbs": total_irregular_verbs,
        "clusters": entries,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    ordered_clusters = [parsed[e["id"]][1] for e in entries if e["id"] in parsed]
    bundle = {
        "version": taxonomy.get("version", "1.0"),
        "total_clusters": len(ordered_clusters),
        "clusters": ordered_clusters,
    }
    BUNDLE_PATH.write_text(json.dumps(bundle, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    bundle_kb = BUNDLE_PATH.stat().st_size / 1024
    print(f"OK: Deep-validated {len(entries)} clusters across {len(valid_rus) - 1} RUs, {total_series} series & {total_irregular_verbs} irregular verbs -> manifest.json + bundle.json ({bundle_kb:.1f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
