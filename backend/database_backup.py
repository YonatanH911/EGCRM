"""Export and restore the MySQL/MariaDB database configured for this checkout."""

import argparse
import gzip
import os
import shutil
import subprocess
import sys
import tempfile
import zlib
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy.engine import make_url
from sqlalchemy.exc import ArgumentError


BACKEND_DIR = Path(__file__).resolve().parent
BACKUP_DIR = BACKEND_DIR.parent / "backups"


def database_url():
    load_dotenv(BACKEND_DIR / ".env")
    try:
        url = make_url(os.environ["DATABASE_URL"])
    except (KeyError, ValueError, TypeError, ArgumentError):
        raise ValueError("Set a valid DATABASE_URL in backend/.env or the environment.") from None
    if url.get_backend_name() not in ("mysql", "mariadb") or not url.database or not url.username:
        raise ValueError("DATABASE_URL must name a MySQL/MariaDB database and user.")
    if url.query.keys() - {"charset", "unix_socket"}:
        raise ValueError("Unsupported DATABASE_URL options; check connection settings before backing up.")
    return url


def client_options(url):
    options = {
        "user": url.username,
        "password": url.password or "",
        "default-character-set": "utf8mb4",
    }
    socket = url.query.get("unix_socket")
    if socket:
        options.update(protocol="SOCKET", socket=socket)
    else:
        options.update(protocol="TCP", host=url.host or "localhost", port=str(url.port or 3306))
    return options


def quote_option(value):
    # MySQL option files interpret quotes and backslash escapes.
    if not isinstance(value, str) or "\0" in value:
        raise ValueError("Unsupported database connection option value.")
    for char, escaped in (("\\", "\\\\"), ('"', '\\"'), ("\n", "\\n"), ("\r", "\\r"), ("\t", "\\t")):
        value = value.replace(char, escaped)
    return f'"{value}"'


def require_tool(*names):
    for name in names:
        if executable := shutil.which(name):
            return executable
    raise ValueError(f"Install a database client that provides {' or '.join(names)}.")


def dump_command(database, defaults):
    executable = require_tool("mariadb-dump", "mysqldump")
    version = subprocess.check_output([executable, "--version"], text=True)
    command = [
        executable, defaults, "--single-transaction", "--quick",
        "--no-tablespaces", "--hex-blob", "--triggers", "--routines", "--events",
    ]
    if "mariadb" not in version.lower():
        command.append("--set-gtid-purged=OFF")
    return [*command, "--", database]


def backup_path(prefix="egcrm"):
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S_%fZ")
    BACKUP_DIR.mkdir(mode=0o700, exist_ok=True)
    return BACKUP_DIR / f"{prefix}_{stamp}.sql.gz"


def export_database(command, destination, *, env=None):
    if not destination.name.endswith(".sql.gz"):
        raise ValueError("Export filename must end in .sql.gz.")
    if destination.exists():
        raise FileExistsError(f"Backup already exists: {destination}")
    with tempfile.NamedTemporaryFile(dir=destination.parent) as temporary:
        with subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, env=env) as dump:
            with dump.stdout, gzip.GzipFile(filename="", fileobj=temporary, mode="wb") as archive:
                shutil.copyfileobj(dump.stdout, archive)
            if dump.wait():
                raise RuntimeError(f"Database export exited with code {dump.returncode}.")
        temporary.flush()
        os.fsync(temporary.fileno())
        # Publish only a finished dump and never overwrite a previous backup.
        os.link(temporary.name, destination)
    print(f"Backup saved: {destination}", flush=True)


def import_database(source, command, dump, *, env=None):
    if source.name.endswith(".sql.gz"):
        open_sql = gzip.open
    elif source.suffix == ".sql":
        open_sql = open
    else:
        raise ValueError("Import filename must end in .sql or .sql.gz.")

    # Read the entire input (including its gzip checksum) before executing SQL.
    with tempfile.TemporaryFile() as staged:
        with open_sql(source, "rb") as original:
            shutil.copyfileobj(original, staged)
        if not staged.tell():
            raise ValueError("The import file contains no SQL.")
        staged.seek(0)
        backup = backup_path("egcrm_before_import")
        export_database(dump, backup, env=env)
        try:
            subprocess.run(command, stdin=staged, check=True, env=env)
        except (subprocess.CalledProcessError, OSError, KeyboardInterrupt):
            print(f"Import interrupted or failed. The target may be partially changed. Backup: {backup}",
                  file=sys.stderr)
            raise
    print("Database import completed.")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    actions = parser.add_subparsers(dest="action", required=True)
    export = actions.add_parser("export", help="Create a compressed SQL backup.")
    export.add_argument("file", type=Path, nargs="?", help="Defaults to backups/egcrm_<timestamp>.sql.gz")
    restore = actions.add_parser("import", help="Restore a trusted SQL backup after backing up the target.")
    restore.add_argument("file", type=Path)
    restore.add_argument("--confirm", metavar="DATABASE", help="Exact name of the destination database.")
    args = parser.parse_args(argv)
    try:
        url = database_url()
        options = client_options(url)
        target = options.get("socket") or f"{options.get('host')}:{options.get('port')}"
        print(f"Database: {url.database} on {target}", flush=True)
        if args.action == "import" and args.confirm != url.database:
            raise ValueError("Import replaces tables. Stop EGCRM, then rerun with --confirm and the exact database name shown above.")

        with tempfile.TemporaryDirectory() as private_dir:
            option_file = Path(private_dir) / "client.cnf"
            fd = os.open(option_file, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                handle.write("[client]\n")
                for name, value in options.items():
                    handle.write(f"{name}={quote_option(value)}\n")
            defaults = f"--defaults-file={option_file}"
            client_env = os.environ.copy()
            client_env.pop("DATABASE_URL", None)
            client_env.pop("MYSQL_PWD", None)
            # MySQL reads its login file even with --defaults-file.
            client_env["MYSQL_TEST_LOGIN_FILE"] = str(Path(private_dir) / "unused-login-file")
            dump = dump_command(url.database, defaults)
            if args.action == "export":
                export_database(dump, args.file or backup_path(), env=client_env)
            else:
                client = require_tool("mariadb", "mysql")
                command = [client, defaults, "--binary-mode", "--database", url.database]
                import_database(args.file, command, dump, env=client_env)
    except (OSError, ValueError, RuntimeError, EOFError, zlib.error, subprocess.CalledProcessError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        return 130
    return 0


if __name__ == "__main__":
    sys.exit(main())
