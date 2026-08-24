import prisma from "../lib/prisma";
import { calculateBackoffDelaySec, RetryStrategy } from "../utils/backoff";

export class RetryService {
  /**
   * Evaluates job failure, calculates backoff delay, schedules retry or routes to DLQ.
   */
  static async handleJobFailure(
    jobId: string,
    executionId: string,
    errorMessage: string,
    errorStack?: string
  ) {
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        queue: {
          include: {
            retryPolicy: true,
          },
        },
      },
    });

    if (!job) {
      console.error(`[RetryService] Job ${jobId} not found`);
      return;
    }

    // Do not schedule retries for cancelled jobs
    if (job.status === "CANCELLED") {
      console.log(`[RetryService] Job ${jobId} is CANCELLED. Skipping retry.`);
      return;
    }

    // Resolve retry policy parameters
    const policy = job.queue.retryPolicy;
    const strategy: RetryStrategy = (policy?.strategy as RetryStrategy) || "EXPONENTIAL";
    const initialIntervalSec = policy?.initialIntervalSec ?? 5;
    const maxIntervalSec = policy?.maxIntervalSec ?? 3600;
    const backoffFactor = policy?.backoffFactor ? Number(policy.backoffFactor) : 2.0;
    const maxRetries = job.maxRetries ?? (policy?.maxRetries ?? 3);

    const attemptCount = job.attemptCount;

    // Check if retries remain
    if (attemptCount < maxRetries) {
      const delaySec = calculateBackoffDelaySec({
        strategy,
        attemptNumber: attemptCount,
        initialIntervalSec,
        maxIntervalSec,
        backoffFactor,
      });

      const nextScheduledAt = new Date(Date.now() + delaySec * 1000);

      await prisma.$transaction([
        prisma.job.update({
          where: { id: job.id },
          data: {
            status: "SCHEDULED",
            scheduledAt: nextScheduledAt,
            updatedAt: new Date(),
          },
        }),
        prisma.jobLog.create({
          data: {
            jobId: job.id,
            executionId,
            logLevel: "INFO",
            message: `Execution attempt #${attemptCount} failed (${errorMessage}); retry #${attemptCount + 1} scheduled in ${delaySec}s (strategy: ${strategy})`,
            metadata: {
              attemptNumber: attemptCount,
              maxRetries,
              retryStrategy: strategy,
              retryDelaySec: delaySec,
              nextScheduledAt: nextScheduledAt.toISOString(),
            },
            timestamp: new Date(),
          },
        }),
      ]);

      console.log(
        `[RetryService] Scheduled retry #${attemptCount + 1} for job ${job.name} in ${delaySec}s at ${nextScheduledAt.toISOString()}`
      );
    } else {
      // Retries exhausted -> Mark FAILED & Route to DLQ
      await prisma.$transaction([
        prisma.job.update({
          where: { id: job.id },
          data: {
            status: "FAILED",
            updatedAt: new Date(),
          },
        }),
        prisma.jobLog.create({
          data: {
            jobId: job.id,
            executionId,
            logLevel: "WARN",
            message: `Maximum retry attempts (${maxRetries}) reached for job "${job.name}". Routed to Dead Letter Queue.`,
            metadata: {
              attemptCount,
              maxRetries,
              fatalErrorReason: errorMessage,
            },
            timestamp: new Date(),
          },
        }),
        prisma.deadLetterQueueEntry.upsert({
          where: { jobId: job.id },
          create: {
            jobId: job.id,
            queueId: job.queueId,
            totalAttempts: attemptCount,
            fatalErrorReason: errorMessage,
            originalPayload: job.payload ?? undefined,
            failedAt: new Date(),
          },
          update: {
            totalAttempts: attemptCount,
            fatalErrorReason: errorMessage,
            failedAt: new Date(),
          },
        }),
      ]);

      console.log(
        `[RetryService] Max retries exhausted (${attemptCount}/${maxRetries}) for job ${job.name}. Quarantined in DLQ.`
      );
    }
  }
}
