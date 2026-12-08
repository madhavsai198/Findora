import bcrypt from 'bcryptjs';
import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { signAuthToken, toSafeUser } from '@/lib/server/auth';
import { resolveActiveCampus } from '@/lib/server/campus';
import { recordAuditLog } from '@/lib/server/audit';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { registerSchema } from '@/lib/server/validators';

export async function POST(req: NextRequest) {
  try {
    const body = registerSchema.parse(await req.json());
    const sb = getSupabase();

    const { data: existing, error: findErr } = await sb
      .from('users')
      .select('id')
      .eq('email', body.email)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'checking existing email');

    if (existing) {
      throw new AppError(409, 'EMAIL_IN_USE', 'An account with this email already exists.');
    }

    const campus = await resolveActiveCampus();
    const passwordHash = await bcrypt.hash(body.password, 12);

    const { data: user, error: createErr } = await sb
      .from('users')
      .insert({
        campus_id: campus.id || null,
        name: body.name,
        email: body.email,
        password_hash: passwordHash,
        role: 'USER',
        campus_zone: body.campusZone || '',
        phone_masked: body.phoneMasked || '',
      })
      .select('*')
      .single();
    throwIfSupabaseError(createErr, 'registering user');

    const token = signAuthToken(user);
    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'AUTH_REGISTER',
      resourceType: 'User',
      resourceId: user.id,
      ipAddress: getClientIp(req),
    });

    return sendSuccess({ token, user: toSafeUser(user) }, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
