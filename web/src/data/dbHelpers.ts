import type { RealtimeChannel } from '@supabase/supabase-js';
import { requireSupabase } from '../supabase';

export function omitUndefinedRecord(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export function toSnakePayload(obj: Record<string, unknown>): Record<string, unknown> {
  return obj;
}

/** Assina mudanças em uma tabela filtrada por user_id (realtime). */
export function subscribeUserTable<T>(
  table: string,
  userId: string,
  fetchRows: () => Promise<T[]>,
  onChange: (items: T[]) => void,
  order?: { column: string; ascending?: boolean }
): () => void {
  const sb = requireSupabase();
  let cancelled = false;

  const refresh = async () => {
    try {
      const items = await fetchRows();
      if (!cancelled) onChange(items);
    } catch {
      if (!cancelled) onChange([]);
    }
  };

  void refresh();

  const channel: RealtimeChannel = sb
    .channel(`${table}:${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table, filter: `user_id=eq.${userId}` },
      () => void refresh()
    )
    .subscribe();

  return () => {
    cancelled = true;
    void sb.removeChannel(channel);
  };
}

export async function selectUserRows<T>(
  table: string,
  userId: string,
  order?: { column: string; ascending?: boolean }
): Promise<T[]> {
  const sb = requireSupabase();
  let q = sb.from(table).select('*').eq('user_id', userId);
  if (order) {
    q = q.order(order.column, { ascending: order.ascending ?? true });
  }
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as T[];
}
