import { Router } from 'express';
import {
  createLostReport,
  listMyLostReports,
  browseLostReports,
  getLostReportById,
  updateLostReport,
  cancelLostReport,
  deleteLostReport,
  retryLostReportAi,
} from '../controllers/lostReportController.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody, validateObjectIdParam } from '../middleware/validate.js';
import { reportRateLimiter } from '../middleware/rateLimiter.js';
import { uploadImagesMiddleware, validateUploadedImageBuffers } from '../middleware/upload.js';
import { createLostReportSchema, updateLostReportSchema } from '../validators/itemValidators.js';

const router = Router();

router.use(requireAuth);

router.post(
  '/',
  reportRateLimiter,
  uploadImagesMiddleware,
  validateUploadedImageBuffers,
  validateBody(createLostReportSchema),
  createLostReport
);
router.get('/', listMyLostReports);
router.get('/browse', browseLostReports);
router.get('/:id', validateObjectIdParam('id'), getLostReportById);
router.patch(
  '/:id',
  validateObjectIdParam('id'),
  uploadImagesMiddleware,
  validateUploadedImageBuffers,
  validateBody(updateLostReportSchema),
  updateLostReport
);
router.patch('/:id/cancel', validateObjectIdParam('id'), cancelLostReport);
router.delete('/:id', validateObjectIdParam('id'), deleteLostReport);
router.post('/:id/retry-ai', validateObjectIdParam('id'), retryLostReportAi);

export default router;
