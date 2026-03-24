"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

import { AppShell } from "../../../components/app-shell";
import {
  ProviderCredential,
  UploadAsset,
  User,
  apiFetch
} from "../../../lib/api";

export default function SelectPage() {
  const params = useParams<{ uploadId: string }>();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [upload, setUpload] = useState<UploadAsset | null>(null);
  const [providers, setProviders] = useState<ProviderCredential[]>([]);
  const [providerId, setProviderId] = useState("");
  const [modelOverride, setModelOverride] = useState("");
  const [targetLanguage, setTargetLanguage] = useState("简体中文");
  const [pageRange, setPageRange] = useState("");
  const [outputMode, setOutputMode] = useState("both");
  const [autoGlossary, setAutoGlossary] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadPage() {
      try {
        const [me, uploadItem, providerItems] = await Promise.all([
          apiFetch<User>("/auth/me"),
          apiFetch<UploadAsset>(`/uploads/${params.uploadId}`),
          apiFetch<ProviderCredential[]>("/user/providers")
        ]);
        setUser(me);
        setUpload(uploadItem);
        setProviders(providerItems);
        if (providerItems[0]) {
          setProviderId(providerItems[0].id);
          setModelOverride(providerItems[0].model);
        }
      } catch {
        router.push("/login");
      }
    }
    if (params.uploadId) {
      void loadPage();
    }
  }, [params.uploadId]);

  async function createJob() {
    if (!providerId || !upload) {
      setError("请先在个人中心配置翻译服务");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const job = await apiFetch<{ id: string }>(`/jobs`, {
        method: "POST",
        body: JSON.stringify({
          upload_id: upload.id,
          provider_credential_id: providerId,
          model_override: modelOverride,
          target_language: targetLanguage,
          page_range: pageRange || null,
          output_mode: outputMode,
          auto_extract_glossary: autoGlossary,
          only_include_translated_page: outputMode === "selected_only"
        })
      });
      router.push(`/jobs/${job.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "创建任务失败");
    } finally {
      setSubmitting(false);
    }
  }

  const currentProvider = providers.find((item) => item.id === providerId);

  return (
    <AppShell
      actions={
        <>
          <button className="secondary-button" onClick={() => router.push("/")}>
            返回上一步
          </button>
          <button className="top-pill" onClick={() => router.push("/profile")}>
            个人中心
          </button>
        </>
      }
    >
      <section className="panel">
        <div className="panel-inner select-grid">
          <div className="form-card" style={{ display: "grid", placeItems: "center", minHeight: 520 }}>
            <div style={{ textAlign: "center" }}>
              <div className="upload-icon">PDF</div>
              <strong style={{ display: "block", fontSize: 34, marginBottom: 12 }}>
                {upload?.original_name || "正在读取文件"}
              </strong>
              <div className="muted">共 {upload?.page_count || 0} 页</div>
            </div>
          </div>

          <div className="field-grid">
            <div className="form-card">
              <label className="form-label">翻译服务</label>
              <select
                className="select"
                value={providerId}
                onChange={(event) => {
                  const selected = providers.find((item) => item.id === event.target.value);
                  setProviderId(event.target.value);
                  setModelOverride(selected?.model || "");
                }}
              >
                {providers.map((provider) => (
                  <option key={provider.id} value={provider.id}>
                    {provider.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-card">
              <label className="form-label">模型</label>
              <input className="input" value={modelOverride} onChange={(e) => setModelOverride(e.target.value)} />
              <div className="muted" style={{ marginTop: 10 }}>
                当前 Base URL: {currentProvider?.base_url || "-"}
              </div>
            </div>
            <div className="form-card">
              <label className="form-label">目标语言</label>
              <select className="select" value={targetLanguage} onChange={(e) => setTargetLanguage(e.target.value)}>
                <option value="简体中文">简体中文</option>
                <option value="English">English</option>
                <option value="日本語">日本語</option>
                <option value="한국어">한국어</option>
              </select>
            </div>
            <div className="form-card">
              <label className="form-label">翻译页数</label>
              <input
                className="input"
                value={pageRange}
                onChange={(e) => setPageRange(e.target.value)}
                placeholder={`留空为全部 ${upload?.page_count || 0} 页，如 1-5,8`}
              />
            </div>
            <div className="form-card">
              <label className="form-label">页面输出模式</label>
              <select className="select" value={outputMode} onChange={(e) => setOutputMode(e.target.value)}>
                <option value="both">双语 + 仅译文</option>
                <option value="dual_only">仅双语 PDF</option>
                <option value="mono_only">仅译文 PDF</option>
                <option value="selected_only">仅选中页面</option>
              </select>
            </div>
            <div className="form-card">
              <div className="switch-row">
                <div>
                  <div className="form-label" style={{ marginBottom: 4 }}>自动提取术语</div>
                  <div className="muted">启用 BabelDOC 自动术语抽取。</div>
                </div>
                <input type="checkbox" checked={autoGlossary} onChange={(e) => setAutoGlossary(e.target.checked)} />
              </div>
            </div>
            {error ? <div className="status-chip failed">{error}</div> : null}
            <button className="primary-button" disabled={submitting || !providers.length} onClick={createJob}>
              {submitting ? "创建任务中..." : "立即翻译"}
            </button>
            {!providers.length ? (
              <button className="secondary-button" onClick={() => router.push("/profile")}>
                前往个人中心配置服务
              </button>
            ) : null}
          </div>
        </div>
      </section>
    </AppShell>
  );
}
