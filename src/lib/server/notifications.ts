import { getSupabase } from './db';
import { throwIfSupabaseError } from './errors';

export async function createUserNotification({
  userId,
  type,
  title,
  message,
  linkTo = '',
  metadata = {},
}: {
  userId: string;
  type: 'MATCH_FOUND' | 'VERIFICATION_REQUIRED' | 'VERIFICATION_RESULT' | 'RECOVERY_UPDATE' | 'SYSTEM';
  title: string;
  message: string;
  linkTo?: string;
  metadata?: Record<string, unknown>;
}) {
  const sb = getSupabase();
  const { data: notification, error } = await sb
    .from('notifications')
    .insert({
      user_id: userId,
      type,
      title,
      message,
      link_to: linkTo,
      metadata,
    })
    .select('*')
    .single();
  throwIfSupabaseError(error, 'creating notification');
  return notification;
}
