import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { hashToken, requireAuth } from '@/lib/server/auth';
import { recordAuditLog } from '@/lib/server/audit';
import { throwIfSupabaseError } from '@/lib/server/errors';
import { getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';

export async function POST(req: NextRequest) {
  try {
    const { user, authToken, authDecoded } = await requireAuth(req);
    const sb = getSupabase();

    const expiresAt = authDecoded?.exp
      ? new Date(authDecoded.exp * 1000).toISOString()
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const { error } = await sb.from('revoked_tokens').upsert(
      {
        token_hash: hashToken(authToken),
        user_id: user.id,
        expires_at: expiresAt,
      },
      { onConflict: 'token_hash' }
    );
    throwIfSupabaseError(error, 'revoking auth token');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'AUTH_LOGOUT',
      resourceType: 'User',
      resourceId: user.id,
      ipAddress: getClientIp(req),
    });

    return sendSuccess({ loggedOut: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
