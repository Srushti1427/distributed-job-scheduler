import prisma from "../lib/prisma";
import { QueueService } from "./queue.service";
import { OrganizationService } from "./organization.service";
import { BadRequestError, ConflictError, NotFoundError } from "../utils/errors";

export class JobService {
  static async createJob(
    userId: string,
    queueId: string,
    data: {
      name: string;
      type?: "IMMEDIATE" | "DELAYED" | "SCHEDULED" | "RECURRING" | "BATCH";
      payload?: any;
      priority?: number;
      scheduledAt?: string | Date;
      timeoutSec?: number;
      maxRetries?: number;
      idempotencyKey?: string;
      batchParentId?: string;
    }
  ) {
    const queue = await QueueService.getQueueById(userId, queueId);

    if (data.idempotencyKey) {
      const existingJob = await prisma.job.findUnique({
        where: {
          queueId_idempotencyKey: {
            queueId,
            idempotencyKey: data.idempotencyKey,
          },
        },
      });

      if (existingJob) {
        return {
          job: existingJob,
          isDuplicate: true,
        };
      }
    }

    const scheduledDate = data.scheduledAt ? new Date(data.scheduledAt) : new Date();
    const initialStatus = scheduledDate > new Date() ? "SCHEDULED" : "QUEUED";

    try {
      const job = await prisma.job.create({
        data: {
          queueId,
          name: data.name,
          type: data.type || "IMMEDIATE",
          status: initialStatus,
          payload: data.payload ?? null,
          priority: data.priority ?? queue.defaultPriority,
          scheduledAt: scheduledDate,
          timeoutSec: data.timeoutSec ?? 300,
          maxRetries: data.maxRetries ?? (queue.retryPolicy?.maxRetries ?? 3),
          idempotencyKey: data.idempotencyKey ?? null,
          batchParentId: data.batchParentId ?? null,
        },
      });

      return {
        job,
        isDuplicate: false,
      };
    } catch (error: any) {
      if (error.code === "P2002") {
        throw new ConflictError("Job with this idempotency key already exists in the queue");
      }
      throw error;
    }
  }

  static async createBatchJobs(
    userId: string,
    queueId: string,
    data: {
      batchName: string;
      jobs: Array<{
        name: string;
        payload?: any;
        priority?: number;
        scheduledAt?: string | Date;
      }>;
    }
  ) {
    const queue = await QueueService.getQueueById(userId, queueId);

    // 1. Create Batch Parent Job
    const parentJob = await prisma.job.create({
      data: {
        queueId,
        name: data.batchName,
        type: "BATCH",
        status: "RUNNING", // Active batch parent
        priority: queue.defaultPriority,
      },
    });

    // 2. Create Child Jobs linked via batchParentId
    const childrenData = data.jobs.map((item) => ({
      queueId,
      batchParentId: parentJob.id,
      name: item.name,
      type: "IMMEDIATE" as const,
      status: "QUEUED" as const,
      payload: item.payload ?? null,
      priority: item.priority ?? queue.defaultPriority,
      scheduledAt: item.scheduledAt ? new Date(item.scheduledAt) : new Date(),
    }));

    await prisma.job.createMany({
      data: childrenData,
    });

    const childJobs = await prisma.job.findMany({
      where: { batchParentId: parentJob.id },
    });

    return {
      parentJob,
      childJobs,
      totalJobs: childJobs.length,
    };
  }

  static async getQueueJobs(
    userId: string,
    queueId: string,
    options: {
      status?: string;
      type?: string;
      page?: number;
      limit?: number;
    }
  ) {
    await QueueService.getQueueById(userId, queueId);

    const page = options.page && options.page > 0 ? options.page : 1;
    const limit = options.limit && options.limit > 0 ? options.limit : 20;
    const skip = (page - 1) * limit;

    const where: any = { queueId };
    if (options.status) where.status = options.status;
    if (options.type) where.type = options.type;

    const [total, jobs] = await prisma.$transaction([
      prisma.job.count({ where }),
      prisma.job.findMany({
        where,
        orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
        skip,
        take: limit,
      }),
    ]);

    return {
      jobs,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  static async getJobById(userId: string, jobId: string) {
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        queue: {
          include: {
            project: true,
          },
        },
        executions: {
          orderBy: { attemptNumber: "desc" },
          include: {
            worker: true,
          },
        },
        logs: {
          orderBy: { timestamp: "asc" },
          take: 100,
        },
        deadLetterQueueEntry: true,
      },
    });

    if (!job) {
      throw new NotFoundError("Job not found");
    }

    await OrganizationService.verifyUserAccess(userId, job.queue.project.organizationId);
    return job;
  }

  static async cancelJob(userId: string, jobId: string) {
    const job = await JobService.getJobById(userId, jobId);

    if (job.status === "COMPLETED" || job.status === "FAILED") {
      throw new BadRequestError(`Cannot cancel a job that is already ${job.status}`);
    }

    return await prisma.job.update({
      where: { id: jobId },
      data: { status: "CANCELLED" },
    });
  }

  static async replayDLQJob(userId: string, jobId: string) {
    const job = await JobService.getJobById(userId, jobId);

    if (!job.deadLetterQueueEntry) {
      throw new BadRequestError("Job is not currently in the Dead Letter Queue");
    }

    const dlqEntryId = job.deadLetterQueueEntry.id;
    const latestExecId = job.executions[0]?.id;

    const operations: any[] = [
      prisma.deadLetterQueueEntry.delete({
        where: { id: dlqEntryId },
      }),
      prisma.job.update({
        where: { id: jobId },
        data: {
          status: "QUEUED",
          attemptCount: 0,
          scheduledAt: new Date(),
          updatedAt: new Date(),
        },
      }),
    ];

    if (latestExecId) {
      operations.push(
        prisma.jobLog.create({
          data: {
            jobId,
            executionId: latestExecId,
            logLevel: "INFO",
            message: "Job manually replayed from Dead Letter Queue",
            timestamp: new Date(),
          },
        })
      );
    }

    await prisma.$transaction(operations);

    return await JobService.getJobById(userId, jobId);
  }

  static async listDLQ(userId: string, queueId?: string) {
    const where: any = {};
    if (queueId) {
      where.queueId = queueId;
    }

    return await prisma.deadLetterQueueEntry.findMany({
      where,
      include: {
        job: true,
        queue: true,
      },
      orderBy: { failedAt: "desc" },
    });
  }
}
