import type { Request, Response, NextFunction } from "express";
import { AppError } from "../utils/AppError.ts";
import { sendSuccess } from "../utils/response.ts";
import {
  sendForgotPasswordOtpService,
  resetPasswordWithOtpService,
} from "../services/forgotPasswordService.ts";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validatePassword(password: string) {
  if (password.length < 8) {
    throw new AppError(400, "Password must be at least 8 characters long.");
  }

  if (!/[A-Z]/.test(password)) {
    throw new AppError(
      400,
      "Password must include at least one uppercase letter.",
    );
  }

  if (!/[a-z]/.test(password)) {
    throw new AppError(
      400,
      "Password must include at least one lowercase letter.",
    );
  }

  if (!/\d/.test(password)) {
    throw new AppError(400, "Password must include at least one number.");
  }

  if (!/[@$!%*#?&]/.test(password)) {
    throw new AppError(
      400,
      "Password must include at least one special character.",
    );
  }
}

async function sendForgotPasswordOtpController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const email = req.body.email?.trim().toLowerCase();

    if (!email) {
      throw new AppError(400, "Email is required.");
    }

    if (!emailPattern.test(email)) {
      throw new AppError(400, "Invalid email format.");
    }

    const result = await sendForgotPasswordOtpService(email);

    return sendSuccess(res, 200, "Password reset OTP generated.", result);
  } catch (error) {
    next(error);
  }
}

async function resetPasswordController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const email = req.body.email?.trim().toLowerCase();
    const otp = req.body.otp?.trim();
    const newPassword = req.body.newPassword;

    if (!email || !otp || !newPassword) {
      throw new AppError(400, "Email, OTP, and new password are required.");
    }

    if (!emailPattern.test(email)) {
      throw new AppError(400, "Invalid email format.");
    }

    validatePassword(newPassword);

    await resetPasswordWithOtpService(email, otp, newPassword);

    return sendSuccess(
      res,
      200,
      "Password reset successfully. Please login again.",
    );
  } catch (error) {
    next(error);
  }
}

export { sendForgotPasswordOtpController, resetPasswordController };
