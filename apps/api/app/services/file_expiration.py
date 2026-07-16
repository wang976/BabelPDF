from __future__ import annotations

import logging
from datetime import datetime
from datetime import timedelta
from pathlib import Path

from sqlalchemy.orm import Session

from app.config import settings
from app.models import JobStatus
from app.models import TranslationJob
from app.models import UploadAsset
from app.models import utcnow
from app.services.job_events import append_job_event
from app.services.storage import delete_path_if_exists


logger = logging.getLogger(__name__)

ACTIVE_JOB_STATUSES = {JobStatus.running.value}
EXPIRABLE_JOB_STATUSES = {
    JobStatus.uploaded.value,
    JobStatus.queued.value,
    JobStatus.completed.value,
    JobStatus.failed.value,
}


def expiration_cutoff(now: datetime | None = None) -> datetime:
    retention_days = max(1, settings.file_retention_days)
    return (now or utcnow()) - timedelta(days=retention_days)


def is_file_expired(created_at: datetime, now: datetime | None = None) -> bool:
    return created_at < expiration_cutoff(now)


def delete_job_files(job: TranslationJob) -> bool:
    paths = {
        Path(path_value)
        for path_value in (job.mono_pdf_path, job.dual_pdf_path, job.translated_pdf_path)
        if path_value
    }
    paths.add(settings.result_root / job.id)
    paths.add(settings.workdir_root / job.id)

    all_deleted = True
    for path in paths:
        try:
            all_deleted = delete_path_if_exists(path) and all_deleted
        except OSError:
            all_deleted = False
            logger.exception("Failed to delete stored file for job %s: %s", job.id, path)
    return all_deleted


def expire_stored_files(
    db: Session,
    *,
    now: datetime | None = None,
    user_id: str | None = None,
) -> dict[str, int]:
    cutoff = expiration_cutoff(now)
    job_query = db.query(TranslationJob).filter(
        TranslationJob.created_at < cutoff,
        TranslationJob.status.in_(EXPIRABLE_JOB_STATUSES),
    )
    if user_id:
        job_query = job_query.filter(TranslationJob.user_id == user_id)

    expired_jobs = 0
    for job in job_query.with_for_update(skip_locked=True).all():
        if not delete_job_files(job):
            continue
        job.mono_pdf_path = None
        job.dual_pdf_path = None
        job.translated_pdf_path = None
        job.status = JobStatus.expired.value
        job.current_stage = "文件已过期"
        job.current_message = "文件已按保留规则从服务器删除"
        append_job_event(
            db,
            job,
            event_type="expired",
            status=job.status,
            stage=job.current_stage,
            message=job.current_message,
            stage_progress=job.progress_percent,
            overall_progress=job.progress_percent,
            payload={"retention_days": settings.file_retention_days},
        )
        expired_jobs += 1

    upload_query = db.query(UploadAsset).filter(
        UploadAsset.created_at < cutoff,
        UploadAsset.stored_path != "",
    )
    if user_id:
        upload_query = upload_query.filter(UploadAsset.user_id == user_id)

    deleted_source_files = 0
    for upload in upload_query.with_for_update(skip_locked=True).all():
        has_active_job = (
            db.query(TranslationJob.id)
            .filter(
                TranslationJob.upload_id == upload.id,
                TranslationJob.status.in_(ACTIVE_JOB_STATUSES),
            )
            .first()
            is not None
        )
        if has_active_job:
            continue
        source_path = Path(upload.stored_path)
        existed = source_path.exists()
        try:
            deleted = delete_path_if_exists(source_path)
        except OSError:
            logger.exception("Failed to delete stored upload %s: %s", upload.id, source_path)
            continue
        if deleted:
            upload.stored_path = ""
            if existed:
                deleted_source_files += 1

    db.commit()
    return {
        "expired_jobs": expired_jobs,
        "deleted_source_files": deleted_source_files,
    }
