import React from "react";
import { useAuth } from "../context/AuthContext";
import { Building2, Folder, LogOut, User as UserIcon, RefreshCw } from "lucide-react";

export const Navbar: React.FC<{ onRefresh?: () => void; isRefreshing?: boolean }> = ({
  onRefresh,
  isRefreshing,
}) => {
  const { user, organization, project, organizations, projects, setOrganization, setProject, logout } =
    useAuth();

  return (
    <header className="h-16 glass-panel border-b border-gray-800 px-6 flex items-center justify-between sticky top-0 z-30">
      {/* Tenant Context Selectors */}
      <div className="flex items-center gap-4">
        {/* Organization Selector */}
        <div className="flex items-center gap-2 bg-gray-900/80 px-3 py-1.5 rounded-lg border border-gray-800 text-xs">
          <Building2 className="w-4 h-4 text-blue-400" />
          <select
            value={organization?.id || ""}
            onChange={(e) => {
              const target = organizations.find((o) => o.id === e.target.value);
              if (target) setOrganization(target);
            }}
            className="bg-transparent text-gray-200 font-medium focus:outline-none cursor-pointer"
          >
            {organizations.map((org) => (
              <option key={org.id} value={org.id} className="bg-gray-900 text-gray-200">
                {org.name}
              </option>
            ))}
          </select>
        </div>

        {/* Project Selector */}
        {organization && (
          <div className="flex items-center gap-2 bg-gray-900/80 px-3 py-1.5 rounded-lg border border-gray-800 text-xs">
            <Folder className="w-4 h-4 text-emerald-400" />
            <select
              value={project?.id || ""}
              onChange={(e) => {
                const target = projects.find((p) => p.id === e.target.value);
                if (target) setProject(target);
              }}
              className="bg-transparent text-gray-200 font-medium focus:outline-none cursor-pointer"
            >
              {projects.map((proj) => (
                <option key={proj.id} value={proj.id} className="bg-gray-900 text-gray-200">
                  {proj.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Right Controls & Profile */}
      <div className="flex items-center gap-4">
        {onRefresh && (
          <button
            onClick={onRefresh}
            className={`p-2 text-gray-400 hover:text-white rounded-lg hover:bg-gray-800 transition-colors ${
              isRefreshing ? "animate-spin text-blue-400" : ""
            }`}
            title="Refresh Data"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        )}

        {/* User Info */}
        <div className="flex items-center gap-3 pl-3 border-l border-gray-800">
          <div className="w-8 h-8 rounded-full bg-gray-800 border border-gray-700 flex items-center justify-center text-blue-400 font-bold text-xs">
            {user?.fullName?.charAt(0) || "U"}
          </div>
          <div className="hidden md:block">
            <div className="text-xs font-semibold text-gray-200">{user?.fullName}</div>
            <div className="text-[10px] text-gray-400 capitalize">{user?.role}</div>
          </div>
          <button
            onClick={logout}
            className="p-1.5 text-gray-400 hover:text-rose-400 rounded-lg hover:bg-rose-500/10 transition-colors ml-2"
            title="Logout"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
