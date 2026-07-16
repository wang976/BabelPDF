export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api";

export type User = {
  id: string;
  email: string;
  display_name: string;
  created_at: string;
};

export type ProviderDefinition = {
  key: string;
  label: string;
  description: string;
  default_base_url: string;
  suggested_models: string[];
  allow_custom_base_url: boolean;
  send_dashscope_header: boolean;
};

export type ProviderCredential = {
  id: string;
  provider_key: string;
  label: string;
  base_url: string;
  model: string;
  api_key_masked: string;
  enabled: boolean;
  is_default: boolean;
  last_test_status: string;
  last_test_message?: string | null;
  last_tested_at?: string | null;
  extra_config: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export type UploadAsset = {
  id: string;
  original_name: string;
  file_size: number;
  page_count: number;
  created_at: string;
};

export type JobEvent = {
  id: number;
  event_type: string;
  status: string;
  stage?: string | null;
  message?: string | null;
  stage_progress?: number | null;
  overall_progress?: number | null;
  payload: Record<string, unknown>;
  created_at: string;
};

export type Job = {
  id: string;
  status: string;
  provider_key: string;
  provider_label: string;
  model_name: string;
  target_language: string;
  page_range?: string | null;
  output_mode: string;
  auto_extract_glossary: boolean;
  only_include_translated_page: boolean;
  progress_percent: number;
  current_stage: string;
  current_message?: string | null;
  error_message?: string | null;
  mono_pdf_ready: boolean;
  dual_pdf_ready: boolean;
  created_at: string;
  started_at?: string | null;
  finished_at?: string | null;
  upload_id: string;
  upload_name: string;
  page_count: number;
  usage_total_tokens?: number | null;
  usage_total_characters?: number | null;
  events: JobEvent[];
};

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers || {})
    },
    cache: "no-store"
  });

  if (!response.ok) {
    let message = "请求失败";
    try {
      const data = await response.json();
      message = data.detail || data.message || message;
    } catch {
      // ignore
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return response.json() as Promise<T>;
}

export function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

export function formatDate(value?: string | null): string {
  if (!value) {
    return "-";
  }
  return new Date(value).toLocaleString("zh-CN", { hour12: false });
}

export function formatUsage(job: Job): string {
  if (job.usage_total_characters) {
    return `字符 ${job.usage_total_characters}`;
  }
  if (job.usage_total_tokens) {
    return `Token ${job.usage_total_tokens}`;
  }
  return "-";
}

export function statusLabel(status: string): string {
  switch (status) {
    case "completed":
      return "已完成";
    case "failed":
      return "失败";
    case "running":
      return "进行中";
    case "queued":
      return "排队中";
    case "expired":
      return "已过期";
    default:
      return status;
  }
}
