from __future__ import annotations

from fastapi import APIRouter
from fastapi import Depends
from fastapi import HTTPException
from fastapi import status
from sqlalchemy.orm import Session

from app.deps import get_current_user
from app.deps import get_db
from app.models import ProviderCredential
from app.models import User
from app.providers import PROVIDER_CATALOG
from app.providers import get_provider_definition
from app.providers import mask_saved_api_key
from app.schemas import MessageResponse
from app.schemas import ProviderCredentialCreate
from app.schemas import ProviderCredentialResponse
from app.schemas import ProviderCredentialUpdate
from app.schemas import ProviderDefinitionResponse
from app.security import decrypt_api_key
from app.security import encrypt_api_key
from app.services.provider_credentials import read_provider_state
from app.services.provider_credentials import record_provider_test_result
from app.services.provider_credentials import reset_provider_test_state
from app.services.provider_credentials import set_provider_enabled_state
from app.services.provider_credentials import test_provider_connection


router = APIRouter(tags=["providers"])


def serialize_provider_credential(item: ProviderCredential) -> ProviderCredentialResponse:
    state = read_provider_state(item.extra_config)
    return ProviderCredentialResponse(
        id=item.id,
        provider_key=item.provider_key,
        label=item.label,
        base_url=item.base_url,
        model=item.model,
        api_key_masked=mask_saved_api_key(),
        enabled=state.enabled,
        is_default=item.is_default,
        last_test_status=state.last_test_status,
        last_test_message=state.last_test_message,
        last_tested_at=state.last_tested_at,
        extra_config=item.extra_config or {},
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


@router.get("/providers/catalog", response_model=list[ProviderDefinitionResponse])
def provider_catalog() -> list[ProviderDefinitionResponse]:
    return [
        ProviderDefinitionResponse(**definition.__dict__)
        for definition in PROVIDER_CATALOG.values()
    ]


@router.get("/user/providers", response_model=list[ProviderCredentialResponse])
def list_provider_credentials(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[ProviderCredentialResponse]:
    items = (
        db.query(ProviderCredential)
        .filter(ProviderCredential.user_id == user.id)
        .order_by(ProviderCredential.is_default.desc(), ProviderCredential.created_at.desc())
        .all()
    )
    return [serialize_provider_credential(item) for item in items]


@router.post("/user/providers", response_model=ProviderCredentialResponse, status_code=status.HTTP_201_CREATED)
def create_provider_credential(
    payload: ProviderCredentialCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ProviderCredentialResponse:
    try:
        get_provider_definition(payload.provider_key)
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="未知服务商") from exc
    is_default = payload.is_default and payload.enabled
    if is_default:
        db.query(ProviderCredential).filter(ProviderCredential.user_id == user.id).update({"is_default": False})
    credential = ProviderCredential(
        user_id=user.id,
        provider_key=payload.provider_key,
        label=payload.label,
        base_url=payload.base_url,
        model=payload.model,
        api_key_encrypted=encrypt_api_key(payload.api_key),
        is_default=is_default,
        extra_config={},
    )
    reset_provider_test_state(credential, enabled=payload.enabled)
    db.add(credential)
    db.commit()
    db.refresh(credential)
    return serialize_provider_credential(credential)


@router.put("/user/providers/{credential_id}", response_model=ProviderCredentialResponse)
def update_provider_credential(
    credential_id: str,
    payload: ProviderCredentialUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ProviderCredentialResponse:
    credential = (
        db.query(ProviderCredential)
        .filter(ProviderCredential.id == credential_id, ProviderCredential.user_id == user.id)
        .first()
    )
    if not credential:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="配置不存在")
    should_reset_test_state = (
        credential.base_url != payload.base_url
        or credential.model != payload.model
        or bool(payload.api_key)
    )
    is_default = payload.is_default and payload.enabled
    if is_default:
        db.query(ProviderCredential).filter(ProviderCredential.user_id == user.id).update({"is_default": False})
    credential.label = payload.label
    credential.base_url = payload.base_url
    credential.model = payload.model
    credential.is_default = is_default
    if payload.api_key:
        credential.api_key_encrypted = encrypt_api_key(payload.api_key)
    if should_reset_test_state:
        reset_provider_test_state(credential, enabled=payload.enabled)
    else:
        set_provider_enabled_state(credential, payload.enabled)
    db.commit()
    db.refresh(credential)
    return serialize_provider_credential(credential)


@router.post("/user/providers/{credential_id}/test", response_model=ProviderCredentialResponse)
def test_saved_provider_credential(
    credential_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ProviderCredentialResponse:
    credential = (
        db.query(ProviderCredential)
        .filter(ProviderCredential.id == credential_id, ProviderCredential.user_id == user.id)
        .first()
    )
    if not credential:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="配置不存在")

    provider = get_provider_definition(credential.provider_key)
    success, message = test_provider_connection(
        base_url=credential.base_url,
        model=credential.model,
        api_key=decrypt_api_key(credential.api_key_encrypted),
        send_dashscope_header=provider.send_dashscope_header,
    )
    record_provider_test_result(credential, success=success, message=message)
    db.commit()
    db.refresh(credential)
    return serialize_provider_credential(credential)


@router.delete("/user/providers/{credential_id}", response_model=MessageResponse)
def delete_provider_credential(
    credential_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> MessageResponse:
    credential = (
        db.query(ProviderCredential)
        .filter(ProviderCredential.id == credential_id, ProviderCredential.user_id == user.id)
        .first()
    )
    if not credential:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="配置不存在")
    db.delete(credential)
    db.commit()
    return MessageResponse(message="已删除配置")
