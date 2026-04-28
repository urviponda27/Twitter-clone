import "express-session";

declare module "express-session" {
  interface SessionData {
    registration?: {
      displayName?: string;
      email?: string;
      dob?: string;
      timeZone?: string;
      emailVerified?: boolean;
      passwordHash?: string;
      username?: string | null;
      profilePicture?: string;
      bio?: string | null;
    };

    simulatedOtp?: string;
  }
}
