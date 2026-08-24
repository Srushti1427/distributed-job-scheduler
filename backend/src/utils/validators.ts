import { z } from "zod";

export const registerSchema = {
  body: z.object({
    email: z.string().email("Invalid email format"),
    password: z.string().min(6, "Password must be at least 6 characters"),
    fullName: z.string().min(2, "Full name required"),
    orgName: z.string().optional(),
  }),
};

export const loginSchema = {
  body: z.object({
    email: z.string().email("Invalid email format"),
    password: z.string().min(1, "Password required"),
  }),
};

export const createOrgSchema = {
  body: z.object({
    name: z.string().min(2, "Organization name required"),
    slug: z.string().optional(),
  }),
};

export const createProjectSchema = {
  body: z.object({
    organizationId: z.string().uuid("Invalid organization ID"),
    name: z.string().min(2, "Project name required"),
    slug: z.string().optional(),
    description: z.string().optional(),
  }),
};

export const createQueueSchema = {
  params: z.object({
    projectId: z.string().uuid("Invalid project ID"),
  }),
  body: z.object({
    name: z.string().min(2, "Queue name required"),
    defaultPriority: z.number().int().min(-100).max(100).optional(),
    concurrencyLimit: z.number().int().min(1).optional(),
    retryPolicyId: z.string().uuid().optional(),
  }),
};

export const updateQueueSchema = {
  params: z.object({
    id: z.string().uuid("Invalid queue ID"),
  }),
  body: z.object({
    name: z.string().min(2).optional(),
    defaultPriority: z.number().int().min(-100).max(100).optional(),
    concurrencyLimit: z.number().int().min(1).optional(),
    retryPolicyId: z.string().uuid().nullable().optional(),
  }),
};

export const createJobSchema = {
  params: z.object({
    queueId: z.string().uuid("Invalid queue ID"),
  }),
  body: z.object({
    name: z.string().min(1, "Job name required"),
    type: z.enum(["IMMEDIATE", "DELAYED", "SCHEDULED", "RECURRING", "BATCH"]).optional(),
    payload: z.any().optional(),
    priority: z.number().int().optional(),
    scheduledAt: z.string().datetime().or(z.date()).optional(),
    timeoutSec: z.number().int().min(1).optional(),
    maxRetries: z.number().int().min(0).optional(),
    idempotencyKey: z.string().max(255).optional(),
    batchParentId: z.string().uuid().optional(),
  }),
};

export const createBatchSchema = {
  params: z.object({
    queueId: z.string().uuid("Invalid queue ID"),
  }),
  body: z.object({
    batchName: z.string().min(1, "Batch name required"),
    jobs: z.array(
      z.object({
        name: z.string().min(1, "Job name required"),
        payload: z.any().optional(),
        priority: z.number().int().optional(),
        scheduledAt: z.string().datetime().or(z.date()).optional(),
      })
    ).min(1, "At least one job required in batch"),
  }),
};

export const registerWorkerSchema = {
  body: z.object({
    hostname: z.string().min(1, "Hostname required"),
    name: z.string().min(1, "Worker name required"),
    maxConcurrency: z.number().int().min(1).optional(),
  }),
};

export const updateWorkerStatusSchema = {
  params: z.object({
    id: z.string().uuid("Invalid worker ID"),
  }),
  body: z.object({
    status: z.enum(["IDLE", "BUSY", "DRAINING", "OFFLINE"]),
  }),
};
