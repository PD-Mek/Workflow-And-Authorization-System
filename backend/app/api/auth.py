from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, user_to_profile
from app.core.database import get_db
from app.core.security import create_access_token, verify_password
from app.models import Employee, User, UserRole
from app.schemas.schemas import DemoUserItem, LoginRequest, TokenResponse, UserProfile

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(
        select(User)
        .options(
            joinedload(User.employee).joinedload(Employee.department),
            joinedload(User.user_roles).joinedload(UserRole.role),
        )
        .where(User.username == payload.username, User.is_active.is_(True))
    )
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")

    token = create_access_token(subject=user.id, extra={"username": user.username})
    return TokenResponse(access_token=token, user=user_to_profile(user))


@router.get("/me", response_model=UserProfile)
def me(current_user: User = Depends(get_current_user)):
    return user_to_profile(current_user)


@router.get("/demo-users", response_model=list[DemoUserItem])
def list_demo_users(db: Session = Depends(get_db)):
    """List mock users for quick role-switching during demo/testing."""
    users = db.scalars(
        select(User)
        .options(
            joinedload(User.employee).joinedload(Employee.department),
            joinedload(User.user_roles).joinedload(UserRole.role),
        )
        .where(User.is_active.is_(True))
    ).unique().all()

    result: list[DemoUserItem] = []
    for u in sorted(users, key=lambda x: x.employee.emp_code):
        result.append(
            DemoUserItem(
                username=u.username,
                full_name=u.employee.full_name,
                position_title=u.employee.position_title,
                department_name=u.employee.department.name if u.employee.department else "-",
                email=u.employee.email,
                roles=[ur.role.code for ur in u.user_roles if ur.role],
            )
        )
    return result
