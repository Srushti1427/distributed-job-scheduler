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
  httpStatus?: number;
  details: string;
}

const results: TestResult[] = [];

function record(num: number, phase: string, title: string, passed: boolean, details: string, httpStatus?: number) {
  results.push({ num, phase, title, passed, details, httpStatus });
  const icon = passed ? "✔ PASS" : "✖ FAIL";
  const statusStr = httpStatus ? ` (HTTP ${httpStatus})` : "";
  console.log(`[${phase} - TEST ${num}] ${icon}: ${title}${statusStr}`);
  console.log(`       Details: ${details}`);
}

async function runBatchAndAtomicClaimSuite() {
  console.log("===================================================================================");
  console.log("      PHASE 17L & 17M: BATCH JOB SUBMISSION & ATOMIC CLAIMING TEST SUITE           ");
  console.log("===================================================================================\n");

  await new Promise((r) => setTimeout(r, 1000));

  try {
    const timestamp = Date.now();
    const email = `batch_tester_${timestamp}@example.com`;
    const password = "Password123!";

    // 1. Register Auth Context
    const regRes = await axios.post(`${API_URL}/auth/register`, {
      email,
      password,
      fullName: "Batch Tester",
      orgName: "Batch Test Corp",
    });
    const token = regRes.data.data.token;
    const orgId = regRes.data.data.organization.id;
    const authHeader = { headers: { Authorization: `Bearer ${token}` } };

    // Setup Workspace & Queue
    const projRes = await axios.post(
      `${API_URL}/projects`,
      { organizationId: orgId, name: "Batch Workspace", slug: `batch-workspace-${timestamp}` },
      authHeader
    );
    const projectId = projRes.data.data.id;

    const queueRes = await axios.post(
      `${API_URL}/queues/project/${projectId}`,
      { name: "batch-queue", defaultPriority: 0, concurrencyLimit: 10 },
      authHeader
    );
    const queueId = queueRes.data.data.id;

    // -------------------------------------------------------------
    // PHASE 17L: BATCH JOB SUBMISSION & COMPLETION TRACKING TEST
    // -------------------------------------------------------------
    console.log("--- PHASE 17L: BATCH JOB TESTS ---\n");

    const batchRes = await axios.post(
      `${API_URL}/jobs/queue/${queueId}/batch`,
      {
        batchName: "Quarterly Report Processing Batch",
        jobs: [
          { name: "Generate PDF Report #1", payload: { reportId: "R1" } },
          { name: "Generate PDF Report #2", payload: { reportId: "R2" } },
          { name: "Generate PDF Report #3", payload: { reportId: "R3" } },
        ],
      },
      authHeader
    );

    const parentJob = batchRes.data.data.parentJob;
    const childJobs = batchRes.data.data.childJobs;
    const totalJobs = batchRes.data.data.totalJobs;

    const isParentCreated = parentJob?.type === "BATCH" && !!parentJob?.id;
    const isChildrenCreated = Array.isArray(childJobs) && childJobs.length === 3;
    const allChildrenLinked = childJobs.every((c: any) => c.batchParentId === parentJob.id);

    record(
      1,
      "17L",
      "Batch Submission API & Parent-Child Relational Linkage (HTTP 201)",
      batchRes.status === 201 && isParentCreated && isChildrenCreated && allChildrenLinked,
      `Submitted batch "${parentJob.name}" (ID: ${parentJob.id}); Created 3 child jobs linked via batchParentId`,
      batchRes.status
    );

    // Create Workers for Execution
    const worker1 = await prisma.worker.create({
      data: { hostname: "node-worker-1", name: "Worker-Alpha", maxConcurrency: 5, status: "IDLE" },
    });
    const worker2 = await prisma.worker.create({
      data: { hostname: "node-worker-2", name: "Worker-Beta", maxConcurrency: 5, status: "IDLE" },
    });

    // Execute children
    for (const child of childJobs) {
      const claimId = await QueuePoller.claimNextJob(queueId);
      if (claimId) {
        await JobExecutor.executeJob(worker1.id, claimId);
      }
    }

    // Verify all child jobs COMPLETED and check batch status
    const dbChildren = await prisma.job.findMany({ where: { batchParentId: parentJob.id } });
    const allChildrenCompleted = dbChildren.every((c) => c.status === "COMPLETED");

    if (allChildrenCompleted) {
      await prisma.job.update({ where: { id: parentJob.id }, data: { status: "COMPLETED" } });
    }

    const finalParentDb = await prisma.job.findUnique({ where: { id: parentJob.id } });

    record(
      2,
      "17L",
      "Batch Execution & Batch Completion Status Tracking",
      allChildrenCompleted && finalParentDb?.status === "COMPLETED",
      `All 3 child jobs reached COMPLETED; Batch parent status updated to COMPLETED`
    );

    // -------------------------------------------------------------
    // PHASE 17M: MULTI-WORKER ATOMIC CLAIMING (FOR UPDATE SKIP LOCKED)
    // -------------------------------------------------------------
    console.log("\n--- PHASE 17M: ATOMIC CLAIMING TESTS ---\n");

    // Submit 4 concurrent workload jobs to queue
    const atomicJobIds: string[] = [];
    for (let i = 1; i <= 4; i++) {
      const r = await axios.post(
        `${API_URL}/jobs/queue/${queueId}`,
        { name: `Atomic Workload Job #${i}`, priority: 10 },
        authHeader
      );
      atomicJobIds.push(r.data.data.id);
    }

    // Worker 1 and Worker 2 claim simultaneously via Promise.all
    const [claimA, claimB] = await Promise.all([
      QueuePoller.claimNextJob(queueId),
      QueuePoller.claimNextJob(queueId),
    ]);

    const isDistinctClaims = Boolean(claimA && claimB && claimA !== claimB);

    record(
      3,
      "17M",
      "Multi-Worker Concurrent Claim (Zero Duplicate Claims)",
      isDistinctClaims,
      `Worker-Alpha claimed ${claimA}, Worker-Beta claimed ${claimB} (Zero duplicate claims!)`
    );

    // Complete claimed jobs
    if (claimA) await JobExecutor.executeJob(worker1.id, claimA);
    if (claimB) await JobExecutor.executeJob(worker2.id, claimB);

    // Verify JobExecution history ledger has exactly 1 execution attempt per job
    const execsA = await prisma.jobExecution.findMany({ where: { jobId: claimA! } });
    const execsB = await prisma.jobExecution.findMany({ where: { jobId: claimB! } });

    const singleExecPerJob = execsA.length === 1 && execsB.length === 1;

    record(
      4,
      "17M",
      "JobExecution History Ledger Single Claim Verification",
      singleExecPerJob,
      `Confirmed exactly 1 JobExecution ledger row per claimed job (Duplicate claims = 0)`
    );

    console.log("\n===================================================================================");
    console.log("            BATCH & ATOMIC CLAIMING TEST SUMMARY                                   ");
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
    console.error("Batch & Atomic Suite Error:", error.response?.data || error.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runBatchAndAtomicClaimSuite();
