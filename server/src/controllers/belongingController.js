import crypto from 'crypto';
import { getSupabase } from '../config/db.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parsePagination, buildPaginationMeta } from '../utils/pagination.js';
import { deleteStoredImages, storeUploadedImages } from '../services/storageService.js';
import { recordAuditLog } from '../services/auditService.js';
import {
  fetchEventMapByIds,
  resolveActiveCampus,
  validateOptionalEvent,
} from '../services/campusService.js';
import { throwIfSupabaseError } from '../utils/supabaseErrors.js';

function assertBelongingAccess(belonging, user) {
  const isOwner = belonging.owner_id === user.id;
  const isAdmin = user.role === 'ADMIN';
  if (!isOwner && !isAdmin) {
    throw new AppError(403, 'FORBIDDEN', 'You are not authorized to access this registered belonging.');
  }
}

function serializeBelonging(row, eventMap = null) {
  const eventSummary = row.event_id && eventMap ? eventMap.get(row.event_id) || null : null;
  return {
    _id: row.id,
    campusId: row.campus_id || null,
    ownerId: row.owner_id,
    title: row.title,
    category: row.category,
    brand: row.brand,
    model: row.model,
    primaryColor: row.primary_color,
    description: row.description,
    distinctiveFeatures: row.distinctive_features,
    campusLocation: row.campus_location,
    additionalInfo: row.additional_info,
    eventId: row.event_id || null,
    scope: row.event_id ? 'EVENT' : 'CAMPUS_WIDE',
    eventSummary,
    images: row.images || [],
    status: row.status,
    activeLostReportId: row.active_lost_report_id || null,
    privateProofSummary: {
      hasSerial: Boolean(row.private_serial_last4 || row.private_serial_hash),
      serialLast4: row.private_serial_last4 || '',
      hasHiddenMarks: Boolean(row.private_hidden_marks),
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function createBelonging(req, res, next) {
  try {
    const sb = getSupabase();
    const uploadedImages = await storeUploadedImages(req.files, {
      folder: 'belongings',
      visibility: 'PRIVATE_VAULT',
    });

    const {
      title,
      category,
      brand,
      model,
      primaryColor,
      description,
      distinctiveFeatures,
      campusLocation,
      additionalInfo,
      privateSerialLast4,
      privateProofMark,
      eventId,
      eventLocationId,
    } = req.body;

    const eventSummary = await validateOptionalEvent(eventId);
    const campus = await resolveActiveCampus();

    const serialHash = privateSerialLast4
      ? crypto.createHash('sha256').update(privateSerialLast4.toLowerCase()).digest('hex')
      : '';

    const { data: belonging, error } = await sb
      .from('belongings')
      .insert({
        campus_id: campus.id || null,
        owner_id: req.user.id,
        title,
        category,
        brand: brand || '',
        model: model || '',
        primary_color: primaryColor,
        description,
        distinctive_features: distinctiveFeatures,
        campus_location: campusLocation,
        additional_info: additionalInfo || '',
        event_id: eventSummary ? eventSummary.id : null,
        event_location_id: eventLocationId || null,
        images: uploadedImages,
        private_serial_last4: privateSerialLast4 || '',
        private_serial_hash: serialHash,
        private_hidden_marks: privateProofMark || '',
      })
      .select('*')
      .single();
    throwIfSupabaseError(error, 'creating belonging');

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'BELONGING_CREATED',
      resourceType: 'Belonging',
      resourceId: belonging.id,
      ipAddress: req.ip,
    });

    const eventMap = eventSummary ? new Map([[eventSummary.id, eventSummary]]) : new Map();
    return sendSuccess(
      res,
      {
        belonging: serializeBelonging(belonging, eventMap),
        aiStatus: 'PENDING_STEP_4_AI_ORCHESTRATOR',
      },
      201
    );
  } catch (err) {
    return next(err);
  }
}

export async function listMyBelongings(req, res, next) {
  try {
    const sb = getSupabase();
    const { page, limit, skip } = parsePagination(req.query);

    let query = sb
      .from('belongings')
      .select('*', { count: 'exact' })
      .eq('owner_id', req.user.id);

    if (req.query.status) {
      query = query.eq('status', String(req.query.status));
    }

    const { data: items, count, error } = await query
      .order('created_at', { ascending: false })
      .range(skip, skip + limit - 1);
    throwIfSupabaseError(error, 'listing belongings');

    const eventMap = await fetchEventMapByIds((items || []).map((i) => i.event_id));
    return sendSuccess(
      res,
      (items || []).map((i) => serializeBelonging(i, eventMap)),
      200,
      buildPaginationMeta(page, limit, count ?? 0)
    );
  } catch (err) {
    return next(err);
  }
}

export async function getBelongingById(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: belonging, error } = await sb
      .from('belongings')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle();
    throwIfSupabaseError(error, 'fetching belonging');

    if (!belonging) {
      return next(new AppError(404, 'BELONGING_NOT_FOUND', 'Registered belonging not found.'));
    }

    assertBelongingAccess(belonging, req.user);
    const eventMap = await fetchEventMapByIds([belonging.event_id]);
    return sendSuccess(res, serializeBelonging(belonging, eventMap));
  } catch (err) {
    return next(err);
  }
}

export async function updateBelonging(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: belonging, error: findErr } = await sb
      .from('belongings')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding belonging to update');

    if (!belonging) {
      return next(new AppError(404, 'BELONGING_NOT_FOUND', 'Registered belonging not found.'));
    }

    assertBelongingAccess(belonging, req.user);

    const updates = {};
    if (req.body.title !== undefined) updates.title = req.body.title;
    if (req.body.category !== undefined) updates.category = req.body.category;
    if (req.body.brand !== undefined) updates.brand = req.body.brand;
    if (req.body.model !== undefined) updates.model = req.body.model;
    if (req.body.primaryColor !== undefined) updates.primary_color = req.body.primaryColor;
    if (req.body.description !== undefined) updates.description = req.body.description;
    if (req.body.distinctiveFeatures !== undefined)
      updates.distinctive_features = req.body.distinctiveFeatures;
    if (req.body.campusLocation !== undefined) updates.campus_location = req.body.campusLocation;
    if (req.body.additionalInfo !== undefined) updates.additional_info = req.body.additionalInfo;

    if (req.body.privateSerialLast4 !== undefined) {
      updates.private_serial_last4 = req.body.privateSerialLast4;
      updates.private_serial_hash = req.body.privateSerialLast4
        ? crypto.createHash('sha256').update(req.body.privateSerialLast4.toLowerCase()).digest('hex')
        : '';
    }
    if (req.body.privateProofMark !== undefined) {
      updates.private_hidden_marks = req.body.privateProofMark;
    }

    if (req.files && req.files.length > 0) {
      const newImages = await storeUploadedImages(req.files, {
        folder: 'belongings',
        visibility: 'PRIVATE_VAULT',
      });
      updates.images = [...(belonging.images || []), ...newImages];
    }

    const { data: updated, error: updErr } = await sb
      .from('belongings')
      .update(updates)
      .eq('id', req.params.id)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'updating belonging');

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'BELONGING_UPDATED',
      resourceType: 'Belonging',
      resourceId: updated.id,
      ipAddress: req.ip,
    });

    return sendSuccess(res, serializeBelonging(updated));
  } catch (err) {
    return next(err);
  }
}

export async function deleteBelonging(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: belonging, error: findErr } = await sb
      .from('belongings')
      .select('id, owner_id, images')
      .eq('id', req.params.id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding belonging to delete');

    if (!belonging) {
      return next(new AppError(404, 'BELONGING_NOT_FOUND', 'Registered belonging not found.'));
    }

    assertBelongingAccess(belonging, req.user);

    const { error: delErr } = await sb.from('belongings').delete().eq('id', req.params.id);
    throwIfSupabaseError(delErr, 'deleting belonging');

    await deleteStoredImages(belonging.images);

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'BELONGING_DELETED',
      resourceType: 'Belonging',
      resourceId: req.params.id,
      ipAddress: req.ip,
    });

    return sendSuccess(res, { deleted: true, id: req.params.id });
  } catch (err) {
    return next(err);
  }
}
