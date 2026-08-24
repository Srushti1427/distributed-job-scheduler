import { prisma } from "./db";
import { CronEvaluator } from "./cron.evaluator";

export class ScheduleDaemon {
  /**
   * Promotes delayed/scheduled jobs whose scheduledAt <= NOW() from SCHEDULED -> QUEUED.
   * Multi-scheduler safe via FOR UPDATE SKIP LOCKED.
   */
  static async promoteScheduledJobs(): Promise<number> {
    try {
      const promotedCount = await prisma.$transaction(async (tx) => {
        const eligibleJobs: Array<{ id: string; name: string }> = await tx.$queryRaw`
          SELECT id, name
          FROM jobs
          WHERE status = 'SCHEDULED'::"JobStatus" AND scheduled_at <= NOW()
          FOR UPDATE SKIP LOCKED;
        `;

        if (!eligibleJobs || eligibleJobs.length === 0) {
          return 0;
        }

        const ids = eligibleJobs.map((j) => j.id);

        await tx.job.updateMany({
          where: { id: { in: ids } },
          data: {
            status: "QUEUED",
          },
        });

        for (const job of eligibleJobs) {
          console.log(`[ScheduleDaemon] Promoted job "${job.name}" (ID: ${job.id}) from SCHEDULED -> QUEUED`);
        }

        return eligibleJobs.length;
      });

      return promotedCount;
    } catch (error) {
      console.error("[ScheduleDaemon] Error promoting scheduled jobs:", error);
      return 0;
    }
  }

  /**
   * Processes due recurring ScheduledJob definitions (cron schedules).
   * Generates a new RECURRING Job record in target queue and updates lastRunAt & nextRunAt.
   * Multi-scheduler safe via FOR UPDATE SKIP LOCKED and occurrence idempotency keys.
   */
  static async processRecurringSchedules(): Promise<number> {
    try {
      const processedCount = await prisma.$transaction(async (tx) => {
        const dueSchedules: Array<{
          id: string;
          queue_id: string;
          name: string;
          cron_expression: string | null;
          timezone: string;
          payload: any;
          priority: number;
          next_run_at: Date;
        }> = await tx.$queryRaw`
          SELECT id, queue_id, name, cron_expression, timezone, payload, priority, next_run_at
          FROM scheduled_jobs
          WHERE is_active = TRUE AND next_run_at <= NOW()
          FOR UPDATE SKIP LOCKED;
        `;

        if (!dueSchedules || dueSchedules.length === 0) {
          return 0;
        }

        for (const sched of dueSchedules) {
          const runTimestamp = new Date(sched.next_run_at).getTime();
          const occurrenceIdempotencyKey = `cron-${sched.id}-${runTimestamp}`;

          const existing = await tx.job.findUnique({
            where: {
              queueId_idempotencyKey: {
                queueId: sched.queue_id,
                idempotencyKey: occurrenceIdempotencyKey,
              },
            },
          });

          if (!existing) {
            await tx.job.create({
              data: {
                queueId: sched.queue_id,
                name: sched.name,
                type: "RECURRING",
                status: "QUEUED",
                payload: sched.payload ?? null,
                priority: sched.priority,
                scheduledAt: new Date(),
                idempotencyKey: occurrenceIdempotencyKey,
              },
            });

            console.log(
              `[ScheduleDaemon] Generated RECURRING job "${sched.name}" for queue ${sched.queue_id}`
            );
          }

          // Calculate next run time using cron parser
          const now = new Date();
          const nextDate = sched.cron_expression
            ? CronEvaluator.getNextRunDate(sched.cron_expression, sched.timezone, now)
            : null;
            console.log(
  `[DEBUG] Schedule="${sched.name}" current=${now.toISOString()} next=${nextDate?.toISOString()}`
);

          await tx.scheduledJob.update({
            where: { id: sched.id },
            data: {
              lastRunAt: now,
              nextRunAt: nextDate || new Date(now.getTime() + 86400000),
              isActive: nextDate !== null,
            },
          });

          if (nextDate) {
            console.log(
              `[ScheduleDaemon] Updated schedule "${sched.name}": nextRunAt = ${nextDate.toISOString()}`
            );
          }
        }

        return dueSchedules.length;
      });

      return processedCount;
    } catch (error) {
      console.error("[ScheduleDaemon] Error processing recurring schedules:", error);
      return 0;
    }
  }
}
