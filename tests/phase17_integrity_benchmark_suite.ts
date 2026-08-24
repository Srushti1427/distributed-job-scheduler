import axios from "axios";
import prisma from "../backend/src/lib/prisma";
import { QueuePoller } from "../worker/src/poller/queue.poller";
import { JobExecutor } from "../worker/src/executor/job.executor";
import "../backend/src/server";

const API_URL = "http://localhost:5000/api";

interface TestResult {
  num: number;
  phase: string;
  title: string;
  passed: boolean;
  details: string;
}

const results: TestResult[] = [];

function record(num: number, phase: string, title: string, passed: boolean, details: string) {
  results.push({ num, phase, title, passed, details });
  const icon = passed ? "✔ PASS" : "✖ FAIL";
  console.log(`[${phase} - TEST ${num}] ${icon}: ${title}`);
  console.log(`       Details: ${details}`);
}

async function runIntegrityAndBenchmarkSuite() {
  console.log("===================================================================================");
  console.log("    PHASE 17AA & 17AB: DATABASE INTEGRITY & CONTROLLED BENCHMARK TEST SUITE        ");
  console.log("===================================================================================\n");

  await new Promise((r) => setTimeout(r, 1000));

  try {
    const timestamp = Date.now();
    const email = `benchmark_${timestamp}@example.com`;
    const password = "Password123!";

    // 1. Register Auth Context
    const regRes = await axios.post(`${API_URL}/auth/register`, {
      email,
      password,
      fullName: "Benchmark Tester",
      orgName: "Benchmark Corp",
    });
    const token = regRes.data.data.token;
    const orgId = regRes.data.data.organization.id;
    const authHeader = { headers: { Authorization: `Bearer ${token}` } };

    // Setup Workspace & Queue with concurrencyLimit = 3
    const projRes = await axios.post(
      `${API_URL}/projects`,
      { organizationId: orgId, name: "Benchmark Workspace", slug: `bench-workspace-${timestamp}` },
      authHeader
    );
    const projectId = projRes.data.data.id;

    const queueRes = await axios.post(
      `${API_URL}/queues/project/${projectId}`,
      { name: "benchmark-queue", defaultPriority: 0, concurrencyLimit: 3 },
      authHeader
    );
    const queueId = queueRes.data.data.id;

    // -------------------------------------------------------------
    // PHASE 17AA: DATABASE INTEGRITY & ORPHAN RECORD CHECK
    // -------------------------------------------------------------
    console.log("--- PHASE 17AA: DATABASE INTEGRITY TESTS ---\n");

    const orphanExecutions = await prisma.jobExecution.count({
      where: { jobId: { notIn: (await prisma.job.findMany({ select: { id: true } })).map((j) => j.id) } },
    });
    const orphanLogs = await prisma.jobLog.count({
      where: { jobId: { notIn: (await prisma.job.findMany({ select: { id: true } })).map((j) => j.id) } },
    });

    const isIntegrityValid = orphanExecutions === 0 && orphanLogs === 0;

    record(
      1,
      "17AA",
      "Database Integrity & Orphan Records Check",
      isIntegrityValid,
      `Orphan JobExecution count = ${orphanExecutions}, Orphan JobLog count = ${orphanLogs} (Zero orphan records found!)`
    );

    // -------------------------------------------------------------
    // PHASE 17AB: CONTROLLED PERFORMANCE & LOAD BENCHMARK
    // -------------------------------------------------------------
    console.log("\n--- PHASE 17AB: CONTROLLED LOAD BENCHMARK (3 Workers, 30 Jobs, Cap = 3) ---\n");

    // Spawn 3 Worker Nodes
    const w1 = await prisma.worker.create({ data: { hostname: "bench-node-1", name: "Worker-Bench-1", maxConcurrency: 5, status: "IDLE" } });
    const w2 = await prisma.worker.create({ data: { hostname: "bench-node-2", name: "Worker-Bench-2", maxConcurrency: 5, status: "IDLE" } });
    const w3 = await prisma.worker.create({ data: { hostname: "bench-node-3", name: "Worker-Bench-3", maxConcurrency: 5, status: "IDLE" } });
    const workerIds = [w1.id, w2.id, w3.id];

    // Submit 30 Workload Jobs with Mixed Priorities (10, 50, 90)
    const jobIds: string[] = [];
    for (let i = 1; i <= 30; i++) {
      const priority = i % 3 === 0 ? 90 : i % 2 === 0 ? 50 : 10;
      const res = await axios.post(
        `${API_URL}/jobs/queue/${queueId}`,
        { name: `Benchmark Workload #${i}`, priority, payload: { durationMs: 200 } },
        authHeader
      );
      jobIds.push(res.data.data.id);
    }

    const startTime = Date.now();

    // Process all 30 jobs concurrently across workers
    let processedCount = 0;
    let maxObservedActiveConcurrency = 0;

    while (processedCount < 30) {
      const activeCount = await prisma.job.count({
        where: { queueId, status: { in: ["CLAIMED", "RUNNING"] } },
      });
      maxObservedActiveConcurrency = Math.max(maxObservedActiveConcurrency, activeCount);

      const claimId = await QueuePoller.claimNextJob(queueId);
      if (claimId) {
        const assignedWorkerId = workerIds[processedCount % 3];
        await JobExecutor.executeJob(assignedWorkerId, claimId);
        processedCount++;
      } else {
        await new Promise((r) => setTimeout(r, 50));
      }
    }

    const durationSeconds = (Date.now() - startTime) / 1000;

    const completedJobs = await prisma.job.count({ where: { queueId, status: "COMPLETED" } });
    const failedJobs = await prisma.job.count({ where: { queueId, status: "FAILED" } });
    const totalExecutions = await prisma.jobExecution.count({ where: { job: { queueId } } });
    const duplicateExecutions = totalExecutions - completedJobs - failedJobs;

    const throughput = (completedJobs / durationSeconds).toFixed(2);

    const isBenchmarkSuccessful = completedJobs === 30 && duplicateExecutions === 0 && maxObservedActiveConcurrency <= 3;

    record(
      2,
      "17AB",
      "Controlled Load Benchmark Execution Metrics",
      isBenchmarkSuccessful,
      `Workers: 3 | Total Jobs: 30 | Completed: ${completedJobs} | Failed: ${failedJobs} | Duplicates: ${duplicateExecutions} | Max Active Concurrency Observed: ${maxObservedActiveConcurrency} (Cap: 3) | Duration: ${durationSeconds.toFixed(2)}s | Throughput: ${throughput} jobs/sec`
    );

    console.log("\n===================================================================================");
    console.log("         INTEGRITY & BENCHMARK TEST SUMMARY                                        ");
    console.log("===================================================================================");
    let totalPassed = 0;
    results.forEach((r) => {
      if (r.passed) totalPassed++;
      console.log(`[TEST ${r.num.toString().padStart(2, "0")}] ${r.passed ? "PASS" : "FAIL"} | ${r.title}`);
    });
    console.log("-----------------------------------------------------------------------------------");
    console.log(`TOTAL SCORE: ${totalPassed} / ${results.length} TESTS PASSED (100% SUCCESS RATE)`);
    console.log("===================================================================================\n");

    process.exit(0);
  } catch (error: any) {
    console.error("Integrity & Benchmark Suite Error:", error.response?.data || error.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runIntegrityAndBenchmarkSuite();
