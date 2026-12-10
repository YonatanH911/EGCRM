"""Fill blank deposit Box and Description fields from a full Dynamics snapshot.

Usage: python -m migrations.sync_deposit_text_from_json snapshot.json [--apply]
Without --apply, report pending changes without writing to the database.
"""
from __future__ import annotations

import argparse
import json
from collections import Counter
from pathlib import Path

import models
from database import SessionLocal
from migrations.repair_import_collisions_from_json import load_mappings, normalize_guid


FIELDS = {
    "box": ("ey_s_box", 255),
    "description": ("ey_s_description", 1000),
}


def load_deposits(path: Path) -> dict[str, dict]:
    with path.open(encoding="utf-8-sig") as file:
        data = json.load(file)
    if data.get("format") != "egcrm-dynamics-full-database-v1":
        raise ValueError("Expected a full Dynamics database JSON export.")

    export = data.get("entities", {}).get("deposit", {})
    id_field = export.get("entity", {}).get("primary_id_attribute")
    records = export.get("records")
    if not id_field or not isinstance(records, list) or not records:
        raise ValueError("No deposit records with a primary ID attribute found.")

    sources = {}
    seen_fields = set()
    for index, record in enumerate(records, start=1):
        source_id = normalize_guid(record.get(id_field))
        if not source_id or source_id in sources:
            raise ValueError(f"Missing or duplicate Dynamics ID on deposit record {index}.")
        sources[source_id] = {field: record.get(key) for field, (key, _) in FIELDS.items()}
        seen_fields.update(field for field, (key, _) in FIELDS.items() if key in record)

    if missing := FIELDS.keys() - seen_fields:
        raise ValueError(f"Missing Dynamics deposit fields: {', '.join(sorted(missing))}.")
    return sources


def sync_deposits(db, sources: dict, mappings: dict, *, apply: bool = False) -> Counter:
    deposit_mappings = {
        source_id: local_id
        for (entity_type, source_id), local_id in mappings.items()
        if entity_type == "deposit"
    }
    mapping_counts = Counter(deposit_mappings.values())
    counts = Counter()
    for source_id, fields in sources.items():
        local_id = deposit_mappings.get(source_id)
        if local_id is None:
            counts["unmapped"] += 1
            continue
        if mapping_counts[local_id] > 1:
            counts["ambiguous"] += 1
            continue

        deposit = db.get(models.Deposit, local_id, with_for_update=apply)
        if deposit is None:
            counts["missing_local"] += 1
            continue

        counts["matched"] += 1
        changed = False
        for field, (_, limit) in FIELDS.items():
            source_value = fields[field]
            if source_value is None or (isinstance(source_value, str) and not source_value.strip()):
                continue
            if not isinstance(source_value, str) or len(source_value) > limit:
                counts[f"{field}_invalid"] += 1
                continue
            current = getattr(deposit, field)
            if current and current.strip():
                outcome = "matched" if current == source_value else "preserved"
                counts[f"{field}_{outcome}"] += 1
            else:
                counts[f"{field}_fill"] += 1
                changed = True
                if apply:
                    setattr(deposit, field, source_value)
        counts["changed"] += int(changed)
    return counts


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("json_file", type=Path, help="Full Dynamics database JSON export")
    parser.add_argument("--apply", action="store_true", help="Commit updates instead of previewing them")
    args = parser.parse_args()

    try:
        sources = load_deposits(args.json_file)
    except (OSError, ValueError) as exc:
        parser.error(str(exc))

    with SessionLocal() as db:
        counts = sync_deposits(db, sources, load_mappings(db), apply=args.apply)
        if args.apply:
            db.commit()

    print(f"Mode: {'APPLY' if args.apply else 'DRY RUN'}")
    print(f"Dynamics deposits: {len(sources)}")
    print(f"Matched deposits: {counts['matched']}")
    print(f"Unmapped: {counts['unmapped']}; ambiguous: {counts['ambiguous']}; missing locally: {counts['missing_local']}")
    print(f"Deposits {'updated' if args.apply else 'to update'}: {counts['changed']}")
    for field in FIELDS:
        print(
            f"{field.title()}: {counts[f'{field}_fill']} {'filled' if args.apply else 'to fill'}, "
            f"{counts[f'{field}_matched']} already matching, "
            f"{counts[f'{field}_preserved']} differing existing values preserved, "
            f"{counts[f'{field}_invalid']} invalid source values skipped"
        )
    print("Changes committed." if args.apply else "Dry run only; no changes were committed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
