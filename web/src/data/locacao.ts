import { requireSupabase } from '../supabase';
import { subscribeUserTable } from './dbHelpers';
import { defaultModeloContrato, defaultModeloOrcamento, getAppConfig } from './config';

export type PeriodoLocacao = 'DIARIA' | 'SEMANA' | 'QUINZENA' | 'MENSAL';
export type StatusPagamento = 'A_RECEBER' | 'FATURADO' | 'ATRASADO';

export type LinhaEquipamento = {
  equipamentoId: string;
  nome: string;
  qtd: number;
  precoDiaria?: number | null;
  precoSemana?: number | null;
  precoQuinzena?: number | null;
  precoMensal?: number | null;
};

export type UnidadeRenovacao = 'DIARIA' | 'SEMANA' | 'QUINZENA' | 'MENSAL';

export type UltimaRenovacaoDoc = {
  em: string;
  unidadeRenovacao: UnidadeRenovacao;
  quantidade: number;
  dataFimAnterior: string;
  novaDataFim: string;
  valorLocacaoAnterior: number;
  valorLocacaoNovo: number;
  adicionalTotal: number;
  linhas: Array<{
    nome: string;
    equipamentoId: string;
    anterior: number;
    adicional: number;
    novo: number;
  }>;
};

export type Contrato = {
  id: string;
  tipo: 'CONTRATO' | 'ORCAMENTO';
  clienteId?: string | null;
  clienteNome?: string | null;
  clienteDocumento?: string | null;
  dataInicio: string;
  dataFim: string;
  periodoLocacao: PeriodoLocacao;
  valorTotal: number;
  statusPagamento?: StatusPagamento;
  encerrado?: boolean;
  dataEncerramento?: string | null;
  textoContrato?: string | null;
  textoOrcamento?: string | null;
  valorPago?: number | null;
  dataPagamento?: string | null;
  formaPagamento?: string | null;
  observacoesPagamento?: string | null;
  linhas: LinhaEquipamento[];
  criadoEm?: string | null;
  numeroSequencial?: number | null;
  codigoDocumento?: string | null;
  valorLocacao?: number | null;
  taxaEntrega?: number | null;
  entregaObservacao?: string | null;
  entregaFotoUrl?: string | null;
  entregaAssinaturaDataUrl?: string | null;
  ultimaRenovacao?: UltimaRenovacaoDoc | null;
  dataVencimentoPagamento?: string | null;
};

type ContratoRow = {
  id: string;
  tipo: string;
  cliente_id: string | null;
  cliente_nome: string | null;
  cliente_documento: string | null;
  data_inicio: string;
  data_fim: string;
  periodo_locacao: string;
  valor_total: number;
  status_pagamento: string | null;
  encerrado: boolean;
  data_encerramento: string | null;
  texto_contrato: string | null;
  texto_orcamento: string | null;
  valor_pago: number | null;
  data_pagamento: string | null;
  forma_pagamento: string | null;
  observacoes_pagamento: string | null;
  linhas: LinhaEquipamento[] | null;
  criado_em: string | null;
  numero_sequencial: number | null;
  codigo_documento: string | null;
  valor_locacao: number | null;
  taxa_entrega: number | null;
  entrega_observacao: string | null;
  entrega_foto_url: string | null;
  entrega_assinatura_data_url: string | null;
  ultima_renovacao: UltimaRenovacaoDoc | null;
  data_vencimento_pagamento: string | null;
};

export function mapContrato(row: ContratoRow): Contrato {
  return {
    id: row.id,
    tipo: (row.tipo ?? 'CONTRATO') as 'CONTRATO' | 'ORCAMENTO',
    clienteId: row.cliente_id ?? null,
    clienteNome: row.cliente_nome ?? null,
    clienteDocumento: row.cliente_documento ?? null,
    dataInicio: row.data_inicio ?? '',
    dataFim: row.data_fim ?? '',
    periodoLocacao: (row.periodo_locacao ?? 'DIARIA') as PeriodoLocacao,
    valorTotal: Number(row.valor_total ?? 0),
    statusPagamento: (row.status_pagamento ?? 'A_RECEBER') as StatusPagamento,
    encerrado: Boolean(row.encerrado ?? false),
    dataEncerramento: row.data_encerramento ?? null,
    textoContrato: row.texto_contrato ?? null,
    textoOrcamento: row.texto_orcamento ?? null,
    valorPago: row.valor_pago == null ? null : Number(row.valor_pago),
    dataPagamento: row.data_pagamento ?? null,
    formaPagamento: row.forma_pagamento ?? null,
    observacoesPagamento: row.observacoes_pagamento ?? null,
    linhas: Array.isArray(row.linhas) ? row.linhas : [],
    criadoEm: row.criado_em ?? null,
    numeroSequencial: row.numero_sequencial == null ? null : Number(row.numero_sequencial),
    codigoDocumento: row.codigo_documento ?? null,
    valorLocacao: row.valor_locacao == null ? null : Number(row.valor_locacao),
    taxaEntrega: row.taxa_entrega == null ? null : Number(row.taxa_entrega),
    entregaObservacao: row.entrega_observacao ?? null,
    entregaFotoUrl: row.entrega_foto_url ?? null,
    entregaAssinaturaDataUrl: row.entrega_assinatura_data_url ?? null,
    ultimaRenovacao: row.ultima_renovacao ?? null,
    dataVencimentoPagamento: row.data_vencimento_pagamento ?? null
  };
}

async function fetchContratos(uid: string, limit = 200): Promise<Contrato[]> {
  const sb = requireSupabase();
  const { data, error } = await sb
    .from('contratos')
    .select('*')
    .eq('user_id', uid)
    .order('criado_em', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data as ContratoRow[]).map(mapContrato);
}

export function subscribeContratos(uid: string, busca: string, onChange: (items: Contrato[]) => void) {
  const s = busca.trim().toLowerCase();
  return subscribeUserTable(
    'contratos',
    uid,
    () => fetchContratos(uid, 100),
    (items) => {
      const filtered =
        s.length === 0
          ? items
          : items.filter((c) => {
              const a =
                `${c.clienteNome ?? ''} ${c.clienteDocumento ?? ''} ${c.codigoDocumento ?? ''} ${c.dataVencimentoPagamento ?? ''}`.toLowerCase();
              return a.includes(s);
            });
      onChange(filtered);
    }
  );
}

export function subscribeContratosCollection(uid: string, onChange: (items: Contrato[]) => void) {
  return subscribeUserTable('contratos', uid, () => fetchContratos(uid, 200), onChange);
}

export async function listClientes(uid: string) {
  const sb = requireSupabase();
  const { data, error } = await sb
    .from('clientes')
    .select('id, nome_razao_social, documento')
    .eq('user_id', uid)
    .order('nome_razao_social', { ascending: true });
  if (error) throw error;
  return (data ?? []).map((d) => ({
    id: (d as { id: string }).id,
    nome: (d as { nome_razao_social: string }).nome_razao_social ?? '—',
    documento: (d as { documento: string }).documento ?? '—'
  }));
}

export async function listEquipamentosDisponiveis(uid: string) {
  const sb = requireSupabase();
  const { data, error } = await sb.from('equipamentos').select('*').eq('user_id', uid).neq('status', 'MANUTENCAO');
  if (error) throw error;
  return (data ?? [])
    .map((x) => {
      const row = x as {
        id: string;
        nome: string;
        quantidade_disponivel: number;
        quantidade_estoque: number;
        preco_diaria: number | null;
        preco_semana: number | null;
        preco_quinzena: number | null;
        preco_mensal: number | null;
      };
      const disp = Number(row.quantidade_disponivel ?? row.quantidade_estoque ?? 0);
      return {
        id: row.id,
        nome: row.nome ?? '',
        quantidadeDisponivel: disp,
        precoDiaria: row.preco_diaria ?? null,
        precoSemana: row.preco_semana ?? null,
        precoQuinzena: row.preco_quinzena ?? null,
        precoMensal: row.preco_mensal ?? null
      };
    })
    .filter((e) => e.quantidadeDisponivel > 0)
    .sort((a, b) => a.nome.localeCompare(b.nome));
}

export async function listEquipamentosParaModalLocacao(uid: string, incluirIds: string[] = []) {
  const base = await listEquipamentosDisponiveis(uid);
  const map = new Map(base.map((e) => [e.id, e]));
  const sb = requireSupabase();
  for (const id of incluirIds) {
    if (!id || map.has(id)) continue;
    const { data } = await sb.from('equipamentos').select('*').eq('id', id).eq('user_id', uid).maybeSingle();
    if (!data) continue;
    const x = data as {
      id: string;
      nome: string;
      quantidade_disponivel: number;
      quantidade_estoque: number;
      preco_diaria: number | null;
      preco_semana: number | null;
      preco_quinzena: number | null;
      preco_mensal: number | null;
    };
    const disp = Number(x.quantidade_disponivel ?? x.quantidade_estoque ?? 0);
    map.set(x.id, {
      id: x.id,
      nome: x.nome ?? '',
      quantidadeDisponivel: disp,
      precoDiaria: x.preco_diaria ?? null,
      precoSemana: x.preco_semana ?? null,
      precoQuinzena: x.preco_quinzena ?? null,
      precoMensal: x.preco_mensal ?? null
    });
  }
  return Array.from(map.values()).sort((a, b) => a.nome.localeCompare(b.nome));
}

export async function getContrato(uid: string, id: string): Promise<Contrato | null> {
  const sb = requireSupabase();
  const { data, error } = await sb.from('contratos').select('*').eq('id', id).eq('user_id', uid).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return mapContrato(data as ContratoRow);
}

export async function sincronizarContratosAtrasados(uid: string): Promise<number> {
  const hoje = new Date().toISOString().slice(0, 10);
  const sb = requireSupabase();
  const { data, error } = await sb
    .from('contratos')
    .select('id, encerrado, status_pagamento, data_vencimento_pagamento, tipo')
    .eq('user_id', uid)
    .eq('tipo', 'CONTRATO')
    .limit(400);
  if (error) throw error;
  let n = 0;
  for (const d of data ?? []) {
    const row = d as {
      id: string;
      encerrado: boolean;
      status_pagamento: string;
      data_vencimento_pagamento: string | null;
    };
    if (row.encerrado) continue;
    if (row.status_pagamento !== 'A_RECEBER') continue;
    const ven = String(row.data_vencimento_pagamento ?? '').trim();
    if (!ven || ven >= hoje) continue;
    await sb
      .from('contratos')
      .update({ status_pagamento: 'ATRASADO', updated_at: new Date().toISOString() })
      .eq('id', row.id)
      .eq('user_id', uid);
    await sincronizarTextoContratoPdf(uid, row.id);
    n++;
  }
  return n;
}

export async function sincronizarTextoContratoPdf(uid: string, contratoId: string) {
  const c = await getContrato(uid, contratoId);
  if (!c || c.tipo !== 'CONTRATO') return;
  const cfg = await getAppConfig(uid);
  const modelo = cfg.modeloContrato?.trim() ? cfg.modeloContrato : defaultModeloContrato;
  const sb = requireSupabase();
  await sb
    .from('contratos')
    .update({ texto_contrato: renderTextoContrato(modelo, c), updated_at: new Date().toISOString() })
    .eq('id', contratoId)
    .eq('user_id', uid);
}

export async function updateContratoCampos(
  uid: string,
  contratoId: string,
  patch: Partial<
    Pick<
      Contrato,
      | 'textoContrato'
      | 'textoOrcamento'
      | 'formaPagamento'
      | 'observacoesPagamento'
      | 'entregaObservacao'
      | 'entregaFotoUrl'
      | 'entregaAssinaturaDataUrl'
      | 'valorLocacao'
      | 'valorTotal'
      | 'taxaEntrega'
      | 'statusPagamento'
      | 'dataVencimentoPagamento'
      | 'valorPago'
      | 'dataPagamento'
      | 'encerrado'
      | 'dataEncerramento'
    >
  >
) {
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.textoContrato !== undefined) row.texto_contrato = patch.textoContrato;
  if (patch.textoOrcamento !== undefined) row.texto_orcamento = patch.textoOrcamento;
  if (patch.formaPagamento !== undefined) row.forma_pagamento = patch.formaPagamento;
  if (patch.observacoesPagamento !== undefined) row.observacoes_pagamento = patch.observacoesPagamento;
  if (patch.entregaObservacao !== undefined) row.entrega_observacao = patch.entregaObservacao;
  if (patch.entregaFotoUrl !== undefined) row.entrega_foto_url = patch.entregaFotoUrl;
  if (patch.entregaAssinaturaDataUrl !== undefined) row.entrega_assinatura_data_url = patch.entregaAssinaturaDataUrl;
  if (patch.valorLocacao !== undefined) row.valor_locacao = patch.valorLocacao;
  if (patch.valorTotal !== undefined) row.valor_total = patch.valorTotal;
  if (patch.taxaEntrega !== undefined) row.taxa_entrega = patch.taxaEntrega;
  if (patch.statusPagamento !== undefined) row.status_pagamento = patch.statusPagamento;
  if (patch.dataVencimentoPagamento !== undefined) row.data_vencimento_pagamento = patch.dataVencimentoPagamento;
  if (patch.valorPago !== undefined) row.valor_pago = patch.valorPago;
  if (patch.dataPagamento !== undefined) row.data_pagamento = patch.dataPagamento;
  if (patch.encerrado !== undefined) row.encerrado = patch.encerrado;
  if (patch.dataEncerramento !== undefined) row.data_encerramento = patch.dataEncerramento;

  const sb = requireSupabase();
  const { error } = await sb.from('contratos').update(row).eq('id', contratoId).eq('user_id', uid);
  if (error) throw error;
}

export async function registrarPagamentoCompleto(
  uid: string,
  contratoId: string,
  input: {
    valorPago?: number | null;
    dataPagamento?: string | null;
    statusPagamento?: StatusPagamento;
    formaPagamento?: string | null;
    observacoesPagamento?: string | null;
  }
) {
  const sb = requireSupabase();
  const { error } = await sb.rpc('registrar_pagamento_contrato_rpc', {
    p_user_id: uid,
    p_contrato_id: contratoId,
    p_valor_pago: input.valorPago ?? null,
    p_data_pagamento: input.dataPagamento ?? null,
    p_status_pagamento: input.statusPagamento ?? 'A_RECEBER',
    p_forma_pagamento: input.formaPagamento ?? null,
    p_observacoes_pagamento: input.observacoesPagamento ?? null
  });
  if (error) throw error;
  await sincronizarTextoContratoPdf(uid, contratoId);
}

export async function registrarPagamentoContrato(uid: string, contratoId: string, valorPago?: number | null) {
  await registrarPagamentoCompleto(uid, contratoId, {
    valorPago,
    statusPagamento: 'FATURADO'
  });
}

export async function renovarContratoLocacao(
  uid: string,
  contratoId: string,
  opts: { unidade: UnidadeRenovacao; quantidade: number }
) {
  const q = Math.max(1, Math.floor(Number(opts.quantidade) || 1));
  const atual = await getContrato(uid, contratoId);
  if (!atual || atual.tipo !== 'CONTRATO') throw new Error('Contrato não encontrado.');
  if (atual.encerrado) throw new Error('Contrato encerrado não pode ser renovado.');
  const base = atual.dataFim;
  let novaDataFim: string;
  switch (opts.unidade) {
    case 'DIARIA':
      novaDataFim = addDiasDataIso(base, q);
      break;
    case 'SEMANA':
      novaDataFim = addDiasDataIso(base, q * 7);
      break;
    case 'QUINZENA':
      novaDataFim = addDiasDataIso(base, q * 15);
      break;
    case 'MENSAL':
      novaDataFim = addMesesDataIso(base, q);
      break;
    default:
      novaDataFim = addDiasDataIso(base, q);
  }

  const va = calcularValorLocacaoLinhas(atual.linhas, atual.periodoLocacao, atual.dataInicio, base);
  const adicionalLocacao = calcularAdicionalRenovacaoTotal(atual.linhas, opts.unidade, q);
  const vl = Math.round((va + adicionalLocacao) * 100) / 100;
  const taxa = Number(atual.taxaEntrega ?? 0);
  const valorTotalContrato = Math.round((vl + taxa) * 100) / 100;
  const linhasDet = montarDetalheRenovacaoLinhas(atual, base, opts.unidade, q);
  const em = new Date().toISOString().slice(0, 10);
  const ultimaRenovacao: UltimaRenovacaoDoc = {
    em,
    unidadeRenovacao: opts.unidade,
    quantidade: q,
    dataFimAnterior: base,
    novaDataFim,
    valorLocacaoAnterior: va,
    valorLocacaoNovo: vl,
    adicionalTotal: adicionalLocacao,
    linhas: linhasDet
  };

  const cfg = await getAppConfig(uid);
  const modeloContrato =
    cfg.modeloContrato && cfg.modeloContrato.trim().length > 0 ? cfg.modeloContrato : defaultModeloContrato;

  const draft: Contrato = {
    ...atual,
    dataFim: novaDataFim,
    valorLocacao: vl,
    taxaEntrega: taxa,
    valorTotal: valorTotalContrato,
    ultimaRenovacao
  };

  const sb = requireSupabase();
  const { error } = await sb
    .from('contratos')
    .update({
      data_fim: novaDataFim,
      valor_locacao: vl,
      taxa_entrega: taxa,
      valor_total: valorTotalContrato,
      texto_contrato: renderTextoContrato(modeloContrato, draft),
      ultima_renovacao: ultimaRenovacao,
      status_pagamento: 'A_RECEBER',
      valor_pago: null,
      data_pagamento: null,
      updated_at: new Date().toISOString()
    })
    .eq('id', contratoId)
    .eq('user_id', uid);
  if (error) throw error;
}

function renderPlaceholders(base: string, vars: Record<string, string>) {
  let out = base ?? '';
  for (const [k, v] of Object.entries(vars)) {
    out = out.split(`\${${k}}`).join(v ?? '');
  }
  return out;
}

export function renderTextoOrcamento(base: string, o: Contrato) {
  const clienteNome = o.clienteNome ?? '—';
  const doc = o.clienteDocumento ?? '—';
  const di = o.dataInicio ?? '';
  const df = o.dataFim ?? '';
  const vt = String(o.valorTotal ?? 0);
  const per = o.periodoLocacao ?? '';
  const codigo = codigoDocumentoPublico(o);
  return renderPlaceholders(base, {
    CLIENTE: clienteNome,
    DOCUMENTO: doc,
    DATA_INICIO: di,
    DATA_FIM: df,
    VALOR_TOTAL: vt,
    PERIODO: per,
    ORCAMENTO_ID: codigo,
    CODIGO_DOCUMENTO: codigo
  });
}

export function renderTextoContrato(base: string, c: Contrato) {
  const clienteNome = c.clienteNome ?? '—';
  const doc = c.clienteDocumento ?? '—';
  const di = c.dataInicio ?? '';
  const df = c.dataFim ?? '';
  const taxa = Number(c.taxaEntrega ?? 0);
  const total = Number(c.valorTotal ?? 0);
  const vloc =
    c.valorLocacao != null ? Number(c.valorLocacao) : Math.max(0, Number.isFinite(total) ? total - taxa : 0);
  const vt = String(total);
  const vl = String(vloc);
  const tx = String(taxa);
  const per = c.periodoLocacao ?? '';
  const codigo = codigoDocumentoPublico(c);
  const vp = c.valorPago != null ? String(c.valorPago) : '';
  const dp = c.dataPagamento ?? '';
  const fp = c.formaPagamento ?? '';
  const obs = c.observacoesPagamento ?? '';
  const ren = textoPlaceholderRenovacao(c.ultimaRenovacao ?? null);
  const dv = (c.dataVencimentoPagamento ?? '').trim();
  return renderPlaceholders(base, {
    CLIENTE: clienteNome,
    DOCUMENTO: doc,
    DATA_INICIO: di,
    DATA_FIM: df,
    VALOR_TOTAL: vt,
    VALOR_LOCACAO: vl,
    TAXA_ENTREGA: tx,
    PERIODO: per,
    CONTRATO_ID: codigo,
    CODIGO_DOCUMENTO: codigo,
    STATUS_PAGAMENTO: labelStatusPagamento(c.statusPagamento),
    VALOR_PAGO: vp,
    DATA_PAGAMENTO: dp,
    FORMA_PAGAMENTO: fp,
    OBSERVACOES_PAGAMENTO: obs,
    RENOVACAO_DETALHE: ren,
    DATA_VENCIMENTO_PAGAMENTO: dv || '—'
  });
}

function parseNumLoc(v: unknown): number {
  const s = String(v ?? '').trim();
  if (!s) return 0;
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

export function parseMoneyBrInput(raw: string): number | null {
  const t = raw.trim().replace(/\s/g, '').replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function diasEntreLocacao(dataInicio: string, dataFim: string): number {
  if (!dataInicio || !dataFim) return 1;
  const da = new Date(dataInicio + 'T00:00:00');
  const db = new Date(dataFim + 'T00:00:00');
  const ms = db.getTime() - da.getTime();
  const days = Math.ceil(ms / (24 * 60 * 60 * 1000));
  return Math.max(1, days);
}

function blocosDiasLoc(days: number, len: number) {
  return Math.max(1, Math.ceil(days / len));
}

function precoLinhaEquip(l: LinhaEquipamento, periodo: PeriodoLocacao, days: number): number {
  const diaria = parseNumLoc(l.precoDiaria);
  const semana = parseNumLoc(l.precoSemana);
  const quinzena = parseNumLoc(l.precoQuinzena);
  const mensal = parseNumLoc(l.precoMensal);
  const d = Math.max(1, days);
  switch (periodo) {
    case 'DIARIA':
      return diaria > 0 ? diaria * d : 0;
    case 'SEMANA':
      if (semana > 0) return semana * blocosDiasLoc(d, 7);
      return diaria > 0 ? diaria * d : 0;
    case 'QUINZENA':
      if (quinzena > 0) return quinzena * blocosDiasLoc(d, 15);
      return diaria > 0 ? diaria * d : 0;
    case 'MENSAL':
      if (mensal > 0) return mensal * blocosDiasLoc(d, 30);
      return diaria > 0 ? diaria * d : 0;
    default:
      return diaria > 0 ? diaria * d : 0;
  }
}

export function calcularValorLocacaoLinhas(
  linhas: LinhaEquipamento[],
  periodo: PeriodoLocacao,
  dataInicio: string,
  dataFim: string
): number {
  const days = diasEntreLocacao(dataInicio, dataFim);
  let t = 0;
  for (const l of linhas) {
    t += precoLinhaEquip(l, periodo, days) * Math.max(1, l.qtd);
  }
  return Math.round(t * 100) / 100;
}

export function addDiasDataIso(isoYmd: string, delta: number): string {
  const d = new Date(isoYmd + 'T12:00:00');
  d.setDate(d.getDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function addMesesDataIso(isoYmd: string, meses: number): string {
  const [y, m, d] = isoYmd.split('-').map(Number);
  const dt = new Date(y, m - 1 + meses, d);
  return dt.toISOString().slice(0, 10);
}

export function formatCodigoSeq(n: number): string {
  const x = Math.max(0, Math.floor(Number(n) || 0));
  return String(x).padStart(3, '0');
}

export function codigoDocumentoPublico(c: Pick<Contrato, 'codigoDocumento' | 'numeroSequencial'>): string {
  const raw = c.codigoDocumento != null ? String(c.codigoDocumento).trim() : '';
  if (raw) return raw;
  if (c.numeroSequencial != null && Number.isFinite(Number(c.numeroSequencial))) {
    return formatCodigoSeq(Number(c.numeroSequencial));
  }
  return '—';
}

function valorLinhaIntervalo(l: LinhaEquipamento, periodo: PeriodoLocacao, dataInicio: string, dataFim: string): number {
  const days = diasEntreLocacao(dataInicio, dataFim);
  return Math.round(precoLinhaEquip(l, periodo, days) * Math.max(1, l.qtd) * 100) / 100;
}

export function valorAdicionalRenovacaoLinha(
  l: LinhaEquipamento,
  unidadeRenovacao: UnidadeRenovacao,
  quantidade: number
): number {
  const q = Math.max(1, Math.floor(Number(quantidade) || 1));
  const qtdEq = Math.max(1, l.qtd ?? 1);
  const diaria = parseNumLoc(l.precoDiaria);
  const semana = parseNumLoc(l.precoSemana);
  const quinzena = parseNumLoc(l.precoQuinzena);
  const mensal = parseNumLoc(l.precoMensal);
  switch (unidadeRenovacao) {
    case 'DIARIA':
      return (diaria > 0 ? diaria * q : 0) * qtdEq;
    case 'SEMANA':
      if (semana > 0) return semana * q * qtdEq;
      return (diaria > 0 ? diaria * 7 * q : 0) * qtdEq;
    case 'QUINZENA':
      if (quinzena > 0) return quinzena * q * qtdEq;
      return (diaria > 0 ? diaria * 15 * q : 0) * qtdEq;
    case 'MENSAL':
      if (mensal > 0) return mensal * q * qtdEq;
      return (diaria > 0 ? diaria * 30 * q : 0) * qtdEq;
    default:
      return 0;
  }
}

export function calcularAdicionalRenovacaoTotal(
  linhas: LinhaEquipamento[],
  unidadeRenovacao: UnidadeRenovacao,
  quantidade: number
): number {
  let t = 0;
  for (const l of linhas) {
    t += valorAdicionalRenovacaoLinha(l, unidadeRenovacao, quantidade);
  }
  return Math.round(t * 100) / 100;
}

export function montarDetalheRenovacaoLinhas(
  atual: Contrato,
  dataFimAnterior: string,
  unidadeRenovacao: UnidadeRenovacao,
  quantidade: number
): UltimaRenovacaoDoc['linhas'] {
  const di = atual.dataInicio;
  const per = atual.periodoLocacao;
  const q = Math.max(1, Math.floor(Number(quantidade) || 1));
  return atual.linhas.map((l) => {
    const anterior = valorLinhaIntervalo(l, per, di, dataFimAnterior);
    const adicional = Math.round(valorAdicionalRenovacaoLinha(l, unidadeRenovacao, q) * 100) / 100;
    const novo = Math.round((anterior + adicional) * 100) / 100;
    return {
      nome: l.nome,
      equipamentoId: l.equipamentoId,
      anterior,
      adicional,
      novo
    };
  });
}

export function textoPlaceholderRenovacao(u: UltimaRenovacaoDoc | null | undefined): string {
  if (!u) return '';
  const un = labelUnidadeRenovacao(u.unidadeRenovacao);
  const modo =
    u.unidadeRenovacao === 'DIARIA'
      ? 'preço diária do equipamento × dias'
      : u.unidadeRenovacao === 'SEMANA'
        ? 'preço semanal do equipamento × semana(s)'
        : u.unidadeRenovacao === 'QUINZENA'
          ? 'preço quinzenal × quinzena(s)'
          : 'preço mensal × mês(es)';
  let s = `Renovação em ${u.em}: +${u.quantidade} ${un}. Fim anterior ${u.dataFimAnterior} → ${u.novaDataFim}.\n`;
  s += `Adicional calculado por ${modo} (independe da forma de cobrança do contrato).\n`;
  s += `Locação: R$ ${u.valorLocacaoAnterior.toFixed(2)} → R$ ${u.valorLocacaoNovo.toFixed(2)} (adicional R$ ${u.adicionalTotal.toFixed(2)}).\n`;
  for (const r of u.linhas) {
    s += `• ${r.nome}: saldo período R$ ${r.anterior.toFixed(2)} + adic. R$ ${r.adicional.toFixed(2)} = R$ ${r.novo.toFixed(2)}\n`;
  }
  return s.trim();
}

export function labelUnidadeRenovacao(u: UnidadeRenovacao): string {
  switch (u) {
    case 'DIARIA':
      return 'dia(s)';
    case 'SEMANA':
      return 'semana(s)';
    case 'QUINZENA':
      return 'quinzena(s)';
    case 'MENSAL':
      return 'mês(es)';
    default:
      return u;
  }
}

export function labelStatusPagamento(s: StatusPagamento | undefined): string {
  switch (s) {
    case 'FATURADO':
      return 'Pago';
    case 'ATRASADO':
      return 'Atrasado';
    case 'A_RECEBER':
    default:
      return 'Pendente pagamento';
  }
}

export async function criarOrcamento(params: {
  uid: string;
  clienteId?: string | null;
  dataInicio: string;
  dataFim: string;
  periodoLocacao: PeriodoLocacao;
  valorTotal: number;
  linhas: LinhaEquipamento[];
}) {
  const cfg = await getAppConfig(params.uid);
  const modelo =
    cfg.modeloOrcamento && cfg.modeloOrcamento.trim().length > 0 ? cfg.modeloOrcamento : defaultModeloOrcamento;

  let clienteNome: string | null = null;
  let clienteDocumento: string | null = null;
  if (params.clienteId) {
    const sb = requireSupabase();
    const { data: c } = await sb
      .from('clientes')
      .select('nome_razao_social, documento')
      .eq('id', params.clienteId)
      .eq('user_id', params.uid)
      .maybeSingle();
    if (c) {
      clienteNome = (c as { nome_razao_social: string }).nome_razao_social ?? null;
      clienteDocumento = (c as { documento: string }).documento ?? null;
    }
  }

  const draft: Contrato = {
    id: '',
    tipo: 'ORCAMENTO',
    clienteId: params.clienteId ?? null,
    clienteNome,
    clienteDocumento,
    dataInicio: params.dataInicio,
    dataFim: params.dataFim,
    periodoLocacao: params.periodoLocacao,
    valorTotal: params.valorTotal,
    linhas: params.linhas,
    textoOrcamento: modelo
  };

  const texto = renderTextoOrcamento(modelo, draft);
  const sb = requireSupabase();
  const { error } = await sb.rpc('criar_orcamento_rpc', {
    p_user_id: params.uid,
    p_cliente_id: params.clienteId ?? null,
    p_data_inicio: params.dataInicio,
    p_data_fim: params.dataFim,
    p_periodo_locacao: params.periodoLocacao,
    p_valor_total: params.valorTotal,
    p_linhas: params.linhas,
    p_texto_orcamento: texto
  });
  if (error) throw error;
}

export async function criarContrato(params: {
  uid: string;
  clienteId: string;
  dataInicio: string;
  dataFim: string;
  periodoLocacao: PeriodoLocacao;
  valorLocacao: number;
  taxaEntrega: number;
  statusPagamento: StatusPagamento;
  linhas: LinhaEquipamento[];
  dataVencimentoPagamento?: string | null;
}): Promise<string> {
  const cfg = await getAppConfig(params.uid);
  const modeloContrato =
    cfg.modeloContrato && cfg.modeloContrato.trim().length > 0 ? cfg.modeloContrato : defaultModeloContrato;

  const vl = Math.max(0, Number(params.valorLocacao) || 0);
  const taxaReais = Math.max(0, Number(params.taxaEntrega) || 0);
  const valorTotalContrato = Math.round((vl + taxaReais) * 100) / 100;
  const vencPag = (params.dataVencimentoPagamento ?? '').trim() || null;

  const draft: Contrato = {
    id: '',
    tipo: 'CONTRATO',
    clienteId: params.clienteId,
    dataInicio: params.dataInicio,
    dataFim: params.dataFim,
    periodoLocacao: params.periodoLocacao,
    valorTotal: valorTotalContrato,
    valorLocacao: vl,
    taxaEntrega: taxaReais,
    statusPagamento: params.statusPagamento,
    linhas: params.linhas,
    textoContrato: modeloContrato,
    dataVencimentoPagamento: vencPag
  };

  const texto = renderTextoContrato(modeloContrato, draft);
  const sb = requireSupabase();
  const { data, error } = await sb.rpc('criar_contrato_rpc', {
    p_user_id: params.uid,
    p_cliente_id: params.clienteId,
    p_data_inicio: params.dataInicio,
    p_data_fim: params.dataFim,
    p_periodo_locacao: params.periodoLocacao,
    p_valor_locacao: vl,
    p_taxa_entrega: taxaReais,
    p_status_pagamento: params.statusPagamento,
    p_linhas: params.linhas,
    p_texto_contrato: texto,
    p_data_vencimento_pagamento: vencPag ?? ''
  });
  if (error) throw error;
  return data as string;
}

export async function excluirOrcamento(uid: string, id: string) {
  const sb = requireSupabase();
  const { error } = await sb.from('contratos').delete().eq('id', id).eq('user_id', uid).eq('tipo', 'ORCAMENTO');
  if (error) throw error;
}

export async function excluirContrato(uid: string, id: string) {
  const sb = requireSupabase();
  const { error } = await sb.rpc('excluir_contrato_rpc', {
    p_user_id: uid,
    p_contrato_id: id
  });
  if (error) throw error;
}
