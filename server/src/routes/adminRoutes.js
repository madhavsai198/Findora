import { Router } from 'express';
import {
  getAdminOverview,
  getAdminReports,
  updateAdminReportStatus,
  listAdminUsers,
  updateAdminUserRole,
  listAdminReturns,
  getAdminEventActivity,
  getAdminReviewQueue,
  resolveAdminReview,
  listAdminMatches,
  reviewAdminMatch,
  getAuditLogs,
} from '../controllers/adminController.js';
import {
  listAdminEvents,
  createEvent,
  updateEvent,
  toggleEventStatus,
  listCampuses,
  createCampus,
} from '../controllers/eventController.js';
import {
  listAdminLocations,
  createLocation,
  updateLocation,
  deleteLocation,
} from '../controllers/locationController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/roles.js';
import { validateBody, validateObjectIdParam } from '../middleware/validate.js';
import {
  adminResolveReviewSchema,
  updateUserRoleSchema,
  updateReportStatusSchema,
  createEventSchema,
  updateEventSchema,
  toggleEventStatusSchema,
  createLocationSchema,
  updateLocationSchema,
  createCampusSchema,
} from '../validators/itemValidators.js';

const router = Router();

router.use(requireAuth, requireRole('ADMIN'));

router.get('/overview', getAdminOverview);
router.get('/users', listAdminUsers);
router.patch(
  '/users/:id/role',
  validateObjectIdParam('id'),
  validateBody(updateUserRoleSchema),
  updateAdminUserRole
);
router.get('/reports', getAdminReports);
router.patch(
  '/reports/:type/:id/status',
  validateObjectIdParam('id'),
  validateBody(updateReportStatusSchema),
  updateAdminReportStatus
);
router.get('/returns', listAdminReturns);
router.get('/reviews', getAdminReviewQueue);
router.post(
  '/reviews/:reviewId/resolve',
  validateObjectIdParam('reviewId'),
  validateBody(adminResolveReviewSchema),
  resolveAdminReview
);
router.get('/matches', listAdminMatches);
router.post(
  '/matches/:matchId/review',
  validateObjectIdParam('matchId'),
  validateBody(adminResolveReviewSchema),
  reviewAdminMatch
);
router.get('/audit-logs', getAuditLogs);

// Multi-event administration
router.get('/events', listAdminEvents);
router.get('/events/:id/activity', validateObjectIdParam('id'), getAdminEventActivity);
router.post('/events', validateBody(createEventSchema), createEvent);
router.patch('/events/:id', validateObjectIdParam('id'), validateBody(updateEventSchema), updateEvent);
router.patch(
  '/events/:id/status',
  validateObjectIdParam('id'),
  validateBody(toggleEventStatusSchema),
  toggleEventStatus
);

// Configurable safe handoff & campus locations
router.get('/locations', listAdminLocations);
router.post('/locations', validateBody(createLocationSchema), createLocation);
router.patch(
  '/locations/:id',
  validateObjectIdParam('id'),
  validateBody(updateLocationSchema),
  updateLocation
);
router.delete('/locations/:id', validateObjectIdParam('id'), deleteLocation);

// Multi-college campus configuration
router.get('/campuses', listCampuses);
router.post('/campuses', validateBody(createCampusSchema), createCampus);

export default router;
