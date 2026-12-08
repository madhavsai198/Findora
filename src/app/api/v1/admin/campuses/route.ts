import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { serializeCampus } from '@/lib/server/campus';
import { recordAuditLog } from '@/lib/server/audit';
import { throwIfSupabaseError } from '@/lib/server/errors';
import { getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { createCampusSchema } from '@/lib/server/validators';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const sb = getSupabase();
    const { data, error } = await sb
      .from('campuses')
      .select('*')
      .order('is_default', { ascending: false });
    throwIfSupabaseError(error, 'listing campuses');

    return sendSuccess((data || []).map(serializeCampus));
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireAdmin(req);
    const body = createCampusSchema.parse(await req.json());
    const sb = getSupabase();

    const { data: campus, error } = await sb
      .from('campuses')
      .insert({
        code: body.code,
        name: body.name,
        full_name: body.fullName,
        domain: body.domain,
        is_active: body.isActive,
        is_default: body.isDefault,
      })
      .select('*')
      .single();
    throwIfSupabaseError(error, 'creating campus');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'ADMIN_CAMPUS_CREATED',
      resourceType: 'Campus',
      resourceId: campus.id,
      ipAddress: getClientIp(req),
      metadata: { code: campus.code },
    });

    return sendSuccess(serializeCampus(campus), 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
