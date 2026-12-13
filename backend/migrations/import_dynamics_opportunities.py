"""Preview or import the read-only Dynamics Opportunities JSON snapshot."""

from __future__ import annotations

import argparse
import json
import re
from collections import Counter
from dataclasses import dataclass
from datetime import date, datetime, timezone
from decimal import Decimal
from pathlib import Path
from uuid import UUID

from pydantic import ValidationError
from sqlalchemy import select, text
from sqlalchemy.exc import SQLAlchemyError

import models
from database import SessionLocal
from migrations.repair_import_collisions_from_json import load_mappings
from schemas import OpportunityCreate


FORMAT = "egcrm-dynamics-opportunities-v1"
STAGES = ("Qualify", "Develop", "Propose", "Close")
STAGE_CODES = dict(enumerate(STAGES))
RATINGS = {1: "Hot", 2: "Warm", 3: "Cold"}
TIMEFRAMES = dict(enumerate(("Immediate", "This Quarter", "Next Quarter", "This Year", "Unknown")))
PROCESSES = {0: "individual", 1: "committee", 2: "unknown"}
CURRENCIES = {"EUR", "ILS", "GBP", "USD"}
COMPLETIONS = {
    "competitors_status": "identifycompetitors",
    "pursuit_team_status": "identifypursuitteam",
    "develop_proposal_status": "developproposal",
    "internal_review_status": "completeinternalreview",
    "present_proposal_status": "presentproposal",
    "final_proposal_status": "completefinalproposal",
    "present_final_proposal_status": "presentfinalproposal",
    "thank_you_status": "sendthankyounote",
    "debrief_status": "filedebrief",
}


@dataclass
class Change:
    source_id: str
    current: models.Opportunity | None
    values: dict


def guid(value) -> str:
    try:
        return str(UUID(str(value)))
    except (TypeError, ValueError):
        return ""


def load_export(path: Path):
    with path.open(encoding="utf-8-sig") as stream:
        data = json.load(stream, parse_float=Decimal)
    if not isinstance(data, dict) or data.get("format") != FORMAT or data.get("read_only") is not True:
        raise ValueError("Use a JSON file from export_dynamics_opportunities.js.")
    records = data.get("records")
    if not isinstance(records, list) or type(data.get("count")) is not int or data["count"] != len(records):
        raise ValueError("The export record count does not match the data.")
    sources = {}
    for row_number, row in enumerate(records, 1):
        source_id = guid(row.get("opportunityid")) if isinstance(row, dict) else ""
        if not source_id or source_id in sources:
            raise ValueError(f"Opportunity row {row_number} has a missing or duplicate Dynamics ID.")
        sources[source_id] = row
    stakeholders = data.get("stakeholders_attribute")
    if stakeholders is not None and (not isinstance(stakeholders, str) or not re.fullmatch(r"[a-z0-9_]+", stakeholders)):
        raise ValueError("Invalid stakeholder column metadata.")
    return sources, stakeholders


def blank(value):
    return value is None or (isinstance(value, str) and not value.strip())


def source_stage(row):
    if row.get("statecode") in (1, 2):
        return "Close"
    process = row.get("egcrm_process_stage")
    if not isinstance(process, dict):
        process = {}
    name = str(process.get("name") or "").strip().casefold()
    if name in {"qualify", "qualified", "develop", "propose", "close"}:
        return "Qualify" if name == "qualified" else name.capitalize()
    category = process.get("category")
    if type(category) is int and category in STAGE_CODES:
        return STAGE_CODES[category]
    salesstage = row.get("salesstage")
    if type(salesstage) is int and salesstage in STAGE_CODES:
        return STAGE_CODES[salesstage]
    match = re.fullmatch(r"(?:\d+\s*[-.:]\s*)?(qualify|develop|propose|close)", str(row.get("stepname") or "").strip(), re.I)
    return match[1].capitalize() if match else None


def row_values(row, stakeholders, resolve, issue):
    state = row.get("statecode")
    if type(state) is not int or state not in (0, 1, 2):
        issue("unrecognized state")
        return None
    try:
        created = datetime.fromisoformat(str(row.get("createdon")).replace("Z", "+00:00"))
        if created.tzinfo is not None:
            created = created.astimezone(timezone.utc).replace(tzinfo=None)
        if created.year < 1000:
            raise ValueError
    except ValueError:
        issue("invalid creation date")
        return None
    topic = row.get("name")
    if not isinstance(topic, str) or not topic.strip() or len(topic.strip()) > 255:
        issue("invalid topic")
        return None
    stage = source_stage(row)
    if not stage:
        issue("missing stage")
    values = {"topic": topic.strip(), "stage": stage or "Qualify"}
    for target, field in {
        "email": "emailaddress", "description": "description", "budget_amount": "budgetamount",
        "estimated_revenue": "estimatedvalue", "customer_need": "customerneed", "proposed_solution": "proposedsolution",
    }.items():
        if not blank(row.get(field)):
            values[target] = row[field]

    for target, field, choices in (
        ("rating", "opportunityratingcode", RATINGS),
        ("purchase_timeframe", "purchasetimeframe", TIMEFRAMES),
        ("purchase_process", "purchaseprocess", PROCESSES),
    ):
        code = row.get(field)
        if code is None:
            continue
        if type(code) is int and code in choices:
            values[target] = choices[code]
        else:
            issue(f"unrecognized {target}")

    for target, field in [("estimated_close_date", "estimatedclosedate"), ("decision_date", "finaldecisiondate")]:
        if not blank(row.get(field)):
            try:
                parsed = date.fromisoformat(str(row[field])[:10])
                if parsed.year < 1000:
                    raise ValueError
                values[target] = parsed
            except ValueError:
                issue(f"invalid {target}")

    completion_fields = {**COMPLETIONS, **({"stakeholders_status": stakeholders} if stakeholders else {})}
    for target, field in completion_fields.items():
        value = row.get(field)
        if type(value) is bool:
            values[target] = "completed" if value else "mark complete"
        elif value is not None:
            issue(f"invalid {target}")

    currency_record = row.get("transactioncurrencyid")
    currency = currency_record.get("isocurrencycode") if isinstance(currency_record, dict) else None
    if isinstance(currency, str) and currency in CURRENCIES:
        values["currency"] = currency
    elif currency or row.get("_transactioncurrencyid_value"):
        issue("unresolved currency")

    for target, field, kind in (("contact_id", "_parentcontactid_value", "contact"), ("account_id", "_parentaccountid_value", "account")):
        if row.get(field):
            local_id = resolve(kind, row[field])
            if local_id is None:
                issue(f"unmapped {target}")
            else:
                values[target] = local_id
    customer = row.get("_customerid_value")
    if customer:
        kind = row.get("_customerid_value@Microsoft.Dynamics.CRM.lookuplogicalname")
        if kind in ("account", "contact"):
            local_id = resolve(kind, customer)
            if local_id is not None:
                values[f"potential_customer_{kind}_id"] = local_id
            else:
                issue("unmapped potential customer")
        else:
            issue("unknown potential customer type")

    try:
        validated = OpportunityCreate(**values)
    except ValidationError as exc:
        for error in exc.errors():
            field = error["loc"][0] if error["loc"] else None
            if field not in values or field in {"topic", "stage"}:
                raise
            issue(f"invalid {field}")
            del values[field]
        validated = OpportunityCreate(**values)
    return {**validated.model_dump(exclude_unset=True), "is_active": state == 0, "created_at": created}


def plan_import(db, sources, stakeholders, *, lock=False):
    mappings = load_mappings(db)
    opportunities = {source_id: local_id for (kind, source_id), local_id in mappings.items() if kind == "opportunity"}
    counts_by_local_id = Counter(opportunities.values())
    existing_query = select(models.Opportunity)
    existing = {row.id: row for row in db.scalars(existing_query.with_for_update() if lock else existing_query)}
    manual_topics = {" ".join(row.topic.casefold().split()) for row in existing.values() if row.id not in counts_by_local_id}
    ids = {"account": set(db.scalars(select(models.Account.id))), "contact": set(db.scalars(select(models.Contact.id)))}

    def resolve(kind, source_id):
        local_id = mappings.get((kind, guid(source_id)))
        return local_id if local_id in ids[kind] else None

    changes, counts, issue_counts, examples = [], Counter(), Counter(), []
    for source_id, row in sources.items():
        def issue(reason):
            issue_counts[reason] += 1
            if len(examples) < 15:
                examples.append(f"{source_id}: {reason}")

        local_id = opportunities.get(source_id)
        current = existing.get(local_id)
        if local_id is not None and (current is None or counts_by_local_id[local_id] != 1):
            issue("missing or ambiguous opportunity mapping")
            counts["skipped"] += 1
            continue
        values = row_values(row, stakeholders, resolve, issue)
        if values is None:
            counts["skipped"] += 1
        elif current is None:
            if " ".join(values["topic"].casefold().split()) in manual_topics:
                issue("topic matches an unmapped EGCRM opportunity")
                counts["skipped"] += 1
                continue
            counts["create_active" if values["is_active"] else "create_inactive"] += 1
            changes.append(Change(source_id, None, values))
        else:
            fields = {key: value for key, value in values.items()
                      if key not in {"is_active", "stage", "created_at", "topic"} and not blank(value) and blank(getattr(current, key))}
            if current.potential_customer_account_id is not None or current.potential_customer_contact_id is not None:
                fields.pop("potential_customer_account_id", None)
                fields.pop("potential_customer_contact_id", None)
            counts["update" if fields else "unchanged"] += 1
            if fields:
                changes.append(Change(source_id, current, fields))
    return changes, counts, issue_counts, examples


def apply_import(db, changes):
    for change in changes:
        if change.current is None:
            record = models.Opportunity(**change.values)
            db.add(record)
            db.flush()
            db.execute(text("INSERT INTO legacy_import_ids (entity_type, source_id, local_id) VALUES ('opportunity', :source_id, :local_id)"),
                       {"source_id": change.source_id, "local_id": record.id})
        else:
            for key, value in change.values.items():
                setattr(change.current, key, value)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("json_file", type=Path)
    parser.add_argument("--apply", action="store_true", help="Commit the import; default is read-only")
    parser.add_argument("--allow-unresolved", action="store_true", help="Apply the reviewed subset even when the preview reports issues")
    args = parser.parse_args()
    try:
        sources, stakeholders = load_export(args.json_file)
        with SessionLocal() as db:
            changes, counts, issues, examples = plan_import(db, sources, stakeholders, lock=args.apply)
            print(f"Mode: {'APPLY' if args.apply else 'DRY RUN'}")
            print(f"Dynamics opportunities: {len(sources)}")
            print(f"New active: {counts['create_active']}; new inactive: {counts['create_inactive']}")
            print(f"Existing to fill: {counts['update']}; unchanged: {counts['unchanged']}; skipped: {counts['skipped']}")
            for reason, count in sorted(issues.items()):
                print(f"  {reason}: {count}")
            for example in examples:
                print(f"  {example}")
            if not args.apply:
                print("Dry run only; no changes were committed.")
            elif issues and not args.allow_unresolved:
                print("No changes committed. Review unresolved items before applying.")
                return 2
            else:
                apply_import(db, changes)
                db.commit()
                print("Changes committed. No contracts were created.")
    except (OSError, ValueError) as exc:
        print(f"Import stopped: {exc}")
        return 2
    except SQLAlchemyError as exc:
        print(f"Database operation failed ({type(exc).__name__}). Verify the target is running v0.3.1 or newer and has the existing Dynamics mappings, then rerun the dry run.")
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
