import unittest

from pydantic import ValidationError
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import Session

import crud
import models
import schemas
from migrations.migrate_lead_fields import FIELDS, ensure_lead_fields


class LeadTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        self.addCleanup(self.engine.dispose)

    def test_migration_is_additive_and_idempotent(self):
        with self.engine.begin() as connection:
            connection.execute(text("CREATE TABLE leads (id INTEGER PRIMARY KEY, title TEXT, status TEXT, value FLOAT)"))
            connection.execute(text("INSERT INTO leads VALUES (1, 'Existing topic', 'LOST', 127.5)"))
            ensure_lead_fields(connection)
            ensure_lead_fields(connection)
            self.assertTrue(set(FIELDS).issubset(column["name"] for column in inspect(connection).get_columns("leads")))
            row = connection.execute(text("SELECT title, status, value, description FROM leads WHERE id = 1")).one()
            self.assertEqual(tuple(row), ("Existing topic", "LOST", 127.5, None))

    def test_save_and_reload_lead_fields_without_changing_status_reason(self):
        models.Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            first = models.Contact(first_name="First", last_name="Contact")
            second = models.Contact(first_name="Second", last_name="Contact")
            db.add_all([first, second])
            db.commit()
            lead = crud.create_lead(db, schemas.LeadCreate(
                title="Existing", name="Dynamics name", status=models.LeadStatus.QUALIFIED,
                status_reason="Qualified", contact_ids=[first.id, second.id],
            ))
            lead_id = lead.id
            self.assertIsNone(lead.value)
            updates = schemas.LeadCreate(
                title="Updated topic", contact_id=second.id, stage="Propose",
                purchase_timeframe="Next Quarter", currency="GBP", value=123.25,
                purchase_process="committee", description="First line\nSecond line",
            )
            crud.update_lead(db, lead_id, updates)
            db.expire_all()
            response = schemas.LeadResponse.model_validate(crud.get_lead(db, lead_id))
            self.assertEqual(response.title, "Updated topic")
            self.assertEqual(response.name, "Dynamics name")
            self.assertEqual(response.status_reason, "Qualified")
            self.assertEqual(response.status, models.LeadStatus.QUALIFIED)
            self.assertEqual(response.stage, "Propose")
            self.assertEqual(response.purchase_timeframe, "Next Quarter")
            self.assertEqual(response.purchase_process, "committee")
            self.assertEqual(response.currency, "GBP")
            self.assertEqual(response.value, 123.25)
            self.assertEqual(response.description, "First line\nSecond line")
            self.assertEqual(response.contact.id, second.id)
            self.assertCountEqual(response.contact_ids, [first.id, second.id])

    def test_invalid_choices_are_rejected(self):
        for key, value in (("stage", "Other"), ("currency", "CAD"), ("purchase_timeframe", "Later"),
                           ("purchase_process", "other"), ("value", -5), ("value", float("inf"))):
            with self.subTest(key=key, value=value), self.assertRaises(ValidationError):
                schemas.LeadCreate(title="Topic", **{key: value})


if __name__ == "__main__":
    unittest.main()
