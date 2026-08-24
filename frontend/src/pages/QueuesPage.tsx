import React, { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import { Queue } from "../types";
import { Modal } from "../components/Modal";
import { Link } from "react-router-dom";
import {
  Layers,
  Plus,
  Pause,
  Play,
  Eye,
  Sliders,
  CheckCircle2,
} from "lucide-react";

export const QueuesPage: React.FC = () => {
  const { project } = useAuth();
  const [queues, setQueues] = useState<Queue[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [queueName, setQueueName] = useState("");
  const [defaultPriority, setDefaultPriority] = useState(5);
  const [concurrencyLimit, setConcurrencyLimit] = useState(10);
  const [submitting, setSubmitting] = useState(false);

  const fetchQueues = async () => {
    if (!project) return;
    try {
      const qList = await api.queues.listByProject(project.id);
      setQueues(qList);
    } catch (err) {
      console.error("Failed to fetch queues:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQueues();
    const interval = setInterval(fetchQueues, 3000);
    return () => clearInterval(interval);
  }, [project]);

  const handleCreateQueue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setSubmitting(true);
    try {
      await api.queues.create(project.id, {
        name: queueName,
        defaultPriority: Number(defaultPriority),
        concurrencyLimit: Number(concurrencyLimit),
      });
      setIsModalOpen(false);
      setQueueName("");
      fetchQueues();
    } catch (err: any) {
      alert(err.message || "Failed to create queue");
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePause = async (queue: Queue) => {
    try {
      if (queue.isPaused) {
        await api.queues.resume(queue.id);
      } else {
        await api.queues.pause(queue.id);
      }
      fetchQueues();
    } catch (err: any) {
      alert(err.message || "Failed to toggle queue pause state");
    }
  };

  if (loading && queues.length === 0) {
    return <div className="p-8 text-center text-gray-400 font-medium">Loading project queues...</div>;
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-wide">Queue Configuration</h1>
          <p className="text-xs text-gray-400 mt-1">Configure concurrency limits, priorities, and control pause states</p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          disabled={!project}
          className="px-4 py-2.5 bg-gradient-to-r from-blue-600 to-emerald-600 hover:from-blue-500 hover:to-emerald-500 text-white font-semibold text-xs rounded-xl shadow-lg shadow-blue-500/20 flex items-center gap-2 transition-all disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          Create New Queue
        </button>
      </div>

      {/* Queue Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {queues.length === 0 ? (
          <div className="col-span-full p-8 text-center glass-panel rounded-2xl text-gray-500">
            No queues found in active project. Click "Create New Queue" to start.
          </div>
        ) : (
          queues.map((q) => (
            <div
              key={q.id}
              className="glass-panel p-6 rounded-2xl border border-gray-800 space-y-4 hover:border-gray-700 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-base font-bold text-white tracking-wide">{q.name}</h3>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold rounded-full border tracking-wider uppercase ${
                      q.isPaused
                        ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
                        : "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                    }`}
                  >
                    {q.isPaused ? "PAUSED" : "ACTIVE"}
                  </span>
                </div>

                <div className="space-y-2 text-xs text-gray-400 mt-4">
                  <div className="flex justify-between border-b border-gray-800/60 pb-2">
                    <span>Concurrency Cap:</span>
                    <span className="font-mono font-bold text-blue-400">{q.concurrencyLimit} Slots</span>
                  </div>
                  <div className="flex justify-between border-b border-gray-800/60 pb-2">
                    <span>Default Priority:</span>
                    <span className="font-mono font-bold text-amber-400">{q.defaultPriority}</span>
                  </div>
                  <div className="flex justify-between border-b border-gray-800/60 pb-2">
                    <span>Total Jobs Queued:</span>
                    <span className="font-mono text-gray-200">{q._count?.jobs || 0} Jobs</span>
                  </div>
                </div>
              </div>

              {/* Actions Toolbar */}
              <div className="pt-4 border-t border-gray-800/60 flex items-center justify-between gap-2">
                <Link
                  to={`/queues/${q.id}`}
                  className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" /> Details
                </Link>

                <button
                  onClick={() => handleTogglePause(q)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                    q.isPaused
                      ? "bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border-emerald-500/30"
                      : "bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border-amber-500/30"
                  }`}
                >
                  {q.isPaused ? (
                    <>
                      <Play className="w-3.5 h-3.5" /> Resume Queue
                    </>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5" /> Pause Queue
                    </>
                  )}
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Create Queue Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Create New Queue">
        <form onSubmit={handleCreateQueue} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-300 mb-1">Queue Name</label>
            <input
              type="text"
              required
              value={queueName}
              onChange={(e) => setQueueName(e.target.value)}
              className="w-full px-3 py-2 bg-gray-900 border border-gray-800 rounded-xl text-sm text-white focus:outline-none focus:border-blue-500"
              placeholder="payment-processing"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1">Concurrency Limit</label>
              <input
                type="number"
                required
                min={1}
                max={100}
                value={concurrencyLimit}
                onChange={(e) => setConcurrencyLimit(Number(e.target.value))}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-800 rounded-xl text-sm text-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1">Default Priority</label>
              <input
                type="number"
                required
                value={defaultPriority}
                onChange={(e) => setDefaultPriority(Number(e.target.value))}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-800 rounded-xl text-sm text-white focus:outline-none"
              />
            </div>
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
              {submitting ? "Creating..." : "Create Queue"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
