from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models import (
    Department,
    DocumentType,
    Employee,
    Role,
    User,
    UserRole,
    WorkflowTemplate,
    WorkflowTemplateStep,
)


def seed_mock_data(db: Session) -> None:
    """Idempotently seed mock organization chart, employees, users, document types, and workflows."""
    existing_role = db.scalar(select(Role).limit(1))
    if existing_role:
        return

    # 1. Roles
    roles_data = [
        ("EMPLOYEE", "Employee"),
        ("MANAGER", "Department Manager"),
        ("WORKFLOW_ADMIN", "Workflow Administrator"),
        ("SYSTEM_ADMIN", "System Administrator"),
    ]
    roles: dict[str, Role] = {}
    for code, name in roles_data:
        r = Role(code=code, name=name)
        db.add(r)
        roles[code] = r
    db.flush()

    # 2. Departments (Org Chart Tree)
    dept_exec = Department(code="EXEC", name="Executive Office")
    db.add(dept_exec)
    db.flush()

    dept_ops = Department(code="OPS", name="Operations Department", parent_department_id=dept_exec.id)
    dept_it = Department(code="IT", name="Information Technology Department", parent_department_id=dept_exec.id)
    dept_fin = Department(code="FIN", name="Finance & Accounting Department", parent_department_id=dept_exec.id)
    dept_hr = Department(code="HR", name="Human Resources Department", parent_department_id=dept_exec.id)
    db.add_all([dept_ops, dept_it, dept_fin, dept_hr])
    db.flush()

    # 3. Employees (Mock Org Chart)
    emp_somchai = Employee(
        emp_code="EMP001",
        full_name="สมชาย บริหาร",
        email="somchai.md@demo-enterprise.local",
        position_title="Managing Director",
        department_id=dept_exec.id,
    )
    db.add(emp_somchai)
    db.flush()

    emp_wichai = Employee(
        emp_code="EMP002",
        full_name="วิชัย มั่นคง",
        email="wichai.ops@demo-enterprise.local",
        position_title="Operations Manager",
        department_id=dept_ops.id,
        manager_id=emp_somchai.id,
    )
    emp_thana = Employee(
        emp_code="EMP003",
        full_name="ธนา เทคโนโลยี",
        email="thana.it@demo-enterprise.local",
        position_title="IT Manager",
        department_id=dept_it.id,
        manager_id=emp_somchai.id,
    )
    emp_malee = Employee(
        emp_code="EMP004",
        full_name="มาลี การเงิน",
        email="malee.fin@demo-enterprise.local",
        position_title="Finance Manager",
        department_id=dept_fin.id,
        manager_id=emp_somchai.id,
    )
    emp_pim = Employee(
        emp_code="EMP005",
        full_name="พิมพ์ บุคคล",
        email="pim.hr@demo-enterprise.local",
        position_title="HR Manager",
        department_id=dept_hr.id,
        manager_id=emp_somchai.id,
    )
    db.add_all([emp_wichai, emp_thana, emp_malee, emp_pim])
    db.flush()

    # Assign department heads
    dept_exec.head_employee_id = emp_somchai.id
    dept_ops.head_employee_id = emp_wichai.id
    dept_it.head_employee_id = emp_thana.id
    dept_fin.head_employee_id = emp_malee.id
    dept_hr.head_employee_id = emp_pim.id

    emp_suda = Employee(
        emp_code="EMP006",
        full_name="สุดา ใจดี",
        email="suda.ops@demo-enterprise.local",
        position_title="Operations Supervisor",
        department_id=dept_ops.id,
        manager_id=emp_wichai.id,
    )
    emp_panithan = Employee(
        emp_code="EMP007",
        full_name="ปณิธาน ศรีสุข",
        email="panithan.it@demo-enterprise.local",
        position_title="SAP Specialist",
        department_id=dept_it.id,
        manager_id=emp_thana.id,
    )
    emp_non = Employee(
        emp_code="EMP008",
        full_name="นนท์ ระบบ",
        email="non.it@demo-enterprise.local",
        position_title="IT Support Engineer",
        department_id=dept_it.id,
        manager_id=emp_thana.id,
    )
    emp_aom = Employee(
        emp_code="EMP009",
        full_name="อ้อม บัญชี",
        email="aom.fin@demo-enterprise.local",
        position_title="Finance Officer",
        department_id=dept_fin.id,
        manager_id=emp_malee.id,
    )
    emp_ton = Employee(
        emp_code="EMP010",
        full_name="ต้น สรรหา",
        email="ton.hr@demo-enterprise.local",
        position_title="HR Officer",
        department_id=dept_hr.id,
        manager_id=emp_pim.id,
    )
    db.add_all([emp_suda, emp_panithan, emp_non, emp_aom, emp_ton])
    db.flush()

    emp_karn = Employee(
        emp_code="EMP011",
        full_name="กานต์ วงศ์สุวรรณ",
        email="karn.ops@demo-enterprise.local",
        position_title="Operations Staff",
        department_id=dept_ops.id,
        manager_id=emp_suda.id,
    )
    emp_ploy = Employee(
        emp_code="EMP012",
        full_name="พลอย ปฏิบัติการ",
        email="ploy.ops@demo-enterprise.local",
        position_title="Operations Staff",
        department_id=dept_ops.id,
        manager_id=emp_suda.id,
    )
    db.add_all([emp_karn, emp_ploy])
    db.flush()

    # 4. Users & Roles (default password: password123)
    default_pw_hash = hash_password("password123")
    user_specs = [
        (emp_somchai, "somchai.md", ["EMPLOYEE", "MANAGER"]),
        (emp_wichai, "wichai.ops", ["EMPLOYEE", "MANAGER"]),
        (emp_thana, "thana.it", ["EMPLOYEE", "MANAGER", "SYSTEM_ADMIN"]),
        (emp_malee, "malee.fin", ["EMPLOYEE", "MANAGER"]),
        (emp_pim, "pim.hr", ["EMPLOYEE", "MANAGER"]),
        (emp_suda, "suda.ops", ["EMPLOYEE", "MANAGER"]),
        (emp_panithan, "panithan.it", ["EMPLOYEE", "WORKFLOW_ADMIN", "SYSTEM_ADMIN"]),
        (emp_non, "non.it", ["EMPLOYEE"]),
        (emp_aom, "aom.fin", ["EMPLOYEE"]),
        (emp_ton, "ton.hr", ["EMPLOYEE"]),
        (emp_karn, "karn.ops", ["EMPLOYEE"]),
        (emp_ploy, "ploy.ops", ["EMPLOYEE"]),
    ]
    for emp, username, role_codes in user_specs:
        u = User(employee_id=emp.id, username=username, password_hash=default_pw_hash)
        db.add(u)
        db.flush()
        for rc in role_codes:
            db.add(UserRole(user_id=u.id, role_id=roles[rc].id))

    # 5. Document Types (3 Standard Forms for Phase 1; form_schema ready for Phase 2)
    doc_leave = DocumentType(
        code="LEAVE_OT",
        name="คำร้องขอลาหยุด / ขอทำงานล่วงเวลา (Leave / OT)",
        description="คำร้องอนุมัติภายในแผนกเดียวกัน ผ่านหัวหน้างานและผู้จัดการแผนก",
        form_schema={
            "fields": ["request_subtype", "start_date", "end_date", "hours_or_days", "reason"]
        },
    )
    doc_sap = DocumentType(
        code="SAP_AUTH",
        name="คำร้องขอสิทธิ์เข้าใช้งานระบบ SAP (SAP Authorization)",
        description="คำร้องข้ามแผนก ผ่านหัวหน้าแผนกผู้ขอ → ผู้จัดการแผนก IT → SAP Specialist",
        form_schema={
            "fields": ["sap_system", "sap_user_id", "requested_roles", "effective_date", "justification"]
        },
    )
    doc_pr = DocumentType(
        code="PURCHASE_REQ",
        name="ใบขออนุมัติจัดซื้อ (Purchase Requisition)",
        description="คำร้องข้ามแผนกตามเงื่อนไขวงเงิน (≤ 50,000 ผ่าน Finance Head, > 50,000 เพิ่มขั้น MD)",
        form_schema={
            "fields": ["vendor_name", "cost_center", "item_summary", "total_amount", "justification"]
        },
    )
    db.add_all([doc_leave, doc_sap, doc_pr])
    db.flush()

    # 6. Workflow Templates & Steps
    wf_leave = WorkflowTemplate(
        document_type_id=doc_leave.id,
        version=1,
        name="Intra-Department Leave/OT Approval v1",
    )
    db.add(wf_leave)
    db.flush()
    db.add_all(
        [
            WorkflowTemplateStep(
                template_id=wf_leave.id,
                step_order=1,
                step_name="หัวหน้างานโดยตรง (Line Manager)",
                approver_type="LINE_MANAGER",
            ),
            WorkflowTemplateStep(
                template_id=wf_leave.id,
                step_order=2,
                step_name="ผู้จัดการแผนก (Department Head)",
                approver_type="REQUESTER_DEPT_HEAD",
            ),
        ]
    )

    wf_sap = WorkflowTemplate(
        document_type_id=doc_sap.id,
        version=1,
        name="Cross-Department SAP Authorization v1",
    )
    db.add(wf_sap)
    db.flush()
    db.add_all(
        [
            WorkflowTemplateStep(
                template_id=wf_sap.id,
                step_order=1,
                step_name="หัวหน้างานโดยตรง (Line Manager)",
                approver_type="LINE_MANAGER",
            ),
            WorkflowTemplateStep(
                template_id=wf_sap.id,
                step_order=2,
                step_name="ผู้จัดการแผนกผู้ร้องขอ (Requester Dept Head)",
                approver_type="REQUESTER_DEPT_HEAD",
            ),
            WorkflowTemplateStep(
                template_id=wf_sap.id,
                step_order=3,
                step_name="ผู้จัดการแผนก IT (IT Department Head)",
                approver_type="DEPARTMENT_HEAD",
                target_department_id=dept_it.id,
            ),
            WorkflowTemplateStep(
                template_id=wf_sap.id,
                step_order=4,
                step_name="SAP Specialist (ผู้ดำเนินการกำหนดสิทธิ์)",
                approver_type="SPECIFIC_USER",
                target_employee_id=emp_panithan.id,
            ),
        ]
    )

    wf_pr = WorkflowTemplate(
        document_type_id=doc_pr.id,
        version=1,
        name="Conditional Purchase Requisition Approval v1",
    )
    db.add(wf_pr)
    db.flush()
    db.add_all(
        [
            WorkflowTemplateStep(
                template_id=wf_pr.id,
                step_order=1,
                step_name="หัวหน้างานโดยตรง (Line Manager)",
                approver_type="LINE_MANAGER",
            ),
            WorkflowTemplateStep(
                template_id=wf_pr.id,
                step_order=2,
                step_name="ผู้จัดการแผนกการเงิน (Finance Head)",
                approver_type="DEPARTMENT_HEAD",
                target_department_id=dept_fin.id,
            ),
            WorkflowTemplateStep(
                template_id=wf_pr.id,
                step_order=3,
                step_name="กรรมการผู้จัดการ (MD Approval > 50,000 THB)",
                approver_type="DEPARTMENT_HEAD",
                target_department_id=dept_exec.id,
                condition_rule={"field": "total_amount", "operator": "gt", "value": 50000},
            ),
        ]
    )

    db.commit()
