import enum
import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, ForeignKeyConstraint, Integer, Text, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import ENUM
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class EventCategory(str, enum.Enum):
    seminar = "seminar"
    quran_class = "quran_class"
    children_program = "children_program"
    lecture = "lecture"
    community = "community"
    other = "other"


class EventStatus(str, enum.Enum):
    draft = "draft"
    published = "published"
    cancelled = "cancelled"


class RegistrationStatus(str, enum.Enum):
    registered = "registered"
    cancelled = "cancelled"


class Event(Base):
    __tablename__ = "events"
    __table_args__ = (UniqueConstraint("id", "mosque_id"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, server_default=text("gen_random_uuid()"))
    mosque_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("mosques.id", ondelete="CASCADE"))
    title: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    category: Mapped[EventCategory] = mapped_column(
        ENUM(EventCategory, name="event_category", create_type=False), server_default=text("'other'")
    )
    location: Mapped[str | None] = mapped_column(Text)
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    capacity: Mapped[int | None] = mapped_column(Integer)
    status: Mapped[EventStatus] = mapped_column(
        ENUM(EventStatus, name="event_status", create_type=False), server_default=text("'draft'")
    )
    created_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))


class EventRegistration(Base):
    __tablename__ = "event_registrations"
    __table_args__ = (
        UniqueConstraint("event_id", "user_id"),
        ForeignKeyConstraint(["event_id", "mosque_id"], ["events.id", "events.mosque_id"]),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, server_default=text("gen_random_uuid()"))
    mosque_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("mosques.id", ondelete="CASCADE"))
    event_id: Mapped[uuid.UUID] = mapped_column()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    status: Mapped[RegistrationStatus] = mapped_column(
        ENUM(RegistrationStatus, name="registration_status", create_type=False),
        server_default=text("'registered'"),
    )
    qr_token: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    attended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    checked_in_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))
