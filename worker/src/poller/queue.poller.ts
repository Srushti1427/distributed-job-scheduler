import { prisma } from "../db";

export class QueuePoller {
  /**
   * Atomically claims the next eligible QUEUED job using PostgreSQL FOR UPDATE SKIP LOCKED.
   * Optionally filters by queueId.
   */
  static async claimNextJob(queueId?: string): Promise<string | null> {
    try {
      const claimedJobId = await prisma.$transaction(async (tx) => {
        const result: Array<{ id: string }> = queueId
          ? await tx.$queryRaw`
              SELECT j.id
              FROM jobs j
              JOIN queues q ON j.queue_id = q.id
              WHERE j.queue_id = ${queueId}
                AND j.status = 'QUEUED'::"JobStatus"
                AND j.scheduled_at <= NOW()
                AND q.is_paused = FALSE
                AND (
                  SELECT COUNT(*) FROM jobs r 
                  WHERE r.queue_id = j.queue_id AND r.status IN ('CLAIMED'::"JobStatus", 'RUNNING'::"JobStatus")
                ) < q.concurrency_limit
              ORDER BY j.priority DESC, j.scheduled_at ASC, j.created_at ASC
              LIMIT 1
              FOR UPDATE OF j SKIP LOCKED;
            `
          : await tx.$queryRaw`
              SELECT j.id
              FROM jobs j
              JOIN queues q ON j.queue_id = q.id
              WHERE j.status = 'QUEUED'::"JobStatus"
                AND j.scheduled_at <= NOW()
                AND q.is_paused = FALSE
                AND (
                  SELECT COUNT(*) FROM jobs r 
                  WHERE r.queue_id = j.queue_id AND r.status IN ('CLAIMED'::"JobStatus", 'RUNNING'::"JobStatus")
                ) < q.concurrency_limit
              ORDER BY j.priority DESC, j.scheduled_at ASC, j.created_at ASC
              LIMIT 1
              FOR UPDATE OF j SKIP LOCKED;
            `;

        if (!result || result.length === 0) {
          return null;
        }

        const jobId = result[0].id;

        await tx.job.update({
          where: { id: jobId },
          data: {
            status: "CLAIMED",
          },
        });

        return jobId;
      });

      return claimedJobId;
    } catch (error) {
      console.error("[QueuePoller] Error claiming job:", error);
      return null;
    }
  }
}
