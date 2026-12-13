from sqlalchemy.orm import Session, joinedload
import models, schemas, auth

def _ordered_by_ids(db: Session, model, ids):
    ids = [int(item) for item in (ids or []) if item is not None]
    if not ids:
        return []
    rows = db.query(model).filter(model.id.in_(ids)).all()
    by_id = {row.id: row for row in rows}
    return [by_id[item] for item in ids if item in by_id]

def _sync_multi_relationships(db: Session, db_obj, update_data: dict, config: dict):
    for ids_key, (relationship_name, model, single_key) in config.items():
        if ids_key in update_data:
            ids = update_data.pop(ids_key) or []
            setattr(db_obj, relationship_name, _ordered_by_ids(db, model, ids))
            if single_key:
                setattr(db_obj, single_key, int(ids[0]) if ids else None)
        elif single_key and single_key in update_data and update_data[single_key]:
            ids = [int(update_data[single_key])]
            existing = [item.id for item in getattr(db_obj, relationship_name, [])]
            if ids[0] not in existing:
                setattr(db_obj, relationship_name, _ordered_by_ids(db, model, ids + existing))

# --- Users ---
def get_user_by_email(db: Session, email: str):
    return db.query(models.User).filter(models.User.email == email).first()

def create_user(db: Session, user: schemas.UserCreate):
    hashed_password = auth.get_password_hash(user.password)
    db_user = models.User(
        email=user.email,
        password_hash=hashed_password,
        name=user.name,
        role=user.role
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user

# --- Accounts ---
def get_account(db: Session, account_id: int):
    return db.query(models.Account).filter(models.Account.id == account_id).first()

def get_accounts(db: Session, skip: int = 0, limit: int = 10000):
    return db.query(models.Account).offset(skip).limit(limit).all()

def create_account(db: Session, account: schemas.AccountCreate):
    db_account = models.Account(**account.model_dump())
    db.add(db_account)
    db.commit()
    db.refresh(db_account)
    return db_account

def update_account(db: Session, account_id: int, account_update: schemas.AccountUpdate):
    db_account = get_account(db, account_id)
    if db_account:
        update_data = account_update.model_dump(exclude_unset=True)
        for key, value in update_data.items():
            setattr(db_account, key, value)
        db.commit()
        db.refresh(db_account)
    return db_account

def delete_account(db: Session, account_id: int):
    db_account = get_account(db, account_id)
    if db_account:
        db.delete(db_account)
        db.commit()
    return db_account

# --- Contacts ---
def get_contact(db: Session, contact_id: int):
    return db.query(models.Contact).filter(models.Contact.id == contact_id).first()

def get_contacts(db: Session, skip: int = 0, limit: int = 10000):
    return db.query(models.Contact).offset(skip).limit(limit).all()

def create_contact(db: Session, contact: schemas.ContactCreate):
    data = contact.model_dump()
    db_contact = models.Contact()
    _sync_multi_relationships(db, db_contact, data, {
        "account_ids": ("accounts", models.Account, "account_id"),
    })
    for key, value in data.items():
        setattr(db_contact, key, value)
    db.add(db_contact)
    db.commit()
    db.refresh(db_contact)
    return db_contact

def update_contact(db: Session, contact_id: int, contact_update: schemas.ContactUpdate):
    db_contact = get_contact(db, contact_id)
    if db_contact:
        update_data = contact_update.model_dump(exclude_unset=True)
        _sync_multi_relationships(db, db_contact, update_data, {
            "account_ids": ("accounts", models.Account, "account_id"),
        })
        for key, value in update_data.items():
            setattr(db_contact, key, value)
        db.commit()
        db.refresh(db_contact)
    return db_contact

def delete_contact(db: Session, contact_id: int):
    db_contact = get_contact(db, contact_id)
    if db_contact:
        db.delete(db_contact)
        db.commit()
    return db_contact

# --- Leads ---
def get_leads(db: Session, skip: int = 0, limit: int = 10000):
    return db.query(models.Lead).offset(skip).limit(limit).all()

def create_lead(db: Session, lead: schemas.LeadCreate):
    data = lead.model_dump()
    db_lead = models.Lead()
    _sync_multi_relationships(db, db_lead, data, {
        "contact_ids": ("contacts", models.Contact, "contact_id"),
    })
    for key, value in data.items():
        setattr(db_lead, key, value)
    db.add(db_lead)
    db.commit()
    db.refresh(db_lead)
    return db_lead

def update_lead_status(db: Session, lead_id: int, status: models.LeadStatus):
    db_lead = db.query(models.Lead).filter(models.Lead.id == lead_id).first()
    if db_lead:
        db_lead.status = status
        db.commit()
        db.refresh(db_lead)
    return db_lead

# --- Opportunities ---
def get_opportunities(db: Session, skip: int = 0, limit: int = 10000):
    return db.query(models.Opportunity).options(
        joinedload(models.Opportunity.contact), joinedload(models.Opportunity.account),
        joinedload(models.Opportunity.potential_customer_contact),
        joinedload(models.Opportunity.potential_customer_account),
        joinedload(models.Opportunity.contract_conversion),
    ).order_by(models.Opportunity.id).offset(skip).limit(limit).all()


def get_opportunity(db: Session, opportunity_id: int, *, for_update: bool = False):
    return db.get(models.Opportunity, opportunity_id, with_for_update=for_update)


def create_opportunity(db: Session, opportunity: schemas.OpportunityCreate, *, convert: bool = False):
    record = models.Opportunity(**opportunity.model_dump())
    db.add(record)
    return _save_opportunity(db, record, convert=convert)


def update_opportunity(db: Session, record: models.Opportunity, opportunity: schemas.OpportunityCreate, *, convert: bool = False):
    # Older clients do not send stage details; keep those values unless explicitly edited.
    omitted_stage_fields = schemas.OpportunityStageDetails.model_fields.keys() - opportunity.model_fields_set
    for key, value in opportunity.model_dump(exclude=omitted_stage_fields).items():
        setattr(record, key, value)
    return _save_opportunity(db, record, convert=convert)


def set_opportunity_active(db: Session, record: models.Opportunity, is_active: bool):
    record.is_active = is_active
    db.commit()
    db.refresh(record)
    return record


def delete_opportunity(db: Session, record: models.Opportunity):
    db.delete(record)
    db.commit()


def _save_opportunity(db: Session, record: models.Opportunity, *, convert: bool):
    if convert:
        beneficiary = db.get(models.Account, record.potential_customer_account_id) if record.potential_customer_account_id else None
        contract = models.Contract(
            title=record.topic,
            description=record.description,
            beneficiary_account_id=beneficiary.id if beneficiary else None,
            beneficiary_title=beneficiary.name if beneficiary else None,
            status=models.ContractStatus.DRAFT,
        )
        if record.contract_conversion is None:
            record.contract_conversion = models.OpportunityContract(contract=contract)
        else:
            record.contract_conversion.contract = contract
        record.is_active = False
    db.commit()
    db.refresh(record)
    return record


# --- Contracts ---
def _sync_contract_account_titles(db: Session, data: dict, contract=None):
    for id_field, title_field in (
        ("beneficiary_account_id", "beneficiary_title"),
        ("supplier_account_id", "supplier_title"),
    ):
        if id_field not in data:
            continue
        account_id = data[id_field]
        if account_id is None:
            data[title_field] = None
            continue
        account = db.get(models.Account, account_id)
        if account is None:
            raise ValueError(f"Account {account_id} does not exist")
        data[title_field] = account.name

    beneficiary = data.get(
        "beneficiary_title",
        contract.beneficiary_title if contract is not None else None,
    )
    supplier = data.get(
        "supplier_title",
        contract.supplier_title if contract is not None else None,
    )
    if beneficiary and supplier:
        data["title"] = f"{beneficiary} - {supplier}"

def get_contract(db: Session, contract_id: int):
    return db.query(models.Contract).filter(models.Contract.id == contract_id).first()

def get_contracts(db: Session, skip: int = 0, limit: int = 10000):
    return db.query(models.Contract).options(joinedload(models.Contract.opportunity_conversion)).offset(skip).limit(limit).all()

def create_contract(db: Session, contract: schemas.ContractCreate):
    data = contract.model_dump()
    _sync_contract_account_titles(db, data)
    db_contract = models.Contract()
    _sync_multi_relationships(db, db_contract, data, {
        "account_ids": ("accounts", models.Account, "account_id"),
        "deposit_ids": ("deposits", models.Deposit, "deposit_id"),
    })
    for key, value in data.items():
        setattr(db_contract, key, value)
    db.add(db_contract)
    db.commit()
    db.refresh(db_contract)
    return db_contract

def update_contract(db: Session, contract_id: int, contract_update: schemas.ContractBase):
    db_contract = get_contract(db, contract_id)
    if db_contract:
        update_data = contract_update.model_dump(exclude_unset=True)
        _sync_contract_account_titles(db, update_data, db_contract)
        _sync_multi_relationships(db, db_contract, update_data, {
            "account_ids": ("accounts", models.Account, "account_id"),
            "deposit_ids": ("deposits", models.Deposit, "deposit_id"),
        })
        for key, value in update_data.items():
            setattr(db_contract, key, value)
        db.commit()
        db.refresh(db_contract)
    return db_contract

# --- Vaults ---
def get_vault(db: Session, vault_id: int):
    return db.query(models.Vault).filter(models.Vault.id == vault_id).first()

def get_vaults(db: Session, skip: int = 0, limit: int = 10000):
    return db.query(models.Vault).offset(skip).limit(limit).all()

def create_vault(db: Session, vault: schemas.VaultCreate):
    db_vault = models.Vault(**vault.model_dump())
    db.add(db_vault)
    db.commit()
    db.refresh(db_vault)
    return db_vault

def update_vault(db: Session, vault_id: int, vault_update: schemas.VaultUpdate):
    db_vault = get_vault(db, vault_id)
    if db_vault:
        update_data = vault_update.model_dump(exclude_unset=True)
        for key, value in update_data.items():
            setattr(db_vault, key, value)
        db.commit()
        db.refresh(db_vault)
    return db_vault

# --- Deposits ---
def get_deposit(db: Session, deposit_id: int):
    return db.query(models.Deposit).filter(models.Deposit.id == deposit_id).first()

def get_deposits(db: Session, skip: int = 0, limit: int = 10000):
    return db.query(models.Deposit).offset(skip).limit(limit).all()

def create_deposit(db: Session, deposit: schemas.DepositCreate):
    data = deposit.model_dump()
    db_deposit = models.Deposit()
    _sync_multi_relationships(db, db_deposit, data, {
        "account_ids": ("accounts", models.Account, "account_id"),
        "contact_ids": ("contacts", models.Contact, None),
        "vault_ids": ("vaults", models.Vault, "vault_id"),
    })
    for key, value in data.items():
        setattr(db_deposit, key, value)
    db.add(db_deposit)
    db.commit()
    db.refresh(db_deposit)
    return db_deposit

def update_deposit(db: Session, deposit_id: int, deposit_update: schemas.DepositUpdate):
    db_deposit = get_deposit(db, deposit_id)
    if db_deposit:
        update_data = deposit_update.model_dump(exclude_unset=True)
        _sync_multi_relationships(db, db_deposit, update_data, {
            "account_ids": ("accounts", models.Account, "account_id"),
            "contact_ids": ("contacts", models.Contact, None),
            "vault_ids": ("vaults", models.Vault, "vault_id"),
        })
        for key, value in update_data.items():
            setattr(db_deposit, key, value)
        db.commit()
        db.refresh(db_deposit)
    return db_deposit

# --- Activities ---
def get_activity(db: Session, activity_id: int):
    return db.query(models.Activity).options(
        joinedload(models.Activity.task_type),
        joinedload(models.Activity.contact)
    ).filter(models.Activity.id == activity_id).first()

def get_activities(db: Session, skip: int = 0, limit: int = 500):
    return db.query(models.Activity).options(
        joinedload(models.Activity.task_type),
        joinedload(models.Activity.contact)
    ).order_by(models.Activity.created_at.desc()).offset(skip).limit(limit).all()

def create_activity(db: Session, activity: schemas.ActivityCreate):
    db_activity = models.Activity(**activity.model_dump())
    db.add(db_activity)
    db.commit()
    db.refresh(db_activity)
    return db_activity

def update_activity(db: Session, activity_id: int, activity_update: schemas.ActivityUpdate):
    db_activity = get_activity(db, activity_id)
    if db_activity:
        update_data = activity_update.model_dump(exclude_unset=True)
        for key, value in update_data.items():
            setattr(db_activity, key, value)
        db.commit()
        db.refresh(db_activity)
    return db_activity

def delete_activity(db: Session, activity_id: int):
    db_activity = get_activity(db, activity_id)
    if db_activity:
        db.delete(db_activity)
        db.commit()
    return db_activity

# --- Task Types ---
def get_task_types(db: Session):
    return db.query(models.TaskType).order_by(models.TaskType.name).all()

def create_task_type(db: Session, task_type: schemas.TaskTypeCreate):
    db_obj = models.TaskType(**task_type.model_dump())
    db.add(db_obj)
    db.commit()
    db.refresh(db_obj)
    return db_obj

def update_task_type(db: Session, task_type_id: int, task_type: schemas.TaskTypeBase):
    db_obj = db.query(models.TaskType).filter(models.TaskType.id == task_type_id).first()
    if db_obj:
        for key, value in task_type.model_dump(exclude_unset=True).items():
            setattr(db_obj, key, value)
        db.commit()
        db.refresh(db_obj)
    return db_obj

def delete_task_type(db: Session, task_type_id: int):
    db_obj = db.query(models.TaskType).filter(models.TaskType.id == task_type_id).first()
    if db_obj:
        # Before deleting, nullify any associated activities or let the DB handle it if cascading
        # Currently the FK is nullable=True, so when task_type is deleted, relationships will
        # either block or set null depending on DB. We manually set to null to be safe:
        db.query(models.Activity).filter(models.Activity.task_type_id == task_type_id).update({
            models.Activity.task_type_id: None
        })
        db.delete(db_obj)
        db.commit()
    return db_obj
