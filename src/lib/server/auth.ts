import crypto from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { type NextRequest } from 'next/server';
import { getServerEnv } from './env';
import { getSupabase } from './db';
import { AppError, throwIfSupabaseError } from './errors';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: 'USER' | 'ADMIN';
  status: 'ACTIVE' | 'SUSPENDED';
  campusZone: string;
  tokenVersion: number;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function toSafeUser(row: Record<string, any> | null) {
  if (!row) return null;
  return {
    id: row.id,
    _id: row.id,
    campusId: row.campus_id || null,
    name: row.name,
    email: row.email,
    role: row.role,
    status: row.status || 'ACTIVE',
    campusZone: row.campus_zone || '',
    phoneMasked: row.phone_masked || '',
    trustMetrics: row.trust_metrics || {
      itemsRecovered: 0,
      itemsReturned: 0,
      falseClaimStrikes: 0,
    },
    createdAt: row.created_at,
  };
}

export function signAuthToken(user: { id: string; role: string; token_version?: number }): string {
  const env = getServerEnv();
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      tv: user.token_version ?? 0,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'] }
  );
}

export async function requireAuth(req: NextRequest): Promise<{
  user: AuthenticatedUser;
  authToken: string;
  authDecoded: jwt.JwtPayload;
}> {
  const env = getServerEnv();
  const authHeader = req.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required.');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is empty.');
  }

  let decoded: jwt.JwtPayload;
  try {
    decoded = jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload;
  } catch {
    throw new AppError(401, 'INVALID_TOKEN', 'Authentication token is invalid or expired.');
  }

  const sb = getSupabase();
  const { data: revoked, error: revErr } = await sb
    .from('revoked_tokens')
    .select('id')
    .eq('token_hash', hashToken(token))
    .maybeSingle();
  throwIfSupabaseError(revErr, 'checking revoked session token');

  if (revoked) {
    throw new AppError(401, 'TOKEN_REVOKED', 'Session has been logged out. Please sign in again.');
  }

  const { data: user, error } = await sb
    .from('users')
    .select('id, email, name, role, status, campus_zone, token_version')
    .eq('id', decoded.sub)
    .maybeSingle();
  throwIfSupabaseError(error, 'loading authenticated user');

  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'User account no longer exists.');
  }

  if (user.status === 'SUSPENDED') {
    throw new AppError(
      403,
      'ACCOUNT_SUSPENDED',
      'Your account has been suspended by an administrator.'
    );
  }

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status || 'ACTIVE',
      campusZone: user.campus_zone || '',
      tokenVersion: user.token_version ?? 0,
    },
    authToken: token,
    authDecoded: decoded,
  };
}

export async function requireAdmin(req: NextRequest) {
  const session = await requireAuth(req);
  if (session.user.role !== 'ADMIN') {
    throw new AppError(403, 'FORBIDDEN', 'Administrator privileges are required for this action.');
  }
  return session;
}
