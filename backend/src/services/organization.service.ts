import prisma from "../lib/prisma";
import { ForbiddenError, NotFoundError } from "../utils/errors";

export type OrganizationRole = "OWNER" | "ADMIN" | "MEMBER" | "VIEWER";

export class OrganizationService {
  static async createOrganization(userId: string, name: string, slug?: string) {
    const orgSlug = slug || name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now();

    return await prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name,
          slug: orgSlug,
        },
      });

      await tx.organizationUser.create({
        data: {
          userId,
          organizationId: org.id,
          role: "OWNER",
        },
      });

      return org;
    });
  }

  static async getUserOrganizations(userId: string) {
    const memberships = await prisma.organizationUser.findMany({
      where: { userId },
      include: {
        organization: true,
      },
    });

    return memberships.map((m) => ({
      ...m.organization,
      userRole: m.role,
    }));
  }

  static async verifyUserAccess(
    userId: string,
    organizationId: string,
    allowedRoles?: OrganizationRole[]
  ) {
    const membership = await prisma.organizationUser.findUnique({
      where: {
        organizationId_userId: {
          organizationId,
          userId,
        },
      },
    });

    if (!membership) {
      throw new ForbiddenError("You do not have access to this organization");
    }

    if (allowedRoles && allowedRoles.length > 0) {
      if (!allowedRoles.includes(membership.role as OrganizationRole)) {
        throw new ForbiddenError(
          `Insufficient organization permissions. Required: [${allowedRoles.join(
            ", "
          )}], Granted: ${membership.role}`
        );
      }
    }

    return membership;
  }
}
