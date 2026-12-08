import { NextResponse, type NextRequest } from 'next/server';
import { AppError } from './errors';
import { ZodError } from 'zod';

export function sendSuccess<T>(
  data: T,
  status = 200,
  meta: Record<string, unknown> | null = null
) {
  const payload: { success: true; data: T; meta?: Record<string, unknown> } = {
    success: true,
    data,
  };
  if (meta) payload.meta = meta;
  return NextResponse.json(payload, { status });
}

export function handleRouteError(err: unknown) {
  if (err instanceof AppError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      },
      { status: err.statusCode }
    );
  }

  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: err.issues[0]?.message || 'Validation failed.',
          details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        },
      },
      { status: 400 }
    );
  }

  console.error('Unhandled API error:', err);
  return NextResponse.json(
    {
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected server error occurred. Please try again later.',
      },
    },
    { status: 500 }
  );
}

export function parsePagination(searchParams: URLSearchParams, defaultLimit = 20, maxLimit = 100) {
  const rawPage = Number(searchParams.get('page') || 1);
  const rawLimit = Number(searchParams.get('limit') || defaultLimit);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(Math.floor(rawLimit), maxLimit) : defaultLimit;
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

export function buildPaginationMeta(page: number, limit: number, total: number) {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip') || '127.0.0.1';
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function assertValidUuid(value: string, label = 'id'): string {
  if (!value || !UUID_REGEX.test(value)) {
    throw new AppError(400, 'INVALID_ID', `Invalid ${label} format.`);
  }
  return value;
}
