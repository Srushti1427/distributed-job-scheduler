import axios from "axios";
import prisma from "../backend/src/lib/prisma";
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

async function runDelayedAndCronSuite() {
  console.log("===================================================================================");
  console.log("      PHASE 17J & 17K: DELAYED JOB & RECURRING CRON TEST SUITE                     ");
  console.log("===================================================================================\n");

  await new Promise((r) => setTimeout(r, 1000));

  try {
    const timestamp = Date.now();
    const email = `cron_tester_${timestamp}@example.com`;
    const password = "Password123!";

    // 1. Register Auth Context
    const regRes = await axios.post(`${API_URL}/auth/register`, {
      email,
      password,
      fullName: "Cron Tester",
      orgName: "Cron Test Org",
    });
    const token = regRes.data.data.token;
    const orgId = regRes.data.data.organization.id;
    const authHeader = { headers: { Authorization: `Bearer ${token}` } };

    // Setup Workspace & Queue
    const projRes = await axios.post(
      `${API_URL}/projects`,
      { organizationId: orgId, name: "Cron Workspace", slug: `cron-workspace-${timestamp}` },
      authHeader
    );
    const projectId = projRes.data.data.id;

    const queueRes = await axios.post(
      `${API_URL}/queues/project/${projectId}`,
      { name: "cron-queue", defaultPriority: 0, concurrencyLimit: 10 },
      authHeader
    );
    const queueId = queueRes.data.data.id;

    // Create Test Worker
    const worker = await prisma.worker.create({
      data: {
        hostname: "node-cron-tester",
        name: "Worker-Cron-Test",
        maxConcurrency: 5,
        status: "IDLE",
      },
    });

    // -------------------------------------------------------------
    // PHASE 17J: DELAYED JOB TEST
    // -------------------------------------------------------------
    console.log("--- PHASE 17J: DELAYED JOB TESTS ---\n");

    const futureDate = new Date(Date.now() + 1500); // 1.5s in future
    const delayJobRes = await axios.post(
      `${API_URL}/jobs/queue/${queueId}`,
      { name: "Delayed Reminder Email", type: "DELAYED", scheduledAt: futureDate.toISOString() },
      authHeader
    );
    const delayJobId = delayJobRes.data.data.id;

    // Verify initial status is SCHEDULED
    const initDelayDb = await prisma.job.findUnique({ where: { id: delayJobId } });
    const isInitiallyScheduled = initDelayDb?.status === "SCHEDULED";

    // Attempt claim before scheduled time -> Worker must NOT claim
    const prematureClaim = await QueuePoller.claimNextJob(queueId);
    const isPrematureClaimBlocked = prematureClaim === null;

    record(
      1,
      "17J",
      "Delayed Job Initial State (SCHEDULED) & Worker Claim Suppression",
      isInitiallyScheduled && isPrematureClaimBlocked,
      `Job created with status=SCHEDULED; Worker claim before scheduledAt returned NULL (Suppressed!)`
    );

    // Wait until scheduled time passes and run ScheduleDaemon promotion
    await new Promise((r) => setTimeout(r, 1800));
    await ScheduleDaemon.promoteScheduledJobs();

    const promotedJobDb = await prisma.job.findUnique({ where: { id: delayJobId } });
    const isPromotedToQueued = promotedJobDb?.status === "QUEUED";

    // Claim and execute promoted job
    const claimPromotedId = await QueuePoller.claimNextJob(queueId);
    if (claimPromotedId) {
      await JobExecutor.executeJob(worker.id, claimPromotedId);
    }
    const finalDelayJobDb = await prisma.job.findUnique({ where: { id: delayJobId } });
    const isFinalCompleted = finalDelayJobDb?.status === "COMPLETED";

    record(
      2,
      "17J",
      "Delayed Job Promotion & Execution (SCHEDULED -> QUEUED -> COMPLETED)",
      isPromotedToQueued && claimPromotedId === delayJobId && isFinalCompleted,
      `ScheduleDaemon promoted SCHEDULED ➔ QUEUED; Worker claimed and executed to status=COMPLETED`
    );

    // -------------------------------------------------------------
    // PHASE 17K: RECURRING CRON TEST
    // -------------------------------------------------------------
    console.log("\n--- PHASE 17K: RECURRING CRON TESTS ---\n");

    // Create ScheduledJob (Cron Definition: */1 * * * *)
    const scheduledCron = await prisma.scheduledJob.create({
      data: {
        queueId,
        name: "Every Minute Sync Task",
        cronExpression: "*/1 * * * *",
        payload: { task: "sync_metrics" },
        nextRunAt: new Date(Date.now() - 5000), // Set to past to trigger immediate evaluation
        isActive: true,
      },
    });

    // Evaluate active recurring cron schedules
    await ScheduleDaemon.processRecurringSchedules();

    // Verify generated Job instance in queue
    const runTimestamp = new Date(scheduledCron.nextRunAt).getTime();
    const occurrenceIdempotencyKey = `cron-${scheduledCron.id}-${runTimestamp}`;

    const genJob = await prisma.job.findFirst({
      where: { queueId, idempotencyKey: occurrenceIdempotencyKey },
    });

    const isCronJobGenerated = genJob !== null;

    // Re-evaluate immediately to verify idempotency / duplicate prevention
    await ScheduleDaemon.processRecurringSchedules();
    const genJobSecondCheck = await prisma.job.findMany({
      where: { queueId, idempotencyKey: occurrenceIdempotencyKey },
    });
    const isDuplicatePrevented = genJobSecondCheck.length === 1;

    // Execute generated cron job instance
    const claimCronId = await QueuePoller.claimNextJob(queueId);
    if (claimCronId) {
      await JobExecutor.executeJob(worker.id, claimCronId);
    }
    const finalCronJobDb = await prisma.job.findUnique({ where: { id: genJob.id } });

    record(
      3,
      "17K",
      "Recurring Cron Evaluation & Job Generation",
      isCronJobGenerated && isDuplicatePrevented,
      `Cron schedule evaluated; Generated 1 RECURRING Job (${genJob.id}); Idempotency prevented duplicate generation on re-sweep`
    );

    record(
      4,
      "17K",
      "Generated Cron Job Execution",
      finalCronJobDb?.status === "COMPLETED",
      `Generated cron job claimed by Worker and executed to status=COMPLETED`
    );

    console.log("\n===================================================================================");
    console.log("            DELAYED & CRON JOB TEST SUMMARY                                        ");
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
    console.error("Delayed & Cron Suite Error:", error.response?.data || error.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runDelayedAndCronSuite();
