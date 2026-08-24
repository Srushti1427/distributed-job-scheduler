import React, { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { api } from "../services/api";
import { Queue, Job } from "../types";
import { StatusBadge } from "../components/StatusBadge";
import {
  Layers,
  ArrowLeft,
  Sliders,
  Play,
  Pause,
  Clock,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

export const QueueDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [queue, setQueue] = useState<Queue | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchQueueData = async () => {
    if (!id) return;
    try {
      const q = await api.queues.getById(id);
      setQueue(q);
      const res = await api.jobs.listByQueue(id, { limit: 50 });
      setJobs(res.jobs);
    } catch (err) {
      console.error("Error fetching queue details:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQueueData();
    const interval = setInterval(fetchQueueData, 2000);
    return () => clearInterval(interval);
  }, [id]);

  if (loading && !queue) {
    return <div className="p-8 text-center text-gray-400 font-medium">Loading queue telemetry...</div>;
  }

  if (!queue) {
    return <div className="p-8 text-center text-gray-400">Queue not found.</div>;
  }

  const runningCount = jobs.filter((j) => ["CLAIMED", "RUNNING"].includes(j.status)).length;
  const availableSlots = Math.max(0, queue.concurrencyLimit - runningCount);
  const concurrencyPct = Math.min(100, Math.round((runningCount / queue.concurrencyLimit) * 100));

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex items-center gap-4">
        <Link to="/queues" className="p-2 text-gray-400 hover:text-white rounded-xl hover:bg-gray-800 transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-white tracking-wide">{queue.name}</h1>
            <span
              className={`px-2.5 py-1 text-xs font-bold rounded-full border uppercase ${
                queue.isPaused
                  ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
                  : "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
              }`}
            >
              {queue.isPaused ? "PAUSED" : "ACTIVE"}
            </span>
          </div>
          <p className="text-xs font-mono text-gray-400 mt-1">ID: {queue.id}</p>
        </div>
      </div>

      {/* Concurrency Limit Progress Bar Card */}
      <div className="glass-panel p-6 rounded-2xl border border-gray-800 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-blue-400" />
            Queue Concurrency Cap & Capacity
          </h3>
          <span className="text-xs font-mono text-gray-400">
            {runningCount} / {queue.concurrencyLimit} Running Jobs
          </span>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-gray-900 rounded-full h-3 overflow-hidden p-0.5 border border-gray-800">
          <div
            className="bg-gradient-to-r from-blue-500 to-emerald-400 h-full rounded-full transition-all duration-500"
            style={{ width: `${concurrencyPct}%` }}
          ></div>
        </div>

        <div className="grid grid-cols-3 gap-4 text-center text-xs pt-2">
          <div className="p-3 bg-gray-900/60 rounded-xl border border-gray-800">
            <span className="text-gray-500 block">Concurrency Limit</span>
            <span className="text-lg font-bold text-white font-mono">{queue.concurrencyLimit}</span>
          </div>
          <div className="p-3 bg-gray-900/60 rounded-xl border border-gray-800">
            <span className="text-gray-500 block">Active Executions</span>
            <span className="text-lg font-bold text-blue-400 font-mono">{runningCount}</span>
          </div>
          <div className="p-3 bg-gray-900/60 rounded-xl border border-gray-800">
            <span className="text-gray-500 block">Available Slots</span>
            <span className="text-lg font-bold text-emerald-400 font-mono">{availableSlots}</span>
          </div>
        </div>
      </div>

      {/* Jobs List Table */}
      <div className="glass-panel rounded-2xl border border-gray-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-800">
          <h3 className="text-sm font-semibold text-white">Queue Jobs ({jobs.length})</h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-900/70 text-gray-400 uppercase tracking-wider font-semibold border-b border-gray-800">
              <tr>
                <th className="px-6 py-3.5">Job Name</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5">Priority</th>
                <th className="px-6 py-3.5">Attempts</th>
                <th className="px-6 py-3.5">Scheduled At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60 text-gray-300">
              {jobs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                    No jobs currently queued in this queue.
                  </td>
                </tr>
              ) : (
                jobs.map((j) => (
                  <tr key={j.id} className="hover:bg-gray-800/30 transition-colors">
                    <td className="px-6 py-4 font-semibold text-white">{j.name}</td>
                    <td className="px-6 py-4">
                      <StatusBadge status={j.status} />
                    </td>
                    <td className="px-6 py-4 font-mono font-bold text-blue-400">{j.priority}</td>
                    <td className="px-6 py-4 font-mono">
                      {j.attemptCount} / {j.maxRetries}
                    </td>
                    <td className="px-6 py-4 font-mono text-gray-400">
                      {new Date(j.scheduledAt).toLocaleTimeString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
