from datetime import date, datetime, time

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.prayer import PrayerName


class IqamahSettingIn(BaseModel):
    prayer: PrayerName
    iqamah_offset_minutes: int | None = Field(default=None, ge=0, le=120)
    iqamah_fixed_time: time | None = None

    @model_validator(mode="after")
    def exactly_one(self):
        if (self.iqamah_offset_minutes is None) == (self.iqamah_fixed_time is None):
            raise ValueError("Set exactly one of iqamah_offset_minutes or iqamah_fixed_time")
        return self


class PrayerScheduleIn(BaseModel):
    items: list[IqamahSettingIn] = Field(min_length=1, max_length=6)


class IqamahSettingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    prayer: PrayerName
    iqamah_offset_minutes: int | None
    iqamah_fixed_time: time | None


class PrayerEntry(BaseModel):
    prayer: str
    adhan_time: datetime
    iqamah_time: datetime | None


class NextPrayer(PrayerEntry):
    seconds_remaining: int


class DayTimesOut(BaseModel):
    date: date
    timezone: str
    calculation_method: str
    asr_school: str
    adjustments: dict[str, int]
    sunrise: datetime
    prayers: list[PrayerEntry]
    next_prayer: NextPrayer | None
    note: str
