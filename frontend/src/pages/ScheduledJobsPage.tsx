import React, { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import { Job, Queue } from "../types";
import { StatusBadge } from "../components/StatusBadge";
import { Calendar, Clock, RefreshCw } from "lucide-react";

export const ScheduledJobsPage: React.FC = () => {
  const { project } = useAuth();
  const [queues, setQueues] = useState<Queue[]>([]);
  const [scheduledJobs, setScheduledJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchScheduledJobs = async () => {
    if (!project) return;
    try {
      const qList = await api.queues.listByProject(project.id);
      setQueues(qList);
      let allScheduled: Job[] = [];
      for (const q of qList) {
        const res = await api.jobs.listByQueue(q.id, { status: "SCHEDULED" });
        allScheduled = [...allScheduled, ...res.jobs];
      }
      setScheduledJobs(allScheduled);
    } catch (err) {
      console.error("Failed to fetch scheduled jobs:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchScheduledJobs();
    const interval = setInterval(fetchScheduledJobs, 3000);
    return () => clearInterval(interval);
  }, [project]);

  if (loading && scheduledJobs.length === 0) {
    return <div className="p-8 text-center text-gray-400 font-medium">Loading scheduled jobs...</div>;
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-wide">Scheduled & Recurring Jobs</h1>
          <p className="text-xs text-gray-400 mt-1">
            Jobs scheduled for future dispatch by the Scheduler Daemon
          </p>
        </div>

        <button
          onClick={fetchScheduledJobs}
          className="p-2 text-gray-400 hover:text-white rounded-xl hover:bg-gray-800 transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      <div className="glass-panel rounded-2xl border border-gray-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-900/70 text-gray-400 uppercase tracking-wider font-semibold border-b border-gray-800">
              <tr>
                <th className="px-6 py-3.5">Job Name</th>
                <th className="px-6 py-3.5">Job ID</th>
                <th className="px-6 py-3.5">Type</th>
                <th className="px-6 py-3.5">Priority</th>
                <th className="px-6 py-3.5">Scheduled Dispatch Time</th>
                <th className="px-6 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60 text-gray-300">
              {scheduledJobs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-gray-500">
                    No scheduled jobs currently waiting for promotion.
                  </td>
                </tr>
              ) : (
                scheduledJobs.map((j) => (
                  <tr key={j.id} className="hover:bg-gray-800/30 transition-colors">
                    <td className="px-6 py-4 font-semibold text-white">{j.name}</td>
                    <td className="px-6 py-4 font-mono text-gray-400">{j.id}</td>
                    <td className="px-6 py-4 font-mono text-xs">{j.type}</td>
                    <td className="px-6 py-4 font-mono font-bold text-amber-400">{j.priority}</td>
                    <td className="px-6 py-4 font-mono text-emerald-400 font-bold">
                      {new Date(j.scheduledAt).toLocaleString()}
                    </td>
                    <td className="px-6 py-4">
                      <StatusBadge status={j.status} />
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
