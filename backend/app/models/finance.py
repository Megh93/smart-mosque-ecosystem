import enum
import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Integer,
    Numeric,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import ENUM
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class CampaignStatus(str, enum.Enum):
    draft = "draft"
    active = "active"
    closed = "closed"


class DonationCategory(str, enum.Enum):
    general = "general"
    zakat = "zakat"
    sadaqah = "sadaqah"
    fitrah = "fitrah"
    iftar = "iftar"
    other = "other"


class PaymentMethod(str, enum.Enum):
    cash = "cash"
    bank_transfer = "bank_transfer"
    mobile_banking = "mobile_banking"
    online = "online"


class DonationStatus(str, enum.Enum):
    pending = "pending"
    confirmed = "confirmed"
    rejected = "rejected"


class ExpenseCategory(str, enum.Enum):
    utilities = "utilities"
    salaries = "salaries"
    maintenance = "maintenance"
    events = "events"
    charity = "charity"
    supplies = "supplies"
    other = "other"


def _enum(py_enum, name):
    return ENUM(py_enum, name=name, create_type=False)


class DonationCampaign(Base):
    __tablename__ = "donation_campaigns"
    __table_args__ = (UniqueConstraint("id", "mosque_id"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, server_default=text("gen_random_uuid()"))
    mosque_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("mosques.id", ondelete="CASCADE"))
    title: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    target_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2))
    start_date: Mapped[date | None] = mapped_column(Date)
    end_date: Mapped[date | None] = mapped_column(Date)
    status: Mapped[CampaignStatus] = mapped_column(
        _enum(CampaignStatus, "campaign_status"), server_default=text("'draft'")
    )
    created_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))


class ReceiptCounter(Base):
    __tablename__ = "receipt_counters"

    mosque_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("mosques.id", ondelete="CASCADE"), primary_key=True
    )
    year: Mapped[int] = mapped_column(Integer, primary_key=True)
    last_number: Mapped[int] = mapped_column(Integer, server_default=text("0"))


class Donation(Base):
    __tablename__ = "donations"
    __table_args__ = (
        UniqueConstraint("mosque_id", "receipt_no"),
        ForeignKeyConstraint(
            ["campaign_id", "mosque_id"],
            ["donation_campaigns.id", "donation_campaigns.mosque_id"],
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, server_default=text("gen_random_uuid()"))
    mosque_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("mosques.id", ondelete="CASCADE"))
    campaign_id: Mapped[uuid.UUID | None] = mapped_column()
    donor_user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    donor_name: Mapped[str | None] = mapped_column(Text)
    is_anonymous: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))
    category: Mapped[DonationCategory] = mapped_column(
        _enum(DonationCategory, "donation_category"), server_default=text("'general'")
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    method: Mapped[PaymentMethod] = mapped_column(
        _enum(PaymentMethod, "payment_method"), server_default=text("'cash'")
    )
    reference: Mapped[str | None] = mapped_column(Text)
    status: Mapped[DonationStatus] = mapped_column(
        _enum(DonationStatus, "donation_status"), server_default=text("'confirmed'")
    )
    receipt_no: Mapped[str] = mapped_column(Text, nullable=False)
    donated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))
    notes: Mapped[str | None] = mapped_column(Text)
    recorded_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    voided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    voided_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    void_reason: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))


class Expense(Base):
    __tablename__ = "expenses"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, server_default=text("gen_random_uuid()"))
    mosque_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("mosques.id", ondelete="CASCADE"))
    category: Mapped[ExpenseCategory] = mapped_column(
        _enum(ExpenseCategory, "expense_category"), server_default=text("'other'")
    )
    fund: Mapped[DonationCategory] = mapped_column(
        _enum(DonationCategory, "donation_category"), server_default=text("'general'")
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    payee: Mapped[str | None] = mapped_column(Text)
    reference: Mapped[str | None] = mapped_column(Text)
    spent_at: Mapped[date] = mapped_column(Date, server_default=text("CURRENT_DATE"))
    recorded_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    voided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    voided_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    void_reason: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))
