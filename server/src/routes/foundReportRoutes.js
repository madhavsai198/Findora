import { Router } from 'express';
import {
  createFoundReport,
  listMyFoundReports,
  browseFoundReports,
  getFoundReportById,
  updateFoundReport,
  withdrawFoundReport,
  deleteFoundReport,
  retryFoundReportAi,
} from '../controllers/foundReportController.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody, validateObjectIdParam } from '../middleware/validate.js';
import { reportRateLimiter } from '../middleware/rateLimiter.js';
import { uploadImagesMiddleware, validateUploadedImageBuffers } from '../middleware/upload.js';
import { createFoundReportSchema, updateFoundReportSchema } from '../validators/itemValidators.js';

const router = Router();

router.use(requireAuth);

router.post(
  '/',
  reportRateLimiter,
  uploadImagesMiddleware,
  validateUploadedImageBuffers,
  validateBody(createFoundReportSchema),
  createFoundReport
);
router.get('/', listMyFoundReports);
router.get('/browse', browseFoundReports);
router.get('/:id', validateObjectIdParam('id'), getFoundReportById);
router.patch(
  '/:id',
  validateObjectIdParam('id'),
  uploadImagesMiddleware,
  validateUploadedImageBuffers,
  validateBody(updateFoundReportSchema),
  updateFoundReport
);
router.patch('/:id/withdraw', validateObjectIdParam('id'), withdrawFoundReport);
router.delete('/:id', validateObjectIdParam('id'), deleteFoundReport);
router.post('/:id/retry-ai', validateObjectIdParam('id'), retryFoundReportAi);

export default router;
