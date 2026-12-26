import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.core.tenant import TenantContext, get_tenant, require_roles
from app.db.session import get_db
from app.models.mosque import MemberStatus, Mosque, MosqueMember, MosqueRole, MosqueStatus
from app.models.user import User
from app.schemas.members import ApproveIn, DirectoryOut, JoinOut, MemberDetail, MemberUpdate
from app.services.audit import log_action

# NOTE: this router is registered before the mosques router so /directory is not read as a mosque id.
router = APIRouter(prefix="/api/mosques", tags=["members"])
ADMIN = require_roles(MosqueRole.mosque_admin)


def _ip(request: Request) -> str | None:
    return request.client.host if request.client else None


def _detail(m: MosqueMember) -> MemberDetail:
    return MemberDetail(
        id=m.id,
        user_id=m.user_id,
        full_name=m.user.full_name,
        email=m.user.email,
        phone=m.user.phone,
        role=m.role,
        status=m.status,
        joined_at=m.joined_at,
    )


def _get_member(db: Session, mosque_id: uuid.UUID, member_id: uuid.UUID) -> MosqueMember:
    m = db.scalar(
        select(MosqueMember)
        .where(MosqueMember.id == member_id, MosqueMember.mosque_id == mosque_id)
        .with_for_update()
    )
    if not m:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Member not found")
    return m


def _keep_one_admin(db: Session, m: MosqueMember) -> None:
    """A mosque must always keep an active administrator. Admin rows are locked first so two
    admins cannot demote each other at the same moment and leave the mosque without one."""
    admin_ids = db.scalars(
        select(MosqueMember.id)
        .where(
            MosqueMember.mosque_id == m.mosque_id,
            MosqueMember.role == MosqueRole.mosque_admin,
            MosqueMember.status == MemberStatus.active,
        )
        .with_for_update()
    ).all()
    if not any(i != m.id for i in admin_ids):
        raise HTTPException(
            status.HTTP_409_CONFLICT, "A mosque must keep at least one active administrator"
        )


def _is_active_admin(m: MosqueMember) -> bool:
    return m.role == MosqueRole.mosque_admin and m.status == MemberStatus.active


# ---------------------------------------------------------------- finding a mosque
@router.get("/directory", response_model=list[DirectoryOut])
def directory(
    q: str = Query(min_length=2, max_length=80),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Minimal public info (name, city) so a person can find a mosque to join."""
    safe = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    pattern = f"%{safe}%"
    return db.scalars(
        select(Mosque)
        .where(
            Mosque.status != MosqueStatus.suspended,
            or_(Mosque.name.ilike(pattern, escape="\\"), Mosque.city.ilike(pattern, escape="\\")),
        )
        .order_by(Mosque.name)
        .limit(20)
    ).all()


# ---------------------------------------------------------------- joining and leaving
@router.post("/{mosque_id}/join", response_model=JoinOut, status_code=status.HTTP_201_CREATED)
def request_to_join(
    mosque_id: uuid.UUID,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    mosque = db.get(Mosque, mosque_id)
    if not mosque or mosque.status == MosqueStatus.suspended:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Mosque not found")
    existing = db.scalar(
        select(MosqueMember).where(MosqueMember.mosque_id == mosque_id, MosqueMember.user_id == user.id)
    )
    if existing:
        if existing.status == MemberStatus.suspended:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Your membership of this mosque is suspended")
        detail = "Your join request is already pending" if existing.status == MemberStatus.pending else "You are already a member"
        raise HTTPException(status.HTTP_409_CONFLICT, detail)

    m = MosqueMember(
        mosque_id=mosque_id, user_id=user.id, role=MosqueRole.general_user, status=MemberStatus.pending
    )
    db.add(m)
    try:
        db.flush()
    except IntegrityError:  # double click: the unique (mosque, user) row already exists
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Your join request is already pending")
    log_action(
        db, actor_id=user.id, mosque_id=mosque_id, action="member.join_requested",
        entity="mosque_member", entity_id=m.id, ip=_ip(request),
    )
    db.commit()
    return JoinOut(mosque_id=mosque_id, status=m.status, role=m.role)


@router.post("/{mosque_id}/leave", status_code=status.HTTP_204_NO_CONTENT)
def leave_mosque(
    mosque_id: uuid.UUID,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    m = db.scalar(
        select(MosqueMember)
        .where(
            MosqueMember.mosque_id == mosque_id,
            MosqueMember.user_id == user.id,
            MosqueMember.status == MemberStatus.active,
        )
        .with_for_update()
    )
    if not m:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Mosque not found")
    if _is_active_admin(m):
        _keep_one_admin(db, m)
    mid = m.id
    db.delete(m)
    log_action(
        db, actor_id=user.id, mosque_id=mosque_id, action="member.left",
        entity="mosque_member", entity_id=mid, ip=_ip(request),
    )
    db.commit()


# ---------------------------------------------------------------- administration
@router.get("/{mosque_id}/members", response_model=list[MemberDetail])
def list_members(
    member_status: MemberStatus | None = Query(default=None, alias="status"),
    ctx: TenantContext = Depends(ADMIN),
    db: Session = Depends(get_db),
):
    stmt = select(MosqueMember).where(MosqueMember.mosque_id == ctx.mosque_id)
    if member_status:
        stmt = stmt.where(MosqueMember.status == member_status)
    return [_detail(m) for m in db.scalars(stmt.order_by(MosqueMember.joined_at)).all()]


@router.post("/{mosque_id}/members/{member_id}/approve", response_model=MemberDetail)
def approve_member(
    member_id: uuid.UUID,
    data: ApproveIn,
    request: Request,
    ctx: TenantContext = Depends(ADMIN),
    db: Session = Depends(get_db),
):
    m = _get_member(db, ctx.mosque_id, member_id)
    if m.status != MemberStatus.pending:
        raise HTTPException(status.HTTP_409_CONFLICT, "Only pending requests can be approved")
    m.status = MemberStatus.active
    m.role = data.role
    log_action(
        db, actor_id=ctx.user.id, mosque_id=ctx.mosque_id, action="member.approved",
        entity="mosque_member", entity_id=m.id, meta={"role": data.role.value}, ip=_ip(request),
    )
    db.commit()
    db.refresh(m)
    return _detail(m)


@router.post("/{mosque_id}/members/{member_id}/reject", status_code=status.HTTP_204_NO_CONTENT)
def reject_member(
    member_id: uuid.UUID,
    request: Request,
    ctx: TenantContext = Depends(ADMIN),
    db: Session = Depends(get_db),
):
    m = _get_member(db, ctx.mosque_id, member_id)
    if m.status != MemberStatus.pending:
        raise HTTPException(status.HTTP_409_CONFLICT, "Only pending requests can be rejected")
    mid = m.id
    db.delete(m)  # the person may ask again later
    log_action(
        db, actor_id=ctx.user.id, mosque_id=ctx.mosque_id, action="member.rejected",
        entity="mosque_member", entity_id=mid, ip=_ip(request),
    )
    db.commit()


@router.patch("/{mosque_id}/members/{member_id}", response_model=MemberDetail)
def update_member(
    member_id: uuid.UUID,
    data: MemberUpdate,
    request: Request,
    ctx: TenantContext = Depends(ADMIN),
    db: Session = Depends(get_db),
):
    m = _get_member(db, ctx.mosque_id, member_id)
    if m.status == MemberStatus.pending:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Approve or reject pending requests instead")
    new_role = data.role or m.role
    new_status = MemberStatus(data.status) if data.status else m.status
    if _is_active_admin(m) and (new_role != MosqueRole.mosque_admin or new_status != MemberStatus.active):
        _keep_one_admin(db, m)
    changes = {}
    if new_role != m.role:
        changes["role"] = new_role.value
    if new_status != m.status:
        changes["status"] = new_status.value
    m.role, m.status = new_role, new_status
    if changes:
        log_action(
            db, actor_id=ctx.user.id, mosque_id=ctx.mosque_id, action="member.updated",
            entity="mosque_member", entity_id=m.id, meta=changes, ip=_ip(request),
        )
    db.commit()
    db.refresh(m)
    return _detail(m)


@router.delete("/{mosque_id}/members/{member_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_member(
    member_id: uuid.UUID,
    request: Request,
    ctx: TenantContext = Depends(ADMIN),
    db: Session = Depends(get_db),
):
    m = _get_member(db, ctx.mosque_id, member_id)
    if _is_active_admin(m):
        _keep_one_admin(db, m)
    mid = m.id
    db.delete(m)
    log_action(
        db, actor_id=ctx.user.id, mosque_id=ctx.mosque_id, action="member.removed",
        entity="mosque_member", entity_id=mid, ip=_ip(request),
    )
    db.commit()
