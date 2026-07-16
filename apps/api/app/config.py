from __future__ import annotations

import base64
import hashlib
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings
from pydantic_settings import SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "BabelDOC Web API"
    api_prefix: str = "/api"
    database_url: str = "postgresql+psycopg://babeldoc:change-me@localhost:5432/babeldoc_web"
    redis_url: str = "redis://localhost:6379/0"
    task_mode: str = "celery"
    secret_key: str = "change-this-secret-key-to-at-least-32-bytes"
    encryption_key: str | None = None
    access_token_expire_seconds: int = 7 * 24 * 60 * 60
    cookie_name: str = "babeldoc_session"
    cookie_secure: bool = False
    allowed_origins: str = "http://localhost:3000"
    storage_root: Path = Path("/app/storage")
    babeldoc_path: Path = Path("/app/BabelDOC")
    max_upload_mb: int = 100
    file_retention_days: int = Field(default=30, ge=1)
    translate_rate_limit_qps: int = 8
    translate_pool_max_workers: int = 4
    translate_term_pool_max_workers: int = 2
    translate_report_interval: float = 0.1

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    @property
    def upload_root(self) -> Path:
        return self.storage_root / "uploads"

    @property
    def result_root(self) -> Path:
        return self.storage_root / "results"

    @property
    def workdir_root(self) -> Path:
        return self.storage_root / "workdir"

    @property
    def resolved_encryption_key(self) -> str:
        if self.encryption_key:
            return self.encryption_key
        digest = hashlib.sha256(self.secret_key.encode("utf-8")).digest()
        return base64.urlsafe_b64encode(digest).decode("utf-8")

    @property
    def allowed_origins_list(self) -> list[str]:
        if not self.allowed_origins:
            return []
        return [item.strip() for item in self.allowed_origins.split(",") if item.strip()]


settings = Settings()
