import { prisma } from "../db";
import { HeartbeatService } from "../heartbeater/heartbeat.service";

export class GracefulShutdown {
  static setup(
    workerId: string,
    heartbeatService: HeartbeatService,
    getActiveJobsCount: () => number,
    onShutdownInitiated: () => void
  ) {
    const handleShutdown = async (signal: string) => {
      console.log(`\n[Worker ${workerId}] Received ${signal}. Initiating graceful shutdown...`);
      onShutdownInitiated();

      // Stop heartbeat pulses
      heartbeatService.stop();

      // Update worker status to DRAINING
      try {
        await prisma.worker.update({
          where: { id: workerId },
          data: { status: "DRAINING" },
        });
      } catch (e) {
        // Ignore if DB connection fails
      }

      // Wait for active jobs to finish (up to 15 seconds)
      const timeoutMs = 15000;
      const startTime = Date.now();

      while (getActiveJobsCount() > 0 && Date.now() - startTime < timeoutMs) {
        console.log(`[Worker ${workerId}] Waiting for ${getActiveJobsCount()} active jobs to complete...`);
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }

      // Mark worker OFFLINE
      try {
        await prisma.worker.update({
          where: { id: workerId },
          data: {
            status: "OFFLINE",
            stoppedAt: new Date(),
          },
        });
        console.log(`[Worker ${workerId}] Status updated to OFFLINE.`);
      } catch (err) {
        console.error(`[Worker ${workerId}] Failed to update OFFLINE status:`, err);
      } finally {
        await prisma.$disconnect();
        console.log(`[Worker ${workerId}] Database disconnected. Shutdown complete.`);
        process.exit(0);
      }
    };

    process.on("SIGINT", () => handleShutdown("SIGINT"));
    process.on("SIGTERM", () => handleShutdown("SIGTERM"));
  }
}
