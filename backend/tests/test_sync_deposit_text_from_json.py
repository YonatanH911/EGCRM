import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

import models
from migrations.sync_deposit_text_from_json import load_deposits, sync_deposits


class DepositTextSyncTests(unittest.TestCase):
    def test_snapshot_keeps_box_and_description_separate(self):
        record = {"depositid": "{ABC}", "ey_s_box": "007", "ey_s_description": "First line\nSecond line"}
        snapshot = {
            "format": "egcrm-dynamics-full-database-v1",
            "entities": {"deposit": {
                "entity": {"primary_id_attribute": "depositid"},
                "records": [record],
            }},
        }
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "snapshot.json"
            path.write_text(json.dumps(snapshot), encoding="utf-8")
            self.assertEqual(load_deposits(path), {"abc": {
                "box": "007", "description": "First line\nSecond line",
            }})
            snapshot["entities"]["deposit"]["records"].append(record)
            path.write_text(json.dumps(snapshot), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "duplicate Dynamics ID"):
                load_deposits(path)

    def test_dry_run_and_apply_keep_existing_values_and_are_idempotent(self):
        deposit = SimpleNamespace(box="Local box", description=None)
        second = SimpleNamespace(box=None, description="Local description")
        db = Mock()
        db.get.side_effect = lambda model, key, **kwargs: {1: deposit, 2: second}[key]
        sources = {
            "a": {"box": "Source box", "description": "Source description"},
            "b": {"box": "002", "description": "  "},
        }
        mappings = {("deposit", "a"): 1, ("deposit", "b"): 2}

        preview = sync_deposits(db, sources, mappings)
        self.assertEqual(preview["box_preserved"], 1)
        self.assertEqual(preview["box_fill"], 1)
        self.assertEqual(preview["description_fill"], 1)
        self.assertIsNone(deposit.description)
        self.assertIsNone(second.box)

        self.assertEqual(sync_deposits(db, sources, mappings, apply=True), preview)
        db.get.assert_any_call(models.Deposit, 1, with_for_update=True)
        self.assertEqual(deposit.box, "Local box")
        self.assertEqual(deposit.description, "Source description")
        self.assertEqual(second.box, "002")
        self.assertEqual(second.description, "Local description")
        self.assertEqual(sync_deposits(db, sources, mappings)["changed"], 0)

    def test_skips_ambiguous_unmapped_or_invalid_data(self):
        deposit = SimpleNamespace(box=None, description=None)
        db = Mock()
        db.get.side_effect = [None, deposit]
        fields = {"box": "x" * 256, "description": 123}
        sources = dict.fromkeys(["a", "b", "c", "d"], fields)
        mappings = {("deposit", "a"): 1, ("deposit", "stale"): 1,
                    ("deposit", "c"): 3, ("deposit", "d"): 4}
        counts = sync_deposits(db, sources, mappings, apply=True)
        for outcome in ("unmapped", "ambiguous", "missing_local", "box_invalid", "description_invalid"):
            self.assertEqual(counts[outcome], 1)
        self.assertEqual(counts["changed"], 0)
        self.assertIsNone(deposit.box)
        self.assertIsNone(deposit.description)


if __name__ == "__main__":
    unittest.main()
