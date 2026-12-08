import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getSupabase } from '../config/db.js';
import { env } from '../config/env.js';
import { toSafeUser } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { hashToken } from '../services/tokenBlacklistService.js';
import { recordAuditLog } from '../services/auditService.js';
import { resolveActiveCampus } from '../services/campusService.js';
import { throwIfSupabaseError } from '../utils/supabaseErrors.js';

function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      tv: user.token_version,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

export async function register(req, res, next) {
  try {
    const sb = getSupabase();
    const { name, email, password, campusZone, phoneMasked } = req.body;

    const { data: existing, error: findErr } = await sb
      .from('users')
      .select('id')
      .eq('email', email)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'checking existing email');

    if (existing) {
      return next(new AppError(409, 'EMAIL_IN_USE', 'An account with this email already exists.'));
    }

    const campus = await resolveActiveCampus();
    const passwordHash = await bcrypt.hash(password, 12);
    const { data: user, error: createErr } = await sb
      .from('users')
      .insert({
        campus_id: campus.id || null,
        name,
        email,
        password_hash: passwordHash,
        role: 'USER',
        campus_zone: campusZone || '',
        phone_masked: phoneMasked || '',
      })
      .select('*')
      .single();
    throwIfSupabaseError(createErr, 'creating user');

    const token = signAuthToken(user);
    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'AUTH_REGISTER',
      resourceType: 'User',
      resourceId: user.id,
      ipAddress: req.ip,
    });

    return sendSuccess(res, { token, user: toSafeUser(user) }, 201);
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const sb = getSupabase();
    const { email, password } = req.body;

    const { data: user, error: findErr } = await sb
      .from('users')
      .select('*')
      .eq('email', email)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding user on login');

    if (!user) {
      await recordAuditLog({
        action: 'AUTH_LOGIN_FAILED',
        resourceType: 'User',
        outcome: 'DENIED',
        ipAddress: req.ip,
        metadata: { email },
      });
      return next(new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.'));
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      await recordAuditLog({
        actorId: user.id,
        actorRole: user.role,
        action: 'AUTH_LOGIN_FAILED',
        resourceType: 'User',
        resourceId: user.id,
        outcome: 'DENIED',
        ipAddress: req.ip,
      });
      return next(new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.'));
    }

    if (user.status === 'SUSPENDED') {
      await recordAuditLog({
        actorId: user.id,
        actorRole: user.role,
        action: 'AUTH_LOGIN_SUSPENDED',
        resourceType: 'User',
        resourceId: user.id,
        outcome: 'DENIED',
        ipAddress: req.ip,
      });
      return next(
        new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account has been suspended by an administrator.')
      );
    }

    const token = signAuthToken(user);
    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'AUTH_LOGIN',
      resourceType: 'User',
      resourceId: user.id,
      ipAddress: req.ip,
    });

    return sendSuccess(res, { token, user: toSafeUser(user) });
  } catch (err) {
    return next(err);
  }
}

export async function logout(req, res, next) {
  try {
    const sb = getSupabase();
    const token = req.authToken;
    const decoded = req.authDecoded;
    const expiresAt = decoded?.exp
      ? new Date(decoded.exp * 1000).toISOString()
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const { error: revErr } = await sb.from('revoked_tokens').upsert(
      {
        token_hash: hashToken(token),
        user_id: req.user.id,
        expires_at: expiresAt,
      },
      { onConflict: 'token_hash' }
    );
    throwIfSupabaseError(revErr, 'revoking JWT token');

    if (req.query.allDevices === 'true') {
      const { error: verErr } = await sb
        .from('users')
        .update({ token_version: req.user.tokenVersion + 1 })
        .eq('id', req.user.id);
      throwIfSupabaseError(verErr, 'incrementing token version');
    }

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'AUTH_LOGOUT',
      resourceType: 'User',
      resourceId: req.user.id,
      ipAddress: req.ip,
    });

    return sendSuccess(res, { loggedOut: true });
  } catch (err) {
    return next(err);
  }
}

export async function getCurrentUser(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: user, error } = await sb
      .from('users')
      .select('*')
      .eq('id', req.user.id)
      .maybeSingle();
    throwIfSupabaseError(error, 'getting current user');

    if (!user) {
      return next(new AppError(404, 'USER_NOT_FOUND', 'User account not found.'));
    }
    return sendSuccess(res, toSafeUser(user));
  } catch (err) {
    return next(err);
  }
}

export async function forgotPassword(req, res, next) {
  try {
    const sb = getSupabase();
    const { email } = req.body;

    const { data: user, error } = await sb
      .from('users')
      .select('id')
      .eq('email', email)
      .maybeSingle();
    throwIfSupabaseError(error, 'checking user for password reset');

    await recordAuditLog({
      actorId: user?.id || null,
      action: 'AUTH_FORGOT_PASSWORD_REQUESTED',
      resourceType: 'User',
      resourceId: user?.id || '',
      ipAddress: req.ip,
      metadata: { accountFound: Boolean(user) },
    });

    // Privacy-preserving constant message (does not leak account existence)
    return sendSuccess(res, {
      message: 'If an account matches that email, password reset instructions have been queued.',
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateProfile(req, res, next) {
  try {
    const sb = getSupabase();
    const updates = {};
    if (req.body.name !== undefined) updates.name = req.body.name;
    if (req.body.campusZone !== undefined) updates.campus_zone = req.body.campusZone;
    if (req.body.phoneMasked !== undefined) updates.phone_masked = req.body.phoneMasked;

    const { data: user, error } = await sb
      .from('users')
      .update(updates)
      .eq('id', req.user.id)
      .select('*')
      .maybeSingle();
    throwIfSupabaseError(error, 'updating profile');

    if (!user) {
      return next(new AppError(404, 'USER_NOT_FOUND', 'User account not found.'));
    }

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'USER_PROFILE_UPDATED',
      resourceType: 'User',
      resourceId: user.id,
      ipAddress: req.ip,
    });

    return sendSuccess(res, toSafeUser(user));
  } catch (err) {
    return next(err);
  }
}
