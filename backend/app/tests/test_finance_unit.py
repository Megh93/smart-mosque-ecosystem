from decimal import Decimal

from app.services.finance import format_receipt_no, month_keys, percent


def test_receipt_format():
    assert format_receipt_no(2026, 1) == "RCP-2026-000001"
    assert format_receipt_no(2026, 123456) == "RCP-2026-123456"


def test_month_keys_cross_year():
    assert month_keys(2026, 2, 4) == ["2025-11", "2025-12", "2026-01", "2026-02"]
    assert month_keys(2026, 12, 2) == ["2026-11", "2026-12"]


def test_percent():
    assert percent(Decimal("2500"), Decimal("10000")) == 25.0
    assert percent(Decimal("1"), None) is None
    assert percent(Decimal("15000"), Decimal("10000")) == 150.0


def test_audit_ip_is_sanitised():
    from app.services.audit import _valid_ip

    assert _valid_ip("203.0.113.7") == "203.0.113.7"
    assert _valid_ip("::1") == "::1"
    assert _valid_ip("testclient") is None
    assert _valid_ip(None) is None
