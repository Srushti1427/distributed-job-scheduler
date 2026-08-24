import React, { useState, useEffect } from "react";
import { api } from "../services/api";
import { DeadLetterQueueEntry } from "../types";
import { Modal } from "../components/Modal";
import { AlertTriangle, RotateCcw, Eye, CheckCircle2, ShieldAlert } from "lucide-react";

export const DLQPage: React.FC = () => {
  const [dlqEntries, setDlqEntries] = useState<DeadLetterQueueEntry[]>([]);
  const [loading, setLoading] = useState(true);

  // Replay Modal State
  const [selectedEntry, setSelectedEntry] = useState<DeadLetterQueueEntry | null>(null);
  const [replaying, setReplaying] = useState(false);

  const fetchDLQ = async () => {
    try {
      const data = await api.jobs.listDLQ();
      setDlqEntries(data);
    } catch (err) {
      console.error("Failed to fetch DLQ entries:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDLQ();
    const interval = setInterval(fetchDLQ, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleReplayDLQ = async () => {
    if (!selectedEntry) return;
    setReplaying(true);
    try {
      await api.jobs.replayDLQ(selectedEntry.id);
      setSelectedEntry(null);
      fetchDLQ();
      alert("Job replayed successfully! Re-queued for execution.");
    } catch (err: any) {
      alert(err.message || "Failed to replay DLQ entry");
    } finally {
      setReplaying(false);
    }
  };

  if (loading && dlqEntries.length === 0) {
    return <div className="p-8 text-center text-gray-400 font-medium">Loading Dead Letter Queue quarantine...</div>;
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-wide">Dead Letter Queue (DLQ)</h1>
          <p className="text-xs text-gray-400 mt-1">
            Quarantine area for jobs that exhausted all retry attempts or encountered unrecoverable fatal errors
          </p>
        </div>

        <div className="px-3 py-1.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 font-bold text-xs flex items-center gap-2">
          <ShieldAlert className="w-4 h-4" />
          {dlqEntries.length} Quarantined Jobs
        </div>
      </div>

      {/* DLQ Entries Table */}
      <div className="glass-panel rounded-2xl border border-gray-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-900/70 text-gray-400 uppercase tracking-wider font-semibold border-b border-gray-800">
              <tr>
                <th className="px-6 py-3.5">Quarantined Job</th>
                <th className="px-6 py-3.5">Failed At</th>
                <th className="px-6 py-3.5">Total Attempts</th>
                <th className="px-6 py-3.5">Fatal Error Reason</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60 text-gray-300">
              {dlqEntries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-emerald-400 font-semibold">
                    <CheckCircle2 className="w-6 h-6 mx-auto mb-2 text-emerald-400" />
                    Dead Letter Queue is clear! All jobs executed successfully.
                  </td>
                </tr>
              ) : (
                dlqEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-gray-800/30 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-semibold text-white">
                        {entry.job?.name || "Quarantined Job"}
                      </div>
                      <div className="font-mono text-[10px] text-gray-500">{entry.jobId}</div>
                    </td>
                    <td className="px-6 py-4 font-mono text-gray-400">
                      {new Date(entry.failedAt).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 font-mono font-bold text-rose-400">
                      {entry.totalAttempts} Attempts
                    </td>
                    <td className="px-6 py-4 font-mono text-rose-300 max-w-xs truncate">
                      {entry.fatalErrorReason}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => setSelectedEntry(entry)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 border border-blue-500/30 rounded-lg text-xs font-semibold transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Replay Job
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manual Replay Confirmation Modal */}
      <Modal
        isOpen={selectedEntry !== null}
        onClose={() => setSelectedEntry(null)}
        title="Confirm DLQ Job Replay"
      >
        <div className="space-y-4 text-xs">
          <p className="text-gray-300">
            Replaying this job will remove it from the Dead Letter Queue, reset its attempt count to 0,
            and re-queue it for immediate execution across available worker nodes.
          </p>

          {selectedEntry && (
            <div className="p-3 bg-gray-900 rounded-xl border border-gray-800 space-y-1 font-mono">
              <div>
                <span className="text-gray-500">Job:</span>{" "}
                <span className="text-white font-bold">{selectedEntry.job?.name}</span>
              </div>
              <div>
                <span className="text-gray-500">Error:</span>{" "}
                <span className="text-rose-400">{selectedEntry.fatalErrorReason}</span>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-gray-800">
            <button
              onClick={() => setSelectedEntry(null)}
              className="px-4 py-2 bg-gray-800 text-gray-300 rounded-xl font-semibold hover:bg-gray-700"
            >
              Cancel
            </button>
            <button
              onClick={handleReplayDLQ}
              disabled={replaying}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-semibold shadow-lg shadow-blue-500/20 flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              {replaying ? "Replaying..." : "Replay & Re-Queue Job"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
