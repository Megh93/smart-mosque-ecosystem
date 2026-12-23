from datetime import date
from zoneinfo import ZoneInfo

import pytest

from app.services.prayer_times import compute_day

DHAKA = (23.8103, 90.4125)
TZ = ZoneInfo("Asia/Dhaka")


def _minutes(dt):
    return dt.hour * 60 + dt.minute


def test_dhaka_winter_order_and_ranges():
    t = compute_day(date(2026, 12, 21), *DHAKA, TZ, "karachi", "hanafi")
    order = [t.fajr, t.sunrise, t.dhuhr, t.asr, t.maghrib, t.isha]
    assert order == sorted(order)
    assert 5 * 60 <= _minutes(t.fajr) <= 5 * 60 + 40
    assert 6 * 60 + 15 <= _minutes(t.sunrise) <= 6 * 60 + 50
    assert 11 * 60 + 40 <= _minutes(t.dhuhr) <= 12 * 60 + 10
    assert 17 * 60 <= _minutes(t.maghrib) <= 17 * 60 + 30


def test_hanafi_asr_is_later_than_shafii():
    h = compute_day(date(2026, 12, 21), *DHAKA, TZ, "karachi", "hanafi")
    s = compute_day(date(2026, 12, 21), *DHAKA, TZ, "karachi", "shafii")
    assert h.asr > s.asr


def test_makkah_isha_is_90_minutes_after_maghrib():
    t = compute_day(date(2026, 12, 21), 21.4225, 39.8262, ZoneInfo("Asia/Riyadh"), "makkah", "shafii")
    assert int((t.isha - t.maghrib).total_seconds() // 60) == 90


def test_unknown_method_rejected():
    with pytest.raises(ValueError):
        compute_day(date(2026, 12, 21), *DHAKA, TZ, "nope", "hanafi")


def test_extreme_latitude_raises():
    with pytest.raises(ValueError):
        compute_day(date(2026, 6, 21), 69.6, 18.9, ZoneInfo("Europe/Oslo"), "karachi", "hanafi")


def test_adjustments_shift_only_named_prayers():
    from app.services.prayer_times import apply_adjustments

    base = compute_day(date(2026, 12, 21), *DHAKA, TZ, "karachi", "hanafi")
    adj = apply_adjustments(base, {"fajr": 2, "isha": -1})
    assert (adj.fajr - base.fajr).total_seconds() == 120
    assert (adj.isha - base.isha).total_seconds() == -60
    assert adj.dhuhr == base.dhuhr and adj.sunrise == base.sunrise


def test_no_adjustments_returns_same_times():
    from app.services.prayer_times import apply_adjustments

    base = compute_day(date(2026, 12, 21), *DHAKA, TZ, "karachi", "hanafi")
    assert apply_adjustments(base, {}) == base
    assert apply_adjustments(base, None) == base
