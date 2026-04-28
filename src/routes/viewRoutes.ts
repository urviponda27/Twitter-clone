import express from "express";
import { verifyToken } from "../middlewares/authMiddlware.ts";
import {
  showEditProfilePage,
  showOwnProfilePage,
  showTweetDetailPage,
} from "../controllers/userController.ts";
import {
  getAllTweetsService,
  getOwnProfileService,
} from "../services/userService.ts";

const router = express.Router();

router.get("/", (req, res) => {
  res.render("home");
});

router.get("/login", (req, res) => {
  res.render("auth/login", { error: null });
});

router.get("/home", verifyToken, async (req, res, next) => {
  try {
    const userId = (req as any).user.userId;

    const user = await getOwnProfileService(userId);
    const tweets = await getAllTweetsService();

    return res.render("feed/home", {
      user,
      tweets,
    });
  } catch (error) {
    next(error);
  }
});
router.get("/tweet/:tweetId", verifyToken, showTweetDetailPage);
router.get("/profile/me", verifyToken, showOwnProfilePage);

router.get("/profile/edit", verifyToken, showEditProfilePage);

export { router as viewRoutes };
