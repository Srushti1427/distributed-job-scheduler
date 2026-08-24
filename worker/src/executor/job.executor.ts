import { prisma } from "../db";
import { RetryService } from "../services/retry.service";

export class JobExecutor {
  static async executeJob(workerId: string, jobId: string) {
    const startTime = Date.now();

    // 1. Fetch Job details
    const job = await prisma.job.findUnique({
      where: { id: jobId },
    });

    if (!job) {
      console.error(`[JobExecutor] Job ${jobId} not found`);
      return;
    }

    // 2. Determine attempt number and create JobExecution record
    const maxAttemptRecord = await prisma.jobExecution.findFirst({
      where: { jobId: job.id },
      orderBy: { attemptNumber: "desc" },
    });
    const attemptCount = (maxAttemptRecord?.attemptNumber ?? 0) + 1;

    const execution = await prisma.jobExecution.create({
      data: {
        jobId: job.id,
        workerId,
        attemptNumber: attemptCount,
        status: "RUNNING",
        startedAt: new Date(),
      },
    });

    // 3. Update Job state to RUNNING & increment attemptCount
    await prisma.job.update({
      where: { id: job.id },
      data: {
        status: "RUNNING",
        attemptCount,
      },
    });

    // 4. Log start event
    await prisma.jobLog.create({
      data: {
        jobId: job.id,
        executionId: execution.id,
        logLevel: "INFO",
        message: `Execution attempt #${attemptCount} started on worker ${workerId}`,
        timestamp: new Date(),
      },
    });

    console.log(`[Worker ${workerId}] Started executing job: ${job.name} (ID: ${job.id}, Attempt: #${attemptCount})`);

    try {
      // 5. Execute Job Workload Logic
      const payload = (job.payload as any) || {};

      // Check if job is set to fail on specific attempt numbers or permanently
      if (payload.shouldFail === true) {
        const failUntilAttempt = payload.failUntilAttempt || 999;
        if (attemptCount <= failUntilAttempt) {
          throw new Error(payload.failureReason || `Simulated failure on attempt #${attemptCount}`);
        }
      }

      // Simulate execution processing time
      const duration = payload.durationMs || 1000;
      await new Promise((resolve) => setTimeout(resolve, duration));

      const durationMs = Date.now() - startTime;
      const finishedAt = new Date();

      // 6. On Execution Success:
      await prisma.$transaction([
        prisma.jobExecution.update({
          where: { id: execution.id },
          data: {
            status: "COMPLETED",
            finishedAt,
            durationMs,
          },
        }),
        prisma.job.update({
          where: { id: job.id },
          data: {
            status: "COMPLETED",
          },
        }),
        prisma.jobLog.create({
          data: {
            jobId: job.id,
            executionId: execution.id,
            logLevel: "INFO",
            message: `Job completed successfully on attempt #${attemptCount} in ${durationMs}ms`,
            timestamp: finishedAt,
          },
        }),
      ]);

      console.log(`[Worker ${workerId}] Successfully completed job: ${job.name} (${durationMs}ms)`);
    } catch (error: any) {
      const durationMs = Date.now() - startTime;
      const finishedAt = new Date();
      const errorMessage = error.message || "Unknown execution error";
      const errorStack = error.stack || null;

      // 7. On Execution Failure: Record execution failure
      await prisma.$transaction([
        prisma.jobExecution.update({
          where: { id: execution.id },
          data: {
            status: "FAILED",
            finishedAt,
            durationMs,
            errorMessage,
            errorStack,
          },
        }),
        prisma.jobLog.create({
          data: {
            jobId: job.id,
            executionId: execution.id,
            logLevel: "ERROR",
            message: `Execution attempt #${attemptCount} failed: ${errorMessage}`,
            metadata: { errorStack },
            timestamp: finishedAt,
          },
        }),
      ]);

      console.error(`[Worker ${workerId}] Failed job ${job.name} (Attempt #${attemptCount}): ${errorMessage}`);

      // 8. Invoke Retry Service for Backoff & Scheduling or DLQ Routing
      await RetryService.handleJobFailure(job.id, execution.id, errorMessage, errorStack);
    }
  }
}
