
# Distributed Job Scheduler

**Author:** Srushti Kisan Shivanwar  
**Institution:** SGGSIE&T, Nanded 
**Department:** Computer Science and Engineering 

**Tech Stack:** Node.js · TypeScript · Express.js · PostgreSQL · Prisma · React · Vite · Tailwind CSS

A production-oriented distributed job scheduling system designed to reliably execute background jobs across multiple worker nodes with priority-based scheduling, concurrency control, retries, scheduled execution, failure recovery, Dead Letter Queue (DLQ) management, and a web-based monitoring dashboard.


## Table of Contents
1. [Project Overview & Objective](#1-project-overview--objective)
2. [Technology Stack](#2-technology-stack)
3. [Repository Directory Structure](#3-repository-directory-structure)
4. [System Architecture](#4-system-architecture)
5. [Multi-Tenant Data Model & Hierarchy](#5-multi-tenant-data-model--hierarchy)
6. [End-to-End Job Lifecycle](#6-end-to-end-job-lifecycle)
7. [Database Schema & Specialized Indexing](#7-database-schema--specialized-indexing)
8. [Concurrency Control & Atomic Job Claiming](#8-concurrency-control--atomic-job-claiming)
9. [REST API Reference Manual](#9-rest-api-reference-manual)
10. [Distributed Worker Engine Architecture](#10-distributed-worker-engine-architecture)
11. [Scheduler Daemon Architecture](#11-scheduler-daemon-architecture)
12. [Retry Engine & Exponential Backoff Strategies](#12-retry-engine--exponential-backoff-strategies)
13. [Dead Letter Queue (DLQ) & Manual Replay Engine](#13-dead-letter-queue-dlq--manual-replay-engine)
14. [Worker Health Monitoring & Failure Recovery](#14-worker-health-monitoring--failure-recovery)
15. [Security, Authentication & Role-Based Access Control](#15-security-authentication--role-based-access-control)
16. [Web Dashboard Architecture](#16-web-dashboard-architecture)
17. [Engineering Design Decisions & Trade-Offs](#17-engineering-design-decisions--trade-offs)
18. [Benchmark Performance & Verification Evidence](#18-benchmark-performance--verification-evidence)
19. [Requirement Traceability Matrix](#19-requirement-traceability-matrix)
20. [Installation & Setup Instructions](#20-installation--setup-instructions)
21. [Environment Variables Reference](#21-environment-variables-reference)
22. [Evaluator Quick-Start & Demonstration Sequence](#22-evaluator-quick-start--demonstration-sequence)

---

## 1. Project Overview & Objective

The **Distributed Job Scheduler System** is a production-inspired, multi-tenant background job processing platform built to execute asynchronous workloads across distributed worker instances with strict concurrency control, priority dispatches, automatic retries, scheduled cron promotion, worker crash recovery, and Dead Letter Queue (DLQ) management.

The platform provides a complete solution comprising a **Backend REST API**, a **Distributed Worker Process**, a **Scheduler Daemon**, a **Worker Health Monitor**, and an interactive **Web Dashboard**.

### Core Platform Capabilities:
- **Multi-Tenant Isolation:** 4-tier model (`User` $\rightarrow$ `Organization` $\rightarrow$ `Project` $\rightarrow$ `Queue` $\rightarrow$ `Job`).
- **Atomic Job Claiming:** Race-condition-free claiming using PostgreSQL row-level locks (`FOR UPDATE SKIP LOCKED`).
- **Priority-Based Dispatching:** High-priority jobs (`priority: 100`) claim before lower-priority workloads (`priority: 1`).
- **Queue Concurrency Control:** Enforces active execution limits (`concurrencyLimit`) per queue.
- **Job Execution Types:** Immediate jobs, delayed jobs (`scheduledAt`), recurring cron schedules with timezone support, and batch submissions.
- **Retry Engine:** Backoff calculations (**FIXED**, **LINEAR**, **EXPONENTIAL**) with configurable `maxIntervalSec` caps.
- **Dead Letter Queue (DLQ) & Manual Replay:** Quarantines exhausted jobs into `DeadLetterQueueEntry` with single-click REST API replay while preserving historical attempt ledgers.
- **Worker Telemetry & Health Monitoring:** Emits metric pulses (CPU %, Memory MB, active thread count) to `WorkerHeartbeat`. Automatically marks stale workers ($>30\text{s}$ timeout) as `OFFLINE` and recovers orphaned executions.
- **Security & Access Control:** JWT authentication, bcrypt password hashing (10 rounds), Zod schema input validation, tenant scoping, and Role-Based Access Control (`OWNER`, `ADMIN`, `MEMBER`, `VIEWER`).
- **Web Dashboard:** React 18 + Vite + Tailwind CSS dashboard rendering live metrics, queue capacity bars, worker pulse histories, execution logs, and DLQ replay controls.

---

## 2. Technology Stack

- **Backend REST API:** Node.js, Express.js, TypeScript, Zod, JsonWebToken, Bcrypt.js
- **Database & ORM:** PostgreSQL 16, Prisma ORM
- **Scheduler Daemon:** TypeScript, `cron-parser`
- **Worker Daemon:** Node.js, TypeScript, System Telemetry (`os`)
- **Frontend Dashboard:** React 18, Vite, TypeScript, Axios, Tailwind CSS, Lucide React
- **Testing & Verification:** TypeScript, Node.js Test Harness, Prisma Client

---

## 3. Repository Directory Structure

```
distributed-job-scheduler/
├── backend/                  # REST API Server & Worker Health Monitor
│   ├── prisma/               # Database Schema & Migrations
│   │   └── schema.prisma     # Prisma Data Model Definitions
│   ├── src/
│   │   ├── controllers/      # HTTP Request Handlers
│   │   ├── health/           # Worker Health Monitor Daemon
│   │   ├── middleware/       # Auth, RBAC, Validation & Error Middleware
│   │   ├── routes/           # Express Route Definitions
│   │   ├── services/         # Business Logic & Database Services
│   │   ├── utils/            # Backoff Calculations & Errors
│   │   └── server.ts         # REST API Server Entrypoint
│   └── package.json
├── worker/                   # Distributed Worker Process Daemon
│   ├── src/
│   │   ├── executor/         # Job Execution Logic & Logging
│   │   ├── heartbeater/      # System Metrics Heartbeat Service
│   │   ├── poller/           # Atomic Queue Polling Engine
│   │   ├── shutdown/         # SIGINT/SIGTERM Graceful Shutdown
│   │   └── index.ts          # Worker Process Entrypoint
│   └── package.json
├── scheduler/                # Scheduler Daemon Process
│   ├── src/
│   │   ├── cron.evaluator.ts # Cron Expression Evaluator
│   │   ├── schedule.daemon.ts# Delayed Job Promotion Engine
│   │   └── index.ts          # Scheduler Process Entrypoint
│   └── package.json
├── frontend/                 # Web Dashboard SPA
│   ├── src/
│   │   ├── api/              # Axios Client & Interceptors
│   │   ├── components/       # UI Components & Layouts
│   │   ├── pages/            # Dashboard Route Views
│   │   └── App.tsx           # React Application Router
│   └── package.json
├── tests/                    # Automated Test Suites & Benchmark Tooling
└── README.md                 # Complete Technical Documentation
```

---

## 4. System Architecture

```
                       +-----------------------------------+
                       |           Web Dashboard           |
                       |       (React 18 + Vite)           |
                       +-----------------+-----------------+
                                         | HTTP REST / JWT
                                         v
                       +-----------------------------------+
                       |         Backend REST API          |
                       |       (Express / TS Server)       |
                       +-----------------+-----------------+
                                         |
               +-------------------------+-------------------------+
               |                         |                         |
               v                         v                         v
   +-----------------------+ +-----------------------+ +-----------------------+
   |    PostgreSQL 16 DB   | |   Scheduler Daemon    | | Worker Health Monitor |
   |    (Primary Store)    | |  (Background Process) | |   (Embedded Daemon)   |
   +-----------+-----------+ +-----------+-----------+ +-----------+-----------+
               ^                         |                         |
               |                         v                         v
               |               Promote SCHEDULED           Detect Stale
               |                   to QUEUED               Heartbeats &
               |                                           Failover Jobs
               +-------------------------+-------------------------+
                                         |
                                         v
                         +-------------------------------+
                         |   Distributed Worker Nodes    |
                         |  (Node 1, Node 2, Node N...)  |
                         +-------------------------------+
```

---

## 5. Multi-Tenant Data Model & Hierarchy

```
User (System User Profile)
  │
  └── Organization (Tenant Isolation Boundary)
        │
        └── Project (Workspace)
              │
              └── Queue (Job Line with Concurrency Limit & Priority)
                    │
                    └── Job (Unit of Work)
                          │
                          └── JobExecution (Execution Attempt Ledger)
                                │
                                └── JobLog (Audit Log Stream)
```

---

## 6. End-to-End Job Lifecycle

```
 [User / API]
      │
      ▼
 ┌─────────┐   Delayed / Scheduled Time Elapsed
 │ CREATED │──────────────────────────────────────┐
 └────┬────┘                                      │
      │ Immediate                                 │
      ▼                                           ▼
 ┌─────────┐        ScheduleDaemon           ┌───────────┐
 │ QUEUED  │ ◄───────────────────────────────│ SCHEDULED │
 └────┬────┘                                 └───────────┘
      │
      │ Worker Claim (FOR UPDATE SKIP LOCKED)
      ▼
 ┌─────────┐
 │ CLAIMED │
 └────┬────┘
      │
      │ Execution Started
      ▼
 ┌─────────┐
 │ RUNNING │
 └────┬────┘
      │
      ├────────────────────────────┐
      │ Success                    │ Failure (attemptCount < maxRetries)
      ▼                            ▼
 ┌───────────┐               ┌───────────┐
 │ COMPLETED │               │ SCHEDULED │ (Backoff Timer Set)
 └───────────┘               └─────┬─────┘
                                   │
                                   │ Failure (attemptCount >= maxRetries)
                                   ▼
                             ┌───────────┐
                             │  FAILED   │ ──► Dead Letter Queue (DLQ)
                             └───────────┘
```

---

## 7. Database Schema & Specialized Indexing

The PostgreSQL database schema consists of 13 models and 8 ENUMs managed via Prisma ORM:

```
                      +-------------------+
                      |       User        |
                      +---------+---------+
                                |
                      +---------v---------+
                      | OrganizationUser  |
                      +---------+---------+
                                |
                      +---------v---------+
                      |   Organization    |
                      +---------+---------+
                                |
                      +---------v---------+
                      |      Project      |<----------------+
                      +---------+---------+                 |
                                |                           |
                      +---------v---------+       +---------+---------+
                      |       Queue       |------>|   RetryPolicy   |
                      +---------+---------+       +-------------------+
                                |
                      +---------v---------+
                      |        Job        |<----------------+
                      +----+----+----+----+                 |
                           |    |    |            +---------+---------+
           +---------------+    |    +----------->|   ScheduledJob    |
           |                    |                 +-------------------+
           v                    v
+----------+--------+ +---------+---------+       +-------------------+
|  JobExecution     | |DeadLetterQueue... |       |      Worker       |
+----------+--------+ +-------------------+       +---------+---------+
           |                                                |
           v                                      +---------v---------+
+----------+--------+                             |  WorkerHeartbeat  |
|      JobLog       |                             +-------------------+
+-------------------+
```

### Specialized PostgreSQL Composite & Partial Indexes:
1. **Atomic Job Polling Index:**
   ```sql
   CREATE INDEX "jobs_polling_idx" ON "jobs" ("queue_id", "status", "priority" DESC, "scheduled_at" ASC);
   ```
2. **Scheduled Promotion Partial Index:**
   ```sql
   CREATE INDEX "jobs_scheduled_promotion_idx" ON "jobs" ("scheduled_at", "status") WHERE "status" = 'SCHEDULED';
   ```
3. **Idempotency Protection Composite Index:**
   ```sql
   CREATE UNIQUE INDEX "jobs_queue_id_idempotency_key_key" ON "jobs" ("queue_id", "idempotency_key");
   ```
4. **Orphan Execution Recovery Index:**
   ```sql
   CREATE INDEX "job_executions_recovery_idx" ON "job_executions" ("worker_id", "status");
   ```
5. **Worker Health Monitoring Index:**
   ```sql
   CREATE INDEX "workers_health_idx" ON "workers" ("status", "last_heartbeat_at");
   ```

---

## 8. Concurrency Control & Atomic Job Claiming

Atomic job claiming is executed using raw SQL inside a PostgreSQL transaction using row-level locking:

```sql
SELECT * FROM "jobs"
WHERE "queue_id" = $1
  AND "status" = 'QUEUED'
  AND "scheduled_at" <= NOW()
ORDER BY "priority" DESC, "scheduled_at" ASC
LIMIT 1
FOR UPDATE SKIP LOCKED;
```

### Execution Mechanics:
- **`FOR UPDATE`**: Locks selected job rows exclusively during the claim transaction.
- **`SKIP LOCKED`**: Concurrent workers skip locked rows instantly without blocking, eliminating race conditions and duplicate job claims.

---

## 9. REST API Reference Manual

Base URL: `http://localhost:5000/api`

### A. Authentication (`/auth`)
- `POST /auth/register`: Register user and organization workspace (`email`, `password`, `fullName`, `orgName`).
- `POST /auth/login`: Authenticate user credentials and return JWT token (`email`, `password`).
- `GET /auth/me`: Retrieve authenticated user profile (`Authorization: Bearer <TOKEN>`).

### B. Organizations & Projects (`/organizations`, `/projects`)
- `GET /organizations`: List user organizations.
- `POST /organizations`: Create organization.
- `GET /projects/org/:organizationId`: List projects in organization.
- `POST /projects`: Create project in organization.

### C. Queue Management (`/queues`)
- `GET /queues/project/:projectId`: List queues in project.
- `POST /queues/project/:projectId`: Create new queue (`name`, `concurrencyLimit`, `defaultPriority`).
- `PATCH /queues/:id/pause`: Pause job processing on queue.
- `PATCH /queues/:id/resume`: Resume job processing on queue.

### D. Job Management (`/jobs`)
- `POST /jobs/queue/:queueId`: Submit single job (`name`, `type`, `payload`, `priority`, `maxRetries`, `idempotencyKey`).
- `POST /jobs/queue/:queueId/batch`: **Submit Batch of Jobs** (Creates parent job + linked child jobs).
- `GET /jobs/queue/:queueId`: Query jobs in queue (`status`, `page`, `limit`).
- `GET /jobs/:id`: Fetch complete job details including `executions` and `logs`.
- `PATCH /jobs/:id/cancel`: Cancel an active job.

### E. Dead Letter Queue & Replay (`/jobs/dlq`)
- `GET /jobs/dlq/entries`: List all quarantined Dead Letter Queue entries.
- `POST /jobs/dlq/:id/replay`: **Replay Quarantined Job.** Resets attempt count to 0, deletes DLQ record, and re-queues job for execution.

### F. Telemetry & Workers (`/stats`, `/workers`)
- `GET /stats/overview`: Returns aggregate metrics (`totalJobs`, `runningJobs`, `dlqCount`, `activeWorkers`...).
- `GET /workers`: List registered worker cluster daemons.
- `GET /workers/:id`: Fetch worker capacity metrics and time-series heartbeat pulses.

---

## 10. Distributed Worker Engine Architecture

The **Worker Service** (`worker/`) is an independent background daemon process written in TypeScript:

1. **Polling Loop:** Executes a polling loop (default `1000ms`).
2. **Concurrency Check:** Verifies active local job count against `maxConcurrency` and queue-level `concurrencyLimit`.
3. **Atomic SQL Claiming:** Claims the highest priority job using `FOR UPDATE SKIP LOCKED`.
4. **Attempt Ledger Generation:** Creates a `JobExecution` row (`attemptNumber = 1, 2, 3...`) and streams `JobLog` entries.
5. **Telemetry Heartbeat:** Sends a pulse every 10s (`WORKER_HEARTBEAT_INTERVAL_MS=10000`) with CPU %, RAM MB, and active thread counts.

---

## 11. Scheduler Daemon Architecture

The **Scheduler Daemon** (`scheduler/`) is an autonomous background process:

1. **Delayed & Scheduled Promotion:** Polls PostgreSQL every 1000ms for jobs with `status = 'SCHEDULED'` and `scheduledAt <= NOW()`. Promotes selected jobs from `SCHEDULED` to `QUEUED`.
2. **Recurring Cron Evaluation:** Evaluates active `ScheduledJob` cron expressions using `cron-parser`. Generates new `Job` rows with `idempotencyKey = cron-{scheduleId}-{nextRunTimestamp}`, preventing duplicate dispatches.

---

## 12. Retry Engine & Exponential Backoff Strategies

### A. Fixed Backoff Strategy (`FIXED`)
$$\text{Delay} = \min(\text{initialIntervalSec}, \text{maxIntervalSec})$$

### B. Linear Backoff Strategy (`LINEAR`)
$$\text{Delay} = \min(\text{initialIntervalSec} \times \text{attemptNumber} \times \text{backoffFactor}, \text{maxIntervalSec})$$

### C. Exponential Backoff Strategy (`EXPONENTIAL`)
$$\text{Delay} = \min(\text{initialIntervalSec} \times \text{backoffFactor}^{(\text{attemptNumber} - 1)}, \text{maxIntervalSec})$$

---

## 13. Dead Letter Queue (DLQ) & Manual Replay Engine

When job attempt count reaches `maxRetries`:
1. `Job.status` is set to `FAILED`.
2. A `DeadLetterQueueEntry` record is created with `totalAttempts`, `fatalErrorReason`, and `originalPayload`.
3. The job is quarantined and listed on the Web Dashboard (`/dlq`).

### Manual Replay Workflow
When an administrator invokes `POST /api/jobs/dlq/:id/replay`:
1. `DeadLetterQueueEntry` record is deleted.
2. `Job.attemptCount` is reset to 0.
3. `Job.status` is set to `QUEUED`, `scheduledAt = NOW()`.
4. `JobLog` records audit entry `"Manual DLQ Replay triggered"`.
5. Historical `JobExecution` attempt records are **preserved without deletion**.

---

## 14. Worker Health Monitoring & Failure Recovery

The **Worker Health Monitor** daemon (`backend/src/health/worker.monitor.ts`) runs periodically inside the backend server:

1. **Heartbeat Sweep:** Runs every 10 seconds (`HEALTH_MONITOR_INTERVAL_MS=10000`).
2. **Stale Threshold:** Identifies workers with `lastHeartbeatAt < NOW() - 30s`.
3. **Status Update:** Updates worker status to `OFFLINE`.
4. **Orphan Recovery:**
   - Finds all active `JobExecution` rows (`status IN ('CLAIMED', 'RUNNING')`) assigned to the offline worker.
   - Marks orphaned executions as `FAILED` with error `"Worker crashed or missed heartbeat"`.
   - Invokes `RetryService` to calculate backoff delay and reschedule the job for automatic failover takeover by surviving worker nodes.

---

## 15. Security, Authentication & Role-Based Access Control

- **Password Hashing:** Passwords hashed with `bcrypt` (10 rounds). Plaintext passwords are never stored.
- **JWT Authorization:** Requests to protected endpoints must pass `Authorization: Bearer <TOKEN>` header signed with `JWT_SECRET`.
- **Tenant Isolation:** Enforces boundary checks on `Organization` ID. Users attempting to access queues/jobs outside their organization receive `HTTP 403 Forbidden`.
- **Organization Roles:**
  - `OWNER` / `ADMIN`: Full management, creation, and pause/resume capabilities.
  - `MEMBER`: Standard job submission & query access.
  - `VIEWER`: Read-only telemetry monitoring.
- **Zod Input Validation:** Validates schemas for registration, login, project creation, queue options, and job payloads.

---

## 16. Web Dashboard Architecture

The **Web Dashboard** (`frontend/`) is a React 18 / Vite single-page application built with Tailwind CSS:

1. **Dashboard Overview (`/`):** Summary stats cards, active worker node monitor table, system health indicators.
2. **Jobs Management (`/jobs`):** Tabular view of jobs with status filters, search bar, job cancellation, and **Submit New Job** modal.
3. **Job Details & Logs (`/jobs/:id`):** Job metadata, raw JSON payload viewer, sequential attempt history ledger, and log stream terminal with log level filter (`INFO`, `WARN`, `ERROR`, `DEBUG`).
4. **Queue Controls (`/queues` & `/queues/:id`):** Queue list with **Pause Queue** / **Resume Queue** actions, concurrency capacity bar, and **Create Queue** modal.
5. **Worker Cluster (`/workers` & `/workers/:id`):** Registered worker daemons, status badges (`IDLE`, `BUSY`, `DRAINING`, `OFFLINE`), CPU %, RAM MB, active threads, and heartbeat pulse history.
6. **Scheduled Jobs (`/scheduled-jobs`):** View scheduled cron dispatches and next run times.
7. **Dead Letter Queue (`/dlq`):** Quarantined failed entries list with **Manual Replay Job** button (`POST /api/jobs/dlq/:id/replay`).

---

## 17. Engineering Design Decisions & Trade-Offs

1. **Relational PostgreSQL vs In-Memory Redis**:
   - *Decision*: Chosen PostgreSQL as primary queue and metadata store.
   - *Rationale*: Guarantees ACID compliance, structured multi-tenancy relations, persistent execution history, and atomic `FOR UPDATE SKIP LOCKED` polling without needing a separate Redis instance.
2. **Atomic Row-Level Locking (`SKIP LOCKED`)**:
   - *Decision*: Used PostgreSQL `FOR UPDATE SKIP LOCKED` for worker job polling.
   - *Rationale*: Eliminates race conditions across parallel worker instances without lock contention or thread blocking.
3. **Separate Scheduler Process**:
   - *Decision*: Decoupled `ScheduleDaemon` into an independent process service.
   - *Rationale*: Isolates cron evaluation and delayed job promotion from worker execution and HTTP REST API request handling.
4. **Preservation of Execution Ledgers on Replay**:
   - *Decision*: Replaying a DLQ entry resets job status to `QUEUED` while retaining historical `JobExecution` rows.
   - *Rationale*: Maintains an immutable audit log of past failure attempts for compliance and debugging.

---

## 18. Benchmark Performance & Verification Evidence

### Controlled 30-Job Load Test Benchmark Evidence:
- **Active Worker Process Nodes:** 3 Concurrent Workers (`Worker-Bench-1`, `Worker-Bench-2`, `Worker-Bench-3`)
- **Total Workload Jobs Processed:** 30 / 30 (100% Success Rate)
- **Queue Concurrency Cap:** 3 (Max Active Observed $\le 3$)
- **Processing Duration:** 8.16 Seconds
- **Average Throughput:** **3.68 jobs / second**
- **Duplicate Claims / Race Conditions:** **0 (Zero)**

### Automated Integration Test Verification Evidence:
- Executed **13 automated test suites** covering **66 end-to-end test cases**.
- Results: **66 / 66 Tests Passed (100% Success Rate)**.

---

## 19. Requirement Traceability Matrix

| Requirement | Implementation Module | Verification Method | System Status |
|---|---|---|:---:|
| **Multi-Tenancy Hierarchy** | `User` $\rightarrow$ `Org` $\rightarrow$ `Project` $\rightarrow$ `Queue` $\rightarrow$ `Job` | Tenant isolation integration tests | **VERIFIED (PASS)** |
| **Atomic Job Claiming** | `FOR UPDATE SKIP LOCKED` raw query in `QueuePoller` | Concurrent multi-worker claim suite | **VERIFIED (0 Duplicates)** |
| **Queue Concurrency Control** | `Queue.concurrencyLimit` enforcement in `QueuePoller` | Load test active execution checks | **VERIFIED (Cap Enforced)** |
| **Priority Scheduling** | `priority DESC` index sorting in atomic claim | Multi-priority queue claim order tests | **VERIFIED (High First)** |
| **Batch Job Submission** | `POST /jobs/queue/:queueId/batch` endpoint | Batch submission test suite | **VERIFIED (PASS)** |
| **Backoff Strategies** | `FIXED`, `LINEAR`, `EXPONENTIAL` backoffs with max cap | Formula calculation verification suite | **VERIFIED (PASS)** |
| **Dead Letter Queue & Replay** | `DeadLetterQueueEntry` & `POST /jobs/dlq/:id/replay` | DLQ exhaustion & REST replay tests | **VERIFIED (PASS)** |
| **Worker Heartbeats** | Time-series pulses to `WorkerHeartbeat` | Database metric stream queries | **VERIFIED (PASS)** |
| **Worker Crash Recovery** | `WorkerHealthMonitor` stale detection & orphan failover | Worker termination & failover suite | **VERIFIED (PASS)** |
| **Scheduled & Cron Jobs** | `ScheduleDaemon` promotion & `cron-parser` evaluator | Cron evaluation & promotion suite | **VERIFIED (PASS)** |
| **Security & Authorization** | JWT, bcrypt, Zod schemas, tenant isolation, RBAC | Security & input validation suite | **VERIFIED (PASS)** |
| **Web Dashboard** | React 18 / Vite / Tailwind CSS single-page UI | Route audit & API binding checks | **VERIFIED (PASS)** |

---

## 20. Installation & Setup Instructions

### Prerequisites
- Node.js (v18 or higher)
- PostgreSQL (v14 or higher)

### Step 1: Database Migration
```bash
cd backend
npx prisma migrate dev --name init
npx prisma generate
```

### Step 2: Start Backend REST API & Health Monitor
```bash
cd backend
npm run dev
# REST API Server running on http://localhost:5000
```

### Step 3: Start Scheduler Daemon
```bash
cd scheduler
npm run dev
# ScheduleDaemon active
```

### Step 4: Start Distributed Worker Node(s)
```bash
cd worker
npm run dev
# Worker Node 1 active
```

To start a second concurrent worker process:
```bash
cd worker
WORKER_NAME="Worker-Node-2" npm run dev
```

### Step 5: Start Web Dashboard
```bash
cd frontend
npm run dev
# Web Dashboard active on http://localhost:3000
```

---

## 21. Environment Variables Reference

Copy `.env.example` to `.env` in `backend/`, `worker/`, `scheduler/`, and `frontend/`:

### `backend/.env`
```env
PORT=5000
NODE_ENV=development
DATABASE_URL=postgresql://<DB_USER>:<DB_PASSWORD>@localhost:5432/<DB_NAME>
JWT_SECRET=<YOUR_JWT_SECRET_KEY>
JWT_EXPIRES_IN=24h
WORKER_HEARTBEAT_TIMEOUT_MS=30000
HEALTH_MONITOR_INTERVAL_MS=10000
```

### `frontend/.env`
```env
VITE_API_URL=http://localhost:5000/api
```

---

## 22. Evaluator Quick-Start & Demonstration Sequence

1. **Dashboard Login:** Open `http://localhost:3000` and sign in or register a new workspace.
2. **Telemetry Overview:** Navigate to `/`. Inspect aggregate stat cards and active cluster status.
3. **Queue Controls:** Navigate to `/queues`. Click **Create New Queue** (`concurrencyLimit: 2`), test **Pause Queue**, then **Resume Queue**.
4. **Job Submission:** Navigate to `/jobs`. Click **Submit New Job** (`name: Financial Audit`, `priority: 50`). Observe status transitions: `QUEUED` $\rightarrow$ `CLAIMED` $\rightarrow$ `RUNNING` $\rightarrow$ `COMPLETED`.
5. **Execution Ledger & Logs:** Click **View Details** on the submitted job. Inspect the **Execution History Ledger** (Attempt #1) and **Execution Logs Terminal**.
6. **Retry & DLQ Quarantine:** Submit a failing job (`payload: { shouldFail: true }`). Observe failure and retry backoffs. Upon attempt exhaustion, navigate to `/dlq` to observe the quarantined entry.
7. **Manual Job Replay:** On `/dlq`, click **Replay Job**. Confirm in the dialog. Observe entry removed from DLQ and re-queued.
8. **Worker Crash Failover:** Navigate to `/workers`. Terminate a worker process (`Ctrl+C`). Observe status update to `OFFLINE` ($>30\text{s}$ timeout) and job takeover by surviving worker node.




## Author

**Srushti Shivanwar**  
SGGSIE&T, Nanded

This project demonstrates a production-oriented distributed job scheduling system with PostgreSQL-backed atomic job claiming, distributed workers, retry and backoff handling, scheduled jobs, failure recovery, DLQ management, and an administrative web dashboard.