import enum
import uuid
from datetime import datetime, time

from sqlalchemy import DateTime, ForeignKey, Integer, Time, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import ENUM
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class PrayerName(str, enum.Enum):
    fajr = "fajr"
    dhuhr = "dhuhr"
    asr = "asr"
    maghrib = "maghrib"
    isha = "isha"
    jumuah = "jumuah"


class PrayerSchedule(Base):
    """Iqamah (congregation) setting per mosque and prayer."""

    __tablename__ = "prayer_schedules"
    __table_args__ = (UniqueConstraint("mosque_id", "prayer"),)

    id: Mapped[uuid.UUID] = mapped_column(
        primary_key=True, server_default=text("gen_random_uuid()")
    )
    mosque_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("mosques.id", ondelete="CASCADE"), nullable=False
    )
    prayer: Mapped[PrayerName] = mapped_column(
        ENUM(PrayerName, name="prayer_name", create_type=False), nullable=False
    )
    iqamah_offset_minutes: Mapped[int | None] = mapped_column(Integer)
    iqamah_fixed_time: Mapped[time | None] = mapped_column(Time)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )
