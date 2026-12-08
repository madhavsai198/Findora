import { type NextRequest } from 'next/server';
import { getServerEnv } from '@/lib/server/env';
import { AppError } from '@/lib/server/errors';
import { handleRouteError, sendSuccess } from '@/lib/server/http';
import { runMatchingPipeline } from '@/lib/server/ai/investigator';
import { z } from 'zod';

const reportSchema = z.object({
  id: z.string().min(1),
  reportType: z.enum(['LOST', 'FOUND']),
  category: z.string().min(1),
  title: z.string().optional().nullable(),
  description: z.string().min(1),
  brand: z.string().optional().nullable(),
  primaryColor: z.string().optional().nullable(),
  distinctiveFeatures: z.string().optional().nullable(),
  locationLabel: z.string().optional().nullable(),
  latitude: z.number().optional().nullable(),
  longitude: z.number().optional().nullable(),
  eventId: z.string().optional().nullable(),
  timestamp: z.string().optional().nullable(),
  imageUrls: z.array(z.string()).optional(),
  imageBase64: z.string().optional().nullable(),
});

const matchBodySchema = z.object({
  targetReport: reportSchema,
  candidates: z.array(reportSchema),
  topK: z.number().int().min(1).max(20).optional().default(5),
  minScore: z.number().min(0).max(1).optional().default(0.35),
});

export async function POST(req: NextRequest) {
  try {
    const env = getServerEnv();
    const secret = req.headers.get('x-internal-secret') || '';
    if (secret !== env.INTERNAL_API_SECRET) {
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid internal API secret.');
    }

    const body = matchBodySchema.parse(await req.json());
    const result = await runMatchingPipeline(body);
    return sendSuccess(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
