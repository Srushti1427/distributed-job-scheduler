import { Request, Response, NextFunction } from "express";
import { WorkerService } from "../services/worker.service";
import { sendSuccess } from "../utils/response";

export class WorkerController {
  static async register(req: Request, res: Response, next: NextFunction) {
    try {
      const worker = await WorkerService.registerWorker(req.body);
      return sendSuccess(res, worker, "Worker registered successfully", 201);
    } catch (error) {
      next(error);
    }
  }

  static async list(_req: Request, res: Response, next: NextFunction) {
    try {
      const workers = await WorkerService.listWorkers();
      return sendSuccess(res, workers, "Workers retrieved successfully");
    } catch (error) {
      next(error);
    }
  }

  static async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const id = req.params.id as string;
      const worker = await WorkerService.getWorkerById(id);
      return sendSuccess(res, worker, "Worker details retrieved successfully");
    } catch (error) {
      next(error);
    }
  }

  static async updateStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const id = req.params.id as string;
      const { status } = req.body;
      const worker = await WorkerService.updateWorkerStatus(id, status);
      return sendSuccess(res, worker, "Worker status updated successfully");
    } catch (error) {
      next(error);
    }
  }
}
