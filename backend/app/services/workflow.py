from datetime import datetime, timezone
from typing import Any

from fastapi import BackgroundTasks, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    Department,
    DocumentType,
    Employee,
    Request,
    RequestApprovalStep,
    RequestAuditLog,
    User,
    UserRole,
    WorkflowTemplate,
    WorkflowTemplateStep,
)
from app.services.notification import (
    collect_scoped_recipients,
    send_workflow_notifications_task,
)


def evaluate_condition(condition: dict[str, Any] | None, form_data: dict[str, Any]) -> bool:
    if not condition:
        return True
    field = condition.get("field")
    operator = condition.get("operator")
    target_value = condition.get("value")
    if not field or field not in form_data:
        return False

    actual = form_data.get(field)
    try:
        actual_num = float(actual)
        target_num = float(target_value)
        if operator == "gt":
            return actual_num > target_num
        if operator == "gte":
            return actual_num >= target_num
        if operator == "lt":
            return actual_num < target_num
        if operator == "lte":
            return actual_num <= target_num
        if operator == "eq":
            return actual_num == target_num
    except (TypeError, ValueError):
        if operator == "eq":
            return str(actual) == str(target_value)
    return False


def _get_active_employee(db: Session, employee_id: str | None) -> Employee | None:
    if not employee_id:
        return None
    emp = db.get(Employee, employee_id)
    if emp and emp.is_active:
        return emp
    return None


def _resolve_single_step_approver(
    db: Session, step: WorkflowTemplateStep, requester: Employee
) -> Employee | None:
    if step.approver_type == "LINE_MANAGER":
        return _get_active_employee(db, requester.manager_id)

    if step.approver_type == "REQUESTER_DEPT_HEAD":
        dept = db.get(Department, requester.department_id)
        if dept:
            return _get_active_employee(db, dept.head_employee_id)
        return None

    if step.approver_type == "DEPARTMENT_HEAD":
        if step.target_department_id:
            dept = db.get(Department, step.target_department_id)
            if dept:
                return _get_active_employee(db, dept.head_employee_id)
        return None

    if step.approver_type == "SPECIFIC_USER":
        return _get_active_employee(db, step.target_employee_id)

    if step.approver_type == "SPECIFIC_ROLE":
        if step.target_role_id:
            stmt = (
                select(Employee)
                .join(User, User.employee_id == Employee.id)
                .join(UserRole, UserRole.user_id == User.id)
                .where(
                    UserRole.role_id == step.target_role_id,
                    Employee.is_active.is_(True),
                    User.is_active.is_(True),
                )
                .limit(1)
            )
            return db.scalar(stmt)
        return None

    return None


def resolve_workflow_steps(
    db: Session,
    document_type_id: str,
    requester: Employee,
    form_data: dict[str, Any],
) -> tuple[WorkflowTemplate, list[dict[str, Any]]]:
    """
    Resolve active workflow template and compute concrete approvers from Org Chart.
    Skips self-approval and deduplicates consecutive identical approvers.
    """
    template = db.scalar(
        select(WorkflowTemplate)
        .where(
            WorkflowTemplate.document_type_id == document_type_id,
            WorkflowTemplate.is_active.is_(True),
        )
        .order_by(WorkflowTemplate.version.desc())
        .limit(1)
    )
    if not template:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Active workflow template not found for this document type",
        )

    resolved: list[dict[str, Any]] = []
    last_approver_id: str | None = None
    order_counter = 1

    for tpl_step in sorted(template.steps, key=lambda s: s.step_order):
        if not evaluate_condition(tpl_step.condition_rule, form_data):
            continue
        approver = _resolve_single_step_approver(db, tpl_step, requester)
        if not approver:
            continue
        # Prevent self-approval unless there's no one else in the chain
        if approver.id == requester.id:
            continue
        # Deduplicate consecutive identical approver (e.g., Line Manager == Dept Head)
        if approver.id == last_approver_id:
            continue

        resolved.append(
            {
                "step_order": order_counter,
                "step_name": tpl_step.step_name,
                "approver_type": tpl_step.approver_type,
                "approver": approver,
            }
        )
        last_approver_id = approver.id
        order_counter += 1

    # Fallback: if requester is top executive (e.g. MD), assign IT Manager or keep empty check
    if not resolved:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No eligible approvers resolved from organization chart for this request",
        )

    return template, resolved


def generate_request_no(db: Session) -> str:
    now = datetime.now(timezone.utc)
    prefix = f"REQ-{now.strftime('%Y%m')}"
    count = db.scalar(
        select(func.count(Request.id)).where(Request.request_no.like(f"{prefix}-%"))
    ) or 0
    return f"{prefix}-{count + 1:04d}"


def _schedule_notifications(
    background_tasks: BackgroundTasks | None,
    req: Request,
    event_type: str,
    current_approver: Employee | None = None,
    comment: str | None = None,
) -> None:
    recipients = collect_scoped_recipients(
        request_obj=req,
        event_type=event_type,
        current_approver_email=current_approver.email if current_approver else None,
        current_approver_name=current_approver.full_name if current_approver else None,
    )
    if background_tasks is not None:
        background_tasks.add_task(
            send_workflow_notifications_task,
            request_id=req.id,
            request_no=req.request_no,
            title=req.title,
            doc_type_name=req.document_type.name,
            requester_name=req.requester.full_name,
            status=req.status,
            event_type=event_type,
            recipients=recipients,
            comment=comment,
        )


def _check_optimistic_lock(req: Request, version_lock: int | None) -> None:
    if version_lock is not None and req.version_lock != version_lock:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Request was modified by another action. Please refresh and try again.",
        )


def create_request(
    db: Session,
    requester: Employee,
    document_type_id: str,
    title: str,
    priority: str,
    form_data: dict[str, Any],
    submit_immediately: bool = False,
    background_tasks: BackgroundTasks | None = None,
) -> Request:
    doc_type = db.get(DocumentType, document_type_id)
    if not doc_type or not doc_type.is_active:
        raise HTTPException(status_code=404, detail="Document type not found")

    template, _ = resolve_workflow_steps(db, document_type_id, requester, form_data)

    req = Request(
        request_no=generate_request_no(db),
        document_type_id=doc_type.id,
        workflow_template_id=template.id,
        requester_id=requester.id,
        title=title,
        priority=priority,
        form_data=form_data,
        status="DRAFT",
        revision_no=1,
        current_step_order=None,
        version_lock=1,
    )
    db.add(req)
    db.flush()

    db.add(
        RequestAuditLog(
            request_id=req.id,
            actor_id=requester.id,
            action="CREATED",
            from_status=None,
            to_status="DRAFT",
            comment="สร้างคำร้องฉบับร่าง",
        )
    )
    db.commit()
    db.refresh(req)

    if submit_immediately:
        return submit_request(db, req, requester, background_tasks)
    return req


def submit_request(
    db: Session,
    req: Request,
    actor: Employee,
    background_tasks: BackgroundTasks | None = None,
) -> Request:
    if req.requester_id != actor.id:
        raise HTTPException(status_code=403, detail="Only the requester can submit this request")
    if req.status not in ("DRAFT", "RETURNED"):
        raise HTTPException(status_code=400, detail=f"Cannot submit request in status {req.status}")

    old_status = req.status
    is_resubmit = old_status == "RETURNED"
    if is_resubmit:
        req.revision_no += 1

    template, resolved_steps = resolve_workflow_steps(
        db, req.document_type_id, req.requester, req.form_data
    )
    req.workflow_template_id = template.id

    first_approver: Employee | None = None
    for item in resolved_steps:
        step = RequestApprovalStep(
            request_id=req.id,
            revision_no=req.revision_no,
            step_order=item["step_order"],
            step_name=item["step_name"],
            assigned_approver_id=item["approver"].id,
            status="PENDING",
        )
        db.add(step)
        if item["step_order"] == 1:
            first_approver = item["approver"]

    req.status = "IN_REVIEW"
    req.current_step_order = 1
    req.version_lock += 1

    event_type = "RESUBMITTED" if is_resubmit else "SUBMITTED"
    db.add(
        RequestAuditLog(
            request_id=req.id,
            actor_id=actor.id,
            action=event_type,
            from_status=old_status,
            to_status="IN_REVIEW",
            comment=f"ส่งคำร้องเข้าสู่สายอนุมัติ (Revision {req.revision_no})",
        )
    )
    db.commit()
    db.refresh(req)

    _schedule_notifications(
        background_tasks=background_tasks,
        req=req,
        event_type=event_type,
        current_approver=first_approver,
        comment=f"ส่งคำร้องเข้าสู่สายอนุมัติ (Revision {req.revision_no})",
    )
    return req


def _get_current_pending_step(req: Request) -> RequestApprovalStep | None:
    for step in req.approval_steps:
        if (
            step.revision_no == req.revision_no
            and step.step_order == req.current_step_order
            and step.status == "PENDING"
        ):
            return step
    return None


def approve_request(
    db: Session,
    req: Request,
    actor: Employee,
    comment: str | None = None,
    version_lock: int | None = None,
    background_tasks: BackgroundTasks | None = None,
) -> Request:
    _check_optimistic_lock(req, version_lock)
    if req.status != "IN_REVIEW":
        raise HTTPException(status_code=400, detail="Request is not in review")

    current_step = _get_current_pending_step(req)
    if not current_step:
        raise HTTPException(status_code=400, detail="No active approval step found")
    if current_step.assigned_approver_id != actor.id:
        raise HTTPException(status_code=403, detail="You are not the assigned approver for the current step")

    now = datetime.now(timezone.utc)
    current_step.status = "APPROVED"
    current_step.comment = comment
    current_step.acted_at = now

    # Check if there is a next step in the current revision
    next_step = next(
        (
            s
            for s in req.approval_steps
            if s.revision_no == req.revision_no and s.step_order == (req.current_step_order or 0) + 1
        ),
        None,
    )

    if next_step:
        req.current_step_order = next_step.step_order
        req.status = "IN_REVIEW"
        event_type = "STEP_APPROVED"
        next_approver = db.get(Employee, next_step.assigned_approver_id)
    else:
        req.current_step_order = None
        req.status = "APPROVED"
        event_type = "FULLY_APPROVED"
        next_approver = None

    req.version_lock += 1
    db.add(
        RequestAuditLog(
            request_id=req.id,
            actor_id=actor.id,
            action="APPROVED",
            from_status="IN_REVIEW",
            to_status=req.status,
            comment=comment or f"อนุมัติขั้นที่ {current_step.step_order} ({current_step.step_name})",
        )
    )
    db.commit()
    db.refresh(req)

    _schedule_notifications(
        background_tasks=background_tasks,
        req=req,
        event_type=event_type,
        current_approver=next_approver,
        comment=comment,
    )
    return req


def reject_request(
    db: Session,
    req: Request,
    actor: Employee,
    comment: str | None = None,
    version_lock: int | None = None,
    background_tasks: BackgroundTasks | None = None,
) -> Request:
    _check_optimistic_lock(req, version_lock)
    if req.status != "IN_REVIEW":
        raise HTTPException(status_code=400, detail="Request is not in review")
    if not comment or not comment.strip():
        raise HTTPException(status_code=400, detail="Reason/comment is required when rejecting a request")

    current_step = _get_current_pending_step(req)
    if not current_step:
        raise HTTPException(status_code=400, detail="No active approval step found")
    if current_step.assigned_approver_id != actor.id:
        raise HTTPException(status_code=403, detail="You are not the assigned approver for the current step")

    now = datetime.now(timezone.utc)
    current_step.status = "REJECTED"
    current_step.comment = comment.strip()
    current_step.acted_at = now

    for s in req.approval_steps:
        if s.revision_no == req.revision_no and s.step_order > current_step.step_order and s.status == "PENDING":
            s.status = "SKIPPED"

    req.status = "REJECTED"
    req.current_step_order = None
    req.version_lock += 1

    db.add(
        RequestAuditLog(
            request_id=req.id,
            actor_id=actor.id,
            action="REJECTED",
            from_status="IN_REVIEW",
            to_status="REJECTED",
            comment=comment.strip(),
        )
    )
    db.commit()
    db.refresh(req)

    _schedule_notifications(
        background_tasks=background_tasks,
        req=req,
        event_type="REJECTED",
        current_approver=None,
        comment=comment.strip(),
    )
    return req


def return_request(
    db: Session,
    req: Request,
    actor: Employee,
    comment: str | None = None,
    version_lock: int | None = None,
    background_tasks: BackgroundTasks | None = None,
) -> Request:
    """Return request to requester for revision (Confirmed Phase 1 requirement)."""
    _check_optimistic_lock(req, version_lock)
    if req.status != "IN_REVIEW":
        raise HTTPException(status_code=400, detail="Request is not in review")
    if not comment or not comment.strip():
        raise HTTPException(status_code=400, detail="Reason/comment is required when returning a request")

    current_step = _get_current_pending_step(req)
    if not current_step:
        raise HTTPException(status_code=400, detail="No active approval step found")
    if current_step.assigned_approver_id != actor.id:
        raise HTTPException(status_code=403, detail="You are not the assigned approver for the current step")

    now = datetime.now(timezone.utc)
    current_step.status = "RETURNED"
    current_step.comment = comment.strip()
    current_step.acted_at = now

    for s in req.approval_steps:
        if s.revision_no == req.revision_no and s.step_order > current_step.step_order and s.status == "PENDING":
            s.status = "SKIPPED"

    req.status = "RETURNED"
    req.current_step_order = None
    req.version_lock += 1

    db.add(
        RequestAuditLog(
            request_id=req.id,
            actor_id=actor.id,
            action="RETURNED",
            from_status="IN_REVIEW",
            to_status="RETURNED",
            comment=comment.strip(),
        )
    )
    db.commit()
    db.refresh(req)

    _schedule_notifications(
        background_tasks=background_tasks,
        req=req,
        event_type="RETURNED",
        current_approver=None,
        comment=comment.strip(),
    )
    return req


def cancel_request(
    db: Session,
    req: Request,
    actor: Employee,
    comment: str | None = None,
    background_tasks: BackgroundTasks | None = None,
) -> Request:
    if req.requester_id != actor.id:
        raise HTTPException(status_code=403, detail="Only the requester can cancel this request")
    if req.status not in ("DRAFT", "IN_REVIEW", "RETURNED"):
        raise HTTPException(status_code=400, detail=f"Cannot cancel request in status {req.status}")

    old_status = req.status
    current_step = _get_current_pending_step(req) if old_status == "IN_REVIEW" else None
    current_approver = db.get(Employee, current_step.assigned_approver_id) if current_step else None

    for s in req.approval_steps:
        if s.revision_no == req.revision_no and s.status == "PENDING":
            s.status = "SKIPPED"

    req.status = "CANCELLED"
    req.current_step_order = None
    req.version_lock += 1

    db.add(
        RequestAuditLog(
            request_id=req.id,
            actor_id=actor.id,
            action="CANCELLED",
            from_status=old_status,
            to_status="CANCELLED",
            comment=comment or "ผู้ร้องขอยกเลิกคำร้อง",
        )
    )
    db.commit()
    db.refresh(req)

    if old_status != "DRAFT":
        _schedule_notifications(
            background_tasks=background_tasks,
            req=req,
            event_type="CANCELLED",
            current_approver=current_approver,
            comment=comment or "ผู้ร้องขอยกเลิกคำร้อง",
        )
    return req
