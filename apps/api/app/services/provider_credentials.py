from __future__ import annotations

import os
from dataclasses import dataclass
from datetime import datetime
from typing import Any

import httpx

from app.models import ProviderCredential


PROVIDER_TEST_SUCCESS = "success"
PROVIDER_TEST_FAILED = "failed"
PROVIDER_TEST_UNTESTED = "untested"
_VALID_TEST_STATUSES = {
    PROVIDER_TEST_SUCCESS,
    PROVIDER_TEST_FAILED,
    PROVIDER_TEST_UNTESTED,
}


@dataclass(frozen=True)
class ProviderState:
    enabled: bool
    last_test_status: str
    last_test_message: str | None
    last_tested_at: datetime | None


def read_provider_state(extra_config: dict[str, Any] | None) -> ProviderState:
    config = extra_config or {}
    raw_status = str(config.get("last_test_status") or PROVIDER_TEST_UNTESTED)
    status = raw_status if raw_status in _VALID_TEST_STATUSES else PROVIDER_TEST_UNTESTED
    raw_message = config.get("last_test_message")
    message = str(raw_message).strip() if raw_message is not None else None
    if message == "":
        message = None
    return ProviderState(
        enabled=bool(config.get("enabled", True)),
        last_test_status=status,
        last_test_message=message,
        last_tested_at=_parse_datetime(config.get("last_tested_at")),
    )


def set_provider_enabled_state(credential: ProviderCredential, enabled: bool) -> None:
    config = dict(credential.extra_config or {})
    config["enabled"] = enabled
    credential.extra_config = config


def reset_provider_test_state(
    credential: ProviderCredential,
    *,
    enabled: bool | None = None,
) -> None:
    config = dict(credential.extra_config or {})
    if enabled is not None:
        config["enabled"] = enabled
    config["last_test_status"] = PROVIDER_TEST_UNTESTED
    config["last_test_message"] = None
    config["last_tested_at"] = None
    credential.extra_config = config


def record_provider_test_result(
    credential: ProviderCredential,
    *,
    success: bool,
    message: str,
    enabled: bool | None = None,
) -> None:
    config = dict(credential.extra_config or {})
    if enabled is not None:
        config["enabled"] = enabled
    config["last_test_status"] = PROVIDER_TEST_SUCCESS if success else PROVIDER_TEST_FAILED
    config["last_test_message"] = _truncate_message(message)
    config["last_tested_at"] = datetime.utcnow().isoformat()
    credential.extra_config = config


def test_provider_connection(
    *,
    base_url: str,
    model: str,
    api_key: str,
    send_dashscope_header: bool,
) -> tuple[bool, str]:
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    if send_dashscope_header:
        headers["X-DashScope-DataInspection"] = '{"input": "disable", "output": "disable"}'

    payload = {
        "model": model,
        "messages": [{"role": "user", "content": "ping"}],
        "max_tokens": 1,
    }
    endpoint = f"{base_url.rstrip('/')}/chat/completions"

    try:
        with httpx.Client(**build_httpx_client_kwargs(timeout=20.0)) as client:
            response = client.post(endpoint, headers=headers, json=payload)
    except httpx.TimeoutException:
        return False, "服务响应超时，请检查 Base URL、模型和网络连接"
    except httpx.HTTPError as exc:
        return False, f"无法连接服务：{exc}"

    if response.is_success:
        return True, "服务测试通过，可以用于 PDF 翻译"

    detail = _extract_error_detail(response)
    if response.status_code in {401, 403}:
        return False, detail or "API Key 无效或没有调用权限"
    if response.status_code == 404:
        return False, detail or "Base URL 不正确，未找到兼容接口"
    if response.status_code == 429:
        return False, detail or "服务限流，请稍后重试"
    return False, detail or f"服务测试失败（HTTP {response.status_code}）"


def _parse_datetime(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        return value
    if not isinstance(value, str) or not value:
        return None
    try:
        return datetime.fromisoformat(value)
    except ValueError:
        return None


def build_httpx_client_kwargs(*, timeout: float) -> dict[str, Any]:
    kwargs: dict[str, Any] = {
        "timeout": timeout,
        "trust_env": False,
    }
    proxy_url = _resolve_proxy_url()
    if proxy_url:
        kwargs["proxy"] = proxy_url
    return kwargs


def _resolve_proxy_url() -> str | None:
    for key in ("HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy"):
        value = os.getenv(key, "").strip()
        if value:
            return value
    return None


def _extract_error_detail(response: httpx.Response) -> str | None:
    try:
        payload = response.json()
    except ValueError:
        text = response.text.strip()
        return _truncate_message(text) if text else None

    if isinstance(payload, dict):
        error = payload.get("error")
        if isinstance(error, dict):
            detail = error.get("message") or error.get("detail")
            if detail:
                return _truncate_message(str(detail))
        detail = payload.get("detail") or payload.get("message")
        if detail:
            return _truncate_message(str(detail))
    return None


def _truncate_message(message: str | None) -> str | None:
    if not message:
        return None
    cleaned = str(message).strip()
    if len(cleaned) <= 300:
        return cleaned
    return f"{cleaned[:297]}..."
