import enum
import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import Boolean, DateTime, ForeignKey, Numeric, Text, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import ENUM, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.user import User


class MosqueRole(str, enum.Enum):
    mosque_admin = "mosque_admin"
    imam = "imam"
    treasurer = "treasurer"
    volunteer = "volunteer"
    general_user = "general_user"


class MemberStatus(str, enum.Enum):
    pending = "pending"
    active = "active"
    suspended = "suspended"


class MosqueStatus(str, enum.Enum):
    pending = "pending"
    verified = "verified"
    suspended = "suspended"


class Mosque(Base):
    __tablename__ = "mosques"

    id: Mapped[uuid.UUID] = mapped_column(
        primary_key=True, server_default=text("gen_random_uuid()")
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    slug: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    address: Mapped[str | None] = mapped_column(Text)
    city: Mapped[str | None] = mapped_column(Text)
    country: Mapped[str | None] = mapped_column(Text)
    latitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6))
    longitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6))
    timezone: Mapped[str] = mapped_column(Text, server_default=text("'Asia/Dhaka'"))
    contact_phone: Mapped[str | None] = mapped_column(Text)
    status: Mapped[MosqueStatus] = mapped_column(
        ENUM(MosqueStatus, name="mosque_status", create_type=False),
        server_default=text("'pending'"),
    )
    calculation_method: Mapped[str] = mapped_column(Text, server_default=text("'karachi'"))
    asr_school: Mapped[str] = mapped_column(Text, server_default=text("'hanafi'"))
    currency: Mapped[str] = mapped_column(Text, server_default=text("'BDT'"))
    time_adjustments: Mapped[dict] = mapped_column(
        JSONB, nullable=False, server_default=text("'{}'::jsonb")
    )
    is_demo: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )


class MosqueMember(Base):
    __tablename__ = "mosque_members"
    __table_args__ = (UniqueConstraint("mosque_id", "user_id"),)

    id: Mapped[uuid.UUID] = mapped_column(
        primary_key=True, server_default=text("gen_random_uuid()")
    )
    mosque_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("mosques.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    role: Mapped[MosqueRole] = mapped_column(
        ENUM(MosqueRole, name="mosque_role", create_type=False),
        server_default=text("'general_user'"),
    )
    status: Mapped[MemberStatus] = mapped_column(
        ENUM(MemberStatus, name="member_status", create_type=False),
        server_default=text("'active'"),
    )
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )

    mosque: Mapped[Mosque] = relationship()
    user: Mapped[User] = relationship()
