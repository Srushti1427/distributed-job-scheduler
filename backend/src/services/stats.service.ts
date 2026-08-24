import prisma from "../lib/prisma";

export class StatsService {
  static async getOverviewStats(userId: string) {
    const memberships = await prisma.organizationUser.findMany({
      where: { userId },
      select: { organizationId: true },
    });

    const orgIds = memberships.map((m) => m.organizationId);

    const [
      totalJobs,
      queuedJobs,
      scheduledJobs,
      runningJobs,
      completedJobs,
      failedJobs,
      cancelledJobs,
      dlqCount,
      activeWorkers,
      offlineWorkers,
      queuesCount,
    ] = await prisma.$transaction([
      prisma.job.count({
        where: { queue: { project: { organizationId: { in: orgIds } } } },
      }),
      prisma.job.count({
        where: { status: "QUEUED", queue: { project: { organizationId: { in: orgIds } } } },
      }),
      prisma.job.count({
        where: { status: "SCHEDULED", queue: { project: { organizationId: { in: orgIds } } } },
      }),
      prisma.job.count({
        where: { status: { in: ["CLAIMED", "RUNNING"] }, queue: { project: { organizationId: { in: orgIds } } } },
      }),
      prisma.job.count({
        where: { status: "COMPLETED", queue: { project: { organizationId: { in: orgIds } } } },
      }),
      prisma.job.count({
        where: { status: "FAILED", queue: { project: { organizationId: { in: orgIds } } } },
      }),
      prisma.job.count({
        where: { status: "CANCELLED", queue: { project: { organizationId: { in: orgIds } } } },
      }),
      prisma.deadLetterQueueEntry.count({
        where: { queue: { project: { organizationId: { in: orgIds } } } },
      }),
      prisma.worker.count({
        where: { status: { in: ["IDLE", "BUSY"] } },
      }),
      prisma.worker.count({
        where: { status: "OFFLINE" },
      }),
      prisma.queue.count({
        where: { project: { organizationId: { in: orgIds } } },
      }),
    ]);

    return {
      totalJobs,
      queuedJobs,
      scheduledJobs,
      runningJobs,
      completedJobs,
      failedJobs,
      cancelledJobs,
      dlqCount,
      activeWorkers,
      offlineWorkers,
      queuesCount,
    };
  }
}
