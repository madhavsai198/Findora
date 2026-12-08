import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, handleRouteError, sendSuccess } from '@/lib/server/http';
import { recoveryMessageSchema } from '@/lib/server/validators';
import { serializeRecovery } from '@/lib/server/serializers';

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAuth(req);
    const { id: sessionId } = await context.params;
    assertValidUuid(sessionId, 'sessionId');

    const body = recoveryMessageSchema.parse(await req.json());
    const sb = getSupabase();

    const { data: session, error: findErr } = await sb
      .from('recoveries')
      .select('*')
      .eq('id', sessionId)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding recovery session');

    if (!session) throw new AppError(404, 'RECOVERY_NOT_FOUND', 'Recovery session not found.');
    const isParticipant =
      session.owner_id === user.id || session.finder_id === user.id || user.role === 'ADMIN';
    if (!isParticipant) {
      throw new AppError(403, 'FORBIDDEN', 'You are not authorized to access this recovery session.');
    }

    const senderRole = session.owner_id === user.id ? 'OWNER' : 'FINDER';
    const nextMessages = [
      ...(session.messages || []),
      {
        senderId: user.id,
        senderRole,
        body: body.body,
        sentAt: new Date().toISOString(),
      },
    ];

    const { data: updated, error: updErr } = await sb
      .from('recoveries')
      .update({ messages: nextMessages })
      .eq('id', sessionId)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'updating recovery messages');

    return sendSuccess(serializeRecovery(updated, user.id));
  } catch (err) {
    return handleRouteError(err);
  }
}
