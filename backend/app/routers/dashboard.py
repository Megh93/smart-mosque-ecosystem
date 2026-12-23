from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.tenant import TenantContext, require_roles
from app.db.session import get_db
from app.models.audit import AuditLog
from app.models.mosque import MemberStatus, Mosque, MosqueMember, MosqueRole
from app.models.user import User
from app.schemas.dashboard import ActivityOut, DashboardOut, MemberStats
from app.services.activity import describe

router = APIRouter(prefix="/api/mosques/{mosque_id}", tags=["dashboard"])


def member_counts_stmt(mosque_id):
    return (
        select(MosqueMember.role, MosqueMember.status, func.count())
        .where(MosqueMember.mosque_id == mosque_id)
        .group_by(MosqueMember.role, MosqueMember.status)
    )


def recent_activity_stmt(mosque_id, limit: int = 10):
    return (
        select(AuditLog, User.full_name)
        .outerjoin(User, User.id == AuditLog.actor_id)
        .where(AuditLog.mosque_id == mosque_id)
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .limit(limit)
    )


@router.get("/dashboard", response_model=DashboardOut)
def admin_dashboard(
    ctx: TenantContext = Depends(require_roles(MosqueRole.mosque_admin)),
    db: Session = Depends(get_db),
):
    mosque = db.get(Mosque, ctx.mosque_id)

    by_role = {r.value: 0 for r in MosqueRole}
    pending = suspended = 0
    for role, status, count in db.execute(member_counts_stmt(ctx.mosque_id)).all():
        if status == MemberStatus.active:
            by_role[role.value] += count
        elif status == MemberStatus.pending:
            pending += count
        else:
            suspended += count

    activity = [
        ActivityOut(
            id=log.id,
            action=log.action,
            description=describe(log.action, log.meta),
            actor_name=actor_name,
            created_at=log.created_at,
        )
        for log, actor_name in db.execute(recent_activity_stmt(ctx.mosque_id)).all()
    ]

    return DashboardOut(
        mosque_name=mosque.name,
        mosque_status=mosque.status.value,
        members=MemberStats(
            total_active=sum(by_role.values()),
            pending=pending,
            suspended=suspended,
            by_role=by_role,
        ),
        recent_activity=activity,
    )
