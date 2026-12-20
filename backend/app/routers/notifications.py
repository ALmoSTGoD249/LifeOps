import asyncio, json
from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy import select, update
from sqlalchemy.orm import Session
from app.db import get_db
from app.deps import current_session, current_user
from app.models import User, utcnow
from app.models_notifications import Notification
from app.services.notifications import unread_count
from app.services.realtime import latest_for_user

router = APIRouter(prefix="/notifications", tags=["notifications"])


def _row(n: Notification) -> dict:
    return {"id": n.id, "kind": n.kind, "title": n.title, "body": n.body, "record_type": n.record_type,
            "record_id": n.record_id, "record_number": n.record_number, "url": n.url, "details": n.details or {},
            "read_at": n.read_at, "created_at": n.created_at,
            "actor": {"id": n.actor.id, "full_name": n.actor.full_name} if n.actor else None}


@router.get("")
def list_notifications(unread: bool = False, limit: int = Query(50, ge=1, le=100), db: Session = Depends(get_db), user: User = Depends(current_user)):
    q = select(Notification).where(Notification.user_id == user.id)
    if unread:
        q = q.where(Notification.read_at.is_(None))
    rows = db.scalars(q.order_by(Notification.created_at.desc()).limit(limit)).all()
    return {"items": [_row(n) for n in rows], "unread": unread_count(db, user)}


@router.post("/read-all")
def read_all(db: Session = Depends(get_db), user: User = Depends(current_user)):
    db.execute(update(Notification).where(Notification.user_id == user.id, Notification.read_at.is_(None)).values(read_at=utcnow()))
    db.commit()
    return {"unread": 0}


@router.post("/{notification_id}/read")
def read_one(notification_id, db: Session = Depends(get_db), user: User = Depends(current_user)):
    try:
        import uuid as _uuid
        nid = _uuid.UUID(str(notification_id))
    except Exception:
        return {"unread": unread_count(db, user)}
    n = db.get(Notification, nid)
    if n and str(n.user_id) == str(user.id) and n.read_at is None:
        n.read_at = utcnow()
        db.commit()
    return {"unread": unread_count(db, user)}


@router.get("/stream")
async def stream(request: Request, s=Depends(current_session)):
    """SSE stream for the notification bell. Uses cookie auth; no CSRF needed for GET."""
    user_id = s.user_id

    async def gen():
        last = None
        while True:
            if await request.is_disconnected():
                break
            payload = await asyncio.to_thread(latest_for_user, user_id)
            marker = json.dumps(payload, sort_keys=True, default=str)
            if marker != last:
                last = marker
                yield f"data: {marker}\\n\\n"
            else:
                yield ": keepalive\\n\\n"
            await asyncio.sleep(5)

    return StreamingResponse(gen(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
