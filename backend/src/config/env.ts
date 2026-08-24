import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  PORT: z.string().default("5000"),
  DATABASE_URL: z.string(),
  JWT_SECRET: z.string().default("super-secret-jwt-key-for-distributed-scheduler"),
  NODE_ENV: z.string().default("development"),
  WORKER_HEARTBEAT_TIMEOUT_MS: z.string().default("30000"),
  HEALTH_MONITOR_INTERVAL_MS: z.string().default("10000"),
});

const _env = envSchema.safeParse(process.env);

if (!_env.success) {
  console.error("Invalid environment variables:", _env.error.format());
  throw new Error("Invalid environment variables");
}

export const config = _env.data;
