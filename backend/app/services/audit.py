import ipaddress
import uuid

from sqlalchemy.orm import Session

from app.models.audit import AuditLog


def _valid_ip(ip: str | None) -> str | None:
    """The audit_logs.ip_address column is INET: anything that is not a real IP becomes NULL
    instead of crashing the request (proxies and test clients can report odd hosts)."""
    if not ip:
        return None
    try:
        return str(ipaddress.ip_address(ip))
    except ValueError:
        return None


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
            ip_address=_valid_ip(ip),
        )
    )
