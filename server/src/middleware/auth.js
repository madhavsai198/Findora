import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { getSupabase } from '../config/db.js';
import { AppError } from '../utils/AppError.js';
import { isTokenRevoked } from '../services/tokenBlacklistService.js';
import { throwIfSupabaseError } from '../utils/supabaseErrors.js';

export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication token is required.'));
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication token is empty.'));
    }

    let decoded;
    try {
      decoded = jwt.verify(token, env.JWT_SECRET);
    } catch {
      return next(new AppError(401, 'INVALID_TOKEN', 'Authentication token is invalid or expired.'));
    }

    if (await isTokenRevoked(token, decoded)) {
      return next(new AppError(401, 'TOKEN_REVOKED', 'Session has been logged out. Please sign in again.'));
    }

    const sb = getSupabase();
    const { data: user, error } = await sb
      .from('users')
      .select('id, email, name, role, status, campus_zone, token_version')
      .eq('id', decoded.sub)
      .maybeSingle();
    throwIfSupabaseError(error, 'loading authenticated user');

    if (!user) {
      return next(new AppError(401, 'UNAUTHORIZED', 'User account no longer exists.'));
    }
    if (user.status === 'SUSPENDED') {
      return next(new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account has been suspended by an administrator.'));
    }

    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      campusZone: user.campus_zone || '',
      tokenVersion: user.token_version,
    };
    req.authToken = token;
    req.authDecoded = decoded;
    return next();
  } catch (err) {
    return next(err);
  }
}
