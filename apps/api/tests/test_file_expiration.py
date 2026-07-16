from __future__ import annotations

import tempfile
import unittest
from datetime import datetime
from datetime import timedelta
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.config import settings
from app.database import Base
from app.models import JobStatus
from app.models import ProviderCredential
from app.models import TranslationJob
from app.models import UploadAsset
from app.models import User
from app.services.file_expiration import expire_stored_files
from app.services.storage import ensure_storage_dirs


class FileExpirationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory()
        self.original_storage_root = settings.storage_root
        self.original_retention_days = settings.file_retention_days
        settings.storage_root = Path(self.temp_dir.name)
        settings.file_retention_days = 30
        ensure_storage_dirs()

        self.engine = create_engine("sqlite+pysqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.session = sessionmaker(bind=self.engine, expire_on_commit=False)()

    def tearDown(self) -> None:
        self.session.close()
        self.engine.dispose()
        settings.storage_root = self.original_storage_root
        settings.file_retention_days = self.original_retention_days
        self.temp_dir.cleanup()

    def create_job(self, *, created_at: datetime, status: str) -> tuple[TranslationJob, Path, Path, Path, Path]:
        user = User(
            id=f"user-{created_at.timestamp()}-{status}",
            email=f"{created_at.timestamp()}-{status}@example.com",
            display_name="测试用户",
            password_hash="hash",
            created_at=created_at,
        )
        credential = ProviderCredential(
            id=f"provider-{created_at.timestamp()}-{status}",
            user_id=user.id,
            provider_key="openai",
            label="测试服务",
            base_url="https://example.com/v1",
            model="test-model",
            api_key_encrypted="encrypted",
            created_at=created_at,
            updated_at=created_at,
        )
        source_path = settings.upload_root / user.id / "source.pdf"
        source_path.parent.mkdir(parents=True, exist_ok=True)
        source_path.write_bytes(b"source")
        upload = UploadAsset(
            id=f"upload-{created_at.timestamp()}-{status}",
            user_id=user.id,
            original_name="source.pdf",
            stored_path=str(source_path),
            file_size=6,
            page_count=1,
            created_at=created_at,
        )

        job_id = f"job-{created_at.timestamp()}-{status}"
        result_dir = settings.result_root / job_id
        workdir = settings.workdir_root / job_id
        result_dir.mkdir(parents=True, exist_ok=True)
        workdir.mkdir(parents=True, exist_ok=True)
        mono_path = result_dir / "translated.mono.pdf"
        dual_path = result_dir / "translated.dual.pdf"
        mono_path.write_bytes(b"mono")
        dual_path.write_bytes(b"dual")
        (workdir / "cache.bin").write_bytes(b"work")

        job = TranslationJob(
            id=job_id,
            user_id=user.id,
            upload_id=upload.id,
            provider_credential_id=credential.id,
            status=status,
            provider_key=credential.provider_key,
            provider_label=credential.label,
            model_name=credential.model,
            mono_pdf_path=str(mono_path),
            dual_pdf_path=str(dual_path),
            translated_pdf_path=str(mono_path),
            created_at=created_at,
        )
        self.session.add_all([user, credential, upload, job])
        self.session.commit()
        return job, source_path, mono_path, dual_path, workdir

    def test_expired_job_files_are_deleted_but_history_is_retained(self) -> None:
        now = datetime(2026, 7, 16, 12, 0, 0)
        created_at = now - timedelta(days=30, seconds=1)
        job, source_path, mono_path, dual_path, workdir = self.create_job(
            created_at=created_at,
            status=JobStatus.completed.value,
        )

        summary = expire_stored_files(self.session, now=now)
        self.session.refresh(job)

        self.assertEqual(summary, {"expired_jobs": 1, "deleted_source_files": 1})
        self.assertEqual(job.status, JobStatus.expired.value)
        self.assertEqual(job.current_stage, "文件已过期")
        self.assertIsNone(job.mono_pdf_path)
        self.assertIsNone(job.dual_pdf_path)
        self.assertIsNone(job.translated_pdf_path)
        self.assertEqual(job.upload.stored_path, "")
        self.assertFalse(source_path.exists())
        self.assertFalse(mono_path.exists())
        self.assertFalse(dual_path.exists())
        self.assertFalse(workdir.exists())
        self.assertEqual(job.events[-1].event_type, "expired")

    def test_exact_retention_boundary_is_not_expired(self) -> None:
        now = datetime(2026, 7, 16, 12, 0, 0)
        job, source_path, mono_path, dual_path, workdir = self.create_job(
            created_at=now - timedelta(days=30),
            status=JobStatus.completed.value,
        )

        summary = expire_stored_files(self.session, now=now)
        self.session.refresh(job)

        self.assertEqual(summary, {"expired_jobs": 0, "deleted_source_files": 0})
        self.assertEqual(job.status, JobStatus.completed.value)
        self.assertTrue(source_path.exists())
        self.assertTrue(mono_path.exists())
        self.assertTrue(dual_path.exists())
        self.assertTrue(workdir.exists())

    def test_active_job_and_its_source_are_not_deleted(self) -> None:
        now = datetime(2026, 7, 16, 12, 0, 0)
        job, source_path, mono_path, dual_path, workdir = self.create_job(
            created_at=now - timedelta(days=31),
            status=JobStatus.running.value,
        )

        summary = expire_stored_files(self.session, now=now)
        self.session.refresh(job)

        self.assertEqual(summary, {"expired_jobs": 0, "deleted_source_files": 0})
        self.assertEqual(job.status, JobStatus.running.value)
        self.assertTrue(source_path.exists())
        self.assertTrue(mono_path.exists())
        self.assertTrue(dual_path.exists())
        self.assertTrue(workdir.exists())

    def test_stale_queued_job_is_expired_before_a_worker_can_claim_it(self) -> None:
        now = datetime(2026, 7, 16, 12, 0, 0)
        job, source_path, mono_path, dual_path, workdir = self.create_job(
            created_at=now - timedelta(days=31),
            status=JobStatus.queued.value,
        )

        summary = expire_stored_files(self.session, now=now)
        self.session.refresh(job)

        self.assertEqual(summary, {"expired_jobs": 1, "deleted_source_files": 1})
        self.assertEqual(job.status, JobStatus.expired.value)
        self.assertFalse(source_path.exists())
        self.assertFalse(mono_path.exists())
        self.assertFalse(dual_path.exists())
        self.assertFalse(workdir.exists())


if __name__ == "__main__":
    unittest.main()
