import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getServerEnv } from './env';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnySupabaseClient = SupabaseClient<any, any, any> | any;

let cachedClient: AnySupabaseClient = null;
let overrideTestClient: AnySupabaseClient = null;

export function setSupabaseClientForTest(client: AnySupabaseClient): void {
  overrideTestClient = client;
}

export function getSupabase(): AnySupabaseClient {
  if (overrideTestClient) {
    return overrideTestClient;
  }

  if (!cachedClient) {
    const env = getServerEnv();
    cachedClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  return cachedClient;
}

export async function verifySupabaseConnection(): Promise<{
  connected: boolean;
  state: 'connected' | 'schema-missing' | 'error';
  detail?: string;
}> {
  try {
    const sb = getSupabase();
    const { error } = await sb.from('campuses').select('id', { head: true, count: 'exact' });
    if (error) {
      if (error.code === 'PGRST205' || error.code === '42P01') {
        return { connected: false, state: 'schema-missing', detail: error.message };
      }
      return { connected: false, state: 'error', detail: error.message };
    }
    return { connected: true, state: 'connected' };
  } catch (err) {
    return {
      connected: false,
      state: 'error',
      detail: err instanceof Error ? err.message : 'Unknown error',
    };
  }
}
