import { Router } from 'express';
import { serveProtectedMedia } from '../controllers/mediaController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/:fileId', requireAuth, serveProtectedMedia);

export default router;
