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

const PAGE_SIZE = 10;

export default function HomePage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);

  async function loadPage(pageNumber = page) {
    try {
      const offset = (pageNumber - 1) * PAGE_SIZE;
      const [me, jobsResponse, providers] = await Promise.all([
        apiFetch<User>("/auth/me"),
        apiFetch<JobsResponse>(`/jobs?limit=${PAGE_SIZE}&offset=${offset}`),
        apiFetch<ProviderCredential[]>("/user/providers")
      ]);
      setUser(me);
      setJobs(jobsResponse.items);
      setTotal(jobsResponse.total);
      if (!providers.some((item) => item.enabled)) {
        setError("请先在个人中心启用至少一个翻译服务。");
      } else {
        setError("");
      }
    } catch {
      router.push("/login");
    }
  }

  useEffect(() => {
    void loadPage(page);
  }, [page]);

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
    await loadPage(page);
  }

  async function batchDelete() {
    if (!selectedIds.length) return;
    await apiFetch("/jobs/batch/delete", {
      method: "POST",
      body: JSON.stringify({ ids: selectedIds })
    });
    setSelectedIds([]);
    await loadPage(page);
  }

  function toggleSelection(jobId: string) {
    setSelectedIds((current) =>
      current.includes(jobId) ? current.filter((id) => id !== jobId) : [...current, jobId]
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const selectedJobs = jobs.filter((job) => selectedIds.includes(job.id));
  const monoDownloadIds = selectedJobs
    .filter((job) => job.status !== "expired" && job.mono_pdf_ready)
    .map((job) => job.id);
  const dualDownloadIds = selectedJobs
    .filter((job) => job.status !== "expired" && job.dual_pdf_ready)
    .map((job) => job.id);

  return (
    <AppShell
      actions={
        <>
          <button className="top-pill" onClick={() => router.push("/profile")}>
            个人中心
          </button>
          <span className="top-pill">◎ 简体中文</span>
          <button className="ghost-link" onClick={logout}>
            退出
          </button>
        </>
      }
    >
      <div className="announcement home-announcement">
        <span className="announcement-dot" />
        <span>🎉 上新 Kimi + Qwen & Kimi + DeepSeek，</span>
        <a href="#history">点击查看详情</a>
      </div>

      <main className="page-main home-main">
        <section className="workspace">
          <div className="workspace-dashed upload-workspace">
            <div>
              <div className="upload-tabs" role="tablist" aria-label="翻译模式">
                <button type="button" className="upload-tab active">翻译单个文件</button>
                <button type="button" className="upload-tab">批量翻译</button>
              </div>
              <label className="primary-button upload-button">
                {uploading ? "上传中..." : "上传文件并翻译"}
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  hidden
                  onChange={onUpload}
                  disabled={uploading}
                />
              </label>
              <div className="upload-copy">
                点击上传文件或把本地文件拖到这里（免费用户单次 PDF 文件最多允许 166 页，会员单次最多 5000 页，超出可在下一步指定页数范围）
              </div>
              <div className="upload-warning">
                当前功能还在实验阶段，<span className="pink">单个文件不超过 500MB，不支持扫描文件（包括 OCR 版），与扫描版相关的反馈暂不受理，当前阶段无法提供快速反馈处理服务。</span>
                为持续提升服务质量，本功能将收集您上传的文件内容及翻译过程中的错误日志。当前版本：0.6.0
              </div>
              {error ? <div className="status-chip failed" style={{ marginTop: 20 }}>{error}</div> : null}
            </div>
          </div>
        </section>

        <section id="history" className="history-section">
          <div className="history-toolbar">
            <button className="danger-button" disabled={!selectedIds.length} onClick={batchDelete}>
              删除
            </button>
            <a
              className={`primary-button${monoDownloadIds.length ? "" : " disabled"}`}
              href={monoDownloadIds.length ? apiUrl(`/jobs/batch/download?artifact=mono${monoDownloadIds.map((id) => `&ids=${id}`).join("")}`) : "#"}
              onClick={(event) => {
                if (!monoDownloadIds.length) event.preventDefault();
              }}
            >
              批量下载仅译文 PDF
            </a>
            <a
              className={`primary-button${dualDownloadIds.length ? "" : " disabled"}`}
              href={dualDownloadIds.length ? apiUrl(`/jobs/batch/download?artifact=dual${dualDownloadIds.map((id) => `&ids=${id}`).join("")}`) : "#"}
              onClick={(event) => {
                if (!dualDownloadIds.length) event.preventDefault();
              }}
            >
              批量下载双语 PDF
            </a>
          </div>
          <HistoryTable jobs={jobs} selectedIds={selectedIds} onToggle={toggleSelection} onDelete={deleteJob} />
          <div className="pagination" aria-label="翻译历史分页">
            <span>共 {total} 条</span>
            <button className="page-button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>
              ‹
            </button>
            {Array.from({ length: Math.min(totalPages, 5) }, (_, index) => index + 1).map((pageNumber) => (
              <button
                key={pageNumber}
                className={`page-button${pageNumber === page ? " active" : ""}`}
                onClick={() => setPage(pageNumber)}
              >
                {pageNumber}
              </button>
            ))}
            <button
              className="page-button"
              disabled={page >= totalPages}
              onClick={() => setPage((current) => current + 1)}
            >
              ›
            </button>
            <span>10 条/页</span>
          </div>
        </section>
      </main>

      <section className="intro-section">
        <h2>BabelPDF翻译: <span className="pink">无损排版，海量额度</span></h2>
        <p>
          BabelPDF翻译基于 BabelDOC 的智能 PDF 翻译能力，采用先进的排版保持技术，为您提供专业级的双语对照翻译体验。无论是前沿学术论文，还是商业分析报告，BabelPDF翻译都能帮您轻松跨越语言藩篱，同时完美呈现原文档的精致排版。
        </p>
        <p>
          BabelDOC 已正式开源，项目托管于{" "}
          <a
            className="pink text-link"
            href="https://github.com/funstory-ai/BabelDOC"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
          。欢迎访问项目仓库，为我们点亮一颗 Star，共同支持这个开源项目！
        </p>
      </section>
    </AppShell>
  );
}
