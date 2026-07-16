from __future__ import annotations

import enum
import uuid
from datetime import datetime

from sqlalchemy import Boolean
from sqlalchemy import DateTime
from sqlalchemy import Float
from sqlalchemy import ForeignKey
from sqlalchemy import Integer
from sqlalchemy import JSON
from sqlalchemy import String
from sqlalchemy import Text
from sqlalchemy.orm import Mapped
from sqlalchemy.orm import mapped_column
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.utcnow()


class JobStatus(str, enum.Enum):
    uploaded = "uploaded"
    queued = "queued"
    running = "running"
    completed = "completed"
    failed = "failed"
    expired = "expired"


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    display_name: Mapped[str] = mapped_column(String(120))
    password_hash: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    provider_credentials: Mapped[list["ProviderCredential"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    uploads: Mapped[list["UploadAsset"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    jobs: Mapped[list["TranslationJob"]] = relationship(back_populates="user", cascade="all, delete-orphan")


class ProviderCredential(Base):
    __tablename__ = "provider_credentials"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    provider_key: Mapped[str] = mapped_column(String(50), index=True)
    label: Mapped[str] = mapped_column(String(120))
    base_url: Mapped[str] = mapped_column(String(255))
    model: Mapped[str] = mapped_column(String(255))
    api_key_encrypted: Mapped[str] = mapped_column(Text)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)
    extra_config: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)

    user: Mapped["User"] = relationship(back_populates="provider_credentials")
    jobs: Mapped[list["TranslationJob"]] = relationship(back_populates="provider_credential")


class UploadAsset(Base):
    __tablename__ = "upload_assets"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    original_name: Mapped[str] = mapped_column(String(255))
    stored_path: Mapped[str] = mapped_column(Text)
    file_size: Mapped[int] = mapped_column(Integer)
    page_count: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    user: Mapped["User"] = relationship(back_populates="uploads")
    jobs: Mapped[list["TranslationJob"]] = relationship(back_populates="upload")


class TranslationJob(Base):
    __tablename__ = "translation_jobs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    upload_id: Mapped[str] = mapped_column(ForeignKey("upload_assets.id", ondelete="CASCADE"), index=True)
    provider_credential_id: Mapped[str] = mapped_column(ForeignKey("provider_credentials.id", ondelete="CASCADE"), index=True)
    status: Mapped[JobStatus] = mapped_column(String(20), default=JobStatus.queued.value)
    provider_key: Mapped[str] = mapped_column(String(50))
    provider_label: Mapped[str] = mapped_column(String(120))
    model_name: Mapped[str] = mapped_column(String(255))
    target_language: Mapped[str] = mapped_column(String(60), default="简体中文")
    page_range: Mapped[str | None] = mapped_column(String(255), nullable=True)
    output_mode: Mapped[str] = mapped_column(String(40), default="both")
    auto_extract_glossary: Mapped[bool] = mapped_column(Boolean, default=False)
    no_mono: Mapped[bool] = mapped_column(Boolean, default=False)
    no_dual: Mapped[bool] = mapped_column(Boolean, default=False)
    only_include_translated_page: Mapped[bool] = mapped_column(Boolean, default=False)
    progress_percent: Mapped[float] = mapped_column(Float, default=0)
    current_stage: Mapped[str] = mapped_column(String(120), default="等待开始")
    current_message: Mapped[str | None] = mapped_column(String(255), nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    celery_task_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    mono_pdf_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    dual_pdf_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    translated_pdf_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    usage_total_tokens: Mapped[int | None] = mapped_column(Integer, nullable=True)
    usage_total_characters: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    started_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    user: Mapped["User"] = relationship(back_populates="jobs")
    upload: Mapped["UploadAsset"] = relationship(back_populates="jobs")
    provider_credential: Mapped["ProviderCredential"] = relationship(back_populates="jobs")
    events: Mapped[list["TranslationJobEvent"]] = relationship(back_populates="job", cascade="all, delete-orphan", order_by="TranslationJobEvent.id")


class TranslationJobEvent(Base):
    __tablename__ = "translation_job_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    job_id: Mapped[str] = mapped_column(ForeignKey("translation_jobs.id", ondelete="CASCADE"), index=True)
    event_type: Mapped[str] = mapped_column(String(40))
    status: Mapped[str] = mapped_column(String(20))
    stage: Mapped[str | None] = mapped_column(String(120), nullable=True)
    message: Mapped[str | None] = mapped_column(String(255), nullable=True)
    stage_progress: Mapped[float | None] = mapped_column(Float, nullable=True)
    overall_progress: Mapped[float | None] = mapped_column(Float, nullable=True)
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    job: Mapped["TranslationJob"] = relationship(back_populates="events")
