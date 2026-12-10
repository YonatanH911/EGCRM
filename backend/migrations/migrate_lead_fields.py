"""Add Dynamics-style lead fields without rewriting existing lead data."""

from sqlalchemy import inspect, text
from sqlalchemy.schema import CreateColumn

from database import engine
from models import Lead


FIELDS = ("name", "status_reason", "stage", "purchase_timeframe", "currency", "purchase_process", "description")


def ensure_lead_fields(connection):
    table = Lead.__table__
    inspector = inspect(connection)
    if not inspector.has_table(table.name):
        return

    present = {column["name"] for column in inspector.get_columns(table.name)}
    for name in FIELDS:
        if name not in present:
            definition = CreateColumn(table.c[name]).compile(dialect=connection.dialect)
            connection.execute(text(f"ALTER TABLE leads ADD COLUMN {definition}"))


if __name__ == "__main__":
    with engine.begin() as connection:
        ensure_lead_fields(connection)
    print("Lead fields are ready.")
