import { prisma } from "../db";
import os from "os";

export class HeartbeatService {
  private timer: NodeJS.Timeout | null = null;

  constructor(private workerId: string, private intervalMs: number = 10000) {}

  public start() {
    this.timer = setInterval(() => this.pulse(), this.intervalMs);
  }

  public async pulse() {
    try {
      const freeMem = os.freemem();
      const totalMem = os.totalmem();
      const usedMemMb = (totalMem - freeMem) / (1024 * 1024);
      const cpuUsagePct = (os.loadavg()[0] || 0) * 10;

      await prisma.$transaction([
        prisma.worker.update({
          where: { id: this.workerId },
          data: { lastHeartbeatAt: new Date() },
        }),
        prisma.workerHeartbeat.create({
          data: {
            workerId: this.workerId,
            cpuUsagePct,
            memoryUsageMb: usedMemMb,
            activeThreads: 1,
            timestamp: new Date(),
          },
        }),
      ]);
    } catch (error) {
      console.error(`[Worker ${this.workerId}] Heartbeat failed:`, error);
    }
  }

  public stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
