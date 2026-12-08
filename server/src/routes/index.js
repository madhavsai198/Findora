import { Router } from 'express';
import { verifySupabaseConnection } from '../config/db.js';
import { env } from '../config/env.js';
import { isCloudinaryConfigured } from '../config/cloudinary.js';
import { sendSuccess } from '../utils/apiResponse.js';
import {
  getPublicCampusConfig,
  listEvents,
  getEventById,
} from '../controllers/eventController.js';
import { listPublicLocations } from '../controllers/locationController.js';
import { validateObjectIdParam } from '../middleware/validate.js';
import authRoutes from './authRoutes.js';
import belongingRoutes from './belongingRoutes.js';
import lostReportRoutes from './lostReportRoutes.js';
import foundReportRoutes from './foundReportRoutes.js';
import matchRoutes from './matchRoutes.js';
import verificationRoutes from './verificationRoutes.js';
import recoveryRoutes from './recoveryRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import adminRoutes from './adminRoutes.js';
import mediaRoutes from './mediaRoutes.js';

const router = Router();

router.get('/health', async (_req, res) => {
  const db = await verifySupabaseConnection();
  let aiStatus = 'unavailable';
  try {
    const aiResp = await fetch(`${env.AI_SERVICE_URL.replace(/\/$/, '')}/health?probe=false`, {
      signal: AbortSignal.timeout(2000),
    });
    if (aiResp.ok) {
      const aiJson = await aiResp.json();
      aiStatus = aiJson?.status || 'ok';
    }
  } catch {
    aiStatus = 'offline';
  }

  return sendSuccess(
    res,
    {
      status: db.connected ? 'ok' : 'degraded',
      database: db.state,
      provider: 'supabase',
      campus: env.CAMPUS_NAME,
      storage: isCloudinaryConfigured() ? 'cloudinary' : 'local-fallback',
      aiService: aiStatus,
    },
    db.connected ? 200 : 503
  );
});

// Public / shared platform configuration & multi-event discovery
router.get('/config/campus', getPublicCampusConfig);
router.get('/events', listEvents);
router.get('/events/:id', validateObjectIdParam('id'), getEventById);
router.get('/locations', listPublicLocations);

router.use('/auth', authRoutes);
router.use('/belongings', belongingRoutes);
router.use('/lost-reports', lostReportRoutes);
router.use('/found-reports', foundReportRoutes);
router.use('/matches', matchRoutes);
router.use('/verifications', verificationRoutes);
router.use('/recovery', recoveryRoutes);
router.use('/notifications', notificationRoutes);
router.use('/admin', adminRoutes);
router.use('/media', mediaRoutes);

export default router;
