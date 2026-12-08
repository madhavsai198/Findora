import { getSupabase } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { throwIfSupabaseError } from '../utils/supabaseErrors.js';

export function serializeCampus(row) {
  if (!row) {
    return {
      id: null,
      code: env.CAMPUS_CODE,
      name: env.CAMPUS_NAME,
      fullName: env.CAMPUS_FULL_NAME,
      domain: '',
      allowCrossEventMatching: false,
      isActive: true,
      isDefault: true,
    };
  }
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    fullName: row.full_name,
    domain: row.domain || '',
    allowCrossEventMatching: Boolean(row.allow_cross_event_matching),
    isActive: row.is_active,
    isDefault: row.is_default,
  };
}

/**
 * Resolves the active deployment campus (defaults to configured CAMPUS_CODE, e.g. NIAT).
 */
export async function resolveActiveCampus(campusCode = env.CAMPUS_CODE) {
  const sb = getSupabase();
  const { data: byCode, error: codeErr } = await sb
    .from('campuses')
    .select('*')
    .eq('code', campusCode.toUpperCase())
    .eq('is_active', true)
    .maybeSingle();

  if (!codeErr && byCode) {
    return serializeCampus(byCode);
  }

  const { data: defCampus, error: defErr } = await sb
    .from('campuses')
    .select('*')
    .eq('is_default', true)
    .eq('is_active', true)
    .maybeSingle();

  if (!defErr && defCampus) {
    return serializeCampus(defCampus);
  }

  return serializeCampus(null);
}

/**
 * Validates optional eventId and returns its summary if present, or null for campus-wide reports.
 */
export async function validateOptionalEvent(eventId, { requireActive = true } = {}) {
  if (!eventId) return null;

  const sb = getSupabase();
  const { data: event, error } = await sb
    .from('events')
    .select('id, name, code, venue, active, campus_id')
    .eq('id', eventId)
    .maybeSingle();
  throwIfSupabaseError(error, 'validating optional event');

  if (!event) {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'Selected event was not found.');
  }

  if (requireActive && !event.active) {
    throw new AppError(
      400,
      'EVENT_INACTIVE',
      'The selected event is currently inactive. Submit as a campus-wide report or choose an active event.'
    );
  }

  return {
    id: event.id,
    name: event.name,
    code: event.code,
    venue: event.venue,
    active: event.active,
    campusId: event.campus_id || null,
  };
}

export async function fetchEventMapByIds(eventIds = []) {
  const uniqueIds = [...new Set(eventIds.filter(Boolean))];
  if (uniqueIds.length === 0) return new Map();

  const sb = getSupabase();
  const { data, error } = await sb
    .from('events')
    .select('id, name, code, venue, active')
    .in('id', uniqueIds);
  throwIfSupabaseError(error, 'fetching linked events');

  const map = new Map();
  for (const row of data || []) {
    map.set(row.id, {
      id: row.id,
      name: row.name,
      code: row.code,
      venue: row.venue,
      active: row.active,
    });
  }
  return map;
}
