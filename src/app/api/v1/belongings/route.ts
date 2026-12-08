import crypto from 'node:crypto';
import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { fetchEventMapByIds, resolveActiveCampus, validateOptionalEvent } from '@/lib/server/campus';
import { extractValidatedFilesFromFormData, storeUploadedImages } from '@/lib/server/storage';
import { recordAuditLog } from '@/lib/server/audit';
import { throwIfSupabaseError } from '@/lib/server/errors';
import {
  buildPaginationMeta,
  getClientIp,
  handleRouteError,
  parsePagination,
  sendSuccess,
} from '@/lib/server/http';
import { createBelongingSchema, formDataToObject } from '@/lib/server/validators';

import { serializeBelonging } from '@/lib/server/serializers';

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireAuth(req);
    const sb = getSupabase();
    const { page, limit, skip } = parsePagination(req.nextUrl.searchParams);

    let query = sb
      .from('belongings')
      .select('*', { count: 'exact' })
      .eq('owner_id', user.id);

    const statusParam = req.nextUrl.searchParams.get('status');
    if (statusParam) query = query.eq('status', statusParam);

    const { data: items, count, error } = await query
      .order('created_at', { ascending: false })
      .range(skip, skip + limit - 1);
    throwIfSupabaseError(error, 'listing belongings');

    const eventMap = await fetchEventMapByIds((items || []).map((i: Record<string, any>) => i.event_id));
    return sendSuccess(
      (items || []).map((i: Record<string, any>) => serializeBelonging(i, eventMap)),
      200,
      buildPaginationMeta(page, limit, count ?? 0)
    );
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireAuth(req);
    const sb = getSupabase();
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

    const body = createBelongingSchema.parse(rawFields);
    const eventSummary = await validateOptionalEvent(body.eventId);
    const campus = await resolveActiveCampus();

    const uploadedImages = await storeUploadedImages(validatedFiles, {
      folder: 'belongings',
      visibility: 'PRIVATE_VAULT',
    });

    const serialHash = body.privateSerialLast4
      ? crypto.createHash('sha256').update(body.privateSerialLast4.toLowerCase()).digest('hex')
      : '';

    const { data: belonging, error } = await sb
      .from('belongings')
      .insert({
        campus_id: campus.id || null,
        owner_id: user.id,
        title: body.title,
        category: body.category,
        brand: body.brand,
        model: body.model,
        primary_color: body.primaryColor,
        description: body.description,
        distinctive_features: body.distinctiveFeatures,
        campus_location: body.campusLocation,
        additional_info: body.additionalInfo,
        event_id: eventSummary ? eventSummary.id : null,
        event_location_id: body.eventLocationId || null,
        images: uploadedImages,
        private_serial_last4: body.privateSerialLast4,
        private_serial_hash: serialHash,
        private_hidden_marks: body.privateProofMark,
      })
      .select('*')
      .single();
    throwIfSupabaseError(error, 'creating belonging');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'BELONGING_CREATED',
      resourceType: 'Belonging',
      resourceId: belonging.id,
      ipAddress: getClientIp(req),
    });

    const eventMap = eventSummary ? new Map([[eventSummary.id, eventSummary]]) : new Map();
    return sendSuccess(
      {
        belonging: serializeBelonging(belonging, eventMap),
        aiStatus: 'INDEXED',
      },
      201
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
