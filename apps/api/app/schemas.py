from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel
from pydantic import ConfigDict
from pydantic import EmailStr
from pydantic import Field

from app.models import JobStatus


class MessageResponse(BaseModel):
    message: str


class UserResponse(BaseModel):
    id: str
    email: EmailStr
    display_name: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class RegisterRequest(BaseModel):
    email: EmailStr
    display_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ProviderDefinitionResponse(BaseModel):
    key: str
    label: str
    description: str
    default_base_url: str
    suggested_models: list[str]
    allow_custom_base_url: bool
    send_dashscope_header: bool


class ProviderCredentialCreate(BaseModel):
    provider_key: str
    label: str = Field(min_length=2, max_length=120)
    base_url: str = Field(min_length=1, max_length=255)
    model: str = Field(min_length=1, max_length=255)
    api_key: str = Field(min_length=1, max_length=512)
    enabled: bool = True
    is_default: bool = False


class ProviderCredentialUpdate(BaseModel):
    label: str = Field(min_length=2, max_length=120)
    base_url: str = Field(min_length=1, max_length=255)
    model: str = Field(min_length=1, max_length=255)
    api_key: str | None = Field(default=None, max_length=512)
    enabled: bool = True
    is_default: bool = False


class ProviderCredentialResponse(BaseModel):
    id: str
    provider_key: str
    label: str
    base_url: str
    model: str
    api_key_masked: str
    enabled: bool
    is_default: bool
    last_test_status: str
    last_test_message: str | None = None
    last_tested_at: datetime | None = None
    extra_config: dict[str, Any]
    created_at: datetime
    updated_at: datetime


class UploadResponse(BaseModel):
    id: str
    original_name: str
    file_size: int
    page_count: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class JobCreateRequest(BaseModel):
    upload_id: str
    provider_credential_id: str
    model_override: str | None = Field(default=None, max_length=255)
    target_language: str = "简体中文"
    page_range: str | None = Field(default=None, max_length=255)
    output_mode: str = "both"
    auto_extract_glossary: bool = False
    only_include_translated_page: bool = False


class JobEventResponse(BaseModel):
    id: int
    event_type: str
    status: str
    stage: str | None = None
    message: str | None = None
    stage_progress: float | None = None
    overall_progress: float | None = None
    payload: dict[str, Any]
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class JobResponse(BaseModel):
    id: str
    status: str
    provider_key: str
    provider_label: str
    model_name: str
    target_language: str
    page_range: str | None
    output_mode: str
    auto_extract_glossary: bool
    only_include_translated_page: bool
    progress_percent: float
    current_stage: str
    current_message: str | None
    error_message: str | None
    mono_pdf_ready: bool
    dual_pdf_ready: bool
    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None
    upload_id: str
    upload_name: str
    page_count: int
    usage_total_tokens: int | None
    usage_total_characters: int | None
    events: list[JobEventResponse] = []


class JobListResponse(BaseModel):
    items: list[JobResponse]
    total: int


class BatchDeleteRequest(BaseModel):
    ids: list[str]


class BatchDownloadQuery(BaseModel):
    ids: list[str]
    artifact: str
