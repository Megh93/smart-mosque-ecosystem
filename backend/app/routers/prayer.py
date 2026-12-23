from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.tenant import TenantContext, get_tenant, require_roles
from app.db.session import get_db
from app.models.mosque import Mosque, MosqueRole
from app.models.prayer import PrayerName, PrayerSchedule
from app.schemas.prayer import (
    DayTimesOut,
    IqamahSettingOut,
    NextPrayer,
    PrayerEntry,
    PrayerScheduleIn,
)
from app.services.audit import log_action
from app.services.prayer_times import apply_adjustments, compute_day

router = APIRouter(prefix="/api/mosques/{mosque_id}", tags=["prayer"])

FIVE = ["fajr", "dhuhr", "asr", "maghrib", "isha"]
NOTE = (
    "Adhan times are calculated from the mosque location. "
    "Verify against your local official timetable. Iqamah times are set by the mosque."
)


def _iqamah(adhan: datetime, sched: PrayerSchedule | None, tz: ZoneInfo) -> datetime | None:
    if sched is None:
        return None
    if sched.iqamah_offset_minutes is not None:
        return adhan + timedelta(minutes=sched.iqamah_offset_minutes)
    if sched.iqamah_fixed_time is not None:
        return datetime.combine(adhan.date(), sched.iqamah_fixed_time, tzinfo=tz)
    return None


def _entries(
    d: date, mosque: Mosque, tz: ZoneInfo, schedules: dict[PrayerName, PrayerSchedule]
) -> tuple[datetime, list[PrayerEntry]]:
    if mosque.latitude is None or mosque.longitude is None:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "Set the mosque latitude and longitude first (PATCH /api/mosques/{id})",
        )
    try:
        times = apply_adjustments(
            compute_day(
                d,
                float(mosque.latitude),
                float(mosque.longitude),
                tz,
                mosque.calculation_method,
                mosque.asr_school,
            ),
            mosque.time_adjustments,
        )
    except ValueError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(e))

    friday = d.weekday() == 4
    entries = []
    for key in FIVE:
        adhan = getattr(times, key)
        name, sched = key, schedules.get(PrayerName(key))
        if key == "dhuhr" and friday and PrayerName.jumuah in schedules:
            name, sched = "jumuah", schedules[PrayerName.jumuah]
        entries.append(PrayerEntry(prayer=name, adhan_time=adhan, iqamah_time=_iqamah(adhan, sched, tz)))
    return times.sunrise, entries


@router.get("/prayer-times", response_model=DayTimesOut)
def prayer_times(
    on_date: date | None = Query(default=None, alias="date"),
    ctx: TenantContext = Depends(get_tenant),
    db: Session = Depends(get_db),
):
    mosque = db.get(Mosque, ctx.mosque_id)
    try:
        tz = ZoneInfo(mosque.timezone)
    except ZoneInfoNotFoundError:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Invalid mosque timezone")

    now = datetime.now(tz)
    d = on_date or now.date()
    schedules = {
        s.prayer: s
        for s in db.scalars(select(PrayerSchedule).where(PrayerSchedule.mosque_id == mosque.id))
    }
    sunrise, entries = _entries(d, mosque, tz, schedules)

    next_prayer = None
    if d == now.date():
        upcoming = next((e for e in entries if e.adhan_time > now), None)
        if upcoming is None:  # after Isha: next is tomorrow's Fajr
            _, tomorrow = _entries(d + timedelta(days=1), mosque, tz, schedules)
            upcoming = tomorrow[0]
        next_prayer = NextPrayer(
            **upcoming.model_dump(),
            seconds_remaining=max(0, int((upcoming.adhan_time - now).total_seconds())),
        )

    return DayTimesOut(
        date=d,
        timezone=mosque.timezone,
        calculation_method=mosque.calculation_method,
        asr_school=mosque.asr_school,
        adjustments=mosque.time_adjustments or {},
        sunrise=sunrise,
        prayers=entries,
        next_prayer=next_prayer,
        note=NOTE,
    )


@router.get("/prayer-schedule", response_model=list[IqamahSettingOut])
def get_schedule(ctx: TenantContext = Depends(get_tenant), db: Session = Depends(get_db)):
    return db.scalars(
        select(PrayerSchedule).where(PrayerSchedule.mosque_id == ctx.mosque_id)
    ).all()


@router.put("/prayer-schedule", response_model=list[IqamahSettingOut])
def set_schedule(
    data: PrayerScheduleIn,
    request: Request,
    ctx: TenantContext = Depends(require_roles(MosqueRole.mosque_admin, MosqueRole.imam)),
    db: Session = Depends(get_db),
):
    names = [i.prayer for i in data.items]
    if len(names) != len(set(names)):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Duplicate prayer in list")

    existing = {
        s.prayer: s
        for s in db.scalars(select(PrayerSchedule).where(PrayerSchedule.mosque_id == ctx.mosque_id))
    }
    for item in data.items:
        row = existing.get(item.prayer)
        if row is None:
            row = PrayerSchedule(mosque_id=ctx.mosque_id, prayer=item.prayer)
            db.add(row)
        row.iqamah_offset_minutes = item.iqamah_offset_minutes
        row.iqamah_fixed_time = item.iqamah_fixed_time
        row.updated_at = datetime.now(timezone.utc)

    log_action(
        db,
        actor_id=ctx.user.id,
        mosque_id=ctx.mosque_id,
        action="prayer_schedule.updated",
        entity="prayer_schedule",
        meta={"prayers": [n.value for n in names]},
        ip=request.client.host if request.client else None,
    )
    db.commit()
    return db.scalars(
        select(PrayerSchedule).where(PrayerSchedule.mosque_id == ctx.mosque_id)
    ).all()
