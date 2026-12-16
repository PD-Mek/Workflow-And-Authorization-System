from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class LoginRequest(BaseModel):
    username: str
    password: str


class EmployeeBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    emp_code: str
    full_name: str
    email: str
    position_title: str
    department_id: str
    department_name: str | None = None
    manager_id: str | None = None


class UserProfile(BaseModel):
    id: str
    username: str
    roles: list[str]
    employee: EmployeeBrief


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserProfile


class DemoUserItem(BaseModel):
    username: str
    full_name: str
    position_title: str
    department_name: str
    email: str
    roles: list[str]


class DepartmentNode(BaseModel):
    id: str
    code: str
    name: str
    parent_department_id: str | None
    head_employee: EmployeeBrief | None = None
    employees: list[EmployeeBrief] = []
    children: list["DepartmentNode"] = []


class DocumentTypeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    code: str
    name: str
    description: str
    form_schema: dict[str, Any]
    is_active: bool


class WorkflowPreviewRequest(BaseModel):
    document_type_id: str
    form_data: dict[str, Any] = Field(default_factory=dict)


class WorkflowPreviewStep(BaseModel):
    step_order: int
    step_name: str
    approver_type: str
    approver: EmployeeBrief


class WorkflowPreviewResponse(BaseModel):
    template_id: str
    template_name: str
    steps: list[WorkflowPreviewStep]


class RequestCreate(BaseModel):
    document_type_id: str
    title: str = Field(..., min_length=3, max_length=200)
    priority: str = Field(default="NORMAL", pattern="^(LOW|NORMAL|HIGH|URGENT)$")
    form_data: dict[str, Any] = Field(default_factory=dict)
    submit_immediately: bool = False


class RequestUpdate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    priority: str = Field(default="NORMAL", pattern="^(LOW|NORMAL|HIGH|URGENT)$")
    form_data: dict[str, Any] = Field(default_factory=dict)


class ApprovalActionRequest(BaseModel):
    comment: str | None = None
    version_lock: int | None = None


class ApprovalStepOut(BaseModel):
    id: str
    revision_no: int
    step_order: int
    step_name: str
    status: str
    comment: str | None
    acted_at: datetime | None
    assigned_approver: EmployeeBrief


class AttachmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    file_name: str
    mime_type: str
    uploaded_by: str
    uploaded_at: datetime


class AuditLogOut(BaseModel):
    id: str
    action: str
    from_status: str | None
    to_status: str
    comment: str | None
    created_at: datetime
    actor: EmployeeBrief


class RequestSummaryOut(BaseModel):
    id: str
    request_no: str
    title: str
    priority: str
    status: str
    revision_no: int
    current_step_order: int | None
    version_lock: int
    document_type_code: str
    document_type_name: str
    requester: EmployeeBrief
    current_approver: EmployeeBrief | None = None
    created_at: datetime
    updated_at: datetime


class RequestDetailOut(RequestSummaryOut):
    document_type_id: str
    form_data: dict[str, Any]
    approval_steps: list[ApprovalStepOut]
    attachments: list[AttachmentOut]
    audit_logs: list[AuditLogOut]
    can_approve: bool = False
    can_edit: bool = False
    can_cancel: bool = False


class DashboardSummaryOut(BaseModel):
    pending_my_approval: int
    my_in_review: int
    my_returned: int
    my_approved: int
    my_rejected: int


class NotificationLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    request_id: str
    event_type: str
    recipient_email: str
    recipient_role: str
    subject: str
    status: str
    error_message: str | None
    retry_count: int
    sent_at: datetime
