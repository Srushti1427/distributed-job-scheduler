import { Response, NextFunction } from "express";
import { QueueService } from "../services/queue.service";
import { sendSuccess } from "../utils/response";
import { AuthenticatedRequest } from "../types";

export class QueueController {
  static async create(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const projectId = req.params.projectId as string;
      const queue = await QueueService.createQueue(req.user!.id, projectId, req.body);
      return sendSuccess(res, queue, "Queue created successfully", 201);
    } catch (error) {
      next(error);
    }
  }

  static async listByProject(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const projectId = req.params.projectId as string;
      const queues = await QueueService.getProjectQueues(req.user!.id, projectId);
      return sendSuccess(res, queues, "Queues retrieved successfully");
    } catch (error) {
      next(error);
    }
  }

  static async getById(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const id = req.params.id as string;
      const queue = await QueueService.getQueueById(req.user!.id, id);
      return sendSuccess(res, queue, "Queue details retrieved successfully");
    } catch (error) {
      next(error);
    }
  }

  static async update(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const id = req.params.id as string;
      const queue = await QueueService.updateQueue(req.user!.id, id, req.body);
      return sendSuccess(res, queue, "Queue updated successfully");
    } catch (error) {
      next(error);
    }
  }

  static async pause(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const id = req.params.id as string;
      const queue = await QueueService.setPauseState(req.user!.id, id, true);
      return sendSuccess(res, queue, "Queue paused successfully");
    } catch (error) {
      next(error);
    }
  }

  static async resume(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const id = req.params.id as string;
      const queue = await QueueService.setPauseState(req.user!.id, id, false);
      return sendSuccess(res, queue, "Queue resumed successfully");
    } catch (error) {
      next(error);
    }
  }
}
