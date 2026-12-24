import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Annotated

from pydantic import AwareDatetime, BaseModel, ConfigDict, EmailStr, Field, model_validator

from app.models.finance import (
    CampaignStatus,
    DonationCategory,
    DonationStatus,
    ExpenseCategory,
    PaymentMethod,
)

Money = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]


def _check_dates(start: date | None, end: date | None) -> None:
    if start and end and end < start:
        raise ValueError("end_date must not be before start_date")


class CampaignCreate(BaseModel):
    title: str = Field(min_length=3, max_length=150)
    description: str | None = Field(default=None, max_length=2000)
    target_amount: Money | None = None
    start_date: date | None = None
    end_date: date | None = None
    status: CampaignStatus = CampaignStatus.draft

    @model_validator(mode="after")
    def dates_ok(self):
        _check_dates(self.start_date, self.end_date)
        return self


class CampaignUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=150)
    description: str | None = Field(default=None, max_length=2000)
    target_amount: Money | None = None
    start_date: date | None = None
    end_date: date | None = None
    status: CampaignStatus | None = None

    @model_validator(mode="after")
    def dates_ok(self):
        _check_dates(self.start_date, self.end_date)
        return self


class CampaignOut(BaseModel):
    id: uuid.UUID
    title: str
    description: str | None
    target_amount: Decimal | None
    start_date: date | None
    end_date: date | None
    status: CampaignStatus
    raised: Decimal
    percent: float | None


class DonationCreate(BaseModel):
    amount: Money
    category: DonationCategory = DonationCategory.general
    method: PaymentMethod = PaymentMethod.cash
    campaign_id: uuid.UUID | None = None
    donor_name: str | None = Field(default=None, max_length=120)
    donor_email: EmailStr | None = None
    is_anonymous: bool = False
    reference: str | None = Field(default=None, max_length=100)
    donated_at: AwareDatetime | None = None
    notes: str | None = Field(default=None, max_length=500)


class VoidIn(BaseModel):
    reason: str = Field(min_length=5, max_length=300)


class DonationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    receipt_no: str
    donor_name: str | None
    is_anonymous: bool
    category: DonationCategory
    amount: Decimal
    method: PaymentMethod
    reference: str | None
    status: DonationStatus
    donated_at: datetime
    campaign_id: uuid.UUID | None
    notes: str | None
    voided_at: datetime | None
    void_reason: str | None


class MyDonationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    receipt_no: str
    amount: Decimal
    category: DonationCategory
    method: PaymentMethod
    status: DonationStatus
    donated_at: datetime
    voided_at: datetime | None


class ReceiptOut(BaseModel):
    receipt_no: str
    mosque_name: str
    mosque_address: str | None
    currency: str
    donor_name: str
    amount: Decimal
    category: DonationCategory
    method: PaymentMethod
    reference: str | None
    donated_at: datetime
    campaign_title: str | None
    recorded_by_name: str | None
    voided: bool
    void_reason: str | None


class ExpenseCreate(BaseModel):
    amount: Money
    category: ExpenseCategory = ExpenseCategory.other
    fund: DonationCategory = DonationCategory.general
    description: str = Field(min_length=3, max_length=300)
    payee: str | None = Field(default=None, max_length=120)
    reference: str | None = Field(default=None, max_length=100)
    spent_at: date | None = None


class ExpenseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    category: ExpenseCategory
    fund: DonationCategory
    amount: Decimal
    description: str
    payee: str | None
    reference: str | None
    spent_at: date
    voided_at: datetime | None
    void_reason: str | None


class Totals(BaseModel):
    income: Decimal
    expenses: Decimal
    balance: Decimal


class FundBalance(BaseModel):
    fund: str
    income: Decimal
    expenses: Decimal
    balance: Decimal


class CategoryTotal(BaseModel):
    category: str
    total: Decimal


class MonthTotals(Totals):
    month: str  # YYYY-MM


class SummaryOut(BaseModel):
    currency: str
    all_time: Totals
    this_month: Totals
    by_fund: list[FundBalance]
    expense_by_category: list[CategoryTotal]
    monthly: list[MonthTotals]
