import type { Contrato } from './locacao';
import type { Equipamento } from './equipamentos';
import type { Investimento, CustoMensal } from './financeiro';
import type { ManutencaoRecord } from './manutencao';
import type { AppConfigDoc } from './config';

/** yyyy-mm-dd comparação lexicográfica é válida. */
function inPeriodo(dataInicio: string, ini: string, fim: string) {
  if (!dataInicio) return false;
  return dataInicio >= ini && dataInicio <= fim;
}

function parseYmd(s: string) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/** Evita deslocamento UTC de `toISOString()` em fusos como America/Sao_Paulo. */
export function toLocalYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatMesLabel(d: Date) {
  return d.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '');
}

function capitalize(s: string) {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function mesSobrepoeFiltro(primeiroDiaMes: Date, ini: string, fim: string): boolean {
  const y = primeiroDiaMes.getFullYear();
  const mo = primeiroDiaMes.getMonth();
  const iniMes = new Date(y, mo, 1);
  const lastDay = new Date(y, mo + 1, 0).getDate();
  const fimMes = new Date(y, mo, lastDay);
  const dIni = parseYmd(ini);
  const dFim = parseYmd(fim);
  return fimMes.getTime() >= dIni.getTime() && iniMes.getTime() <= dFim.getTime();
}

export type DashboardResumoComputed = {
  totalEquip: number;
  equipamentosLocados: number;
  alertasManutencao: number;
  totalFaturado: number;
  totalInvestimentos: number;
  custosFixosMensal: number;
  custosManutencaoPeriodo: number;
  patrimonioComprasEquipamentos: number;
  investimentosExtrasNoPeriodo: number;
  custosCadastradosNoPeriodo: number;
};

export function computeDashboardResumo(
  ini: string,
  fim: string,
  equipamentos: Equipamento[],
  contratos: Contrato[],
  investimentos: Investimento[],
  custosMensais: CustoMensal[],
  manutencoes: ManutencaoRecord[],
  cfg: AppConfigDoc
): DashboardResumoComputed {
  const totalEquip = equipamentos
    .filter((e) => e.status !== 'MANUTENCAO')
    .reduce((acc, e) => acc + (e.quantidadeEstoque || 0), 0);

  const equipamentosLocados = equipamentos
    .filter((e) => e.status !== 'MANUTENCAO')
    .reduce((acc, e) => acc + Math.max(0, (e.quantidadeEstoque || 0) - (e.quantidadeDisponivel || 0)), 0);

  /** Envios ainda sem data de retorno = alerta ativo */
  const alertasManutencao = manutencoes.filter((m) => !m.dataRetorno).length;

  const contratosPeriodo = contratos.filter((c) => c.tipo === 'CONTRATO' && inPeriodo(c.dataInicio, ini, fim));

  const totalFaturado = contratosPeriodo
    .filter((c) => c.statusPagamento === 'FATURADO')
    .reduce((acc, c) => acc + Number(c.valorTotal ?? 0), 0);

  const patrimonioComprasEquipamentos = equipamentos.reduce((acc, e) => {
    const vc = Number(e.valorCompra ?? 0);
    const q = Number(e.quantidadeEstoque ?? 0);
    return acc + vc * q;
  }, 0);

  const investPeriodo = somaInvestimentosNoPeriodo(ini, fim, investimentos);
  const custoPeriodo = somaCustosMensaisNoPeriodo(ini, fim, custosMensais);

  const ajusteLegado = Number(cfg.investAjusteLegado ?? 0);
  const custosFixosLegado = Number(cfg.custosFixosLegado ?? 0);

  const custosManutencaoPeriodo = manutencoes
    .filter((m) => m.dataEnvio >= ini && m.dataEnvio <= fim)
    .reduce((acc, m) => acc + Number(m.custo ?? 0), 0);

  const totalInvestimentos = patrimonioComprasEquipamentos + investPeriodo + ajusteLegado;
  const custosFixosMensal = custoPeriodo + custosFixosLegado;

  return {
    totalEquip,
    equipamentosLocados,
    alertasManutencao,
    totalFaturado,
    totalInvestimentos,
    custosFixosMensal,
    custosManutencaoPeriodo,
    patrimonioComprasEquipamentos,
    investimentosExtrasNoPeriodo: investPeriodo,
    custosCadastradosNoPeriodo: custoPeriodo
  };
}

function somaInvestimentosNoPeriodo(ini: string, fim: string, investimentos: Investimento[]): number {
  let t = 0;
  const dIni = parseYmd(ini);
  const dFim = parseYmd(fim);
  for (const inv of investimentos) {
    const v = Number(inv.valor ?? 0);
    const compOrData = inv.competencia || inv.dataRegistro;
    if (!compOrData) continue;
    const base = parseYmd(compOrData);
    base.setDate(1);
    if (inv.recorrente && inv.mesesRecorrencia && inv.mesesRecorrencia > 0) {
      for (let m = 0; m < inv.mesesRecorrencia; m++) {
        const mes = new Date(base.getFullYear(), base.getMonth() + m, 1);
        if (mesSobrepoeFiltro(mes, ini, fim)) t += v;
      }
    } else {
      const d = parseYmd(compOrData);
      if (d.getTime() >= dIni.getTime() && d.getTime() <= dFim.getTime()) t += v;
    }
  }
  return t;
}

function somaCustosMensaisNoPeriodo(ini: string, fim: string, custos: CustoMensal[]): number {
  let t = 0;
  const dIni = parseYmd(ini);
  const dFim = parseYmd(fim);
  for (const c of custos) {
    if (!c.competencia) continue;
    const v = Number(c.valorMensal ?? 0);
    const base = parseYmd(c.competencia);
    base.setDate(1);
    if (c.recorrente && c.mesesRecorrencia && c.mesesRecorrencia > 0) {
      for (let m = 0; m < c.mesesRecorrencia; m++) {
        const mes = new Date(base.getFullYear(), base.getMonth() + m, 1);
        if (mesSobrepoeFiltro(mes, ini, fim)) t += v;
      }
    } else {
      const d = parseYmd(c.competencia);
      if (d.getTime() >= dIni.getTime() && d.getTime() <= dFim.getTime()) t += v;
    }
  }
  return t;
}

export type DashboardChartComputed = {
  labels: string[];
  faturamento: number[];
  manutencao: number[];
  custosCadastro: number[];
  investimentosExtras: number[];
};

export function computeDashboardChart(
  filtroIni: string,
  filtroFim: string,
  contratos: Contrato[],
  manutencoes: ManutencaoRecord[],
  investimentos: Investimento[],
  custosMensais: CustoMensal[]
): DashboardChartComputed {
  let start = parseYmd(filtroIni);
  let end = parseYmd(filtroFim);
  if (end < start) end = start;

  const labels: string[] = [];
  const fat: number[] = [];
  const man: number[] = [];
  const cust: number[] = [];
  const inv: number[] = [];

  const cur = new Date(start.getFullYear(), start.getMonth(), 1);
  const endYm = new Date(end.getFullYear(), end.getMonth(), 1);

  while (cur <= endYm) {
    const mesIni = new Date(cur.getFullYear(), cur.getMonth(), 1);
    const mesFim = new Date(cur.getFullYear(), cur.getMonth() + 1, 0);
    const mesIniStr = toLocalYmd(mesIni);
    const mesFimStr = toLocalYmd(mesFim);

    labels.push(capitalize(formatMesLabel(mesIni)));

    fat.push(
      contratos
        .filter((c) => c.tipo === 'CONTRATO' && c.statusPagamento === 'FATURADO')
        .filter((c) => {
          const di = c.dataInicio;
          return di >= mesIniStr && di <= mesFimStr && inPeriodo(di, filtroIni, filtroFim);
        })
        .reduce((acc, c) => acc + Number(c.valorTotal ?? 0), 0)
    );

    man.push(
      manutencoes
        .filter((m) => m.dataEnvio >= mesIniStr && m.dataEnvio <= mesFimStr)
        .reduce((acc, m) => acc + Number(m.custo ?? 0), 0)
    );

    cust.push(custosMensaisNoMes(mesIniStr, mesFimStr, custosMensais));
    inv.push(investimentosNoMes(mesIniStr, mesFimStr, investimentos));

    cur.setMonth(cur.getMonth() + 1);
  }

  return { labels, faturamento: fat, manutencao: man, custosCadastro: cust, investimentosExtras: inv };
}

function custosMensaisNoMes(mesIniStr: string, mesFimStr: string, custos: CustoMensal[]): number {
  let t = 0;
  const mesIni = parseYmd(mesIniStr);
  const mesFim = parseYmd(mesFimStr);
  for (const c of custos) {
    if (!c.competencia) continue;
    const v = Number(c.valorMensal ?? 0);
    const base = parseYmd(c.competencia);
    base.setDate(1);
    if (c.recorrente && c.mesesRecorrencia && c.mesesRecorrencia > 0) {
      for (let m = 0; m < c.mesesRecorrencia; m++) {
        const mes = new Date(base.getFullYear(), base.getMonth() + m, 1);
        if (mesSobrepoeFiltro(mes, mesIniStr, mesFimStr)) t += v;
      }
    } else {
      const d = parseYmd(c.competencia);
      if (d.getTime() >= mesIni.getTime() && d.getTime() <= mesFim.getTime()) t += v;
    }
  }
  return t;
}

function investimentosNoMes(mesIniStr: string, mesFimStr: string, investimentos: Investimento[]): number {
  let t = 0;
  const mesIni = parseYmd(mesIniStr);
  const mesFim = parseYmd(mesFimStr);
  for (const inv of investimentos) {
    const v = Number(inv.valor ?? 0);
    const compOrData = inv.competencia || inv.dataRegistro;
    if (!compOrData) continue;
    const base = parseYmd(compOrData);
    base.setDate(1);
    if (inv.recorrente && inv.mesesRecorrencia && inv.mesesRecorrencia > 0) {
      for (let m = 0; m < inv.mesesRecorrencia; m++) {
        const mes = new Date(base.getFullYear(), base.getMonth() + m, 1);
        if (mesSobrepoeFiltro(mes, mesIniStr, mesFimStr)) t += v;
      }
    } else {
      const d = parseYmd(compOrData);
      if (d.getTime() >= mesIni.getTime() && d.getTime() <= mesFim.getTime()) t += v;
    }
  }
  return t;
}
