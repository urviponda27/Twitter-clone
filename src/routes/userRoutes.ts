import express from "express";

import {
  changePasswordController,
  createTweetController,
  deleteTweetController,
  editTweetController,
  finishRegistrationController,
  getSingleTweetController,
  getUserProfileController,
  loginController,
  resendOtpController,
  savePasswordController,
  saveProfilePictureController,
  saveUsernameController,
  sendOtpController,
  showBasicRegisterPage,
  toggleLikeTweetController,
  showBioPage,
  showDidNotReceiveEmailPage,
  showEmailSimulationPage,
  showPasswordPage,
  showProfilePicturePage,
  showUsernamePage,
  showVerifyOtpPage,
  updateProfileController,
  verifyOtpController,
  createCommentController,
} from "../controllers/userController.ts";

import { verifyToken } from "../middlewares/authMiddlware.ts";
import { upload } from "../middlewares/uploadMiddleware.ts";

const router = express.Router();

/* REGISTRATION ROUTES */
router.get("/register/basic", showBasicRegisterPage);
router.post("/register/send-otp", sendOtpController);

router.get("/register/email-simulation", showEmailSimulationPage);

router.get("/register/verify-otp", showVerifyOtpPage);
router.post("/register/verify-otp", verifyOtpController);

router.get("/register/did-not-receive-email", showDidNotReceiveEmailPage);
router.post("/register/resend-otp", resendOtpController);

router.get("/register/password", showPasswordPage);
router.post("/register/password", savePasswordController);

router.get("/register/username", showUsernamePage);
router.post("/register/username", saveUsernameController);

router.get("/register/profile-picture", showProfilePicturePage);
router.post(
  "/register/profile-picture",
  upload.single("profilePicture"),
  saveProfilePictureController,
);

router.get("/register/bio", showBioPage);
router.post("/register/bio", finishRegistrationController);

/* AUTH ROUTES */
router.post("/login", loginController);
router.patch("/change-password", verifyToken, changePasswordController);

/* PROFILE ROUTES */
router.post(
  "/profile/edit",
  verifyToken,
  upload.fields([
    { name: "profilePicture", maxCount: 1 },
    { name: "coverPicture", maxCount: 1 },
  ]),
  updateProfileController,
);

router.get("/profile/:username", verifyToken, getUserProfileController);

/* TWEET ROUTES */
router.post(
  "/tweets",
  verifyToken,
  upload.single("tweetImage"),
  createTweetController,
);

router.post("/tweets/:tweetId/delete", verifyToken, deleteTweetController);

router.get("/tweets/:tweetId", getSingleTweetController);
router.delete("/tweets/:tweetId", verifyToken, deleteTweetController);
router.patch("/tweets/:tweetId", verifyToken, editTweetController);
router.post("/tweets/:tweetId/edit", verifyToken, editTweetController);

router.post("/tweets/:tweetId/like", verifyToken, toggleLikeTweetController);

router.post("/tweets/:tweetId/comments", verifyToken, createCommentController);
export { router as userRoutes };
