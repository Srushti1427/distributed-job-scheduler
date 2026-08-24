import React, { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import { Job, Queue, JobStatus } from "../types";
import { StatusBadge } from "../components/StatusBadge";
import { Modal } from "../components/Modal";
import { Link } from "react-router-dom";
import {
  Briefcase,
  Plus,
  Search,
  Filter,
  Eye,
  XCircle,
  RefreshCw,
} from "lucide-react";

export const JobsPage: React.FC = () => {
  const { project } = useAuth();
  const [queues, setQueues] = useState<Queue[]>([]);
  const [selectedQueueId, setSelectedQueueId] = useState<string>("");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newJobName, setNewJobName] = useState("");
  const [newJobType, setNewJobType] = useState("IMMEDIATE");
  const [newJobPriority, setNewJobPriority] = useState(10);
  const [newJobMaxRetries, setNewJobMaxRetries] = useState(3);
  const [newJobPayload, setNewJobPayload] = useState('{\n  "task": "Data Pipeline Run"\n}');
  const [submitting, setSubmitting] = useState(false);

  const fetchQueues = async () => {
    if (!project) return;
    try {
      const qList = await api.queues.listByProject(project.id);
      setQueues(qList);
      if (qList.length > 0 && !selectedQueueId) {
        setSelectedQueueId(qList[0].id);
      }
    } catch (err) {
      console.error("Failed to fetch queues", err);
    }
  };

  const fetchJobs = async () => {
    if (!selectedQueueId) return;
    try {
      const res = await api.jobs.listByQueue(selectedQueueId, {
        status: statusFilter || undefined,
        limit: 50,
      });
      setJobs(res.jobs);
    } catch (err) {
      console.error("Failed to fetch jobs", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQueues();
  }, [project]);

  useEffect(() => {
    if (selectedQueueId) {
      fetchJobs();
      const interval = setInterval(fetchJobs, 2000); // 2s fast refresh
      return () => clearInterval(interval);
    }
  }, [selectedQueueId, statusFilter]);

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQueueId) return;
    setSubmitting(true);
    try {
      let parsedPayload = {};
      try {
        parsedPayload = JSON.parse(newJobPayload);
      } catch {
        parsedPayload = { raw: newJobPayload };
      }

      await api.jobs.create(selectedQueueId, {
        name: newJobName,
        type: newJobType,
        priority: Number(newJobPriority),
        maxRetries: Number(newJobMaxRetries),
        payload: parsedPayload,
      });

      setIsModalOpen(false);
      setNewJobName("");
      fetchJobs();
    } catch (err: any) {
      alert(err.message || "Failed to create job");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelJob = async (jobId: string) => {
    if (!confirm("Are you sure you want to cancel this active job?")) return;
    try {
      await api.jobs.cancel(jobId);
      fetchJobs();
    } catch (err: any) {
      alert(err.message || "Failed to cancel job");
    }
  };

  const filteredJobs = jobs.filter((j) =>
    j.name.toLowerCase().includes(searchQuery.toLowerCase()) || j.id.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-wide">Jobs Management</h1>
          <p className="text-xs text-gray-400 mt-1">Submit, monitor, and manage job executions across queues</p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          disabled={!selectedQueueId}
          className="px-4 py-2.5 bg-gradient-to-r from-blue-600 to-emerald-600 hover:from-blue-500 hover:to-emerald-500 text-white font-semibold text-xs rounded-xl shadow-lg shadow-blue-500/20 flex items-center gap-2 transition-all disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          Submit New Job
        </button>
      </div>

      {/* Queue & Status Filter Toolbar */}
      <div className="glass-panel p-4 rounded-2xl border border-gray-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {/* Queue Selector */}
          <div className="text-xs">
            <span className="text-gray-400 font-medium mr-2">Queue:</span>
            <select
              value={selectedQueueId}
              onChange={(e) => setSelectedQueueId(e.target.value)}
              className="bg-gray-900 border border-gray-800 text-white font-semibold px-3 py-1.5 rounded-lg focus:outline-none"
            >
              {queues.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.name} (Limit: {q.concurrencyLimit})
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div className="text-xs flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-gray-400" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-gray-900 border border-gray-800 text-gray-200 px-3 py-1.5 rounded-lg focus:outline-none"
            >
              <option value="">All Statuses</option>
              <option value="QUEUED">QUEUED</option>
              <option value="RUNNING">RUNNING</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="FAILED">FAILED</option>
              <option value="SCHEDULED">SCHEDULED</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-gray-500 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search job name or ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-gray-900 border border-gray-800 rounded-lg text-xs text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {/* Jobs Table */}
      <div className="glass-panel rounded-2xl border border-gray-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-900/70 text-gray-400 uppercase tracking-wider font-semibold border-b border-gray-800">
              <tr>
                <th className="px-6 py-3.5">Job Name</th>
                <th className="px-6 py-3.5">Type</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5">Priority</th>
                <th className="px-6 py-3.5">Attempts</th>
                <th className="px-6 py-3.5">Scheduled At</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60 text-gray-300">
              {filteredJobs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-gray-500">
                    No jobs found for selected criteria.
                  </td>
                </tr>
              ) : (
                filteredJobs.map((j) => (
                  <tr key={j.id} className="hover:bg-gray-800/30 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-semibold text-white">{j.name}</div>
                      <div className="font-mono text-[10px] text-gray-500">{j.id}</div>
                    </td>
                    <td className="px-6 py-4 font-mono text-xs">{j.type}</td>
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
                    <td className="px-6 py-4 text-right space-x-2">
                      <Link
                        to={`/jobs/${j.id}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-gray-800 hover:bg-gray-700 text-gray-200 rounded-lg text-xs font-medium transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" /> View Details
                      </Link>
                      {["QUEUED", "RUNNING", "SCHEDULED"].includes(j.status) && (
                        <button
                          onClick={() => handleCancelJob(j.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 rounded-lg text-xs font-medium border border-rose-500/20 transition-colors"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Job Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Submit New Job">
        <form onSubmit={handleCreateJob} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-300 mb-1">Job Name</label>
            <input
              type="text"
              required
              value={newJobName}
              onChange={(e) => setNewJobName(e.target.value)}
              className="w-full px-3 py-2 bg-gray-900 border border-gray-800 rounded-xl text-sm text-white focus:outline-none focus:border-blue-500"
              placeholder="Generate Sales PDF"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1">Job Type</label>
              <select
                value={newJobType}
                onChange={(e) => setNewJobType(e.target.value)}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-800 rounded-xl text-sm text-white focus:outline-none"
              >
                <option value="IMMEDIATE">IMMEDIATE</option>
                <option value="DELAYED">DELAYED</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1">Priority Tier</label>
              <input
                type="number"
                value={newJobPriority}
                onChange={(e) => setNewJobPriority(Number(e.target.value))}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-800 rounded-xl text-sm text-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-300 mb-1">Max Retries</label>
            <input
              type="number"
              value={newJobMaxRetries}
              onChange={(e) => setNewJobMaxRetries(Number(e.target.value))}
              className="w-full px-3 py-2 bg-gray-900 border border-gray-800 rounded-xl text-sm text-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-300 mb-1">Payload (JSON)</label>
            <textarea
              rows={4}
              value={newJobPayload}
              onChange={(e) => setNewJobPayload(e.target.value)}
              className="w-full px-3 py-2 bg-gray-900 border border-gray-800 rounded-xl text-xs font-mono text-emerald-400 focus:outline-none"
            ></textarea>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 bg-gray-800 text-gray-300 rounded-xl text-xs font-semibold hover:bg-gray-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-blue-500/20"
            >
              {submitting ? "Submitting..." : "Submit Job"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
