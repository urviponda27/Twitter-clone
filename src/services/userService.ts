import { db } from "../config/db.ts";
import type { UserLoginInput, UpdateProfileInput } from "../types/userTypes.ts";
import bcrypt from "bcrypt";
import type { RowDataPacket, ResultSetHeader } from "mysql2";
import { AppError } from "../utils/AppError.ts";
import fs from "fs";
import path from "path";

async function validateEmailAvailability(email: string) {
  const query = `SELECT UserID FROM Users WHERE Email = ? LIMIT 1`;

  const [rows] = await db.execute<RowDataPacket[]>(query, [email]);

  if (rows.length > 0) {
    throw new AppError(409, "An account with this email already exists.");
  }
}
async function sendRegistrationOtpService(email: string) {
  await validateEmailAvailability(email);

  const [existingRows] = await db.execute<RowDataPacket[]>(
    `
    SELECT OTPID, Attempts, BlockedUntil, ExpiresAt
    FROM OTP_Verifications
    WHERE Email = ?
    AND Purpose = 'registration'
    ORDER BY OTPID DESC
    LIMIT 1
    `,
    [email],
  );

  if (existingRows.length > 0) {
    const existingOtp = existingRows[0];

    if (existingOtp?.BlockedUntil) {
      const blockedTime = new Date(existingOtp.BlockedUntil).getTime();

      if (Date.now() < blockedTime) {
        throw new AppError(
          429,
          "Too many wrong attempts. Please wait 3 minutes before requesting a new OTP.",
        );
      }
    }

    const expiryTime = new Date(existingOtp?.ExpiresAt).getTime();

    if (Date.now() < expiryTime) {
      const remainingSeconds = Math.ceil((expiryTime - Date.now()) / 1000);

      const error: any = new AppError(
        429,
        "Please wait until the OTP timer expires before requesting a new OTP.",
      );

      error.remainingSeconds = remainingSeconds;

      throw error;
    }
  }

  await db.execute(
    `
    DELETE FROM OTP_Verifications
    WHERE Email = ?
    AND Purpose = 'registration'
    `,
    [email],
  );

  const otp = Math.floor(100000 + Math.random() * 900000).toString();

  const otpHash = await bcrypt.hash(otp, 10);

  await db.execute(
    `
    INSERT INTO OTP_Verifications
    (
      UserID,
      Email,
      OTPHash,
      Purpose,
      ExpiresAt,
      Attempts,
      BlockedUntil
    )
    VALUES
    (
      NULL,
      ?,
      ?,
      'registration',
      DATE_ADD(NOW(), INTERVAL 2 MINUTE),
      0,
      NULL
    )
    `,
    [email, otpHash],
  );

  return {
    otp,
    expiresIn: 120,
  };
}
async function verifyRegistrationOtpService(email: string, enteredOtp: string) {
  const [rows] = await db.execute<RowDataPacket[]>(
    `
    SELECT
      OTPID,
      OTPHash,
      ExpiresAt,
      Attempts,
      BlockedUntil
    FROM OTP_Verifications
    WHERE Email = ?
    AND Purpose = 'registration'
    ORDER BY OTPID DESC
    LIMIT 1
    `,
    [email],
  );

  if (rows.length === 0) {
    throw new AppError(400, "OTP expired or not found.");
  }

  const otpRecord = rows[0];

  if (otpRecord?.BlockedUntil) {
    const blockedUntilTime = new Date(otpRecord.BlockedUntil).getTime();

    if (Date.now() < blockedUntilTime) {
      throw new AppError(
        429,
        "Too many wrong attempts. Please wait 3 minutes.",
      );
    }
  }

  const expiryTime = new Date(otpRecord?.ExpiresAt).getTime();

  if (Date.now() > expiryTime) {
    await db.execute(`DELETE FROM OTP_Verifications WHERE OTPID = ?`, [
      otpRecord?.OTPID,
    ]);

    throw new AppError(400, "OTP expired. Please resend OTP.");
  }

  const isMatch = await bcrypt.compare(enteredOtp, otpRecord?.OTPHash);

  if (!isMatch) {
    const currentAttempts = Number(otpRecord?.Attempts || 0);
    const newAttempts = currentAttempts + 1;

    if (newAttempts >= 3) {
      await db.execute(
        `
        UPDATE OTP_Verifications
        SET
          Attempts = ?,
          BlockedUntil = DATE_ADD(NOW(), INTERVAL 3 MINUTE)
        WHERE OTPID = ?
        `,
        [newAttempts, otpRecord?.OTPID],
      );

      throw new AppError(
        429,
        "Too many wrong attempts. Please wait 3 minutes.",
      );
    }

    await db.execute(
      `
      UPDATE OTP_Verifications
      SET Attempts = ?
      WHERE OTPID = ?
      `,
      [newAttempts, otpRecord?.OTPID],
    );

    throw new AppError(400, `Invalid OTP. ${3 - newAttempts} attempts left.`);
  }

  await db.execute(`DELETE FROM OTP_Verifications WHERE OTPID = ?`, [
    otpRecord?.OTPID,
  ]);

  return true;
}
async function checkUsernameAvailableService(username: string) {
  const [rows] = await db.execute<RowDataPacket[]>(
    `SELECT UserID FROM Users WHERE Username = ? LIMIT 1`,
    [username],
  );

  if (rows.length > 0) {
    throw new AppError(409, "This username is already taken.");
  }
}

async function createFinalUserService(data: any) {
  if (
    !data.displayName ||
    !data.email ||
    !data.dob ||
    !data.timeZone ||
    !data.emailVerified ||
    !data.passwordHash
  ) {
    throw new AppError(400, "Incomplete registration data.");
  }

  await validateEmailAvailability(data.email);
  if (data.username) {
    await checkUsernameAvailableService(data.username);
  }

  const insertQuery = `
    INSERT INTO Users
    (
      Username,
      DisplayName,
      Email,
      PasswordHash,
      ProfilePicture,
      CoverPicture,
      Bio,
      Location,
      Website,
      PhoneNumber,
      TimeZone,
      dob,
      IsVerified
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, true)
  `;

  const [result] = await db.execute<ResultSetHeader>(insertQuery, [
    data.username || null,
    data.displayName,
    data.email,
    data.passwordHash,
    data.profilePicture || "/uploads/default-avatar.png",
    "/uploads/default-banner.png",
    data.bio || null,
    null,
    null,
    null,
    data.timeZone || "UTC",
    data.dob,
  ]);

  return result;
}
async function loginService(loginData: UserLoginInput) {
  const identifier = loginData.identifier?.trim();

  if (!identifier) {
    throw new AppError(400, "Provide username, email, or phone number.");
  }

  const password = loginData.password;

  const loginQuery = `
    SELECT 
      UserID, 
      Username, 
      DisplayName, 
      Email, 
      PhoneNumber,
      PasswordHash,
      IsVerified
    FROM Users
    WHERE Username = ?
       OR Email = ?
       OR PhoneNumber = ?
    LIMIT 1
  `;

  const [loginResult] = await db.execute<RowDataPacket[]>(loginQuery, [
    identifier,
    identifier.toLowerCase(),
    identifier,
  ]);

  if (loginResult.length === 0) {
    throw new AppError(
      401,
      "Invalid username, email, phone number or password.",
    );
  }

  const foundLoginUser = loginResult[0];

  const passMatch = await bcrypt.compare(
    password,
    foundLoginUser?.PasswordHash,
  );

  if (!passMatch) {
    throw new AppError(
      401,
      "Invalid username, email, phone number or password.",
    );
  }

  if (!foundLoginUser?.IsVerified) {
    throw new AppError(403, "Please verify your email before login.");
  }

  return {
    userId: foundLoginUser.UserID,
    username: foundLoginUser.Username,
    displayName: foundLoginUser.DisplayName,
    email: foundLoginUser.Email,
  };
}
function deleteImageFromUploads(imagePath: string) {
  const filePath = path.join(process.cwd(), "public", imagePath);

  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (error) {
    console.error("Old image delete failed:", error);
  }
}
async function updateProfileService(data: UpdateProfileInput) {
  const {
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
  } = data;

  const cleanUsername = username?.trim().toLowerCase();
  const cleanDisplayName = displayName?.trim();

  const cleanBio = bio !== undefined ? bio.trim() : null;
  const cleanLocation = location !== undefined ? location.trim() : null;
  const cleanWebsite = website !== undefined ? website.trim() : null;
  const cleanPhoneNumber =
    phoneNumber !== undefined ? phoneNumber.trim() : null;

  if (!cleanDisplayName) {
    throw new AppError(400, "Full name is required.");
  }

  if (!cleanUsername) {
    throw new AppError(400, "Username is required.");
  }

  if (!/^[a-z0-9_]{3,15}$/.test(cleanUsername)) {
    throw new AppError(
      400,
      "Username must be 3-15 characters and contain only lowercase letters, numbers, and underscores.",
    );
  }

  const [usernameRows] = await db.execute<RowDataPacket[]>(
    `
    SELECT UserID
    FROM Users
    WHERE Username = ?
    AND UserID != ?
    LIMIT 1
    `,
    [cleanUsername, userId],
  );

  if (usernameRows.length > 0) {
    throw new AppError(409, "Username already taken.");
  }

  if (cleanPhoneNumber) {
    if (!/^\+?[0-9]{10,15}$/.test(cleanPhoneNumber)) {
      throw new AppError(400, "Invalid phone number.");
    }

    const [phoneRows] = await db.execute<RowDataPacket[]>(
      `
      SELECT UserID
      FROM Users
      WHERE PhoneNumber = ?
      AND UserID != ?
      LIMIT 1
      `,
      [cleanPhoneNumber, userId],
    );

    if (phoneRows.length > 0) {
      throw new AppError(409, "Phone number already in use.");
    }
  }

  if (cleanBio && cleanBio.length > 160) {
    throw new AppError(400, "Bio cannot exceed 160 characters.");
  }

  if (cleanWebsite) {
    try {
      new URL(cleanWebsite);
    } catch {
      throw new AppError(400, "Invalid website URL.");
    }
  }

  if (timeZone) {
    try {
      Intl.DateTimeFormat(undefined, { timeZone });
    } catch {
      throw new AppError(400, "Invalid timezone.");
    }
  }

  // 1. Get old profile and cover images before update
  const [oldRows] = await db.execute<RowDataPacket[]>(
    `
    SELECT ProfilePicture, CoverPicture
    FROM Users
    WHERE UserID = ?
    LIMIT 1
    `,
    [userId],
  );

  if (oldRows.length === 0) {
    throw new AppError(404, "User not found");
  }

  const oldProfilePicture = oldRows[0]!.ProfilePicture;
  const oldCoverPicture = oldRows[0]!.CoverPicture;

  // 2. Update database
  const updateQuery = `
    UPDATE Users
    SET
      Username = ?,
      DisplayName = ?,
      Bio = ?,
      Location = ?,
      Website = ?,
      PhoneNumber = ?,
      TimeZone = COALESCE(?, TimeZone),
      ProfilePicture = COALESCE(?, ProfilePicture),
      CoverPicture = COALESCE(?, CoverPicture)
    WHERE UserID = ?
  `;

  const [result] = await db.execute<ResultSetHeader>(updateQuery, [
    cleanUsername,
    cleanDisplayName,
    cleanBio === "" ? null : cleanBio,
    cleanLocation === "" ? null : cleanLocation,
    cleanWebsite === "" ? null : cleanWebsite,
    cleanPhoneNumber === "" ? null : cleanPhoneNumber,
    timeZone || null,
    profilePicture || null,
    coverPicture || null,
    userId,
  ]);

  if (result.affectedRows === 0) {
    throw new AppError(404, "User not found");
  }

  // 3. Delete old profile picture if new one uploaded
  if (
    profilePicture &&
    oldProfilePicture &&
    oldProfilePicture !== "/uploads/default-avatar.png"
  ) {
    deleteImageFromUploads(oldProfilePicture);
  }

  // 4. Delete old cover picture if new one uploaded
  if (
    coverPicture &&
    oldCoverPicture &&
    oldCoverPicture !== "/uploads/default-banner.png"
  ) {
    deleteImageFromUploads(oldCoverPicture);
  }

  return result;
}
async function getOwnProfileService(userId: number) {
  const query = `
    SELECT
      UserID,
      Username,
      DisplayName,
      Email,
      PhoneNumber,
      ProfilePicture,
      CoverPicture,
      Bio,
      Location,
      Website,
      TimeZone,
      CreatedAt AS JoinedDate
    FROM Users
    WHERE UserID = ?
    LIMIT 1
  `;

  const [rows] = await db.execute<RowDataPacket[]>(query, [userId]);

  if (rows.length === 0) {
    throw new AppError(404, "User not found");
  }

  return rows[0];
}
// Get other user's profile
async function getUserProfileService(username: string) {
  const query = `
    SELECT 
      UserID,
      Username,
      DisplayName,
      ProfilePicture,
      CoverPicture,
      Bio,
      Location,
      Website,
      TimeZone,
      CreatedAt AS JoinedDate
    FROM Users
    WHERE Username = ?
    LIMIT 1
  `;

  const [rows] = await db.execute<RowDataPacket[]>(query, [username]);

  if (rows.length === 0) {
    throw new AppError(404, "User not found");
  }

  return rows[0];
}

async function changePasswordService(
  userId: number,
  currentPassword: string,
  newPassword: string,
) {
  const [rows] = await db.execute<RowDataPacket[]>(
    `SELECT UserID, PasswordHash FROM Users WHERE UserID = ? LIMIT 1`,
    [userId],
  );

  if (rows.length === 0) {
    throw new AppError(404, "User not found.");
  }

  const user = rows[0];

  const isCurrentPasswordCorrect = await bcrypt.compare(
    currentPassword,
    user?.PasswordHash,
  );

  if (!isCurrentPasswordCorrect) {
    throw new AppError(400, "Current password is incorrect.");
  }

  const isSamePassword = await bcrypt.compare(newPassword, user?.PasswordHash);

  if (isSamePassword) {
    throw new AppError(
      400,
      "New password cannot be the same as current password.",
    );
  }

  const newPasswordHash = await bcrypt.hash(newPassword, 10);

  await db.execute<ResultSetHeader>(
    `UPDATE Users SET PasswordHash = ? WHERE UserID = ?`,
    [newPasswordHash, userId],
  );

  return true;
}
async function createTweetService(
  userId: number,
  content: string,
  mediaUrl: string | null,
) {
  if (!content && !mediaUrl) {
    throw new AppError(400, "Tweet must contain text or image.");
  }

  if (content && content.length > 280) {
    throw new AppError(400, "Tweet cannot exceed 280 characters.");
  }

  const query = `
    INSERT INTO Tweets (UserID, Content, MediaURL, ParentID)
    VALUES (?, ?, ?, NULL)
  `;

  const [result] = await db.execute<ResultSetHeader>(query, [
    userId,
    content,
    mediaUrl,
  ]);

  return {
    tweetId: result.insertId,
  };
}
async function getAllTweetsService() {
  const query = `
    SELECT 
      t.TweetID,
      t.Content,
      t.MediaURL,
      t.CreatedAt,
      u.UserID,
      u.Username,
      u.DisplayName,
      u.ProfilePicture,

      (SELECT COUNT(*) FROM Likes l WHERE l.TweetID = t.TweetID) AS LikeCount,
      (SELECT COUNT(*) FROM Tweets c WHERE c.ParentID = t.TweetID) AS CommentCount,
      (SELECT COUNT(*) FROM Retweets r WHERE r.TweetID = t.TweetID) AS RetweetCount

    FROM Tweets t
    JOIN Users u ON t.UserID = u.UserID
    WHERE t.ParentID IS NULL
    ORDER BY t.CreatedAt DESC
  `;

  const [rows] = await db.execute<RowDataPacket[]>(query);

  return rows;
}

async function getSingleTweetService(tweetId: number) {
  const query = `
    SELECT 
      t.TweetID,
      t.Content,
      t.MediaURL,
      t.CreatedAt,
      u.UserID,
      u.Username,
      u.DisplayName,
      u.ProfilePicture,

      (SELECT COUNT(*) FROM Likes l WHERE l.TweetID = t.TweetID) AS LikeCount,
      (SELECT COUNT(*) FROM Tweets c WHERE c.ParentID = t.TweetID) AS CommentCount,
      (SELECT COUNT(*) FROM Retweets r WHERE r.TweetID = t.TweetID) AS RetweetCount

    FROM Tweets t
    JOIN Users u ON t.UserID = u.UserID
    WHERE t.TweetID = ?
    LIMIT 1
  `;

  const [rows] = await db.execute<RowDataPacket[]>(query, [tweetId]);

  if (rows.length === 0) {
    throw new AppError(404, "Tweet not found");
  }

  return rows[0];
}

async function deleteTweetService(tweetId: number, userId: number) {
  // 1. Get tweet first
  const [rows] = await db.execute<RowDataPacket[]>(
    `SELECT MediaURL FROM Tweets WHERE TweetID = ? AND UserID = ? LIMIT 1`,
    [tweetId, userId],
  );

  if (rows.length === 0) {
    throw new AppError(
      404,
      "Tweet not found or you are not allowed to delete it",
    );
  }

  const tweet = rows[0];
  const mediaUrl = tweet?.MediaURL;

  // 2. Delete from DB
  await db.execute<ResultSetHeader>(
    `DELETE FROM Tweets WHERE TweetID = ? AND UserID = ?`,
    [tweetId, userId],
  );

  // 3. Delete file if exists
  if (mediaUrl) {
    const filePath = path.join(process.cwd(), "public", mediaUrl);

    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch (err) {
      console.error("File delete failed:", err);
    }
  }

  return true;
}
async function editTweetService(
  tweetId: number,
  userId: number,
  content: string,
) {
  if (!content) {
    throw new AppError(400, "Tweet content is required.");
  }

  if (content.length > 280) {
    throw new AppError(400, "Tweet cannot exceed 280 characters.");
  }

  const query = `
    UPDATE Tweets
    SET Content = ?
    WHERE TweetID = ? AND UserID = ?
  `;

  const [result] = await db.execute<ResultSetHeader>(query, [
    content,
    tweetId,
    userId,
  ]);

  if (result.affectedRows === 0) {
    throw new AppError(
      404,
      "Tweet not found or you are not allowed to edit it.",
    );
  }

  return true;
}

async function getTweetsByUserIdService(userId: number) {
  const query = `
    SELECT 
      t.TweetID,
      t.Content,
      t.MediaURL,
      t.CreatedAt,
      u.UserID,
      u.Username,
      u.DisplayName,
      u.ProfilePicture,

      (SELECT COUNT(*) FROM Likes l WHERE l.TweetID = t.TweetID) AS LikeCount,
      (SELECT COUNT(*) FROM Tweets c WHERE c.ParentID = t.TweetID) AS CommentCount,
      (SELECT COUNT(*) FROM Retweets r WHERE r.TweetID = t.TweetID) AS RetweetCount

    FROM Tweets t
    JOIN Users u ON t.UserID = u.UserID
    WHERE t.UserID = ?
    AND t.ParentID IS NULL
    ORDER BY t.CreatedAt DESC
  `;

  const [rows] = await db.execute<RowDataPacket[]>(query, [userId]);

  return rows;
}

async function toggleLikeTweetService(userId: number, tweetId: number) {
  const [tweetRows] = await db.execute<RowDataPacket[]>(
    `SELECT TweetID FROM Tweets WHERE TweetID = ? LIMIT 1`,
    [tweetId],
  );

  if (tweetRows.length === 0) {
    throw new AppError(404, "Tweet not found.");
  }

  const [likeRows] = await db.execute<RowDataPacket[]>(
    `
    SELECT LikeID
    FROM Likes
    WHERE UserID = ? AND TweetID = ?
    LIMIT 1
    `,
    [userId, tweetId],
  );

  if (likeRows.length > 0) {
    await db.execute<ResultSetHeader>(
      `
      DELETE FROM Likes
      WHERE UserID = ? AND TweetID = ?
      `,
      [userId, tweetId],
    );

    return { liked: false };
  }

  await db.execute<ResultSetHeader>(
    `
    INSERT INTO Likes (UserID, TweetID)
    VALUES (?, ?)
    `,
    [userId, tweetId],
  );

  return { liked: true };
}

async function createCommentService(
  userId: number,
  tweetId: number,
  content: string,
) {
  if (!content) {
    throw new AppError(400, "Comment cannot be empty.");
  }

  if (content.length > 280) {
    throw new AppError(400, "Comment cannot exceed 280 characters.");
  }

  const [tweetRows] = await db.execute<RowDataPacket[]>(
    `
    SELECT TweetID
    FROM Tweets
    WHERE TweetID = ?
    AND ParentID IS NULL
    LIMIT 1
    `,
    [tweetId],
  );

  if (tweetRows.length === 0) {
    throw new AppError(404, "Tweet not found.");
  }

  const [result] = await db.execute<ResultSetHeader>(
    `
    INSERT INTO Tweets (UserID, Content, MediaURL, ParentID)
    VALUES (?, ?, NULL, ?)
    `,
    [userId, content, tweetId],
  );

  return {
    commentId: result.insertId,
  };
}

async function getTweetCommentsService(tweetId: number) {
  const query = `
    SELECT 
      c.TweetID,
      c.Content,
      c.MediaURL,
      c.CreatedAt,
      u.UserID,
      u.Username,
      u.DisplayName,
      u.ProfilePicture
    FROM Tweets c
    JOIN Users u ON c.UserID = u.UserID
    WHERE c.ParentID = ?
    ORDER BY c.CreatedAt ASC
  `;

  const [rows] = await db.execute<RowDataPacket[]>(query, [tweetId]);

  return rows;
}
export {
  validateEmailAvailability,
  loginService,
  updateProfileService,
  getOwnProfileService,
  getUserProfileService,
  changePasswordService,
  createTweetService,
  getAllTweetsService,
  getSingleTweetService,
  deleteTweetService,
  editTweetService,
  sendRegistrationOtpService,
  verifyRegistrationOtpService,
  createFinalUserService,
  checkUsernameAvailableService,
  getTweetsByUserIdService,
  toggleLikeTweetService,
  createCommentService,
  getTweetCommentsService,
};
