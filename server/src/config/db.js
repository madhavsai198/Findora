import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';
import { logger } from './logger.js';

let supabaseClient = null;

export function getSupabase() {
  if (!supabaseClient) {
    supabaseClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return supabaseClient;
}

export function setSupabaseClientForTest(client) {
  supabaseClient = client;
}

export async function verifySupabaseConnection() {
  const sb = getSupabase();
  const { error } = await sb.from('users').select('id').limit(1);

  if (error) {
    logger.warn('Supabase health probe returned an error', {
      code: error.code,
      message: error.message,
    });
    return {
      connected: false,
      state: error.code === 'PGRST205' ? 'schema_not_initialized' : 'error',
      detail: error.message,
    };
  }

  return { connected: true, state: 'connected' };
}
