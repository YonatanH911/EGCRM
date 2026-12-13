from pydantic import BaseModel, EmailStr, Field, model_validator
from typing import Optional, List, Any, Literal
from datetime import date, datetime
from decimal import Decimal
from models import LeadStatus, UserRole, ContractStatus, VaultStatus, DepositStatus

class BaseSchema(BaseModel):
    @model_validator(mode='before')
    @classmethod
    def empty_str_to_none(cls, data: Any) -> Any:
        if isinstance(data, dict):
            return {k: (None if v == "" else v) for k, v in data.items()}
        return data

# ----------------- User Schemas -----------------
class UserBase(BaseSchema):
    email: EmailStr
    name: str
    role: UserRole = UserRole.SALES

class UserCreate(UserBase):
    password: str

class UserResponse(UserBase):
    id: int

    class Config:
        from_attributes = True

# ----------------- Token Schemas -----------------
class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    email: Optional[str] = None

# ----------------- Account Schemas -----------------
class AccountBase(BaseSchema):
    name: Optional[str] = None
    industry: Optional[str] = None
    website: Optional[str] = None
    phone: Optional[str] = None
    description: Optional[str] = None
    primary_contact_id: Optional[int] = None
    street: Optional[str] = None
    city: Optional[str] = None
    state_or_province: Optional[str] = None
    zip_code: Optional[str] = None
    country: Optional[str] = None
    is_active: Optional[bool] = True

class AccountCreate(AccountBase):
    pass

class AccountUpdate(AccountBase):
    pass

class AccountResponse(AccountBase):
    id: int
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True

# ----------------- Contact Schemas -----------------
class ContactBase(BaseSchema):
    first_name: str
    last_name: str
    middle_name: Optional[str] = None
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    mobile_phone: Optional[str] = None
    is_israeli: Optional[bool] = None
    job_title: Optional[str] = None
    company_name: Optional[str] = None
    supplier: Optional[str] = None
    description: Optional[str] = None
    account_id: Optional[int] = None
    account_ids: Optional[List[int]] = None
    is_active: Optional[bool] = True

class ContactCreate(ContactBase):
    pass

class ContactUpdate(ContactBase):
    pass

class ContactResponse(ContactBase):
    # Dynamics contains a few legacy values that are useful to display even
    # though they do not satisfy modern email-address validation.
    email: Optional[str] = None
    id: int
    is_active: bool
    created_at: datetime
    account: Optional[AccountResponse] = None

    class Config:
        from_attributes = True

# ----------------- Lead Schemas -----------------
class LeadBase(BaseSchema):
    title: str
    status: LeadStatus = LeadStatus.NEW
    value: float = 0.0
    contact_id: Optional[int] = None
    contact_ids: Optional[List[int]] = None
    assigned_to_user_id: Optional[int] = None

class LeadCreate(LeadBase):
    pass

class LeadResponse(LeadBase):
    id: int
    created_at: datetime
    status: Optional[LeadStatus] = None
    value: Optional[float] = None
    contact: Optional[ContactResponse] = None
    assigned_user: Optional[UserResponse] = None

    class Config:
        from_attributes = True

# ----------------- Opportunity Schemas -----------------
OpportunityCompletion = Literal["mark complete", "completed"]


class OpportunityStageDetails(BaseSchema):
    customer_need: Optional[str] = Field(default=None, max_length=10000)
    proposed_solution: Optional[str] = Field(default=None, max_length=10000)
    stakeholders_status: Optional[OpportunityCompletion] = None
    competitors_status: Optional[OpportunityCompletion] = None
    pursuit_team_status: Optional[OpportunityCompletion] = None
    develop_proposal_status: Optional[OpportunityCompletion] = None
    internal_review_status: Optional[OpportunityCompletion] = None
    present_proposal_status: Optional[OpportunityCompletion] = None
    final_proposal_status: Optional[OpportunityCompletion] = None
    present_final_proposal_status: Optional[OpportunityCompletion] = None
    decision_date: Optional[date] = None
    thank_you_status: Optional[OpportunityCompletion] = None
    debrief_status: Optional[OpportunityCompletion] = None


class OpportunityCreate(OpportunityStageDetails):
    topic: str = Field(min_length=1, max_length=255)
    stage: Literal["Qualify", "Develop", "Propose", "Close"] = "Qualify"
    contact_id: Optional[int] = None
    account_id: Optional[int] = None
    potential_customer_contact_id: Optional[int] = None
    potential_customer_account_id: Optional[int] = None
    estimated_close_date: Optional[date] = None
    estimated_revenue: Optional[Decimal] = Field(default=None, ge=0, max_digits=15, decimal_places=2)
    rating: Optional[Literal["Hot", "Warm", "Cold"]] = None
    email: Optional[EmailStr] = Field(default=None, max_length=254)
    purchase_timeframe: Optional[Literal["Immediate", "This Quarter", "Next Quarter", "This Year", "Unknown"]] = None
    currency: Optional[Literal["EUR", "ILS", "GBP", "USD"]] = None
    budget_amount: Optional[Decimal] = Field(default=None, ge=0, max_digits=15, decimal_places=2)
    purchase_process: Optional[Literal["individual", "committee", "unknown"]] = None
    description: Optional[str] = None

    @model_validator(mode="after")
    def validate_customer(self):
        if self.potential_customer_contact_id is not None and self.potential_customer_account_id is not None:
            raise ValueError("Potential Customer can be a contact or an account, not both.")
        return self


class OpportunityContact(BaseModel):
    id: int
    first_name: str
    last_name: str
    email: Optional[str] = None

    class Config:
        from_attributes = True


class OpportunityAccount(BaseModel):
    id: int
    name: Optional[str] = None

    class Config:
        from_attributes = True


class OpportunityResponse(OpportunityCreate):
    id: int
    created_at: datetime
    is_active: bool
    converted_contract_id: Optional[int] = None
    email: Optional[str] = None
    contact: Optional[OpportunityContact] = None
    account: Optional[OpportunityAccount] = None
    potential_customer_contact: Optional[OpportunityContact] = None
    potential_customer_account: Optional[OpportunityAccount] = None

    class Config:
        from_attributes = True


# ----------------- Contract Schemas -----------------
class ContractBase(BaseSchema):
    title: str
    beneficiary_title: Optional[str] = None
    supplier_title: Optional[str] = None
    beneficiary_account_id: Optional[int] = None
    supplier_account_id: Optional[int] = None
    contact_type: Optional[str] = None
    status: ContractStatus = ContractStatus.DRAFT
    value: float = 0.0
    currency: Optional[str] = "USD"
    beneficiary_currency: Optional[str] = "USD"
    beneficiary_set_up_fee: Optional[str] = None
    beneficiary_annual_fee: Optional[str] = None
    beneficiary_updates: Optional[str] = None
    beneficiary_ext_verification: Optional[str] = None
    supplier_currency: Optional[str] = "USD"
    supplier_set_up_fee: Optional[str] = None
    supplier_annual_fee: Optional[str] = None
    supplier_updates: Optional[str] = None
    supplier_ext_verification: Optional[str] = None
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None
    beneficiary_management_contact: Optional[str] = None
    beneficiary_technical_contact: Optional[str] = None
    beneficiary_financial_contact: Optional[str] = None
    supplier_management_contact: Optional[str] = None
    supplier_technical_contact: Optional[str] = None
    supplier_financial_contact: Optional[str] = None
    paid_by: Optional[str] = None
    account_id: Optional[int] = None
    account_ids: Optional[List[int]] = None
    deposit_id: Optional[int] = None
    deposit_ids: Optional[List[int]] = None
    product_name: Optional[str] = None
    description: Optional[str] = None
    is_active: Optional[bool] = True

class ContractCreate(ContractBase):
    pass

class ContractResponse(ContractBase):
    id: int
    is_active: bool
    created_at: datetime
    source_opportunity_id: Optional[int] = None
    account: Optional[AccountResponse] = None

    class Config:
        from_attributes = True

# ----------------- Vault Schemas -----------------
class VaultBase(BaseSchema):
    name: str
    location: Optional[str] = None
    capacity: Optional[str] = None
    status: VaultStatus = VaultStatus.OPEN
    is_active: Optional[bool] = True

class VaultCreate(VaultBase):
    pass

class VaultUpdate(BaseModel):
    name: Optional[str] = None
    location: Optional[str] = None
    capacity: Optional[str] = None
    status: Optional[VaultStatus] = None
    is_active: Optional[bool] = None

class VaultResponse(VaultBase):
    id: int
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True

# ----------------- Deposit Schemas -----------------
class DepositBase(BaseSchema):
    reference_number: str
    amount: float
    date: Optional[datetime] = None
    status: DepositStatus = DepositStatus.OPEN
    product_name: Optional[str] = None
    version: Optional[str] = None
    supplier: Optional[str] = None
    box: Optional[str] = None
    date_vaulted: Optional[datetime] = None
    is_confirmation_sent: Optional[bool] = False
    confirmation_sent: Optional[bool] = False
    date_confirmation_sent: Optional[datetime] = None
    verified_by_contact_id: Optional[int] = None
    date_report_sent: Optional[datetime] = None
    description: Optional[str] = None
    received_by: Optional[str] = None
    account_id: Optional[int] = None
    account_ids: Optional[List[int]] = None
    contact_ids: Optional[List[int]] = None
    vault_id: Optional[int] = None
    vault_ids: Optional[List[int]] = None
    is_active: Optional[bool] = True

class DepositCreate(DepositBase):
    pass

class DepositUpdate(BaseModel):
    reference_number: Optional[str] = None
    amount: Optional[float] = None
    date: Optional[datetime] = None
    status: Optional[DepositStatus] = None
    product_name: Optional[str] = None
    version: Optional[str] = None
    supplier: Optional[str] = None
    box: Optional[str] = None
    date_vaulted: Optional[datetime] = None
    is_confirmation_sent: Optional[bool] = None
    confirmation_sent: Optional[bool] = None
    date_confirmation_sent: Optional[datetime] = None
    verified_by_contact_id: Optional[int] = None
    date_report_sent: Optional[datetime] = None
    description: Optional[str] = None
    received_by: Optional[str] = None
    account_id: Optional[int] = None
    account_ids: Optional[List[int]] = None
    contact_ids: Optional[List[int]] = None
    vault_id: Optional[int] = None
    vault_ids: Optional[List[int]] = None
    is_active: Optional[bool] = None

class DepositResponse(DepositBase):
    id: int
    is_active: bool
    created_at: datetime
    account: Optional[AccountResponse] = None
    vault: Optional[VaultResponse] = None

    class Config:
        from_attributes = True

# ----------------- Activity Schemas -----------------
class ActivityBase(BaseSchema):
    task_type_id: Optional[int] = None
    subject: str
    regarding: Optional[str] = None
    start_date: Optional[datetime] = None
    due_date: Optional[datetime] = None
    notes: Optional[str] = None
    invoice_number: Optional[str] = None
    contact_id: Optional[int] = None
    is_active: Optional[bool] = True

class ActivityCreate(ActivityBase):
    pass

class ActivityUpdate(BaseModel):
    task_type_id: Optional[int] = None
    subject: Optional[str] = None
    regarding: Optional[str] = None
    start_date: Optional[datetime] = None
    due_date: Optional[datetime] = None
    notes: Optional[str] = None
    invoice_number: Optional[str] = None
    contact_id: Optional[int] = None
    is_active: Optional[bool] = None

class ActivityResponse(ActivityBase):
    id: int
    is_active: bool
    created_at: datetime
    task_type: Optional["TaskTypeResponse"] = None
    contact: Optional[ContactResponse] = None

    class Config:
        from_attributes = True

# ----------------- TaskType Schemas -----------------
class TaskTypeBase(BaseSchema):
    name: str
    color: str = "#6366f1"

class TaskTypeCreate(TaskTypeBase):
    pass

class TaskTypeResponse(TaskTypeBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True
