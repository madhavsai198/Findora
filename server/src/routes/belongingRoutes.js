import { Router } from 'express';
import {
  createBelonging,
  listMyBelongings,
  getBelongingById,
  updateBelonging,
  deleteBelonging,
} from '../controllers/belongingController.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody, validateObjectIdParam } from '../middleware/validate.js';
import { uploadImagesMiddleware, validateUploadedImageBuffers } from '../middleware/upload.js';
import { createBelongingSchema, updateBelongingSchema } from '../validators/itemValidators.js';

const router = Router();

router.use(requireAuth);

router.post(
  '/',
  uploadImagesMiddleware,
  validateUploadedImageBuffers,
  validateBody(createBelongingSchema),
  createBelonging
);
router.get('/', listMyBelongings);
router.get('/:id', validateObjectIdParam('id'), getBelongingById);
router.patch(
  '/:id',
  validateObjectIdParam('id'),
  uploadImagesMiddleware,
  validateUploadedImageBuffers,
  validateBody(updateBelongingSchema),
  updateBelonging
);
router.delete('/:id', validateObjectIdParam('id'), deleteBelonging);

export default router;
