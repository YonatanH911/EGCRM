import unittest
from datetime import date
from decimal import Decimal

from pydantic import ValidationError
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import Session

import crud
import models
import schemas
from migrations.migrate_opportunity_stage_fields import STAGE_COLUMNS, ensure_opportunity_stage_fields


class OpportunityTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        self.addCleanup(self.engine.dispose)
        models.Base.metadata.create_all(self.engine)

    def test_opportunities_start_empty_and_do_not_change_existing_leads(self):
        with Session(self.engine) as db:
            lead = crud.create_lead(db, schemas.LeadCreate(title="Existing lead", value=125))
            self.assertEqual(crud.get_opportunities(db), [])
            record = crud.create_opportunity(db, schemas.OpportunityCreate(topic="New opportunity"))
            self.assertEqual(record.stage, "Qualify")
            self.assertIsNone(record.estimated_revenue)
            self.assertEqual([row.topic for row in crud.get_opportunities(db)], ["New opportunity"])
            self.assertEqual([(row.id, row.title, row.value) for row in crud.get_leads(db)], [(lead.id, "Existing lead", 125)])

    def test_opportunity_fields_and_lookups_round_trip(self):
        with Session(self.engine) as db:
            buyer = models.Account(name="Buyer")
            account = models.Account(name="Associated account")
            contact = models.Contact(first_name="Contact", last_name="Person", email="contact@example.com")
            db.add_all([buyer, account, contact])
            db.commit()
            original = schemas.OpportunityCreate(
                topic="Contract extension", account_id=account.id, contact_id=contact.id,
                potential_customer_account_id=buyer.id, email="sales@example.com",
                estimated_close_date=date(2027, 2, 1), estimated_revenue="85925.26",
                budget_amount="50000.01", currency="GBP", rating="Warm", stage="Propose",
                purchase_timeframe="Next Quarter", purchase_process="committee", description="Notes",
                customer_need="Need a review\nby next week", proposed_solution="Schedule a review",
                stakeholders_status="completed", competitors_status="mark complete",
            )
            created = crud.create_opportunity(db, original)
            response = schemas.OpportunityResponse.model_validate(crud.get_opportunities(db)[0])
            self.assertEqual(response.estimated_close_date, date(2027, 2, 1))
            self.assertEqual(response.estimated_revenue, Decimal("85925.26"))
            self.assertEqual(response.budget_amount, Decimal("50000.01"))
            self.assertEqual(response.account.name, "Associated account")
            self.assertEqual(response.contact.email, "contact@example.com")
            self.assertEqual(response.potential_customer_account.name, "Buyer")
            self.assertEqual(response.email, "sales@example.com")
            self.assertEqual((response.stage, response.rating, response.purchase_timeframe, response.purchase_process, response.description),
                             ("Propose", "Warm", "Next Quarter", "committee", "Notes"))
            self.assertEqual(response.customer_need, "Need a review\nby next week")
            self.assertEqual(response.proposed_solution, "Schedule a review")
            self.assertEqual(response.stakeholders_status, "completed")
            self.assertEqual(response.competitors_status, "mark complete")

            edit = schemas.OpportunityCreate(**(original.model_dump() | {
                "potential_customer_account_id": None, "potential_customer_contact_id": contact.id,
                "estimated_revenue": None, "rating": "Hot",
            }))
            updated = crud.update_opportunity(db, crud.get_opportunity(db, created.id), edit)
            self.assertIsNone(updated.potential_customer_account)
            self.assertEqual(updated.potential_customer_contact.id, contact.id)
            self.assertIsNone(updated.estimated_revenue)
            self.assertEqual(updated.budget_amount, Decimal("50000.01"))
            self.assertEqual(updated.stakeholders_status, "completed")

    def test_rejects_two_customers_invalid_rating_and_invalid_amount(self):
        for invalid in (
            {"potential_customer_contact_id": 1, "potential_customer_account_id": 2},
            {"rating": "Urgent"}, {"budget_amount": "-5.00"}, {"estimated_revenue": "5.001"},
            {"email": "not an email"}, {"stakeholders_status": "pending"}, {"competitors_status": "done"},
            {"internal_review_status": "pending"}, {"decision_date": "2027-02-30"},
        ):
            with self.subTest(invalid=invalid), self.assertRaises(ValidationError):
                schemas.OpportunityCreate(topic="Test", **invalid)

    def test_stage_details_survive_other_stage_edits_and_older_clients(self):
        with Session(self.engine) as db:
            record = crud.create_opportunity(db, schemas.OpportunityCreate(
                topic="Pipeline", stage="Develop", customer_need="Existing need",
            ))
            crud.update_opportunity(db, record, schemas.OpportunityCreate(
                topic="Pipeline", stage="Propose", pursuit_team_status="completed",
                develop_proposal_status="mark complete", internal_review_status="completed",
                present_proposal_status="mark complete",
            ))
            crud.update_opportunity(db, record, schemas.OpportunityCreate(
                topic="Pipeline", stage="Close", final_proposal_status="completed",
                present_final_proposal_status="mark complete", decision_date="2027-02-15",
                thank_you_status="completed", debrief_status="mark complete",
            ))
            crud.update_opportunity(db, record, schemas.OpportunityCreate(topic="Renamed", stage="Close"))
            response = schemas.OpportunityResponse.model_validate(record)
            self.assertEqual(response.customer_need, "Existing need")
            self.assertEqual(response.pursuit_team_status, "completed")
            self.assertEqual(response.develop_proposal_status, "mark complete")
            self.assertEqual(response.internal_review_status, "completed")
            self.assertEqual(response.present_proposal_status, "mark complete")
            self.assertEqual(response.final_proposal_status, "completed")
            self.assertEqual(response.present_final_proposal_status, "mark complete")
            self.assertEqual(response.decision_date, date(2027, 2, 15))
            self.assertEqual(response.thank_you_status, "completed")
            self.assertEqual(response.debrief_status, "mark complete")
            crud.update_opportunity(db, record, schemas.OpportunityCreate(topic="Renamed", stage="Close", decision_date=None))
            self.assertIsNone(record.decision_date)

    def test_close_without_conversion_stays_active(self):
        with Session(self.engine) as db:
            record = crud.create_opportunity(db, schemas.OpportunityCreate(topic="Not ready", stage="Close"))
            self.assertTrue(record.is_active)
            self.assertIsNone(record.converted_contract_id)
            self.assertEqual(crud.get_contracts(db), [])

    def test_conversion_creates_linked_draft_and_marks_opportunity_inactive(self):
        with Session(self.engine) as db:
            customer = models.Account(name="Customer account")
            db.add(customer)
            db.commit()
            record = crud.create_opportunity(db, schemas.OpportunityCreate(topic="Pipeline"))
            updated = crud.update_opportunity(db, record, schemas.OpportunityCreate(
                topic="Contract - not a supplier name", stage="Close", potential_customer_account_id=customer.id,
                description="Existing notes", decision_date="2027-02-15", estimated_revenue="400.00",
            ), convert=True)
            self.assertFalse(updated.is_active)
            self.assertEqual(updated.decision_date, date(2027, 2, 15))
            [created] = crud.get_contracts(db)
            self.assertEqual(updated.converted_contract_id, created.id)
            self.assertEqual(created.source_opportunity_id, updated.id)
            self.assertEqual(created.status, models.ContractStatus.DRAFT)
            self.assertEqual(created.title, "Contract - not a supplier name")
            self.assertEqual(created.beneficiary_account_id, customer.id)
            self.assertEqual(created.beneficiary_title, "Customer account")
            self.assertEqual(created.description, "Existing notes")
            self.assertIsNone(created.supplier_title)
            self.assertIsNone(created.start_date)
            self.assertIsNone(created.beneficiary_annual_fee)

    def test_new_opportunity_can_convert_on_first_save(self):
        with Session(self.engine) as db:
            record = crud.create_opportunity(db, schemas.OpportunityCreate(
                topic="No linked customer", stage="Close",
            ), convert=True)
            self.assertFalse(record.is_active)
            self.assertIsNone(crud.get_contract(db, record.converted_contract_id).beneficiary_account_id)

    def test_reactivation_keeps_the_existing_contract_and_stage(self):
        with Session(self.engine) as db:
            record = crud.create_opportunity(db, schemas.OpportunityCreate(
                topic="Existing deal", stage="Close", decision_date="2027-01-03",
            ), convert=True)
            contract_id = record.converted_contract_id
            restored = crud.set_opportunity_active(db, record, True)
            self.assertTrue(restored.is_active)
            self.assertEqual(restored.stage, "Close")
            self.assertEqual(restored.decision_date, date(2027, 1, 3))
            self.assertEqual(restored.converted_contract_id, contract_id)
            self.assertEqual(crud.get_contract(db, contract_id).source_opportunity_id, record.id)
            self.assertEqual(len(crud.get_contracts(db)), 1)

    def test_deactivation_only_changes_active_status(self):
        with Session(self.engine) as db:
            record = crud.create_opportunity(db, schemas.OpportunityCreate(
                topic="Existing deal", stage="Propose", rating="Hot", customer_need="Keep this note",
            ))
            updated = crud.set_opportunity_active(db, record, False)
            self.assertFalse(updated.is_active)
            self.assertEqual((updated.stage, updated.rating, updated.customer_need), ("Propose", "Hot", "Keep this note"))
            self.assertIsNone(updated.converted_contract_id)

    def test_deleting_opportunity_leaves_linked_contract_intact(self):
        with Session(self.engine) as db:
            record = crud.create_opportunity(db, schemas.OpportunityCreate(
                topic="Draft to keep", stage="Close", description="Keep this note",
            ), convert=True)
            opportunity_id, contract_id = record.id, record.converted_contract_id
            crud.delete_opportunity(db, record)
            self.assertIsNone(crud.get_opportunity(db, opportunity_id))
            self.assertIsNone(db.get(models.OpportunityContract, opportunity_id))
            contract = crud.get_contract(db, contract_id)
            self.assertEqual(contract.title, "Draft to keep")
            self.assertEqual(contract.description, "Keep this note")
            self.assertIsNone(contract.source_opportunity_id)


class OpportunityStageMigrationTests(unittest.TestCase):
    def test_adds_optional_fields_without_changing_existing_records(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        with engine.begin() as connection:
            connection.execute(text("CREATE TABLE opportunities (id INTEGER PRIMARY KEY, topic TEXT, stage TEXT, customer_need TEXT)"))
            connection.execute(text("INSERT INTO opportunities VALUES (1, 'Existing topic', 'Develop', 'Existing need')"))
            ensure_opportunity_stage_fields(connection)
            ensure_opportunity_stage_fields(connection)
            columns = {column["name"] for column in inspect(connection).get_columns("opportunities")}
            self.assertTrue(set(STAGE_COLUMNS).issubset(columns))
            row = connection.execute(text("SELECT * FROM opportunities")).one()
            self.assertEqual(tuple(row), (1, "Existing topic", "Develop", "Existing need") + (None,) * (len(STAGE_COLUMNS) - 1) + (1,))


if __name__ == "__main__":
    unittest.main()
