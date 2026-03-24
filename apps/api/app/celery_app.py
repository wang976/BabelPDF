from __future__ import annotations

from celery import Celery
from sqlalchemy.orm import joinedload

from app.config import settings
from app.database import SessionLocal
from app.models import JobStatus
from app.models import ProviderCredential
from app.models import TranslationJob
from app.models import utcnow
from app.services.babeldoc_runner import run_job_sync
from app.services.job_events import append_job_event


celery_app = Celery("babeldoc_web", broker=settings.redis_url, backend=settings.redis_url)
celery_app.conf.task_track_started = True
celery_app.conf.task_ignore_result = False


@celery_app.task(name="translate_job")
def translate_job(job_id: str) -> None:
    db = SessionLocal()
    try:
        job = (
            db.query(TranslationJob)
            .options(joinedload(TranslationJob.upload), joinedload(TranslationJob.provider_credential))
            .filter(TranslationJob.id == job_id)
            .first()
        )
        if not job:
            return
        credential = job.provider_credential
        if credential is None:
            job.status = JobStatus.failed.value
            job.error_message = "服务商配置不存在"
            job.finished_at = utcnow()
            append_job_event(
                db,
                job,
                event_type="error",
                status=job.status,
                stage="任务失败",
                message=job.error_message,
                stage_progress=0,
                overall_progress=0,
            )
            db.commit()
            return
        run_job_sync(db, job, credential)
    finally:
        db.close()
