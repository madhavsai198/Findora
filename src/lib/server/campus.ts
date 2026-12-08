import { getSupabase } from './db';
import { getServerEnv } from './env';
import { AppError, throwIfSupabaseError } from './errors';

export function serializeCampus(row: Record<string, any> | null) {
  const env = getServerEnv();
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

export async function resolveActiveCampus(campusCode?: string) {
  const env = getServerEnv();
  const code = (campusCode || env.CAMPUS_CODE).toUpperCase();
  const sb = getSupabase();

  const { data: byCode, error: codeErr } = await sb
    .from('campuses')
    .select('*')
    .eq('code', code)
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

export async function validateOptionalEvent(eventId?: string | null, { requireActive = true } = {}) {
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

export async function fetchEventMapByIds(eventIds: Array<string | null | undefined> = []) {
  const uniqueIds = [...new Set(eventIds.filter((v): v is string => Boolean(v)))];
  if (uniqueIds.length === 0) return new Map();

  const sb = getSupabase();
  const { data, error } = await sb
    .from('events')
    .select('id, name, code, venue')
    .in('id', uniqueIds);
  throwIfSupabaseError(error, 'fetching linked events');

  const map = new Map<string, { id: string; name: string; code: string; venue: string }>();
  for (const ev of data || []) {
    map.set(ev.id, { id: ev.id, name: ev.name, code: ev.code, venue: ev.venue });
  }
  return map;
}
