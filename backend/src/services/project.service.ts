import prisma from "../lib/prisma";
import { OrganizationService } from "./organization.service";
import { ForbiddenError, NotFoundError } from "../utils/errors";

export class ProjectService {
  static async createProject(
    userId: string,
    organizationId: string,
    name: string,
    slug?: string,
    description?: string
  ) {
    await OrganizationService.verifyUserAccess(userId, organizationId);
    const projectSlug = slug || name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

    return await prisma.project.create({
      data: {
        organizationId,
        name,
        slug: projectSlug,
        description,
      },
    });
  }

  static async getOrganizationProjects(userId: string, organizationId: string) {
    await OrganizationService.verifyUserAccess(userId, organizationId);

    return await prisma.project.findMany({
      where: { organizationId },
      include: {
        _count: {
          select: { queues: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  static async getProjectById(userId: string, projectId: string) {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: {
        organization: true,
        queues: true,
      },
    });

    if (!project) {
      throw new NotFoundError("Project not found");
    }

    await OrganizationService.verifyUserAccess(userId, project.organizationId);
    return project;
  }
}
