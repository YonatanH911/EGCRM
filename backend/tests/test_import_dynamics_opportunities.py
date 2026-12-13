import contextlib
import io
import json
import tempfile
import unittest
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from unittest.mock import patch

from sqlalchemy import create_engine, select, text
from sqlalchemy.orm import Session

import models
from migrations import import_dynamics_opportunities as importer
from migrations.import_dynamics_opportunities import apply_import, plan_import


ACCOUNT = "e8f54972-1cef-4c5f-bfc5-cf0fde3f0001"
CONTACT = "e8f54972-1cef-4c5f-bfc5-cf0fde3f0002"
FIRST = "e8f54972-1cef-4c5f-bfc5-cf0fde3f0003"
SECOND = "e8f54972-1cef-4c5f-bfc5-cf0fde3f0004"


class OpportunityImportTests(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        models.Base.metadata.create_all(engine)
        self.db = Session(engine)
        self.addCleanup(self.db.close)
        self.db.execute(text("CREATE TABLE legacy_import_ids (entity_type TEXT, source_id TEXT, local_id INTEGER, PRIMARY KEY (entity_type, source_id))"))
        self.db.add_all([models.Account(id=1, name="Mapped account"), models.Contact(id=2, first_name="Mapped", last_name="Contact")])
        self.db.execute(text("INSERT INTO legacy_import_ids VALUES ('account', :account, 1), ('contact', :contact, 2)"),
                        {"account": ACCOUNT, "contact": CONTACT})
        self.db.commit()

    def row(self, **changes):
        return {"name": "Dynamics opportunity", "statecode": 0, "salesstage": 0,
                "createdon": "2025-12-31T09:10:11Z", **changes}

    def test_import_uses_stage_and_guid_links_without_creating_contracts(self):
        sources = {FIRST: self.row(**{
            "egcrm_process_stage": {"name": "Develop"}, "_customerid_value": CONTACT,
            "_customerid_value@Microsoft.Dynamics.CRM.lookuplogicalname": "contact",
            "_parentaccountid_value": ACCOUNT, "_parentcontactid_value": CONTACT,
            "estimatedclosedate": "2027-05-01T00:00:00Z", "estimatedvalue": Decimal("200.13"),
            "budgetamount": Decimal("100.21"), "opportunityratingcode": 1, "purchasetimeframe": 2,
            "purchaseprocess": 1, "transactioncurrencyid": {"isocurrencycode": "GBP"},
            "identifycustomercontacts": True, "identifycompetitors": False,
            "customerneed": "First line\nsecond line", "finaldecisiondate": "2027-05-02",
        }), SECOND: self.row(statecode=1, finaldecisiondate="2025-10-01")}
        changes, counts, issues, _ = plan_import(self.db, sources, "identifycustomercontacts")
        self.assertEqual((counts["create_active"], counts["create_inactive"]), (1, 1))
        self.assertFalse(issues)
        self.assertEqual(self.db.scalars(select(models.Opportunity)).all(), [])
        apply_import(self.db, changes)
        self.db.commit()
        active, closed = self.db.scalars(select(models.Opportunity).order_by(models.Opportunity.id)).all()
        self.assertEqual((active.stage, active.account_id, active.contact_id), ("Develop", 1, 2))
        self.assertEqual(active.potential_customer_contact_id, 2)
        self.assertEqual((active.rating, active.purchase_timeframe, active.purchase_process, active.currency),
                         ("Hot", "Next Quarter", "committee", "GBP"))
        self.assertEqual((active.estimated_revenue, active.budget_amount), (Decimal("200.13"), Decimal("100.21")))
        self.assertEqual((active.estimated_close_date, active.decision_date), (date(2027, 5, 1), date(2027, 5, 2)))
        self.assertEqual(active.created_at, datetime(2025, 12, 31, 9, 10, 11))
        self.assertEqual((active.stakeholders_status, active.competitors_status, active.customer_need),
                         ("completed", "mark complete", "First line\nsecond line"))
        self.assertFalse(closed.is_active)
        self.assertEqual(closed.stage, "Close")
        self.assertEqual(self.db.scalars(select(models.Contract)).all(), [])
        changes, counts, _, _ = plan_import(self.db, sources, "identifycustomercontacts")
        self.assertFalse(changes)
        self.assertEqual(counts["unchanged"], 2)

    def test_preview_flags_manual_collision_and_unresolved_lookups(self):
        self.db.add(models.Opportunity(topic="A manual deal"))
        self.db.commit()
        sources = {FIRST: self.row(name="A MANUAL deal"), SECOND: self.row(
            salesstage=None, _parentcontactid_value=FIRST, emailaddress="invalid email",
        )}
        [change], counts, issues, _ = plan_import(self.db, sources, None)
        self.assertEqual((counts["skipped"], counts["create_active"]), (1, 1))
        self.assertEqual(dict(issues), {"topic matches an unmapped EGCRM opportunity": 1, "missing stage": 1,
                                        "unmapped contact_id": 1, "invalid email": 1})
        self.assertNotIn("contact_id", change.values)
        self.assertNotIn("email", change.values)

    def test_existing_edits_and_alternative_customer_type_are_preserved(self):
        sources = {FIRST: self.row(_customerid_value=ACCOUNT, **{
            "_customerid_value@Microsoft.Dynamics.CRM.lookuplogicalname": "account",
        })}
        changes, _, _, _ = plan_import(self.db, sources, None)
        apply_import(self.db, changes)
        self.db.commit()
        [record] = self.db.scalars(select(models.Opportunity)).all()
        record.is_active = False
        record.stage = "Propose"
        record.description = "Local notes"
        self.db.commit()
        changes, _, _, _ = plan_import(self.db, {FIRST: self.row(description="Different notes", proposedsolution="Draft",
                                                                 _customerid_value=CONTACT, **{
            "_customerid_value@Microsoft.Dynamics.CRM.lookuplogicalname": "contact",
        })}, None)
        apply_import(self.db, changes)
        self.db.commit()
        self.assertEqual(record.description, "Local notes")
        self.assertEqual(record.proposed_solution, "Draft")
        self.assertEqual(record.stage, "Propose")
        self.assertEqual(record.potential_customer_account_id, 1)
        self.assertIsNone(record.potential_customer_contact_id)
        self.assertFalse(record.is_active)

    def test_cli_blocks_apply_until_unresolved_links_are_reviewed(self):
        with tempfile.TemporaryDirectory() as directory:
            file = Path(directory) / "opportunities.json"
            file.write_text(json.dumps({
                "format": importer.FORMAT, "count": 1, "read_only": True,
                "records": [self.row(opportunityid=FIRST, _parentcontactid_value=SECOND)],
            }), encoding="utf-8")
            out = io.StringIO()
            with patch.object(importer, "SessionLocal", return_value=self.db), contextlib.redirect_stdout(out):
                with patch("sys.argv", ["importer", str(file)]):
                    self.assertEqual(importer.main(), 0)
                with patch("sys.argv", ["importer", str(file), "--apply"]):
                    self.assertEqual(importer.main(), 2)
            self.assertIn("unmapped contact_id: 1", out.getvalue())
            self.assertIn("No changes committed", out.getvalue())
            self.assertEqual(self.db.scalars(select(models.Opportunity)).all(), [])


if __name__ == "__main__":
    unittest.main()
