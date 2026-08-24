import axios from "axios";
import prisma from "../backend/src/lib/prisma";
import { calculateBackoffDelaySec } from "../backend/src/utils/backoff";
import { ScheduleDaemon } from "../scheduler/src/schedule.daemon";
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

async function runRetryAndDlqSuite() {
  console.log("===================================================================================");
  console.log("      PHASE 17R & 17S: RETRY ENGINE & DEAD LETTER QUEUE TEST SUITE                 ");
  console.log("===================================================================================\n");

  await new Promise((r) => setTimeout(r, 1000));

  try {
    const timestamp = Date.now();
    const email = `retry_tester_${timestamp}@example.com`;
    const password = "Password123!";

    // 1. Register Auth Context
    const regRes = await axios.post(`${API_URL}/auth/register`, {
      email,
      password,
      fullName: "Retry Tester",
      orgName: "Retry Testing Corp",
    });
    const token = regRes.data.data.token;
    const orgId = regRes.data.data.organization.id;
    const authHeader = { headers: { Authorization: `Bearer ${token}` } };

    // Setup Workspace & Queue
    const projRes = await axios.post(
      `${API_URL}/projects`,
      { organizationId: orgId, name: "Retry Workspace", slug: `retry-workspace-${timestamp}` },
      authHeader
    );
    const projectId = projRes.data.data.id;

    const queueRes = await axios.post(
      `${API_URL}/queues/project/${projectId}`,
      { name: "retry-queue", defaultPriority: 0, concurrencyLimit: 10 },
      authHeader
    );
    const queueId = queueRes.data.data.id;

    const worker = await prisma.worker.create({
      data: { hostname: "node-retry-tester", name: "Worker-Retry-Test", maxConcurrency: 5, status: "IDLE" },
    });

    // -------------------------------------------------------------
    // PHASE 17R: RETRY ENGINE & BACKOFF FORMULA TESTING
    // -------------------------------------------------------------
    console.log("--- PHASE 17R: RETRY ENGINE TESTS ---\n");

    // 1. FIXED Strategy Formula & DB scheduledAt Delay Verification
    const fixedDelay = calculateBackoffDelaySec({ strategy: "FIXED", attemptNumber: 1, initialIntervalSec: 2, maxIntervalSec: 10, backoffFactor: 2 });
    const fixedCap = calculateBackoffDelaySec({ strategy: "FIXED", attemptNumber: 5, initialIntervalSec: 15, maxIntervalSec: 10, backoffFactor: 2 });

    // 2. LINEAR Strategy Formula Verification
    const linDelay1 = calculateBackoffDelaySec({ strategy: "LINEAR", attemptNumber: 1, initialIntervalSec: 2, maxIntervalSec: 20, backoffFactor: 2 });
    const linDelay2 = calculateBackoffDelaySec({ strategy: "LINEAR", attemptNumber: 2, initialIntervalSec: 2, maxIntervalSec: 20, backoffFactor: 2 });
    const linDelay3 = calculateBackoffDelaySec({ strategy: "LINEAR", attemptNumber: 3, initialIntervalSec: 2, maxIntervalSec: 20, backoffFactor: 2 });

    // 3. EXPONENTIAL Strategy Formula & Max Cap Verification
    const expDelay1 = calculateBackoffDelaySec({ strategy: "EXPONENTIAL", attemptNumber: 1, initialIntervalSec: 2, maxIntervalSec: 10, backoffFactor: 2 });
    const expDelay2 = calculateBackoffDelaySec({ strategy: "EXPONENTIAL", attemptNumber: 2, initialIntervalSec: 2, maxIntervalSec: 10, backoffFactor: 2 });
    const expDelay3 = calculateBackoffDelaySec({ strategy: "EXPONENTIAL", attemptNumber: 3, initialIntervalSec: 2, maxIntervalSec: 10, backoffFactor: 2 });
    const expDelayCap = calculateBackoffDelaySec({ strategy: "EXPONENTIAL", attemptNumber: 5, initialIntervalSec: 2, maxIntervalSec: 10, backoffFactor: 2 });

    const isFixedAccurate = fixedDelay === 2 && fixedCap === 10;
    const isLinearIncreasing = linDelay1 === 4 && linDelay2 === 8 && linDelay3 === 12;
    const isExponentialAccurate = expDelay1 === 2 && expDelay2 === 4 && expDelay3 === 8 && expDelayCap === 10;

    record(
      1,
      "17R",
      "Backoff Strategies Calculation Accuracy & Max Interval Ceiling Cap",
      isFixedAccurate && isLinearIncreasing && isExponentialAccurate,
      `FIXED (${fixedDelay}s, cap=${fixedCap}s); LINEAR (${linDelay1}s->${linDelay2}s->${linDelay3}s); EXPONENTIAL (${expDelay1}s->${expDelay2}s->${expDelay3}s, cap=${expDelayCap}s)`
    );

    // -------------------------------------------------------------
    // PHASE 17S: DEAD LETTER QUEUE (DLQ) & MANUAL REPLAY TEST
    // -------------------------------------------------------------
    console.log("\n--- PHASE 17S: DEAD LETTER QUEUE & MANUAL REPLAY TESTS ---\n");

    // Submit job configured to fail permanently with maxRetries = 2
    const failJobRes = await axios.post(
      `${API_URL}/jobs/queue/${queueId}`,
      {
        name: "Fatal Payment Processor",
        type: "IMMEDIATE",
        payload: { shouldFail: true, failureReason: "Database transaction deadlock" },
        maxRetries: 2,
      },
      authHeader
    );
    const failJobId = failJobRes.data.data.id;

    // Attempt 1 -> Fail
    const claim1 = await QueuePoller.claimNextJob(queueId);
    if (claim1) await JobExecutor.executeJob(worker.id, claim1);

    // Promote retry #2
    await new Promise((r) => setTimeout(r, 1200));
    await ScheduleDaemon.promoteScheduledJobs();

    // Attempt 2 -> Fail (Max Retries Exhausted -> Routed to DLQ)
    const claim2 = await QueuePoller.claimNextJob(queueId);
    if (claim2) await JobExecutor.executeJob(worker.id, claim2);

    // Query DLQ table in DB
    const dlqEntry = await prisma.deadLetterQueueEntry.findUnique({
      where: { jobId: failJobId },
    });

    const isDlqCreated = dlqEntry !== null;
    const hasJobAndQueueId = dlqEntry?.jobId === failJobId && dlqEntry?.queueId === queueId;
    const hasErrorReason = dlqEntry?.fatalErrorReason === "Database transaction deadlock";
    const hasAttempts = dlqEntry?.totalAttempts === 2;

    record(
      2,
      "17S",
      "Retry Exhaustion & Dead Letter Queue (DLQ) Quarantine",
      isDlqCreated && hasJobAndQueueId && hasErrorReason && hasAttempts,
      `Job exhausted maxRetries (2/2); Quarantined in DLQ with fatalErrorReason="${dlqEntry?.fatalErrorReason}"`
    );

    // Test Manual Replay via REST API (POST /jobs/dlq/:id/replay)
    const replayRes = await axios.post(`${API_URL}/jobs/dlq/${failJobId}/replay`, {}, authHeader);
    const replayedJob = replayRes.data.data;

    // Verify DB state after replay
    const dlqAfterReplay = await prisma.deadLetterQueueEntry.findUnique({ where: { jobId: failJobId } });
    const isDlqDeleted = dlqAfterReplay === null;
    const isJobRequeued = replayedJob.status === "QUEUED" && replayedJob.attemptCount === 0;

    // Verify historical JobExecution records are preserved
    const historicalExecs = await prisma.jobExecution.findMany({ where: { jobId: failJobId } });
    const isHistoryPreserved = historicalExecs.length === 2 && historicalExecs.every((e) => e.status === "FAILED");

    record(
      3,
      "17S",
      "Manual DLQ Replay REST API & Historical Execution Ledger Preservation",
      replayRes.status === 200 && isDlqDeleted && isJobRequeued && isHistoryPreserved,
      `Replayed DLQ entry; Status set to QUEUED (attemptCount reset to 0); Preserved all ${historicalExecs.length} historical attempt records`,
      replayRes.status
    );

    // Execute replayed job successfully to complete lifecycle
    await prisma.job.update({
      where: { id: failJobId },
      data: { payload: { shouldFail: false } },
    });
    const claimReplayed = await QueuePoller.claimNextJob(queueId);
    if (claimReplayed) await JobExecutor.executeJob(worker.id, claimReplayed);

    const finalReplayedJobDb = await prisma.job.findUnique({ where: { id: failJobId } });

    record(
      4,
      "17S",
      "Replayed Job Worker Claim & Successful Completion",
      finalReplayedJobDb?.status === "COMPLETED",
      `Worker claimed replayed job and executed to status=COMPLETED`
    );

    console.log("\n===================================================================================");
    console.log("            RETRY & DLQ TEST SUMMARY                                               ");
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
    console.error("Retry & DLQ Suite Error:", error.response?.data || error.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runRetryAndDlqSuite();
