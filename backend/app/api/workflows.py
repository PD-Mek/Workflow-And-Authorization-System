from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import DocumentType, User
from app.schemas.schemas import DocumentTypeOut

router = APIRouter(prefix="/api", tags=["Document Types & Workflows"])


@router.get("/document-types", response_model=list[DocumentTypeOut])
def list_document_types(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return db.scalars(
        select(DocumentType).where(DocumentType.is_active.is_(True)).order_by(DocumentType.code)
    ).all()
