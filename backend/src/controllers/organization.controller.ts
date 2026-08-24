import { Response, NextFunction } from "express";
import { OrganizationService } from "../services/organization.service";
import { sendSuccess } from "../utils/response";
import { AuthenticatedRequest } from "../types";

export class OrganizationController {
  static async create(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { name, slug } = req.body;
      const org = await OrganizationService.createOrganization(req.user!.id, name, slug);
      return sendSuccess(res, org, "Organization created successfully", 201);
    } catch (error) {
      next(error);
    }
  }

  static async list(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const orgs = await OrganizationService.getUserOrganizations(req.user!.id);
      return sendSuccess(res, orgs, "Organizations retrieved successfully");
    } catch (error) {
      next(error);
    }
  }
}
