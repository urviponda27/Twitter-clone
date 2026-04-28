import type { Request, Response, NextFunction } from "express";
import { AppError } from "../utils/AppError.ts";
import jwt from "jsonwebtoken";

async function verifyToken(req: Request, res: Response, next: NextFunction) {
  try {
    const token = req.cookies.accessToken;
    if (!token) {
      throw new AppError(401, "Access denied. No token provided.");
    }
    //verify token
    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET!) as {
      uid: number;
    };
    // attach user info to request
    (req as any).user = {
      userId: decoded.uid,
    };
    next(); // allow request
  } catch (error: any) {
    if (error.name === "TokenExpiredError") {
      return next(new AppError(401, "Token expired"));
    }

    return next(new AppError(401, "Invalid token"));
  }
}
export { verifyToken };
