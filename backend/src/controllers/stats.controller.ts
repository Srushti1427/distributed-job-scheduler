import { Response, NextFunction } from "express";
import { StatsService } from "../services/stats.service";
import { sendSuccess } from "../utils/response";
import { AuthenticatedRequest } from "../types";

export class StatsController {
  static async getOverview(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const stats = await StatsService.getOverviewStats(req.user!.id);
      return sendSuccess(res, stats, "Overview statistics retrieved successfully");
    } catch (error) {
      next(error);
    }
  }
}
