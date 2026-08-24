import { PrismaClient } from "../../backend/src/generated/prisma";
import { PrismaPg } from "@prisma/adapter-pg";
import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.join(__dirname, "../../backend/.env") });
dotenv.config();

const connectionString = process.env.DATABASE_URL || "postgresql://postgres:Postgres%40123@localhost:5432/distributed_scheduler";

const adapter = new PrismaPg({
  connectionString,
});

export const prisma = new PrismaClient({
  adapter,
});
