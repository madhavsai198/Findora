import { Router } from 'express';
import {
  listMyRecoverySessions,
  setupRecoverySession,
  sendRecoveryMessage,
  confirmHandoff,
} from '../controllers/recoveryController.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody, validateObjectIdParam } from '../middleware/validate.js';
import {
  setupRecoverySchema,
  recoveryMessageSchema,
  confirmHandoffSchema,
} from '../validators/itemValidators.js';

const router = Router();

router.use(requireAuth);

router.get('/', listMyRecoverySessions);
router.post(
  '/:matchId/setup',
  validateObjectIdParam('matchId'),
  validateBody(setupRecoverySchema),
  setupRecoverySession
);
router.post(
  '/:sessionId/messages',
  validateObjectIdParam('sessionId'),
  validateBody(recoveryMessageSchema),
  sendRecoveryMessage
);
router.post(
  '/:sessionId/confirm-handoff',
  validateObjectIdParam('sessionId'),
  validateBody(confirmHandoffSchema),
  confirmHandoff
);

export default router;
