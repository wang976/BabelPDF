"use client";

import { Job, JobEvent, formatDate, statusLabel } from "../lib/api";

type JobProgressProps = {
  job: Job;
};

export function JobProgress({ job }: JobProgressProps) {
  const steps = job.events.slice(-8).reverse();

  return (
    <div className="progress-center">
      <div className="progress-bar">
        <div className="progress-fill" style={{ width: `${Math.min(job.progress_percent || 0, 100)}%` }} />
      </div>
      <div className="progress-title">
        {job.current_stage || statusLabel(job.status)}... {Math.round(job.progress_percent || 0)}%
      </div>
      <div className="progress-file">{job.upload_name}</div>
      {job.error_message ? (
        <div className="status-chip failed" style={{ marginTop: 18 }}>
          {job.error_message}
        </div>
      ) : null}

      <div className="progress-list">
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
  );
}
