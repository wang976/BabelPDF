from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class ProviderDefinition:
    key: str
    label: str
    description: str
    default_base_url: str
    suggested_models: list[str]
    allow_custom_base_url: bool = True
    send_dashscope_header: bool = False


PROVIDER_CATALOG: dict[str, ProviderDefinition] = {
    "openai": ProviderDefinition(
        key="openai",
        label="OpenAI",
        description="OpenAI 官方接口",
        default_base_url="https://api.openai.com/v1",
        suggested_models=["gpt-4o-mini", "gpt-4.1-mini", "gpt-4.1"],
    ),
    "gemini": ProviderDefinition(
        key="gemini",
        label="Gemini",
        description="Gemini OpenAI 兼容入口",
        default_base_url="https://generativelanguage.googleapis.com/v1beta/openai",
        suggested_models=["gemini-2.0-flash", "gemini-2.5-flash"],
    ),
    "kimi": ProviderDefinition(
        key="kimi",
        label="Kimi",
        description="Moonshot OpenAI 兼容接口",
        default_base_url="https://api.moonshot.cn/v1",
        suggested_models=["moonshot-v1-8k", "moonshot-v1-32k"],
    ),
    "deepseek": ProviderDefinition(
        key="deepseek",
        label="DeepSeek",
        description="DeepSeek OpenAI 兼容接口",
        default_base_url="https://api.deepseek.com/v1",
        suggested_models=["deepseek-chat", "deepseek-reasoner"],
    ),
    "qwen": ProviderDefinition(
        key="qwen",
        label="千问",
        description="DashScope OpenAI 兼容接口",
        default_base_url="https://dashscope.aliyuncs.com/compatible-mode/v1",
        suggested_models=["qwen-plus", "qwen-max", "qwen-turbo"],
        send_dashscope_header=True,
    ),
    "doubao": ProviderDefinition(
        key="doubao",
        label="豆包",
        description="火山方舟 OpenAI 兼容接口",
        default_base_url="https://ark.cn-beijing.volces.com/api/v3",
        suggested_models=["doubao-seed-1-6-flash-250715", "doubao-1-5-pro-32k-250115"],
    ),
    "glm": ProviderDefinition(
        key="glm",
        label="GLM",
        description="智谱 GLM OpenAI 兼容接口",
        default_base_url="https://open.bigmodel.cn/api/paas/v4",
        suggested_models=["glm-5", "glm-4.7", "glm-4-flash", "glm-4-plus"],
    ),
    "custom": ProviderDefinition(
        key="custom",
        label="自定义兼容接口",
        description="任何兼容 OpenAI Chat Completions 的服务",
        default_base_url="https://example.com/v1",
        suggested_models=["custom-model"],
    ),
}


TARGET_LANGUAGES = {
    "简体中文": "zh",
    "English": "en",
    "日本語": "ja",
    "한국어": "ko",
}


def get_provider_definition(key: str) -> ProviderDefinition:
    if key not in PROVIDER_CATALOG:
        raise KeyError(f"Unknown provider: {key}")
    return PROVIDER_CATALOG[key]


def mask_saved_api_key() -> str:
    return "已保存，可覆盖更新"
