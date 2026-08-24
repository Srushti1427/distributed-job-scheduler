import React, { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { api } from "../services/api";
import { WorkerNode } from "../types";
import { StatusBadge } from "../components/StatusBadge";
import { Cpu, ArrowLeft, Activity, HardDrive, Zap, Clock } from "lucide-react";

export const WorkerDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [worker, setWorker] = useState<WorkerNode | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchWorker = async () => {
    if (!id) return;
    try {
      const data = await api.workers.getById(id);
      setWorker(data);
    } catch (err) {
      console.error("Error fetching worker details:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWorker();
    const interval = setInterval(fetchWorker, 2000);
    return () => clearInterval(interval);
  }, [id]);

  if (loading && !worker) {
    return <div className="p-8 text-center text-gray-400 font-medium">Loading worker telemetry...</div>;
  }

  if (!worker) {
    return <div className="p-8 text-center text-gray-400">Worker node not found.</div>;
  }

  const latestHb = worker.heartbeats && worker.heartbeats.length > 0 ? worker.heartbeats[0] : null;

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex items-center gap-4">
        <Link to="/workers" className="p-2 text-gray-400 hover:text-white rounded-xl hover:bg-gray-800 transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-white tracking-wide">{worker.name}</h1>
            <StatusBadge status={worker.status} />
          </div>
          <p className="text-xs font-mono text-gray-400 mt-1">Hostname: {worker.hostname} (ID: {worker.id})</p>
        </div>
      </div>

      {/* Metrics Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="glass-panel p-5 rounded-2xl border border-gray-800">
          <span className="text-xs text-gray-400 block mb-1">Max Capacity</span>
          <span className="text-2xl font-bold text-white font-mono">{worker.maxConcurrency} Slots</span>
        </div>
        <div className="glass-panel p-5 rounded-2xl border border-gray-800">
          <span className="text-xs text-gray-400 block mb-1">CPU Load</span>
          <span className="text-2xl font-bold text-blue-400 font-mono">
            {latestHb?.cpuUsagePct ? `${Number(latestHb.cpuUsagePct).toFixed(1)}%` : "0.0%"}
          </span>
        </div>
        <div className="glass-panel p-5 rounded-2xl border border-gray-800">
          <span className="text-xs text-gray-400 block mb-1">RAM Used</span>
          <span className="text-2xl font-bold text-emerald-400 font-mono">
            {latestHb?.memoryUsageMb ? `${Number(latestHb.memoryUsageMb).toFixed(0)} MB` : "0 MB"}
          </span>
        </div>
        <div className="glass-panel p-5 rounded-2xl border border-gray-800">
          <span className="text-xs text-gray-400 block mb-1">Active Threads</span>
          <span className="text-2xl font-bold text-violet-400 font-mono">{latestHb?.activeThreads || 0}</span>
        </div>
      </div>

      {/* Heartbeat Pulse History */}
      <div className="glass-panel rounded-2xl border border-gray-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-400" />
            <h3 className="text-sm font-semibold text-white">Heartbeat Telemetry Pulse History</h3>
          </div>
          <span className="text-xs text-gray-400">{(worker.heartbeats || []).length} Heartbeat Pulses</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-900/70 text-gray-400 uppercase tracking-wider font-semibold border-b border-gray-800">
              <tr>
                <th className="px-6 py-3.5">Timestamp</th>
                <th className="px-6 py-3.5">CPU Load %</th>
                <th className="px-6 py-3.5">Memory Usage MB</th>
                <th className="px-6 py-3.5">Active Processing Threads</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60 text-gray-300 font-mono">
              {!worker.heartbeats || worker.heartbeats.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-gray-500 font-sans">
                    No heartbeat metric pulses recorded yet.
                  </td>
                </tr>
              ) : (
                worker.heartbeats.map((hb) => (
                  <tr key={hb.id} className="hover:bg-gray-800/30 transition-colors">
                    <td className="px-6 py-4 text-gray-400">{new Date(hb.timestamp).toLocaleTimeString()}</td>
                    <td className="px-6 py-4 text-blue-400">{Number(hb.cpuUsagePct).toFixed(1)}%</td>
                    <td className="px-6 py-4 text-emerald-400">{Number(hb.memoryUsageMb).toFixed(0)} MB</td>
                    <td className="px-6 py-4 text-violet-400">{hb.activeThreads} Threads</td>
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
