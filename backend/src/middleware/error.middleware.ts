import { Request, Response, NextFunction } from "express";
import { AppError } from "../utils/errors";
import { sendError } from "../utils/response";

export const errorMiddleware = (
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
) => {
  if (err instanceof AppError) {
    return sendError(res, err.message, err.statusCode, err.details);
  }

  // Handle Prisma Database Errors
  if (err.name === "PrismaClientKnownRequestError") {
    const prismaErr = err as any;
    if (prismaErr.code === "P2002") {
      const target = prismaErr.meta?.target || "field";
      return sendError(
        res,
        `Unique constraint violation on ${target}`,
        409
      );
    }
    if (prismaErr.code === "P2025") {
      return sendError(res, "Requested record not found", 404);
    }
  }

  console.error("Unhandled Error:", err);
  return sendError(res, "Internal Server Error", 500);
};
