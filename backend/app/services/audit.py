import uuid

from sqlalchemy.orm import Session

from app.models.audit import AuditLog


def log_action(
    db: Session,
    *,
    actor_id: uuid.UUID | None,
    mosque_id: uuid.UUID | None,
    action: str,
    entity: str,
    entity_id: uuid.UUID | None = None,
    meta: dict | None = None,
    ip: str | None = None,
) -> None:
    """Adds an audit row to the session. The caller commits."""
    db.add(
        AuditLog(
            actor_id=actor_id,
            mosque_id=mosque_id,
            action=action,
            entity=entity,
            entity_id=entity_id,
            meta=meta or {},
            ip_address=ip,
        )
    )
