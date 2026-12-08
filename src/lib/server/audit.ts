import { getSupabase } from './db';

export async function recordAuditLog({
  actorId = null,
  actorRole = 'SYSTEM',
  action,
  resourceType,
  resourceId = null,
  outcome = 'SUCCESS',
  ipAddress = '',
  metadata = {},
}: {
  actorId?: string | null;
  actorRole?: string;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  outcome?: 'SUCCESS' | 'DENIED' | 'FAILED';
  ipAddress?: string;
  metadata?: Record<string, unknown>;
}) {
  try {
    const sb = getSupabase();
    await sb.from('audit_logs').insert({
      actor_id: actorId,
      actor_role: actorRole,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      outcome,
      ip_address: ipAddress,
      metadata,
    });
  } catch (err) {
    console.warn('Audit log write skipped:', err instanceof Error ? err.message : String(err));
  }
}
