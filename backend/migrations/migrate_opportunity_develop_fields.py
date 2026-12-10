"""Add optional Develop-stage fields to existing opportunities."""

from sqlalchemy import inspect, text
from sqlalchemy.schema import CreateColumn

from models import Opportunity


DEVELOP_COLUMNS = ("customer_need", "proposed_solution", "stakeholders_status", "competitors_status")


def ensure_opportunity_develop_fields(connection):
    table = Opportunity.__table__
    existing = {column["name"] for column in inspect(connection).get_columns(table.name)}
    for name in DEVELOP_COLUMNS:
        if name not in existing:
            definition = CreateColumn(table.c[name]).compile(dialect=connection.dialect)
            connection.execute(text(f"ALTER TABLE opportunities ADD COLUMN {definition}"))
