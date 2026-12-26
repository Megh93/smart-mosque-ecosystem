import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, model_validator

from app.models.mosque import MemberStatus, MosqueRole


class DirectoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    slug: str
    city: str | None
    country: str | None


class JoinOut(BaseModel):
    mosque_id: uuid.UUID
    status: MemberStatus
    role: MosqueRole


class MemberDetail(BaseModel):
    id: uuid.UUID  # membership id, used by approve / update / remove
    user_id: uuid.UUID
    full_name: str
    email: str
    phone: str | None
    role: MosqueRole
    status: MemberStatus
    joined_at: datetime


class ApproveIn(BaseModel):
    role: MosqueRole = MosqueRole.general_user


class MemberUpdate(BaseModel):
    role: MosqueRole | None = None
    status: Literal["active", "suspended"] | None = None

    @model_validator(mode="after")
    def something_to_change(self):
        if self.role is None and self.status is None:
            raise ValueError("Provide role and/or status")
        return self
