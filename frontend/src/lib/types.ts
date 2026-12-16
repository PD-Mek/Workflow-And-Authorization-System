export interface EmployeeBrief {
  id: string;
  emp_code: string;
  full_name: string;
  email: string;
  position_title: string;
  department_id: string;
  department_name?: string | null;
  manager_id?: string | null;
}

export interface UserProfile {
  id: string;
  username: string;
  roles: string[];
  employee: EmployeeBrief;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: UserProfile;
}

export interface DemoUserItem {
  username: string;
  full_name: string;
  position_title: string;
  department_name: string;
  email: string;
  roles: string[];
}

export interface DepartmentNode {
  id: string;
  code: string;
  name: string;
  parent_department_id: string | null;
  head_employee: EmployeeBrief | null;
  employees: EmployeeBrief[];
  children: DepartmentNode[];
}

export interface DocumentTypeOut {
  id: string;
  code: string;
  name: string;
  description: string;
  form_schema: Record<string, unknown>;
  is_active: boolean;
}

export interface WorkflowPreviewStep {
  step_order: number;
  step_name: string;
  approver_type: string;
  approver: EmployeeBrief;
}

export interface WorkflowPreviewResponse {
  template_id: string;
  template_name: string;
  steps: WorkflowPreviewStep[];
}

export interface ApprovalStepOut {
  id: string;
  revision_no: number;
  step_order: number;
  step_name: string;
  status: string;
  comment: string | null;
  acted_at: string | null;
  assigned_approver: EmployeeBrief;
}

export interface AttachmentOut {
  id: string;
  file_name: string;
  mime_type: string;
  uploaded_by: string;
  uploaded_at: string;
}

export interface AuditLogOut {
  id: string;
  action: string;
  from_status: string | null;
  to_status: string;
  comment: string | null;
  created_at: string;
  actor: EmployeeBrief;
}

export interface RequestSummaryOut {
  id: string;
  request_no: string;
  title: string;
  priority: string;
  status: string;
  revision_no: number;
  current_step_order: number | null;
  version_lock: number;
  document_type_code: string;
  document_type_name: string;
  requester: EmployeeBrief;
  current_approver: EmployeeBrief | null;
  created_at: string;
  updated_at: string;
}

export interface RequestDetailOut extends RequestSummaryOut {
  document_type_id: string;
  form_data: Record<string, unknown>;
  approval_steps: ApprovalStepOut[];
  attachments: AttachmentOut[];
  audit_logs: AuditLogOut[];
  can_approve: boolean;
  can_edit: boolean;
  can_cancel: boolean;
}

export interface DashboardSummaryOut {
  pending_my_approval: number;
  my_in_review: number;
  my_returned: number;
  my_approved: number;
  my_rejected: number;
}

export interface NotificationLogOut {
  id: string;
  request_id: string;
  event_type: string;
  recipient_email: string;
  recipient_role: string;
  subject: string;
  status: string;
  error_message: string | null;
  retry_count: number;
  sent_at: string;
}
