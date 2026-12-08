import bcrypt from 'bcryptjs';
import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { signAuthToken, toSafeUser } from '@/lib/server/auth';
import { recordAuditLog } from '@/lib/server/audit';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { loginSchema } from '@/lib/server/validators';

export async function POST(req: NextRequest) {
  try {
    const body = loginSchema.parse(await req.json());
    const sb = getSupabase();

    const { data: user, error } = await sb
      .from('users')
      .select('*')
      .eq('email', body.email)
      .maybeSingle();
    throwIfSupabaseError(error, 'finding user on login');

    if (!user) {
      await recordAuditLog({
        action: 'AUTH_LOGIN_FAILED',
        resourceType: 'User',
        outcome: 'DENIED',
        ipAddress: getClientIp(req),
        metadata: { email: body.email },
      });
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const valid = await bcrypt.compare(body.password, user.password_hash);
    if (!valid) {
      await recordAuditLog({
        actorId: user.id,
        actorRole: user.role,
        action: 'AUTH_LOGIN_FAILED',
        resourceType: 'User',
        resourceId: user.id,
        outcome: 'DENIED',
        ipAddress: getClientIp(req),
      });
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    if (user.status === 'SUSPENDED') {
      await recordAuditLog({
        actorId: user.id,
        actorRole: user.role,
        action: 'AUTH_LOGIN_SUSPENDED',
        resourceType: 'User',
        resourceId: user.id,
        outcome: 'DENIED',
        ipAddress: getClientIp(req),
      });
      throw new AppError(
        403,
        'ACCOUNT_SUSPENDED',
        'Your account has been suspended by an administrator.'
      );
    }

    const token = signAuthToken(user);
    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'AUTH_LOGIN',
      resourceType: 'User',
      resourceId: user.id,
      ipAddress: getClientIp(req),
    });

    return sendSuccess({ token, user: toSafeUser(user) });
  } catch (err) {
    return handleRouteError(err);
  }
}
