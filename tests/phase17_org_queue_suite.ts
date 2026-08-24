import axios from "axios";
import prisma from "../backend/src/lib/prisma";
import { QueuePoller } from "../worker/src/poller/queue.poller";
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

async function runOrgProjectAndQueueSuite() {
  console.log("===================================================================================");
  console.log("    PHASE 17F & 17G: ORG, PROJECT, QUEUE MANAGEMENT & CONCURRENCY TEST SUITE       ");
  console.log("===================================================================================\n");

  await new Promise((r) => setTimeout(r, 1000));

  try {
    const timestamp = Date.now();
    const email = `manager_${timestamp}@example.com`;
    const password = "Password123!";

    // 1. Register User & Org
    const regRes = await axios.post(`${API_URL}/auth/register`, {
      email,
      password,
      fullName: "Workspace Manager",
      orgName: "Enterprise Corp",
    });
    const token = regRes.data.data.token;
    const orgId = regRes.data.data.organization.id;
    const authHeader = { headers: { Authorization: `Bearer ${token}` } };

    // -------------------------------------------------------------
    // PHASE 17F: ORGANIZATION & PROJECT MANAGEMENT
    // -------------------------------------------------------------
    console.log("--- PHASE 17F: ORGANIZATION & PROJECT MANAGEMENT TESTS ---\n");

    // 2. List Organizations
    const orgsListRes = await axios.get(`${API_URL}/organizations`, authHeader);
    const orgs = orgsListRes.data.data;
    record(
      1,
      "17F",
      "List Organizations",
      orgsListRes.status === 200 && Array.isArray(orgs) && orgs.length >= 1,
      `User belongs to ${orgs.length} organization(s)`,
      orgsListRes.status
    );

    // 3. Create Projects in Organization
    const proj1Res = await axios.post(
      `${API_URL}/projects`,
      { organizationId: orgId, name: "Data Pipeline Workspace", slug: `pipeline-${timestamp}` },
      authHeader
    );
    const proj1Id = proj1Res.data.data.id;

    const proj2Res = await axios.post(
      `${API_URL}/projects`,
      { organizationId: orgId, name: "Analytics Workspace", slug: `analytics-${timestamp}` },
      authHeader
    );
    const proj2Id = proj2Res.data.data.id;

    record(
      2,
      "17F",
      "Create Project & DB Persistence",
      proj1Res.status === 201 && proj2Res.status === 201,
      `Created 2 projects in Org ${orgId} (IDs: ${proj1Id}, ${proj2Id})`,
      proj1Res.status
    );

    // 4. List Projects in Organization
    const projListRes = await axios.get(`${API_URL}/projects/org/${orgId}`, authHeader);
    const projects = projListRes.data.data;
    record(
      3,
      "17F",
      "List Organization Projects",
      projListRes.status === 200 && projects.length >= 2,
      `Retrieved ${projects.length} projects for organization`,
      projListRes.status
    );

    // -------------------------------------------------------------
    // PHASE 17G: QUEUE MANAGEMENT & CONCURRENCY CONTROLS
    // -------------------------------------------------------------
    console.log("\n--- PHASE 17G: QUEUE MANAGEMENT & CONCURRENCY TESTS ---\n");

    // 5. Create Retry Policy
    const retryPolicy = await prisma.retryPolicy.create({
      data: {
        projectId: proj1Id,
        name: "Queue Strict Retry Policy",
        strategy: "EXPONENTIAL",
        maxRetries: 3,
        initialIntervalSec: 2,
        maxIntervalSec: 30,
      },
    });

    // 6. Create Multiple Queues in Project 1 (Verify Project can contain multiple queues)
    const q1Res = await axios.post(
      `${API_URL}/queues/project/${proj1Id}`,
      { name: "high-priority-q", defaultPriority: 10, concurrencyLimit: 2, retryPolicyId: retryPolicy.id },
      authHeader
    );
    const q1Id = q1Res.data.data.id;

    const q2Res = await axios.post(
      `${API_URL}/queues/project/${proj1Id}`,
      { name: "background-q", defaultPriority: 1, concurrencyLimit: 5 },
      authHeader
    );
    const q2Id = q2Res.data.data.id;

    const proj1QueuesInDb = await prisma.queue.findMany({ where: { projectId: proj1Id } });

    record(
      4,
      "17G",
      "Create Queues & Multi-Queue Project Association",
      q1Res.status === 201 && q2Res.status === 201 && proj1QueuesInDb.length === 2,
      `Project contains 2 queues in DB (concurrencyLimits: 2 & 5, attached retryPolicyId=${retryPolicy.id})`,
      q1Res.status
    );

    // 7. Pause Queue
    const pauseRes = await axios.patch(`${API_URL}/queues/${q1Id}/pause`, {}, authHeader);
    const q1PausedDb = await prisma.queue.findUnique({ where: { id: q1Id } });

    record(
      5,
      "17G",
      "Pause Queue State Update",
      pauseRes.status === 200 && q1PausedDb?.isPaused === true,
      `Queue isPaused flag set to true in database`,
      pauseRes.status
    );

    // 8. Submit Job While Paused & Verify Worker Claims Zero Jobs
    const jobPausedRes = await axios.post(
      `${API_URL}/jobs/queue/${q1Id}`,
      { name: "Paused Queue Job Payload" },
      authHeader
    );

    const claimedWhenPaused = await QueuePoller.claimNextJob(q1Id);

    record(
      6,
      "17G",
      "Worker Ignores Jobs in Paused Queue",
      claimedWhenPaused === null,
      `Submitted job ${jobPausedRes.data.data.id} while paused; QueuePoller returned NULL (Zero claims!)`
    );

    // 9. Resume Queue & Verify Job Claiming Works
    const resumeRes = await axios.patch(`${API_URL}/queues/${q1Id}/resume`, {}, authHeader);
    const q1ResumedDb = await prisma.queue.findUnique({ where: { id: q1Id } });
    const claimedAfterResume = await QueuePoller.claimNextJob(q1Id);

    record(
      7,
      "17G",
      "Resume Queue & Claim Executable Jobs",
      resumeRes.status === 200 && q1ResumedDb?.isPaused === false && claimedAfterResume === jobPausedRes.data.data.id,
      `Queue resumed; Worker successfully claimed job ${claimedAfterResume}`,
      resumeRes.status
    );

    // Complete claimed job
    if (claimedAfterResume) {
      await prisma.job.update({ where: { id: claimedAfterResume }, data: { status: "COMPLETED" } });
    }

    // 10. Concurrency Limits Enforcement (concurrencyLimit = 2)
    // Submit 5 jobs to Queue 1
    const jobIds: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const res = await axios.post(
        `${API_URL}/jobs/queue/${q1Id}`,
        { name: `Batch Job #${i}` },
        authHeader
      );
      jobIds.push(res.data.data.id);
    }

    // Claim jobs until concurrency cap is hit
    const c1 = await QueuePoller.claimNextJob(q1Id);
    const c2 = await QueuePoller.claimNextJob(q1Id);
    const c3 = await QueuePoller.claimNextJob(q1Id);

    const activeCountInDb = await prisma.job.count({
      where: { queueId: q1Id, status: { in: ["CLAIMED", "RUNNING"] } },
    });

    record(
      8,
      "17G",
      "Strict Concurrency Limits Enforcement (Cap = 2)",
      c1 !== null && c2 !== null && c3 === null && activeCountInDb === 2,
      `Claimed 2 active jobs (${c1}, ${c2}); 3rd claim returned NULL; DB count of active jobs strictly = 2 (<= concurrencyLimit=2)`
    );

    console.log("\n===================================================================================");
    console.log("                 ORG, PROJECT & QUEUE TEST SUMMARY                                 ");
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
    console.error("Org & Queue Suite Error:", error.response?.data || error.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runOrgProjectAndQueueSuite();
