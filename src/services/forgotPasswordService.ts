import bcrypt from "bcrypt";
import { db } from "../config/db.ts";
import { AppError } from "../utils/AppError.ts";
import type { RowDataPacket, ResultSetHeader } from "mysql2";

const resetOtpStore = new Map<string, { otp: string; expiresAt: number }>();

async function sendForgotPasswordOtpService(email: string) {
  const [rows] = await db.execute<RowDataPacket[]>(
    "SELECT UserID, Email FROM Users WHERE Email = ? LIMIT 1",
    [email],
  );

  if (rows.length === 0) {
    throw new AppError(404, "No account found with this email.");
  }

  const otp = Math.floor(100000 + Math.random() * 900000).toString();

  // New OTP automatically invalidates previous OTP for same email
  resetOtpStore.set(email, {
    otp,
    expiresAt: Date.now() + 2 * 60 * 1000,
  });

  setTimeout(
    () => {
      resetOtpStore.delete(email);
    },
    2 * 60 * 1000,
  );

  return {
    otp, // only for Postman / email simulation page
    expiresIn: 120,
  };
}

async function resetPasswordWithOtpService(
  email: string,
  otp: string,
  newPassword: string,
) {
  const record = resetOtpStore.get(email);

  if (!record) {
    throw new AppError(400, "OTP expired or not found.");
  }

  if (Date.now() > record.expiresAt) {
    resetOtpStore.delete(email);
    throw new AppError(400, "OTP expired.");
  }

  if (record.otp !== otp) {
    throw new AppError(400, "Invalid OTP.");
  }

  const [rows] = await db.execute<RowDataPacket[]>(
    "SELECT UserID, PasswordHash FROM Users WHERE Email = ? LIMIT 1",
    [email],
  );

  if (rows.length === 0) {
    throw new AppError(404, "User not found.");
  }

  const user = rows[0];

  const isSamePassword = await bcrypt.compare(newPassword, user?.PasswordHash);

  if (isSamePassword) {
    throw new AppError(
      400,
      "New password cannot be the same as the old password.",
    );
  }

  const newPasswordHash = await bcrypt.hash(newPassword, 10);

  await db.execute<ResultSetHeader>(
    "UPDATE Users SET PasswordHash = ? WHERE Email = ?",
    [newPasswordHash, email],
  );

  resetOtpStore.delete(email);

  return true;
}

export { sendForgotPasswordOtpService, resetPasswordWithOtpService };
