"use client";

import { Job, JobEvent, formatDate, statusLabel } from "../lib/api";

type JobProgressProps = {
  job: Job;
};

export function JobProgress({ job }: JobProgressProps) {
  const steps = job.events.slice(-8).reverse();

  return (
    <div className="panel">
      <div className="panel-inner">
        <div className="section-header">
          <div>
            <div className="eyebrow">任务进度</div>
            <h2 style={{ margin: "8px 0 0", fontSize: 28 }}>{job.upload_name}</h2>
          </div>
          <span className={`status-chip ${job.status === "completed" ? "success" : job.status === "failed" ? "failed" : "running"}`}>
            {statusLabel(job.status)}
          </span>
        </div>

        <div style={{ marginTop: 22 }}>
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${Math.min(job.progress_percent || 0, 100)}%` }} />
          </div>
          <div className="stack-row" style={{ marginTop: 10 }}>
            <strong>{Math.round(job.progress_percent || 0)}%</strong>
            <span className="muted">{job.current_stage}</span>
          </div>
        </div>

        <div className="progress-list" style={{ marginTop: 24 }}>
          {steps.length ? (
            steps.map((event) => (
              <div key={event.id} className="progress-step">
                <div className="stack-row" style={{ justifyContent: "space-between" }}>
                  <strong>{event.stage || event.message || "任务更新"}</strong>
                  <span className="muted">{formatDate(event.created_at)}</span>
                </div>
                <div className="muted" style={{ marginTop: 6 }}>
                  {event.message || "任务状态已更新"}
                </div>
              </div>
            ))
          ) : (
            <div className="progress-step">任务已创建，等待执行。</div>
          )}
        </div>
      </div>
    </div>
  );
}
