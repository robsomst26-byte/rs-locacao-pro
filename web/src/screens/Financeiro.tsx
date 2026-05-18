import React, { useEffect, useMemo, useState } from 'react';
import type { Contrato, StatusPagamento } from '../data/locacao';
import {
  codigoDocumentoPublico,
  labelStatusPagamento,
  subscribeContratosCollection,
  excluirContrato,
  excluirOrcamento
} from '../data/locacao';
import {
  createCustoMensal,
  createInvestimento,
  deleteCustoMensal,
  deleteInvestimento,
  filterContratosPeriodo,
  filterOrcamentosPeriodo,
  subscribeCustosMensais,
  subscribeInvestimentos,
  sumManutencaoPeriodo,
  type CustoMensal,
  type Investimento
} from '../data/financeiro';
import { getAppConfig, saveAppConfig } from '../data/config';
import { buildContratoPdfHtml, openPrintHtml, resolveTextoContratoPdf } from '../util/pdf';

function defaultRange() {
  const fim = new Date();
  const ini = new Date(fim);
  ini.setDate(ini.getDate() - 30);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return { ini: iso(ini), fim: iso(fim) };
}

export function Financeiro({ uid }: { uid: string }) {
  const { ini: iniDefault, fim: fimDefault } = useMemo(() => defaultRange(), []);
  const [inicio, setInicio] = useState(iniDefault);
  const [fim, setFim] = useState(fimDefault);
  const [status, setStatus] = useState<'' | StatusPagamento>('');

  const [allContratos, setAllContratos] = useState<Contrato[]>([]);
  const [investimentos, setInvestimentos] = useState<Investimento[]>([]);
  const [custosMensais, setCustosMensais] = useState<CustoMensal[]>([]);
  const [custosManutencao, setCustosManutencao] = useState(0);
  const [legadoInv, setLegadoInv] = useState<number | ''>('');
  const [legadoCustos, setLegadoCustos] = useState<number | ''>('');

  const [recInv, setRecInv] = useState(false);
  const [recCusto, setRecCusto] = useState(false);

  const [err, setErr] = useState<string | null>(null);

  useEffect(() => subscribeContratosCollection(uid, setAllContratos), [uid]);
  useEffect(() => subscribeInvestimentos(uid, setInvestimentos), [uid]);
  useEffect(() => subscribeCustosMensais(uid, setCustosMensais), [uid]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const cfg = await getAppConfig(uid);
        if (cancelled) return;
        setLegadoInv(cfg.investAjusteLegado ?? '');
        setLegadoCustos(cfg.custosFixosLegado ?? '');
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [uid]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await sumManutencaoPeriodo(uid, inicio, fim);
        if (!cancelled) setCustosManutencao(s);
      } catch {
        if (!cancelled) setCustosManutencao(0);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [uid, inicio, fim]);

  const contratosPeriodo = useMemo(() => {
    return filterContratosPeriodo(allContratos, inicio, fim, status === '' ? null : (status as StatusPagamento));
  }, [allContratos, inicio, fim, status]);

  const orcamentosPeriodo = useMemo(() => filterOrcamentosPeriodo(allContratos, inicio, fim), [allContratos, inicio, fim]);

  async function onSalvarLegado() {
    setErr(null);
    try {
      await saveAppConfig(uid, {
        investAjusteLegado: legadoInv === '' ? null : Number(legadoInv),
        custosFixosLegado: legadoCustos === '' ? null : Number(legadoCustos)
      });
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao salvar legado.');
    }
  }

  async function pdfContratoLinha(c: Contrato) {
    if (!confirm('Abrir visualização para imprimir ou salvar PDF deste contrato?')) return;
    const geradoEm = new Date().toLocaleString('pt-BR');
    try {
      const texto = await resolveTextoContratoPdf(uid, c);
      openPrintHtml(`Contrato ${codigoDocumentoPublico(c)}`, buildContratoPdfHtml(c, texto, geradoEm));
    } catch (e: any) {
      alert(e?.message ?? 'Falha ao montar PDF.');
    }
  }

  return (
    <div className="financeiro-screen">
      <div className="d-flex flex-column flex-lg-row flex-wrap align-items-stretch align-items-lg-end justify-content-between gap-3 mb-3">
        <div>
          <h2 className="text-white mb-1">Financeiro</h2>
          <div className="text-white-50">Contratos, manutenção, investimentos e custos fixos mensais</div>
        </div>
        <form
          className="d-flex flex-column flex-sm-row flex-wrap gap-2 align-items-stretch align-items-sm-end w-100 w-lg-auto"
          onSubmit={(e) => {
            e.preventDefault();
          }}
        >
          <div>
            <label className="form-label text-white-50 small mb-1">Início</label>
            <input className="form-control" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
          </div>
          <div>
            <label className="form-label text-white-50 small mb-1">Fim</label>
            <input className="form-control" type="date" value={fim} onChange={(e) => setFim(e.target.value)} />
          </div>
          <div>
            <label className="form-label text-white-50 small mb-1">Status</label>
            <select className="form-select" value={status} onChange={(e) => setStatus(e.target.value as any)}>
              <option value="">Todos</option>
              <option value="A_RECEBER">Pendente pagamento</option>
              <option value="FATURADO">Contratos pagos (Pago)</option>
              <option value="ATRASADO">Atrasado</option>
            </select>
          </div>
          <button className="btn btn-primary mb-sm-1 align-self-stretch align-self-sm-auto" type="submit">
            <i className="bi bi-funnel me-1"></i>Aplicar
          </button>
        </form>
      </div>

      {err ? <div className="alert alert-danger border-0 mb-3">{err}</div> : null}

      <div className="row g-3 mb-3">
        <div className="col-12 col-md-4">
          <div className="card p-2 p-lg-3 h-100">
            <div className="fw-semibold">
              <i className="bi bi-graph-up-arrow me-1"></i>Novo investimento
            </div>
            <div className="text-white-50 small mt-1">Equipamentos extras, reformas, aquisições fora do estoque.</div>
            <button className="btn btn-outline-light btn-sm mt-2" type="button" data-bs-toggle="modal" data-bs-target="#modalInvestimento">
              Abrir cadastro
            </button>
          </div>
        </div>
        <div className="col-12 col-md-4">
          <div className="card p-2 p-lg-3 h-100">
            <div className="fw-semibold">
              <i className="bi bi-receipt me-1"></i>Custo mensal
            </div>
            <div className="text-white-50 small mt-1">Despesas recorrentes (aluguel, software, seguro, etc.).</div>
            <button className="btn btn-outline-light btn-sm mt-2" type="button" data-bs-toggle="modal" data-bs-target="#modalCustoMensal">
              Abrir cadastro
            </button>
          </div>
        </div>
        <div className="col-12 col-md-4">
          <div className="card p-2 p-lg-3 h-100">
            <div className="fw-semibold">
              <i className="bi bi-sliders me-1"></i>Valores legados (dashboard)
            </div>
            <div className="text-white-50 small mt-1">Opcional: soma ao total de investimentos e custos fixos no painel inicial.</div>
            <button className="btn btn-outline-light btn-sm mt-2" type="button" data-bs-toggle="modal" data-bs-target="#modalLegado">
              Ajustar
            </button>
          </div>
        </div>
      </div>

      {/* modal investimento */}
      <div className="modal fade" id="modalInvestimento" tabIndex={-1} aria-hidden="true">
        <div className="modal-dialog modal-dialog-centered">
          <div
            className="modal-content"
            style={{ background: '#0f172a', color: 'rgba(255,255,255,.92)', border: '1px solid rgba(255,255,255,.12)' }}
          >
            <div className="modal-header border-0">
              <div className="fw-semibold">Cadastro de investimento</div>
              <button type="button" className="btn-close btn-close-white" data-bs-dismiss="modal"></button>
            </div>
            <div className="modal-body pt-0">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  try {
                    await createInvestimento(uid, {
                      descricao: String(fd.get('descricao') ?? ''),
                      dataRegistro: String(fd.get('dataRegistro') ?? ''),
                      competencia: String(fd.get('competencia') ?? '') || null,
                      recorrente: recInv,
                      mesesRecorrencia: recInv ? Number(fd.get('mesesRecorrencia') ?? 12) : null,
                      valor: Number(fd.get('valor') ?? 0),
                      categoria: String(fd.get('categoria') ?? '') || null,
                      observacoes: String(fd.get('observacoes') ?? '') || null
                    });
                    e.currentTarget.reset();
                    setRecInv(false);
                  } catch (er: any) {
                    setErr(er?.message ?? 'Falha ao salvar investimento.');
                  }
                }}
              >
                <div className="mb-2">
                  <label className="form-label text-white-50 small">Descrição</label>
                  <input className="form-control" name="descricao" required maxLength={200} />
                </div>
                <div className="mb-2">
                  <label className="form-label text-white-50 small">Data do registro</label>
                  <input className="form-control" type="date" name="dataRegistro" defaultValue={new Date().toISOString().slice(0, 10)} required />
                </div>
                <div className="mb-2">
                  <label className="form-label text-white-50 small">Competência no dashboard (opcional)</label>
                  <input className="form-control" type="date" name="competencia" />
                  <div className="form-text text-white-50">Se vazio, usa a data do registro.</div>
                </div>
                <div className="mb-2">
                  <label className="form-label text-white-50 small">Valor (R$)</label>
                  <input className="form-control" name="valor" type="number" step="0.01" min="0" required />
                </div>
                <div className="form-check form-switch mb-2">
                  <input className="form-check-input" type="checkbox" id="chkRecInv" checked={recInv} onChange={(e) => setRecInv(e.target.checked)} />
                  <label className="form-check-label text-white-50 small" htmlFor="chkRecInv">
                    É recorrente (repetir nos próximos meses no dashboard)
                  </label>
                </div>
                <div className="mb-2" style={{ display: recInv ? 'block' : 'none' }}>
                  <label className="form-label text-white-50 small">Quantidade de meses</label>
                  <input className="form-control" type="number" name="mesesRecorrencia" min={1} max={120} defaultValue={12} />
                </div>
                <div className="mb-2">
                  <label className="form-label text-white-50 small">Categoria (opcional)</label>
                  <input className="form-control" name="categoria" maxLength={120} />
                </div>
                <div className="mb-3">
                  <label className="form-label text-white-50 small">Observações</label>
                  <textarea className="form-control" name="observacoes" rows={3} />
                </div>
                <div className="d-flex justify-content-end gap-2">
                  <button type="button" className="btn btn-outline-light" data-bs-dismiss="modal">
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Salvar
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* modal custo mensal */}
      <div className="modal fade" id="modalCustoMensal" tabIndex={-1} aria-hidden="true">
        <div className="modal-dialog modal-dialog-centered">
          <div
            className="modal-content"
            style={{ background: '#0f172a', color: 'rgba(255,255,255,.92)', border: '1px solid rgba(255,255,255,.12)' }}
          >
            <div className="modal-header border-0">
              <div className="fw-semibold">Cadastro de custo mensal</div>
              <button type="button" className="btn-close btn-close-white" data-bs-dismiss="modal"></button>
            </div>
            <div className="modal-body pt-0">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  try {
                    await createCustoMensal(uid, {
                      descricao: String(fd.get('descricao') ?? ''),
                      competencia: String(fd.get('competencia') ?? ''),
                      recorrente: recCusto,
                      mesesRecorrencia: recCusto ? Number(fd.get('mesesRecorrencia') ?? 12) : null,
                      valorMensal: Number(fd.get('valorMensal') ?? 0),
                      observacoes: String(fd.get('observacoes') ?? '') || null
                    });
                    e.currentTarget.reset();
                    setRecCusto(false);
                  } catch (er: any) {
                    setErr(er?.message ?? 'Falha ao salvar custo mensal.');
                  }
                }}
              >
                <div className="mb-2">
                  <label className="form-label text-white-50 small">Descrição</label>
                  <input className="form-control" name="descricao" required maxLength={200} />
                </div>
                <div className="mb-2">
                  <label className="form-label text-white-50 small">Competência (primeiro mês de vigência)</label>
                  <input
                    className="form-control"
                    type="date"
                    name="competencia"
                    defaultValue={new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10)}
                    required
                  />
                </div>
                <div className="mb-2">
                  <label className="form-label text-white-50 small">Valor mensal (R$)</label>
                  <input className="form-control" name="valorMensal" type="number" step="0.01" min="0" required />
                </div>
                <div className="form-check form-switch mb-2">
                  <input className="form-check-input" type="checkbox" id="chkRecCusto" checked={recCusto} onChange={(e) => setRecCusto(e.target.checked)} />
                  <label className="form-check-label text-white-50 small" htmlFor="chkRecCusto">
                    É recorrente
                  </label>
                </div>
                <div className="mb-2" style={{ display: recCusto ? 'block' : 'none' }}>
                  <label className="form-label text-white-50 small">Quantidade de meses no dashboard</label>
                  <input className="form-control" type="number" name="mesesRecorrencia" min={1} max={120} defaultValue={12} />
                </div>
                <div className="mb-3">
                  <label className="form-label text-white-50 small">Observações</label>
                  <textarea className="form-control" name="observacoes" rows={3} />
                </div>
                <div className="d-flex justify-content-end gap-2">
                  <button type="button" className="btn btn-outline-light" data-bs-dismiss="modal">
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Salvar
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* modal legado */}
      <div className="modal fade" id="modalLegado" tabIndex={-1} aria-hidden="true">
        <div className="modal-dialog modal-dialog-centered">
          <div
            className="modal-content"
            style={{ background: '#0f172a', color: 'rgba(255,255,255,.92)', border: '1px solid rgba(255,255,255,.12)' }}
          >
            <div className="modal-header border-0">
              <div className="fw-semibold">Ajustes legados (dashboard)</div>
              <button type="button" className="btn-close btn-close-white" data-bs-dismiss="modal"></button>
            </div>
            <div className="modal-body pt-0">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await onSalvarLegado();
                }}
              >
                <div className="mb-2">
                  <label className="form-label text-white-50 small">Ajuste extra investimento (R$)</label>
                  <input className="form-control" type="number" step="0.01" min="0" value={legadoInv} onChange={(e) => setLegadoInv(e.target.value === '' ? '' : Number(e.target.value))} />
                </div>
                <div className="mb-3">
                  <label className="form-label text-white-50 small">Custos fixos mensais legados (R$)</label>
                  <input
                    className="form-control"
                    type="number"
                    step="0.01"
                    min="0"
                    value={legadoCustos}
                    onChange={(e) => setLegadoCustos(e.target.value === '' ? '' : Number(e.target.value))}
                  />
                </div>
                <div className="d-flex justify-content-end gap-2">
                  <button type="button" className="btn btn-outline-light" data-bs-dismiss="modal">
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Salvar
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>

      <div className="row g-3 mb-3">
        <div className="col-12 col-lg-6">
          <div className="card p-2 p-lg-3">
            <div className="fw-semibold text-white">Investimentos cadastrados</div>
            <div className="table-responsive app-table-scroll mt-2">
              <table className="table table-sm align-middle table-solid mb-0">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Compet.</th>
                    <th>Rec.</th>
                    <th>Meses</th>
                    <th>Descrição</th>
                    <th>Valor</th>
                    <th className="text-end">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {investimentos.map((i) => (
                    <tr key={i.id}>
                      <td>{i.dataRegistro}</td>
                      <td>{i.competencia ?? i.dataRegistro}</td>
                      <td>{i.recorrente ? 'Sim' : 'Não'}</td>
                      <td>{i.mesesRecorrencia ?? '—'}</td>
                      <td>
                        <div className="fw-semibold">{i.descricao}</div>
                        {i.categoria ? <div className="small text-white-50">{i.categoria}</div> : null}
                      </td>
                      <td>{i.valor.toFixed(2)}</td>
                      <td className="text-end">
                        <button
                          className="btn btn-outline-danger btn-sm"
                          type="button"
                          onClick={async () => {
                            if (!confirm('Excluir este registro?')) return;
                            await deleteInvestimento(uid, i.id);
                          }}
                        >
                          <i className="bi bi-trash"></i>
                        </button>
                      </td>
                    </tr>
                  ))}
                  {investimentos.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-white-50">
                        Nenhum investimento extra cadastrado.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="col-12 col-lg-6">
          <div className="card p-2 p-lg-3">
            <div className="fw-semibold text-white">Custos mensais cadastrados</div>
            <div className="table-responsive app-table-scroll mt-2">
              <table className="table table-sm align-middle table-solid mb-0">
                <thead>
                  <tr>
                    <th>Compet.</th>
                    <th>Rec.</th>
                    <th>Meses</th>
                    <th>Descrição</th>
                    <th>Valor / mês</th>
                    <th className="text-end">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {custosMensais.map((c) => (
                    <tr key={c.id}>
                      <td>{c.competencia || '—'}</td>
                      <td>{c.recorrente ? 'Sim' : 'Não'}</td>
                      <td>{c.mesesRecorrencia ?? '—'}</td>
                      <td>{c.descricao}</td>
                      <td>{c.valorMensal.toFixed(2)}</td>
                      <td className="text-end">
                        <button
                          className="btn btn-outline-danger btn-sm"
                          type="button"
                          onClick={async () => {
                            if (!confirm('Excluir este custo?')) return;
                            await deleteCustoMensal(uid, c.id);
                          }}
                        >
                          <i className="bi bi-trash"></i>
                        </button>
                      </td>
                    </tr>
                  ))}
                  {custosMensais.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-white-50">
                        Nenhum custo mensal cadastrado.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div className="card p-2 p-lg-3 mb-3">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div className="fw-semibold text-white">Contratos no período</div>
          <div className="text-white-50 small">Total: {contratosPeriodo.length}</div>
        </div>
        <div className="text-white-50 small mt-2">
          Custos de manutenção (período): <span className="text-white">{custosManutencao.toFixed(2)}</span>
        </div>

        <div className="d-lg-none mt-3">
          {contratosPeriodo.length === 0 ? (
            <div className="text-white-50 text-center py-4">
              Nenhum contrato com início neste período (e filtro de status, se houver).
            </div>
          ) : (
            contratosPeriodo.map((c) => (
              <div key={`m-${c.id}`} className="app-mobile-card mb-2">
                <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                  <div>
                    <div className="app-mobile-label">Contrato</div>
                    <div className="fw-bold">{codigoDocumentoPublico(c)}</div>
                  </div>
                  <div className="app-mobile-actions d-flex gap-1 flex-shrink-0">
                    <button
                      className="btn btn-outline-primary btn-sm"
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        pdfContratoLinha(c);
                      }}
                    >
                      <i className="bi bi-filetype-pdf me-1"></i>PDF
                    </button>
                    <button
                      className="btn btn-outline-danger btn-sm"
                      type="button"
                      onClick={async (e) => {
                        e.stopPropagation();
                        if (!confirm('Excluir este contrato permanentemente? Os equipamentos serão liberados.')) return;
                        await excluirContrato(uid, c.id);
                      }}
                    >
                      <i className="bi bi-trash"></i>
                    </button>
                  </div>
                </div>
                <div className="mb-2">
                  <div className="app-mobile-label">Cliente</div>
                  <div className="fw-semibold text-break">{c.clienteNome ?? '—'}</div>
                </div>
                <div className="row g-2 small">
                  <div className="col-6">
                    <div className="app-mobile-label">Início</div>
                    <div>{c.dataInicio}</div>
                  </div>
                  <div className="col-6">
                    <div className="app-mobile-label">Fim</div>
                    <div>{c.dataFim}</div>
                  </div>
                  <div className="col-6">
                    <div className="app-mobile-label">Venc. pag.</div>
                    <div>{c.dataVencimentoPagamento ?? '—'}</div>
                  </div>
                  <div className="col-6">
                    <div className="app-mobile-label">Valor (R$)</div>
                    <div>{Number(c.valorTotal ?? 0).toFixed(2)}</div>
                  </div>
                  <div className="col-12">
                    <div className="app-mobile-label">Status</div>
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
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="d-none d-lg-block table-responsive mt-3">
          <table className="table table-sm align-middle table-solid table-sticky-actions mb-0">
            <thead>
              <tr>
                <th>#</th>
                <th>Cliente</th>
                <th>Início</th>
                <th>Fim</th>
                <th>Venc. pag.</th>
                <th>Valor</th>
                <th>Status</th>
                <th className="text-end">Ações</th>
              </tr>
            </thead>
            <tbody>
              {contratosPeriodo.map((c) => (
                <tr key={c.id}>
                  <td>{codigoDocumentoPublico(c)}</td>
                  <td>{c.clienteNome ?? '—'}</td>
                  <td>{c.dataInicio}</td>
                  <td>{c.dataFim}</td>
                  <td className="text-nowrap small">{c.dataVencimentoPagamento ?? '—'}</td>
                  <td>{Number(c.valorTotal ?? 0).toFixed(2)}</td>
                  <td>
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
                  </td>
                  <td className="text-end text-nowrap">
                    <div className="table-actions-inline">
                      <button
                        className="btn btn-outline-light btn-sm"
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          pdfContratoLinha(c);
                        }}
                      >
                        <i className="bi bi-filetype-pdf me-1"></i>PDF
                      </button>
                      <button
                        className="btn btn-outline-danger btn-sm"
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          if (!confirm('Excluir este contrato permanentemente? Os equipamentos serão liberados.')) return;
                          await excluirContrato(uid, c.id);
                        }}
                      >
                        <i className="bi bi-trash"></i>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {contratosPeriodo.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-white-50 text-center py-4">
                    Nenhum contrato com início neste período (e filtro de status, se houver).
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card p-2 p-lg-3">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div className="fw-semibold text-white">Orçamentos no período</div>
          <div className="text-white-50 small">Total: {orcamentosPeriodo.length}</div>
        </div>
        <div className="text-white-50 small mt-2">
          Mesmo critério de contratos: <span className="text-white">data de início</span> entre início e fim do filtro acima.
        </div>

        <div className="d-lg-none mt-3">
          {orcamentosPeriodo.length === 0 ? (
            <div className="text-white-50 text-center py-4">Nenhum orçamento com início neste período.</div>
          ) : (
            orcamentosPeriodo.map((o) => (
              <div key={`om-${o.id}`} className="app-mobile-card mb-2">
                <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                  <div>
                    <div className="app-mobile-label">Orçamento</div>
                    <div className="fw-bold">{codigoDocumentoPublico(o)}</div>
                  </div>
                  <button
                    className="btn btn-outline-danger btn-sm flex-shrink-0"
                    type="button"
                    onClick={async () => {
                      if (!confirm('Excluir este orçamento permanentemente?')) return;
                      await excluirOrcamento(uid, o.id);
                    }}
                  >
                    <i className="bi bi-trash"></i>
                  </button>
                </div>
                <div className="mb-2">
                  <div className="app-mobile-label">Cliente</div>
                  <div className="fw-semibold text-break">{o.clienteNome ?? '—'}</div>
                </div>
                <div className="row g-2 small">
                  <div className="col-6">
                    <div className="app-mobile-label">Início</div>
                    <div>{o.dataInicio}</div>
                  </div>
                  <div className="col-6">
                    <div className="app-mobile-label">Fim</div>
                    <div>{o.dataFim}</div>
                  </div>
                  <div className="col-6">
                    <div className="app-mobile-label">Cobrança</div>
                    <div>{o.periodoLocacao}</div>
                  </div>
                  <div className="col-6">
                    <div className="app-mobile-label">Valor (R$)</div>
                    <div>{Number(o.valorTotal ?? 0).toFixed(2)}</div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="d-none d-lg-block table-responsive mt-3">
          <table className="table table-sm align-middle table-solid table-sticky-actions mb-0">
            <thead>
              <tr>
                <th>#</th>
                <th>Cliente</th>
                <th>Início</th>
                <th>Fim</th>
                <th>Cobrança</th>
                <th>Valor</th>
                <th className="text-end">Ações</th>
              </tr>
            </thead>
            <tbody>
              {orcamentosPeriodo.map((o) => (
                <tr key={o.id}>
                  <td>{codigoDocumentoPublico(o)}</td>
                  <td>{o.clienteNome ?? '—'}</td>
                  <td>{o.dataInicio}</td>
                  <td>{o.dataFim}</td>
                  <td>{o.periodoLocacao}</td>
                  <td>{Number(o.valorTotal ?? 0).toFixed(2)}</td>
                  <td className="text-end text-nowrap">
                    <div className="table-actions-inline">
                      <button
                        className="btn btn-outline-danger btn-sm"
                        type="button"
                        onClick={async () => {
                          if (!confirm('Excluir este orçamento permanentemente?')) return;
                          await excluirOrcamento(uid, o.id);
                        }}
                      >
                        <i className="bi bi-trash"></i>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {orcamentosPeriodo.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-white-50 text-center py-4">
                    Nenhum orçamento com início neste período.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
