import React from "react";
import { JobStatus, WorkerStatus, ExecutionStatus } from "../types";

export const StatusBadge: React.FC<{ status: JobStatus | WorkerStatus | ExecutionStatus | string }> = ({ status }) => {
  const getColors = () => {
    switch (status) {
      case "COMPLETED":
      case "IDLE":
        return "bg-emerald-500/10 text-emerald-400 border-emerald-500/30";
      case "RUNNING":
      case "BUSY":
        return "bg-blue-500/10 text-blue-400 border-blue-500/30 animate-pulse";
      case "CLAIMED":
      case "SCHEDULED":
        return "bg-violet-500/10 text-violet-400 border-violet-500/30";
      case "QUEUED":
        return "bg-amber-500/10 text-amber-400 border-amber-500/30";
      case "FAILED":
      case "OFFLINE":
        return "bg-rose-500/10 text-rose-400 border-rose-500/30";
      case "DRAINING":
      case "CANCELLED":
        return "bg-gray-500/10 text-gray-400 border-gray-500/30";
      default:
        return "bg-gray-500/10 text-gray-400 border-gray-500/30";
    }
  };

  return (
    <span className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${getColors()} tracking-wider uppercase inline-flex items-center gap-1.5`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
      {status}
    </span>
  );
};
