import express from "express";
import {
  sendForgotPasswordOtpController,
  resetPasswordController,
} from "../controllers/forgotPasswordController.ts";

const router = express.Router();

router.post("/forgot-password/send-otp", sendForgotPasswordOtpController);
router.post("/forgot-password/reset", resetPasswordController);

export { router as forgotRoutes };
