import uuid
from datetime import datetime
from typing import Literal

from pydantic import AwareDatetime, BaseModel, Field, model_validator

from app.models.event import EventCategory, EventStatus, RegistrationStatus


class EventCreate(BaseModel):
    title: str = Field(min_length=3, max_length=150)
    description: str | None = Field(default=None, max_length=2000)
    category: EventCategory = EventCategory.other
    location: str | None = Field(default=None, max_length=200)
    starts_at: AwareDatetime
    ends_at: AwareDatetime
    capacity: int | None = Field(default=None, gt=0, le=100000)
    status: Literal["draft", "published"] = "draft"

    @model_validator(mode="after")
    def times_ok(self):
        if self.ends_at <= self.starts_at:
            raise ValueError("ends_at must be after starts_at")
        return self


class EventUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=150)
    description: str | None = Field(default=None, max_length=2000)
    category: EventCategory | None = None
    location: str | None = Field(default=None, max_length=200)
    starts_at: AwareDatetime | None = None
    ends_at: AwareDatetime | None = None
    capacity: int | None = Field(default=None, gt=0, le=100000)
    status: EventStatus | None = None

    @model_validator(mode="after")
    def times_ok(self):
        if self.starts_at and self.ends_at and self.ends_at <= self.starts_at:
            raise ValueError("ends_at must be after starts_at")
        return self


class EventOut(BaseModel):
    id: uuid.UUID
    title: str
    description: str | None
    category: EventCategory
    location: str | None
    starts_at: datetime
    ends_at: datetime
    capacity: int | None
    status: EventStatus
    registered_count: int
    spots_left: int | None
    my_registration_id: uuid.UUID | None


class MyRegistrationOut(BaseModel):
    id: uuid.UUID
    event_id: uuid.UUID
    event_title: str
    event_starts_at: datetime
    status: RegistrationStatus
    qr_token: str
    attended_at: datetime | None


class AttendeeOut(BaseModel):
    registration_id: uuid.UUID
    user_id: uuid.UUID
    full_name: str
    email: str
    registered_at: datetime
    attended_at: datetime | None
