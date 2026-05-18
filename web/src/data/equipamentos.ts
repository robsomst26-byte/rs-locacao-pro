import { requireSupabase } from '../supabase';
import { subscribeUserTable } from './dbHelpers';
import { STORAGE_BUCKET, userUploadPath } from './storagePaths';

export type EquipamentoStatus = 'DISPONIVEL' | 'LOCADO' | 'MANUTENCAO';

export type Equipamento = {
  id: string;
  nome: string;
  status: EquipamentoStatus;
  valorCompra: number;
  vidaUtilMeses: number;
  quantidadeEstoque: number;
  quantidadeDisponivel: number;
  precoDiaria?: number | null;
  precoSemana?: number | null;
  precoQuinzena?: number | null;
  precoMensal?: number | null;
  dataAquisicao: string;
  fotoUrl?: string | null;
  fotoStoragePath?: string | null;
};

export type EquipamentoCreate = Omit<Equipamento, 'id' | 'quantidadeDisponivel'>;

type EquipamentoRow = {
  id: string;
  nome: string;
  status: string;
  valor_compra: number;
  vida_util_meses: number;
  quantidade_estoque: number;
  quantidade_disponivel: number;
  preco_diaria: number | null;
  preco_semana: number | null;
  preco_quinzena: number | null;
  preco_mensal: number | null;
  data_aquisicao: string;
  foto_url: string | null;
  foto_storage_path: string | null;
};

function mapEquipamento(row: EquipamentoRow): Equipamento {
  return {
    id: row.id,
    nome: row.nome ?? '',
    status: (row.status ?? 'DISPONIVEL') as EquipamentoStatus,
    valorCompra: Number(row.valor_compra ?? 0),
    vidaUtilMeses: Number(row.vida_util_meses ?? 1),
    quantidadeEstoque: Number(row.quantidade_estoque ?? 1),
    quantidadeDisponivel: Number(row.quantidade_disponivel ?? row.quantidade_estoque ?? 1),
    precoDiaria: row.preco_diaria ?? null,
    precoSemana: row.preco_semana ?? null,
    precoQuinzena: row.preco_quinzena ?? null,
    precoMensal: row.preco_mensal ?? null,
    dataAquisicao: row.data_aquisicao ?? '',
    fotoUrl: row.foto_url ?? null,
    fotoStoragePath: row.foto_storage_path ?? null
  };
}

function toInsertRow(uid: string, input: EquipamentoCreate, quantidadeEstoque: number) {
  return {
    user_id: uid,
    nome: input.nome,
    status: input.status,
    valor_compra: input.valorCompra,
    vida_util_meses: input.vidaUtilMeses,
    quantidade_estoque: quantidadeEstoque,
    quantidade_disponivel: quantidadeEstoque,
    preco_diaria: input.precoDiaria ?? null,
    preco_semana: input.precoSemana ?? null,
    preco_quinzena: input.precoQuinzena ?? null,
    preco_mensal: input.precoMensal ?? null,
    data_aquisicao: input.dataAquisicao,
    foto_url: input.fotoUrl ?? null,
    foto_storage_path: input.fotoStoragePath ?? null
  };
}

export function subscribeEquipamentos(uid: string, onChange: (items: Equipamento[]) => void) {
  return subscribeUserTable(
    'equipamentos',
    uid,
    async () => {
      const sb = requireSupabase();
      const { data, error } = await sb.from('equipamentos').select('*').eq('user_id', uid).order('nome', { ascending: true });
      if (error) throw error;
      return (data as EquipamentoRow[]).map(mapEquipamento);
    },
    onChange
  );
}

async function uploadEquipamentoFoto(uid: string, equipamentoId: string, foto: File) {
  const sb = requireSupabase();
  const safeName = (foto.name || 'foto').replace(/[^\w.\-]+/g, '_');
  const path = userUploadPath(uid, 'equipamentos', equipamentoId, `${Date.now()}_${safeName}`);
  const { error } = await sb.storage.from(STORAGE_BUCKET).upload(path, foto, {
    contentType: foto.type || 'application/octet-stream',
    upsert: true
  });
  if (error) throw error;
  const { data } = sb.storage.from(STORAGE_BUCKET).getPublicUrl(path);
  return { fotoUrl: data.publicUrl, fotoStoragePath: path };
}

export async function createEquipamento(uid: string, input: EquipamentoCreate, foto?: File | null) {
  const sb = requireSupabase();
  const quantidadeEstoque = input.quantidadeEstoque && input.quantidadeEstoque > 0 ? input.quantidadeEstoque : 1;
  const { data, error } = await sb.from('equipamentos').insert(toInsertRow(uid, input, quantidadeEstoque)).select('id').single();
  if (error) throw error;

  if (foto && data?.id) {
    const { fotoUrl, fotoStoragePath } = await uploadEquipamentoFoto(uid, data.id, foto);
    await sb
      .from('equipamentos')
      .update({ foto_url: fotoUrl, foto_storage_path: fotoStoragePath, updated_at: new Date().toISOString() })
      .eq('id', data.id)
      .eq('user_id', uid);
  }
}

export async function updateEquipamento(uid: string, id: string, patch: Partial<Equipamento>, foto?: File | null) {
  const sb = requireSupabase();
  const { data: cur, error: curErr } = await sb.from('equipamentos').select('*').eq('id', id).eq('user_id', uid).single();
  if (curErr) throw curErr;
  if (!cur) throw new Error('Equipamento não encontrado.');
  const row = cur as EquipamentoRow;

  const estAtual = Number(row.quantidade_estoque ?? 1);
  const dispAtual = Number(row.quantidade_disponivel ?? estAtual);

  const toWrite: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.nome !== undefined) toWrite.nome = patch.nome;
  if (patch.status !== undefined) toWrite.status = patch.status;
  if (patch.valorCompra !== undefined) toWrite.valor_compra = patch.valorCompra;
  if (patch.vidaUtilMeses !== undefined) toWrite.vida_util_meses = patch.vidaUtilMeses;
  if (patch.precoDiaria !== undefined) toWrite.preco_diaria = patch.precoDiaria;
  if (patch.precoSemana !== undefined) toWrite.preco_semana = patch.precoSemana;
  if (patch.precoQuinzena !== undefined) toWrite.preco_quinzena = patch.precoQuinzena;
  if (patch.precoMensal !== undefined) toWrite.preco_mensal = patch.precoMensal;
  if (patch.dataAquisicao !== undefined) toWrite.data_aquisicao = patch.dataAquisicao;

  if (typeof patch.quantidadeEstoque === 'number' || typeof patch.quantidadeDisponivel === 'number') {
    const novoEstoque = typeof patch.quantidadeEstoque === 'number' ? Math.max(1, patch.quantidadeEstoque) : estAtual;
    const novoDispRaw = typeof patch.quantidadeDisponivel === 'number' ? Math.max(0, patch.quantidadeDisponivel) : dispAtual;
    toWrite.quantidade_estoque = novoEstoque;
    toWrite.quantidade_disponivel = Math.min(novoEstoque, novoDispRaw);
  }

  const { error } = await sb.from('equipamentos').update(toWrite).eq('id', id).eq('user_id', uid);
  if (error) throw error;

  if (foto) {
    const { fotoUrl, fotoStoragePath } = await uploadEquipamentoFoto(uid, id, foto);
    await sb
      .from('equipamentos')
      .update({ foto_url: fotoUrl, foto_storage_path: fotoStoragePath, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', uid);
  }
}

export async function removeEquipamento(uid: string, item: Pick<Equipamento, 'id' | 'fotoStoragePath'>) {
  const sb = requireSupabase();
  const { error } = await sb.from('equipamentos').delete().eq('id', item.id).eq('user_id', uid);
  if (error) throw error;
  if (item.fotoStoragePath) {
    try {
      await sb.storage.from(STORAGE_BUCKET).remove([item.fotoStoragePath]);
    } catch {
      /* best effort */
    }
  }
}
