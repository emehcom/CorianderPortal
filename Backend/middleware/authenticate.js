import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import School from '../models/School.js';
import { environment } from '../config/environment.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const authenticate = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.accessToken;
  if (!token) throw new ApiError(401, 'Authentication required');

  let payload;
  try {
    payload = jwt.verify(token, environment.jwtSecret);
  } catch {
    throw new ApiError(401, 'Session is invalid or expired');
  }

  const user = await User.findById(payload.sub);
  if (!user || user.status !== 'active') throw new ApiError(401, 'Account is unavailable');

  const school = await School.findOne({ _id: user.schoolId, status: 'active' }).select('_id slug');
  if (!school) throw new ApiError(403, 'School account is unavailable');

  req.user = {
    id: user.id,
    schoolId: user.schoolId,
    fullName: user.fullName,
    email: user.email,
    registrationNumber: user.registrationNumber,
    profilePicture: user.profilePicture ?? null,
    role: user.role,
    schoolSlug: school.slug,
  };
  next();
});
