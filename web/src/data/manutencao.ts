import { requireSupabase } from '../supabase';
import { subscribeUserTable } from './dbHelpers';

export type TipoManutencao = 'PREVENTIVA' | 'CORRETIVA';

export type ManutencaoRecord = {
  id: string;
  equipamentoId: string;
  dataEnvio: string;
  dataRetorno?: string | null;
  tipo: TipoManutencao;
  descricao: string;
  custo?: number | null;
};

type ManutencaoRow = {
  id: string;
  equipamento_id: string;
  data_envio: string;
  data_retorno: string | null;
  tipo: string;
  descricao: string;
  custo: number | null;
};

function mapManutencao(row: ManutencaoRow): ManutencaoRecord {
  return {
    id: row.id,
    equipamentoId: row.equipamento_id ?? '',
    dataEnvio: row.data_envio ?? '',
    dataRetorno: row.data_retorno ?? null,
    tipo: (row.tipo ?? 'PREVENTIVA') as TipoManutencao,
    descricao: row.descricao ?? '',
    custo: row.custo == null ? null : Number(row.custo)
  };
}

export function subscribeManutencoesPorEquipamento(uid: string, equipamentoId: string, onChange: (items: ManutencaoRecord[]) => void) {
  const sb = requireSupabase();
  let cancelled = false;

  const refresh = async () => {
    const { data, error } = await sb
      .from('manutencoes')
      .select('*')
      .eq('user_id', uid)
      .eq('equipamento_id', equipamentoId)
      .order('data_envio', { ascending: false });
    if (!cancelled) {
      if (error) onChange([]);
      else onChange((data as ManutencaoRow[]).map(mapManutencao));
    }
  };

  void refresh();
  const channel = sb
    .channel(`manutencoes:${uid}:${equipamentoId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'manutencoes', filter: `user_id=eq.${uid}` },
      () => void refresh()
    )
    .subscribe();

  return () => {
    cancelled = true;
    void sb.removeChannel(channel);
  };
}

export function subscribeAllManutencoes(uid: string, onChange: (items: ManutencaoRecord[]) => void) {
  return subscribeUserTable(
    'manutencoes',
    uid,
    async () => {
      const sb = requireSupabase();
      const { data, error } = await sb
        .from('manutencoes')
        .select('*')
        .eq('user_id', uid)
        .order('data_envio', { ascending: false })
        .limit(500);
      if (error) throw error;
      return (data as ManutencaoRow[]).map(mapManutencao);
    },
    onChange
  );
}

export async function enviarParaManutencao(
  uid: string,
  equipamentoId: string,
  input: { dataEnvio: string; tipo: TipoManutencao; descricao: string; custo?: number | null; dataRetorno?: string | null }
) {
  const sb = requireSupabase();
  const { data: eq, error: eqErr } = await sb.from('equipamentos').select('id').eq('id', equipamentoId).eq('user_id', uid).maybeSingle();
  if (eqErr) throw eqErr;
  if (!eq) throw new Error('Equipamento não encontrado.');

  const { error } = await sb.from('manutencoes').insert({
    user_id: uid,
    equipamento_id: equipamentoId,
    data_envio: input.dataEnvio,
    tipo: input.tipo,
    descricao: input.descricao.trim(),
    custo: input.custo == null ? null : Number(input.custo),
    data_retorno: input.dataRetorno ?? null
  });
  if (error) throw error;

  await sb.from('equipamentos').update({ status: 'MANUTENCAO', updated_at: new Date().toISOString() }).eq('id', equipamentoId).eq('user_id', uid);
}

async function liberarEquipamentoSeSemManutencaoAberta(uid: string, equipamentoId: string) {
  const sb = requireSupabase();
  const { data, error } = await sb
    .from('manutencoes')
    .select('id, data_retorno')
    .eq('user_id', uid)
    .eq('equipamento_id', equipamentoId);
  if (error) throw error;
  const hasAberta = (data ?? []).some((m) => !(m as { data_retorno: string | null }).data_retorno);
  if (!hasAberta) {
    await sb.from('equipamentos').update({ status: 'DISPONIVEL', updated_at: new Date().toISOString() }).eq('id', equipamentoId).eq('user_id', uid);
  }
}

export async function registrarRetornoManutencao(uid: string, manutencaoId: string, dataRetorno: string) {
  const sb = requireSupabase();
  const { data: m, error: mErr } = await sb.from('manutencoes').select('equipamento_id').eq('id', manutencaoId).eq('user_id', uid).maybeSingle();
  if (mErr) throw mErr;
  if (!m) throw new Error('Registro de manutenção não encontrado.');
  const equipamentoId = (m as { equipamento_id: string }).equipamento_id;
  if (!equipamentoId) throw new Error('Equipamento inválido no registro.');

  const { error } = await sb
    .from('manutencoes')
    .update({ data_retorno: dataRetorno, updated_at: new Date().toISOString() })
    .eq('id', manutencaoId)
    .eq('user_id', uid);
  if (error) throw error;

  await liberarEquipamentoSeSemManutencaoAberta(uid, equipamentoId);
}

export async function excluirRegistroManutencao(uid: string, manutencaoId: string) {
  const sb = requireSupabase();
  const { data: m, error: mErr } = await sb.from('manutencoes').select('equipamento_id').eq('id', manutencaoId).eq('user_id', uid).maybeSingle();
  if (mErr) throw mErr;
  if (!m) throw new Error('Registro de manutenção não encontrado.');
  const equipamentoId = (m as { equipamento_id: string }).equipamento_id;

  const { error } = await sb.from('manutencoes').delete().eq('id', manutencaoId).eq('user_id', uid);
  if (error) throw error;

  await liberarEquipamentoSeSemManutencaoAberta(uid, equipamentoId);
}
