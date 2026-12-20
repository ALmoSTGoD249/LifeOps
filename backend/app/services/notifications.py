"""Create and fan out in-app notifications. Best-effort: never breaks the main action."""
from __future__ import annotations
import uuid
from datetime import datetime
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.models import User
from app.models_notifications import Notification


def _targets(db: Session, user_ids: set[uuid.UUID | None], *, exclude: uuid.UUID | None = None) -> list[uuid.UUID]:
    ids = {i for i in user_ids if i and i != exclude}
    if not ids:
        return []
    rows = db.scalars(select(User.id).where(User.id.in_(ids), User.is_active.is_(True))).all()
    return list(rows)


def notify_users(db: Session, *, user_ids: set[uuid.UUID | None], kind: str, title: str, body: str = "",
                 actor: User | None = None, record_type: str | None = None, record_id=None, record_number: str | None = None,
                 url: str | None = None, details: dict | None = None) -> list[Notification]:
    out = []
    for uid in _targets(db, user_ids, exclude=actor.id if actor else None):
        n = Notification(user_id=uid, actor_id=actor.id if actor else None, kind=kind, title=title[:200], body=(body or "")[:2000],
                         record_type=record_type, record_id=str(record_id) if record_id else None, record_number=record_number,
                         url=url, details=details or {})
        db.add(n)
        out.append(n)
    return out


def unread_count(db: Session, user: User) -> int:
    return db.scalar(select(func.count()).select_from(Notification).where(Notification.user_id == user.id, Notification.read_at.is_(None))) or 0
