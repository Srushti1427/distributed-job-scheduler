import { Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config/env";
import { AuthenticatedRequest, UserPayload } from "../types";
import { UnauthorizedError } from "../utils/errors";

export const authenticateToken = (
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return next(new UnauthorizedError("Access token required"));
  }

  try {
    const payload = jwt.verify(token, config.JWT_SECRET) as UserPayload;
    req.user = payload;
    next();
  } catch (error) {
    return next(new UnauthorizedError("Invalid or expired access token"));
  }
};
