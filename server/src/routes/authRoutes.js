import { Router } from 'express';
import {
  register,
  login,
  logout,
  forgotPassword,
  getCurrentUser,
  updateProfile,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { authRateLimiter } from '../middleware/rateLimiter.js';
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  updateProfileSchema,
} from '../validators/authValidators.js';

const router = Router();

router.post('/register', authRateLimiter, validateBody(registerSchema), register);
router.post('/login', authRateLimiter, validateBody(loginSchema), login);
router.post('/forgot-password', authRateLimiter, validateBody(forgotPasswordSchema), forgotPassword);
router.post('/logout', requireAuth, logout);
router.get('/me', requireAuth, getCurrentUser);
router.patch('/me', requireAuth, validateBody(updateProfileSchema), updateProfile);

export default router;
