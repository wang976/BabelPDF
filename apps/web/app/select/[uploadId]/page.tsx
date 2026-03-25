"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

import { AppShell } from "../../../components/app-shell";
import {
  formatDate,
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
        const enabledProviders = providerItems.filter((item) => item.enabled);
        const disabledProviders = providerItems.filter((item) => !item.enabled);
        const availableProviders = [...enabledProviders, ...disabledProviders];
        const preferredProvider =
          enabledProviders.find((item) => item.is_default) ||
          enabledProviders[0] ||
          availableProviders.find((item) => item.is_default) ||
          availableProviders[0];
        setUser(me);
        setUpload(uploadItem);
        setProviders(availableProviders);
        if (preferredProvider) {
          setProviderId(preferredProvider.id);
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
    if (!providerId || !upload || !currentProvider) {
      setError("请先在个人中心配置翻译服务");
      return;
    }
    if (!currentProvider.enabled) {
      setError("当前服务未启用，请先前往个人中心开启");
      return;
    }
    if (currentProvider.last_test_status === "failed") {
      setError(currentProvider.last_test_message || "所选服务上次测试失败，请先前往个人中心处理");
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
                onChange={(event) => setProviderId(event.target.value)}
              >
                {providers.map((provider) => (
                  <option key={provider.id} value={provider.id}>
                    {provider.enabled ? provider.label : `${provider.label}（未启用）`}
                  </option>
                ))}
              </select>
              <div className="muted" style={{ marginTop: 10 }}>
                创建任务会直接使用该服务在个人中心保存的模型；未启用的服务会保留展示，但需先开启后才能提交。
              </div>
            </div>
            {currentProvider ? (
              <div className="form-card">
                <label className="form-label">服务配置</label>
                <div className="section-header">
                  <strong>{currentProvider.label}</strong>
                  <span className={currentProvider.enabled ? "status-chip success" : "soft-chip"}>
                    {currentProvider.enabled ? "已启用" : "未启用"}
                  </span>
                </div>
                <div className="muted" style={{ marginTop: 10 }}>
                  当前模型: {currentProvider.model || "-"}
                </div>
                <div className="muted" style={{ marginTop: 8 }}>
                  当前 Base URL: {currentProvider.base_url || "-"}
                </div>
              </div>
            ) : null}
            {currentProvider ? (
              <div className="form-card">
                <div className="section-header">
                  <div>
                    <div className="form-label" style={{ marginBottom: 4 }}>服务测试状态</div>
                    <div className="muted">
                      {currentProvider.last_test_message || "建议先到个人中心点击“点此测试服务”完成校验。"}
                    </div>
                  </div>
                  <span
                    className={
                      currentProvider.last_test_status === "success"
                        ? "status-chip success"
                        : currentProvider.last_test_status === "failed"
                          ? "status-chip failed"
                          : "soft-chip"
                    }
                  >
                    {currentProvider.last_test_status === "success"
                      ? "测试通过"
                      : currentProvider.last_test_status === "failed"
                        ? "测试失败"
                        : "未测试"}
                  </span>
                </div>
                <div className="muted" style={{ marginTop: 12 }}>
                  最近测试：{formatDate(currentProvider.last_tested_at)}
                </div>
                <div className="actions-row" style={{ marginTop: 14 }}>
                  <button className="secondary-button" onClick={() => router.push("/profile")}>
                    前往个人中心管理服务
                  </button>
                </div>
              </div>
            ) : null}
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
            <button
              className="primary-button"
              disabled={submitting || !currentProvider || !currentProvider.enabled}
              onClick={createJob}
            >
              {submitting ? "创建任务中..." : "立即翻译"}
            </button>
            {!currentProvider?.enabled ? (
              <button className="secondary-button" onClick={() => router.push("/profile")}>
                {providers.length ? "前往个人中心启用服务" : "前往个人中心配置服务"}
              </button>
            ) : null}
          </div>
        </div>
      </section>
    </AppShell>
  );
}
