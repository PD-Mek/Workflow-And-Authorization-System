from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.security import decode_access_token
from app.models import Employee, User, UserRole
from app.schemas.schemas import EmployeeBrief, UserProfile

bearer_scheme = HTTPBearer(auto_error=False)


def employee_to_brief(emp: Employee) -> EmployeeBrief:
    return EmployeeBrief(
        id=emp.id,
        emp_code=emp.emp_code,
        full_name=emp.full_name,
        email=emp.email,
        position_title=emp.position_title,
        department_id=emp.department_id,
        department_name=emp.department.name if emp.department else None,
        manager_id=emp.manager_id,
    )


def user_to_profile(user: User) -> UserProfile:
    role_codes = [ur.role.code for ur in user.user_roles if ur.role]
    return UserProfile(
        id=user.id,
        username=user.username,
        roles=role_codes,
        employee=employee_to_brief(user.employee),
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")

    try:
        payload = decode_access_token(credentials.credentials)
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token") from exc

    user = db.scalar(
        select(User)
        .options(
            joinedload(User.employee).joinedload(Employee.department),
            joinedload(User.user_roles).joinedload(UserRole.role),
        )
        .where(User.id == user_id, User.is_active.is_(True))
    )
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive")
    return user


def user_has_any_role(user: User, allowed_roles: set[str]) -> bool:
    return any(ur.role.code in allowed_roles for ur in user.user_roles if ur.role)
