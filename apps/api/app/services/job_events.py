from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import JobStatus
from app.models import TranslationJob
from app.models import TranslationJobEvent


def append_job_event(
    db: Session,
    job: TranslationJob,
    *,
    event_type: str,
    status: str,
    stage: str | None,
    message: str | None,
    stage_progress: float | None,
    overall_progress: float | None,
    payload: dict | None = None,
) -> TranslationJobEvent:
    event = TranslationJobEvent(
        job_id=job.id,
        event_type=event_type,
        status=status,
        stage=stage,
        message=message,
        stage_progress=stage_progress,
        overall_progress=overall_progress,
        payload=payload or {},
    )
    db.add(event)
    db.flush()
    return event


def serialize_event(event: TranslationJobEvent) -> dict:
    return {
        "id": event.id,
        "event_type": event.event_type,
        "status": event.status,
        "stage": event.stage,
        "message": event.message,
        "stage_progress": event.stage_progress,
        "overall_progress": event.overall_progress,
        "payload": event.payload,
        "created_at": event.created_at.isoformat(),
    }


def list_events_after(db: Session, job_id: str, last_id: int) -> list[TranslationJobEvent]:
    stmt = (
        select(TranslationJobEvent)
        .where(TranslationJobEvent.job_id == job_id, TranslationJobEvent.id > last_id)
        .order_by(TranslationJobEvent.id.asc())
    )
    return list(db.scalars(stmt))
