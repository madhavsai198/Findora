import { AppError } from '../utils/AppError.js';
import { recordAuditLog } from '../services/auditService.js';

export function requireRole(...allowedRoles) {
  return async (req, res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      await recordAuditLog({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: 'ACCESS_DENIED',
        resourceType: 'ADMIN_ROUTE',
        resourceId: req.originalUrl,
        outcome: 'DENIED',
        ipAddress: req.ip,
      });
      return next(
        new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action.')
      );
    }

    return next();
  };
}
