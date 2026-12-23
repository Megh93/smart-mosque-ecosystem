from app.services.activity import describe


def test_created():
    assert describe("mosque.created", {"name": "X"}) == "Registered the mosque"


def test_time_adjustments_only():
    assert describe("mosque.updated", {"fields": ["time_adjustments"]}) == "Changed adhan time adjustments"


def test_other_fields_listed():
    assert describe("mosque.updated", {"fields": ["contact_phone", "city"]}) == (
        "Updated mosque details: contact phone, city"
    )


def test_iqamah():
    assert describe("prayer_schedule.updated", {"prayers": ["fajr", "isha"]}) == (
        "Updated iqamah times: Fajr, Isha"
    )


def test_unknown_action_falls_back():
    assert describe("member.role_changed", None) == "Member role changed"
