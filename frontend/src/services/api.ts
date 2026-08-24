import {
  User,
  Organization,
  Project,
  Queue,
  Job,
  WorkerNode,
  DeadLetterQueueEntry,
  OverviewStats,
} from "../types";

const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

function getHeaders(): HeadersInit {
  const token = localStorage.getItem("token");
  const headers: HeadersInit = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

async function handleResponse<T>(response: Response): Promise<T> {
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      if (!window.location.pathname.startsWith("/login")) {
        window.location.href = "/login";
      }
    }
    throw new Error(data.message || `Request failed with status ${response.status}`);
  }
  return data.data;
}

export const api = {
  // Auth API
  auth: {
    login: async (email: string, password: string) => {
      const res = await fetch(`${BASE_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      return handleResponse<{ user: User; token: string }>(res);
    },
    register: async (email: string, password: string, fullName: string, orgName?: string) => {
      const res = await fetch(`${BASE_URL}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, fullName, orgName }),
      });
      return handleResponse<{ user: User; organization: Organization; token: string }>(res);
    },
    me: async () => {
      const res = await fetch(`${BASE_URL}/auth/me`, { headers: getHeaders() });
      return handleResponse<User>(res);
    },
  },

  // Stats Overview
  stats: {
    getOverview: async () => {
      const res = await fetch(`${BASE_URL}/stats/overview`, { headers: getHeaders() });
      return handleResponse<OverviewStats>(res);
    },
  },

  // Organizations & Projects
  orgs: {
    list: async () => {
      const res = await fetch(`${BASE_URL}/organizations`, { headers: getHeaders() });
      return handleResponse<Organization[]>(res);
    },
    create: async (name: string, slug?: string) => {
      const res = await fetch(`${BASE_URL}/organizations`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ name, slug }),
      });
      return handleResponse<Organization>(res);
    },
  },

  projects: {
    listByOrg: async (orgId: string) => {
      const res = await fetch(`${BASE_URL}/projects/org/${orgId}`, { headers: getHeaders() });
      return handleResponse<Project[]>(res);
    },
    create: async (organizationId: string, name: string, slug?: string) => {
      const res = await fetch(`${BASE_URL}/projects`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ organizationId, name, slug }),
      });
      return handleResponse<Project>(res);
    },
  },

  // Queues API
  queues: {
    listByProject: async (projectId: string) => {
      const res = await fetch(`${BASE_URL}/queues/project/${projectId}`, { headers: getHeaders() });
      return handleResponse<Queue[]>(res);
    },
    getById: async (id: string) => {
      const res = await fetch(`${BASE_URL}/queues/${id}`, { headers: getHeaders() });
      return handleResponse<Queue>(res);
    },
    create: async (projectId: string, data: { name: string; defaultPriority?: number; concurrencyLimit?: number }) => {
      const res = await fetch(`${BASE_URL}/queues/project/${projectId}`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify(data),
      });
      return handleResponse<Queue>(res);
    },
    pause: async (id: string) => {
      const res = await fetch(`${BASE_URL}/queues/${id}/pause`, {
        method: "PATCH",
        headers: getHeaders(),
      });
      return handleResponse<Queue>(res);
    },
    resume: async (id: string) => {
      const res = await fetch(`${BASE_URL}/queues/${id}/resume`, {
        method: "PATCH",
        headers: getHeaders(),
      });
      return handleResponse<Queue>(res);
    },
  },

  // Jobs API
  jobs: {
    listByQueue: async (queueId: string, params?: { status?: string; type?: string; page?: number; limit?: number }) => {
      const query = new URLSearchParams();
      if (params?.status) query.append("status", params.status);
      if (params?.type) query.append("type", params.type);
      if (params?.page) query.append("page", params.page.toString());
      if (params?.limit) query.append("limit", params.limit.toString());

      const res = await fetch(`${BASE_URL}/jobs/queue/${queueId}?${query.toString()}`, { headers: getHeaders() });
      return handleResponse<{ jobs: Job[]; pagination: any }>(res);
    },
    getById: async (id: string) => {
      const res = await fetch(`${BASE_URL}/jobs/${id}`, { headers: getHeaders() });
      return handleResponse<Job>(res);
    },
    create: async (queueId: string, data: { name: string; type?: string; payload?: any; priority?: number; scheduledAt?: string; maxRetries?: number; idempotencyKey?: string }) => {
      const res = await fetch(`${BASE_URL}/jobs/queue/${queueId}`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify(data),
      });
      return handleResponse<Job>(res);
    },
    cancel: async (id: string) => {
      const res = await fetch(`${BASE_URL}/jobs/${id}/cancel`, {
        method: "PATCH",
        headers: getHeaders(),
      });
      return handleResponse<Job>(res);
    },
    listDLQ: async (queueId?: string) => {
      const query = queueId ? `?queueId=${queueId}` : "";
      const res = await fetch(`${BASE_URL}/jobs/dlq/entries${query}`, { headers: getHeaders() });
      return handleResponse<DeadLetterQueueEntry[]>(res);
    },
    replayDLQ: async (id: string) => {
      const res = await fetch(`${BASE_URL}/jobs/dlq/${id}/replay`, {
        method: "POST",
        headers: getHeaders(),
      });
      return handleResponse<Job>(res);
    },
  },

  // Workers API
  workers: {
    list: async () => {
      const res = await fetch(`${BASE_URL}/workers`, { headers: getHeaders() });
      return handleResponse<WorkerNode[]>(res);
    },
    getById: async (id: string) => {
      const res = await fetch(`${BASE_URL}/workers/${id}`, { headers: getHeaders() });
      return handleResponse<WorkerNode>(res);
    },
  },
};
