import School from '../models/School.js';
import User from '../models/User.js';
import { environment } from '../config/environment.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { setAuthCookie } from '../utils/setAuthCookie.js';

function publicUser(user, schoolSlug) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    registrationNumber: user.registrationNumber,
    profilePicture: user.profilePicture ?? null,
    role: user.role,
    schoolSlug,
  };
}

export const login = asyncHandler(async (req, res) => {
  const { schoolSlug, email, password } = req.validated.body;
  const school = await School.findOne({ slug: schoolSlug, status: 'active' }).select('_id slug');
  if (!school) throw new ApiError(401, 'Invalid email or password');

  const user = await User.findOne({
    schoolId: school._id,
    $or: [{ email }, { registrationNumber: email.toUpperCase() }],
  }).select('+password');
  if (!user || user.status !== 'active' || !(await user.verifyPassword(password))) {
    throw new ApiError(401, 'Invalid email or password');
  }
  setAuthCookie(res, user);
  return sendSuccess(res, 200, 'Signed in successfully', { user: publicUser(user, school.slug) });
});

export const logout = (req, res) => {
  res.clearCookie('accessToken', {
    httpOnly: true,
    secure: environment.nodeEnv === 'production',
    sameSite: environment.nodeEnv === 'production' ? 'none' : 'lax',
    path: '/',
  });
  return sendSuccess(res, 200, 'Signed out successfully', null);
};

export const currentUser = asyncHandler(async (req, res) => {
  return sendSuccess(res, 200, 'Current user loaded', { user: req.user });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.validated.body;
  const user = await User.findById(req.user.id).select('+password');
  if (!user || !(await user.verifyPassword(currentPassword))) {
    throw new ApiError(400, 'Current password is incorrect');
  }
  user.password = newPassword;
  user.passwordChangedAt = new Date();
  await user.save();
  return sendSuccess(res, 200, 'Password changed successfully', null);
});

export const updateProfilePicture = asyncHandler(async (req, res) => {
  const { profilePicture } = req.validated.body;
  const encodedImage = profilePicture.slice(profilePicture.indexOf(',') + 1);
  const image = Buffer.from(encodedImage, 'base64');
  if (!image.length || image.toString('base64') !== encodedImage) {
    throw new ApiError(400, 'Profile picture data is invalid');
  }
  const imageSize = image.length;
  if (imageSize > 700 * 1024) throw new ApiError(413, 'Profile picture must be 700 KB or smaller');

  const user = await User.findById(req.user.id);
  if (!user || user.status !== 'active') throw new ApiError(404, 'Account is unavailable');
  user.profilePicture = profilePicture;
  await user.save();

  return sendSuccess(res, 200, 'Profile picture updated', {
    user: publicUser(user, req.user.schoolSlug),
  });
});
