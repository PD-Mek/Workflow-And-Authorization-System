from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import employee_to_brief, get_current_user
from app.core.database import get_db
from app.models import Department, Employee, User
from app.schemas.schemas import DepartmentNode, EmployeeBrief

router = APIRouter(prefix="/api", tags=["Organization & Employees"])


@router.get("/org-chart", response_model=list[DepartmentNode])
def get_org_chart(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    departments = db.scalars(select(Department).order_by(Department.code)).all()
    employees = db.scalars(
        select(Employee)
        .options(joinedload(Employee.department))
        .where(Employee.is_active.is_(True))
        .order_by(Employee.emp_code)
    ).all()

    emp_by_id = {e.id: e for e in employees}
    emp_by_dept: dict[str, list[EmployeeBrief]] = {}
    for e in employees:
        emp_by_dept.setdefault(e.department_id, []).append(employee_to_brief(e))

    nodes: dict[str, DepartmentNode] = {}
    for d in departments:
        head_emp = emp_by_id.get(d.head_employee_id) if d.head_employee_id else None
        nodes[d.id] = DepartmentNode(
            id=d.id,
            code=d.code,
            name=d.name,
            parent_department_id=d.parent_department_id,
            head_employee=employee_to_brief(head_emp) if head_emp else None,
            employees=emp_by_dept.get(d.id, []),
            children=[],
        )

    roots: list[DepartmentNode] = []
    for d in departments:
        node = nodes[d.id]
        if d.parent_department_id and d.parent_department_id in nodes:
            nodes[d.parent_department_id].children.append(node)
        else:
            roots.append(node)

    return roots


@router.get("/employees", response_model=list[EmployeeBrief])
def list_employees(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    employees = db.scalars(
        select(Employee)
        .options(joinedload(Employee.department))
        .where(Employee.is_active.is_(True))
        .order_by(Employee.emp_code)
    ).all()
    return [employee_to_brief(e) for e in employees]
