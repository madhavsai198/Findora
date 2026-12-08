import { getSupabase } from '../config/db.js';
import { logger } from '../config/logger.js';

export async function recordAuditLog({
  actorId = null,
  actorRole = 'ANONYMOUS',
  action,
  resourceType,
  resourceId = '',
  outcome = 'SUCCESS',
  ipAddress = '',
  metadata = {},
}) {
  try {
    const sb = getSupabase();
    const { error } = await sb.from('audit_logs').insert({
      actor_id: actorId || null,
      actor_role: actorRole,
      action,
      resource_type: resourceType,
      resource_id: resourceId ? String(resourceId) : '',
      outcome,
      ip_address: ipAddress || '',
      metadata,
    });
    if (error) {
      logger.error('Failed to persist AuditLog', { action, error: error.message });
    }
  } catch (err) {
    logger.error('Failed to persist AuditLog', { action, error: err.message });
  }
}
