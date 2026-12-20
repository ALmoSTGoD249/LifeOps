from fastapi import APIRouter, Depends, Query
from sqlalchemy import String, cast, desc, or_, select
from sqlalchemy.orm import Session
from app.db import get_db
from app.deps import current_user
from app.models import ActivityLog, User
from app.models_assets import Asset
from app.models_incidents import Incident
from app.models_kb import KnowledgeArticle
from app.models_maintenance import MaintenanceSchedule
from app.models_requests import Request, RequestedItem, ServiceTask
from app.models_tasks import Task
from app.routers.knowledge import visible_sql as kb_visible

router = APIRouter(tags=["search"])


def _like(q: str) -> str:
    return f"%{q.strip().lower()}%"

def _ids(rows, rt: str):
    out = []
    for a, _ in rows:
        if a.record_type == rt:
            try:
                import uuid as _uuid
                out.append(_uuid.UUID(str(a.record_id)))
            except Exception:
                pass
    return out


def _hit(kind: str, number: str, title: str, subtitle: str, url: str, updated_at=None) -> dict:
    return {"kind": kind, "number": number, "title": title, "subtitle": subtitle, "url": url, "updated_at": updated_at}


@router.get("/search")
def search(q: str = Query(min_length=2, max_length=100), limit: int = Query(8, ge=1, le=20), db: Session = Depends(get_db), user: User = Depends(current_user)):
    like = _like(q)
    groups: dict[str, list[dict]] = {}

    rows = db.scalars(select(Incident).where(or_(Incident.number.ilike(like), Incident.short_description.ilike(like), Incident.description.ilike(like)))
                      .order_by(Incident.updated_at.desc()).limit(limit)).all()
    groups["incidents"] = [_hit("incident", i.number, i.short_description, f"{i.state} · P{i.priority}", f"/incidents/{i.number}", i.updated_at) for i in rows]

    rows = db.scalars(select(Task).where(or_(Task.number.ilike(like), Task.title.ilike(like), Task.description.ilike(like)))
                      .order_by(Task.updated_at.desc()).limit(limit)).all()
    groups["tasks"] = [_hit("task", t.number, t.title, t.state, f"/tasks/{t.number}", t.updated_at) for t in rows]

    rows = db.scalars(select(Request).where(or_(Request.number.ilike(like), Request.short_description.ilike(like), Request.justification.ilike(like)))
                      .order_by(Request.updated_at.desc()).limit(limit)).all()
    groups["requests"] = [_hit("request", r.number, r.short_description, r.state, f"/requests/{r.number}", r.updated_at) for r in rows]

    rows = db.scalars(select(RequestedItem).where(or_(RequestedItem.number.ilike(like), RequestedItem.item_name.ilike(like)))
                      .order_by(RequestedItem.updated_at.desc()).limit(limit)).all()
    groups["requested_items"] = [_hit("ritm", r.number, r.item_name, r.state, f"/requests/{r.request.number}", r.updated_at) for r in rows]

    rows = db.execute(select(ServiceTask, RequestedItem, Request)
                      .join(RequestedItem, RequestedItem.id == ServiceTask.ritm_id).join(Request, Request.id == RequestedItem.request_id)
                      .where(or_(ServiceTask.number.ilike(like), ServiceTask.title.ilike(like)))
                      .order_by(ServiceTask.updated_at.desc()).limit(limit)).all()
    groups["service_tasks"] = [_hit("sctask", t.number, t.title, f"{t.state} · {ritm.number}", f"/requests/{req.number}", t.updated_at) for t, ritm, req in rows]

    rows = db.scalars(select(Asset).where(or_(Asset.number.ilike(like), Asset.name.ilike(like), Asset.location.ilike(like), Asset.serial_number.ilike(like)))
                      .order_by(Asset.updated_at.desc()).limit(limit)).all()
    groups["assets"] = [_hit("asset", a.number, a.name, a.status, f"/assets/{a.number}", a.updated_at) for a in rows]

    rows = db.scalars(select(KnowledgeArticle).where(kb_visible(user), or_(KnowledgeArticle.number.ilike(like), KnowledgeArticle.title.ilike(like), KnowledgeArticle.body.ilike(like)))
                      .order_by(KnowledgeArticle.updated_at.desc()).limit(limit)).all()
    groups["knowledge"] = [_hit("article", a.number, a.title, a.status, f"/knowledge/{a.number}", a.updated_at) for a in rows]

    total = sum(len(v) for v in groups.values())
    return {"q": q, "total": total, "groups": groups}


@router.get("/activity")
def global_activity(limit: int = Query(50, ge=1, le=100), before: str | None = None, record_type: str | None = None,
                    action: str | None = None, db: Session = Depends(get_db), user: User = Depends(current_user)):
    q = select(ActivityLog, User.full_name).outerjoin(User, User.id == ActivityLog.user_id)
    if record_type:
        q = q.where(ActivityLog.record_type == record_type)
    if action:
        q = q.where(ActivityLog.action == action)
    if before:
        try:
            from datetime import datetime
            q = q.where(ActivityLog.created_at < datetime.fromisoformat(before.replace("Z", "+00:00")))
        except Exception:
            pass
    rows = db.execute(q.order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc()).limit(limit + 1)).all()
    has_more = len(rows) > limit
    rows = rows[:limit]

    nums: dict[tuple[str, str], str] = {}
    visible_articles: set[str] = set()
    for model, rt in [(Incident, "incident"), (Task, "task"), (Request, "request"), (RequestedItem, "ritm"), (ServiceTask, "sctask"), (Asset, "asset")]:
        wanted = _ids(rows, rt)
        if not wanted:
            continue
        for r in db.scalars(select(model).where(model.id.in_(wanted))).all():
            nums[(rt, str(r.id))] = r.number
    wanted = _ids(rows, "article")
    if wanted:
        for r in db.scalars(select(KnowledgeArticle).where(KnowledgeArticle.id.in_(wanted), kb_visible(user))).all():
            nums[("article", str(r.id))] = r.number
            visible_articles.add(str(r.id))
    wanted = _ids(rows, "maintenance")
    if wanted:
        for r in db.scalars(select(MaintenanceSchedule).where(MaintenanceSchedule.id.in_(wanted))).all():
            nums[("maintenance", str(r.id))] = r.number

    items = []
    for a, name in rows:
        # Never leak admin-only KB article existence via activity feed.
        if a.record_type == "article" and a.record_id not in visible_articles:
            continue
        number = nums.get((a.record_type, a.record_id))
        url = None
        if number:
            url = {
                "incident": f"/incidents/{number}", "task": f"/tasks/{number}", "request": f"/requests/{number}",
                "ritm": None, "sctask": None, "asset": f"/assets/{number}", "article": f"/knowledge/{number}",
                "maintenance": f"/maintenance/{number}",
            }.get(a.record_type)
        if a.record_type in ("ritm", "sctask") and number:
            if a.record_type == "ritm":
                r = db.scalar(select(Request.number).join(RequestedItem, RequestedItem.request_id == Request.id).where(RequestedItem.number == number))
            else:
                r = db.scalar(select(Request.number).join(RequestedItem, RequestedItem.request_id == Request.id).join(ServiceTask, ServiceTask.ritm_id == RequestedItem.id).where(ServiceTask.number == number))
            if r:
                url = f"/requests/{r}"
        items.append({"id": str(a.id), "action": a.action, "record_type": a.record_type, "record_id": a.record_id,
                      "record_number": number, "url": url, "user_name": name, "details": a.details or {}, "created_at": a.created_at})
    next_before = items[-1]["created_at"] if has_more and items else None
    return {"items": items, "next_before": next_before}
