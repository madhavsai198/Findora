export const TABLES = {
  CAMPUSES: 'campuses',
  USERS: 'users',
  REVOKED_TOKENS: 'revoked_tokens',
  EVENTS: 'events',
  EVENT_LOCATIONS: 'event_locations',
  BELONGINGS: 'belongings',
  LOST_REPORTS: 'lost_reports',
  FOUND_REPORTS: 'found_reports',
  MATCHES: 'matches',
  VERIFICATIONS: 'verifications',
  NOTIFICATIONS: 'notifications',
  RECOVERIES: 'recoveries',
  AGENT_EXECUTIONS: 'agent_executions',
  AUDIT_LOGS: 'audit_logs',
  DUPLICATE_REPORT_GROUPS: 'duplicate_report_groups',
  ITEM_AI_PROFILES: 'item_ai_profiles',
};

export function toSafeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    campusId: row.campus_id || null,
    name: row.name,
    email: row.email,
    role: row.role,
    status: row.status || 'ACTIVE',
    campusZone: row.campus_zone || '',
    phoneMasked: row.phone_masked || '',
    trustMetrics: row.trust_metrics || {
      itemsRecovered: 0,
      itemsReturned: 0,
      falseClaimStrikes: 0,
    },
    createdAt: row.created_at,
  };
}
