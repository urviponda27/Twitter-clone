import bcrypt from "bcrypt";
import "dotenv/config";
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import {
  changePasswordService,
  checkUsernameAvailableService,
  createFinalUserService,
  createTweetService,
  deleteTweetService,
  editTweetService,
  getAllTweetsService,
  getOwnProfileService,
  toggleLikeTweetService,
  getSingleTweetService,
  getUserProfileService,
  loginService,
  getTweetsByUserIdService,
  sendRegistrationOtpService,
  updateProfileService,
  verifyRegistrationOtpService,
  getTweetCommentsService,
  createCommentService,
} from "../services/userService.ts";
import type { UserLoginInput } from "../types/userTypes.ts";
import { AppError } from "../utils/AppError.ts";
import { sendSuccess } from "../utils/response.ts";
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function showBasicRegisterPage(req: Request, res: Response) {
  res.render("register/basic", {
    error: null,
    oldData: {},
  });
}
async function sendOtpController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const displayName = req.body.displayName?.trim();
    const email = req.body.email?.trim().toLowerCase();
    const dob = req.body.dob;
    const timeZone = req.body.timeZone || "UTC";
    if (!displayName || !email || !dob) {
      return res.status(400).render("register/basic", {
        error: "Name, email and date of birth are required.",
        oldData: { displayName, email, dob, timeZone },
      });
    }

    if (!emailPattern.test(email)) {
      return res.status(400).render("register/basic", {
        error: "Please enter a valid email address.",
        oldData: { displayName, email, dob },
      });
    }

    const result = await sendRegistrationOtpService(email);

    req.session.registration = {
      displayName,
      email,
      dob,
      timeZone,
      emailVerified: false,
    };

    req.session.simulatedOtp = result.otp;

    return res.redirect("/api/users/register/email-simulation");
  } catch (error: any) {
    return res.status(error.statusCode || 500).render("register/basic", {
      error: error.message || "Something went wrong. Please try again.",
      oldData: {
        displayName: req.body.displayName,
        email: req.body.email,
        dob: req.body.dob,
      },
    });
  }
}

function showEmailSimulationPage(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.session.registration?.email) {
      throw new AppError(400, "Please start registration first.");
    }

    res.render("register/emailSimulation", {
      email: req.session.registration.email,
      otp: req.session.simulatedOtp,
      expiresIn: 120,
      error: null,
    });
    // return res.json({
    //   message: "Email simulation",
    //   email: req.session.registration.email,
    //   otp: req.session.simulatedOtp,
    //   expiresIn: 120,
    // });
  } catch (error) {
    next(error);
  }
}
function showDidNotReceiveEmailPage(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.session.registration?.email) {
      throw new AppError(400, "Please start registration first.");
    }

    res.render("register/didNotReceiveEmail", {
      email: req.session.registration.email,
      error: null,
    });
  } catch (error) {
    next(error);
  }
}
function showVerifyOtpPage(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.session.registration?.email) {
      throw new AppError(400, "Please start registration first.");
    }

    res.render("register/verifyOtp", {
      email: req.session.registration.email,
      error: null,
    });
    // return res.json({
    //   message: "Enter OTP",
    //   email: req.session.registration.email,
    // });
  } catch (error) {
    next(error);
  }
}

async function verifyOtpController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const otp = req.body.otp?.trim();
    const email = req.session.registration?.email;

    if (!email) {
      throw new AppError(400, "Registration session expired. Start again.");
    }

    if (!otp) {
      throw new AppError(400, "OTP is required.");
    }

    await verifyRegistrationOtpService(email, otp);

    req.session.registration!.emailVerified = true;
    delete req.session.simulatedOtp;

    return res.redirect("/api/users/register/password");
    // return res.json({
    //   message: "OTP verified",
    //   next: "/api/users/register/password",
    // });
  } catch (error) {
    next(error);
  }
}
async function resendOtpController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const email = req.session.registration?.email;

    if (!email) {
      throw new AppError(400, "Registration session expired. Start again.");
    }

    const result = await sendRegistrationOtpService(email);

    req.session.simulatedOtp = result.otp;

    return res.redirect("/api/users/register/email-simulation");
  } catch (error: any) {
    return res
      .status(error.statusCode || 500)
      .render("register/emailSimulation", {
        email: req.session.registration?.email,
        otp: req.session.simulatedOtp,
        expiresIn: error.remainingSeconds || 120,
        error: error.message || "Something went wrong. Please try again.",
      });
  }
}
function showPasswordPage(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.session.registration?.emailVerified) {
      throw new AppError(400, "Please verify your email first.");
    }

    return res.render("register/password", {
      error: null,
    });
  } catch (error) {
    next(error);
  }
}
async function savePasswordController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const password = req.body.password;
    const confirmPassword = req.body.confirmPassword;

    if (!req.session.registration?.emailVerified) {
      return res.status(400).render("register/password", {
        error: "Please verify your email first.",
      });
    }

    if (!password || !confirmPassword) {
      return res.status(400).render("register/password", {
        error: "Password and confirm password are required.",
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).render("register/password", {
        error: "Password and confirm password do not match.",
      });
    }

    if (password.length < 8) {
      return res.status(400).render("register/password", {
        error: "Password must be at least 8 characters.",
      });
    }

    if (!/[A-Z]/.test(password)) {
      return res.status(400).render("register/password", {
        error: "Password must include at least one uppercase letter.",
      });
    }

    if (!/[a-z]/.test(password)) {
      return res.status(400).render("register/password", {
        error: "Password must include at least one lowercase letter.",
      });
    }

    if (!/\d/.test(password)) {
      return res.status(400).render("register/password", {
        error: "Password must include at least one number.",
      });
    }

    if (!/[@$!%*#?&]/.test(password)) {
      return res.status(400).render("register/password", {
        error: "Password must include at least one special character.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    req.session.registration.passwordHash = passwordHash;

    return res.redirect("/api/users/register/username");
  } catch (error: any) {
    return res.status(error.statusCode || 500).render("register/password", {
      error: error.message || "Something went wrong. Please try again.",
    });
  }
}

function showUsernamePage(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.session.registration?.passwordHash) {
      throw new AppError(400, "Please set password first.");
    }

    return res.render("register/username", {
      error: null,
    });
    // return res.json({
    //   message: "Enter username",
    // });
  } catch (error) {
    next(error);
  }
}
async function saveUsernameController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const username = req.body.username?.trim();

    if (!username) {
      return res.status(400).render("register/username", {
        error: "Username is required.",
      });
    }

    await checkUsernameAvailableService(username);

    req.session.registration!.username = username;

    return res.redirect("/api/users/register/profile-picture");
  } catch (error: any) {
    return res.status(error.statusCode || 500).render("register/username", {
      error: error.message || "Something went wrong. Please try again.",
    });
  }
}
function showProfilePicturePage(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.session.registration?.passwordHash) {
      throw new AppError(400, "Please complete previous steps first.");
    }

    return res.render("register/profilePicture", {
      error: null,
    });
  } catch (error) {
    next(error);
  }
}
function saveProfilePictureController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const profilePicture = req.file
      ? `/uploads/${req.file.filename}`
      : "/uploads/default-avatar.png";

    req.session.registration!.profilePicture = profilePicture;

    return res.redirect("/api/users/register/bio");
    // return res.json({
    //   message: "Profile picture saved",
    //   next: "/api/users/register/bio",
    // });
  } catch (error) {
    next(error);
  }
}
function showBioPage(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.session.registration?.profilePicture) {
      throw new AppError(400, "Please complete profile picture step first.");
    }

    return res.render("register/bio", {
      error: null,
    });
  } catch (error) {
    next(error);
  }
}

async function finishRegistrationController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.session.registration) {
      throw new AppError(400, "Registration session expired.");
    }

    req.session.registration.bio = req.body.bio?.trim() || null;

    const result = await createFinalUserService(req.session.registration);

    req.session.destroy((err) => {
      if (err) {
        return next(new AppError(500, "Session cleanup failed"));
      }

      res.clearCookie("connect.sid");

      return res.redirect("/login");
    });
  } catch (error) {
    next(error);
  }
}
async function loginController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const identifier = req.body.identifier?.trim();
    const password = req.body.password;
    const rememberMe = req.body.rememberMe === "true";

    if (!identifier) {
      throw new AppError(400, "Provide username, email, or phone number.");
    }

    if (!password) {
      throw new AppError(400, "Password is required.");
    }

    const user = await loginService({
      identifier,
      password,
      rememberMe,
    } as UserLoginInput);

    const accessToken = jwt.sign(
      { uid: user.userId },
      process.env.JWT_ACCESS_SECRET!,
      { expiresIn: "15m" },
    );

    const refreshToken = jwt.sign(
      { uid: user.userId },
      process.env.JWT_REFRESH_SECRET!,
      { expiresIn: rememberMe ? "30d" : "1d" },
    );

    res.cookie("accessToken", accessToken, {
      httpOnly: true,
      maxAge: 15 * 60 * 1000,
    });

    res.cookie("refreshToken", refreshToken, {
      httpOnly: true,
      maxAge: rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000,
    });

    return res.redirect("/home");
  } catch (error: any) {
    return res.status(error.statusCode || 500).render("auth/login", {
      error: error.message || "Something went wrong. Please try again.",
    });
  }
}
async function updateProfileController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = (req as any).user.userId;

    const files = req.files as {
      profilePicture?: Express.Multer.File[];
      coverPicture?: Express.Multer.File[];
    };

    const profilePicture = files?.profilePicture?.[0]
      ? `/uploads/${files.profilePicture[0].filename}`
      : null;

    const coverPicture = files?.coverPicture?.[0]
      ? `/uploads/${files.coverPicture[0].filename}`
      : null;

    const {
      displayName,
      username,
      bio,
      location,
      website,
      phoneNumber,
      timeZone,
    } = req.body;

    await updateProfileService({
      userId,
      displayName,
      username,
      bio,
      location,
      website,
      phoneNumber,
      timeZone,
      profilePicture,
      coverPicture,
    });

    const profile = await getOwnProfileService(userId);

    return res.render("profile/editProfile", {
      profile,
      error: null,
      success: "Profile updated successfully.",
    });
  } catch (error: any) {
    const userId = (req as any).user.userId;
    const profile = await getOwnProfileService(userId);

    return res.status(error.statusCode || 500).render("profile/editProfile", {
      profile,
      error: error.message || "Something went wrong.",
      success: null,
    });
  }
}
// Other user profile
async function getUserProfileController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const username = req.params.username;

    if (!username || Array.isArray(username)) {
      throw new AppError(400, "Invalid username");
    }
    const profile = await getUserProfileService(username);

    return sendSuccess(res, 200, "User profile fetched successfully", profile);
  } catch (error) {
    next(error);
  }
}
async function changePasswordController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = (req as any).user.userId;

    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      throw new AppError(
        400,
        "Current password and new password are required.",
      );
    }

    if (newPassword.length < 8) {
      throw new AppError(400, "Password must be at least 8 characters long.");
    }

    if (!/[A-Z]/.test(newPassword)) {
      throw new AppError(
        400,
        "Password must include at least one uppercase letter.",
      );
    }

    if (!/[a-z]/.test(newPassword)) {
      throw new AppError(
        400,
        "Password must include at least one lowercase letter.",
      );
    }

    if (!/\d/.test(newPassword)) {
      throw new AppError(400, "Password must include at least one number.");
    }

    if (!/[@$!%*#?&]/.test(newPassword)) {
      throw new AppError(
        400,
        "Password must include at least one special character.",
      );
    }

    await changePasswordService(userId, currentPassword, newPassword);

    return sendSuccess(res, 200, "Password changed successfully.");
  } catch (error) {
    next(error);
  }
}
async function createTweetController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = (req as any).user.userId;
    const content = req.body.content?.trim() || "";
    const file = req.file as Express.Multer.File | undefined;
    const mediaUrl = file ? `/uploads/${file.filename}` : null;

    await createTweetService(userId, content, mediaUrl);

    return res.redirect("/home");
  } catch (error) {
    next(error);
  }
}

async function getAllTweetsController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const tweets = await getAllTweetsService();

    // For API / Postman
    return sendSuccess(res, 200, "Tweets fetched successfully", tweets);

    // For EJS later
    // return res.render("tweets/feed", { tweets });
  } catch (error) {
    next(error);
  }
}
async function getSingleTweetController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const tweetId = Number(req.params.tweetId);

    if (!tweetId) {
      throw new AppError(400, "Invalid tweet id");
    }

    const tweet = await getSingleTweetService(tweetId);

    // For API / Postman
    return sendSuccess(res, 200, "Tweet fetched successfully", tweet);

    // For EJS later
    // return res.render("tweets/detail", { tweet });
  } catch (error) {
    next(error);
  }
}
async function deleteTweetController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const tweetId = Number(req.params.tweetId);
    const userId = (req as any).user.userId;

    if (!tweetId) {
      throw new AppError(400, "Invalid tweet id");
    }

    await deleteTweetService(tweetId, userId);

    return res.redirect("/home");
  } catch (error) {
    next(error);
  }
}
async function editTweetController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const tweetId = Number(req.params.tweetId);
    const userId = (req as any).user.userId;
    const content = req.body.content?.trim() || "";

    if (!tweetId) {
      throw new AppError(400, "Invalid tweet id.");
    }

    await editTweetService(tweetId, userId, content);

    return res.redirect("/profile/me");
  } catch (error) {
    next(error);
  }
}

async function showEditProfilePage(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = (req as any).user.userId;

    const profile = await getOwnProfileService(userId);

    return res.render("profile/editProfile", {
      profile,
      error: null,
      success: null,
    });
  } catch (error) {
    next(error);
  }
}
async function showOwnProfilePage(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = (req as any).user.userId;

    const profile = await getOwnProfileService(userId);
    const tweets = await getTweetsByUserIdService(userId);

    return res.render("profile/ownProfile", {
      profile,
      tweets,
    });
  } catch (error) {
    next(error);
  }
}
async function toggleLikeTweetController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = (req as any).user.userId;
    const tweetId = Number(req.params.tweetId);

    if (!tweetId) {
      throw new AppError(400, "Invalid tweet id.");
    }

    await toggleLikeTweetService(userId, tweetId);

    return res.redirect("/home");
  } catch (error) {
    next(error);
  }
}
async function createCommentController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = (req as any).user.userId;
    const tweetId = Number(req.params.tweetId);
    const content = req.body.content?.trim();

    if (!tweetId) {
      throw new AppError(400, "Invalid tweet id.");
    }

    await createCommentService(userId, tweetId, content);

    return res.redirect("/home");
  } catch (error) {
    next(error);
  }
}
async function showTweetDetailPage(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const tweetId = Number(req.params.tweetId);
    const userId = (req as any).user.userId;

    if (!tweetId) {
      throw new AppError(400, "Invalid tweet id.");
    }

    const tweet = await getSingleTweetService(tweetId);
    const comments = await getTweetCommentsService(tweetId);
    const user = await getOwnProfileService(userId);

    return res.render("tweets/tweetDetail", {
      tweet,
      comments,
      user,
    });
  } catch (error) {
    next(error);
  }
}
export {
  changePasswordController,
  createTweetController,
  deleteTweetController,
  editTweetController,
  finishRegistrationController,
  getAllTweetsController,
  getSingleTweetController,
  getUserProfileController,
  loginController,
  resendOtpController,
  savePasswordController,
  saveProfilePictureController,
  saveUsernameController,
  sendOtpController,
  showBasicRegisterPage,
  showBioPage,
  showDidNotReceiveEmailPage,
  showEditProfilePage,
  showEmailSimulationPage,
  showOwnProfilePage,
  showPasswordPage,
  showProfilePicturePage,
  showUsernamePage,
  showVerifyOtpPage,
  updateProfileController,
  verifyOtpController,
  toggleLikeTweetController,
  createCommentController,
  showTweetDetailPage,
};
