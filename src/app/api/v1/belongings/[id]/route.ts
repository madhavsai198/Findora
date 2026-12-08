import crypto from 'node:crypto';
import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { fetchEventMapByIds } from '@/lib/server/campus';
import {
  deleteStoredImages,
  extractValidatedFilesFromFormData,
  storeUploadedImages,
} from '@/lib/server/storage';
import { recordAuditLog } from '@/lib/server/audit';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { formDataToObject, updateBelongingSchema } from '@/lib/server/validators';
import { serializeBelonging } from '@/lib/server/serializers';

function assertBelongingAccess(belonging: Record<string, any>, user: { id: string; role: string }) {
  if (belonging.owner_id !== user.id && user.role !== 'ADMIN') {
    throw new AppError(403, 'FORBIDDEN', 'You are not authorized to access this registered belonging.');
  }
}

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAuth(req);
    const { id } = await context.params;
    assertValidUuid(id, 'belonging id');

    const sb = getSupabase();
    const { data: belonging, error } = await sb
      .from('belongings')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    throwIfSupabaseError(error, 'fetching belonging');

    if (!belonging) {
      throw new AppError(404, 'BELONGING_NOT_FOUND', 'Registered belonging not found.');
    }

    assertBelongingAccess(belonging, user);
    const eventMap = await fetchEventMapByIds([belonging.event_id]);
    return sendSuccess(serializeBelonging(belonging, eventMap));
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAuth(req);
    const { id } = await context.params;
    assertValidUuid(id, 'belonging id');

    const sb = getSupabase();
    const { data: belonging, error: findErr } = await sb
      .from('belongings')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding belonging to update');

    if (!belonging) {
      throw new AppError(404, 'BELONGING_NOT_FOUND', 'Registered belonging not found.');
    }
    assertBelongingAccess(belonging, user);

    const contentType = req.headers.get('content-type') || '';
    let rawFields: Record<string, unknown>;
    let validatedFiles: Awaited<ReturnType<typeof extractValidatedFilesFromFormData>> = [];

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      validatedFiles = await extractValidatedFilesFromFormData(formData);
      rawFields = formDataToObject(formData);
    } else {
      rawFields = await req.json();
    }

    const body = updateBelongingSchema.parse(rawFields);
    const updates: Record<string, unknown> = {};
    if (body.title !== undefined) updates.title = body.title;
    if (body.category !== undefined) updates.category = body.category;
    if (body.brand !== undefined) updates.brand = body.brand;
    if (body.model !== undefined) updates.model = body.model;
    if (body.primaryColor !== undefined) updates.primary_color = body.primaryColor;
    if (body.description !== undefined) updates.description = body.description;
    if (body.distinctiveFeatures !== undefined) updates.distinctive_features = body.distinctiveFeatures;
    if (body.campusLocation !== undefined) updates.campus_location = body.campusLocation;
    if (body.additionalInfo !== undefined) updates.additional_info = body.additionalInfo;

    if (body.privateSerialLast4 !== undefined) {
      updates.private_serial_last4 = body.privateSerialLast4;
      updates.private_serial_hash = body.privateSerialLast4
        ? crypto.createHash('sha256').update(body.privateSerialLast4.toLowerCase()).digest('hex')
        : '';
    }
    if (body.privateProofMark !== undefined) {
      updates.private_hidden_marks = body.privateProofMark;
    }

    if (validatedFiles.length > 0) {
      const newImages = await storeUploadedImages(validatedFiles, {
        folder: 'belongings',
        visibility: 'PRIVATE_VAULT',
      });
      updates.images = [...(belonging.images || []), ...newImages];
    }

    const { data: updated, error: updErr } = await sb
      .from('belongings')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'updating belonging');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'BELONGING_UPDATED',
      resourceType: 'Belonging',
      resourceId: updated.id,
      ipAddress: getClientIp(req),
    });

    return sendSuccess(serializeBelonging(updated));
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAuth(req);
    const { id } = await context.params;
    assertValidUuid(id, 'belonging id');

    const sb = getSupabase();
    const { data: belonging, error: findErr } = await sb
      .from('belongings')
      .select('id, owner_id, images')
      .eq('id', id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding belonging to delete');

    if (!belonging) {
      throw new AppError(404, 'BELONGING_NOT_FOUND', 'Registered belonging not found.');
    }
    assertBelongingAccess(belonging, user);

    await deleteStoredImages(belonging.images || []);

    const { error: delErr } = await sb.from('belongings').delete().eq('id', id);
    throwIfSupabaseError(delErr, 'deleting belonging');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'BELONGING_DELETED',
      resourceType: 'Belonging',
      resourceId: id,
      ipAddress: getClientIp(req),
    });

    return sendSuccess({ deleted: true, id });
  } catch (err) {
    return handleRouteError(err);
  }
}
