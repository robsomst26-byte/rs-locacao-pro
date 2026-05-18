import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Equipamento,
  EquipamentoCreate,
  EquipamentoStatus,
  createEquipamento,
  removeEquipamento,
  subscribeEquipamentos,
  updateEquipamento
} from '../data/equipamentos';
import { subscribeManutencoesPorEquipamento, enviarParaManutencao, registrarRetornoManutencao, type ManutencaoRecord, type TipoManutencao } from '../data/manutencao';
import { buildFaceplateEquipamentoHtml, openPrintHtml } from '../util/pdf';
import { stripBootstrapModalArtifacts } from '../util/dom';

function formatMoney(v: number | null | undefined) {
  const n = Number(v ?? 0);
  return n.toFixed(2);
}

function depreciacaoMensal(valorCompra: number, vidaUtilMeses: number) {
  const v = Number(valorCompra ?? 0);
  const meses = Number(vidaUtilMeses ?? 1);
  if (!meses || meses <= 0) return 0;
  return v / meses;
}

function equipToCreateShape(e: Equipamento): EquipamentoCreate {
  return {
    nome: e.nome,
    valorCompra: e.valorCompra,
    vidaUtilMeses: e.vidaUtilMeses,
    quantidadeEstoque: e.quantidadeEstoque,
    precoDiaria: e.precoDiaria ?? null,
    precoSemana: e.precoSemana ?? null,
    precoQuinzena: e.precoQuinzena ?? null,
    precoMensal: e.precoMensal ?? null,
    dataAquisicao: e.dataAquisicao,
    status: e.status,
    fotoUrl: e.fotoUrl ?? null,
    fotoStoragePath: e.fotoStoragePath ?? null
  };
}

export function Estoque({ uid }: { uid: string }) {
  const [items, setItems] = useState<Equipamento[]>([]);
  const [q, setQ] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [foto, setFoto] = useState<File | null>(null);

  const [editing, setEditing] = useState<Equipamento | null>(null);
  const [editFoto, setEditFoto] = useState<File | null>(null);
  const [manutFor, setManutFor] = useState<Equipamento | null>(null);

  useEffect(() => subscribeEquipamentos(uid, setItems), [uid]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items;
    return items.filter((e) => e.nome.toLowerCase().includes(s));
  }, [items, q]);

  const kpis = useMemo(() => {
    const total = items.reduce((acc, e) => acc + (e.quantidadeEstoque || 0), 0);
    const disponiveis = items
      .filter((e) => e.status !== 'MANUTENCAO')
      .reduce((acc, e) => acc + (e.quantidadeDisponivel || 0), 0);
    const locados = items
      .filter((e) => e.status !== 'MANUTENCAO')
      .reduce((acc, e) => acc + Math.max(0, (e.quantidadeEstoque || 0) - (e.quantidadeDisponivel || 0)), 0);
    const manutencao = items.filter((e) => e.status === 'MANUTENCAO').reduce((acc, e) => acc + (e.quantidadeEstoque || 0), 0);
    return { total, disponiveis, locados, manutencao };
  }, [items]);

  const [form, setForm] = useState<EquipamentoCreate>(() => ({
    nome: '',
    valorCompra: 0,
    vidaUtilMeses: 1,
    quantidadeEstoque: 1,
    precoDiaria: null,
    precoSemana: null,
    precoQuinzena: null,
    precoMensal: null,
    dataAquisicao: new Date().toISOString().slice(0, 10),
    status: 'DISPONIVEL' as EquipamentoStatus,
    fotoUrl: null,
    fotoStoragePath: null
  }));

  const [editForm, setEditForm] = useState<EquipamentoCreate | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [novoModalOpen, setNovoModalOpen] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const closeNovoModal = useCallback(() => {
    setNovoModalOpen(false);
    setErr(null);
  }, []);

  const closeEditModal = useCallback(() => {
    setEditing(null);
    setErr(null);
  }, []);

  useEffect(() => {
    if (!novoModalOpen && !editing) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      if (editing) closeEditModal();
      else closeNovoModal();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [novoModalOpen, editing, closeEditModal, closeNovoModal]);

  useEffect(() => {
    if (!editing) {
      setEditForm(null);
      setEditFoto(null);
      return;
    }
    setEditForm(equipToCreateShape(editing));
    setEditFoto(null);
  }, [editing]);

  const canSave = useMemo(() => form.nome.trim().length > 0 && form.vidaUtilMeses >= 1 && form.quantidadeEstoque >= 1, [form]);

  const canSaveEdit = useMemo(() => {
    if (!editForm) return false;
    return editForm.nome.trim().length > 0 && editForm.vidaUtilMeses >= 1 && editForm.quantidadeEstoque >= 1;
  }, [editForm]);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!canSave) return;
    setErr(null);
    setSaving(true);
    try {
      await createEquipamento(uid, form, foto);
      setFoto(null);
      setForm({
        nome: '',
        valorCompra: 0,
        vidaUtilMeses: 1,
        quantidadeEstoque: 1,
        precoDiaria: null,
        precoSemana: null,
        precoQuinzena: null,
        precoMensal: null,
        dataAquisicao: new Date().toISOString().slice(0, 10),
        status: 'DISPONIVEL',
        fotoUrl: null,
        fotoStoragePath: null
      });

      setNovoModalOpen(false);
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao cadastrar.');
    } finally {
      setSaving(false);
    }
  }

  async function onSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing || !editForm || !canSaveEdit) return;
    setErr(null);
    setSaving(true);
    try {
      await updateEquipamento(
        uid,
        editing.id,
        {
          ...editForm,
          quantidadeDisponivel: editing.quantidadeDisponivel
        } as Partial<Equipamento>,
        editFoto
      );
      setToast('Salvo com sucesso.');
      closeEditModal();
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao atualizar.');
    } finally {
      setSaving(false);
    }
  }

  async function onRemove(item: Equipamento) {
    if (!confirm('CONFIRMAÇÃO: Excluir este equipamento permanentemente?')) return;
    setErr(null);
    try {
      await removeEquipamento(uid, item);
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao excluir.');
    }
  }

  function openFaceplate(e: Equipamento) {
    if (!confirm('CONFIRMAÇÃO: Abrir faceplate do equipamento para impressão / identificação?')) return;
    openPrintHtml(`Faceplate ${e.nome}`, buildFaceplateEquipamentoHtml(e));
  }

  function openEditModal(eq: Equipamento) {
    setErr(null);
    setEditing(eq);
  }

  return (
    <>
      <div className="d-flex flex-column flex-lg-row flex-wrap align-items-stretch align-items-lg-center justify-content-between gap-2 mb-3">
        <div>
          <h2 className="text-white mb-1">Estoque</h2>
          <div className="text-white-50">Busca, filtros e cadastro de equipamentos</div>
        </div>
        <div className="d-flex flex-column flex-sm-row flex-wrap gap-2 align-items-stretch w-100 w-lg-auto">
          <div className="d-flex flex-column flex-sm-row gap-2 align-items-stretch flex-grow-1" style={{ minWidth: 'min(100%, 280px)' }}>
            <input className="form-control flex-grow-1" value={q} onChange={(ev) => setQ(ev.target.value)} placeholder="Buscar por nome..." />
            <button className="btn btn-primary d-inline-flex align-items-center justify-content-center" type="button" onClick={() => {}}>
              <i className="bi bi-search me-1"></i>Buscar
            </button>
          </div>
          <div className="d-flex gap-2 align-items-stretch flex-shrink-0">
            <button
              className="btn btn-outline-light d-inline-flex align-items-center justify-content-center"
              type="button"
              onClick={() => {
                setErr(null);
                setNovoModalOpen(true);
              }}
            >
              <i className="bi bi-plus-lg me-1"></i>Novo equipamento
            </button>
          </div>
        </div>
      </div>

      <div className="row g-3 mb-3 row-cols-1 row-cols-md-4">
        <div className="col">
          <div className="card p-2 p-lg-3 h-100">
            <div className="text-white-50 small">Total</div>
            <div className="fs-4 fw-semibold">{kpis.total}</div>
          </div>
        </div>
        <div className="col">
          <div className="card p-2 p-lg-3 h-100">
            <div className="text-white-50 small">Disponíveis</div>
            <div className="fs-4 fw-semibold">{kpis.disponiveis}</div>
          </div>
        </div>
        <div className="col">
          <div className="card p-2 p-lg-3 h-100">
            <div className="text-white-50 small">Locados</div>
            <div className="fs-4 fw-semibold">{kpis.locados}</div>
          </div>
        </div>
        <div className="col">
          <div className="card p-2 p-lg-3 h-100">
            <div className="text-white-50 small">Manutenção</div>
            <div className="fs-4 fw-semibold">{kpis.manutencao}</div>
          </div>
        </div>
      </div>

      <div className="card p-2 p-lg-3">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div className="fw-semibold text-white">Lista</div>
          <div className="text-white-50 small">Itens: {filtered.length}</div>
        </div>

        <div className="d-lg-none mt-3">
          {filtered.length === 0 ? (
            <div className="text-white-50 text-center py-4">Nenhum equipamento.</div>
          ) : (
            filtered.map((e) => (
              <div key={`em-${e.id}`} className="app-mobile-card mb-2">
                <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                  <div className="d-flex gap-2 min-w-0">
                    {e.fotoUrl ? (
                      <img
                        src={e.fotoUrl}
                        className="rounded flex-shrink-0"
                        alt=""
                        style={{ width: 56, height: 42, objectFit: 'cover', border: '1px solid rgba(11,42,91,.2)' }}
                      />
                    ) : null}
                    <div className="min-w-0">
                      <div className="app-mobile-label">Equipamento</div>
                      <div className="fw-bold text-break">{e.nome}</div>
                      <div className="small text-muted">Aquisição: {e.dataAquisicao || '—'}</div>
                    </div>
                  </div>
                  <div className="app-mobile-actions d-flex flex-wrap gap-1 justify-content-end">
                    <button className="btn btn-outline-primary btn-sm" type="button" title="Faceplate" onClick={() => openFaceplate(e)}>
                      <i className="bi bi-upc-scan"></i>
                    </button>
                    <button
                      className="btn btn-outline-primary btn-sm"
                      type="button"
                      title="Manutenção"
                      onClick={() => {
                        if (!confirm('Abrir tela de manutenção deste equipamento?')) return;
                        setManutFor(e);
                      }}
                    >
                      <i className="bi bi-tools"></i>
                    </button>
                    <button className="btn btn-outline-primary btn-sm" type="button" title="Editar" onClick={() => openEditModal(e)}>
                      <i className="bi bi-pencil"></i>
                    </button>
                    <button className="btn btn-outline-danger btn-sm" type="button" onClick={() => onRemove(e)}>
                      <i className="bi bi-trash"></i>
                    </button>
                  </div>
                </div>
                <div className="row g-2 small">
                  <div className="col-6">
                    <div className="app-mobile-label">ID</div>
                    <div>{e.id.slice(0, 6)}</div>
                  </div>
                  <div className="col-6">
                    <div className="app-mobile-label">Qtd est. / disp.</div>
                    <div>
                      {e.quantidadeEstoque} / {e.quantidadeDisponivel}
                    </div>
                  </div>
                  <div className="col-6">
                    <div className="app-mobile-label">Compra (R$)</div>
                    <div>{formatMoney(e.valorCompra)}</div>
                  </div>
                  <div className="col-6">
                    <div className="app-mobile-label">Deprec. mês</div>
                    <div>{formatMoney(depreciacaoMensal(e.valorCompra, e.vidaUtilMeses))}</div>
                  </div>
                  <div className="col-12">
                    <div className="app-mobile-label">Status</div>
                    <span className="badge text-bg-secondary">{e.status}</span>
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
                <th>ID</th>
                <th>Foto</th>
                <th>Nome</th>
                <th>Qtd</th>
                <th>Compra</th>
                <th>Depreciação (mês)</th>
                <th>Status</th>
                <th className="text-end">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((e) => (
                <tr key={e.id}>
                  <td>{e.id.slice(0, 6)}</td>
                  <td style={{ width: 72 }}>
                    {e.fotoUrl ? (
                      <img
                        src={e.fotoUrl}
                        className="rounded"
                        alt=""
                        style={{ width: 56, height: 42, objectFit: 'cover', border: '1px solid rgba(255,255,255,.12)' }}
                      />
                    ) : (
                      <span className="text-white-50 small">—</span>
                    )}
                  </td>
                  <td>
                    <div className="fw-semibold">{e.nome}</div>
                    <div className="text-white-50 small">Aquisição: {e.dataAquisicao || '—'}</div>
                  </td>
                  <td>
                    <span>{e.quantidadeEstoque}</span>
                    <span className="text-white-50 small"> / </span>
                    <span className="text-white-50 small">{e.quantidadeDisponivel}</span>
                    <div className="text-white-50 small">est. / disp.</div>
                  </td>
                  <td>{formatMoney(e.valorCompra)}</td>
                  <td>{formatMoney(depreciacaoMensal(e.valorCompra, e.vidaUtilMeses))}</td>
                  <td>
                    <span className="badge text-bg-secondary">{e.status}</span>
                  </td>
                  <td className="text-end">
                    <div className="d-inline-flex flex-wrap gap-1 justify-content-end">
                      <button
                        className="btn btn-outline-light btn-sm"
                        type="button"
                        title="Faceplate"
                        onClick={() => openFaceplate(e)}
                      >
                        <i className="bi bi-upc-scan"></i>
                      </button>
                      <button
                        className="btn btn-outline-light btn-sm"
                        type="button"
                        title="Manutenção"
                        onClick={() => {
                          if (!confirm('Abrir tela de manutenção deste equipamento?')) return;
                          setManutFor(e);
                        }}
                      >
                        <i className="bi bi-tools"></i>
                      </button>
                      <button className="btn btn-outline-light btn-sm" type="button" title="Editar" onClick={() => openEditModal(e)}>
                        <i className="bi bi-pencil"></i>
                      </button>
                      <button className="btn btn-outline-danger btn-sm" type="button" onClick={() => onRemove(e)}>
                        <i className="bi bi-trash"></i>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center text-white-50 py-4">
                    Nenhum equipamento.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      {toast ? (
        <div className="alert alert-success border-0 mt-3 mb-0 py-2" role="status">
          {toast}
        </div>
      ) : null}
      {err ? <div className="alert alert-danger border-0 mt-3 mb-0">{err}</div> : null}

      {manutFor ? (
        <ManutencaoFullscreenPanel
          uid={uid}
          equip={manutFor}
          onClose={() => {
            stripBootstrapModalArtifacts();
            setManutFor(null);
          }}
        />
      ) : null}

      {novoModalOpen ? (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-2 p-md-3"
          style={{ zIndex: 1080, background: 'rgba(15, 23, 42, 0.72)' }}
          role="presentation"
          onMouseDown={(ev) => {
            if (ev.target === ev.currentTarget) closeNovoModal();
          }}
        >
          <div
            className="card shadow-lg border border-light border-opacity-25 w-100 overflow-auto"
            style={{ maxWidth: 960, maxHeight: '96vh', background: '#0f172a', color: 'rgba(255,255,255,.92)' }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="card-header border-0 border-bottom border-light border-opacity-10 d-flex align-items-center justify-content-between py-3">
              <div>
                <div className="fw-semibold">Novo equipamento</div>
                <div className="text-white-50 small">Cadastro rápido. Faceplate após salvar.</div>
              </div>
              <button type="button" className="btn-close btn-close-white" aria-label="Fechar" onClick={closeNovoModal}></button>
            </div>
            <div className="card-body pt-3">
              <form onSubmit={onCreate}>
                <div className="row g-2">
                  <div className="col-12">
                    <label className="form-label text-white-50 small">Nome</label>
                    <input className="form-control" value={form.nome} onChange={(ev) => setForm((s) => ({ ...s, nome: ev.target.value }))} required />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-white-50 small">Valor de compra</label>
                    <input
                      className="form-control"
                      value={form.valorCompra}
                      onChange={(ev) => setForm((s) => ({ ...s, valorCompra: Number(ev.target.value) }))}
                      type="number"
                      step="0.01"
                      min="0"
                      required
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-white-50 small">Vida útil (meses)</label>
                    <input
                      className="form-control"
                      value={form.vidaUtilMeses}
                      onChange={(ev) => setForm((s) => ({ ...s, vidaUtilMeses: Number(ev.target.value) }))}
                      type="number"
                      min="1"
                      required
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-white-50 small">Quantidade (mesmo produto)</label>
                    <input
                      className="form-control"
                      value={form.quantidadeEstoque}
                      onChange={(ev) => setForm((s) => ({ ...s, quantidadeEstoque: Number(ev.target.value) }))}
                      type="number"
                      min="1"
                      required
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-white-50 small">Preço diária</label>
                    <input
                      className="form-control"
                      value={form.precoDiaria ?? ''}
                      onChange={(ev) => setForm((s) => ({ ...s, precoDiaria: ev.target.value === '' ? null : Number(ev.target.value) }))}
                      type="number"
                      step="0.01"
                      min="0"
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-white-50 small">Preço semana</label>
                    <input
                      className="form-control"
                      value={form.precoSemana ?? ''}
                      onChange={(ev) => setForm((s) => ({ ...s, precoSemana: ev.target.value === '' ? null : Number(ev.target.value) }))}
                      type="number"
                      step="0.01"
                      min="0"
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-white-50 small">Preço quinzena</label>
                    <input
                      className="form-control"
                      value={form.precoQuinzena ?? ''}
                      onChange={(ev) => setForm((s) => ({ ...s, precoQuinzena: ev.target.value === '' ? null : Number(ev.target.value) }))}
                      type="number"
                      step="0.01"
                      min="0"
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-white-50 small">Preço mensal</label>
                    <input
                      className="form-control"
                      value={form.precoMensal ?? ''}
                      onChange={(ev) => setForm((s) => ({ ...s, precoMensal: ev.target.value === '' ? null : Number(ev.target.value) }))}
                      type="number"
                      step="0.01"
                      min="0"
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-white-50 small">Data aquisição</label>
                    <input
                      className="form-control"
                      value={form.dataAquisicao}
                      onChange={(ev) => setForm((s) => ({ ...s, dataAquisicao: ev.target.value }))}
                      type="date"
                      required
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-white-50 small">Status</label>
                    <select className="form-select" value={form.status} onChange={(ev) => setForm((s) => ({ ...s, status: ev.target.value as EquipamentoStatus }))}>
                      <option value="DISPONIVEL">DISPONIVEL</option>
                      <option value="LOCADO">LOCADO</option>
                      <option value="MANUTENCAO">MANUTENCAO</option>
                    </select>
                  </div>
                  <div className="col-12">
                    <label className="form-label text-white-50 small">Foto (salva no Storage)</label>
                    <input className="form-control" type="file" accept="image/*" onChange={(ev) => setFoto(ev.target.files?.[0] ?? null)} />
                  </div>
                </div>
                <div className="mt-3 d-flex gap-2 justify-content-end flex-wrap">
                  <button className="btn btn-outline-light" type="button" disabled={saving} onClick={closeNovoModal}>
                    Cancelar
                  </button>
                  <button className="btn btn-primary" type="submit" disabled={!canSave || saving}>
                    <i className="bi bi-plus-lg me-1"></i>
                    {saving ? 'Cadastrando…' : 'Cadastrar'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      ) : null}

      {editing && editForm ? (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-2 p-md-3"
          style={{ zIndex: 1080, background: 'rgba(15, 23, 42, 0.72)' }}
          role="presentation"
          onMouseDown={(ev) => {
            if (ev.target === ev.currentTarget) closeEditModal();
          }}
        >
          <div
            className="card shadow-lg border border-light border-opacity-25 w-100 overflow-auto"
            style={{ maxWidth: 960, maxHeight: '96vh', background: '#0f172a', color: 'rgba(255,255,255,.92)' }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="card-header border-0 border-bottom border-light border-opacity-10 d-flex align-items-center justify-content-between py-3">
              <div>
                <div className="fw-semibold">Editar equipamento</div>
                <div className="text-white-50 small">Alterações são salvas no Supabase.</div>
              </div>
              <button type="button" className="btn-close btn-close-white" aria-label="Fechar" onClick={closeEditModal}></button>
            </div>
            <div className="card-body pt-3">
              <form onSubmit={onSaveEdit}>
                  <div className="row g-2">
                    <div className="col-12">
                      <label className="form-label text-white-50 small">Nome</label>
                      <input
                        className="form-control"
                        value={editForm.nome}
                        onChange={(ev) => setEditForm((s) => (s ? { ...s, nome: ev.target.value } : s))}
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label text-white-50 small">Valor de compra</label>
                      <input
                        className="form-control"
                        value={editForm.valorCompra}
                        onChange={(ev) => setEditForm((s) => (s ? { ...s, valorCompra: Number(ev.target.value) } : s))}
                        type="number"
                        step="0.01"
                        min="0"
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label text-white-50 small">Vida útil (meses)</label>
                      <input
                        className="form-control"
                        value={editForm.vidaUtilMeses}
                        onChange={(ev) => setEditForm((s) => (s ? { ...s, vidaUtilMeses: Number(ev.target.value) } : s))}
                        type="number"
                        min="1"
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label text-white-50 small">Qtd estoque</label>
                      <input
                        className="form-control"
                        value={editForm.quantidadeEstoque}
                        onChange={(ev) => setEditForm((s) => (s ? { ...s, quantidadeEstoque: Number(ev.target.value) } : s))}
                        type="number"
                        min="1"
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label text-white-50 small">Qtd disponível</label>
                      <input
                        className="form-control"
                        value={editing.quantidadeDisponivel}
                        onChange={(ev) => {
                          const v = Number(ev.target.value);
                          setEditing((prev) => (prev ? { ...prev, quantidadeDisponivel: v } : prev));
                        }}
                        type="number"
                        min="0"
                      />
                      <div className="text-white-50 small mt-1">Será limitada ao estoque ao salvar.</div>
                    </div>
                    <div className="col-6">
                      <label className="form-label text-white-50 small">Preço diária</label>
                      <input
                        className="form-control"
                        value={editForm.precoDiaria ?? ''}
                        onChange={(ev) =>
                          setEditForm((s) => (s ? { ...s, precoDiaria: ev.target.value === '' ? null : Number(ev.target.value) } : s))
                        }
                        type="number"
                        step="0.01"
                        min="0"
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label text-white-50 small">Preço semana</label>
                      <input
                        className="form-control"
                        value={editForm.precoSemana ?? ''}
                        onChange={(ev) =>
                          setEditForm((s) => (s ? { ...s, precoSemana: ev.target.value === '' ? null : Number(ev.target.value) } : s))
                        }
                        type="number"
                        step="0.01"
                        min="0"
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label text-white-50 small">Preço quinzena</label>
                      <input
                        className="form-control"
                        value={editForm.precoQuinzena ?? ''}
                        onChange={(ev) =>
                          setEditForm((s) => (s ? { ...s, precoQuinzena: ev.target.value === '' ? null : Number(ev.target.value) } : s))
                        }
                        type="number"
                        step="0.01"
                        min="0"
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label text-white-50 small">Preço mensal</label>
                      <input
                        className="form-control"
                        value={editForm.precoMensal ?? ''}
                        onChange={(ev) =>
                          setEditForm((s) => (s ? { ...s, precoMensal: ev.target.value === '' ? null : Number(ev.target.value) } : s))
                        }
                        type="number"
                        step="0.01"
                        min="0"
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label text-white-50 small">Data aquisição</label>
                      <input
                        className="form-control"
                        value={editForm.dataAquisicao}
                        onChange={(ev) => setEditForm((s) => (s ? { ...s, dataAquisicao: ev.target.value } : s))}
                        type="date"
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label text-white-50 small">Status</label>
                      <select
                        className="form-select"
                        value={editForm.status}
                        onChange={(ev) => setEditForm((s) => (s ? { ...s, status: ev.target.value as EquipamentoStatus } : s))}
                      >
                        <option value="DISPONIVEL">DISPONIVEL</option>
                        <option value="LOCADO">LOCADO</option>
                        <option value="MANUTENCAO">MANUTENCAO</option>
                      </select>
                    </div>
                    <div className="col-12">
                      <label className="form-label text-white-50 small">Nova foto (opcional)</label>
                      <input className="form-control" type="file" accept="image/*" onChange={(ev) => setEditFoto(ev.target.files?.[0] ?? null)} />
                    </div>
                  </div>
                  <div className="mt-3 d-flex gap-2 justify-content-end flex-wrap">
                    <button className="btn btn-outline-light" type="button" disabled={saving} onClick={closeEditModal}>
                      Cancelar
                    </button>
                    <button className="btn btn-primary" type="submit" disabled={!canSaveEdit || saving}>
                      {saving ? 'Salvando…' : 'Salvar'}
                    </button>
                  </div>
                </form>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function ManutencaoFullscreenPanel({ uid, equip, onClose }: { uid: string; equip: Equipamento; onClose: () => void }) {
  const [historico, setHistorico] = useState<ManutencaoRecord[]>([]);
  const [tipo, setTipo] = useState<TipoManutencao>('PREVENTIVA');
  const [dataEnvio, setDataEnvio] = useState(() => new Date().toISOString().slice(0, 10));
  const [descricao, setDescricao] = useState('');
  const [custo, setCusto] = useState<number | ''>('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => subscribeManutencoesPorEquipamento(uid, equip.id, setHistorico), [uid, equip.id]);

  async function onEnviar(e: React.FormEvent) {
    e.preventDefault();
    if (!confirm('CONFIRMAÇÃO: Enviar equipamento para manutenção? O status passará a MANUTENÇÃO.')) return;
    setBusy(true);
    setErr(null);
    try {
      await enviarParaManutencao(uid, equip.id, {
        dataEnvio,
        tipo,
        descricao: descricao.trim(),
        custo: custo === '' ? null : Number(custo),
        dataRetorno: null
      });
      setDescricao('');
      setCusto('');
    } catch (er: any) {
      setErr(er?.message ?? 'Falha ao registrar.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app-fullscreen-stack">
      <div className="app-fs-header d-flex align-items-center gap-2 flex-wrap border-bottom border-light border-opacity-10 py-2 px-3">
        <button type="button" className="btn btn-outline-light btn-sm" onClick={() => {
          if (!confirm('Fechar manutenção e voltar ao estoque?')) return;
          onClose();
        }}>
          <i className="bi bi-arrow-left me-1"></i>Voltar
        </button>
        <div className="flex-grow-1 min-w-0">
          <div className="text-white fw-semibold text-truncate">Manutenção • {equip.nome}</div>
          <div className="text-white-50 small">#{equip.id.slice(0, 8)}</div>
        </div>
        <button
          type="button"
          className="btn btn-outline-light btn-sm"
          onClick={() => {
            if (!confirm('Abrir faceplate deste equipamento?')) return;
            openPrintHtml(`Faceplate ${equip.nome}`, buildFaceplateEquipamentoHtml(equip));
          }}
        >
          <i className="bi bi-upc-scan me-1"></i>Faceplate
        </button>
      </div>
      <div className="app-fs-body overflow-auto p-3">
        <div className="row g-3">
          <div className="col-12 col-xl-5">
            <div className="card p-3">
              <div className="fw-semibold text-white">Enviar para manutenção</div>
              <div className="text-white-50 small mt-1">Ao salvar, o equipamento ficará com status MANUTENÇÃO.</div>
              <form className="mt-3" onSubmit={onEnviar}>
                <div className="row g-2">
                  <div className="col-6">
                    <label className="form-label text-white-50 small">Data envio</label>
                    <input className="form-control" type="date" value={dataEnvio} onChange={(ev) => setDataEnvio(ev.target.value)} required />
                  </div>
                  <div className="col-6">
                    <label className="form-label text-white-50 small">Tipo</label>
                    <select className="form-select" value={tipo} onChange={(ev) => setTipo(ev.target.value as TipoManutencao)}>
                      <option value="PREVENTIVA">PREVENTIVA</option>
                      <option value="CORRETIVA">CORRETIVA</option>
                    </select>
                  </div>
                  <div className="col-12">
                    <label className="form-label text-white-50 small">Descrição</label>
                    <input className="form-control" value={descricao} onChange={(ev) => setDescricao(ev.target.value)} placeholder="Ex.: troca de escovas…" required />
                  </div>
                  <div className="col-12">
                    <label className="form-label text-white-50 small">Custo (R$)</label>
                    <input className="form-control" type="number" step="0.01" min="0" value={custo} onChange={(ev) => setCusto(ev.target.value === '' ? '' : Number(ev.target.value))} />
                  </div>
                </div>
                <div className="mt-3 d-flex justify-content-end">
                  <button className="btn btn-primary" type="submit" disabled={busy}>
                    <i className="bi bi-tools me-1"></i>Salvar
                  </button>
                </div>
              </form>
              {err ? <div className="alert alert-danger border-0 mt-2 mb-0 small">{err}</div> : null}
            </div>
          </div>
          <div className="col-12 col-xl-7">
            <div className="card p-3">
              <div className="d-flex align-items-center justify-content-between">
                <div className="fw-semibold text-white">Histórico</div>
                <div className="text-white-50 small">Registros: {historico.length}</div>
              </div>
              <div className="table-responsive app-table-scroll mt-3">
                <table className="table table-sm align-middle table-solid mb-0">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Envio</th>
                      <th>Retorno</th>
                      <th>Tipo</th>
                      <th>Descrição</th>
                      <th>Custo</th>
                      <th className="text-end">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historico.map((m) => (
                      <tr key={m.id}>
                        <td>{m.id.slice(0, 6)}</td>
                        <td>{m.dataEnvio}</td>
                        <td>{m.dataRetorno ?? '—'}</td>
                        <td>
                          <span className="badge text-bg-secondary">{m.tipo}</span>
                        </td>
                        <td>{m.descricao}</td>
                        <td>{m.custo != null ? Number(m.custo).toFixed(2) : '—'}</td>
                        <td className="text-end">
                          {!m.dataRetorno ? (
                            <button
                              className="btn btn-outline-light btn-sm"
                              type="button"
                              onClick={async () => {
                                const dr = prompt('Data de retorno (aaaa-mm-dd):', new Date().toISOString().slice(0, 10));
                                if (!dr || !/^\d{4}-\d{2}-\d{2}$/.test(dr)) return;
                                if (!confirm('CONFIRMAÇÃO: Registrar retorno e liberar equipamento se não houver outra manutenção aberta?')) return;
                                setBusy(true);
                                try {
                                  await registrarRetornoManutencao(uid, m.id, dr);
                                } catch (er: any) {
                                  alert(er?.message ?? 'Falha ao retornar.');
                                } finally {
                                  setBusy(false);
                                }
                              }}
                            >
                              <i className="bi bi-check2-circle me-1"></i>Retornar
                            </button>
                          ) : (
                            <span className="text-white-50 small">Finalizada</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {historico.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="text-white-50 text-center py-3">
                          Nenhum registro.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
