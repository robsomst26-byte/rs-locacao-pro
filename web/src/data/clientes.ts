import { requireSupabase } from '../supabase';
import { omitUndefinedRecord, subscribeUserTable } from './dbHelpers';
import { onlyDigits } from '../util/brasilDoc';

export type Cliente = {
  id: string;
  tipo: 'PF' | 'PJ';
  nomeRazaoSocial: string;
  documento: string;
  telefone: string;
  email?: string | null;
  cep?: string;
  logradouro?: string;
  numero?: string;
  complemento?: string | null;
  bairro?: string;
  cidade?: string;
  uf?: string;
  enderecoCompleto?: string;
};

export type ClienteCreate = Omit<Cliente, 'id'>;

type ClienteRow = {
  id: string;
  user_id: string;
  tipo: string;
  nome_razao_social: string;
  documento: string;
  telefone: string;
  email: string | null;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  endereco_completo: string | null;
};

function mapCliente(row: ClienteRow): Cliente {
  return {
    id: row.id,
    tipo: (row.tipo ?? 'PF') as 'PF' | 'PJ',
    nomeRazaoSocial: row.nome_razao_social ?? '',
    documento: row.documento ?? '',
    telefone: row.telefone ?? '',
    email: row.email ?? null,
    cep: row.cep ?? '',
    logradouro: row.logradouro ?? '',
    numero: row.numero ?? '',
    complemento: row.complemento ?? null,
    bairro: row.bairro ?? '',
    cidade: row.cidade ?? '',
    uf: row.uf ?? '',
    enderecoCompleto: row.endereco_completo ?? ''
  };
}

export function montarEnderecoCompleto(input: Partial<Cliente>): string {
  const cepDigits = input.cep ? onlyDigits(input.cep) : '';
  const cepFmt = cepDigits.length === 8 ? `${cepDigits.slice(0, 5)}-${cepDigits.slice(5)}` : (input.cep ?? '').trim();
  const parts = [
    [input.logradouro, input.numero].filter((x) => x && String(x).trim()).join(', '),
    input.complemento,
    input.bairro,
    [input.cidade, input.uf].filter((x) => x && String(x).trim()).join(' / '),
    cepFmt ? `CEP ${cepFmt}` : ''
  ].filter((p) => p && String(p).trim());
  if (parts.length) return parts.join(' — ');
  return (input.enderecoCompleto ?? '').trim();
}

export function enderecoParaExibicao(c: Cliente): string {
  const m = montarEnderecoCompleto(c);
  if (m) return m;
  return c.enderecoCompleto?.trim() || '—';
}

function toInsertRow(uid: string, input: ClienteCreate) {
  return {
    user_id: uid,
    tipo: input.tipo,
    nome_razao_social: input.nomeRazaoSocial,
    documento: input.documento,
    telefone: input.telefone,
    email: input.email ?? null,
    cep: input.cep ?? '',
    logradouro: input.logradouro ?? '',
    numero: input.numero ?? '',
    complemento: input.complemento ?? null,
    bairro: input.bairro ?? '',
    cidade: input.cidade ?? '',
    uf: input.uf ?? '',
    endereco_completo: montarEnderecoCompleto(input)
  };
}

export function subscribeClientes(uid: string, onChange: (items: Cliente[]) => void) {
  return subscribeUserTable(
    'clientes',
    uid,
    async () => {
      const sb = requireSupabase();
      const { data, error } = await sb
        .from('clientes')
        .select('*')
        .eq('user_id', uid)
        .order('nome_razao_social', { ascending: true });
      if (error) throw error;
      return (data as ClienteRow[]).map(mapCliente);
    },
    onChange
  );
}

export async function createCliente(uid: string, input: ClienteCreate) {
  const sb = requireSupabase();
  const { error } = await sb.from('clientes').insert(toInsertRow(uid, input));
  if (error) throw error;
}

export async function updateCliente(uid: string, id: string, patch: Partial<ClienteCreate>) {
  const sb = requireSupabase();
  const cur = await getCliente(uid, id);
  const merged = { ...cur, ...patch } as Partial<Cliente>;
  const payload = omitUndefinedRecord({
    tipo: patch.tipo,
    nome_razao_social: patch.nomeRazaoSocial,
    documento: patch.documento,
    telefone: patch.telefone,
    email: patch.email,
    cep: patch.cep,
    logradouro: patch.logradouro,
    numero: patch.numero,
    complemento: patch.complemento,
    bairro: patch.bairro,
    cidade: patch.cidade,
    uf: patch.uf,
    endereco_completo: montarEnderecoCompleto(merged),
    updated_at: new Date().toISOString()
  } as Record<string, unknown>);
  const { error } = await sb.from('clientes').update(payload).eq('id', id).eq('user_id', uid);
  if (error) throw error;
}

export async function removeCliente(uid: string, id: string) {
  const sb = requireSupabase();
  const { error } = await sb.from('clientes').delete().eq('id', id).eq('user_id', uid);
  if (error) throw error;
}

export async function getCliente(uid: string, id: string): Promise<Cliente | null> {
  const sb = requireSupabase();
  const { data, error } = await sb.from('clientes').select('*').eq('id', id).eq('user_id', uid).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return mapCliente(data as ClienteRow);
}
