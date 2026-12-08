import { getSupabase } from '../config/db.js';
import { emitToUser } from '../config/socket.js';
import { throwIfSupabaseError } from '../utils/supabaseErrors.js';

export async function createUserNotification({
  userId,
  type,
  title,
  message,
  linkTo = '',
  metadata = {},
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

  emitToUser(userId, 'notification:new', {
    id: notification.id,
    type: notification.type,
    title: notification.title,
    message: notification.message,
    linkTo: notification.link_to,
    createdAt: notification.created_at,
  });

  return notification;
}
