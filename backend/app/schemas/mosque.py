import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models.mosque import MemberStatus, MosqueRole, MosqueStatus


class MosqueCreate(BaseModel):
    name: str = Field(min_length=3, max_length=150)
    address: str | None = Field(default=None, max_length=300)
    city: str | None = Field(default=None, max_length=100)
    country: str | None = Field(default=None, max_length=100)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    timezone: str = Field(default="Asia/Dhaka", max_length=60)
    contact_phone: str | None = Field(default=None, max_length=30)


class MosqueUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=3, max_length=150)
    address: str | None = Field(default=None, max_length=300)
    city: str | None = Field(default=None, max_length=100)
    country: str | None = Field(default=None, max_length=100)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    timezone: str | None = Field(default=None, max_length=60)
    contact_phone: str | None = Field(default=None, max_length=30)
    calculation_method: Literal["karachi", "mwl", "isna", "egypt", "makkah"] | None = None
    asr_school: Literal["hanafi", "shafii"] | None = None
    time_adjustments: (
        dict[Literal["fajr", "dhuhr", "asr", "maghrib", "isha"], Annotated[int, Field(ge=-30, le=30)]] | None
    ) = None


class MosqueOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    slug: str
    address: str | None
    city: str | None
    country: str | None
    latitude: float | None
    longitude: float | None
    timezone: str
    contact_phone: str | None
    calculation_method: str
    asr_school: str
    time_adjustments: dict[str, int]
    currency: str
    status: MosqueStatus
    is_demo: bool
    created_at: datetime


class MyMosqueOut(BaseModel):
    mosque: MosqueOut
    role: MosqueRole
    status: MemberStatus


class MemberOut(BaseModel):
    user_id: uuid.UUID
    full_name: str
    email: str
    role: MosqueRole
    status: MemberStatus
    joined_at: datetime
