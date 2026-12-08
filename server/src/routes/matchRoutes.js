import { Router } from 'express';
import {
  listMyMatches,
  getMatchById,
  getMatchStatus,
  dismissMatch,
} from '../controllers/matchController.js';
import { requireAuth } from '../middleware/auth.js';
import { validateObjectIdParam } from '../middleware/validate.js';

const router = Router();

router.use(requireAuth);

router.get('/', listMyMatches);
router.get('/:matchId', validateObjectIdParam('matchId'), getMatchById);
router.get('/:matchId/status', validateObjectIdParam('matchId'), getMatchStatus);
router.post('/:matchId/dismiss', validateObjectIdParam('matchId'), dismissMatch);

export default router;
