import os from "os";
import { prisma } from "./db";
import { HeartbeatService } from "./heartbeater/heartbeat.service";
import { QueuePoller } from "./poller/queue.poller";
import { JobExecutor } from "./executor/job.executor";
import { GracefulShutdown } from "./shutdown/graceful.shutdown";

const hostname = os.hostname();
const workerName = process.env.WORKER_NAME || `Worker-${process.pid}`;
const maxConcurrency = parseInt(process.env.WORKER_MAX_CONCURRENCY || "5", 10);
const pollIntervalMs = parseInt(process.env.WORKER_POLL_INTERVAL || "1000", 10);

let activeJobsCount = 0;
let isShuttingDown = false;

async function bootstrap() {
  console.log(`=================== STARTING WORKER SERVICE ===================`);
  console.log(`- Worker Name: ${workerName}`);
  console.log(`- Hostname: ${hostname}`);
  console.log(`- Max Concurrency: ${maxConcurrency}`);
  console.log(`- Poll Interval: ${pollIntervalMs}ms`);
  console.log(`===============================================================`);

  // 1. Register worker in Database
  const worker = await prisma.worker.create({
    data: {
      hostname,
      name: workerName,
      maxConcurrency,
      activeJobsCount: 0,
      status: "IDLE",
      startedAt: new Date(),
      lastHeartbeatAt: new Date(),
    },
  });

  console.log(`[Worker ${worker.id}] Successfully registered in PostgreSQL.`);

  // 2. Start Heartbeat Service
  const heartbeatService = new HeartbeatService(worker.id, 10000);
  heartbeatService.start();

  // 3. Setup Graceful Shutdown
  GracefulShutdown.setup(
    worker.id,
    heartbeatService,
    () => activeJobsCount,
    () => {
      isShuttingDown = true;
    }
  );

  // 4. Main Polling Loop
  while (!isShuttingDown) {
    try {
      if (activeJobsCount < maxConcurrency) {
        const jobId = await QueuePoller.claimNextJob();

        if (jobId) {
          activeJobsCount++;

          // Update worker active jobs count & BUSY status
          await prisma.worker.update({
            where: { id: worker.id },
            data: {
              status: "BUSY",
              activeJobsCount,
            },
          });

          // Asynchronously execute job
          JobExecutor.executeJob(worker.id, jobId).finally(async () => {
            activeJobsCount = Math.max(0, activeJobsCount - 1);

            try {
              const newStatus = activeJobsCount === 0 ? "IDLE" : "BUSY";
              await prisma.worker.update({
                where: { id: worker.id },
                data: {
                  status: isShuttingDown ? "DRAINING" : newStatus,
                  activeJobsCount,
                },
              });
            } catch (err) {
              // Ignore shutdown race condition
            }
          });
        }
      }
    } catch (error) {
      console.error(`[Worker ${worker.id}] Poller error:`, error);
    }

    await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
  }
}

bootstrap().catch((err) => {
  console.error("Worker failed to start:", err);
  process.exit(1);
});
