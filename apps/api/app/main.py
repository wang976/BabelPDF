from __future__ import annotations

import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import SessionLocal
from app.database import init_db
from app.routers.auth import router as auth_router
from app.routers.jobs import router as jobs_router
from app.routers.providers import router as providers_router
from app.routers.uploads import router as uploads_router
from app.services.file_expiration import expire_stored_files
from app.services.storage import ensure_storage_dirs


logger = logging.getLogger(__name__)

app = FastAPI(title=settings.app_name)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    ensure_storage_dirs()
    init_db()
    db = SessionLocal()
    try:
        expire_stored_files(db)
    except Exception:
        db.rollback()
        logger.exception("Initial stored-file expiration failed")
    finally:
        db.close()


@app.get("/health")
def healthcheck() -> dict[str, str]:
    return {"status": "ok"}


app.include_router(auth_router, prefix=settings.api_prefix)
app.include_router(providers_router, prefix=settings.api_prefix)
app.include_router(uploads_router, prefix=settings.api_prefix)
app.include_router(jobs_router, prefix=settings.api_prefix)
