"use client";

import Link from "next/link";
import { Job, apiUrl, formatDate, formatUsage, statusLabel } from "../lib/api";

type HistoryTableProps = {
  jobs: Job[];
  selectedIds: string[];
  onToggle: (jobId: string) => void;
  onDelete: (jobId: string) => void;
};

function statusClass(status: string): string {
  if (status === "completed") return "status-chip success";
  if (status === "failed") return "status-chip failed";
  if (status === "expired") return "status-chip expired";
  return "status-chip running";
}

export function HistoryTable({
  jobs,
  selectedIds,
  onToggle,
  onDelete
}: HistoryTableProps) {
  if (!jobs.length) {
    return <div className="empty-state">还没有翻译历史，先上传一个 PDF 开始。</div>;
  }

  return (
    <div className="history-table-wrap">
      <table className="history-table">
        <thead>
          <tr>
            <th className="checkbox-cell" />
            <th>文档名称</th>
            <th>创建时间</th>
            <th>翻译页数</th>
            <th>翻译服务</th>
            <th>额度使用</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((job) => (
            <tr key={job.id}>
              <td className="checkbox-cell">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(job.id)}
                  onChange={() => onToggle(job.id)}
                />
              </td>
              <td>{job.upload_name}</td>
              <td>{formatDate(job.created_at)}</td>
              <td>{job.page_count}</td>
              <td>{job.provider_label}</td>
              <td>{formatUsage(job)}</td>
              <td>
                <span className={statusClass(job.status)}>{statusLabel(job.status)}</span>
              </td>
              <td>
                <div className="actions-row">
                  {job.status !== "expired" ? (
                    <Link href={`/jobs/${job.id}`} className="soft-chip">
                      查看
                    </Link>
                  ) : null}
                  {job.status !== "expired" && job.dual_pdf_ready ? (
                    <a href={apiUrl(`/jobs/${job.id}/download/dual`)} className="soft-chip">
                      双语
                    </a>
                  ) : null}
                  {job.status !== "expired" && job.mono_pdf_ready ? (
                    <a href={apiUrl(`/jobs/${job.id}/download/mono`)} className="soft-chip">
                      仅译文
                    </a>
                  ) : null}
                  {job.status !== "running" ? (
                    <button className="soft-chip danger" onClick={() => onDelete(job.id)}>
                      删除
                    </button>
                  ) : null}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
