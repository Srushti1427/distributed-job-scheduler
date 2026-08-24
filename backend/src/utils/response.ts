import { Response } from "express";

const serializeBigInt = (value: any): any => {
  if (typeof value === "bigint") {
    return value.toString();
  }

  if (Array.isArray(value)) {
    return value.map(serializeBigInt);
  }

  if (value !== null && typeof value === "object") {
    const result: any = {};

    for (const [key, val] of Object.entries(value)) {
      result[key] = serializeBigInt(val);
    }

    return result;
  }

  return value;
};

export const sendSuccess = (
  res: Response,
  data: any,
  message: string = "Success",
  statusCode: number = 200
) => {
  return res.status(statusCode).json({
    success: true,
    message,
    data: serializeBigInt(data),
  });
};

export const sendError = (
  res: Response,
  message: string = "An error occurred",
  statusCode: number = 500,
  details: any = null
) => {
  return res.status(statusCode).json({
    success: false,
    message,
    details: serializeBigInt(details),
  });
};