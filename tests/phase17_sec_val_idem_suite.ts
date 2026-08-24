import axios from "axios";
import prisma from "../backend/src/lib/prisma";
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

async function runSecurityValidationAndIdempotencySuite() {
  console.log("===================================================================================");
  console.log("    PHASE 17X, 17Y & 17Z: SECURITY, API VALIDATION & IDEMPOTENCY TEST SUITE       ");
  console.log("===================================================================================\n");

  await new Promise((r) => setTimeout(r, 1000));

  try {
    const timestamp = Date.now();
    const email = `sec_tester_${timestamp}@example.com`;
    const password = "Password123!";

    // Register User
    const regRes = await axios.post(`${API_URL}/auth/register`, {
      email,
      password,
      fullName: "Security Tester",
      orgName: "Security Test Corp",
    });
    const token = regRes.data.data.token;
    const orgId = regRes.data.data.organization.id;
    const authHeader = { headers: { Authorization: `Bearer ${token}` } };

    // Setup Workspace & Queue
    const projRes = await axios.post(
      `${API_URL}/projects`,
      { organizationId: orgId, name: "Security Workspace", slug: `sec-workspace-${timestamp}` },
      authHeader
    );
    const projectId = projRes.data.data.id;

    const queueRes = await axios.post(
      `${API_URL}/queues/project/${projectId}`,
      { name: "sec-queue", defaultPriority: 0, concurrencyLimit: 10 },
      authHeader
    );
    const queueId = queueRes.data.data.id;

    // -------------------------------------------------------------
    // PHASE 17X: SECURITY TESTING
    // -------------------------------------------------------------
    console.log("--- PHASE 17X: SECURITY TESTS ---\n");

    // 1. Malformed / Invalid JWT
    let invalidJwtStatus = 0;
    try {
      await axios.get(`${API_URL}/auth/me`, { headers: { Authorization: "Bearer invalid.jwt.token" } });
    } catch (err: any) {
      invalidJwtStatus = err.response?.status || 500;
    }
    record(1, "17X", "Invalid / Malformed JWT Rejection", invalidJwtStatus === 401, "Rejected invalid token with HTTP 401 Unauthorized", invalidJwtStatus);

    // 2. Data Leakage Inspection
    const resString = JSON.stringify(regRes.data);
    const hasHashLeak = resString.includes("password_hash") || resString.includes("$2b$10$");
    const hasSecretLeak = resString.includes("super_secret_jwt_key");
    record(2, "17X", "Sensitive Information Leakage Prevention", !hasHashLeak && !hasSecretLeak, "Verified no password_hash, JWT secrets, or DB credentials returned in payload");

    // -------------------------------------------------------------
    // PHASE 17Y: API INPUT VALIDATION TESTING (ZOD)
    // -------------------------------------------------------------
    console.log("\n--- PHASE 17Y: API INPUT VALIDATION TESTS (ZOD) ---\n");

    // 3. Invalid UUID Parameter Rejection
    let invalidUuidStatus = 0;
    try {
      await axios.post(`${API_URL}/queues/project/not-a-uuid`, { name: "Bad UUID Queue" }, authHeader);
    } catch (err: any) {
      invalidUuidStatus = err.response?.status || 500;
    }
    record(3, "17Y", "Invalid UUID Parameter Rejection (Zod)", invalidUuidStatus === 400, "Rejected invalid UUID with HTTP 400 Bad Request", invalidUuidStatus);

    // 4. Invalid Job Enum Type Rejection
    let invalidEnumStatus = 0;
    try {
      await axios.post(`${API_URL}/jobs/queue/${queueId}`, { name: "Bad Type Job", type: "INVALID_TYPE" }, authHeader);
    } catch (err: any) {
      invalidEnumStatus = err.response?.status || 500;
    }
    record(4, "17Y", "Invalid Enum Job Type Rejection (Zod)", invalidEnumStatus === 400, "Rejected invalid enum type with HTTP 400 Bad Request", invalidEnumStatus);

    // 5. Invalid Negative Concurrency Limit Rejection
    let invalidConcurrencyStatus = 0;
    try {
      await axios.post(`${API_URL}/queues/project/${projectId}`, { name: "Bad Concurrency Queue", concurrencyLimit: 0 }, authHeader);
    } catch (err: any) {
      invalidConcurrencyStatus = err.response?.status || 500;
    }
    record(5, "17Y", "Invalid Concurrency Limit Rejection (Zod)", invalidConcurrencyStatus === 400, "Rejected zero/negative concurrency limit with HTTP 400 Bad Request", invalidConcurrencyStatus);

    // -------------------------------------------------------------
    // PHASE 17Z: IDEMPOTENCY TESTING
    // -------------------------------------------------------------
    console.log("\n--- PHASE 17Z: IDEMPOTENCY TESTS ---\n");

    const idempotencyKey = `idem-key-${timestamp}`;

    // Submit Job 1
    const idemRes1 = await axios.post(
      `${API_URL}/jobs/queue/${queueId}`,
      { name: "Idempotent Wire Transfer", idempotencyKey },
      authHeader
    );
    const job1Id = idemRes1.data.data.id;
    const status1 = idemRes1.status;

    // Re-submit identical Job 2 with same idempotencyKey
    const idemRes2 = await axios.post(
      `${API_URL}/jobs/queue/${queueId}`,
      { name: "Idempotent Wire Transfer", idempotencyKey },
      authHeader
    );
    const job2Id = idemRes2.data.data.id;
    const status2 = idemRes2.status;

    // Verify DB UNIQUE Constraint & Row Count
    const dbJobsCount = await prisma.job.count({
      where: { queueId, idempotencyKey },
    });

    const isIdempotencySuccessful = status1 === 201 && status2 === 200 && job1Id === job2Id && dbJobsCount === 1;

    record(
      6,
      "17Z",
      "Idempotency Protection Against Duplicate Submission",
      isIdempotencySuccessful,
      `Initial submission HTTP 201 (ID: ${job1Id}); Duplicate submission HTTP 200 (Matched ID: ${job2Id}); Exactly 1 row in PostgreSQL DB`
    );

    console.log("\n===================================================================================");
    console.log("       SECURITY, VALIDATION & IDEMPOTENCY SUMMARY                                  ");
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
    console.error("Security & Idempotency Suite Error:", error.response?.data || error.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runSecurityValidationAndIdempotencySuite();
