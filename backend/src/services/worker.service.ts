import prisma from "../lib/prisma";
import { NotFoundError } from "../utils/errors";

export class WorkerService {
  static async registerWorker(data: {
    hostname: string;
    name: string;
    maxConcurrency?: number;
  }) {
    return await prisma.worker.create({
      data: {
        hostname: data.hostname,
        name: data.name,
        maxConcurrency: data.maxConcurrency ?? 5,
        status: "IDLE",
        lastHeartbeatAt: new Date(),
      },
    });
  }

  static async listWorkers() {
    return await prisma.worker.findMany({
      orderBy: { lastHeartbeatAt: "desc" },
      include: {
        _count: {
          select: { executions: true },
        },
      },
    });
  }

  static async getWorkerById(workerId: string) {
    const worker = await prisma.worker.findUnique({
      where: { id: workerId },
      include: {
        executions: {
          take: 10,
          orderBy: { startedAt: "desc" },
          include: {
            job: true,
          },
        },
        heartbeats: {
          take: 20,
          orderBy: { timestamp: "desc" },
        },
      },
    });

    if (!worker) {
      throw new NotFoundError("Worker not found");
    }

    return worker;
  }

  static async updateWorkerStatus(
    workerId: string,
    status: "IDLE" | "BUSY" | "DRAINING" | "OFFLINE"
  ) {
    await WorkerService.getWorkerById(workerId);

    return await prisma.worker.update({
      where: { id: workerId },
      data: {
        status,
        lastHeartbeatAt: new Date(),
        stoppedAt: status === "OFFLINE" ? new Date() : null,
      },
    });
  }
}
