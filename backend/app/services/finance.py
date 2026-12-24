from decimal import Decimal

from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.models.finance import ReceiptCounter

ZERO = Decimal("0.00")


def format_receipt_no(year: int, number: int) -> str:
    return f"RCP-{year}-{number:06d}"


def next_receipt_no(db: Session, mosque_id, year: int) -> str:
    """Race-safe per-mosque, per-year receipt number (row lock via ON CONFLICT)."""
    stmt = (
        pg_insert(ReceiptCounter)
        .values(mosque_id=mosque_id, year=year, last_number=1)
        .on_conflict_do_update(
            index_elements=[ReceiptCounter.mosque_id, ReceiptCounter.year],
            set_={"last_number": ReceiptCounter.last_number + 1},
        )
        .returning(ReceiptCounter.last_number)
    )
    return format_receipt_no(year, db.execute(stmt).scalar_one())


def month_keys(year: int, month: int, count: int = 6) -> list[str]:
    """Last `count` months ending at (year, month), oldest first, as YYYY-MM."""
    keys = []
    for i in range(count - 1, -1, -1):
        total = year * 12 + (month - 1) - i
        keys.append(f"{total // 12}-{total % 12 + 1:02d}")
    return keys


def percent(raised: Decimal, target: Decimal | None) -> float | None:
    if not target:
        return None
    return round(float(raised / target * 100), 1)
