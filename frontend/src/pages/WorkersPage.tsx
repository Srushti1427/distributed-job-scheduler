import React, { useState, useEffect } from "react";
import { api } from "../services/api";
import { WorkerNode } from "../types";
import { StatusBadge } from "../components/StatusBadge";
import { Link } from "react-router-dom";
import { Cpu, Eye, Activity, RefreshCw } from "lucide-react";

export const WorkersPage: React.FC = () => {
  const [workers, setWorkers] = useState<WorkerNode[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchWorkers = async () => {
    try {
      const data = await api.workers.list();
      setWorkers(data);
    } catch (err) {
      console.error("Failed to fetch workers:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWorkers();
    const interval = setInterval(fetchWorkers, 3000);
    return () => clearInterval(interval);
  }, []);

  if (loading && workers.length === 0) {
    return <div className="p-8 text-center text-gray-400 font-medium">Loading worker nodes...</div>;
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-wide">Worker Cluster</h1>
          <p className="text-xs text-gray-400 mt-1">Monitor active worker processes, capacity, and heartbeat signals</p>
        </div>

        <button
          onClick={fetchWorkers}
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
                <th className="px-6 py-3.5">Worker Name</th>
                <th className="px-6 py-3.5">Hostname</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5">Capacity</th>
                <th className="px-6 py-3.5">Last Heartbeat</th>
                <th className="px-6 py-3.5">Started At</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60 text-gray-300">
              {workers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-gray-500">
                    No worker nodes registered.
                  </td>
                </tr>
              ) : (
                workers.map((w) => (
                  <tr key={w.id} className="hover:bg-gray-800/30 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-semibold text-white">{w.name}</div>
                      <div className="font-mono text-[10px] text-gray-500">{w.id}</div>
                    </td>
                    <td className="px-6 py-4 font-mono text-gray-400">{w.hostname}</td>
                    <td className="px-6 py-4">
                      <StatusBadge status={w.status} />
                    </td>
                    <td className="px-6 py-4 font-mono text-gray-200 font-bold">{w.maxConcurrency} Slots</td>
                    <td className="px-6 py-4 font-mono text-gray-400">
                      {new Date(w.lastHeartbeatAt).toLocaleTimeString()}
                    </td>
                    <td className="px-6 py-4 font-mono text-gray-400">
                      {new Date(w.startedAt).toLocaleTimeString()}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Link
                        to={`/workers/${w.id}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-gray-800 hover:bg-gray-700 text-gray-200 rounded-lg text-xs font-medium transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" /> Details
                      </Link>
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
