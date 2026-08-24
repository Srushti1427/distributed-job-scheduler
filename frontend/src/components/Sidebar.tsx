import React from "react";
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  Briefcase,
  Layers,
  Cpu,
  Calendar,
  AlertTriangle,
  Zap,
} from "lucide-react";

export const Sidebar: React.FC = () => {
  const navItems = [
    { to: "/", label: "Dashboard Overview", icon: LayoutDashboard },
    { to: "/jobs", label: "Jobs", icon: Briefcase },
    { to: "/queues", label: "Queues", icon: Layers },
    { to: "/workers", label: "Workers", icon: Cpu },
    { to: "/scheduled-jobs", label: "Scheduled Jobs", icon: Calendar },
    { to: "/dlq", label: "Dead Letter Queue", icon: AlertTriangle },
  ];

  return (
    <aside className="w-64 glass-panel border-r border-gray-800 flex flex-col justify-between h-screen sticky top-0">
      <div>
        {/* Brand Header */}
        <div className="p-6 flex items-center gap-3 border-b border-gray-800/60">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-emerald-500 flex items-center justify-center shadow-lg shadow-blue-500/20">
            <Zap className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-white tracking-wide text-base leading-tight">
              Scheduler Engine
            </h1>
            <p className="text-xs text-emerald-400 font-medium">v1.0.0 Distributed</p>
          </div>
        </div>

        {/* Navigation Menu */}
        <nav className="p-4 space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 ${
                    isActive
                      ? "bg-blue-600/15 text-blue-400 border border-blue-500/30 shadow-md shadow-blue-500/5 font-semibold"
                      : "text-gray-400 hover:text-gray-200 hover:bg-gray-800/40"
                  }`
                }
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Footer System Status */}
      <div className="p-4 border-t border-gray-800/60 m-4 rounded-xl bg-gray-900/60 border">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Node Status</span>
          <span className="flex h-2 w-2 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
        </div>
        <div className="text-xs text-gray-300 font-mono">Backend: ONLINE (5000)</div>
        <div className="text-xs text-gray-300 font-mono">Engine: PostgreSQL 16</div>
      </div>
    </aside>
  );
};
