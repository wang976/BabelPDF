from __future__ import annotations

import asyncio
import io
import json
import threading
import zipfile
from pathlib import Path

from fastapi import APIRouter
from fastapi import Depends
from fastapi import HTTPException
from fastapi import Query
from fastapi import status
from fastapi.responses import FileResponse
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy.orm import joinedload

from app.config import settings
from app.deps import get_current_user
from app.deps import get_db
from app.database import SessionLocal
from app.models import JobStatus
from app.models import ProviderCredential
from app.models import TranslationJob
from app.models import UploadAsset
from app.models import User
from app.providers import TARGET_LANGUAGES
from app.providers import get_provider_definition
from app.schemas import BatchDeleteRequest
from app.schemas import JobCreateRequest
from app.schemas import JobListResponse
from app.schemas import JobResponse
from app.schemas import MessageResponse
from app.security import decrypt_api_key
from app.services.job_events import append_job_event
from app.services.job_events import list_events_after
from app.services.job_events import serialize_event
from app.services.babeldoc_runner import run_job_sync
from app.services.file_expiration import delete_job_files
from app.services.file_expiration import expire_stored_files
from app.services.file_expiration import is_file_expired
from app.services.provider_credentials import read_provider_state
from app.services.provider_credentials import record_provider_test_result
from app.services.provider_credentials import test_provider_connection


router = APIRouter(prefix="/jobs", tags=["jobs"])


def dispatch_job(job_id: str) -> str:
    if settings.task_mode == "local":
        def runner() -> None:
            local_db = SessionLocal()
            try:
                job = (
                    local_db.query(TranslationJob)
                    .filter(TranslationJob.id == job_id)
                    .with_for_update()
                    .first()
                )
                if job and job.status == JobStatus.queued.value and job.provider_credential:
                    run_job_sync(local_db, job, job.provider_credential)
            finally:
                local_db.close()

        threading.Thread(target=runner, daemon=True).start()
        return f"local-{job_id}"

    from app.celery_app import translate_job

    task = translate_job.delay(job_id)
    return task.id


def build_job_response(job: TranslationJob, include_events: bool = False) -> JobResponse:
    events = [serialize_event(event) for event in (job.events if include_events else [])]
    is_expired = job.status == JobStatus.expired.value
    return JobResponse(
        id=job.id,
        status=job.status,
        provider_key=job.provider_key,
        provider_label=job.provider_label,
        model_name=job.model_name,
        target_language=job.target_language,
        page_range=job.page_range,
        output_mode=job.output_mode,
        auto_extract_glossary=job.auto_extract_glossary,
        only_include_translated_page=job.only_include_translated_page,
        progress_percent=job.progress_percent,
        current_stage=job.current_stage,
        current_message=job.current_message,
        error_message=job.error_message,
        mono_pdf_ready=not is_expired and bool(job.mono_pdf_path) and Path(job.mono_pdf_path).is_file(),
        dual_pdf_ready=not is_expired and bool(job.dual_pdf_path) and Path(job.dual_pdf_path).is_file(),
        created_at=job.created_at,
        started_at=job.started_at,
        finished_at=job.finished_at,
        upload_id=job.upload_id,
        upload_name=job.upload.original_name,
        page_count=job.upload.page_count,
        usage_total_tokens=job.usage_total_tokens,
        usage_total_characters=job.usage_total_characters,
        events=events,
    )


@router.post("", response_model=JobResponse, status_code=status.HTTP_201_CREATED)
def create_job(
    payload: JobCreateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> JobResponse:
    if payload.target_language not in TARGET_LANGUAGES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="暂不支持该目标语言")
    expire_stored_files(db, user_id=user.id)
    upload = (
        db.query(UploadAsset)
        .filter(UploadAsset.id == payload.upload_id, UploadAsset.user_id == user.id)
        .first()
    )
    if not upload:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="上传文件不存在")
    if is_file_expired(upload.created_at) or not upload.stored_path or not Path(upload.stored_path).is_file():
        raise HTTPException(status_code=status.HTTP_410_GONE, detail="上传文件已过期，请重新上传")
    credential = (
        db.query(ProviderCredential)
        .filter(ProviderCredential.id == payload.provider_credential_id, ProviderCredential.user_id == user.id)
        .first()
    )
    if not credential:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="服务商配置不存在")
    credential_state = read_provider_state(credential.extra_config)
    if not credential_state.enabled:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="所选翻译服务已关闭，请前往个人中心开启后再试")

    effective_model = payload.model_override or credential.model
    provider = get_provider_definition(credential.provider_key)
    success, test_message = test_provider_connection(
        base_url=credential.base_url,
        model=effective_model,
        api_key=decrypt_api_key(credential.api_key_encrypted),
        send_dashscope_header=provider.send_dashscope_header,
    )
    if effective_model == credential.model:
        record_provider_test_result(credential, success=success, message=test_message)
        db.flush()
    if not success:
        db.commit()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=test_message)

    no_mono = payload.output_mode == "dual_only"
    no_dual = payload.output_mode == "mono_only"
    only_include_translated_page = payload.output_mode == "selected_only" or payload.only_include_translated_page

    job = TranslationJob(
        user_id=user.id,
        upload_id=upload.id,
        provider_credential_id=credential.id,
        status=JobStatus.queued.value,
        provider_key=credential.provider_key,
        provider_label=credential.label,
        model_name=effective_model,
        target_language=payload.target_language,
        page_range=payload.page_range,
        output_mode=payload.output_mode,
        auto_extract_glossary=payload.auto_extract_glossary,
        no_mono=no_mono,
        no_dual=no_dual,
        only_include_translated_page=only_include_translated_page,
        progress_percent=1,
        current_stage="正在排队",
        current_message="任务已提交到队列",
    )
    db.add(job)
    db.flush()
    append_job_event(
        db,
        job,
        event_type="status",
        status=job.status,
        stage="正在创建任务",
        message="等待进入队列",
        stage_progress=0,
        overall_progress=1,
    )
    append_job_event(
        db,
        job,
        event_type="status",
        status=job.status,
        stage="正在排队",
        message="任务已提交到队列",
        stage_progress=0,
        overall_progress=1,
    )
    db.commit()
    db.refresh(job)
    job.celery_task_id = dispatch_job(job.id)
    db.commit()
    db.refresh(job)
    job = (
        db.query(TranslationJob)
        .options(joinedload(TranslationJob.upload), joinedload(TranslationJob.events))
        .filter(TranslationJob.id == job.id)
        .first()
    )
    return build_job_response(job, include_events=True)


@router.get("", response_model=JobListResponse)
def list_jobs(
    status_filter: str | None = Query(default=None, alias="status"),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> JobListResponse:
    expire_stored_files(db, user_id=user.id)
    base = db.query(TranslationJob).options(joinedload(TranslationJob.upload)).filter(TranslationJob.user_id == user.id)
    if status_filter:
        base = base.filter(TranslationJob.status == status_filter)
    total = base.count()
    items = base.order_by(TranslationJob.created_at.desc()).offset(offset).limit(limit).all()
    return JobListResponse(items=[build_job_response(item) for item in items], total=total)


@router.get("/{job_id}", response_model=JobResponse)
def get_job(
    job_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> JobResponse:
    job = (
        db.query(TranslationJob)
        .options(joinedload(TranslationJob.upload), joinedload(TranslationJob.events))
        .filter(TranslationJob.id == job_id, TranslationJob.user_id == user.id)
        .first()
    )
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="任务不存在")
    if job.status in {
        JobStatus.uploaded.value,
        JobStatus.queued.value,
        JobStatus.completed.value,
        JobStatus.failed.value,
    } and is_file_expired(job.created_at):
        expire_stored_files(db, user_id=user.id)
        db.expire_all()
        job = (
            db.query(TranslationJob)
            .options(joinedload(TranslationJob.upload), joinedload(TranslationJob.events))
            .filter(TranslationJob.id == job_id, TranslationJob.user_id == user.id)
            .first()
        )
        if not job:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="任务不存在")
    return build_job_response(job, include_events=True)


@router.post("/{job_id}/retry", response_model=JobResponse, status_code=status.HTTP_201_CREATED)
def retry_job(
    job_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> JobResponse:
    expire_stored_files(db, user_id=user.id)
    job = (
        db.query(TranslationJob)
        .filter(TranslationJob.id == job_id, TranslationJob.user_id == user.id)
        .first()
    )
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="任务不存在")
    if job.status == JobStatus.expired.value:
        raise HTTPException(status_code=status.HTTP_410_GONE, detail="任务文件已过期，请重新上传")
    payload = JobCreateRequest(
        upload_id=job.upload_id,
        provider_credential_id=job.provider_credential_id,
        model_override=job.model_name,
        target_language=job.target_language,
        page_range=job.page_range,
        output_mode=job.output_mode,
        auto_extract_glossary=job.auto_extract_glossary,
        only_include_translated_page=job.only_include_translated_page,
    )
    return create_job(payload, db, user)


@router.delete("/{job_id}", response_model=MessageResponse)
def delete_job(
    job_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> MessageResponse:
    job = (
        db.query(TranslationJob)
        .filter(TranslationJob.id == job_id, TranslationJob.user_id == user.id)
        .first()
    )
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="任务不存在")
    if job.status == JobStatus.running.value:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="运行中的任务不能删除")
    delete_job_files(job)
    db.delete(job)
    db.commit()
    return MessageResponse(message="任务已删除")


@router.post("/batch/delete", response_model=MessageResponse)
def batch_delete_jobs(
    payload: BatchDeleteRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> MessageResponse:
    jobs = (
        db.query(TranslationJob)
        .filter(TranslationJob.user_id == user.id, TranslationJob.id.in_(payload.ids))
        .all()
    )
    for job in jobs:
        if job.status == JobStatus.running.value:
            continue
        delete_job_files(job)
        db.delete(job)
    db.commit()
    return MessageResponse(message="已处理批量删除")


@router.get("/batch/download")
def batch_download(
    ids: list[str] = Query(...),
    artifact: str = Query(..., pattern="^(mono|dual)$"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    expire_stored_files(db, user_id=user.id)
    jobs = (
        db.query(TranslationJob)
        .options(joinedload(TranslationJob.upload))
        .filter(TranslationJob.user_id == user.id, TranslationJob.id.in_(ids))
        .all()
    )
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for job in jobs:
            path_value = job.dual_pdf_path if artifact == "dual" else job.mono_pdf_path
            if not path_value:
                continue
            path = Path(path_value)
            if path.exists():
                archive.write(path, arcname=path.name)
    buffer.seek(0)
    return StreamingResponse(
        buffer,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{artifact}-pdfs.zip"'},
    )


@router.get("/{job_id}/download/{artifact}")
def download_artifact(
    job_id: str,
    artifact: str,
    inline: int = Query(default=0),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    expire_stored_files(db, user_id=user.id)
    job = (
        db.query(TranslationJob)
        .filter(TranslationJob.id == job_id, TranslationJob.user_id == user.id)
        .first()
    )
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="任务不存在")
    if job.status == JobStatus.expired.value:
        raise HTTPException(status_code=status.HTTP_410_GONE, detail="文件已过期")
    if artifact == "mono":
        path_value = job.mono_pdf_path
    elif artifact == "dual":
        path_value = job.dual_pdf_path
    else:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="无效的文件类型")
    if not path_value or not Path(path_value).exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="文件不存在")
    filename = Path(path_value).name
    disposition = "inline" if inline else "attachment"
    return FileResponse(path_value, media_type="application/pdf", filename=filename, headers={"Content-Disposition": f'{disposition}; filename="{filename}"'})


@router.get("/{job_id}/stream")
async def stream_job_events(
    job_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    job = (
        db.query(TranslationJob)
        .filter(TranslationJob.id == job_id, TranslationJob.user_id == user.id)
        .first()
    )
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="任务不存在")

    async def event_generator():
        last_id = 0
        while True:
            poll_db = SessionLocal()
            try:
                events = list_events_after(poll_db, job_id, last_id)
                for event in events:
                    last_id = event.id
                    yield f"data: {json.dumps(serialize_event(event), ensure_ascii=False)}\n\n"
                refreshed = poll_db.get(TranslationJob, job_id)
                if refreshed and refreshed.status in {
                    JobStatus.completed.value,
                    JobStatus.failed.value,
                    JobStatus.expired.value,
                }:
                    if not events:
                        yield f"data: {json.dumps({'type': 'heartbeat'}, ensure_ascii=False)}\n\n"
                    break
            finally:
                poll_db.close()
            yield f"data: {json.dumps({'type': 'heartbeat'}, ensure_ascii=False)}\n\n"
            await asyncio.sleep(1)

    return StreamingResponse(event_generator(), media_type="text/event-stream")
