import { Router } from 'express';
import {
  initiateVerification,
  submitVerificationResponses,
  getVerificationStatus,
} from '../controllers/verificationController.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody, validateObjectIdParam } from '../middleware/validate.js';
import { verificationRateLimiter } from '../middleware/rateLimiter.js';
import { submitVerificationSchema } from '../validators/itemValidators.js';

const router = Router();

router.use(requireAuth);

router.post('/initiate', verificationRateLimiter, initiateVerification);
router.post(
  '/:verificationId/submit',
  validateObjectIdParam('verificationId'),
  verificationRateLimiter,
  validateBody(submitVerificationSchema),
  submitVerificationResponses
);
router.get('/:verificationId', validateObjectIdParam('verificationId'), getVerificationStatus);

export default router;
