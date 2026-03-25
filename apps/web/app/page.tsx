"use client";

import { ChangeEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { AppShell } from "../components/app-shell";
import { HistoryTable } from "../components/history-table";
import { Job, ProviderCredential, User, apiFetch, apiUrl } from "../lib/api";

type JobsResponse = {
  items: Job[];
  total: number;
};

export default function HomePage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [providerCount, setProviderCount] = useState(0);
  const [verifiedProviderCount, setVerifiedProviderCount] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);

  async function loadPage() {
    try {
      const [me, jobsResponse, providers] = await Promise.all([
        apiFetch<User>("/auth/me"),
        apiFetch<JobsResponse>("/jobs"),
        apiFetch<ProviderCredential[]>("/user/providers")
      ]);
      setUser(me);
      setJobs(jobsResponse.items);
      setProviderCount(providers.filter((item) => item.enabled).length);
      setVerifiedProviderCount(
        providers.filter((item) => item.enabled && item.last_test_status === "success").length
      );
      setError("");
    } catch {
      router.push("/login");
    }
  }

  useEffect(() => {
    void loadPage();
  }, []);

  async function onUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    setUploading(true);
    try {
      const upload = await apiFetch<{ id: string }>("/uploads", {
        method: "POST",
        body: formData
      });
      router.push(`/select/${upload.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "上传失败");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  async function logout() {
    await apiFetch("/auth/logout", { method: "POST" });
    router.push("/login");
  }

  async function deleteJob(jobId: string) {
    await apiFetch(`/jobs/${jobId}`, { method: "DELETE" });
    await loadPage();
  }

  async function batchDelete() {
    if (!selectedIds.length) return;
    await apiFetch("/jobs/batch/delete", {
      method: "POST",
      body: JSON.stringify({ ids: selectedIds })
    });
    setSelectedIds([]);
    await loadPage();
  }

  function toggleSelection(jobId: string) {
    setSelectedIds((current) =>
      current.includes(jobId) ? current.filter((id) => id !== jobId) : [...current, jobId]
    );
  }

  const completedCount = jobs.filter((job) => job.status === "completed").length;

  return (
    <AppShell
      actions={
        <>
          <span className="top-pill">{user?.display_name || "未登录"}</span>
          <button className="secondary-button" onClick={() => router.push("/profile")}>
            个人中心
          </button>
          <button className="ghost-link" onClick={logout}>
            退出
          </button>
        </>
      }
    >
      <section className="hero-grid">
        <div className="panel">
          <div className="panel-inner upload-dropzone">
            <div>
              <div className="upload-icon">PDF</div>
              <div className="eyebrow">BabelDOC Translator</div>
              <h1 className="headline">上传论文或 PDF，直接进入选择翻译服务页面</h1>
              <p className="subcopy">
                支持上传后选择翻译服务、目标语言和输出模式，模型会直接沿用该服务在个人中心的配置。任务状态会实时推送到结果页。
              </p>
              <div className="stack-row" style={{ justifyContent: "center", marginTop: 24 }}>
                <label className="primary-button">
                  {uploading ? "上传中..." : "从本地选择 PDF"}
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    hidden
                    onChange={onUpload}
                    disabled={uploading}
                  />
                </label>
                <button className="secondary-button" onClick={() => router.push("/profile")}>
                  管理翻译服务
                </button>
              </div>
              {error ? <div className="status-chip failed" style={{ marginTop: 18 }}>{error}</div> : null}
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-inner">
            <div className="eyebrow">概览</div>
            <h2 style={{ fontSize: 34, margin: "10px 0 6px" }}>站点中心控制台</h2>
            <p className="subcopy">
              个人中心维护 API Key、Base URL 和模型，首页处理上传和历史任务，结果页提供双语 / 仅译文 PDF 下载。
            </p>
            <div className="stat-card-grid">
              <div className="stat-card">
                <strong>{jobs.length}</strong>
                <span className="muted">历史任务</span>
              </div>
              <div className="stat-card">
                <strong>{completedCount}</strong>
                <span className="muted">已完成</span>
              </div>
              <div className="stat-card">
                <strong>{providerCount}</strong>
                <span className="muted">已启用服务</span>
              </div>
            </div>
            <div className="form-card" style={{ marginTop: 24 }}>
              <div className="section-header">
                <strong>开始前检查</strong>
                <span className="soft-chip">
                  {verifiedProviderCount ? "验证通过" : providerCount ? "待测试" : "待配置"}
                </span>
              </div>
              <p className="subcopy" style={{ marginTop: 12 }}>
                {verifiedProviderCount
                  ? "你已经有测试通过的启用服务，可以直接上传 PDF。"
                  : providerCount
                    ? "你已经启用了翻译服务，但建议先到个人中心点击“点此测试服务”完成校验。"
                    : "请先在个人中心启用至少一个服务商并保存 API Key、Base URL 与模型。"}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="panel" style={{ marginTop: 26 }}>
        <div className="panel-inner">
          <div className="history-toolbar">
            <button className="danger-button" disabled={!selectedIds.length} onClick={batchDelete}>
              删除
            </button>
            <a
              className={`primary-button${selectedIds.length ? "" : " disabled"}`}
              href={selectedIds.length ? apiUrl(`/jobs/batch/download?artifact=mono${selectedIds.map((id) => `&ids=${id}`).join("")}`) : "#"}
              onClick={(event) => {
                if (!selectedIds.length) event.preventDefault();
              }}
            >
              批量下载仅译文 PDF
            </a>
            <a
              className={`primary-button${selectedIds.length ? "" : " disabled"}`}
              href={selectedIds.length ? apiUrl(`/jobs/batch/download?artifact=dual${selectedIds.map((id) => `&ids=${id}`).join("")}`) : "#"}
              onClick={(event) => {
                if (!selectedIds.length) event.preventDefault();
              }}
            >
              批量下载双语 PDF
            </a>
          </div>
          <HistoryTable jobs={jobs} selectedIds={selectedIds} onToggle={toggleSelection} onDelete={deleteJob} />
        </div>
      </section>
    </AppShell>
  );
}
