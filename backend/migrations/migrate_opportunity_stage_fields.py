"""Add sales-stage fields and active status to existing opportunities."""

from sqlalchemy import inspect, text
from sqlalchemy.schema import CreateColumn

from models import Opportunity


STAGE_COLUMNS = (
    "customer_need", "proposed_solution", "stakeholders_status", "competitors_status",
    "pursuit_team_status", "develop_proposal_status", "internal_review_status", "present_proposal_status",
    "final_proposal_status", "present_final_proposal_status", "decision_date", "thank_you_status", "debrief_status",
)


def ensure_opportunity_stage_fields(connection):
    table = Opportunity.__table__
    existing = {column["name"] for column in inspect(connection).get_columns(table.name)}
    for name in (*STAGE_COLUMNS, "is_active"):
        if name not in existing:
            definition = CreateColumn(table.c[name]).compile(dialect=connection.dialect)
            connection.execute(text(f"ALTER TABLE opportunities ADD COLUMN {definition}"))
