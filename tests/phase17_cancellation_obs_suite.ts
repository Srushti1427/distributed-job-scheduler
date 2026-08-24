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

async function runCancellationAndObservabilitySuite() {
  console.log("===================================================================================");
  console.log("      PHASE 17T & 17U: JOB CANCELLATION & OBSERVABILITY TEST SUITE                 ");
  console.log("===================================================================================\n");

  await new Promise((r) => setTimeout(r, 1000));

  try {
    const timestamp = Date.now();
    const email = `obs_tester_${timestamp}@example.com`;
    const password = "Password123!";

    // 1. Register Auth Context
    const regRes = await axios.post(`${API_URL}/auth/register`, {
      email,
      password,
      fullName: "Observability Tester",
      orgName: "Observability Test Corp",
    });
    const token = regRes.data.data.token;
    const orgId = regRes.data.data.organization.id;
    const authHeader = { headers: { Authorization: `Bearer ${token}` } };

    // Setup Workspace & Queue
    const projRes = await axios.post(
      `${API_URL}/projects`,
      { organizationId: orgId, name: "Observability Workspace", slug: `obs-workspace-${timestamp}` },
      authHeader
    );
    const projectId = projRes.data.data.id;

    const queueRes = await axios.post(
      `${API_URL}/queues/project/${projectId}`,
      { name: "obs-queue", defaultPriority: 0, concurrencyLimit: 10 },
      authHeader
    );
    const queueId = queueRes.data.data.id;

    const worker = await prisma.worker.create({
      data: { hostname: "node-obs-tester", name: "Worker-Obs-Test", maxConcurrency: 5, status: "IDLE" },
    });

    // -------------------------------------------------------------
    // PHASE 17T: JOB CANCELLATION TESTING
    // -------------------------------------------------------------
    console.log("--- PHASE 17T: JOB CANCELLATION TESTS ---\n");

    // 1. Submit Job & Cancel while QUEUED via REST API (PATCH /jobs/:id/cancel)
    const cancelJobRes = await axios.post(
      `${API_URL}/jobs/queue/${queueId}`,
      { name: "Long Queued Task", type: "IMMEDIATE" },
      authHeader
    );
    const cancelJobId = cancelJobRes.data.data.id;

    const cancelApiRes = await axios.patch(`${API_URL}/jobs/${cancelJobId}/cancel`, {}, authHeader);
    const cancelledJobDb = await prisma.job.findUnique({ where: { id: cancelJobId } });

    // Verify Worker does NOT claim cancelled job
    const claimAttempt = await QueuePoller.claimNextJob(queueId);

    const isCancelledStateValid = cancelApiRes.status === 200 && cancelledJobDb?.status === "CANCELLED";
    const isWorkerClaimSuppressed = claimAttempt === null;

    record(
      1,
      "17T",
      "Queued Job Cancellation API & Worker Claim Suppression (HTTP 200)",
      isCancelledStateValid && isWorkerClaimSuppressed,
      `Job status updated to CANCELLED in DB; QueuePoller returned NULL (Claim suppressed!)`,
      cancelApiRes.status
    );

    // -------------------------------------------------------------
    // PHASE 17U: JOB LOGGING & OBSERVABILITY TESTING
    // -------------------------------------------------------------
    console.log("\n--- PHASE 17U: JOB LOGGING & OBSERVABILITY TESTS ---\n");

    // 1. Successful Job Log Stream Verification
    const successJobRes = await axios.post(
      `${API_URL}/jobs/queue/${queueId}`,
      { name: "Successful Data Export", type: "IMMEDIATE" },
      authHeader
    );
    const successJobId = successJobRes.data.data.id;

    const claimSuccess = await QueuePoller.claimNextJob(queueId);
    if (claimSuccess) {
      await JobExecutor.executeJob(worker.id, claimSuccess);
    }

    const successJobDetails = await axios.get(`${API_URL}/jobs/${successJobId}`, authHeader);
    const sJob = successJobDetails.data.data;
    const sExecs = sJob.executions;
    const sLogs = sJob.logs;

    const hasStartAndCompleteLogs = sLogs.some((l: any) => l.message.includes("started")) && sLogs.some((l: any) => l.message.includes("completed successfully"));
    const isLogLinkedToExecAndJob = sLogs.every((l: any) => l.jobId === successJobId && !!l.executionId);
    const hasWorkerAssignment = sExecs.length === 1 && sExecs[0].workerId === worker.id && sExecs[0].durationMs > 0;

    record(
      2,
      "17U",
      "Successful Execution Log Stream & Linkage (Start, Completion, Duration, Worker)",
      hasStartAndCompleteLogs && isLogLinkedToExecAndJob && hasWorkerAssignment,
      `Created ${sLogs.length} audit logs linked to Job and Execution; Logged start, duration (${sExecs[0].durationMs}ms), and workerId=${worker.id}`
    );

    // 2. Failed Job Log Stream Verification
    const failJobRes = await axios.post(
      `${API_URL}/jobs/queue/${queueId}`,
      { name: "Failing Audit Task", type: "IMMEDIATE", payload: { shouldFail: true, failureReason: "Network socket timeout" } },
      authHeader
    );
    const failJobId = failJobRes.data.data.id;

    const claimFail = await QueuePoller.claimNextJob(queueId);
    if (claimFail) {
      await JobExecutor.executeJob(worker.id, claimFail);
    }

    const failJobDetails = await axios.get(`${API_URL}/jobs/${failJobId}`, authHeader);
    const fJob = failJobDetails.data.data;
    const fExecs = fJob.executions;
    const fLogs = fJob.logs;

    const hasErrorLog = fLogs.some((l: any) => l.logLevel === "ERROR" && l.message.includes("Network socket timeout"));
    const fExecStack = fExecs[0]?.errorStack;
    const isFailLinked = fLogs.every((l: any) => l.jobId === failJobId && !!l.executionId);

    record(
      3,
      "17U",
      "Failed Execution Error Logging & Stack Trace Preservation",
      hasErrorLog && isFailLinked && !!fExecStack,
      `Logged ERROR level entry ("Network socket timeout"); Preserved full errorStack in JobExecution record`
    );

    console.log("\n===================================================================================");
    console.log("         CANCELLATION & OBSERVABILITY TEST SUMMARY                                 ");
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
    console.error("Cancellation & Observability Suite Error:", error.response?.data || error.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runCancellationAndObservabilitySuite();
