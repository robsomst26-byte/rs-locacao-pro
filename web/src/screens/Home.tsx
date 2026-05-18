import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Chart } from 'chart.js/auto';
import { subscribeEquipamentos } from '../data/equipamentos';
import type { Equipamento } from '../data/equipamentos';
import { subscribeContratosCollection } from '../data/locacao';
import type { Contrato } from '../data/locacao';
import { subscribeInvestimentos, subscribeCustosMensais, type Investimento, type CustoMensal } from '../data/financeiro';
import {
  excluirRegistroManutencao,
  registrarRetornoManutencao,
  subscribeAllManutencoes,
  type ManutencaoRecord
} from '../data/manutencao';
import { getAppConfig, type AppConfigDoc } from '../data/config';
import { computeDashboardChart, computeDashboardResumo } from '../data/dashboard';

function toISODate(d: Date) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function formatDec(n: number) {
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

type DashModalKey = 'alertas' | 'faturado' | 'locados';

export function Home({ uid, accessOk }: { uid: string; accessOk: boolean | null }) {
  const today = useMemo(() => new Date(), []);
  const [inicio, setInicio] = useState(() => toISODate(startOfMonth(today)));
  const [fim, setFim] = useState(() => toISODate(today));

  const [equipamentos, setEquipamentos] = useState<Equipamento[]>([]);
  const [contratos, setContratos] = useState<Contrato[]>([]);
  const [investimentos, setInvestimentos] = useState<Investimento[]>([]);
  const [custosMensais, setCustosMensais] = useState<CustoMensal[]>([]);
  const [manutencoes, setManutencoes] = useState<ManutencaoRecord[]>([]);
  const [cfg, setCfg] = useState<AppConfigDoc>({});
  const [dashModal, setDashModal] = useState<DashModalKey | null>(null);
  const [retornoDatas, setRetornoDatas] = useState<Record<string, string>>({});
  const [manutBusyId, setManutBusyId] = useState<string | null>(null);
  const [manutErr, setManutErr] = useState<string | null>(null);

  const dataEnabled = Boolean(uid) && accessOk === true;

  useEffect(() => {
    if (!dataEnabled || !uid) return;
    const u1 = subscribeEquipamentos(uid, setEquipamentos);
    const u2 = subscribeContratosCollection(uid, setContratos);
    const u3 = subscribeInvestimentos(uid, setInvestimentos);
    const u4 = subscribeCustosMensais(uid, setCustosMensais);
    const u5 = subscribeAllManutencoes(uid, setManutencoes);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, [uid, dataEnabled, accessOk]);

  useEffect(() => {
    if (!dataEnabled || !uid) return;
    let cancelled = false;
    (async () => {
      try {
        const c = await getAppConfig(uid);
        if (!cancelled) setCfg(c);
      } catch {
        if (!cancelled) setCfg({});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [uid, dataEnabled, accessOk]);

  const resumo = useMemo(
    () =>
      computeDashboardResumo(inicio, fim, equipamentos, contratos, investimentos, custosMensais, manutencoes, cfg),
    [inicio, fim, equipamentos, contratos, investimentos, custosMensais, manutencoes, cfg]
  );

  const chartAgg = useMemo(
    () => computeDashboardChart(inicio, fim, contratos, manutencoes, investimentos, custosMensais),
    [inicio, fim, contratos, manutencoes, investimentos, custosMensais]
  );

  const disponiveisBar = useMemo(() => {
    return equipamentos.filter((e) => e.status !== 'MANUTENCAO').reduce((a, e) => a + (e.quantidadeDisponivel || 0), 0);
  }, [equipamentos]);

  const locadosBar = useMemo(() => {
    return equipamentos
      .filter((e) => e.status !== 'MANUTENCAO')
      .reduce((a, e) => a + Math.max(0, (e.quantidadeEstoque || 0) - (e.quantidadeDisponivel || 0)), 0);
  }, [equipamentos]);

  const manutRegistrosPeriodo = useMemo(() => {
    return manutencoes.filter((m) => m.dataEnvio >= inicio && m.dataEnvio <= fim).length;
  }, [manutencoes, inicio, fim]);

  const resumoChartRef = useRef<HTMLCanvasElement | null>(null);
  const financeiroChartRef = useRef<HTMLCanvasElement | null>(null);
  const resumoChart = useRef<Chart | null>(null);
  const financeiroChart = useRef<Chart | null>(null);

  useLayoutEffect(() => {
    if (!dataEnabled) return;
    const canvasResumo = resumoChartRef.current;
    const canvasFin = financeiroChartRef.current;
    if (!canvasResumo || !canvasFin) return;

    resumoChart.current?.destroy();
    financeiroChart.current?.destroy();
    resumoChart.current = null;
    financeiroChart.current = null;

    resumoChart.current = new Chart(canvasResumo, {
      type: 'bar',
      data: {
        labels: ['Disponíveis', 'Locados', 'Manutenção (registros)'],
        datasets: [
          {
            label: 'Quantidade',
            data: [0, 0, 0],
            backgroundColor: ['rgba(20,184,166,.35)', 'rgba(99,102,241,.45)', 'rgba(251,146,60,.40)'],
            borderColor: ['rgba(20,184,166,.8)', 'rgba(99,102,241,.9)', 'rgba(251,146,60,.9)'],
            borderWidth: 1
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: 'rgba(255,255,255,.75)' }, grid: { color: 'rgba(255,255,255,.08)' } },
          y: { ticks: { color: 'rgba(255,255,255,.75)' }, grid: { color: 'rgba(255,255,255,.08)' } }
        }
      }
    });

    financeiroChart.current = new Chart(canvasFin, {
      type: 'line',
      data: {
        labels: [],
        datasets: [
          {
            label: 'Faturamento (R$)',
            data: [],
            tension: 0.25,
            fill: false,
            borderColor: 'rgba(52,211,153,.95)',
            backgroundColor: 'rgba(52,211,153,.2)',
            borderWidth: 2
          },
          {
            label: 'Manutenção (R$)',
            data: [],
            tension: 0.25,
            fill: false,
            borderColor: 'rgba(251,146,60,.95)',
            backgroundColor: 'rgba(251,146,60,.15)',
            borderWidth: 2
          },
          {
            label: 'Custos cadastro (R$)',
            data: [],
            tension: 0.25,
            fill: false,
            borderColor: 'rgba(129,140,248,.95)',
            backgroundColor: 'rgba(129,140,248,.15)',
            borderWidth: 2
          },
          {
            label: 'Invest. extras (R$)',
            data: [],
            tension: 0.25,
            fill: false,
            borderColor: 'rgba(244,114,182,.95)',
            backgroundColor: 'rgba(244,114,182,.12)',
            borderWidth: 2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            labels: { color: 'rgba(255,255,255,.78)' }
          }
        },
        scales: {
          x: { ticks: { color: 'rgba(255,255,255,.72)' }, grid: { color: 'rgba(255,255,255,.06)' } },
          y: {
            ticks: { color: 'rgba(255,255,255,.72)' },
            grid: { color: 'rgba(255,255,255,.08)' },
            beginAtZero: true
          }
        }
      }
    });

    return () => {
      resumoChart.current?.destroy();
      financeiroChart.current?.destroy();
      resumoChart.current = null;
      financeiroChart.current = null;
    };
  }, [dataEnabled]);

  useEffect(() => {
    const c = resumoChart.current;
    if (!c) return;
    c.data.datasets[0].data = [disponiveisBar, locadosBar, manutRegistrosPeriodo];
    c.update();
  }, [disponiveisBar, locadosBar, manutRegistrosPeriodo]);

  useEffect(() => {
    const c = financeiroChart.current;
    if (!c) return;
    c.data.labels = chartAgg.labels;
    c.data.datasets[0].data = chartAgg.faturamento;
    c.data.datasets[1].data = chartAgg.manutencao;
    c.data.datasets[2].data = chartAgg.custosCadastro;
    c.data.datasets[3].data = chartAgg.investimentosExtras;
    c.update();
  }, [chartAgg]);

  const totalEquipCount = useMemo(() => {
    return equipamentos.filter((e) => e.status !== 'MANUTENCAO').reduce((a, e) => a + (e.quantidadeEstoque || 0), 0);
  }, [equipamentos]);

  const hojeIso = useMemo(() => toISODate(new Date()), []);

  const manutencoesAbertas = useMemo(
    () => manutencoes.filter((m) => !m.dataRetorno).sort((a, b) => (b.dataEnvio || '').localeCompare(a.dataEnvio || '')),
    [manutencoes]
  );

  const nomeEquipPorId = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of equipamentos) map.set(e.id, e.nome);
    return map;
  }, [equipamentos]);

  const contratosFaturadosLista = useMemo(() => {
    return contratos
      .filter(
        (c) =>
          c.tipo === 'CONTRATO' &&
          c.statusPagamento === 'FATURADO' &&
          c.dataInicio >= inicio &&
          c.dataInicio <= fim
      )
      .sort((a, b) => (b.dataInicio || '').localeCompare(a.dataInicio || ''));
  }, [contratos, inicio, fim]);

  const locadosPorEquip = useMemo(() => {
    return equipamentos
      .filter((e) => e.status !== 'MANUTENCAO')
      .map((e) => ({
        id: e.id,
        nome: e.nome,
        estoque: e.quantidadeEstoque || 0,
        disponivel: e.quantidadeDisponivel || 0,
        locados: Math.max(0, (e.quantidadeEstoque || 0) - (e.quantidadeDisponivel || 0))
      }))
      .filter((r) => r.locados > 0)
      .sort((a, b) => b.locados - a.locados);
  }, [equipamentos]);

  const manutencoesNoPeriodo = useMemo(() => {
    return manutencoes
      .filter((m) => m.dataEnvio >= inicio && m.dataEnvio <= fim)
      .sort((a, b) => (b.dataEnvio || '').localeCompare(a.dataEnvio || ''));
  }, [manutencoes, inicio, fim]);

  const custoPorEquipamentoPeriodo = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of manutencoes) {
      if (m.dataEnvio < inicio || m.dataEnvio > fim) continue;
      map.set(m.equipamentoId, (map.get(m.equipamentoId) ?? 0) + Number(m.custo ?? 0));
    }
    const rows = [...map.entries()]
      .map(([equipamentoId, total]) => ({
        equipamentoId,
        nome: nomeEquipPorId.get(equipamentoId) ?? equipamentoId.slice(0, 8),
        total
      }))
      .filter((x) => x.total > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 14);
    const max = rows.reduce((acc, r) => Math.max(acc, r.total), 0) || 1;
    return { rows, max };
  }, [manutencoes, inicio, fim, nomeEquipPorId]);

  const openDashModal = useCallback((m: DashModalKey) => {
    setManutErr(null);
    window.history.pushState(
      { rs: 'dash', modal: m },
      '',
      window.location.pathname + window.location.search + window.location.hash
    );
    setDashModal(m);
  }, []);

  const closeDashModal = useCallback(() => {
    if (dashModal) window.history.back();
  }, [dashModal]);

  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const st = e.state as { rs?: string; modal?: DashModalKey } | null;
      if (st?.rs === 'dash' && st.modal) setDashModal(st.modal);
      else setDashModal(null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  async function onRegistrarRetorno(m: ManutencaoRecord) {
    setManutErr(null);
    const dataRet = (retornoDatas[m.id] ?? hojeIso).trim();
    if (!dataRet) {
      setManutErr('Informe a data de retorno.');
      return;
    }
    setManutBusyId(m.id);
    try {
      await registrarRetornoManutencao(uid, m.id, dataRet);
      setRetornoDatas((s) => {
        const next = { ...s };
        delete next[m.id];
        return next;
      });
    } catch (e: any) {
      setManutErr(e?.message ?? 'Falha ao registrar retorno.');
    } finally {
      setManutBusyId(null);
    }
  }

  async function onExcluirRegistro(m: ManutencaoRecord) {
    if (!confirm(`Excluir este envio à manutenção (${nomeEquipPorId.get(m.equipamentoId) ?? 'equipamento'})? O alerta some e o equipamento pode voltar ao estoque se não houver outra manutenção aberta.`)) return;
    setManutErr(null);
    setManutBusyId(m.id);
    try {
      await excluirRegistroManutencao(uid, m.id);
      setRetornoDatas((s) => {
        const next = { ...s };
        delete next[m.id];
        return next;
      });
    } catch (e: any) {
      setManutErr(e?.message ?? 'Falha ao excluir registro.');
    } finally {
      setManutBusyId(null);
    }
  }

  if (accessOk === null) {
    return <div className="text-white-50 py-4">Verificando permissões do ambiente…</div>;
  }

  if (!dataEnabled) {
    return (
      <div className="alert alert-warning border-0">
        Seu usuário precisa estar em <code>allowed_uids</code> no Supabase para carregar o dashboard.
      </div>
    );
  }

  return (
    <>
      <div className="dashboard-filter-toolbar d-flex flex-column flex-lg-row flex-wrap align-items-stretch align-items-lg-center justify-content-between gap-3 mb-3">
        <div>
          <h2 className="text-white mb-1">Dashboard</h2>
          <div className="text-white-50">Visão geral com filtros por período</div>
        </div>
        <form
          className="dashboard-filter-form d-flex flex-column flex-sm-row flex-wrap gap-2 align-items-stretch align-items-sm-end"
          onSubmit={(e) => {
            e.preventDefault();
          }}
        >
          <div>
            <label className="form-label text-white-50 small mb-1">Início</label>
            <input
              className="form-control form-control-date-compact"
              type="date"
              value={inicio}
              onChange={(e) => setInicio(e.target.value)}
            />
          </div>
          <div>
            <label className="form-label text-white-50 small mb-1">Fim</label>
            <input
              className="form-control form-control-date-compact"
              type="date"
              value={fim}
              onChange={(e) => setFim(e.target.value)}
            />
          </div>
          <button className="btn btn-primary" type="submit">
            <i className="bi bi-funnel me-1"></i>Filtrar
          </button>
        </form>
      </div>

      <div className="row g-3 mb-3 row-cols-1 row-cols-sm-2 row-cols-xl-3 align-items-stretch">
        <div className="col d-flex">
          <button
            type="button"
            className="card dashboard-kpi-card p-3 flex-grow-1 w-100 text-start border-secondary h-100 dashboard-card-click"
            onClick={() => openDashModal('faturado')}
          >
            <div className="d-flex justify-content-between align-items-start flex-grow-1">
              <div className="min-w-0 pe-2">
                <div className="text-white-50 small">Total faturado (período)</div>
                <div className="fs-4 fw-semibold text-truncate">{formatDec(resumo.totalFaturado)}</div>
                <div className="text-white-50 small mt-2 d-none d-md-block">Contratos FATURADOS com início no período.</div>
              </div>
              <div className="fs-2 text-white-50 flex-shrink-0">
                <i className="bi bi-cash-stack"></i>
              </div>
            </div>
          </button>
        </div>
        <div className="col d-flex">
          <button
            type="button"
            className="card dashboard-kpi-card p-3 flex-grow-1 w-100 text-start border-secondary h-100 dashboard-card-click"
            onClick={() => openDashModal('locados')}
          >
            <div className="d-flex justify-content-between align-items-start flex-grow-1">
              <div className="min-w-0 pe-2">
                <div className="text-white-50 small">Equipamentos locados</div>
                <div className="fs-4 fw-semibold">{resumo.equipamentosLocados}</div>
                <div className="text-white-50 small mt-2 d-none d-md-block">Soma das unidades alugadas (estoque − disponível).</div>
              </div>
              <div className="fs-2 text-white-50 flex-shrink-0">
                <i className="bi bi-box"></i>
              </div>
            </div>
          </button>
        </div>
        <div className="col d-flex">
          <button
            type="button"
            className="card dashboard-kpi-card p-3 flex-grow-1 w-100 text-start border-secondary h-100 dashboard-card-click"
            onClick={() => openDashModal('alertas')}
          >
            <div className="d-flex justify-content-between align-items-start flex-grow-1">
              <div className="min-w-0 pe-2">
                <div className="text-white-50 small">Alertas de manutenção</div>
                <div className="fs-4 fw-semibold">{resumo.alertasManutencao}</div>
                <div className="text-white-50 small mt-1">Envios sem retorno — toque para gerenciar</div>
              </div>
              <div className="fs-2 text-white-50 flex-shrink-0">
                <i className="bi bi-tools"></i>
              </div>
            </div>
          </button>
        </div>
      </div>

      <div className="row g-3 mb-3 row-cols-1 row-cols-md-2 align-items-stretch">
        <div className="col d-flex">
          <div className="card dashboard-kpi-card p-3 flex-grow-1 w-100 h-100">
            <div className="d-flex justify-content-between align-items-start">
              <div>
                <div className="text-white-50 small">Patrimônio (compra de equipamentos)</div>
                <div className="fs-4 fw-semibold">{formatDec(resumo.patrimonioComprasEquipamentos)}</div>
              </div>
              <div className="fs-2 text-white-50">
                <i className="bi bi-building"></i>
              </div>
            </div>
          </div>
        </div>
        <div className="col d-flex">
          <div className="card dashboard-kpi-card p-3 flex-grow-1 w-100 h-100">
            <div className="d-flex justify-content-between align-items-start">
              <div>
                <div className="text-white-50 small">Investimentos extras (no período)</div>
                <div className="fs-4 fw-semibold">{formatDec(resumo.investimentosExtrasNoPeriodo)}</div>
                <div className="text-white-50 small mt-1">Financeiro — competência/recorrência.</div>
              </div>
              <div className="fs-2 text-white-50">
                <i className="bi bi-graph-up-arrow"></i>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="row g-3 mb-3 row-cols-1 row-cols-md-2 align-items-stretch">
        <div className="col d-flex">
          <div className="card dashboard-kpi-card p-3 flex-grow-1 w-100 h-100">
            <div className="d-flex justify-content-between align-items-start">
              <div>
                <div className="text-white-50 small">Custos fixos (painel / período)</div>
                <div className="fs-4 fw-semibold">{formatDec(resumo.custosFixosMensal)}</div>
                <div className="text-white-50 small mt-1">Cadastro + legado; por competência.</div>
              </div>
              <div className="fs-2 text-white-50">
                <i className="bi bi-receipt-cutoff"></i>
              </div>
            </div>
          </div>
        </div>
        <div className="col d-flex">
          <div className="card dashboard-kpi-card p-3 flex-grow-1 w-100 h-100">
            <div className="d-flex justify-content-between align-items-start">
              <div>
                <div className="text-white-50 small">Total investimentos (painel)</div>
                <div className="fs-4 fw-semibold">{formatDec(resumo.totalInvestimentos)}</div>
                <div className="text-white-50 small mt-1">Patrimônio + extras + legado.</div>
              </div>
              <div className="fs-2 text-white-50">
                <i className="bi bi-piggy-bank"></i>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="row g-3 mb-3">
        <div className="col-12">
          <div className="card dashboard-kpi-card p-3 p-md-4">
            <div className="d-flex flex-column flex-md-row flex-md-wrap align-items-start justify-content-between gap-3 mb-3">
              <div>
                <div className="fw-semibold text-white fs-5">Custos de manutenção (período filtrado)</div>
                <div className="text-white-50 small mt-1">
                  Registros com data de envio entre <span className="text-white">{inicio}</span> e <span className="text-white">{fim}</span> — soma dos
                  custos informados.
                </div>
              </div>
              <div className="text-md-end">
                <div className="text-white-50 small">Total no período</div>
                <div className="fs-3 fw-semibold text-nowrap">{formatDec(resumo.custosManutencaoPeriodo)}</div>
              </div>
            </div>

            {custoPorEquipamentoPeriodo.rows.length > 0 ? (
              <div className="mb-4">
                <div className="text-white-50 small mb-2">Distribuição por equipamento (top {custoPorEquipamentoPeriodo.rows.length})</div>
                <div className="d-flex flex-column gap-2">
                  {custoPorEquipamentoPeriodo.rows.map((r) => (
                    <div key={r.equipamentoId} className="d-flex align-items-center gap-2 gap-md-3">
                      <div className="small text-white-50 text-truncate dashboard-maint-bar-label">{r.nome}</div>
                      <div className="flex-grow-1 min-w-0">
                        <div
                          className="rounded-pill dashboard-maint-bar-fill"
                          style={{
                            width: `${Math.round((100 * r.total) / custoPorEquipamentoPeriodo.max)}%`,
                            minWidth: r.total > 0 ? '4px' : 0
                          }}
                          title={`${formatDec(r.total)}`}
                        />
                      </div>
                      <div className="small text-white text-end text-nowrap dashboard-maint-bar-value">{formatDec(r.total)}</div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-white-50 small mb-3">Nenhum custo de manutenção com envio neste período.</div>
            )}

            <div className="table-responsive app-table-scroll rounded border border-light border-opacity-10" style={{ maxHeight: 320 }}>
              <table className="table table-sm align-middle mb-0 text-white">
                <thead className="text-white-50 small position-sticky top-0" style={{ background: 'rgba(15,23,42,.95)' }}>
                  <tr>
                    <th>Equipamento</th>
                    <th className="text-nowrap">Envio</th>
                    <th>Tipo</th>
                    <th className="text-end text-nowrap">Custo (R$)</th>
                    <th className="text-nowrap d-none d-md-table-cell">Retorno</th>
                  </tr>
                </thead>
                <tbody>
                  {manutencoesNoPeriodo.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-white-50 py-4 text-center">
                        Nenhum registro de manutenção com data de envio no período.
                      </td>
                    </tr>
                  ) : (
                    manutencoesNoPeriodo.map((m) => (
                      <tr key={m.id}>
                        <td className="fw-semibold">{nomeEquipPorId.get(m.equipamentoId) ?? m.equipamentoId.slice(0, 8)}</td>
                        <td className="text-nowrap">{m.dataEnvio || '—'}</td>
                        <td>{m.tipo}</td>
                        <td className="text-end text-nowrap">{formatDec(Number(m.custo ?? 0))}</td>
                        <td className="text-nowrap d-none d-md-table-cell">{m.dataRetorno || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="row g-2 g-md-3 mt-3 pt-3 border-top border-light border-opacity-10 small text-white-50">
              <div className="col-12 col-sm-4">
                Equipamentos (unid.): <span className="text-white">{totalEquipCount}</span>
              </div>
              <div className="col-12 col-sm-4">
                Custos cadastro (sem legado): <span className="text-white">{formatDec(resumo.custosCadastradosNoPeriodo)}</span>
              </div>
              <div className="col-12 col-sm-4 text-sm-end">
                Período do filtro:{' '}
                <span className="text-white">
                  {inicio} — {fim}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="row g-3 mb-3">
        <div className="col-12">
          <div className="card p-3">
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
              <div>
                <div className="fw-semibold text-white">Faturamento e custos (por mês no período)</div>
                <div className="text-white-50 small">Mesmas regras do sistema desktop (faturamento = contratos FATURADOS com início no mês).</div>
              </div>
            </div>
            <div style={{ minHeight: 280 }} className="chart-wrap-mobile">
              <canvas ref={financeiroChartRef}></canvas>
            </div>
          </div>
        </div>
      </div>

      <div className="row g-3 mb-3">
        <div className="col-12">
          <div className="card p-3">
            <div className="d-flex align-items-center justify-content-between">
              <div className="fw-semibold text-white">Resumo visual</div>
              <div className="text-white-50 small">Estoque e registros de manutenção no período</div>
            </div>
            <div className="mt-3 chart-wrap-mobile" style={{ minHeight: 300 }}>
              <canvas ref={resumoChartRef} style={{ maxHeight: 420 }}></canvas>
            </div>
          </div>
        </div>
      </div>

      {dashModal ? (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-2 p-md-3 dashboard-modal-overlay"
          style={{ zIndex: 1040, background: 'rgba(15, 23, 42, 0.88)', paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
          role="dialog"
          aria-modal="true"
          aria-labelledby={
            dashModal === 'alertas'
              ? 'dash-alertas-manut-titulo'
              : dashModal === 'faturado'
                ? 'dash-faturado-titulo'
                : 'dash-locados-titulo'
          }
          onClick={() => closeDashModal()}
        >
          <div
            className="card shadow-lg w-100"
            style={{ maxWidth: 920, maxHeight: 'min(90vh, 100dvh - 1rem)', overflow: 'auto', background: '#0f172a', border: '1px solid rgba(255,255,255,.12)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-body">
              {dashModal === 'alertas' ? (
                <>
                  <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
                    <div>
                      <h3 className="h5 text-white mb-1" id="dash-alertas-manut-titulo">
                        Manutenções em aberto
                      </h3>
                      <div className="text-white-50 small">
                        Envios sem data de retorno. Registre o retorno ou exclua o registro para remover o alerta.
                      </div>
                    </div>
                    <button type="button" className="btn-close btn-close-white" aria-label="Fechar" onClick={() => closeDashModal()} />
                  </div>

                  {manutErr ? <div className="alert alert-danger border-0 py-2 mb-3 small">{manutErr}</div> : null}

                  {manutencoesAbertas.length === 0 ? (
                    <div className="text-white-50 py-4 text-center">Nenhuma manutenção em aberto.</div>
                  ) : (
                    <div className="table-responsive app-table-scroll">
                      <table className="table table-sm align-middle mb-0 text-white">
                        <thead className="text-white-50 small">
                          <tr>
                            <th>Equipamento</th>
                            <th>Envio</th>
                            <th>Tipo</th>
                            <th>Descrição</th>
                            <th>Retorno</th>
                            <th className="text-end">Ações</th>
                          </tr>
                        </thead>
                        <tbody>
                          {manutencoesAbertas.map((m) => (
                            <tr key={m.id}>
                              <td className="fw-semibold">{nomeEquipPorId.get(m.equipamentoId) ?? m.equipamentoId.slice(0, 8)}</td>
                              <td className="text-nowrap">{m.dataEnvio || '—'}</td>
                              <td>{m.tipo}</td>
                              <td style={{ maxWidth: 220 }}>
                                <span className="small text-white-50" title={m.descricao}>
                                  {m.descricao ? (m.descricao.length > 80 ? `${m.descricao.slice(0, 80)}…` : m.descricao) : '—'}
                                </span>
                              </td>
                              <td style={{ minWidth: 140 }}>
                                <input
                                  type="date"
                                  className="form-control form-control-sm"
                                  value={retornoDatas[m.id] ?? hojeIso}
                                  onChange={(e) => setRetornoDatas((s) => ({ ...s, [m.id]: e.target.value }))}
                                />
                              </td>
                              <td className="text-end text-nowrap">
                                <div className="table-actions-inline">
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    disabled={manutBusyId === m.id}
                                    onClick={() => void onRegistrarRetorno(m)}
                                  >
                                    {manutBusyId === m.id ? '…' : 'Registrar retorno'}
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-outline-danger btn-sm"
                                    disabled={manutBusyId === m.id}
                                    onClick={() => void onExcluirRegistro(m)}
                                  >
                                    Excluir
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              ) : null}

              {dashModal === 'faturado' ? (
                <>
                  <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
                    <div>
                      <h3 className="h5 text-white mb-1" id="dash-faturado-titulo">
                        Faturado no período
                      </h3>
                      <div className="text-white-50 small">
                        Contratos com pagamento FATURADO e data de início entre {inicio} e {fim}. Total: {formatDec(resumo.totalFaturado)}.
                      </div>
                    </div>
                    <button type="button" className="btn-close btn-close-white" aria-label="Fechar" onClick={() => closeDashModal()} />
                  </div>
                  {contratosFaturadosLista.length === 0 ? (
                    <div className="text-white-50 py-4 text-center">Nenhum contrato faturado com início neste período.</div>
                  ) : (
                    <div className="table-responsive app-table-scroll">
                      <table className="table table-sm align-middle mb-0 text-white">
                        <thead className="text-white-50 small">
                          <tr>
                            <th>Documento</th>
                            <th>Cliente</th>
                            <th className="text-nowrap">Início</th>
                            <th className="text-end text-nowrap">Valor (R$)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {contratosFaturadosLista.map((c) => (
                            <tr key={c.id}>
                              <td className="text-nowrap">{c.codigoDocumento ?? c.numeroSequencial ?? c.id.slice(0, 8)}</td>
                              <td>{c.clienteNome ?? '—'}</td>
                              <td className="text-nowrap">{c.dataInicio}</td>
                              <td className="text-end text-nowrap">{formatDec(Number(c.valorTotal ?? 0))}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              ) : null}

              {dashModal === 'locados' ? (
                <>
                  <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
                    <div>
                      <h3 className="h5 text-white mb-1" id="dash-locados-titulo">
                        Equipamentos locados
                      </h3>
                      <div className="text-white-50 small">
                        Por item de estoque (fora de manutenção): unidades locadas = estoque − disponível. Total de unidades:{' '}
                        {resumo.equipamentosLocados}.
                      </div>
                    </div>
                    <button type="button" className="btn-close btn-close-white" aria-label="Fechar" onClick={() => closeDashModal()} />
                  </div>
                  {locadosPorEquip.length === 0 ? (
                    <div className="text-white-50 py-4 text-center">Nenhuma unidade locada no momento.</div>
                  ) : (
                    <div className="table-responsive app-table-scroll">
                      <table className="table table-sm align-middle mb-0 text-white">
                        <thead className="text-white-50 small">
                          <tr>
                            <th>Equipamento</th>
                            <th className="text-end text-nowrap">Locados</th>
                            <th className="text-end text-nowrap d-none d-sm-table-cell">Estoque</th>
                            <th className="text-end text-nowrap d-none d-sm-table-cell">Disp.</th>
                          </tr>
                        </thead>
                        <tbody>
                          {locadosPorEquip.map((r) => (
                            <tr key={r.id}>
                              <td className="fw-semibold">{r.nome}</td>
                              <td className="text-end text-nowrap">{r.locados}</td>
                              <td className="text-end text-nowrap d-none d-sm-table-cell">{r.estoque}</td>
                              <td className="text-end text-nowrap d-none d-sm-table-cell">{r.disponivel}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
