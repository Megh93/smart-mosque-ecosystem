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


def test_finance_actions():
    assert describe("donation.recorded", {"receipt_no": "RCP-2026-000001"}) == "Recorded donation RCP-2026-000001"
    assert describe("donation.voided", {"receipt_no": "RCP-2026-000001"}) == "Voided donation RCP-2026-000001"
    assert describe("campaign.created", {"title": "Roof repair"}) == "Created campaign: Roof repair"
    assert describe("expense.recorded", {"category": "utilities"}) == "Recorded an expense (utilities)"


def test_member_actions():
    assert describe("member.approved", {"role": "treasurer"}) == "Approved a join request as treasurer"
    assert describe("member.updated", {"role": "imam"}) == "Changed a member: role imam"
    assert describe("member.updated", {"status": "suspended"}) == "Changed a member: status suspended"
    assert describe("member.removed", {}) == "Removed a member"


def test_event_actions():
    assert describe("event.created", {"title": "Seerah talk"}) == "Created event: Seerah talk"
    assert describe("event.cancelled", {"title": "Seerah talk"}) == "Cancelled event: Seerah talk"
    assert describe("event.updated", {}) == "Updated an event"
