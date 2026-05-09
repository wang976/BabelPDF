"use client";

import { Job, statusLabel } from "../lib/api";

type JobProgressProps = {
  job: Job;
};

export function JobProgress({ job }: JobProgressProps) {
  const progress = Math.min(Math.max(job.progress_percent || 0, 0), 100);
  const progressText = progress.toFixed(2);
  const stage = job.error_message ? "翻译失败" : job.current_stage || job.current_message || statusLabel(job.status);

  return (
    <div className="progress-center">
      <div
        className="progress-bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress)}
        aria-label="翻译进度"
      >
        <div className="progress-fill" style={{ width: `${progress}%` }} />
      </div>
      <div className="progress-title">
        {stage}... {progressText}%
      </div>
      <div className="progress-file">{job.upload_name}</div>
      {job.error_message ? (
        <div className="status-chip failed" style={{ marginTop: 18 }}>
          {job.error_message}
        </div>
      ) : null}
    </div>
  );
}
