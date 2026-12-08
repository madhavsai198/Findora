import { getSupabase } from '../config/db.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { recordAuditLog } from '../services/auditService.js';
import { resolveActiveCampus, serializeCampus } from '../services/campusService.js';
import { throwIfSupabaseError } from '../utils/supabaseErrors.js';

function serializeEvent(row) {
  return {
    _id: row.id,
    campusId: row.campus_id || null,
    name: row.name,
    code: row.code,
    description: row.description || '',
    venue: row.venue,
    startTime: row.start_time,
    endTime: row.end_time,
    active: row.active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getPublicCampusConfig(req, res, next) {
  try {
    const sb = getSupabase();
    const campusCode = typeof req.query.campus === 'string' ? req.query.campus : undefined;
    const campus = await resolveActiveCampus(campusCode);

    let eventsQuery = sb.from('events').select('*').eq('active', true).order('start_time', { ascending: true });
    let locQuery = sb
      .from('event_locations')
      .select('*')
      .eq('active', true)
      .eq('is_safe_handoff_desk', true)
      .order('name', { ascending: true });

    if (campus.id) {
      eventsQuery = eventsQuery.or(`campus_id.eq.${campus.id},campus_id.is.null`);
      locQuery = locQuery.or(`campus_id.eq.${campus.id},campus_id.is.null`);
    }

    const [{ data: events, error: evErr }, { data: handoffLocations, error: locErr }] =
      await Promise.all([eventsQuery, locQuery]);

    // If schema hasn't been initialized yet, return configured campus defaults cleanly
    if (evErr?.code === 'PGRST205' || locErr?.code === 'PGRST205') {
      return sendSuccess(res, {
        campus,
        activeEvents: [],
        safeHandoffLocations: [],
        schemaReady: false,
      });
    }

    throwIfSupabaseError(evErr || locErr, 'loading campus config');

    return sendSuccess(res, {
      campus,
      activeEvents: (events || []).map(serializeEvent),
      safeHandoffLocations: (handoffLocations || []).map((l) => ({
        _id: l.id,
        name: l.name,
        zoneCode: l.zone_code,
        building: l.building || '',
        instructions: l.instructions || '',
        eventId: l.event_id || null,
      })),
      schemaReady: true,
    });
  } catch (err) {
    return next(err);
  }
}

export async function listEvents(req, res, next) {
  try {
    const sb = getSupabase();
    const activeOnly = req.query.active !== 'false';

    let query = sb.from('events').select('*').order('start_time', { ascending: false });
    if (activeOnly) {
      query = query.eq('active', true);
    }

    const { data, error } = await query;
    throwIfSupabaseError(error, 'listing events');

    return sendSuccess(res, (data || []).map(serializeEvent));
  } catch (err) {
    return next(err);
  }
}

export async function getEventById(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: event, error } = await sb
      .from('events')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle();
    throwIfSupabaseError(error, 'fetching event');

    if (!event) {
      return next(new AppError(404, 'EVENT_NOT_FOUND', 'Event not found.'));
    }

    return sendSuccess(res, serializeEvent(event));
  } catch (err) {
    return next(err);
  }
}

export async function listAdminEvents(req, res, next) {
  try {
    const sb = getSupabase();
    const { data, error } = await sb
      .from('events')
      .select('*')
      .order('created_at', { ascending: false });
    throwIfSupabaseError(error, 'listing admin events');

    return sendSuccess(res, (data || []).map(serializeEvent));
  } catch (err) {
    return next(err);
  }
}

export async function createEvent(req, res, next) {
  try {
    const sb = getSupabase();
    const campus = await resolveActiveCampus();
    const { name, code, description, venue, startTime, endTime, active, campusId } = req.body;

    const { data: event, error } = await sb
      .from('events')
      .insert({
        campus_id: campusId || campus.id || null,
        name,
        code,
        description: description || '',
        venue,
        start_time: new Date(startTime).toISOString(),
        end_time: new Date(endTime).toISOString(),
        active: active ?? true,
      })
      .select('*')
      .single();
    throwIfSupabaseError(error, 'creating event');

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'ADMIN_EVENT_CREATED',
      resourceType: 'Event',
      resourceId: event.id,
      ipAddress: req.ip,
      metadata: { code: event.code },
    });

    return sendSuccess(res, serializeEvent(event), 201);
  } catch (err) {
    return next(err);
  }
}

export async function updateEvent(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: existing, error: findErr } = await sb
      .from('events')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding event');

    if (!existing) {
      return next(new AppError(404, 'EVENT_NOT_FOUND', 'Event not found.'));
    }

    const updates = {};
    if (req.body.name !== undefined) updates.name = req.body.name;
    if (req.body.code !== undefined) updates.code = req.body.code;
    if (req.body.description !== undefined) updates.description = req.body.description;
    if (req.body.venue !== undefined) updates.venue = req.body.venue;
    if (req.body.startTime !== undefined)
      updates.start_time = new Date(req.body.startTime).toISOString();
    if (req.body.endTime !== undefined)
      updates.end_time = new Date(req.body.endTime).toISOString();
    if (req.body.active !== undefined) updates.active = req.body.active;

    const nextStart = new Date(updates.start_time || existing.start_time);
    const nextEnd = new Date(updates.end_time || existing.end_time);
    if (nextEnd < nextStart) {
      return next(
        new AppError(400, 'VALIDATION_ERROR', 'Event end time must be on or after start time.')
      );
    }

    const { data: updated, error: updErr } = await sb
      .from('events')
      .update(updates)
      .eq('id', req.params.id)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'updating event');

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'ADMIN_EVENT_UPDATED',
      resourceType: 'Event',
      resourceId: updated.id,
      ipAddress: req.ip,
    });

    return sendSuccess(res, serializeEvent(updated));
  } catch (err) {
    return next(err);
  }
}

export async function toggleEventStatus(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: updated, error } = await sb
      .from('events')
      .update({ active: req.body.active })
      .eq('id', req.params.id)
      .select('*')
      .maybeSingle();
    throwIfSupabaseError(error, 'toggling event status');

    if (!updated) {
      return next(new AppError(404, 'EVENT_NOT_FOUND', 'Event not found.'));
    }

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: updated.active ? 'ADMIN_EVENT_ACTIVATED' : 'ADMIN_EVENT_DEACTIVATED',
      resourceType: 'Event',
      resourceId: updated.id,
      ipAddress: req.ip,
    });

    return sendSuccess(res, serializeEvent(updated));
  } catch (err) {
    return next(err);
  }
}

export async function listCampuses(req, res, next) {
  try {
    const sb = getSupabase();
    const { data, error } = await sb.from('campuses').select('*').order('created_at', { ascending: true });
    throwIfSupabaseError(error, 'listing campuses');
    return sendSuccess(res, (data || []).map(serializeCampus));
  } catch (err) {
    return next(err);
  }
}

export async function createCampus(req, res, next) {
  try {
    const sb = getSupabase();
    const { code, name, fullName, domain, isActive, isDefault } = req.body;

    if (isDefault) {
      await sb.from('campuses').update({ is_default: false }).eq('is_default', true);
    }

    const { data: campus, error } = await sb
      .from('campuses')
      .insert({
        code,
        name,
        full_name: fullName,
        domain: domain || '',
        is_active: isActive ?? true,
        is_default: isDefault ?? false,
      })
      .select('*')
      .single();
    throwIfSupabaseError(error, 'creating campus');

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'ADMIN_CAMPUS_CREATED',
      resourceType: 'Campus',
      resourceId: campus.id,
      ipAddress: req.ip,
      metadata: { code: campus.code },
    });

    return sendSuccess(res, serializeCampus(campus), 201);
  } catch (err) {
    return next(err);
  }
}
