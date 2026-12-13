"""Check the deployed CRM and email a report after a release series advances."""

import argparse
import fcntl
import json
import re
import smtplib
import ssl
import tempfile
import time
from email.message import EmailMessage
from http.client import HTTPException
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from dotenv import dotenv_values


BACKEND = Path(__file__).resolve().parent
CONFIG = BACKEND / ".env.readiness"
STATE_DIR = BACKEND / ".release-readiness"
PACKAGE = BACKEND.parent / "frontend" / "package.json"
LIMIT = 10000
MAX_RESPONSE = 32 * 1024 * 1024
FIELDS = {
    "accounts": ("name", "website", "phone", "street", "city", "country", "primary_contact_id"),
    "contacts": ("first_name", "last_name", "email", "phone", "mobile_phone", "account_id"),
    "contracts": (
        "beneficiary_title", "supplier_title", "beneficiary_account_id", "supplier_account_id",
        "beneficiary_management_contact", "beneficiary_technical_contact", "beneficiary_financial_contact",
        "supplier_management_contact", "supplier_technical_contact", "supplier_financial_contact",
        "beneficiary_currency", "beneficiary_set_up_fee", "beneficiary_annual_fee",
        "beneficiary_updates", "beneficiary_ext_verification", "supplier_currency",
        "supplier_set_up_fee", "supplier_annual_fee", "supplier_updates", "supplier_ext_verification",
    ),
    "deposits": (
        "reference_number", "product_name", "vault_id", "box", "date_vaulted",
        "confirmation_sent", "date_confirmation_sent", "verified_by_contact_id",
        "is_confirmation_sent", "date_report_sent",
    ),
    "activities": ("subject", "notes", "due_date", "task_type_id", "contact_id"),
    "vaults": ("name",),
    "leads": (),
    "opportunities": ("topic", "stage", "account_id", "contact_id", "potential_customer_account_id",
                      "potential_customer_contact_id", "estimated_close_date", "estimated_revenue", "email",
                      "customer_need", "proposed_solution", "stakeholders_status", "competitors_status",
                      "pursuit_team_status", "develop_proposal_status", "internal_review_status", "present_proposal_status",
                      "final_proposal_status", "present_final_proposal_status", "decision_date", "thank_you_status", "debrief_status", "converted_contract_id"),
    "task-types": ("name",),
}


class CheckError(Exception):
    pass


def release_series(version):
    if not isinstance(version, str) or not re.fullmatch(r"(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)", version):
        raise CheckError("Expected a release version in MAJOR.MINOR.PATCH format.")
    return tuple(int(part) for part in version.split(".")[:2])


class NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        # Never forward CRM credentials or bearer tokens to a redirected URL.
        return None


class Site:
    def __init__(self, origin):
        try:
            url = urlsplit(origin)
            if url.port == 0:
                raise ValueError
        except ValueError:
            raise CheckError("Invalid SITE_URL.") from None
        loopback = url.hostname in {"localhost", "127.0.0.1", "::1"}
        if (
            not url.hostname or url.username is not None or url.password is not None
            or url.path not in ("", "/") or url.query or url.fragment
            or (url.scheme != "https" and not (url.scheme == "http" and loopback))
        ):
            raise CheckError("SITE_URL must be an HTTPS origin (or HTTP on loopback).")
        self.origin = origin.rstrip("/")
        self.opener = build_opener(NoRedirects())
        self.token = None

    def request(self, path, *, token=False, form=None, method=None):
        headers = {"Cache-Control": "no-cache"}
        if token:
            headers["Authorization"] = f"Bearer {self.token}"
        data = None
        if form is not None:
            headers["Content-Type"] = "application/x-www-form-urlencoded"
            data = urlencode(form).encode()
        try:
            with self.opener.open(Request(self.origin + path, data, headers, method=method), timeout=8) as response:
                if method == "HEAD":
                    if response.headers.get_content_type() != "text/html":
                        raise CheckError(f"{path}: expected an HTML page.")
                    return
                payload = response.read(MAX_RESPONSE + 1)
        except HTTPError as exc:
            exc.close()
            raise CheckError(f"{path}: HTTP {exc.code}.") from None
        except (URLError, OSError, HTTPException) as exc:
            raise CheckError(f"{path}: connection failed ({type(exc).__name__}).") from None
        if len(payload) > MAX_RESPONSE:
            raise CheckError(f"{path}: response exceeds the check's size limit.")
        try:
            return json.loads(payload)
        except (ValueError, UnicodeError):
            raise CheckError(f"{path}: expected JSON.") from None

    def check_version(self, version):
        for attempt in range(4):
            try:
                deployed = self.request(f"/release.json?version={version}")
                if not isinstance(deployed, dict) or deployed.get("version") != version:
                    raise CheckError(f"The website is not serving the expected build (v{version}).")
                self.request("/login", method="HEAD")
                return
            except CheckError:
                if attempt == 3:
                    raise
                time.sleep(2)

    def login(self, settings):
        response = self.request("/api/token", form={
            "username": settings["LOGIN_EMAIL"],
            "password": settings["LOGIN_PASSWORD"],
        })
        if not isinstance(response, dict) or not isinstance(response.get("access_token"), str) or not response["access_token"]:
            raise CheckError("CRM login did not return an access token.")
        self.token = response["access_token"]
        user = self.request("/api/users/me", token=True)
        if not isinstance(user, dict) or type(user.get("id")) is not int:
            raise CheckError("The authenticated user endpoint did not return a CRM user.")


def is_populated(value):
    return value is not None and (not isinstance(value, str) or bool(value.strip()))


def summarize_rows(rows, fields):
    if not isinstance(rows, list) or len(rows) >= LIMIT:
        raise CheckError("Expected a complete list below the check's record limit.")
    ids = set()
    populated = {field: [] for field in fields}
    active = inactive = 0
    for row in rows:
        if not isinstance(row, dict) or type(row.get("id")) is not int or row["id"] in ids:
            raise CheckError("The list contains missing, invalid, or duplicate record IDs.")
        ids.add(row["id"])
        active += row.get("is_active") is True
        inactive += row.get("is_active") is False
        for field in fields:
            if is_populated(row.get(field)):
                populated[field].append(row["id"])
    return {"ids": sorted(ids), "populated": populated, "active": active, "inactive": inactive}


def compare_snapshot(name, before, after):
    current_ids = set(after["ids"])
    missing = len(set(before["ids"]) - current_ids)
    issues = [f"{name}: {missing} baseline record(s) missing."] if missing else []
    for field, expected in before["populated"].items():
        if field in after["populated"]:
            cleared = len((set(expected) & current_ids) - set(after["populated"][field]))
            if cleared:
                issues.append(f"{name}.{field}: {cleared} previously populated field(s) now blank.")
    if before["active"] and not after["active"]:
        issues.append(f"{name}: no active records remain.")
    return issues


def inspect_site(site, version, settings, baseline):
    snapshot, lines, failures = {}, [], []
    try:
        site.check_version(version)
        lines.append("Website: login page and deployed version verified.")
        site.login(settings)
        lines.append("API: CRM sign-in and authenticated user endpoint passed.")
    except CheckError as exc:
        return snapshot, lines, [str(exc)]
    for name, fields in FIELDS.items():
        try:
            query = "" if name == "task-types" else f"?skip=0&limit={LIMIT}"
            table = summarize_rows(site.request(f"/api/{name}{query}", token=True), fields)
        except CheckError as exc:
            failures.append(f"{name}: {exc}")
            continue
        snapshot[name] = table
        line = f"{name}: {len(table['ids'])} record(s)"
        if table["active"] or table["inactive"]:
            line += f" ({table['active']} active, {table['inactive']} inactive)"
        lines.append(f"{line}.")
        if baseline is not None and name in baseline:
            failures.extend(compare_snapshot(name, baseline[name], table))
    return snapshot, lines, failures


def send_report(settings, subject, body):
    message = EmailMessage()
    try:
        message["From"] = settings["EMAIL_FROM"]
        message["To"] = settings["EMAIL_TO"]
        message["Subject"] = subject
        message.set_content(body)
        host, port = settings["SMTP_HOST"], int(settings["SMTP_PORT"])
        context = ssl.create_default_context()
        if settings["SMTP_TLS"] == "implicit":
            smtp = smtplib.SMTP_SSL(host, port, timeout=15, context=context)
        else:
            smtp = smtplib.SMTP(host, port, timeout=15)
        with smtp:
            if settings["SMTP_TLS"] == "starttls":
                smtp.starttls(context=context)
            if settings.get("SMTP_USER"):
                smtp.login(settings["SMTP_USER"], settings["SMTP_PASSWORD"])
            if smtp.send_message(message):
                raise CheckError("SMTP refused some report recipients.")
    except (OSError, ValueError, smtplib.SMTPException) as exc:
        raise CheckError(f"Report delivery failed ({type(exc).__name__}); check SMTP settings.") from None


def read_settings():
    if not CONFIG.is_file():
        raise CheckError(f"Configure {CONFIG.name} before enabling release checks.")
    if CONFIG.stat().st_mode & 0o077:
        raise CheckError(f"Restrict {CONFIG.name} permissions with chmod 600 before running checks.")
    settings = dotenv_values(CONFIG, interpolate=False)
    required = ("SITE_URL", "LOGIN_EMAIL", "LOGIN_PASSWORD", "EMAIL_FROM", "EMAIL_TO", "SMTP_HOST", "SMTP_PORT", "SMTP_TLS")
    missing = [key for key in required if not settings.get(key)]
    if missing:
        raise CheckError(f"Missing settings: {', '.join(missing)}.")
    if settings["SMTP_TLS"] not in ("implicit", "starttls"):
        raise CheckError("SMTP_TLS must be implicit or starttls.")
    if bool(settings.get("SMTP_USER")) != bool(settings.get("SMTP_PASSWORD")):
        raise CheckError("Set both SMTP_USER and SMTP_PASSWORD, or neither for an authorized relay.")
    return settings


def save_state(path, state):
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as handle:
            temporary = Path(handle.name)
            json.dump(state, handle)
        temporary.replace(path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def run(args, settings):
    version = json.loads(PACKAGE.read_text(encoding="utf-8"))["version"]
    series = release_series(version)
    site = Site(settings["SITE_URL"])
    path = STATE_DIR / "state.json"
    state = json.loads(path.read_text(encoding="utf-8")) if path.is_file() else None
    if args.action == "baseline":
        if state is not None and not args.replace:
            raise CheckError("Baseline already exists. Use baseline --replace only after reviewing intentional changes.")
        snapshot, lines, failures = inspect_site(site, version, settings, None)
        if failures or not any(table["ids"] for table in snapshot.values()):
            raise CheckError("Baseline not saved. " + " ".join(failures or ["Every CRM list is empty."]))
        save_state(path, {"site": site.origin, "last_reported": version, "baseline": snapshot})
        print("\n".join([f"Baseline saved for v{version}.", *lines]))
        return 0

    if state is None or state["site"] != site.origin:
        raise CheckError("No baseline for this site. Run baseline against a known-good deployment first.")
    if args.action == "check" and series <= release_series(state["last_reported"]):
        return 0

    snapshot, lines, failures = inspect_site(site, version, settings, state["baseline"])
    if args.startup_failed:
        failures.insert(0, "PM2 reported an error starting or restarting EGCRM.")
    result = "FAIL" if failures else "PASS"
    subject = f"EGCRM v{version} release check: {result}"
    body = "\n".join([
        subject, f"Site: {site.origin}", "", *lines, "",
        *(failures or ["No baseline records or tracked populated fields were lost."]),
        "", "Read-only check. Intentional deletions or field clearing require review.",
    ])
    print(body, flush=True)
    send_report(settings, subject, body)
    if series >= release_series(state["last_reported"]):
        state["last_reported"] = version
        if not failures:
            state["baseline"] = snapshot
        save_state(path, state)
    return 1 if failures else 0


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    actions = parser.add_subparsers(dest="action", required=True)
    baseline = actions.add_parser("baseline", help="Record the known-good site without sending email.")
    baseline.add_argument("--replace", action="store_true")
    check = actions.add_parser("check", help="Email only when the major/minor release advances.")
    check.add_argument("--startup-failed", action="store_true", help=argparse.SUPPRESS)
    report = actions.add_parser("report", help="Run and email a report even for the same release.")
    report.set_defaults(startup_failed=False)
    try:
        args = parser.parse_args(argv)
        settings = read_settings()
        STATE_DIR.mkdir(mode=0o700, exist_ok=True)
        with (STATE_DIR / "lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            return run(args, settings)
    except CheckError as exc:
        print(f"Release readiness: {exc}", flush=True)
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f"Release readiness could not finish ({type(exc).__name__}); check local config and state.", flush=True)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
