import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { recordAuditLog } from '@/lib/server/audit';
import { getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { forgotPasswordSchema } from '@/lib/server/validators';

export async function POST(req: NextRequest) {
  try {
    const body = forgotPasswordSchema.parse(await req.json());
    const sb = getSupabase();
    const { data: user } = await sb
      .from('users')
      .select('id, role')
      .eq('email', body.email)
      .maybeSingle();

    await recordAuditLog({
      actorId: user?.id || null,
      actorRole: user?.role || 'USER',
      action: 'AUTH_FORGOT_PASSWORD_REQUESTED',
      resourceType: 'User',
      resourceId: user?.id || null,
      ipAddress: getClientIp(req),
      metadata: { email: body.email },
    });

    return sendSuccess({
      message:
        'If an account exists for that email address, password reset instructions have been queued.',
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
