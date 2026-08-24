export type JobStatus = "QUEUED" | "SCHEDULED" | "CLAIMED" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED";
export type JobType = "IMMEDIATE" | "DELAYED" | "SCHEDULED" | "RECURRING" | "BATCH";
export type WorkerStatus = "IDLE" | "BUSY" | "DRAINING" | "OFFLINE";
export type ExecutionStatus = "CLAIMED" | "RUNNING" | "COMPLETED" | "FAILED";
export type LogLevel = "DEBUG" | "INFO" | "WARN" | "ERROR";
export type OrganizationRole = "OWNER" | "ADMIN" | "MEMBER" | "VIEWER";

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  userRole?: OrganizationRole;
}

export interface Project {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  createdAt: string;
}

export interface RetryPolicy {
  id: string;
  name: string;
  strategy: "FIXED" | "LINEAR" | "EXPONENTIAL";
  maxRetries: number;
  initialIntervalSec: number;
  maxIntervalSec: number;
  backoffFactor: number;
}

export interface Queue {
  id: string;
  projectId: string;
  name: string;
  defaultPriority: number;
  concurrencyLimit: number;
  isPaused: boolean;
  retryPolicyId?: string;
  retryPolicy?: RetryPolicy;
  _count?: {
    jobs: number;
  };
}

export interface JobExecution {
  id: string;
  jobId: string;
  workerId?: string;
  attemptNumber: number;
  status: ExecutionStatus;
  startedAt: string;
  finishedAt?: string;
  durationMs?: number;
  errorMessage?: string;
  errorStack?: string;
  worker?: WorkerNode;
}

export interface JobLog {
  id: string;
  jobId: string;
  executionId: string;
  logLevel: LogLevel;
  message: string;
  metadata?: any;
  timestamp: string;
}

export interface DeadLetterQueueEntry {
  id: string;
  jobId: string;
  queueId: string;
  failedAt: string;
  totalAttempts: number;
  fatalErrorReason: string;
  originalPayload?: any;
  isResolved: boolean;
  resolvedAt?: string;
  job?: Job;
  queue?: Queue;
}

export interface Job {
  id: string;
  queueId: string;
  batchParentId?: string;
  idempotencyKey?: string;
  name: string;
  type: JobType;
  status: JobStatus;
  payload?: any;
  priority: number;
  scheduledAt: string;
  attemptCount: number;
  maxRetries: number;
  timeoutSec: number;
  createdAt: string;
  updatedAt: string;
  queue?: Queue;
  executions?: JobExecution[];
  logs?: JobLog[];
  deadLetterQueueEntry?: DeadLetterQueueEntry;
}

export interface WorkerHeartbeat {
  id: string;
  workerId: string;
  cpuUsagePct: number;
  memoryUsageMb: number;
  activeThreads: number;
  timestamp: string;
}

export interface WorkerNode {
  id: string;
  hostname: string;
  name: string;
  maxConcurrency: number;
  activeJobsCount: number;
  status: WorkerStatus;
  lastHeartbeatAt: string;
  startedAt: string;
  stoppedAt?: string;
  executions?: JobExecution[];
  heartbeats?: WorkerHeartbeat[];
}

export interface OverviewStats {
  totalJobs: number;
  queuedJobs: number;
  scheduledJobs: number;
  runningJobs: number;
  completedJobs: number;
  failedJobs: number;
  cancelledJobs: number;
  dlqCount: number;
  activeWorkers: number;
  offlineWorkers: number;
  queuesCount: number;
}
