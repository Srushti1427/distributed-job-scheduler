import prisma from "../lib/prisma";
import { config } from "../config/env";
import { RetryService } from "../services/retry.service";

export class WorkerHealthMonitor {
  private static isSweeping = false;
  private static intervalTimer: NodeJS.Timeout | null = null;

  /**
   * Sweeps stale workers and recovers orphaned active jobs safely using transaction row locks.
   */
  static async sweepStaleWorkers(): Promise<{ offlineWorkersCount: number; recoveredJobsCount: number }> {
    if (this.isSweeping) {
      return { offlineWorkersCount: 0, recoveredJobsCount: 0 };
    }

    this.isSweeping = true;
    let offlineWorkersCount = 0;
    let recoveredJobsCount = 0;

    try {
      const timeoutMs = parseInt(config.WORKER_HEARTBEAT_TIMEOUT_MS || "30000", 10);
      const cutoffDate = new Date(Date.now() - timeoutMs);

      // 1. Transactionally lock and mark stale workers as OFFLINE
      const staleWorkers = await prisma.$transaction(async (tx) => {
        const lockedWorkers: Array<{ id: string; name: string; status: string; last_heartbeat_at: Date }> =
          await tx.$queryRaw`
            SELECT id, name, status, last_heartbeat_at
            FROM workers
            WHERE status != 'OFFLINE'::"WorkerStatus"
              AND last_heartbeat_at < ${cutoffDate}
            FOR UPDATE SKIP LOCKED;
          `;

        if (!lockedWorkers || lockedWorkers.length === 0) {
          return [];
        }

        const ids = lockedWorkers.map((w) => w.id);

        await tx.worker.updateMany({
          where: { id: { in: ids } },
          data: {
            status: "OFFLINE",
          },
        });

        for (const w of lockedWorkers) {
          console.warn(
            `[HealthMonitor] Heartbeat timeout detected for worker "${w.name}" (ID: ${w.id}). Marked status = OFFLINE.`
          );
        }

        return lockedWorkers;
      });

      offlineWorkersCount = staleWorkers.length;

      // 2. Recover orphaned active executions for each OFFLINE worker
      for (const worker of staleWorkers) {
        const orphanedExecutions = await prisma.$transaction(async (tx) => {
          const lockedExecs: Array<{ id: string; job_id: string; attempt_number: number; started_at: Date }> =
            await tx.$queryRaw`
              SELECT id, job_id, attempt_number, started_at
              FROM job_executions
              WHERE worker_id = ${worker.id}
                AND status IN ('CLAIMED'::"ExecutionStatus", 'RUNNING'::"ExecutionStatus")
              FOR UPDATE SKIP LOCKED;
            `;

          if (!lockedExecs || lockedExecs.length === 0) {
            return [];
          }

          const now = new Date();
          for (const exec of lockedExecs) {
            const durationMs = now.getTime() - new Date(exec.started_at).getTime();

            await tx.jobExecution.update({
              where: { id: exec.id },
              data: {
                status: "FAILED",
                finishedAt: now,
                durationMs,
                errorMessage: `Worker "${worker.name}" crashed or missed heartbeat`,
              },
            });

            await tx.jobLog.create({
              data: {
                jobId: exec.job_id,
                executionId: exec.id,
                logLevel: "WARN",
                message: `Orphaned execution attempt #${exec.attempt_number} recovered after worker "${worker.name}" timed out`,
                timestamp: now,
              },
            });
          }

          return lockedExecs;
        });

        // 3. Delegate to RetryService for backoff scheduling or DLQ routing
        for (const exec of orphanedExecutions) {
          recoveredJobsCount++;
          await RetryService.handleJobFailure(
            exec.job_id,
            exec.id,
            `Worker "${worker.name}" crashed or missed heartbeat`
          );
        }
      }
    } catch (error) {
      console.error("[HealthMonitor] Error sweeping stale workers:", error);
    } finally {
      this.isSweeping = false;
    }

    return { offlineWorkersCount, recoveredJobsCount };
  }

  /**
   * Starts periodic health monitor loop.
   */
  static start() {
    const intervalMs = parseInt(config.HEALTH_MONITOR_INTERVAL_MS || "10000", 10);
    console.log(`[HealthMonitor] Worker Health Monitor started (Interval: ${intervalMs}ms, Timeout: ${config.WORKER_HEARTBEAT_TIMEOUT_MS}ms)`);

    this.intervalTimer = setInterval(() => {
      this.sweepStaleWorkers();
    }, intervalMs);
  }

  /**
   * Stops health monitor loop.
   */
  static stop() {
    if (this.intervalTimer) {
      clearInterval(this.intervalTimer);
      this.intervalTimer = null;
    }
  }
}
