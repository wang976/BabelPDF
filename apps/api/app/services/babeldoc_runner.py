from __future__ import annotations

import asyncio
import logging
from sqlalchemy.orm import Session

from app.config import settings
from app.models import JobStatus
from app.models import ProviderCredential
from app.models import TranslationJob
from app.models import utcnow
from app.providers import TARGET_LANGUAGES
from app.providers import get_provider_definition
from app.security import decrypt_api_key
from app.services.job_events import append_job_event
from app.services.storage import build_job_result_dir
from app.services.storage import build_job_workdir


logger = logging.getLogger(__name__)


STAGE_LABELS = {
    "bootstrap-upload": "上传文件进度",
    "bootstrap-create": "正在创建任务",
    "bootstrap-queue": "正在排队",
    "ILCreater": "解析页面进度",
    "DetectScannedFile": "解析页面进度",
    "LayoutParser": "解析页面进度",
    "TableParser": "解析页面进度",
    "ParagraphFinder": "正在解析段落进度",
    "StylesAndFormulas": "解析公式进度",
    "AutomaticTermExtractor": "解析公式进度",
    "ILTranslator": "正在翻译进度",
    "Typesetting": "正在排版进度",
    "FontMapper": "正在排版进度",
    "PDFCreater": "正在输出pdf",
    "Subset font": "正在输出pdf",
    "SavePDF": "正在输出pdf",
    "Save": "正在输出pdf",
    "Save PDF": "正在输出pdf",
}


def normalize_stage(stage: str | None) -> str:
    if not stage:
        return "正在创建任务"
    cleaned = stage.split(" ")[0]
    return STAGE_LABELS.get(cleaned, STAGE_LABELS.get(stage, stage))


async def run_babeldoc_job(db: Session, job: TranslationJob, credential: ProviderCredential) -> None:
    from babeldoc.format.pdf.high_level import async_translate
    from babeldoc.format.pdf.translation_config import TranslationConfig
    from babeldoc.translator.translator import OpenAITranslator
    from babeldoc.translator.translator import set_translate_rate_limiter

    provider = get_provider_definition(credential.provider_key)
    job.status = JobStatus.running.value
    job.started_at = utcnow()
    job.finished_at = None
    job.current_stage = "正在创建任务"
    job.current_message = "正在初始化翻译器"
    job.error_message = None
    job.progress_percent = 2
    append_job_event(
        db,
        job,
        event_type="status",
        status=job.status,
        stage="正在创建任务",
        message="正在初始化翻译器",
        stage_progress=0,
        overall_progress=2,
    )
    db.commit()

    result_dir = build_job_result_dir(job.id)
    workdir = build_job_workdir(job.id)
    api_key = decrypt_api_key(credential.api_key_encrypted)
    model_name = job.model_name or credential.model
    translator = OpenAITranslator(
        lang_in="en",
        lang_out=TARGET_LANGUAGES.get(job.target_language, "zh"),
        model=model_name,
        base_url=credential.base_url,
        api_key=api_key,
        send_dashscope_header=provider.send_dashscope_header,
    )
    translate_rate_limit_qps = max(1, settings.translate_rate_limit_qps)
    translate_pool_max_workers = max(1, settings.translate_pool_max_workers)
    translate_term_pool_max_workers = max(1, settings.translate_term_pool_max_workers)
    translate_report_interval = max(0.05, settings.translate_report_interval)

    logger.info(
        "Starting job %s with qps=%s pool_max_workers=%s term_pool_max_workers=%s",
        job.id,
        translate_rate_limit_qps,
        translate_pool_max_workers,
        translate_term_pool_max_workers,
    )

    set_translate_rate_limiter(translate_rate_limit_qps)

    config = TranslationConfig(
        input_file=job.upload.stored_path,
        translator=translator,
        lang_in="en",
        lang_out=TARGET_LANGUAGES.get(job.target_language, "zh"),
        output_dir=result_dir,
        working_dir=workdir,
        pages=job.page_range,
        doc_layout_model=None,
        no_mono=job.no_mono,
        no_dual=job.no_dual,
        auto_extract_glossary=job.auto_extract_glossary,
        only_include_translated_page=job.only_include_translated_page,
        qps=translate_rate_limit_qps,
        pool_max_workers=translate_pool_max_workers,
        term_pool_max_workers=translate_term_pool_max_workers,
        report_interval=translate_report_interval,
    )

    async for event in async_translate(config):
        event_type = event["type"]
        stage = normalize_stage(event.get("stage"))
        if event_type in {"progress_start", "progress_update", "progress_end"}:
            progress = float(event.get("overall_progress", job.progress_percent or 0))
            job.progress_percent = progress
            job.current_stage = stage
            job.current_message = stage
            append_job_event(
                db,
                job,
                event_type=event_type,
                status=job.status,
                stage=stage,
                message=stage,
                stage_progress=event.get("stage_progress"),
                overall_progress=progress,
                payload=event,
            )
            db.commit()
            continue

        if event_type == "finish":
            result = event["translate_result"]
            mono = getattr(result, "mono_pdf_path", None)
            dual = getattr(result, "dual_pdf_path", None)
            job.mono_pdf_path = str(mono) if mono else None
            job.translated_pdf_path = job.mono_pdf_path
            job.dual_pdf_path = str(dual) if dual else None
            job.usage_total_tokens = getattr(result, "total_valid_text_token_count", None)
            job.usage_total_characters = getattr(result, "total_valid_character_count", None)
            job.status = JobStatus.completed.value
            job.progress_percent = 100
            job.current_stage = "翻译完成"
            job.current_message = "PDF 已输出"
            job.error_message = None
            job.finished_at = utcnow()
            append_job_event(
                db,
                job,
                event_type="finish",
                status=job.status,
                stage="翻译完成",
                message="PDF 已输出",
                stage_progress=100,
                overall_progress=100,
                payload={
                    "mono_pdf_ready": bool(job.mono_pdf_path),
                    "dual_pdf_ready": bool(job.dual_pdf_path),
                },
            )
            db.commit()
            return

        if event_type == "error":
            raise RuntimeError(str(event.get("error")))


def run_job_sync(db: Session, job: TranslationJob, credential: ProviderCredential) -> None:
    try:
        asyncio.run(run_babeldoc_job(db, job, credential))
    except Exception as exc:
        logger.exception("Job %s failed", job.id)
        db.refresh(job)
        job.status = JobStatus.failed.value
        job.current_stage = "任务失败"
        job.current_message = "翻译过程中发生错误"
        job.error_message = str(exc)
        job.finished_at = utcnow()
        append_job_event(
            db,
            job,
            event_type="error",
            status=job.status,
            stage="任务失败",
            message=str(exc),
            stage_progress=job.progress_percent,
            overall_progress=job.progress_percent,
            payload={"error": str(exc)},
        )
        db.commit()
