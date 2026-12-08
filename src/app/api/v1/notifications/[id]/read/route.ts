import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, handleRouteError, sendSuccess } from '@/lib/server/http';

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAuth(req);
    const { id } = await context.params;
    assertValidUuid(id, 'notification id');

    const sb = getSupabase();
    const { data: notification, error: findErr } = await sb
      .from('notifications')
      .select('id, user_id')
      .eq('id', id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding notification');

    if (!notification) throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
    if (notification.user_id !== user.id && user.role !== 'ADMIN') {
      throw new AppError(403, 'FORBIDDEN', 'Cannot modify another user’s notification.');
    }

    const { error: updErr } = await sb.from('notifications').update({ read: true }).eq('id', id);
    throwIfSupabaseError(updErr, 'marking notification read');

    return sendSuccess({ id: notification.id, read: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
