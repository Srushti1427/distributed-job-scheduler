import prisma from "../lib/prisma";
import { ProjectService } from "./project.service";
import { OrganizationService } from "./organization.service";
import { NotFoundError } from "../utils/errors";

export class QueueService {
  static async createQueue(
    userId: string,
    projectId: string,
    data: {
      name: string;
      defaultPriority?: number;
      concurrencyLimit?: number;
      retryPolicyId?: string;
    }
  ) {
    await ProjectService.getProjectById(userId, projectId);

    return await prisma.queue.create({
      data: {
        projectId,
        name: data.name,
        defaultPriority: data.defaultPriority ?? 0,
        concurrencyLimit: data.concurrencyLimit ?? 10,
        retryPolicyId: data.retryPolicyId,
      },
    });
  }

  static async getProjectQueues(userId: string, projectId: string) {
    await ProjectService.getProjectById(userId, projectId);

    return await prisma.queue.findMany({
      where: { projectId },
      include: {
        _count: {
          select: { jobs: true },
        },
      },
      orderBy: { name: "asc" },
    });
  }

  static async getQueueById(userId: string, queueId: string) {
    const queue = await prisma.queue.findUnique({
      where: { id: queueId },
      include: {
        project: true,
        retryPolicy: true,
        _count: {
          select: { jobs: true },
        },
      },
    });

    if (!queue) {
      throw new NotFoundError("Queue not found");
    }

    await OrganizationService.verifyUserAccess(userId, queue.project.organizationId);
    return queue;
  }

  static async updateQueue(
    userId: string,
    queueId: string,
    data: {
      name?: string;
      defaultPriority?: number;
      concurrencyLimit?: number;
      retryPolicyId?: string;
    }
  ) {
    await QueueService.getQueueById(userId, queueId);

    return await prisma.queue.update({
      where: { id: queueId },
      data,
    });
  }

  static async setPauseState(userId: string, queueId: string, isPaused: boolean) {
    await QueueService.getQueueById(userId, queueId);

    return await prisma.queue.update({
      where: { id: queueId },
      data: { isPaused },
    });
  }
}
