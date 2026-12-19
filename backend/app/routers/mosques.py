import re
import secrets

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.core.tenant import TenantContext, get_tenant, require_roles
from app.db.session import get_db
from app.models.mosque import Mosque, MosqueMember, MosqueRole
from app.models.user import User
from app.schemas.mosque import (
    MemberOut,
    MosqueCreate,
    MosqueOut,
    MosqueUpdate,
    MyMosqueOut,
)
from app.services.audit import log_action

router = APIRouter(prefix="/api/mosques", tags=["mosques"])


def _client_ip(request: Request) -> str | None:
    return request.client.host if request.client else None


def _make_slug(db: Session, name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:60] or "mosque"
    slug = base
    while db.scalar(select(Mosque.id).where(Mosque.slug == slug)):
        slug = f"{base}-{secrets.token_hex(2)}"
    return slug


@router.post("", response_model=MosqueOut, status_code=status.HTTP_201_CREATED)
def register_mosque(
    data: MosqueCreate,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    mosque = Mosque(
        name=data.name.strip(),
        slug=_make_slug(db, data.name),
        address=data.address,
        city=data.city,
        country=data.country,
        latitude=data.latitude,
        longitude=data.longitude,
        timezone=data.timezone,
        contact_phone=data.contact_phone,
    )
    db.add(mosque)
    db.flush()  # get mosque.id

    db.add(MosqueMember(mosque_id=mosque.id, user_id=user.id, role=MosqueRole.mosque_admin))
    log_action(
        db,
        actor_id=user.id,
        mosque_id=mosque.id,
        action="mosque.created",
        entity="mosque",
        entity_id=mosque.id,
        meta={"name": mosque.name},
        ip=_client_ip(request),
    )
    db.commit()
    db.refresh(mosque)
    return mosque


@router.get("/mine", response_model=list[MyMosqueOut])
def my_mosques(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    members = db.scalars(
        select(MosqueMember)
        .where(MosqueMember.user_id == user.id)
        .order_by(MosqueMember.joined_at)
    ).all()
    return [MyMosqueOut(mosque=m.mosque, role=m.role, status=m.status) for m in members]


@router.get("/{mosque_id}", response_model=MosqueOut)
def get_mosque(ctx: TenantContext = Depends(get_tenant), db: Session = Depends(get_db)):
    return db.get(Mosque, ctx.mosque_id)


@router.patch("/{mosque_id}", response_model=MosqueOut)
def update_mosque(
    data: MosqueUpdate,
    request: Request,
    ctx: TenantContext = Depends(require_roles(MosqueRole.mosque_admin)),
    db: Session = Depends(get_db),
):
    mosque = db.get(Mosque, ctx.mosque_id)
    changes = data.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(mosque, field, value)
    log_action(
        db,
        actor_id=ctx.user.id,
        mosque_id=mosque.id,
        action="mosque.updated",
        entity="mosque",
        entity_id=mosque.id,
        meta={"fields": list(changes.keys())},
        ip=_client_ip(request),
    )
    db.commit()
    db.refresh(mosque)
    return mosque


@router.get("/{mosque_id}/members", response_model=list[MemberOut])
def list_members(
    ctx: TenantContext = Depends(require_roles(MosqueRole.mosque_admin)),
    db: Session = Depends(get_db),
):
    members = db.scalars(
        select(MosqueMember)
        .where(MosqueMember.mosque_id == ctx.mosque_id)
        .order_by(MosqueMember.joined_at)
    ).all()
    return [
        MemberOut(
            user_id=m.user_id,
            full_name=m.user.full_name,
            email=m.user.email,
            role=m.role,
            status=m.status,
            joined_at=m.joined_at,
        )
        for m in members
    ]
