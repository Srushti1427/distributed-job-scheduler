import React, { createContext, useContext, useState, useEffect } from "react";
import { User, Organization, Project } from "../types";
import { api } from "../services/api";

interface AuthContextType {
  user: User | null;
  organization: Organization | null;
  project: Project | null;
  organizations: Organization[];
  projects: Project[];
  setOrganization: (org: Organization) => void;
  setProject: (proj: Project) => void;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, fullName: string, orgName?: string) => Promise<void>;
  logout: () => void;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      api.auth
        .me()
        .then((u) => {
          setUser(u);
          loadOrganizations();
        })
        .catch(() => {
          logout();
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const loadOrganizations = async () => {
    try {
      const orgs = await api.orgs.list();
      setOrganizations(orgs);
      if (orgs.length > 0) {
        const currentOrg = orgs[0];
        setOrganization(currentOrg);
        loadProjects(currentOrg.id);
      }
    } catch (err) {
      console.error("Failed to load organizations", err);
    }
  };

  const loadProjects = async (orgId: string) => {
    try {
      const projs = await api.projects.listByOrg(orgId);
      setProjects(projs);
      if (projs.length > 0) {
        setProject(projs[0]);
      } else {
        setProject(null);
      }
    } catch (err) {
      console.error("Failed to load projects", err);
    }
  };

  const handleSetOrganization = (org: Organization) => {
    setOrganization(org);
    loadProjects(org.id);
  };

  const login = async (email: string, password: string) => {
    const data = await api.auth.login(email, password);
    localStorage.setItem("token", data.token);
    setUser(data.user);
    await loadOrganizations();
  };

  const register = async (email: string, password: string, fullName: string, orgName?: string) => {
    const data = await api.auth.register(email, password, fullName, orgName);
    localStorage.setItem("token", data.token);
    setUser(data.user);
    await loadOrganizations();
  };

  const logout = () => {
    localStorage.removeItem("token");
    setUser(null);
    setOrganization(null);
    setProject(null);
    setOrganizations([]);
    setProjects([]);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        organization,
        project,
        organizations,
        projects,
        setOrganization: handleSetOrganization,
        setProject,
        login,
        register,
        logout,
        loading,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
};
