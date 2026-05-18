import { requireSupabase } from '../supabase';
import { subscribeUserTable } from './dbHelpers';
import type { Contrato, StatusPagamento } from './locacao';

export type Investimento = {
  id: string;
  descricao: string;
  dataRegistro: string;
  competencia?: string | null;
  recorrente: boolean;
  mesesRecorrencia?: number | null;
  valor: number;
  categoria?: string | null;
  observacoes?: string | null;
};

export type CustoMensal = {
  id: string;
  descricao: string;
  competencia: string;
  recorrente: boolean;
  mesesRecorrencia?: number | null;
  valorMensal: number;
  observacoes?: string | null;
};

type InvestimentoRow = {
  id: string;
  descricao: string;
  data_registro: string;
  competencia: string | null;
  recorrente: boolean;
  meses_recorrencia: number | null;
  valor: number;
  categoria: string | null;
  observacoes: string | null;
};

type CustoRow = {
  id: string;
  descricao: string;
  competencia: string;
  recorrente: boolean;
  meses_recorrencia: number | null;
  valor_mensal: number;
  observacoes: string | null;
};

function mapInvestimento(row: InvestimentoRow): Investimento {
  return {
    id: row.id,
    descricao: row.descricao ?? '',
    dataRegistro: row.data_registro ?? '',
    competencia: row.competencia ?? null,
    recorrente: Boolean(row.recorrente ?? false),
    mesesRecorrencia: row.meses_recorrencia ?? null,
    valor: Number(row.valor ?? 0),
    categoria: row.categoria ?? null,
    observacoes: row.observacoes ?? null
  };
}

function mapCusto(row: CustoRow): CustoMensal {
  return {
    id: row.id,
    descricao: row.descricao ?? '',
    competencia: row.competencia ?? '',
    recorrente: Boolean(row.recorrente ?? false),
    mesesRecorrencia: row.meses_recorrencia ?? null,
    valorMensal: Number(row.valor_mensal ?? 0),
    observacoes: row.observacoes ?? null
  };
}

export function subscribeInvestimentos(uid: string, onChange: (items: Investimento[]) => void) {
  return subscribeUserTable(
    'investimentos',
    uid,
    async () => {
      const sb = requireSupabase();
      const { data, error } = await sb
        .from('investimentos')
        .select('*')
        .eq('user_id', uid)
        .order('data_registro', { ascending: false });
      if (error) throw error;
      return (data as InvestimentoRow[]).map(mapInvestimento);
    },
    onChange
  );
}

export function subscribeCustosMensais(uid: string, onChange: (items: CustoMensal[]) => void) {
  return subscribeUserTable(
    'custos_mensais',
    uid,
    async () => {
      const sb = requireSupabase();
      const { data, error } = await sb
        .from('custos_mensais')
        .select('*')
        .eq('user_id', uid)
        .order('competencia', { ascending: false });
      if (error) throw error;
      return (data as CustoRow[]).map(mapCusto);
    },
    onChange
  );
}

export async function sumManutencaoPeriodo(uid: string, ini: string, fim: string) {
  const sb = requireSupabase();
  const { data, error } = await sb
    .from('manutencoes')
    .select('custo')
    .eq('user_id', uid)
    .gte('data_envio', ini)
    .lte('data_envio', fim);
  if (error) throw error;
  return (data ?? []).reduce((acc, row) => acc + Number((row as { custo: number | null }).custo ?? 0), 0);
}

export function filterContratosPeriodo(contratos: Contrato[], ini: string, fim: string, status?: StatusPagamento | null) {
  return contratos.filter((c) => {
    if (c.tipo !== 'CONTRATO') return false;
    const di = c.dataInicio;
    if (!di) return false;
    const ok = di >= ini && di <= fim;
    if (!ok) return false;
    if (!status) return true;
    return c.statusPagamento === status;
  });
}

export function filterOrcamentosPeriodo(contratos: Contrato[], ini: string, fim: string) {
  return contratos.filter((c) => {
    if (c.tipo !== 'ORCAMENTO') return false;
    const di = c.dataInicio;
    return di ? di >= ini && di <= fim : false;
  });
}

export async function createInvestimento(uid: string, input: Omit<Investimento, 'id'>) {
  const sb = requireSupabase();
  const { error } = await sb.from('investimentos').insert({
    user_id: uid,
    descricao: input.descricao,
    data_registro: input.dataRegistro,
    competencia: input.competencia ?? null,
    recorrente: input.recorrente,
    meses_recorrencia: input.mesesRecorrencia ?? null,
    valor: input.valor,
    categoria: input.categoria ?? null,
    observacoes: input.observacoes ?? null
  });
  if (error) throw error;
}

export async function deleteInvestimento(uid: string, id: string) {
  const sb = requireSupabase();
  const { error } = await sb.from('investimentos').delete().eq('id', id).eq('user_id', uid);
  if (error) throw error;
}

export async function createCustoMensal(uid: string, input: Omit<CustoMensal, 'id'>) {
  const sb = requireSupabase();
  const { error } = await sb.from('custos_mensais').insert({
    user_id: uid,
    descricao: input.descricao,
    competencia: input.competencia,
    recorrente: input.recorrente,
    meses_recorrencia: input.mesesRecorrencia ?? null,
    valor_mensal: input.valorMensal,
    observacoes: input.observacoes ?? null
  });
  if (error) throw error;
}

export async function deleteCustoMensal(uid: string, id: string) {
  const sb = requireSupabase();
  const { error } = await sb.from('custos_mensais').delete().eq('id', id).eq('user_id', uid);
  if (error) throw error;
}
