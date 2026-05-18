import { requireSupabase } from '../supabase';

export type AppConfigDoc = {
  modeloContrato?: string | null;
  modeloOrcamento?: string | null;
  investAjusteLegado?: number | null;
  custosFixosLegado?: number | null;
  percentualTaxaEntrega?: number | null;
  pixChave?: string | null;
  pixNomeRecebedor?: string | null;
  pixCidade?: string | null;
};

type AppConfigRow = {
  user_id: string;
  modelo_contrato: string | null;
  modelo_orcamento: string | null;
  invest_ajuste_legado: number | null;
  custos_fixos_legado: number | null;
  percentual_taxa_entrega: number | null;
  pix_chave: string | null;
  pix_nome_recebedor: string | null;
  pix_cidade: string | null;
};

function mapConfig(row: AppConfigRow | null): AppConfigDoc {
  if (!row) return {};
  return {
    modeloContrato: row.modelo_contrato,
    modeloOrcamento: row.modelo_orcamento,
    investAjusteLegado: row.invest_ajuste_legado,
    custosFixosLegado: row.custos_fixos_legado,
    percentualTaxaEntrega: row.percentual_taxa_entrega,
    pixChave: row.pix_chave,
    pixNomeRecebedor: row.pix_nome_recebedor,
    pixCidade: row.pix_cidade
  };
}

export async function getAppConfig(uid: string): Promise<AppConfigDoc> {
  const sb = requireSupabase();
  const { data, error } = await sb.from('app_config').select('*').eq('user_id', uid).maybeSingle();
  if (error) throw error;
  return mapConfig(data as AppConfigRow | null);
}

export async function saveAppConfig(uid: string, patch: Partial<AppConfigDoc>) {
  const sb = requireSupabase();
  const row: Record<string, unknown> = {
    user_id: uid,
    updated_at: new Date().toISOString()
  };
  if (patch.modeloContrato !== undefined) row.modelo_contrato = patch.modeloContrato;
  if (patch.modeloOrcamento !== undefined) row.modelo_orcamento = patch.modeloOrcamento;
  if (patch.investAjusteLegado !== undefined) row.invest_ajuste_legado = patch.investAjusteLegado;
  if (patch.custosFixosLegado !== undefined) row.custos_fixos_legado = patch.custosFixosLegado;
  if (patch.percentualTaxaEntrega !== undefined) row.percentual_taxa_entrega = patch.percentualTaxaEntrega;
  if (patch.pixChave !== undefined) row.pix_chave = patch.pixChave;
  if (patch.pixNomeRecebedor !== undefined) row.pix_nome_recebedor = patch.pixNomeRecebedor;
  if (patch.pixCidade !== undefined) row.pix_cidade = patch.pixCidade;

  const { error } = await sb.from('app_config').upsert(row, { onConflict: 'user_id' });
  if (error) throw error;
}

export const defaultModeloContrato = `CONTRATO DE LOCAÇÃO

Contrato nº \${CONTRATO_ID}
Cliente: \${CLIENTE} — Doc: \${DOCUMENTO}
Período: \${DATA_INICIO} a \${DATA_FIM}
Forma de cobrança: \${PERIODO}
Valor total: R$ \${VALOR_TOTAL}
Vencimento para pagamento: \${DATA_VENCIMENTO_PAGAMENTO}`;

export const defaultModeloOrcamento = `ORÇAMENTO DE LOCAÇÃO (SEM VALOR CONTRATUAL)

Orçamento nº \${CODIGO_DOCUMENTO}
Cliente: \${CLIENTE} — Doc: \${DOCUMENTO}
Período sugerido: \${DATA_INICIO} a \${DATA_FIM}
Forma de cobrança: \${PERIODO}
Valor estimado: R$ \${VALOR_TOTAL}`;
