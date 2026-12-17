from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, user_has_any_role
from app.core.database import get_db
from app.models import NotificationLog, User
from app.schemas.schemas import NotificationLogOut
from app.services.notification import resend_notification_log, retry_failed_notifications

router = APIRouter(prefix="/api/admin", tags=["Admin & Logs"])


def _require_admin_or_manager(current_user: User) -> None:
    if not user_has_any_role(current_user, {"SYSTEM_ADMIN", "WORKFLOW_ADMIN", "MANAGER"}):
        raise HTTPException(status_code=403, detail="Admin or Manager role required")


@router.get("/notification-logs", response_model=list[NotificationLogOut])
def list_notification_logs(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin_or_manager(current_user)
    return db.scalars(
        select(NotificationLog).order_by(NotificationLog.sent_at.desc()).limit(100)
    ).all()


@router.post("/notification-logs/{log_id}/resend", response_model=NotificationLogOut)
def manual_resend_notification(
    log_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin_or_manager(current_user)
    return resend_notification_log(db, log_id)


@router.post("/notification-logs/retry-failed", response_model=list[NotificationLogOut])
def manual_retry_failed_notifications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin_or_manager(current_user)
    return retry_failed_notifications(db)
