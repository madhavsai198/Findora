import crypto from 'crypto';
import { getSupabase } from '../config/db.js';
import { throwIfSupabaseError } from '../utils/supabaseErrors.js';

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function isTokenRevoked(token, decoded) {
  const sb = getSupabase();
  const tokenHash = hashToken(token);

  const { data: revoked, error: revErr } = await sb
    .from('revoked_tokens')
    .select('id')
    .eq('token_hash', tokenHash)
    .maybeSingle();
  throwIfSupabaseError(revErr, 'checking revoked token');
  if (revoked) return true;

  if (decoded?.sub !== undefined && decoded?.tv !== undefined) {
    const { data: user, error: userErr } = await sb
      .from('users')
      .select('token_version')
      .eq('id', decoded.sub)
      .maybeSingle();
    throwIfSupabaseError(userErr, 'checking token version');
    if (!user || user.token_version !== decoded.tv) {
      return true;
    }
  }
  return false;
}
