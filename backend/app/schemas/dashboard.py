from datetime import datetime

from pydantic import BaseModel


class MemberStats(BaseModel):
    total_active: int
    pending: int
    suspended: int
    by_role: dict[str, int]  # active members only


class ActivityOut(BaseModel):
    id: int
    action: str
    description: str
    actor_name: str | None
    created_at: datetime


class DashboardOut(BaseModel):
    mosque_name: str
    mosque_status: str
    members: MemberStats
    recent_activity: list[ActivityOut]
