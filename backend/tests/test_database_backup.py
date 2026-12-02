import gzip
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from sqlalchemy.engine import make_url

import database_backup as backup


class DatabaseBackupTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)

    def test_export_is_compressed_and_does_not_replace_file(self):
        destination = self.root / "export.sql.gz"
        command = [sys.executable, "-c", "print('SELECT 1;')"]
        backup.export_database(command, destination)
        with self.assertRaises(FileExistsError):
            backup.export_database(command, destination)
        self.assertEqual(gzip.decompress(destination.read_bytes()), b"SELECT 1;\n")

    def test_failed_export_does_not_publish_partial_dump(self):
        destination = self.root / "export.sql.gz"
        command = [sys.executable, "-c", "print('partial'); raise SystemExit(1)"]
        with self.assertRaises(RuntimeError):
            backup.export_database(command, destination)
        self.assertEqual(list(self.root.iterdir()), [])

    def test_corrupt_input_is_rejected_before_backup_or_import(self):
        source = self.root / "restore.sql.gz"
        source.write_bytes(gzip.compress(b"SELECT 1; ")[:-1])
        with patch.object(backup, "export_database") as export, patch("subprocess.run") as run:
            with self.assertRaises(EOFError):
                backup.import_database(source, ["client"], ["dump"])
        export.assert_not_called()
        run.assert_not_called()

    def test_failed_destination_backup_prevents_import(self):
        source = self.root / "restore.sql"
        source.write_text("SELECT 1;", encoding="utf-8")
        with (
            patch.object(backup, "backup_path", return_value=self.root / "before.sql.gz"),
            patch.object(backup, "export_database", side_effect=RuntimeError("dump failed")),
            patch("subprocess.run") as run,
        ):
            with self.assertRaisesRegex(RuntimeError, "dump failed"):
                backup.import_database(source, ["client"], ["dump"])
        run.assert_not_called()

    def test_import_requires_exact_destination_name(self):
        url = make_url("mysql+pymysql://user:secret@localhost/test_db")
        with patch.object(backup, "database_url", return_value=url), patch.object(backup, "dump_command") as dump:
            result = backup.main(["import", "export.sql.gz", "--confirm", "different_db"])
        self.assertEqual(result, 1)
        dump.assert_not_called()


if __name__ == "__main__":
    unittest.main()
