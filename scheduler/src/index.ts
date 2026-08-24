import { prisma } from "./db";
import { ScheduleDaemon } from "./schedule.daemon";

const intervalMs = parseInt(process.env.SCHEDULER_INTERVAL_MS || "2000", 10);
let isRunning = false;
let isShuttingDown = false;

async function runSchedulerCycle() {
  if (isRunning || isShuttingDown) {
    return;
  }

  isRunning = true;

  try {
    // 1. Promote delayed/scheduled jobs
    await ScheduleDaemon.promoteScheduledJobs();

    // 2. Process recurring cron schedules
    await ScheduleDaemon.processRecurringSchedules();
  } catch (error) {
    console.error("[SchedulerDaemon] Error during scheduler cycle:", error);
  } finally {
    isRunning = false;
  }
}

async function bootstrap() {
  console.log(`=================== STARTING SCHEDULER DAEMON SERVICE ===================`);
  console.log(`- Cycle Interval: ${intervalMs}ms`);
  console.log(`========================================================================`);

  const handleShutdown = async (signal: string) => {
    console.log(`\n[SchedulerDaemon] Received ${signal}. Stopping scheduler...`);
    isShuttingDown = true;

    // Wait if currently running cycle
    while (isRunning) {
      await new Promise((res) => setTimeout(res, 100));
    }

    await prisma.$disconnect();
    console.log("[SchedulerDaemon] Database disconnected. Graceful shutdown complete.");
    process.exit(0);
  };

  process.on("SIGINT", () => handleShutdown("SIGINT"));
  process.on("SIGTERM", () => handleShutdown("SIGTERM"));

  // Initial cycle run
  await runSchedulerCycle();

  // Periodic cycle execution loop
  const timer = setInterval(() => {
    if (!isShuttingDown) {
      runSchedulerCycle();
    } else {
      clearInterval(timer);
    }
  }, intervalMs);
}

bootstrap().catch((err) => {
  console.error("Scheduler daemon failed to start:", err);
  process.exit(1);
});
