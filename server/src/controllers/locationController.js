import { getSupabase } from '../config/db.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { recordAuditLog } from '../services/auditService.js';
import { resolveActiveCampus } from '../services/campusService.js';
import { throwIfSupabaseError } from '../utils/supabaseErrors.js';

function serializeLocation(row) {
  return {
    _id: row.id,
    campusId: row.campus_id || null,
    name: row.name,
    zoneCode: row.zone_code,
    building: row.building || '',
    instructions: row.instructions || '',
    isSafeHandoffDesk: row.is_safe_handoff_desk,
    active: row.active,
    eventId: row.event_id || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listPublicLocations(req, res, next) {
  try {
    const sb = getSupabase();
    let query = sb
      .from('event_locations')
      .select('*')
      .eq('active', true)
      .order('name', { ascending: true });

    if (req.query.handoffOnly === 'true') {
      query = query.eq('is_safe_handoff_desk', true);
    }
    if (typeof req.query.eventId === 'string' && req.query.eventId) {
      query = query.or(`event_id.eq.${req.query.eventId},event_id.is.null`);
    }

    const { data, error } = await query;
    throwIfSupabaseError(error, 'listing locations');

    return sendSuccess(res, (data || []).map(serializeLocation));
  } catch (err) {
    return next(err);
  }
}

export async function listAdminLocations(req, res, next) {
  try {
    const sb = getSupabase();
    const { data, error } = await sb
      .from('event_locations')
      .select('*')
      .order('created_at', { ascending: false });
    throwIfSupabaseError(error, 'listing admin locations');

    return sendSuccess(res, (data || []).map(serializeLocation));
  } catch (err) {
    return next(err);
  }
}

export async function createLocation(req, res, next) {
  try {
    const sb = getSupabase();
    const campus = await resolveActiveCampus();
    const {
      name,
      zoneCode,
      building,
      instructions,
      isSafeHandoffDesk,
      active,
      eventId,
      campusId,
    } = req.body;

    const { data: location, error } = await sb
      .from('event_locations')
      .insert({
        campus_id: campusId || campus.id || null,
        name,
        zone_code: zoneCode,
        building: building || '',
        instructions: instructions || '',
        is_safe_handoff_desk: isSafeHandoffDesk ?? true,
        active: active ?? true,
        event_id: eventId || null,
      })
      .select('*')
      .single();
    throwIfSupabaseError(error, 'creating location');

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'ADMIN_LOCATION_CREATED',
      resourceType: 'EventLocation',
      resourceId: location.id,
      ipAddress: req.ip,
      metadata: { zoneCode: location.zone_code, isSafeHandoffDesk: location.is_safe_handoff_desk },
    });

    return sendSuccess(res, serializeLocation(location), 201);
  } catch (err) {
    return next(err);
  }
}

export async function updateLocation(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: existing, error: findErr } = await sb
      .from('event_locations')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding location');

    if (!existing) {
      return next(new AppError(404, 'LOCATION_NOT_FOUND', 'Location not found.'));
    }

    const updates = {};
    if (req.body.name !== undefined) updates.name = req.body.name;
    if (req.body.zoneCode !== undefined) updates.zone_code = req.body.zoneCode;
    if (req.body.building !== undefined) updates.building = req.body.building;
    if (req.body.instructions !== undefined) updates.instructions = req.body.instructions;
    if (req.body.isSafeHandoffDesk !== undefined)
      updates.is_safe_handoff_desk = req.body.isSafeHandoffDesk;
    if (req.body.active !== undefined) updates.active = req.body.active;
    if (req.body.eventId !== undefined) updates.event_id = req.body.eventId || null;

    const { data: updated, error: updErr } = await sb
      .from('event_locations')
      .update(updates)
      .eq('id', req.params.id)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'updating location');

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'ADMIN_LOCATION_UPDATED',
      resourceType: 'EventLocation',
      resourceId: updated.id,
      ipAddress: req.ip,
    });

    return sendSuccess(res, serializeLocation(updated));
  } catch (err) {
    return next(err);
  }
}

export async function deleteLocation(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: deleted, error } = await sb
      .from('event_locations')
      .delete()
      .eq('id', req.params.id)
      .select('id')
      .maybeSingle();
    throwIfSupabaseError(error, 'deleting location');

    if (!deleted) {
      return next(new AppError(404, 'LOCATION_NOT_FOUND', 'Location not found.'));
    }

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'ADMIN_LOCATION_DELETED',
      resourceType: 'EventLocation',
      resourceId: req.params.id,
      ipAddress: req.ip,
    });

    return sendSuccess(res, { deleted: true, id: req.params.id });
  } catch (err) {
    return next(err);
  }
}
