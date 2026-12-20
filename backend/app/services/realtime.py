from __future__ import annotations
import asyncio
import json
import uuid
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app import db as dbmod
from app.models import User
from app.models_notifications import Notification


def pending_payload(db: Session, user: User) -> dict:
    rows = db.scalars(select(Notification).where(Notification.user_id == user.id).order_by(Notification.created_at.desc()).limit(20)).all()
    unread = db.scalar(select(func.count()).select_from(Notification).where(Notification.user_id == user.id, Notification.read_at.is_(None))) or 0
    return {"type": "notifications", "unread": unread, "items": [
        {"id": str(n.id), "kind": n.kind, "title": n.title, "body": n.body, "record_number": n.record_number,
         "url": n.url, "created_at": n.created_at.isoformat(), "read_at": n.read_at.isoformat() if n.read_at else None}
        for n in rows
    ]}


def latest_for_user(user_id: uuid.UUID) -> dict:
    with dbmod._Session() as db:
        user = db.get(User, user_id)
        if not user:
            return {"type": "notifications", "unread": 0, "items": []}
        return pending_payload(db, user)
