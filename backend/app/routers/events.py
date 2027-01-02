import secrets
import uuid
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.tenant import TenantContext, get_tenant, require_roles
from app.db.session import get_db
from app.models.event import Event, EventRegistration, EventStatus, RegistrationStatus
from app.models.mosque import MosqueRole
from app.models.user import User
from app.schemas.event import (
    AttendeeOut,
    EventCreate,
    EventOut,
    EventUpdate,
    MyRegistrationOut,
)
from app.services.audit import log_action

router = APIRouter(prefix="/api/mosques/{mosque_id}", tags=["events"])

STAFF_ROLES = (MosqueRole.mosque_admin, MosqueRole.imam)
STAFF = require_roles(*STAFF_ROLES)
DOOR_STAFF = require_roles(MosqueRole.mosque_admin, MosqueRole.imam, MosqueRole.volunteer)


def _ip(request: Request) -> str | None:
    return request.client.host if request.client else None


def _is_staff(ctx: TenantContext) -> bool:
    return ctx.role is None or ctx.role in STAFF_ROLES


def _counts(db: Session, event_ids: list[uuid.UUID]) -> dict[uuid.UUID, int]:
    if not event_ids:
        return {}
    rows = db.execute(
        select(EventRegistration.event_id, func.count())
        .where(
            EventRegistration.event_id.in_(event_ids),
            EventRegistration.status == RegistrationStatus.registered,
        )
        .group_by(EventRegistration.event_id)
    ).all()
    return {eid: n for eid, n in rows}


def _my_regs(db: Session, user_id: uuid.UUID, event_ids: list[uuid.UUID]) -> dict[uuid.UUID, uuid.UUID]:
    if not event_ids:
        return {}
    rows = db.execute(
        select(EventRegistration.event_id, EventRegistration.id).where(
            EventRegistration.user_id == user_id,
            EventRegistration.event_id.in_(event_ids),
            EventRegistration.status == RegistrationStatus.registered,
        )
    ).all()
    return {eid: rid for eid, rid in rows}


def _out(e: Event, count: int, my_reg: uuid.UUID | None) -> EventOut:
    return EventOut(
        id=e.id, title=e.title, description=e.description, category=e.category, location=e.location,
        starts_at=e.starts_at, ends_at=e.ends_at, capacity=e.capacity, status=e.status,
        registered_count=count,
        spots_left=None if e.capacity is None else max(0, e.capacity - count),
        my_registration_id=my_reg,
    )


def _event_out(db: Session, e: Event, user_id: uuid.UUID) -> EventOut:
    return _out(e, _counts(db, [e.id]).get(e.id, 0), _my_regs(db, user_id, [e.id]).get(e.id))


def _get_event(db: Session, ctx: TenantContext, event_id: uuid.UUID, lock: bool = False) -> Event:
    stmt = select(Event).where(Event.id == event_id, Event.mosque_id == ctx.mosque_id)
    if lock:
        stmt = stmt.with_for_update()
    e = db.scalar(stmt)
    # drafts are invisible to ordinary members; 404 so their existence is not revealed
    if not e or (e.status == EventStatus.draft and not _is_staff(ctx)):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Event not found")
    return e


def _registered_count(db: Session, event_id: uuid.UUID) -> int:
    return db.scalar(
        select(func.count()).where(
            EventRegistration.event_id == event_id,
            EventRegistration.status == RegistrationStatus.registered,
        )
    ) or 0


# ------------------------------------------------------------------- events
@router.post("/events", response_model=EventOut, status_code=status.HTTP_201_CREATED)
def create_event(
    data: EventCreate, request: Request, ctx: TenantContext = Depends(STAFF), db: Session = Depends(get_db)
):
    e = Event(mosque_id=ctx.mosque_id, created_by=ctx.user.id, **data.model_dump())
    db.add(e)
    db.flush()
    log_action(
        db, actor_id=ctx.user.id, mosque_id=ctx.mosque_id, action="event.created",
        entity="event", entity_id=e.id, meta={"title": e.title}, ip=_ip(request),
    )
    db.commit()
    db.refresh(e)
    return _out(e, 0, None)


@router.get("/events", response_model=list[EventOut])
def list_events(
    when: Literal["upcoming", "past", "all"] = "upcoming",
    ctx: TenantContext = Depends(get_tenant),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    stmt = select(Event).where(Event.mosque_id == ctx.mosque_id)
    if not _is_staff(ctx):
        stmt = stmt.where(Event.status != EventStatus.draft)
    if when == "upcoming":
        stmt = stmt.where(Event.ends_at >= now).order_by(Event.starts_at.asc())
    elif when == "past":
        stmt = stmt.where(Event.ends_at < now).order_by(Event.starts_at.desc())
    else:
        stmt = stmt.order_by(Event.starts_at.desc())
    events = db.scalars(stmt.limit(100)).all()
    ids = [e.id for e in events]
    counts, mine = _counts(db, ids), _my_regs(db, ctx.user.id, ids)
    return [_out(e, counts.get(e.id, 0), mine.get(e.id)) for e in events]


@router.get("/events/{event_id}", response_model=EventOut)
def get_event(event_id: uuid.UUID, ctx: TenantContext = Depends(get_tenant), db: Session = Depends(get_db)):
    return _event_out(db, _get_event(db, ctx, event_id), ctx.user.id)


@router.patch("/events/{event_id}", response_model=EventOut)
def update_event(
    event_id: uuid.UUID,
    data: EventUpdate,
    request: Request,
    ctx: TenantContext = Depends(STAFF),
    db: Session = Depends(get_db),
):
    e = _get_event(db, ctx, event_id, lock=True)
    changes = data.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(e, field, value)
    if e.ends_at <= e.starts_at:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "ends_at must be after starts_at")
    count = _registered_count(db, e.id)
    if e.capacity is not None and e.capacity < count:
        raise HTTPException(status.HTTP_409_CONFLICT, f"{count} people are already registered; capacity cannot be lower")
    if e.status == EventStatus.draft and count > 0:
        raise HTTPException(status.HTTP_409_CONFLICT, "An event with registrations cannot go back to draft; cancel it instead")
    action = "event.cancelled" if changes.get("status") == EventStatus.cancelled else "event.updated"
    log_action(
        db, actor_id=ctx.user.id, mosque_id=ctx.mosque_id, action=action, entity="event",
        entity_id=e.id, meta={"title": e.title, "fields": list(changes)}, ip=_ip(request),
    )
    db.commit()
    db.refresh(e)
    return _event_out(db, e, ctx.user.id)


# ------------------------------------------------------------ registration
def _my_reg_out(reg: EventRegistration, event: Event) -> MyRegistrationOut:
    return MyRegistrationOut(
        id=reg.id, event_id=event.id, event_title=event.title, event_starts_at=event.starts_at,
        status=reg.status, qr_token=reg.qr_token, attended_at=reg.attended_at,
    )


@router.post("/events/{event_id}/register", response_model=MyRegistrationOut, status_code=status.HTTP_201_CREATED)
def register_for_event(event_id: uuid.UUID, ctx: TenantContext = Depends(get_tenant), db: Session = Depends(get_db)):
    # The event row is locked so two people cannot take the last seat at the same moment.
    event = _get_event(db, ctx, event_id, lock=True)
    if event.status != EventStatus.published:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Registration is closed for this event")
    if event.ends_at <= datetime.now(timezone.utc):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "This event has already finished")

    reg = db.scalar(
        select(EventRegistration).where(
            EventRegistration.event_id == event.id, EventRegistration.user_id == ctx.user.id
        )
    )
    if reg and reg.status == RegistrationStatus.registered:
        raise HTTPException(status.HTTP_409_CONFLICT, "You are already registered")
    if event.capacity is not None and _registered_count(db, event.id) >= event.capacity:
        raise HTTPException(status.HTTP_409_CONFLICT, "This event is full")

    if reg:  # came back after cancelling: keep the same QR code
        reg.status = RegistrationStatus.registered
    else:
        reg = EventRegistration(
            mosque_id=ctx.mosque_id, event_id=event.id, user_id=ctx.user.id,
            qr_token=secrets.token_urlsafe(24),
        )
        db.add(reg)
    db.commit()
    db.refresh(reg)
    return _my_reg_out(reg, event)


@router.delete("/events/{event_id}/register", status_code=status.HTTP_204_NO_CONTENT)
def cancel_my_registration(event_id: uuid.UUID, ctx: TenantContext = Depends(get_tenant), db: Session = Depends(get_db)):
    _get_event(db, ctx, event_id)
    reg = db.scalar(
        select(EventRegistration)
        .where(
            EventRegistration.event_id == event_id,
            EventRegistration.user_id == ctx.user.id,
            EventRegistration.mosque_id == ctx.mosque_id,
        )
        .with_for_update()
    )
    if not reg or reg.status != RegistrationStatus.registered:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "You are not registered for this event")
    if reg.attended_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "You have already checked in")
    reg.status = RegistrationStatus.cancelled
    db.commit()


@router.get("/my-registrations", response_model=list[MyRegistrationOut])
def my_registrations(ctx: TenantContext = Depends(get_tenant), db: Session = Depends(get_db)):
    rows = db.execute(
        select(EventRegistration, Event)
        .join(Event, Event.id == EventRegistration.event_id)
        .where(
            EventRegistration.user_id == ctx.user.id,
            EventRegistration.mosque_id == ctx.mosque_id,
            EventRegistration.status == RegistrationStatus.registered,
        )
        .order_by(Event.starts_at.desc())
    ).all()
    return [_my_reg_out(reg, event) for reg, event in rows]


@router.get("/events/{event_id}/attendees", response_model=list[AttendeeOut])
def attendees(event_id: uuid.UUID, ctx: TenantContext = Depends(DOOR_STAFF), db: Session = Depends(get_db)):
    _get_event(db, ctx, event_id)
    rows = db.execute(
        select(EventRegistration, User)
        .join(User, User.id == EventRegistration.user_id)
        .where(
            EventRegistration.event_id == event_id,
            EventRegistration.mosque_id == ctx.mosque_id,
            EventRegistration.status == RegistrationStatus.registered,
        )
        .order_by(User.full_name)
    ).all()
    return [
        AttendeeOut(
            registration_id=r.id, user_id=u.id, full_name=u.full_name, email=u.email,
            registered_at=r.created_at, attended_at=r.attended_at,
        )
        for r, u in rows
    ]
