import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, passwordChangeSchema, profilePictureSchema } from '../validators/authValidator.js';
import { login, logout, currentUser, changePassword, updateProfilePicture } from '../controllers/authController.js';

const router = Router();
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });

router.post('/login', loginLimiter, validate(loginSchema), login);
router.post('/logout', logout);
router.get('/me', authenticate, currentUser);
router.patch('/password', authenticate, validate(passwordChangeSchema), changePassword);
router.patch('/profile-picture', authenticate, validate(profilePictureSchema), updateProfilePicture);

export default router;
