import { Response, NextFunction } from "express";
import { ProjectService } from "../services/project.service";
import { sendSuccess } from "../utils/response";
import { AuthenticatedRequest } from "../types";

export class ProjectController {
  static async create(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { organizationId, name, slug, description } = req.body;
      const project = await ProjectService.createProject(
        req.user!.id,
        organizationId,
        name,
        slug,
        description
      );
      return sendSuccess(res, project, "Project created successfully", 201);
    } catch (error) {
      next(error);
    }
  }

  static async listByOrg(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const organizationId = req.params.organizationId as string;
      const projects = await ProjectService.getOrganizationProjects(
        req.user!.id,
        organizationId
      );
      return sendSuccess(res, projects, "Projects retrieved successfully");
    } catch (error) {
      next(error);
    }
  }

  static async getById(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const id = req.params.id as string;
      const project = await ProjectService.getProjectById(req.user!.id, id);
      return sendSuccess(res, project, "Project retrieved successfully");
    } catch (error) {
      next(error);
    }
  }
}
