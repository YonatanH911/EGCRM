import json
import io
import tempfile
import threading
import unittest
from argparse import Namespace
from contextlib import redirect_stdout
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import call, patch
from urllib.parse import urlsplit

import release_readiness as readiness


class ReleaseReadinessTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.package = self.root / "package.json"
        self.state = self.root / "state.json"
        self.version = "0.2.9"
        self.rows = {name: [{"id": 1, "is_active": True}] for name in readiness.FIELDS}
        self.rows["activities"][0]["notes"] = "Private CRM text"
        self.requests = []
        test = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, format, *args):
                pass

            def reply(self, payload):
                body = json.dumps(payload).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def do_HEAD(self):
                self.send_response(200)
                self.send_header("Content-Type", "text/html")
                self.end_headers()

            def do_POST(self):
                test.requests.append(self.path)
                self.rfile.read(int(self.headers["Content-Length"]))
                self.reply({"access_token": "test-token"})

            def do_GET(self):
                path = urlsplit(self.path).path
                test.requests.append(path)
                if path == "/release.json":
                    self.reply({"version": test.version})
                    return
                if path == "/redirect":
                    self.send_response(302)
                    self.send_header("Location", "/api/activities")
                    self.end_headers()
                    return
                if self.headers.get("Authorization") != "Bearer test-token":
                    self.send_error(401)
                    return
                if path == "/api/users/me":
                    self.reply({"id": 1})
                else:
                    self.reply(test.rows[path.removeprefix("/api/")])

        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.addCleanup(server.server_close)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(server.shutdown)
        self.settings = {
            "SITE_URL": f"http://127.0.0.1:{server.server_port}",
            "LOGIN_EMAIL": "monitor@example.test",
            "LOGIN_PASSWORD": "test-password",
        }
        self.enter_patch(patch.multiple(readiness, PACKAGE=self.package, STATE_DIR=self.root))
        self.mail = self.enter_patch(patch.object(readiness, "send_report"))
        self.enter_patch(patch.object(readiness.time, "sleep"))
        self.assertEqual(self.run_check("baseline", self.version), 0)

    def enter_patch(self, context):
        result = context.start()
        self.addCleanup(context.stop)
        return result

    def run_check(self, action, version):
        self.package.write_text(json.dumps({"version": version}), encoding="utf-8")
        with redirect_stdout(io.StringIO()):
            return readiness.run(Namespace(action=action, replace=False, startup_failed=False), self.settings)

    def test_sends_once_after_minor_bump_and_ignores_patch_releases(self):
        self.version = "0.2.10"
        before = len(self.requests)
        self.assertEqual(self.run_check("check", "0.2.10"), 0)
        self.assertEqual(len(self.requests), before)
        self.mail.assert_not_called()
        self.version = "0.3.0"
        self.assertEqual(self.run_check("check", "0.3.0"), 0)
        self.assertEqual(self.run_check("check", "0.3.0"), 0)
        self.mail.assert_called_once()
        self.assertIn("PASS", self.mail.call_args.args[1])
        self.assertNotIn("Private CRM text", self.mail.call_args.args[2])

    def test_missing_data_fails_even_when_row_count_is_unchanged(self):
        baseline = json.loads(self.state.read_text())["baseline"]
        self.rows["contracts"][0]["id"] = 2
        self.rows["activities"][0]["notes"] = ""
        self.version = "0.3.0"
        self.assertEqual(self.run_check("check", self.version), 1)
        message = self.mail.call_args.args[2]
        self.assertIn("contracts: 1 baseline record(s) missing", message)
        self.assertIn("activities.notes: 1 previously populated field(s) now blank", message)
        self.assertEqual(json.loads(self.state.read_text())["baseline"], baseline)

    def test_stale_frontend_fails_without_sending_crm_credentials(self):
        self.requests.clear()
        self.assertEqual(self.run_check("check", "0.3.0"), 1)
        self.assertNotIn("/api/token", self.requests)
        self.assertIn("not serving the expected build", self.mail.call_args.args[2])

    def test_smtp_failure_does_not_consume_the_release(self):
        self.version = "0.3.0"
        self.mail.side_effect = readiness.CheckError("SMTP unavailable")
        with self.assertRaises(readiness.CheckError):
            self.run_check("check", self.version)
        self.assertEqual(json.loads(self.state.read_text())["last_reported"], "0.2.9")
        self.mail.side_effect = None
        self.assertEqual(self.run_check("check", self.version), 0)

    def test_http_redirect_is_not_followed(self):
        self.requests.clear()
        with self.assertRaisesRegex(readiness.CheckError, "HTTP 302"):
            readiness.Site(self.settings["SITE_URL"]).request("/redirect")
        self.assertEqual(self.requests, ["/redirect"])

    def test_duplicate_or_truncated_lists_are_not_accepted(self):
        with self.assertRaisesRegex(readiness.CheckError, "duplicate"):
            readiness.summarize_rows([{"id": 1}, {"id": 1}], ())
        with patch.object(readiness, "LIMIT", 1):
            with self.assertRaisesRegex(readiness.CheckError, "complete list"):
                readiness.summarize_rows([{"id": 1}], ())


class ReadinessEmailTests(unittest.TestCase):
    def test_starttls_happens_before_login_and_email(self):
        settings = {
            "EMAIL_FROM": "alerts@example.test",
            "EMAIL_TO": "owner@example.test",
            "SMTP_HOST": "smtp.example.test",
            "SMTP_PORT": "587",
            "SMTP_TLS": "starttls",
            "SMTP_USER": "alerts@example.test",
            "SMTP_PASSWORD": "test-credential",
        }
        with patch.object(readiness.smtplib, "SMTP") as connect:
            smtp = connect.return_value
            smtp.send_message.return_value = {}
            readiness.send_report(settings, "EGCRM check: PASS", "No records missing.")
            self.assertEqual([event[0] for event in smtp.method_calls], [
                "starttls", "login", "send_message",
            ])
            self.assertIn(call.login("alerts@example.test", "test-credential"), smtp.method_calls)
            message = smtp.send_message.call_args.args[0]
            self.assertEqual(message["To"], "owner@example.test")


if __name__ == "__main__":
    unittest.main()
