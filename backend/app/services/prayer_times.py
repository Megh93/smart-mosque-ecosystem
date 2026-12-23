"""Prayer time calculation (solar-angle method, PrayTimes.org algorithm).

Pure functions, no database. Times are computed per day from the mosque
coordinates, so nothing needs to be stored. Results should be checked against
the local official timetable before a mosque relies on them.
"""
import math
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

# method -> (fajr_angle, isha_angle, isha_minutes_after_maghrib)
METHODS: dict[str, tuple[float, float | None, int | None]] = {
    "karachi": (18.0, 18.0, None),
    "mwl": (18.0, 17.0, None),
    "isna": (15.0, 15.0, None),
    "egypt": (19.5, 17.5, None),
    "makkah": (18.5, None, 90),
}
ASR_FACTORS = {"hanafi": 2.0, "shafii": 1.0}

_SUN_ANGLE = 0.833  # sunrise / sunset


def _sin(d: float) -> float:
    return math.sin(math.radians(d))


def _cos(d: float) -> float:
    return math.cos(math.radians(d))


def _fix(x: float, mod: float) -> float:
    return x - mod * math.floor(x / mod)


def _julian(y: int, m: int, d: int) -> float:
    if m <= 2:
        y -= 1
        m += 12
    a = math.floor(y / 100)
    b = 2 - a + math.floor(a / 4)
    return math.floor(365.25 * (y + 4716)) + math.floor(30.6001 * (m + 1)) + d + b - 1524.5


def _sun_position(jd: float) -> tuple[float, float]:
    """Returns (declination in degrees, equation of time in hours)."""
    dd = jd - 2451545.0
    g = _fix(357.529 + 0.98560028 * dd, 360)
    q = _fix(280.459 + 0.98564736 * dd, 360)
    lng = _fix(q + 1.915 * _sin(g) + 0.020 * _sin(2 * g), 360)
    e = 23.439 - 0.00000036 * dd
    ra = math.degrees(math.atan2(_cos(e) * _sin(lng), _cos(lng))) / 15
    eqt = q / 15 - _fix(ra, 24)
    decl = math.degrees(math.asin(_sin(e) * _sin(lng)))
    return decl, eqt


def _midday(jd: float) -> float:
    return _fix(12 - _sun_position(jd)[1], 24)


def _angle_time(jd: float, lat: float, angle: float, t: float, ccw: bool = False) -> float:
    decl = _sun_position(jd + t)[0]
    noon = _midday(jd + t)
    val = (-_sin(angle) - _sin(decl) * _sin(lat)) / (_cos(decl) * _cos(lat))
    if abs(val) > 1:
        raise ValueError("Prayer times cannot be calculated at this latitude and date")
    half = math.degrees(math.acos(val)) / 15
    return noon - half if ccw else noon + half


def _asr_time(jd: float, lat: float, factor: float, t: float) -> float:
    decl = _sun_position(jd + t)[0]
    angle = -math.degrees(math.atan(1 / (factor + math.tan(math.radians(abs(lat - decl))))))
    return _angle_time(jd, lat, angle, t)


@dataclass
class DayTimes:
    fajr: datetime
    sunrise: datetime
    dhuhr: datetime
    asr: datetime
    maghrib: datetime
    isha: datetime


def compute_day(
    d: date,
    lat: float,
    lng: float,
    tz: ZoneInfo,
    method: str = "karachi",
    asr_school: str = "hanafi",
) -> DayTimes:
    if method not in METHODS:
        raise ValueError(f"Unknown calculation method: {method}")
    if asr_school not in ASR_FACTORS:
        raise ValueError(f"Unknown asr school: {asr_school}")
    fajr_angle, isha_angle, isha_minutes = METHODS[method]
    factor = ASR_FACTORS[asr_school]

    jd = _julian(d.year, d.month, d.day) - lng / 360
    portion = {"fajr": 5, "sunrise": 6, "dhuhr": 12, "asr": 13, "sunset": 18, "isha": 18}
    res: dict[str, float] = {}
    for _ in range(2):
        p = {k: v / 24 for k, v in portion.items()}
        res = {
            "fajr": _angle_time(jd, lat, fajr_angle, p["fajr"], ccw=True),
            "sunrise": _angle_time(jd, lat, _SUN_ANGLE, p["sunrise"], ccw=True),
            "dhuhr": _midday(jd + p["dhuhr"]),
            "asr": _asr_time(jd, lat, factor, p["asr"]),
            "sunset": _angle_time(jd, lat, _SUN_ANGLE, p["sunset"]),
        }
        if isha_angle is not None:
            res["isha"] = _angle_time(jd, lat, isha_angle, p["isha"])
        else:
            res["isha"] = res["sunset"] + (isha_minutes or 90) / 60
        portion = res

    local_noon = datetime.combine(d, time(12, 0), tzinfo=tz)
    offset_hours = local_noon.utcoffset().total_seconds() / 3600  # type: ignore[union-attr]
    shift = offset_hours - lng / 15
    midnight = datetime.combine(d, time(0, 0), tzinfo=tz)

    def to_dt(hours: float) -> datetime:
        return midnight + timedelta(minutes=round((hours + shift) * 60))

    return DayTimes(
        fajr=to_dt(res["fajr"]),
        sunrise=to_dt(res["sunrise"]),
        dhuhr=to_dt(res["dhuhr"]),
        asr=to_dt(res["asr"]),
        maghrib=to_dt(res["sunset"]),
        isha=to_dt(res["isha"]),
    )


ADJUSTABLE = ("fajr", "dhuhr", "asr", "maghrib", "isha")


def apply_adjustments(times: DayTimes, adjustments: dict[str, int] | None) -> DayTimes:
    """Shift each prayer by the mosque's own +/- minutes (to match a local timetable)."""
    if not adjustments:
        return times
    values = {name: getattr(times, name) for name in ("fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha")}
    for name in ADJUSTABLE:
        minutes = int(adjustments.get(name, 0))
        if minutes:
            values[name] = values[name] + timedelta(minutes=minutes)
    return DayTimes(**values)
