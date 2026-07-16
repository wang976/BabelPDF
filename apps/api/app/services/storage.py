from __future__ import annotations

import shutil
import uuid
from pathlib import Path

from fastapi import UploadFile

from app.config import settings


def ensure_storage_dirs() -> None:
    settings.upload_root.mkdir(parents=True, exist_ok=True)
    settings.result_root.mkdir(parents=True, exist_ok=True)
    settings.workdir_root.mkdir(parents=True, exist_ok=True)


def build_upload_path(user_id: str, filename: str) -> Path:
    suffix = Path(filename).suffix or ".pdf"
    return settings.upload_root / user_id / f"{uuid.uuid4()}{suffix}"


def save_upload_file(user_id: str, upload: UploadFile) -> Path:
    target = build_upload_path(user_id, upload.filename or "document.pdf")
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("wb") as buffer:
        shutil.copyfileobj(upload.file, buffer)
    return target


def build_job_result_dir(job_id: str) -> Path:
    path = settings.result_root / job_id
    path.mkdir(parents=True, exist_ok=True)
    return path


def build_job_workdir(job_id: str) -> Path:
    path = settings.workdir_root / job_id
    path.mkdir(parents=True, exist_ok=True)
    return path


def delete_path_if_exists(path_value: str | Path | None) -> bool:
    if not path_value:
        return True
    path = Path(path_value)
    try:
        if path.is_dir():
            shutil.rmtree(path)
        elif path.exists():
            path.unlink(missing_ok=True)
    except FileNotFoundError:
        return True
    return not path.exists()
