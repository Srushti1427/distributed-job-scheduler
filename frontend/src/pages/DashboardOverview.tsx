import React, { useState, useEffect } from "react";
import { api } from "../services/api";
import { OverviewStats, WorkerNode } from "../types";
import { StatusBadge } from "../components/StatusBadge";
import {
  Briefcase,
  Layers,
  Cpu,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Play,
  XCircle,
  Calendar,
  Activity,
  Server,
} from "lucide-react";

export const DashboardOverview: React.FC = () => {
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [workers, setWorkers] = useState<WorkerNode[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    try {
      const [sData, wData] = await Promise.all([
        api.stats.getOverview(),
        api.workers.list(),
      ]);
      setStats(sData);
      setWorkers(wData);
    } catch (err) {
      console.error("Error fetching overview stats:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 3000); // 3s auto-refresh
    return () => clearInterval(interval);
  }, []);

  if (loading && !stats) {
    return (
      <div className="p-8 text-center text-gray-400 font-medium">
        <Activity className="w-8 h-8 animate-spin text-blue-500 mx-auto mb-2" />
        Loading system telemetry...
      </div>
    );
  }

  const statCards = [
    { title: "Total Jobs", value: stats?.totalJobs || 0, icon: Briefcase, color: "from-blue-600 to-indigo-600", textColor: "text-blue-400" },
    { title: "Queued", value: stats?.queuedJobs || 0, icon: Clock, color: "from-amber-600 to-orange-600", textColor: "text-amber-400" },
    { title: "Running", value: stats?.runningJobs || 0, icon: Play, color: "from-blue-500 to-cyan-500", textColor: "text-cyan-400" },
    { title: "Completed", value: stats?.completedJobs || 0, icon: CheckCircle2, color: "from-emerald-600 to-teal-600", textColor: "text-emerald-400" },
    { title: "Failed", value: stats?.failedJobs || 0, icon: XCircle, color: "from-rose-600 to-pink-600", textColor: "text-rose-400" },
    { title: "Scheduled", value: stats?.scheduledJobs || 0, icon: Calendar, color: "from-violet-600 to-purple-600", textColor: "text-violet-400" },
    { title: "Dead Letter Queue", value: stats?.dlqCount || 0, icon: AlertTriangle, color: "from-rose-700 to-red-800", textColor: "text-rose-500" },
    { title: "Active Workers", value: stats?.activeWorkers || 0, icon: Cpu, color: "from-emerald-500 to-green-600", textColor: "text-emerald-400" },
  ];

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Page Title & System Health Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-wide">System Overview</h1>
          <p className="text-xs text-gray-400 mt-1">Real-time telemetry and distributed worker cluster status</p>
        </div>

        <div className="glass-card px-4 py-2 rounded-xl flex items-center gap-4 text-xs font-mono">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-blue-400" />
            <span className="text-gray-300">API:</span>
            <span className="text-emerald-400 font-bold">ONLINE</span>
          </div>
          <div className="h-4 w-px bg-gray-800"></div>
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-emerald-400" />
            <span className="text-gray-300">Cluster Nodes:</span>
            <span className="text-white font-bold">{workers.length} Total</span>
          </div>
        </div>
      </div>

      {/* Overview Stat Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {statCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <div key={idx} className="glass-panel p-5 rounded-2xl border border-gray-800 relative overflow-hidden group hover:border-gray-700 transition-all">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-400">{card.title}</span>
                <div className={`p-2 rounded-xl bg-gray-900 border border-gray-800 ${card.textColor}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3">
                <span className="text-3xl font-extrabold text-white tracking-tight">{card.value}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Active Worker Nodes Cluster Status Table */}
      <div className="glass-panel rounded-2xl border border-gray-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-blue-400" />
            <h3 className="text-sm font-semibold text-white">Registered Worker Cluster</h3>
          </div>
          <span className="text-xs text-gray-400">{workers.length} Active Daemons</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-900/60 text-gray-400 uppercase tracking-wider font-semibold border-b border-gray-800">
              <tr>
                <th className="px-6 py-3">Worker Node</th>
                <th className="px-6 py-3">Hostname</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Max Capacity</th>
                <th className="px-6 py-3">Last Heartbeat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60 text-gray-300">
              {workers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                    No active worker daemons registered yet.
                  </td>
                </tr>
              ) : (
                workers.map((w) => (
                  <tr key={w.id} className="hover:bg-gray-800/30 transition-colors">
                    <td className="px-6 py-4 font-semibold text-white">{w.name}</td>
                    <td className="px-6 py-4 font-mono text-gray-400">{w.hostname}</td>
                    <td className="px-6 py-4">
                      <StatusBadge status={w.status} />
                    </td>
                    <td className="px-6 py-4 font-mono">{w.maxConcurrency} Slots</td>
                    <td className="px-6 py-4 font-mono text-gray-400">
                      {new Date(w.lastHeartbeatAt).toLocaleTimeString()}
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
