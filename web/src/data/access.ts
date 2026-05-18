import { requireSupabase } from '../supabase';

export async function upsertAccessPing(uid: string) {
  const sb = requireSupabase();
  const { error } = await sb.from('user_meta').upsert(
    {
      user_id: uid,
      access_ping_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    },
    { onConflict: 'user_id' }
  );
  if (error) throw error;
}
