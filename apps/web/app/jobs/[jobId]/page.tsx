"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";

import { AppShell } from "../../../components/app-shell";
import { JobProgress } from "../../../components/job-progress";
import { API_BASE_URL, Job, JobEvent, User, apiFetch, apiUrl } from "../../../lib/api";

export default function JobPage() {
  const params = useParams<{ jobId: string }>();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [previewMode, setPreviewMode] = useState<"dual" | "mono">("dual");

  useEffect(() => {
    async function loadPage() {
      try {
        const [me, jobData] = await Promise.all([
          apiFetch<User>("/auth/me"),
          apiFetch<Job>(`/jobs/${params.jobId}`)
        ]);
        setUser(me);
        setJob(jobData);
        if (!jobData.dual_pdf_ready && jobData.mono_pdf_ready) {
          setPreviewMode("mono");
        }
      } catch {
        router.push("/login");
      }
    }
    if (params.jobId) {
      void loadPage();
    }
  }, [params.jobId]);

  useEffect(() => {
    if (!params.jobId) return;
    const source = new EventSource(apiUrl(`/jobs/${params.jobId}/stream`), {
      withCredentials: true
    });
    source.onmessage = async (message) => {
      if (!message.data) return;
      const data = JSON.parse(message.data) as JobEvent | { type: string };
      if ("type" in data && data.type === "heartbeat") return;
      setJob((current) =>
        current
          ? {
              ...current,
              events: [...current.events, data as JobEvent]
            }
          : current
      );
      const fresh = await apiFetch<Job>(`/jobs/${params.jobId}`);
      setJob(fresh);
      if (fresh.status === "completed" && !fresh.dual_pdf_ready && fresh.mono_pdf_ready) {
        setPreviewMode("mono");
      }
      if (fresh.status === "completed" || fresh.status === "failed") {
        source.close();
      }
    };
    return () => source.close();
  }, [params.jobId]);

  const previewUrl = useMemo(() => {
    if (!job) return "";
    if (previewMode === "dual" && job.dual_pdf_ready) {
      return apiUrl(`/jobs/${job.id}/download/dual?inline=1`);
    }
    if (job.mono_pdf_ready) {
      return apiUrl(`/jobs/${job.id}/download/mono?inline=1`);
    }
    return "";
  }, [job, previewMode]);

  if (!job) {
    return (
      <AppShell>
        <div className="panel">
          <div className="panel-inner empty-state">正在加载任务详情...</div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      actions={
        <>
          <button className="secondary-button" onClick={() => router.push("/")}>
            返回首页
          </button>
          <button className="top-pill" onClick={() => router.push("/profile")}>
            {user?.display_name || "个人中心"}
          </button>
          {job.dual_pdf_ready ? (
            <a className="primary-button" href={apiUrl(`/jobs/${job.id}/download/dual`)}>
              下载双语 PDF
            </a>
          ) : null}
          {job.mono_pdf_ready ? (
            <a className="primary-button" href={apiUrl(`/jobs/${job.id}/download/mono`)}>
              下载仅译文 PDF
            </a>
          ) : null}
        </>
      }
    >
      <section className="job-grid">
        <JobProgress job={job} />
        <div className="panel preview-shell">
          <div className="panel-inner" style={{ minHeight: 760 }}>
            <div className="section-header">
              <div>
                <div className="eyebrow">PDF 结果</div>
                <h2 style={{ margin: "8px 0 0", fontSize: 30 }}>
                  {job.status === "completed" ? "翻译结果预览" : "等待 BabelDOC 输出 PDF"}
                </h2>
              </div>
              <div className="preview-toggle">
                <button
                  className={previewMode === "dual" ? "primary-button" : "secondary-button"}
                  disabled={!job.dual_pdf_ready}
                  onClick={() => setPreviewMode("dual")}
                >
                  双语对照
                </button>
                <button
                  className={previewMode === "mono" ? "primary-button" : "secondary-button"}
                  disabled={!job.mono_pdf_ready}
                  onClick={() => setPreviewMode("mono")}
                >
                  仅译文
                </button>
              </div>
            </div>
            {job.error_message ? (
              <div className="status-chip failed" style={{ marginTop: 18 }}>
                {job.error_message}
              </div>
            ) : null}
            {previewUrl ? (
              <iframe title="pdf-preview" className="pdf-frame" src={previewUrl} style={{ marginTop: 20 }} />
            ) : (
              <div className="empty-state">任务尚未完成，生成好的 PDF 会自动在这里展示。</div>
            )}
          </div>
        </div>
      </section>
    </AppShell>
  );
}
