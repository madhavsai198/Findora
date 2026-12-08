import { type NextRequest } from 'next/server';
import { verifySupabaseConnection } from '@/lib/server/db';
import { getServerEnv } from '@/lib/server/env';
import { isCloudinaryConfigured } from '@/lib/server/storage';
import { probeGeminiHealth } from '@/lib/server/ai/gemini';
import { sendSuccess } from '@/lib/server/http';

export async function GET(req: NextRequest) {
  const probe = req.nextUrl.searchParams.get('probe') !== 'false';
  const [db, gemini] = await Promise.all([
    verifySupabaseConnection(),
    probe
      ? probeGeminiHealth(false)
      : Promise.resolve({
          aiProviderStatus: getServerEnv().GEMINI_API_KEY ? ('ready' as const) : ('unconfigured' as const),
          degradedMode: !getServerEnv().GEMINI_API_KEY,
          degradedReason: getServerEnv().GEMINI_API_KEY ? null : 'GEMINI_API_KEY is not configured.',
        }),
  ]);

  const env = getServerEnv();
  return sendSuccess(
    {
      status: db.connected ? 'ok' : 'degraded',
      database: db.state,
      provider: 'supabase',
      campus: env.CAMPUS_NAME,
      storage: isCloudinaryConfigured() ? 'cloudinary' : 'local-fallback',
      aiService: gemini.aiProviderStatus === 'ready' ? 'ok' : 'degraded',
      aiProvider: 'google-gemini',
      geminiConfigured: Boolean(env.GEMINI_API_KEY),
      degradedMode: gemini.degradedMode,
      degradedReason: gemini.degradedReason,
    },
    db.connected ? 200 : 503
  );
}
