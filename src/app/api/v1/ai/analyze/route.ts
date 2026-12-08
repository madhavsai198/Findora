import { type NextRequest } from 'next/server';
import { getServerEnv } from '@/lib/server/env';
import { AppError } from '@/lib/server/errors';
import { handleRouteError, sendSuccess } from '@/lib/server/http';
import { runAnalyzePipeline } from '@/lib/server/ai/investigator';
import { z } from 'zod';

const analyzeBodySchema = z.object({
  description: z.string().trim().min(3),
  category: z.string().trim().min(1),
  reportType: z.enum(['LOST', 'FOUND', 'REGISTERED']).default('LOST'),
  title: z.string().optional().nullable(),
  imageUrls: z.array(z.string()).optional().default([]),
  imageBase64: z.string().optional().nullable(),
});

export async function POST(req: NextRequest) {
  try {
    const env = getServerEnv();
    const secret = req.headers.get('x-internal-secret') || '';
    if (secret !== env.INTERNAL_API_SECRET) {
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid internal API secret.');
    }

    const body = analyzeBodySchema.parse(await req.json());
    const result = await runAnalyzePipeline(body);
    return sendSuccess(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
