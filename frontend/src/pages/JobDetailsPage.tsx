import React, { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { api } from "../services/api";
import { Job, LogLevel } from "../types";
import { StatusBadge } from "../components/StatusBadge";
import {
  Briefcase,
  ArrowLeft,
  Clock,
  History,
  Terminal,
  Cpu,
  AlertCircle,
  FileCode,
  CheckCircle2,
} from "lucide-react";

export const JobDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [job, setJob] = useState<Job | null>(null);
  const [logFilter, setLogFilter] = useState<string>("");
  const [loading, setLoading] = useState(true);

  const fetchJob = async () => {
    if (!id) return;
    try {
      const data = await api.jobs.getById(id);
      setJob(data);
    } catch (err) {
      console.error("Error fetching job details:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJob();
    const interval = setInterval(fetchJob, 2000); // 2s poll
    return () => clearInterval(interval);
  }, [id]);

  if (loading && !job) {
    return <div className="p-8 text-center text-gray-400 font-medium">Loading job telemetry...</div>;
  }

  if (!job) {
    return (
      <div className="p-8 text-center text-gray-400">
        <AlertCircle className="w-8 h-8 text-rose-500 mx-auto mb-2" />
        Job not found.
      </div>
    );
  }

  const filteredLogs = (job.logs || []).filter(
    (l) => !logFilter || l.logLevel === logFilter
  );

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Top Header */}
      <div className="flex items-center gap-4">
        <Link
          to="/jobs"
          className="p-2 text-gray-400 hover:text-white rounded-xl hover:bg-gray-800 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-white tracking-wide">{job.name}</h1>
            <StatusBadge status={job.status} />
          </div>
          <p className="text-xs font-mono text-gray-400 mt-1">ID: {job.id}</p>
        </div>
      </div>

      {/* Grid: Job Metadata & Payload */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Metadata Card */}
        <div className="glass-panel p-6 rounded-2xl border border-gray-800 space-y-4 md:col-span-2">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2 border-b border-gray-800 pb-3">
            <Briefcase className="w-4 h-4 text-blue-400" />
            Job Properties
          </h3>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-xs">
            <div>
              <span className="text-gray-500 block mb-1">Type</span>
              <span className="font-mono text-gray-200 font-semibold">{job.type}</span>
            </div>
            <div>
              <span className="text-gray-500 block mb-1">Queue Name</span>
              <span className="font-semibold text-blue-400">{job.queue?.name || "Standard Queue"}</span>
            </div>
            <div>
              <span className="text-gray-500 block mb-1">Priority Tier</span>
              <span className="font-mono font-bold text-amber-400">{job.priority}</span>
            </div>
            <div>
              <span className="text-gray-500 block mb-1">Attempts</span>
              <span className="font-mono text-gray-200 font-bold">
                {job.attemptCount} / {job.maxRetries}
              </span>
            </div>
            <div>
              <span className="text-gray-500 block mb-1">Scheduled At</span>
              <span className="font-mono text-gray-400">{new Date(job.scheduledAt).toLocaleString()}</span>
            </div>
            <div>
              <span className="text-gray-500 block mb-1">Created At</span>
              <span className="font-mono text-gray-400">{new Date(job.createdAt).toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Payload Card */}
        <div className="glass-panel p-6 rounded-2xl border border-gray-800 space-y-3">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2 border-b border-gray-800 pb-3">
            <FileCode className="w-4 h-4 text-emerald-400" />
            Job Payload
          </h3>
          <pre className="p-3 bg-gray-900/90 rounded-xl text-xs font-mono text-emerald-400 overflow-x-auto border border-gray-800/80 max-h-40">
            {JSON.stringify(job.payload || {}, null, 2)}
          </pre>
        </div>
      </div>

      {/* Execution Attempt History Ledger */}
      <div className="glass-panel rounded-2xl border border-gray-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-violet-400" />
            <h3 className="text-sm font-semibold text-white">Execution History Ledger</h3>
          </div>
          <span className="text-xs text-gray-400">
            {(job.executions || []).length} Attempt Records Preserved
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-900/70 text-gray-400 uppercase tracking-wider font-semibold border-b border-gray-800">
              <tr>
                <th className="px-6 py-3.5">Attempt</th>
                <th className="px-6 py-3.5">Worker Node</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5">Duration</th>
                <th className="px-6 py-3.5">Started At</th>
                <th className="px-6 py-3.5">Error Message</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60 text-gray-300">
              {!job.executions || job.executions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-gray-500">
                    No execution attempts recorded yet.
                  </td>
                </tr>
              ) : (
                job.executions.map((e) => (
                  <tr key={e.id} className="hover:bg-gray-800/30 transition-colors">
                    <td className="px-6 py-4 font-mono font-bold text-violet-400">
                      Attempt #{e.attemptNumber}
                    </td>
                    <td className="px-6 py-4 font-mono text-gray-300">
                      {e.worker?.name || e.workerId || "Worker Node"}
                    </td>
                    <td className="px-6 py-4">
                      <StatusBadge status={e.status} />
                    </td>
                    <td className="px-6 py-4 font-mono text-gray-400">
                      {e.durationMs ? `${e.durationMs}ms` : "-"}
                    </td>
                    <td className="px-6 py-4 font-mono text-gray-400">
                      {new Date(e.startedAt).toLocaleTimeString()}
                    </td>
                    <td className="px-6 py-4 text-rose-400 font-mono text-[11px]">
                      {e.errorMessage || "-"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Job Execution Logs Viewer */}
      <div className="glass-panel rounded-2xl border border-gray-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Terminal className="w-5 h-5 text-emerald-400" />
            <h3 className="text-sm font-semibold text-white">Execution Logs Terminal</h3>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-400">Log Level:</span>
            <select
              value={logFilter}
              onChange={(e) => setLogFilter(e.target.value)}
              className="bg-gray-900 border border-gray-800 text-xs text-gray-200 px-2.5 py-1 rounded-lg focus:outline-none"
            >
              <option value="">ALL LEVELS</option>
              <option value="INFO">INFO</option>
              <option value="WARN">WARN</option>
              <option value="ERROR">ERROR</option>
              <option value="DEBUG">DEBUG</option>
            </select>
          </div>
        </div>

        <div className="p-4 bg-[#090D16] font-mono text-xs max-h-80 overflow-y-auto space-y-2">
          {filteredLogs.length === 0 ? (
            <div className="text-gray-600 text-center py-4">No log records match selected level filter.</div>
          ) : (
            filteredLogs.map((log) => (
              <div key={log.id} className="flex items-start gap-3 hover:bg-gray-900/50 p-1 rounded transition-colors">
                <span className="text-gray-500 shrink-0">
                  [{new Date(log.timestamp).toLocaleTimeString()}]
                </span>
                <span
                  className={`font-bold px-1.5 py-0.5 rounded text-[10px] shrink-0 ${
                    log.logLevel === "ERROR"
                      ? "bg-rose-500/20 text-rose-400"
                      : log.logLevel === "WARN"
                      ? "bg-amber-500/20 text-amber-400"
                      : "bg-blue-500/20 text-blue-400"
                  }`}
                >
                  {log.logLevel}
                </span>
                <span className="text-gray-300 break-all">{log.message}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
