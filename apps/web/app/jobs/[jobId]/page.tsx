"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";

import { AppShell } from "../../../components/app-shell";
import { JobProgress } from "../../../components/job-progress";
import { Job, JobEvent, User, apiFetch, apiUrl } from "../../../lib/api";

const TERMINAL_JOB_STATUSES = new Set(["completed", "failed", "expired"]);

export default function JobPage() {
  const params = useParams<{ jobId: string }>();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [previewMode, setPreviewMode] = useState<"dual" | "mono">("dual");
  const jobStatus = job?.status;
  const shouldStream = Boolean(jobStatus && !TERMINAL_JOB_STATUSES.has(jobStatus));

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
  }, [params.jobId, router]);

  useEffect(() => {
    if (!params.jobId || !shouldStream) return;
    const source = new EventSource(apiUrl(`/jobs/${params.jobId}/stream`), {
      withCredentials: true
    });
    source.onmessage = (message) => {
      if (!message.data) return;
      const data = JSON.parse(message.data) as JobEvent | { type: string };
      if ("type" in data && data.type === "heartbeat") return;
      const event = data as JobEvent;
      setJob((current) =>
        current
          ? {
              ...current,
              status: event.status || current.status,
              progress_percent:
                typeof event.overall_progress === "number"
                  ? event.overall_progress
                  : current.progress_percent,
              current_stage: event.stage || current.current_stage,
              current_message: event.message || current.current_message,
              events: [...current.events.filter((item) => item.id !== event.id), event].slice(-20)
            }
          : current
      );

      if (TERMINAL_JOB_STATUSES.has(event.status)) {
        void apiFetch<Job>(`/jobs/${params.jobId}`)
          .then((fresh) => {
            setJob(fresh);
            if (fresh.status === "completed" && !fresh.dual_pdf_ready && fresh.mono_pdf_ready) {
              setPreviewMode("mono");
            }
          })
          .catch(() => undefined);
        source.close();
      }
    };
    source.onerror = () => {
      source.close();
    };
    return () => source.close();
  }, [params.jobId, shouldStream]);

  useEffect(() => {
    if (!params.jobId || TERMINAL_JOB_STATUSES.has(job?.status || "")) return;
    const timer = window.setInterval(() => {
      void apiFetch<Job>(`/jobs/${params.jobId}`)
        .then((fresh) => {
          setJob(fresh);
          if (fresh.status === "completed" && !fresh.dual_pdf_ready && fresh.mono_pdf_ready) {
            setPreviewMode("mono");
          }
        })
        .catch(() => undefined);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [params.jobId, job?.status]);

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
      <AppShell showNav={false} actions={<button className="top-pill">问题反馈</button>}>
        <main className="progress-page">
          <div className="progress-center">
            <div className="progress-bar">
              <div className="progress-fill" style={{ width: "18%" }} />
            </div>
            <div className="progress-title">正在加载任务...</div>
          </div>
        </main>
      </AppShell>
    );
  }

  if (job.status !== "completed") {
    if (job.status === "expired") {
      return (
        <AppShell
          showNav={false}
          actions={
            <button className="top-pill" onClick={() => router.push("/")}>
              返回首页
            </button>
          }
        >
          <main className="progress-page">
            <div className="progress-center">
              <div className="status-chip expired">已过期</div>
              <div className="progress-title">文件已按保留规则从服务器删除</div>
              <div className="progress-file">{job.upload_name}</div>
            </div>
          </main>
        </AppShell>
      );
    }
    return (
      <AppShell
        showNav={false}
        actions={
          <>
            <button className="top-pill" onClick={() => router.push("/")}>
              返回首页
            </button>
            <button className="top-pill" onClick={() => router.push("/profile")}>
              {user?.display_name || "个人中心"}
            </button>
            <button className="top-pill">问题反馈</button>
          </>
        }
      >
        <main className="progress-page">
          <JobProgress job={job} />
        </main>
      </AppShell>
    );
  }

  return (
    <AppShell
      showNav={false}
      center={
        <div className="preview-toggle" role="tablist" aria-label="PDF 结果版本">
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
      }
      actions={
        <>
          <button className="top-pill">问题反馈</button>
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
      <main className="pdf-result-shell">
        <div className="pdf-meta-bar">
          <span>☰</span>
          <span>{job.upload_name}</span>
          <span>1 / {job.page_count || 1}</span>
          <span>{previewMode === "dual" ? "双语对照" : "仅译文"}</span>
        </div>
        {previewUrl ? (
          <iframe title="pdf-preview" className="pdf-frame" src={previewUrl} />
        ) : (
          <div className="empty-state">当前版本尚未生成 PDF。</div>
        )}
      </main>
    </AppShell>
  );
}
