from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, user_has_any_role
from app.core.database import get_db
from app.models import NotificationLog, User
from app.schemas.schemas import NotificationLogOut

router = APIRouter(prefix="/api/admin", tags=["Admin & Logs"])


@router.get("/notification-logs", response_model=list[NotificationLogOut])
def list_notification_logs(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not user_has_any_role(current_user, {"SYSTEM_ADMIN", "WORKFLOW_ADMIN", "MANAGER"}):
        raise HTTPException(status_code=403, detail="Admin or Manager role required")
    return db.scalars(
        select(NotificationLog).order_by(NotificationLog.sent_at.desc()).limit(100)
    ).all()
