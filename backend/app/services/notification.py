from dataclasses import dataclass
from email.message import EmailMessage
import logging
import smtplib

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.models import NotificationLog, Request

logger = logging.getLogger(__name__)


@dataclass
class EmailRecipient:
    email: str
    full_name: str
    role: str  # REQUESTER | CURRENT_APPROVER | PREVIOUS_APPROVER


def collect_scoped_recipients(
    request_obj: Request,
    event_type: str,
    current_approver_email: str | None = None,
    current_approver_name: str | None = None,
) -> list[EmailRecipient]:
    """
    Scoped notification rule (Confirmed v1.1):
    Notify ONLY:
      1. Requester
      2. Previous Approvers (who already acted in the current or prior revisions)
      3. Current / Next Approver (if applicable)
    Never notify future approvers who have not been reached yet.
    """
    recipients_by_email: dict[str, EmailRecipient] = {}

    # 1. Requester
    req_emp = request_obj.requester
    if req_emp and req_emp.email:
        recipients_by_email[req_emp.email] = EmailRecipient(
            email=req_emp.email,
            full_name=req_emp.full_name,
            role="REQUESTER",
        )

    # 2. Previous approvers (anyone who already acted on any step of this request)
    for step in request_obj.approval_steps:
        if step.acted_at is not None and step.assigned_approver and step.assigned_approver.email:
            email = step.assigned_approver.email
            if email not in recipients_by_email:
                recipients_by_email[email] = EmailRecipient(
                    email=email,
                    full_name=step.assigned_approver.full_name,
                    role="PREVIOUS_APPROVER",
                )

    # 3. Current / Next Approver (overrides role to CURRENT_APPROVER if also previous)
    if current_approver_email:
        recipients_by_email[current_approver_email] = EmailRecipient(
            email=current_approver_email,
            full_name=current_approver_name or current_approver_email,
            role="CURRENT_APPROVER",
        )

    return list(recipients_by_email.values())


def _build_email_content(
    request_no: str,
    title: str,
    doc_type_name: str,
    requester_name: str,
    status: str,
    event_type: str,
    recipient: EmailRecipient,
    comment: str | None,
    detail_url: str,
) -> tuple[str, str, str]:
    action_badge = ""
    if recipient.role == "CURRENT_APPROVER" and event_type in ("SUBMITTED", "RESUBMITTED", "STEP_APPROVED"):
        action_badge = "[Action Required] "
    elif recipient.role == "REQUESTER" and event_type == "RETURNED":
        action_badge = "[Action Required - แก้ไขคำร้อง] "

    subject = f"{action_badge}[{request_no}] {title} — สถานะ: {status}"

    comment_block = f"\nหมายเหตุ / เหตุผลล่าสุด: {comment}\n" if comment else ""
    plain_body = (
        f"เรียนคุณ {recipient.full_name},\n\n"
        f"แจ้งเตือนการอัปเดตสถานะคำร้องในระบบ Workflow & Authorization\n"
        f"- เลขที่คำร้อง: {request_no}\n"
        f"- ประเภทเอกสาร: {doc_type_name}\n"
        f"- หัวข้อ: {title}\n"
        f"- ผู้ร้องขอ: {requester_name}\n"
        f"- เหตุการณ์: {event_type}\n"
        f"- สถานะปัจจุบัน: {status}\n"
        f"{comment_block}\n"
        f"เปิดดูรายละเอียดและดำเนินการได้ที่: {detail_url}\n"
    )

    comment_html = (
        f"<p style='background:#f8fafc;border-left:4px solid #6366f1;padding:10px 14px;'>"
        f"<strong>หมายเหตุ / เหตุผลล่าสุด:</strong> {comment}</p>"
        if comment
        else ""
    )
    html_body = f"""
    <div style="font-family: 'Segoe UI', Tahoma, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
      <div style="background: #1e3a8a; color: #ffffff; padding: 16px 24px; border-radius: 8px 8px 0 0;">
        <h2 style="margin: 0; font-size: 18px;">Workflow &amp; Authorization Notification</h2>
      </div>
      <div style="border: 1px solid #e2e8f0; border-top: none; padding: 24px; border-radius: 0 0 8px 8px;">
        <p>เรียนคุณ <strong>{recipient.full_name}</strong>,</p>
        <p>มีอัปเดตสถานะคำร้องที่คุณเกี่ยวข้องดังนี้:</p>
        <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
          <tr><td style="padding: 6px 0; color: #64748b; width: 150px;">เลขที่คำร้อง:</td><td><strong>{request_no}</strong></td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">ประเภทเอกสาร:</td><td>{doc_type_name}</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">หัวข้อ:</td><td>{title}</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">ผู้ร้องขอ:</td><td>{requester_name}</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">เหตุการณ์:</td><td>{event_type}</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">สถานะปัจจุบัน:</td><td><strong>{status}</strong></td></tr>
        </table>
        {comment_html}
        <p style="margin-top: 24px;">
          <a href="{detail_url}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:10px 20px;border-radius:6px;font-weight:600;">
            เปิดดูรายละเอียดคำร้อง
          </a>
        </p>
      </div>
    </div>
    """
    return subject, plain_body, html_body


def send_workflow_notifications_task(
    request_id: str,
    request_no: str,
    title: str,
    doc_type_name: str,
    requester_name: str,
    status: str,
    event_type: str,
    recipients: list[EmailRecipient],
    comment: str | None = None,
) -> None:
    """Background task to send emails via SMTP (Mailpit in Dev) and log results in DB."""
    detail_url = f"{settings.APP_BASE_URL.rstrip('/')}/requests/{request_id}"
    db: Session = SessionLocal()
    try:
        for recipient in recipients:
            subject, plain_body, html_body = _build_email_content(
                request_no=request_no,
                title=title,
                doc_type_name=doc_type_name,
                requester_name=requester_name,
                status=status,
                event_type=event_type,
                recipient=recipient,
                comment=comment,
                detail_url=detail_url,
            )
            log_entry = NotificationLog(
                request_id=request_id,
                event_type=event_type,
                recipient_email=recipient.email,
                recipient_role=recipient.role,
                subject=subject,
                status="PENDING",
            )
            db.add(log_entry)
            db.flush()

            try:
                msg = EmailMessage()
                msg["Subject"] = subject
                msg["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_FROM_EMAIL}>"
                msg["To"] = recipient.email
                msg.set_content(plain_body)
                msg.add_alternative(html_body, subtype="html")

                with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as smtp:
                    if settings.SMTP_USE_TLS:
                        smtp.starttls()
                    if settings.SMTP_USERNAME:
                        smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
                    smtp.send_message(msg)

                log_entry.status = "SENT"
            except Exception as exc:  # noqa: BLE001
                logger.warning("Failed to send email to %s: %s", recipient.email, exc)
                log_entry.status = "FAILED"
                log_entry.error_message = str(exc)
                log_entry.retry_count += 1

        db.commit()
    finally:
        db.close()
