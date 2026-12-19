import uuid
from dataclasses import dataclass

from fastapi import Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.mosque import MemberStatus, Mosque, MosqueMember, MosqueRole
from app.models.user import User


@dataclass
class TenantContext:
    user: User
    mosque_id: uuid.UUID
    role: MosqueRole | None  # None means a super admin (full access)


def get_tenant(
    mosque_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TenantContext:
    """Tenant isolation: the user must be an active member of this mosque."""
    if user.is_super_admin:
        if not db.get(Mosque, mosque_id):
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Mosque not found")
        return TenantContext(user=user, mosque_id=mosque_id, role=None)

    member = db.scalar(
        select(MosqueMember).where(
            MosqueMember.mosque_id == mosque_id,
            MosqueMember.user_id == user.id,
            MosqueMember.status == MemberStatus.active,
        )
    )
    if not member:
        # 404 (not 403) so we do not reveal which mosques exist
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Mosque not found")
    return TenantContext(user=user, mosque_id=mosque_id, role=member.role)


def require_roles(*roles: MosqueRole):
    def checker(ctx: TenantContext = Depends(get_tenant)) -> TenantContext:
        if ctx.role is not None and ctx.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Insufficient permissions")
        return ctx

    return checker
