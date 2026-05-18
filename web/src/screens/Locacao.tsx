import React, { useEffect, useMemo, useState } from 'react';
import {
  Contrato,
  LinhaEquipamento,
  PeriodoLocacao,
  StatusPagamento,
  codigoDocumentoPublico,
  criarContrato,
  criarOrcamento,
  getContrato,
  labelStatusPagamento,
  listClientes,
  listEquipamentosDisponiveis,
  listEquipamentosParaModalLocacao,
  renderTextoContrato,
  subscribeContratos
} from '../data/locacao';
import { defaultModeloContrato, getAppConfig } from '../data/config';
import {
  buildContratoPdfHtml,
  buildOrcamentoPdfHtml,
  openPrintHtml,
  resolveTextoContratoPdf,
  resolveTextoOrcamentoPdf
} from '../util/pdf';

function parseNum(v: any) {
  const s = String(v ?? '').trim();
  if (!s) return 0;
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

function daysBetween(a: string, b: string) {
  if (!a || !b) return 0;
  const da = new Date(a + 'T00:00:00');
  const db = new Date(b + 'T00:00:00');
  const ms = db.getTime() - da.getTime();
  const days = Math.ceil(ms / (24 * 60 * 60 * 1000));
  return Math.max(1, days);
}

function blocks(days: number, len: number) {
  return Math.max(1, Math.ceil(days / len));
}

function priceOne(item: any, periodo: PeriodoLocacao, days: number) {
  const diaria = parseNum(item.precoDiaria);
  const semana = parseNum(item.precoSemana);
  const quinzena = parseNum(item.precoQuinzena);
  const mensal = parseNum(item.precoMensal);
  const d = Math.max(1, days);
  switch (periodo) {
    case 'DIARIA':
      return diaria > 0 ? diaria * d : 0;
    case 'SEMANA':
      if (semana > 0) return semana * blocks(d, 7);
      return diaria > 0 ? diaria * d : 0;
    case 'QUINZENA':
      if (quinzena > 0) return quinzena * blocks(d, 15);
      return diaria > 0 ? diaria * d : 0;
    case 'MENSAL':
      if (mensal > 0) return mensal * blocks(d, 30);
      return diaria > 0 ? diaria * d : 0;
    default:
      return diaria > 0 ? diaria * d : 0;
  }
}

export function Locacao({
  uid,
  seedOrcamentoId,
  onSeedOrcamentoConsumed,
  seedClienteId,
  onSeedClienteConsumed,
  onAbrirContratoParaEdicao,
  onAposCriarContrato
}: {
  uid: string;
  seedOrcamentoId?: string | null;
  onSeedOrcamentoConsumed?: () => void;
  seedClienteId?: string | null;
  onSeedClienteConsumed?: () => void;
  onAbrirContratoParaEdicao?: (contratoId: string) => void;
  /** Após salvar com sucesso na aba Locação, navegar para Contratos com este ID em destaque. */
  onAposCriarContrato?: (contratoId: string) => void;
}) {
  const [busca, setBusca] = useState('');
  const [itens, setItens] = useState<Contrato[]>([]);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => subscribeContratos(uid, busca, setItens), [uid, busca]);

  useEffect(() => {
    if (!seedOrcamentoId) return;
    let cancelled = false;
    (async () => {
      const o = await getContrato(uid, seedOrcamentoId);
      if (cancelled) return;
      if (!o || o.tipo !== 'ORCAMENTO') {
        setErr('Orçamento não encontrado.');
        onSeedOrcamentoConsumed?.();
        return;
      }
      const extra = (o.linhas ?? []).map((l) => l.equipamentoId).filter(Boolean);
      setErr(null);
      try {
        const [cs, es] = await Promise.all([listClientes(uid), listEquipamentosParaModalLocacao(uid, extra)]);
        if (cancelled) return;
        setClientes(cs);
        setEquipamentos(es);
        const init: Record<string, { checked: boolean; qtd: number }> = {};
        for (const e of es) init[e.id] = { checked: false, qtd: 1 };
        for (const l of o.linhas ?? []) {
          if (init[l.equipamentoId]) {
            init[l.equipamentoId] = { checked: true, qtd: Math.max(1, l.qtd) };
          }
        }
        setSelected(init);
        setFiltroEquip('');
        setClienteId(o.clienteId ?? '');
        setDataInicio(o.dataInicio);
        setDataFim(o.dataFim);
        setPeriodo(o.periodoLocacao);
        setValorTotal(Number(o.valorTotal ?? 0));
        setStatusPagamento('A_RECEBER');
        requestAnimationFrame(() => {
          const el = document.getElementById('novoContratoModal');
          const bs = (window as any).bootstrap?.Modal?.getOrCreateInstance(el);
          bs?.show();
        });
      } catch (e: any) {
        if (!cancelled) setErr(e?.message ?? 'Falha ao preparar locação.');
      }
      if (!cancelled) onSeedOrcamentoConsumed?.();
    })();
    return () => {
      cancelled = true;
    };
  }, [seedOrcamentoId, uid, onSeedOrcamentoConsumed]);

  useEffect(() => {
    if (!seedClienteId) return;
    let cancelled = false;
    (async () => {
      setErr(null);
      try {
        const [cs, es] = await Promise.all([listClientes(uid), listEquipamentosDisponiveis(uid)]);
        if (cancelled) return;
        setClientes(cs);
        setEquipamentos(es);
        const init: Record<string, { checked: boolean; qtd: number }> = {};
        for (const e of es) init[e.id] = { checked: false, qtd: 1 };
        setSelected(init);
        setFiltroEquip('');
        setClienteId(seedClienteId);
        const today = new Date().toISOString().slice(0, 10);
        setDataInicio(today);
        setDataFim(today);
        setPeriodo('DIARIA');
        setStatusPagamento('A_RECEBER');
        setValorTotal(0);
        requestAnimationFrame(() => {
          const el = document.getElementById('novoContratoModal');
          const bs = (window as any).bootstrap?.Modal?.getOrCreateInstance(el);
          bs?.show();
        });
      } catch (e: any) {
        if (!cancelled) setErr(e?.message ?? 'Falha ao abrir locação com este cliente.');
      }
      if (!cancelled) onSeedClienteConsumed?.();
    })();
    return () => {
      cancelled = true;
    };
  }, [seedClienteId, uid, onSeedClienteConsumed]);

  // modal data
  const [clientes, setClientes] = useState<{ id: string; nome: string; documento: string }[]>([]);
  const [equipamentos, setEquipamentos] = useState<
    {
      id: string;
      nome: string;
      quantidadeDisponivel: number;
      precoDiaria?: number | null;
      precoSemana?: number | null;
      precoQuinzena?: number | null;
      precoMensal?: number | null;
    }[]
  >([]);

  const [clienteId, setClienteId] = useState('');
  const [dataInicio, setDataInicio] = useState(() => new Date().toISOString().slice(0, 10));
  const [dataFim, setDataFim] = useState(() => new Date().toISOString().slice(0, 10));
  const [periodo, setPeriodo] = useState<PeriodoLocacao>('DIARIA');
  const [statusPagamento, setStatusPagamento] = useState<StatusPagamento>('A_RECEBER');
  const [filtroEquip, setFiltroEquip] = useState('');
  const [selected, setSelected] = useState<Record<string, { checked: boolean; qtd: number }>>({});
  const [valorTotal, setValorTotal] = useState(0);
  const [saving, setSaving] = useState(false);
  const [resumoContratoOpen, setResumoContratoOpen] = useState(false);
  const [taxaEntregaNum, setTaxaEntregaNum] = useState(0);
  /** Vencimento para pagamento (yyyy-mm-dd), definido pelo locador no resumo */
  const [dataVencPagamentoResumo, setDataVencPagamentoResumo] = useState('');
  const [modeloClausulasResumo, setModeloClausulasResumo] = useState(defaultModeloContrato);

  const days = useMemo(() => daysBetween(dataInicio, dataFim), [dataInicio, dataFim]);

  const equipFiltered = useMemo(() => {
    const q = filtroEquip.trim().toLowerCase();
    if (!q) return equipamentos;
    return equipamentos.filter((e) => e.nome.toLowerCase().includes(q));
  }, [equipamentos, filtroEquip]);

  const linhas = useMemo((): LinhaEquipamento[] => {
    const out: LinhaEquipamento[] = [];
    for (const e of equipamentos) {
      const sel = selected[e.id];
      if (!sel?.checked) continue;
      const qtd = Math.max(1, Number(sel.qtd || 1));
      out.push({
        equipamentoId: e.id,
        nome: e.nome,
        qtd,
        precoDiaria: e.precoDiaria ?? null,
        precoSemana: e.precoSemana ?? null,
        precoQuinzena: e.precoQuinzena ?? null,
        precoMensal: e.precoMensal ?? null
      });
    }
    return out;
  }, [equipamentos, selected]);

  useEffect(() => {
    let total = 0;
    for (const l of linhas) {
      const item = equipamentos.find((x) => x.id === l.equipamentoId);
      if (!item) continue;
      total += priceOne(item, periodo, days) * l.qtd;
    }
    setValorTotal(Number(total.toFixed(2)));
  }, [linhas, periodo, days, equipamentos]);

  const linhasDetalhe = useMemo(() => {
    return linhas.map((l) => {
      const item = equipamentos.find((x) => x.id === l.equipamentoId);
      const unit = item ? priceOne(item, periodo, days) : 0;
      const valorLinha = Number((unit * l.qtd).toFixed(2));
      return { linha: l, valorLinha };
    });
  }, [linhas, equipamentos, periodo, days]);

  /** Bloqueia "Criar contrato" se a quantidade pedida exceder o disponível em estoque. */
  const estoqueOkParaContrato = useMemo(() => {
    for (const l of linhas) {
      const eq = equipamentos.find((x) => x.id === l.equipamentoId);
      if (!eq) continue;
      const disp = Math.max(0, Number(eq.quantidadeDisponivel ?? 0));
      if (l.qtd > disp) return false;
    }
    return true;
  }, [linhas, equipamentos]);

  const totalComTaxa = useMemo(() => {
    const loc = Number(valorTotal) || 0;
    const tx = Math.max(0, Number(taxaEntregaNum) || 0);
    return Number((loc + tx).toFixed(2));
  }, [valorTotal, taxaEntregaNum]);

  const textoContratoPreview = useMemo(() => {
    if (!resumoContratoOpen) return '';
    const cli = clientes.find((c) => c.id === clienteId);
    const tx = Math.max(0, Number(taxaEntregaNum) || 0);
    const vt = Number((valorTotal + tx).toFixed(2));
    const mock: Contrato = {
      id: 'preview',
      tipo: 'CONTRATO',
      clienteId,
      clienteNome: cli?.nome ?? null,
      clienteDocumento: cli?.documento ?? null,
      dataInicio,
      dataFim,
      periodoLocacao: periodo,
      valorTotal: vt,
      valorLocacao: valorTotal,
      taxaEntrega: tx,
      statusPagamento,
      linhas,
      codigoDocumento: '(gerado ao salvar)',
      numeroSequencial: null,
      dataVencimentoPagamento: dataVencPagamentoResumo.trim() || null
    };
    const base =
      modeloClausulasResumo && modeloClausulasResumo.trim().length > 0 ? modeloClausulasResumo : defaultModeloContrato;
    return renderTextoContrato(base, mock);
  }, [
    resumoContratoOpen,
    clienteId,
    clientes,
    valorTotal,
    dataInicio,
    dataFim,
    periodo,
    modeloClausulasResumo,
    linhas,
    statusPagamento,
    taxaEntregaNum,
    dataVencPagamentoResumo
  ]);

  async function abrirResumoContrato() {
    if (!clienteId) {
      alert('Selecione um cliente para criar o contrato.');
      return;
    }
    if (linhas.length === 0) {
      alert('Selecione ao menos 1 equipamento.');
      return;
    }
    if (!estoqueOkParaContrato) {
      alert('Quantidade de estoque do produto não disponível.');
      return;
    }
    setErr(null);
    try {
      const cfg = await getAppConfig(uid);
      setModeloClausulasResumo(cfg.modeloContrato?.trim() ? cfg.modeloContrato! : defaultModeloContrato);
      setTaxaEntregaNum(0);
      setDataVencPagamentoResumo(dataFim);
      setResumoContratoOpen(true);
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao preparar resumo do contrato.');
    }
  }

  async function openModal() {
    setErr(null);
    try {
      const [cs, es] = await Promise.all([listClientes(uid), listEquipamentosDisponiveis(uid)]);
      setClientes(cs);
      setEquipamentos(es);
      const init: Record<string, { checked: boolean; qtd: number }> = {};
      for (const e of es) init[e.id] = { checked: false, qtd: 1 };
      setSelected(init);
      setFiltroEquip('');
      setValorTotal(0);
      setClienteId('');
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao carregar dados.');
    }
  }

  async function imprimirPdf(c: Contrato) {
    const geradoEm = new Date().toLocaleString('pt-BR');
    try {
      if (c.tipo === 'ORCAMENTO') {
        const texto = await resolveTextoOrcamentoPdf(uid, c);
        openPrintHtml(`Orçamento ${codigoDocumentoPublico(c)}`, buildOrcamentoPdfHtml(c, texto, geradoEm));
      } else {
        const texto = await resolveTextoContratoPdf(uid, c);
        openPrintHtml(`Contrato ${codigoDocumentoPublico(c)}`, buildContratoPdfHtml(c, texto, geradoEm));
      }
    } catch (e: any) {
      alert(e?.message ?? 'Falha ao montar PDF.');
    }
  }

  async function onOrcamento() {
    if (linhas.length === 0) {
      alert('Selecione ao menos 1 equipamento.');
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      await criarOrcamento({
        uid,
        clienteId: clienteId || null,
        dataInicio,
        dataFim,
        periodoLocacao: periodo,
        valorTotal,
        linhas
      });
      closeModal();
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao gerar orçamento.');
    } finally {
      setSaving(false);
    }
  }

  async function confirmarContrato() {
    setSaving(true);
    setErr(null);
    try {
      const novoId = await criarContrato({
        uid,
        clienteId,
        dataInicio,
        dataFim,
        periodoLocacao: periodo,
        valorLocacao: valorTotal,
        taxaEntrega: Math.max(0, Number(taxaEntregaNum) || 0),
        statusPagamento,
        linhas,
        dataVencimentoPagamento: dataVencPagamentoResumo.trim() || null
      });
      setResumoContratoOpen(false);
      closeModal();
      onAposCriarContrato?.(novoId);
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao criar contrato.');
    } finally {
      setSaving(false);
    }
  }

  function closeModal() {
    setResumoContratoOpen(false);
    const el = document.getElementById('novoContratoModal');
    const anyWin = window as any;
    if (el && anyWin.bootstrap?.Modal) {
      anyWin.bootstrap.Modal.getOrCreateInstance(el).hide();
    }
  }

  return (
    <>
      <div className="d-flex flex-column flex-lg-row flex-wrap align-items-stretch align-items-lg-center justify-content-between gap-2 mb-3">
        <div>
          <h2 className="text-white mb-1">Locação</h2>
          <div className="text-white-50">Criar contrato, orçamento e gerenciar ativos</div>
        </div>
        <div className="d-flex flex-column flex-sm-row flex-wrap gap-2 align-items-stretch w-100 w-lg-auto">
          <div className="d-flex flex-column flex-sm-row gap-2 flex-grow-1">
            <input
              className="form-control flex-grow-1"
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Cliente ou CPF/CNPJ..."
            />
            <button className="btn btn-primary d-inline-flex align-items-center justify-content-center" type="button">
              <i className="bi bi-search me-1"></i>Buscar
            </button>
          </div>
          <button
            className="btn btn-outline-light d-inline-flex align-items-center justify-content-center text-wrap"
            type="button"
            data-bs-toggle="modal"
            data-bs-target="#novoContratoModal"
            onClick={() => void openModal()}
          >
            <i className="bi bi-file-earmark-plus me-1"></i>Novo contrato / Orçamento
          </button>
        </div>
      </div>

      <div className="card p-2 p-lg-3">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div className="fw-semibold text-white">Contratos</div>
          <div className="text-white-50 small">Total: {itens.length}</div>
        </div>

        <div className="d-lg-none mt-3">
          {itens.length === 0 ? (
            <div className="text-white-50 text-center py-4">Nenhum contrato ainda.</div>
          ) : (
            itens.map((c) => (
              <div key={`lc-${c.id}`} className="app-mobile-card mb-2">
                <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                  <div className="min-w-0">
                    <div className="app-mobile-label">{c.tipo === 'ORCAMENTO' ? 'Orçamento' : 'Contrato'}</div>
                    <div className="fw-bold">{codigoDocumentoPublico(c)}</div>
                  </div>
                  <div className="app-mobile-actions d-flex flex-wrap gap-1 justify-content-end flex-shrink-0">
                    <button
                      className="btn btn-outline-primary btn-sm"
                      type="button"
                      title="Abrir na aba Contratos"
                      onClick={() => onAbrirContratoParaEdicao?.(c.id)}
                    >
                      <i className="bi bi-pencil-square me-1"></i>Editar
                    </button>
                    <button className="btn btn-outline-primary btn-sm" type="button" onClick={() => void imprimirPdf(c)}>
                      <i className="bi bi-filetype-pdf me-1"></i>PDF
                    </button>
                  </div>
                </div>
                <div className="mb-2">
                  <div className="app-mobile-label">Cliente</div>
                  <div className="fw-semibold text-break">{c.clienteNome ?? '—'}</div>
                </div>
                <div className="row g-2 small">
                  <div className="col-12">
                    <div className="app-mobile-label">Período</div>
                    <div>
                      {c.dataInicio} → {c.dataFim}
                    </div>
                  </div>
                  <div className="col-6">
                    <div className="app-mobile-label">Cobrança</div>
                    <div>{c.periodoLocacao ?? '—'}</div>
                  </div>
                  <div className="col-6">
                    <div className="app-mobile-label">Valor (R$)</div>
                    <div>{Number(c.valorTotal ?? 0).toFixed(2)}</div>
                  </div>
                  <div className="col-6">
                    <div className="app-mobile-label">Venc. pag.</div>
                    <div>{c.tipo === 'CONTRATO' ? c.dataVencimentoPagamento ?? '—' : '—'}</div>
                  </div>
                  <div className="col-6">
                    <div className="app-mobile-label">Equip. (qtd)</div>
                    <div>{c.linhas?.reduce((acc, l) => acc + (l.qtd ?? 0), 0) ?? 0}</div>
                  </div>
                  <div className="col-12">
                    <div className="app-mobile-label">Pagamento / tipo</div>
                    <div className="d-flex flex-wrap gap-1 align-items-center">
                      {c.tipo === 'ORCAMENTO' ? (
                        <span className="badge text-bg-secondary">Orçamento</span>
                      ) : (
                        <span
                          className={`badge ${
                            c.statusPagamento === 'FATURADO'
                              ? 'text-bg-success'
                              : c.statusPagamento === 'ATRASADO'
                                ? 'text-bg-danger'
                                : 'text-bg-warning text-dark'
                          }`}
                        >
                          {labelStatusPagamento(c.statusPagamento)}
                        </span>
                      )}
                      {c.tipo === 'ORCAMENTO' ? (
                        <span className="badge text-bg-secondary">ORÇAMENTO</span>
                      ) : (
                        <span className={`badge ${c.encerrado ? 'text-bg-secondary' : 'text-bg-success'}`}>{c.encerrado ? 'ENCERRADO' : 'ATIVO'}</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="d-none d-lg-block table-responsive app-table-scroll mt-3">
          <table className="table table-sm align-middle table-solid table-sticky-actions mb-0">
            <thead>
              <tr>
                <th>#</th>
                <th>Cliente</th>
                <th>Período</th>
                <th>Cobrança</th>
                <th>Valor</th>
                <th>Venc. pag.</th>
                <th>Pagamento</th>
                <th>Equipamentos</th>
                <th>Status</th>
                <th className="text-end">Ações</th>
              </tr>
            </thead>
            <tbody>
              {itens.map((c) => (
                <tr key={c.id}>
                  <td>{codigoDocumentoPublico(c)}</td>
                  <td>{c.clienteNome ?? '—'}</td>
                  <td>
                    {c.dataInicio} → {c.dataFim}
                  </td>
                  <td>{c.periodoLocacao ?? '—'}</td>
                  <td>{Number(c.valorTotal ?? 0).toFixed(2)}</td>
                  <td className="text-nowrap small">
                    {c.tipo === 'CONTRATO' ? c.dataVencimentoPagamento ?? '—' : '—'}
                  </td>
                  <td>
                    {c.tipo === 'ORCAMENTO' ? (
                      <span className="badge text-bg-secondary">Orçamento</span>
                    ) : (
                      <span
                        className={`badge ${
                          c.statusPagamento === 'FATURADO'
                            ? 'text-bg-success'
                            : c.statusPagamento === 'ATRASADO'
                              ? 'text-bg-danger'
                              : 'text-bg-warning text-dark'
                        }`}
                      >
                        {labelStatusPagamento(c.statusPagamento)}
                      </span>
                    )}
                  </td>
                  <td>{c.linhas?.reduce((acc, l) => acc + (l.qtd ?? 0), 0) ?? 0}</td>
                  <td>
                    {c.tipo === 'ORCAMENTO' ? (
                      <span className="badge text-bg-secondary">ORÇAMENTO</span>
                    ) : (
                      <span className={`badge ${c.encerrado ? 'text-bg-secondary' : 'text-bg-success'}`}>
                        {c.encerrado ? 'ENCERRADO' : 'ATIVO'}
                      </span>
                    )}
                  </td>
                  <td className="text-end">
                    <div className="table-actions-inline">
                      <button
                        className="btn btn-outline-light btn-sm d-inline-flex align-items-center"
                        type="button"
                        title="Abrir na aba Contratos para editar texto, pagamento e PDF"
                        onClick={() => onAbrirContratoParaEdicao?.(c.id)}
                      >
                        <i className="bi bi-pencil-square me-1"></i>Editar
                      </button>
                      <button
                        className="btn btn-outline-light btn-sm d-inline-flex align-items-center"
                        type="button"
                        onClick={() => imprimirPdf(c)}
                      >
                        <i className="bi bi-filetype-pdf me-1"></i>PDF
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {itens.length === 0 ? (
                <tr>
                  <td colSpan={10} className="text-center text-white-50 py-4">
                    Nenhum contrato ainda.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      {err && !resumoContratoOpen ? <div className="alert alert-danger border-0 mt-3 mb-0">{err}</div> : null}

      <div className="modal fade" id="novoContratoModal" tabIndex={-1} aria-hidden="true">
        <div className="modal-dialog modal-xl modal-dialog-centered">
          <div
            className="modal-content"
            style={{ background: '#0f172a', color: 'rgba(255,255,255,.92)', border: '1px solid rgba(255,255,255,.12)' }}
          >
            <div className="modal-header border-0">
              <div>
                <div className="fw-semibold">Contrato ou orçamento</div>
                <div className="text-white-50 small">
                  Informe a quantidade por equipamento; o total multiplica preço × período × quantidade.
                </div>
              </div>
              <button type="button" className="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Fechar"></button>
            </div>
            <div className="modal-body pt-0">
              <form onSubmit={(e) => e.preventDefault()}>
                <div className="row g-2">
                  <div className="col-12 col-lg-6">
                    <label className="form-label text-white-50 small">Cliente</label>
                    <select className="form-select" value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
                      <option value="">Selecione...</option>
                      {clientes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nome} ({c.documento})
                        </option>
                      ))}
                    </select>
                    <div className="text-white-50 small mt-1">Obrigatório para contrato; opcional para orçamento.</div>
                  </div>
                  <div className="col-6 col-lg-3">
                    <label className="form-label text-white-50 small">Início</label>
                    <input className="form-control" type="date" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} required />
                  </div>
                  <div className="col-6 col-lg-3">
                    <label className="form-label text-white-50 small">Fim</label>
                    <input className="form-control" type="date" value={dataFim} onChange={(e) => setDataFim(e.target.value)} required />
                  </div>
                  <div className="col-12 col-lg-4">
                    <label className="form-label text-white-50 small">Forma de cobrança</label>
                    <select className="form-select" value={periodo} onChange={(e) => setPeriodo(e.target.value as any)}>
                      <option value="DIARIA">DIARIA</option>
                      <option value="SEMANA">SEMANA</option>
                      <option value="QUINZENA">QUINZENA</option>
                      <option value="MENSAL">MENSAL</option>
                    </select>
                  </div>
                  <div className="col-6 col-lg-4">
                    <label className="form-label text-white-50 small">Valor da locação (equipamentos)</label>
                    <input className="form-control" type="number" step="0.01" min="0" value={valorTotal} readOnly />
                  </div>
                  <div className="col-6 col-lg-4">
                    <label className="form-label text-white-50 small">Pagamento</label>
                    <select className="form-select" value={statusPagamento} onChange={(e) => setStatusPagamento(e.target.value as any)}>
                      <option value="A_RECEBER">A_RECEBER</option>
                      <option value="FATURADO">FATURADO</option>
                      <option value="ATRASADO">ATRASADO</option>
                    </select>
                  </div>
                  <div className="col-12">
                    <label className="form-label text-white-50 small">Filtrar equipamentos</label>
                    <input className="form-control mb-2" type="search" value={filtroEquip} onChange={(e) => setFiltroEquip(e.target.value)} placeholder="Digite parte do nome..." />
                    <label className="form-label text-white-50 small">Equipamentos (disponíveis)</label>
                    <div className="row g-2" style={{ maxHeight: 420, overflow: 'auto', paddingRight: 4 }}>
                      {equipFiltered.map((e) => {
                        const sel = selected[e.id] ?? { checked: false, qtd: 1 };
                        return (
                          <div className="col-12 col-md-6 col-xl-4" key={e.id}>
                            <div className="card p-3 h-100 d-flex flex-row gap-2 align-items-start">
                              <input
                                className="form-check-input mt-1 flex-shrink-0"
                                type="checkbox"
                                checked={sel.checked}
                                onChange={(ev) =>
                                  setSelected((s) => ({ ...s, [e.id]: { checked: ev.target.checked, qtd: s[e.id]?.qtd ?? 1 } }))
                                }
                              />
                              <div className="flex-grow-1">
                                <div className="fw-semibold">{e.nome}</div>
                                <div className="text-white-50 small">
                                  Disp.: <span className="text-white">{e.quantidadeDisponivel}</span> • Diária:{' '}
                                  <span className="text-white">{e.precoDiaria != null ? Number(e.precoDiaria).toFixed(2) : '—'}</span>
                                </div>
                                <div className="text-white-50 small">
                                  Sem.: <span className="text-white">{e.precoSemana != null ? Number(e.precoSemana).toFixed(2) : '—'}</span> •
                                  Quinz.: <span className="text-white">{e.precoQuinzena != null ? Number(e.precoQuinzena).toFixed(2) : '—'}</span> •
                                  Mens.: <span className="text-white">{e.precoMensal != null ? Number(e.precoMensal).toFixed(2) : '—'}</span>
                                </div>
                                <div className="mt-2 d-flex align-items-center gap-2 flex-wrap">
                                  <label className="text-white-50 small mb-0">Qtd</label>
                                  <input
                                    className="form-control form-control-sm"
                                    type="number"
                                    min={1}
                                    max={e.quantidadeDisponivel}
                                    value={sel.qtd}
                                    onChange={(ev) =>
                                      setSelected((s) => ({
                                        ...s,
                                        [e.id]: { checked: s[e.id]?.checked ?? false, qtd: Math.max(1, Number(ev.target.value || 1)) }
                                      }))
                                    }
                                    style={{ width: '5.5rem' }}
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      {equipFiltered.length === 0 ? (
                        <div className="col-12">
                          <div className="text-white-50">Nenhum equipamento disponível no momento.</div>
                        </div>
                      ) : null}
                    </div>
                    <div className="text-white-50 small mt-2">
                      Forma: {periodo} — {days} dia(s) — Total: R$ {valorTotal.toFixed(2).replace('.', ',')}
                    </div>
                    {!estoqueOkParaContrato && linhas.length > 0 ? (
                      <div className="alert alert-warning border-0 mt-2 mb-0 py-2 small">
                        Quantidade de estoque do produto não disponível. Ajuste as quantidades ou remova itens sem saldo.
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="mt-3 d-flex gap-2 justify-content-end flex-wrap">
                  <button className="btn btn-outline-light" type="button" data-bs-dismiss="modal" disabled={saving}>
                    Cancelar
                  </button>
                  <button
                    className="btn btn-outline-info"
                    type="button"
                    disabled={saving}
                    onClick={() => void onOrcamento()}
                  >
                    <i className="bi bi-calculator me-1"></i>Orçamento
                  </button>
                  <button
                    className="btn btn-primary"
                    type="button"
                    disabled={saving || !estoqueOkParaContrato}
                    title={!estoqueOkParaContrato ? 'Estoque insuficiente para um ou mais itens' : undefined}
                    onClick={() => void abrirResumoContrato()}
                  >
                    <i className="bi bi-file-earmark-plus me-1"></i>Criar contrato
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>

      {resumoContratoOpen ? (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-2 p-md-3"
          style={{
            zIndex: 2000,
            background: 'rgba(15, 23, 42, 0.92)',
            backdropFilter: 'blur(4px)'
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="resumoContratoTitulo"
        >
          <div
            className="card shadow-lg w-100"
            style={{ maxWidth: 1120, maxHeight: '94vh', overflow: 'auto', background: '#0f172a', color: 'rgba(255,255,255,.92)', border: '1px solid rgba(255,255,255,.12)' }}
          >
            <div className="card-body">
              <div className="d-flex flex-wrap align-items-start justify-content-between gap-2 mb-2">
                <div>
                  <h3 className="h5 text-white mb-1" id="resumoContratoTitulo">
                    Resumo do contrato
                  </h3>
                  <div className="text-white-50 small">Revise dados, cláusulas e valores antes de salvar.</div>
                </div>
                <button type="button" className="btn-close btn-close-white" aria-label="Fechar" onClick={() => setResumoContratoOpen(false)} />
              </div>

              {err ? <div className="alert alert-danger border-0 mb-3 py-2">{err}</div> : null}

              <div className="row g-4">
                <div className="col-12 col-xl-7">
                  {(() => {
                    const cli = clientes.find((c) => c.id === clienteId);
                    return (
                      <div className="border border-secondary rounded-3 p-3 mb-3">
                        <div className="fw-semibold text-white mb-2">Cliente</div>
                        <div className="row g-2 small">
                          <div className="col-sm-6">
                            <span className="text-white-50 d-block">Nome</span>
                            <span className="text-white">{cli?.nome ?? '—'}</span>
                          </div>
                          <div className="col-sm-6">
                            <span className="text-white-50 d-block">Documento</span>
                            <span className="text-white">{cli?.documento ?? '—'}</span>
                          </div>
                          <div className="col-sm-4">
                            <span className="text-white-50 d-block">Início</span>
                            <span className="text-white">{dataInicio}</span>
                          </div>
                          <div className="col-sm-4">
                            <span className="text-white-50 d-block">Fim</span>
                            <span className="text-white">{dataFim}</span>
                          </div>
                          <div className="col-sm-4">
                            <span className="text-white-50 d-block">Cobrança</span>
                            <span className="text-white">{periodo}</span>
                          </div>
                          <div className="col-12">
                            <span className="text-white-50 d-block">Pagamento</span>
                            <span className="text-white">{statusPagamento}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="fw-semibold text-white mb-2">Equipamentos e valores</div>
                  <div className="table-responsive app-table-scroll-sm mb-3 border border-secondary rounded-3">
                    <table className="table table-sm align-middle mb-0 text-white">
                      <thead className="table-light">
                        <tr className="small">
                          <th className="text-dark">Equipamento</th>
                          <th className="text-end text-dark">Qtd</th>
                          <th className="text-end text-dark">Valor (período)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {linhasDetalhe.map(({ linha, valorLinha }) => (
                          <tr key={linha.equipamentoId}>
                            <td>{linha.nome}</td>
                            <td className="text-end">{linha.qtd}</td>
                            <td className="text-end text-nowrap">R$ {valorLinha.toFixed(2).replace('.', ',')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="row g-2 g-lg-3 align-items-end">
                    <div className="col-12 col-sm-4">
                      <label className="form-label text-white-50 small mb-1">Valor da locação</label>
                      <input className="form-control text-end" type="text" readOnly tabIndex={-1} value={`R$ ${valorTotal.toFixed(2).replace('.', ',')}`} />
                    </div>
                    <div className="col-12 col-sm-4" style={{ position: 'relative', zIndex: 2 }}>
                      <label className="form-label text-white-50 small mb-1" htmlFor="taxa-entrega-input">
                        Taxa de entrega (R$)
                      </label>
                      <input
                        id="taxa-entrega-input"
                        className="form-control text-end"
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min={0}
                        enterKeyHint="done"
                        autoComplete="off"
                        name="taxa-entrega"
                        style={{ fontSize: 'max(16px, 1rem)' }}
                        value={Number.isFinite(taxaEntregaNum) ? taxaEntregaNum : 0}
                        onChange={(e) =>
                          setTaxaEntregaNum(e.target.value === '' ? 0 : Math.max(0, Number(e.target.value)))
                        }
                      />
                    </div>
                    <div className="col-12 col-sm-4">
                      <label className="form-label text-white-50 small mb-1">Total do contrato</label>
                      <input
                        className="form-control text-end fw-semibold"
                        type="text"
                        readOnly
                        tabIndex={-1}
                        value={`R$ ${totalComTaxa.toFixed(2).replace('.', ',')}`}
                      />
                    </div>
                    <div className="col-12 col-md-6">
                      <label className="form-label text-white-50 small mb-1" htmlFor="data-venc-pag-resumo">
                        Vencimento do pagamento
                      </label>
                      <input
                        id="data-venc-pag-resumo"
                        className="form-control"
                        type="date"
                        inputMode="numeric"
                        autoComplete="off"
                        value={dataVencPagamentoResumo}
                        onChange={(e) => setDataVencPagamentoResumo(e.target.value)}
                      />
                      <div className="text-white-50 small mt-1">
                        Data limite definida pelo locador; aparece no contrato e PDFs. Após esta data, pagamento pendente pode ser marcado como atrasado automaticamente.
                      </div>
                    </div>
                  </div>
                </div>

                <div className="col-12 col-xl-5">
                  <div className="fw-semibold text-white mb-2">Texto do contrato (modelo em Configurações)</div>
                  <div
                    className="border border-secondary rounded-3 p-3 small font-monospace text-white-50"
                    style={{ maxHeight: 420, overflow: 'auto', whiteSpace: 'pre-wrap' }}
                  >
                    {textoContratoPreview}
                  </div>
                  <div className="text-white-50 small mt-2">
                    O número do contrato e o texto final são gravados ao confirmar; o código exibido como “gerado ao salvar” será substituído pelo sequencial real.
                  </div>
                </div>
              </div>

              <div className="d-flex flex-wrap justify-content-end gap-2 mt-4 pt-3 border-top border-secondary">
                <button type="button" className="btn btn-outline-light" disabled={saving} onClick={() => setResumoContratoOpen(false)}>
                  Voltar
                </button>
                <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void confirmarContrato()}>
                  {saving ? 'Salvando…' : 'Confirmar e salvar contrato'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

