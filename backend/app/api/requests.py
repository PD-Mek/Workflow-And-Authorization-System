import os
from pathlib import Path
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import and_, exists, func, or_, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.api.deps import employee_to_brief, get_current_user, user_has_any_role
from app.core.config import settings
from app.core.database import get_db
from app.models import (
    Employee,
    Request,
    RequestApprovalStep,
    RequestAttachment,
    RequestAuditLog,
    User,
)
from app.schemas.schemas import (
    ApprovalActionRequest,
    ApprovalStepOut,
    AttachmentOut,
    AuditLogOut,
    DashboardSummaryOut,
    RequestCreate,
    RequestDetailOut,
    RequestSummaryOut,
    RequestUpdate,
    WorkflowPreviewRequest,
    WorkflowPreviewResponse,
    WorkflowPreviewStep,
)
from app.services import workflow as wf_service

router = APIRouter(prefix="/api", tags=["Requests & Approvals"])

ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".xlsx", ".xls", ".docx", ".doc", ".txt"}
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB
UPLOAD_CHUNK_SIZE = 64 * 1024  # 64 KB


def _load_request_full(db: Session, request_id: str) -> Request:
    req = db.scalar(
        select(Request)
        .options(
            joinedload(Request.document_type),
            joinedload(Request.requester).joinedload(Employee.department),
            joinedload(Request.approval_steps)
            .joinedload(RequestApprovalStep.assigned_approver)
            .joinedload(Employee.department),
            joinedload(Request.attachments),
            joinedload(Request.audit_logs).joinedload(RequestAuditLog.actor).joinedload(Employee.department),
        )
        .where(Request.id == request_id)
    )
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    return req


def _can_view_request(user: User, req: Request) -> bool:
    if user_has_any_role(user, {"SYSTEM_ADMIN", "WORKFLOW_ADMIN"}):
        return True
    emp = user.employee
    if req.requester_id == emp.id:
        return True
    if any(step.assigned_approver_id == emp.id for step in req.approval_steps):
        return True
    # Department manager can view requests from their own department
    if user_has_any_role(user, {"MANAGER"}) and req.requester.department_id == emp.department_id:
        return True
    return False


def _get_current_approver(req: Request) -> Employee | None:
    if req.status != "IN_REVIEW" or req.current_step_order is None:
        return None
    for s in req.approval_steps:
        if s.revision_no == req.revision_no and s.step_order == req.current_step_order and s.status == "PENDING":
            return s.assigned_approver
    return None


def _to_summary(req: Request) -> RequestSummaryOut:
    curr_approver = _get_current_approver(req)
    return RequestSummaryOut(
        id=req.id,
        request_no=req.request_no,
        title=req.title,
        priority=req.priority,
        status=req.status,
        revision_no=req.revision_no,
        current_step_order=req.current_step_order,
        version_lock=req.version_lock,
        document_type_code=req.document_type.code,
        document_type_name=req.document_type.name,
        requester=employee_to_brief(req.requester),
        current_approver=employee_to_brief(curr_approver) if curr_approver else None,
        created_at=req.created_at,
        updated_at=req.updated_at,
    )


def _to_detail(req: Request, user: User) -> RequestDetailOut:
    curr_approver = _get_current_approver(req)
    emp_id = user.employee.id
    can_approve = curr_approver is not None and curr_approver.id == emp_id
    can_edit = req.requester_id == emp_id and req.status in ("DRAFT", "RETURNED")
    can_cancel = req.requester_id == emp_id and req.status in ("DRAFT", "IN_REVIEW", "RETURNED")

    return RequestDetailOut(
        id=req.id,
        request_no=req.request_no,
        document_type_id=req.document_type_id,
        title=req.title,
        priority=req.priority,
        status=req.status,
        revision_no=req.revision_no,
        current_step_order=req.current_step_order,
        version_lock=req.version_lock,
        document_type_code=req.document_type.code,
        document_type_name=req.document_type.name,
        requester=employee_to_brief(req.requester),
        current_approver=employee_to_brief(curr_approver) if curr_approver else None,
        form_data=req.form_data,
        approval_steps=[
            ApprovalStepOut(
                id=s.id,
                revision_no=s.revision_no,
                step_order=s.step_order,
                step_name=s.step_name,
                status=s.status,
                comment=s.comment,
                acted_at=s.acted_at,
                assigned_approver=employee_to_brief(s.assigned_approver),
            )
            for s in sorted(req.approval_steps, key=lambda x: (x.revision_no, x.step_order))
        ],
        attachments=[AttachmentOut.model_validate(a) for a in req.attachments],
        audit_logs=[
            AuditLogOut(
                id=log.id,
                action=log.action,
                from_status=log.from_status,
                to_status=log.to_status,
                comment=log.comment,
                created_at=log.created_at,
                actor=employee_to_brief(log.actor),
            )
            for log in sorted(req.audit_logs, key=lambda x: x.created_at)
        ],
        can_approve=can_approve,
        can_edit=can_edit,
        can_cancel=can_cancel,
        created_at=req.created_at,
        updated_at=req.updated_at,
    )


@router.get("/dashboard/summary", response_model=DashboardSummaryOut)
def get_dashboard_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    emp_id = current_user.employee.id

    status_rows = db.execute(
        select(Request.status, func.count(Request.id))
        .where(
            Request.requester_id == emp_id,
            Request.status.in_(("IN_REVIEW", "RETURNED", "APPROVED", "REJECTED")),
        )
        .group_by(Request.status)
    ).all()
    counts_by_status = {row[0]: int(row[1]) for row in status_rows}

    pending_my_approval = (
        db.scalar(
            select(func.count(func.distinct(Request.id)))
            .join(
                RequestApprovalStep,
                and_(
                    RequestApprovalStep.request_id == Request.id,
                    RequestApprovalStep.revision_no == Request.revision_no,
                    RequestApprovalStep.step_order == Request.current_step_order,
                ),
            )
            .where(
                Request.status == "IN_REVIEW",
                Request.current_step_order.is_not(None),
                RequestApprovalStep.status == "PENDING",
                RequestApprovalStep.assigned_approver_id == emp_id,
            )
        )
        or 0
    )

    return DashboardSummaryOut(
        pending_my_approval=int(pending_my_approval),
        my_in_review=counts_by_status.get("IN_REVIEW", 0),
        my_returned=counts_by_status.get("RETURNED", 0),
        my_approved=counts_by_status.get("APPROVED", 0),
        my_rejected=counts_by_status.get("REJECTED", 0),
    )


@router.post("/requests/preview-workflow", response_model=WorkflowPreviewResponse)
def preview_workflow(
    payload: WorkflowPreviewRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    template, resolved = wf_service.resolve_workflow_steps(
        db=db,
        document_type_id=payload.document_type_id,
        requester=current_user.employee,
        form_data=payload.form_data,
    )
    return WorkflowPreviewResponse(
        template_id=template.id,
        template_name=template.name,
        steps=[
            WorkflowPreviewStep(
                step_order=item["step_order"],
                step_name=item["step_name"],
                approver_type=item["approver_type"],
                approver=employee_to_brief(item["approver"]),
            )
            for item in resolved
        ],
    )


@router.get("/requests", response_model=list[RequestSummaryOut])
def list_requests(
    scope: str = Query(default="all", pattern="^(all|mine|pending_approval)$"),
    status_filter: str | None = Query(default=None, alias="status"),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    emp = current_user.employee
    emp_id = emp.id
    is_admin = user_has_any_role(current_user, {"SYSTEM_ADMIN", "WORKFLOW_ADMIN"})
    is_manager = user_has_any_role(current_user, {"MANAGER"})

    stmt = select(Request).options(
        joinedload(Request.document_type),
        joinedload(Request.requester).joinedload(Employee.department),
        selectinload(Request.approval_steps)
        .joinedload(RequestApprovalStep.assigned_approver)
        .joinedload(Employee.department),
    )

    # Push authorization filter down to SQL
    if not is_admin:
        auth_conditions = [
            Request.requester_id == emp_id,
            exists(
                select(1).where(
                    RequestApprovalStep.request_id == Request.id,
                    RequestApprovalStep.assigned_approver_id == emp_id,
                )
            ),
        ]
        if is_manager:
            auth_conditions.append(Request.requester.has(Employee.department_id == emp.department_id))
        stmt = stmt.where(or_(*auth_conditions))

    if status_filter:
        stmt = stmt.where(Request.status == status_filter)

    if scope == "mine":
        stmt = stmt.where(Request.requester_id == emp_id)
    elif scope == "pending_approval":
        stmt = stmt.where(
            Request.status == "IN_REVIEW",
            Request.current_step_order.is_not(None),
            exists(
                select(1).where(
                    RequestApprovalStep.request_id == Request.id,
                    RequestApprovalStep.revision_no == Request.revision_no,
                    RequestApprovalStep.step_order == Request.current_step_order,
                    RequestApprovalStep.status == "PENDING",
                    RequestApprovalStep.assigned_approver_id == emp_id,
                )
            ),
        )

    requests = (
        db.scalars(stmt.order_by(Request.updated_at.desc()).offset(offset).limit(limit))
        .unique()
        .all()
    )
    return [_to_summary(req) for req in requests]


@router.post("/requests", response_model=RequestDetailOut, status_code=201)
def create_request(
    payload: RequestCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    req = wf_service.create_request(
        db=db,
        requester=current_user.employee,
        document_type_id=payload.document_type_id,
        title=payload.title,
        priority=payload.priority,
        form_data=payload.form_data,
        submit_immediately=payload.submit_immediately,
        background_tasks=background_tasks,
    )
    return _to_detail(_load_request_full(db, req.id), current_user)


@router.get("/requests/{request_id}", response_model=RequestDetailOut)
def get_request_detail(
    request_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    req = _load_request_full(db, request_id)
    if not _can_view_request(current_user, req):
        raise HTTPException(status_code=403, detail="You are not authorized to view this request")
    return _to_detail(req, current_user)


@router.put("/requests/{request_id}", response_model=RequestDetailOut)
def update_request(
    request_id: str,
    payload: RequestUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    req = _load_request_full(db, request_id)
    if req.requester_id != current_user.employee.id:
        raise HTTPException(status_code=403, detail="Only the requester can edit this request")
    if req.status not in ("DRAFT", "RETURNED"):
        raise HTTPException(status_code=400, detail="Only DRAFT or RETURNED requests can be edited")

    req.title = payload.title
    req.priority = payload.priority
    req.form_data = payload.form_data
    req.version_lock += 1
    db.add(
        RequestAuditLog(
            request_id=req.id,
            actor_id=current_user.employee.id,
            action="UPDATED",
            from_status=req.status,
            to_status=req.status,
            comment="แก้ไขรายละเอียดคำร้อง",
        )
    )
    db.commit()
    return _to_detail(_load_request_full(db, req.id), current_user)


@router.post("/requests/{request_id}/submit", response_model=RequestDetailOut)
def submit_request(
    request_id: str,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    req = _load_request_full(db, request_id)
    wf_service.submit_request(db, req, current_user.employee, background_tasks)
    return _to_detail(_load_request_full(db, req.id), current_user)


@router.post("/requests/{request_id}/approve", response_model=RequestDetailOut)
def approve_request(
    request_id: str,
    payload: ApprovalActionRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    req = _load_request_full(db, request_id)
    wf_service.approve_request(
        db=db,
        req=req,
        actor=current_user.employee,
        comment=payload.comment,
        version_lock=payload.version_lock,
        background_tasks=background_tasks,
    )
    return _to_detail(_load_request_full(db, req.id), current_user)


@router.post("/requests/{request_id}/reject", response_model=RequestDetailOut)
def reject_request(
    request_id: str,
    payload: ApprovalActionRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    req = _load_request_full(db, request_id)
    wf_service.reject_request(
        db=db,
        req=req,
        actor=current_user.employee,
        comment=payload.comment,
        version_lock=payload.version_lock,
        background_tasks=background_tasks,
    )
    return _to_detail(_load_request_full(db, req.id), current_user)


@router.post("/requests/{request_id}/return", response_model=RequestDetailOut)
def return_request(
    request_id: str,
    payload: ApprovalActionRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    req = _load_request_full(db, request_id)
    wf_service.return_request(
        db=db,
        req=req,
        actor=current_user.employee,
        comment=payload.comment,
        version_lock=payload.version_lock,
        background_tasks=background_tasks,
    )
    return _to_detail(_load_request_full(db, req.id), current_user)


@router.post("/requests/{request_id}/cancel", response_model=RequestDetailOut)
def cancel_request(
    request_id: str,
    payload: ApprovalActionRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    req = _load_request_full(db, request_id)
    wf_service.cancel_request(
        db=db,
        req=req,
        actor=current_user.employee,
        comment=payload.comment,
        background_tasks=background_tasks,
    )
    return _to_detail(_load_request_full(db, req.id), current_user)


@router.post("/requests/{request_id}/attachments", response_model=AttachmentOut, status_code=201)
async def upload_attachment(
    request_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    req = _load_request_full(db, request_id)
    if req.requester_id != current_user.employee.id:
        raise HTTPException(status_code=403, detail="Only the requester can upload attachments")
    if req.status not in ("DRAFT", "RETURNED"):
        raise HTTPException(status_code=400, detail="Attachments can only be uploaded in DRAFT or RETURNED status")

    original_name = Path(file.filename or "attachment").name
    ext = Path(original_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"File type '{ext}' is not allowed")

    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    stored_name = f"{uuid.uuid4()}{ext}"
    full_path = os.path.join(settings.UPLOAD_DIR, stored_name)

    total_bytes = 0
    try:
        with open(full_path, "wb") as f:
            while True:
                chunk = await file.read(UPLOAD_CHUNK_SIZE)
                if not chunk:
                    break
                total_bytes += len(chunk)
                if total_bytes > MAX_UPLOAD_BYTES:
                    raise HTTPException(status_code=400, detail="File exceeds 10MB limit")
                f.write(chunk)
        if total_bytes == 0:
            raise HTTPException(status_code=400, detail="Uploaded file is empty")
    except Exception:
        if os.path.exists(full_path):
            os.remove(full_path)
        raise
    finally:
        await file.close()

    attachment = RequestAttachment(
        request_id=req.id,
        file_name=original_name,
        mime_type=file.content_type or "application/octet-stream",
        storage_path=stored_name,
        uploaded_by=current_user.employee.id,
    )
    db.add(attachment)
    db.commit()
    db.refresh(attachment)
    return AttachmentOut.model_validate(attachment)


@router.get("/attachments/{attachment_id}")
def download_attachment(
    attachment_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    attachment = db.get(RequestAttachment, attachment_id)
    if not attachment:
        raise HTTPException(status_code=404, detail="Attachment not found")
    req = _load_request_full(db, attachment.request_id)
    if not _can_view_request(current_user, req):
        raise HTTPException(status_code=403, detail="Not authorized to download this attachment")

    full_path = os.path.join(settings.UPLOAD_DIR, attachment.storage_path)
    if not os.path.exists(full_path):
        raise HTTPException(status_code=404, detail="File not found on storage")

    return FileResponse(path=full_path, filename=attachment.file_name, media_type=attachment.mime_type)
