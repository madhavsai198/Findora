import { getSupabase } from '../config/db.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parsePagination, buildPaginationMeta } from '../utils/pagination.js';
import { throwIfSupabaseError } from '../utils/supabaseErrors.js';

function serializeNotification(row) {
  return {
    _id: row.id,
    type: row.type,
    title: row.title,
    message: row.message,
    read: row.read,
    linkTo: row.link_to || '',
    createdAt: row.created_at,
  };
}

export async function listMyNotifications(req, res, next) {
  try {
    const sb = getSupabase();
    const { page, limit, skip } = parsePagination(req.query);

    const { data: items, count, error } = await sb
      .from('notifications')
      .select('*', { count: 'exact' })
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false })
      .range(skip, skip + limit - 1);
    throwIfSupabaseError(error, 'listing notifications');

    return sendSuccess(
      res,
      (items || []).map(serializeNotification),
      200,
      buildPaginationMeta(page, limit, count ?? 0)
    );
  } catch (err) {
    return next(err);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: notification, error: findErr } = await sb
      .from('notifications')
      .select('id, user_id')
      .eq('id', req.params.id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding notification');

    if (!notification) {
      return next(new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.'));
    }

    if (notification.user_id !== req.user.id && req.user.role !== 'ADMIN') {
      return next(new AppError(403, 'FORBIDDEN', 'Cannot modify another user’s notification.'));
    }

    const { error: updErr } = await sb
      .from('notifications')
      .update({ read: true })
      .eq('id', req.params.id);
    throwIfSupabaseError(updErr, 'marking notification read');

    return sendSuccess(res, { id: notification.id, read: true });
  } catch (err) {
    return next(err);
  }
}

export async function markAllNotificationsRead(req, res, next) {
  try {
    const sb = getSupabase();
    const { data, error } = await sb
      .from('notifications')
      .update({ read: true })
      .eq('user_id', req.user.id)
      .eq('read', false)
      .select('id');
    throwIfSupabaseError(error, 'marking all notifications read');

    return sendSuccess(res, { updated: (data || []).length });
  } catch (err) {
    return next(err);
  }
}
