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
  }, [params.uploadId, router]);

  const currentProvider = providers.find((item) => item.id === providerId);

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

  return (
    <AppShell
      actions={
        <>
          <button className="top-pill" onClick={() => router.push("/")}>
            返回上一步
          </button>
          <button className="top-pill" onClick={() => router.push("/profile")}>
            {user?.display_name || "个人中心"}
          </button>
        </>
      }
    >
      <div className="announcement">
        <span className="announcement-dot" />
        <span>🎉 上新 Kimi + Qwen & Kimi + DeepSeek，</span>
        <a href="/">点击查看详情</a>
      </div>

      <main className="page-main">
        <section className="workspace">
          <div className="workspace-dashed select-workspace">
            <div className="select-file">
              <div>
                <div className="pdf-icon">PDF</div>
                <div className="select-file-name">
                  文件名 {upload?.original_name || "正在读取文件"}
                </div>
                <div className="muted">共 {upload?.page_count || 0} 页</div>
              </div>
            </div>

            <div className="select-controls">
              <div className="select-control-card">
                <label htmlFor="provider">翻译服务：</label>
                <select
                  id="provider"
                  className="select"
                  value={providerId}
                  onChange={(event) => setProviderId(event.target.value)}
                  disabled={!providers.length}
                >
                  {!providers.length ? <option value="">请先配置服务</option> : null}
                  {providers.map((provider) => (
                    <option key={provider.id} value={provider.id}>
                      {provider.enabled ? provider.label : `${provider.label}（未启用）`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="select-control-card">
                <label htmlFor="target-language">目标语言：</label>
                <select
                  id="target-language"
                  className="select"
                  value={targetLanguage}
                  onChange={(event) => setTargetLanguage(event.target.value)}
                >
                  <option value="简体中文">简体中文</option>
                  <option value="English">English</option>
                  <option value="日本語">日本語</option>
                  <option value="한국어">한국어</option>
                </select>
              </div>

              <div className="select-control-card">
                <label htmlFor="page-range">翻译页数：</label>
                <input
                  id="page-range"
                  className="input"
                  value={pageRange}
                  onChange={(event) => setPageRange(event.target.value)}
                  placeholder={`全部 ${upload?.page_count || 0} 页`}
                />
              </div>

              <div className="select-control-card">
                <label htmlFor="output-mode">页面输出模式：</label>
                <select
                  id="output-mode"
                  className="select"
                  value={outputMode}
                  onChange={(event) => setOutputMode(event.target.value)}
                >
                  <option value="both">双语 + 仅译文</option>
                  <option value="selected_only">仅选中页面</option>
                  <option value="dual_only">仅双语 PDF</option>
                  <option value="mono_only">仅译文 PDF</option>
                </select>
              </div>

              <div className="select-control-card">
                <label htmlFor="auto-glossary">自动提取术语：</label>
                <input
                  id="auto-glossary"
                  type="checkbox"
                  checked={autoGlossary}
                  onChange={(event) => setAutoGlossary(event.target.checked)}
                />
              </div>

              <button
                type="button"
                className="secondary-button"
                onClick={() => router.push("/profile")}
              >
                点击按钮开始验证
              </button>

              {currentProvider ? (
                <div className="notice-line">
                  当前模型：{currentProvider.model || "-"}；最近测试：{formatDate(currentProvider.last_tested_at)}
                </div>
              ) : null}
              {error ? <div className="status-chip failed">{error}</div> : null}

              <button
                className="primary-button translate-submit"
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
      </main>
    </AppShell>
  );
}
