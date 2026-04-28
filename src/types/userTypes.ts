export type UserRegisterInput = {
  username: string;
  displayName: string;
  email: string;
  password: string;
  phoneNumber?: string;
  bio?: string;
  location?: string;
  website?: string;
  otp: string;
  timeZone?: string;
  dob: Date;
};

export type UserInsertData = {
  username: string;
  displayName: string;
  email: string;
  passwordHash: string;
  profilePicture: string;
  coverPicture: string;
  bio: string | null;
  location: string | null;
  website: string | null;
  phoneNumber: string | null;
  timeZone?: string;
  dob: Date;
};

export interface UserLoginInput {
  identifier: string;
  password: string;
  rememberMe?: boolean;
}
export interface UpdateProfileInput {
  userId: number;
  displayName?: string;
  username?: string;
  bio?: string;
  location?: string;
  website?: string;
  phoneNumber?: string;
  timeZone?: string;
  profilePicture?: string | null;
  coverPicture?: string | null;
}

export type ChangePasswordInput = {
  currentPassword: string;
  newPassword: string;
};
