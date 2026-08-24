import { Response, NextFunction } from "express";
import { JobService } from "../services/job.service";
import { sendSuccess } from "../utils/response";
import { AuthenticatedRequest } from "../types";

export class JobController {
  static async create(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const queueId = req.params.queueId as string;
      const result = await JobService.createJob(req.user!.id, queueId, req.body);
      const status = result.isDuplicate ? 200 : 201;
      const message = result.isDuplicate
        ? "Idempotency key matched existing job"
        : "Job created successfully";

      return sendSuccess(res, result.job, message, status);
    } catch (error) {
      next(error);
    }
  }

  static async createBatch(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const queueId = req.params.queueId as string;
      const result = await JobService.createBatchJobs(req.user!.id, queueId, req.body);
      return sendSuccess(res, result, "Batch jobs created successfully", 201);
    } catch (error) {
      next(error);
    }
  }

  static async listByQueue(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const queueId = req.params.queueId as string;
      const { status, type, page, limit } = req.query;

      const result = await JobService.getQueueJobs(req.user!.id, queueId, {
        status: status as string,
        type: type as string,
        page: page ? parseInt(page as string, 10) : undefined,
        limit: limit ? parseInt(limit as string, 10) : undefined,
      });

      return sendSuccess(res, result, "Jobs retrieved successfully");
    } catch (error) {
      next(error);
    }
  }

  static async getById(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const id = req.params.id as string;
      const job = await JobService.getJobById(req.user!.id, id);
      return sendSuccess(res, job, "Job details retrieved successfully");
    } catch (error) {
      next(error);
    }
  }

  static async cancel(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const id = req.params.id as string;
      const job = await JobService.cancelJob(req.user!.id, id);
      return sendSuccess(res, job, "Job cancelled successfully");
    } catch (error) {
      next(error);
    }
  }

  static async listDLQ(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const queueId = req.query.queueId as string | undefined;
      const entries = await JobService.listDLQ(req.user!.id, queueId);
      return sendSuccess(res, entries, "Dead Letter Queue entries retrieved successfully");
    } catch (error) {
      next(error);
    }
  }

  static async replayDLQ(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const id = req.params.id as string;
      const job = await JobService.replayDLQJob(req.user!.id, id);
      return sendSuccess(res, job, "Dead Letter Queue entry replayed successfully");
    } catch (error) {
      next(error);
    }
  }
}
