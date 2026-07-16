from __future__ import annotations

from pathlib import Path

import pymupdf
from fastapi import APIRouter
from fastapi import Depends
from fastapi import File
from fastapi import HTTPException
from fastapi import UploadFile
from fastapi import status
from sqlalchemy.orm import Session

from app.config import settings
from app.deps import get_current_user
from app.deps import get_db
from app.models import UploadAsset
from app.models import User
from app.schemas import UploadResponse
from app.services.file_expiration import expire_stored_files
from app.services.file_expiration import is_file_expired
from app.services.storage import save_upload_file


router = APIRouter(prefix="/uploads", tags=["uploads"])


@router.post("", response_model=UploadResponse, status_code=status.HTTP_201_CREATED)
def upload_pdf(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> UploadAsset:
    if not file.filename or Path(file.filename).suffix.lower() != ".pdf":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="仅支持 PDF 文件")
    data = file.file.read()
    if len(data) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="文件过大")
    file.file.seek(0)
    stored_path = save_upload_file(user.id, file)
    document = pymupdf.open(stream=data, filetype="pdf")
    upload = UploadAsset(
        user_id=user.id,
        original_name=file.filename,
        stored_path=str(stored_path),
        file_size=len(data),
        page_count=document.page_count,
    )
    db.add(upload)
    db.commit()
    db.refresh(upload)
    return upload


@router.get("/{upload_id}", response_model=UploadResponse)
def get_upload(
    upload_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> UploadAsset:
    expire_stored_files(db, user_id=user.id)
    upload = (
        db.query(UploadAsset)
        .filter(UploadAsset.id == upload_id, UploadAsset.user_id == user.id)
        .first()
    )
    if not upload:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="上传文件不存在")
    if is_file_expired(upload.created_at) or not upload.stored_path or not Path(upload.stored_path).is_file():
        raise HTTPException(status_code=status.HTTP_410_GONE, detail="上传文件已过期，请重新上传")
    return upload
