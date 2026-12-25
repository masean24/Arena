import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;

function readEnv(): { url: string; anonKey: string } {
  const url = typeof process !== 'undefined' ? (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '') : '';
  const anonKey = typeof process !== 'undefined' ? (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '') : '';
  return { url: url.trim(), anonKey: anonKey.trim() };
}

export function isSupabaseConfigured(): boolean {
  const { url, anonKey } = readEnv();
  return Boolean(url && anonKey && /^https?:\/\//i.test(url));
}

export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (cachedClient) return cachedClient;
  const { url, anonKey } = readEnv();
  if (!url || !anonKey || !/^https?:\/\//i.test(url)) {
    return null;
  }
  cachedClient = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return cachedClient;
}
