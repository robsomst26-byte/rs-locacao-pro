import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

function missingSupabaseVars() {
  const missing: string[] = [];
  if (!supabaseUrl) missing.push('VITE_SUPABASE_URL');
  if (!supabaseAnonKey) missing.push('VITE_SUPABASE_ANON_KEY');
  return missing;
}

const missing = missingSupabaseVars();

export const supabaseInitError: string | null =
  missing.length > 0 ? `Faltam variáveis de ambiente: ${missing.join(', ')}` : null;

export const supabase: SupabaseClient | null =
  supabaseInitError || !supabaseUrl || !supabaseAnonKey
    ? null
    : createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      });

export function requireSupabase(): SupabaseClient {
  if (!supabase) throw new Error(supabaseInitError ?? 'Supabase não inicializado.');
  return supabase;
}
