from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.db import get_db
from app.deps import current_user
from app.models import User, utcnow
from app.models_incidents import Incident
from app.models_maintenance import MaintenanceSchedule
from app.models_requests import Approval, Request, RequestedItem
from app.models_tasks import Task
from app.services.maintenance import status_of

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/summary")
def summary(db: Session = Depends(get_db), user: User = Depends(current_user)):
    now = utcnow()
    return {
        "open_incidents": db.scalar(select(func.count()).select_from(Incident).where(Incident.state.in_(["new", "in_progress", "on_hold"]))) or 0,
        "my_incidents": db.scalar(select(func.count()).select_from(Incident).where(Incident.assigned_to_id == user.id, Incident.state.in_(["new", "in_progress", "on_hold"]))) or 0,
        "active_tasks": db.scalar(select(func.count()).select_from(Task).where(Task.state.in_(["open", "in_progress", "blocked"]))) or 0,
        "my_tasks": db.scalar(select(func.count()).select_from(Task).where(Task.assigned_to_id == user.id, Task.state.in_(["open", "in_progress", "blocked"]))) or 0,
        "overdue_tasks": db.scalar(select(func.count()).select_from(Task).where(Task.state.in_(["open", "in_progress", "blocked"]), Task.due_date.is_not(None), Task.due_date < now)) or 0,
        "pending_requests": db.scalar(select(func.count()).select_from(Request).where(Request.state.in_(["awaiting_approval", "in_progress"]))) or 0,
        "approvals_waiting": db.scalar(select(func.count()).select_from(Approval).where(Approval.approver_id == user.id, Approval.state == "requested")) or 0,
        "confirmations_waiting": db.scalar(select(func.count()).select_from(RequestedItem).join(Request, Request.id == RequestedItem.request_id).where(Request.requester_id == user.id, RequestedItem.state == "awaiting_confirmation")) or 0,
        "maintenance_due": len([s for s in db.scalars(select(MaintenanceSchedule).where(MaintenanceSchedule.is_active)).all() if status_of(s, now) in ("due_soon", "overdue")]),
        "maintenance_overdue": len([s for s in db.scalars(select(MaintenanceSchedule).where(MaintenanceSchedule.is_active)).all() if status_of(s, now) == "overdue"]),
    }
