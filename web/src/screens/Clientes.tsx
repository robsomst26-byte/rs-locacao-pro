import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Cliente, ClienteCreate, createCliente, enderecoParaExibicao, removeCliente, subscribeClientes, updateCliente } from '../data/clientes';
import { formatCnpj, formatCpf, onlyDigits, validateDocumentoForTipo, validateDocumentoMinimoEdicao } from '../util/brasilDoc';
import { consultarCep } from '../util/viacep';

const emptyForm = (): ClienteCreate => ({
  tipo: 'PF',
  nomeRazaoSocial: '',
  documento: '',
  telefone: '',
  email: '',
  cep: '',
  logradouro: '',
  numero: '',
  complemento: '',
  bairro: '',
  cidade: '',
  uf: '',
  enderecoCompleto: ''
});

function clienteFormForEdit(c: Cliente): ClienteCreate {
  const docFmt = c.tipo === 'PF' ? formatCpf(c.documento) : formatCnpj(c.documento);
  return {
    tipo: c.tipo,
    nomeRazaoSocial: c.nomeRazaoSocial,
    documento: docFmt,
    telefone: c.telefone ?? '',
    email: c.email ?? '',
    cep: c.cep ?? '',
    logradouro: c.logradouro ?? '',
    numero: c.numero ?? '',
    complemento: c.complemento ?? '',
    bairro: c.bairro ?? '',
    cidade: c.cidade ?? '',
    uf: c.uf ?? '',
    enderecoCompleto: c.enderecoCompleto ?? ''
  };
}

export function Clientes({
  uid,
  onIrParaLocacaoComCliente
}: {
  uid: string;
  onIrParaLocacaoComCliente?: (clienteId: string) => void;
}) {
  const [items, setItems] = useState<Cliente[]>([]);
  const [filtroLista, setFiltroLista] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [cepLoading, setCepLoading] = useState(false);

  const [form, setForm] = useState<ClienteCreate>(() => emptyForm());
  const [editing, setEditing] = useState<Cliente | null>(null);
  const [editForm, setEditForm] = useState<ClienteCreate | null>(null);
  const [visualizando, setVisualizando] = useState<Cliente | null>(null);

  useEffect(() => {
    return subscribeClientes(uid, setItems);
  }, [uid]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const itensFiltrados = useMemo(() => {
    const s = filtroLista.trim().toLowerCase();
    if (!s) return items;
    return items.filter((c) => {
      const hay = `${c.nomeRazaoSocial} ${c.documento} ${c.telefone ?? ''} ${c.email ?? ''} ${enderecoParaExibicao(c)}`.toLowerCase();
      return hay.includes(s);
    });
  }, [items, filtroLista]);

  const fecharModalEdicao = useCallback(() => {
    setErr(null);
    setEditing(null);
  }, []);

  const fecharVisualizacao = useCallback(() => setVisualizando(null), []);

  useEffect(() => {
    if (!visualizando) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') fecharVisualizacao();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [visualizando, fecharVisualizacao]);

  useEffect(() => {
    if (!editing) {
      setEditForm(null);
      return;
    }
    setEditForm(clienteFormForEdit(editing));
  }, [editing]);

  const canSave = useMemo(() => {
    if (form.nomeRazaoSocial.trim().length === 0) return false;
    return validateDocumentoForTipo(form.tipo, form.documento) === null;
  }, [form]);

  function onDocumentInput(value: string, tipo: 'PF' | 'PJ', isEdit: boolean) {
    const fmt = tipo === 'PF' ? formatCpf(value) : formatCnpj(value);
    if (isEdit) setEditForm((s) => (s ? { ...s, documento: fmt } : s));
    else setForm((f) => ({ ...f, documento: fmt }));
  }

  async function preencherCep(isEdit: boolean) {
    const raw = isEdit ? editForm?.cep : form.cep;
    if (!raw || onlyDigits(raw).length !== 8) {
      setErr('Informe um CEP com 8 dígitos.');
      return;
    }
    setCepLoading(true);
    setErr(null);
    try {
      const d = await consultarCep(raw);
      const patch = {
        cep: onlyDigits(d.cep),
        logradouro: d.logradouro || '',
        bairro: d.bairro || '',
        cidade: d.localidade || '',
        uf: d.uf || '',
        complemento: d.complemento || ''
      };
      if (isEdit) setEditForm((s) => (s ? { ...s, ...patch } : s));
      else setForm((f) => ({ ...f, ...patch }));
    } catch (e: any) {
      setErr(e?.message ?? 'CEP não localizado.');
    } finally {
      setCepLoading(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSave) return;
    const docErr = validateDocumentoForTipo(form.tipo, form.documento);
    if (docErr) {
      setErr(docErr);
      return;
    }
    setErr(null);
    setSaving(true);
    try {
      await createCliente(uid, {
        ...form,
        documento: onlyDigits(form.documento),
        email: form.email?.trim() ? form.email.trim() : null
      });
      setForm(emptyForm());
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao salvar.');
    } finally {
      setSaving(false);
    }
  }

  async function onSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing || !editForm) return;
    const docErr = validateDocumentoMinimoEdicao(editForm.tipo, editForm.documento);
    if (docErr) {
      setErr(docErr);
      return;
    }
    setErr(null);
    setSaving(true);
    try {
      await updateCliente(uid, editing.id, {
        ...editForm,
        documento: onlyDigits(editForm.documento),
        email: editForm.email?.trim() ? editForm.email.trim() : null
      });
      setErr(null);
      setToast('Cliente salvo.');
      fecharModalEdicao();
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao atualizar.');
    } finally {
      setSaving(false);
    }
  }

  async function onRemove(id: string) {
    if (!confirm('Remover este cliente permanentemente?')) return;
    setErr(null);
    try {
      await removeCliente(uid, id);
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao remover.');
    }
  }

  function openEdit(c: Cliente) {
    setErr(null);
    setVisualizando(null);
    setEditing(c);
  }

  function docParaExibir(c: Cliente) {
    return c.tipo === 'PF' ? formatCpf(c.documento) : formatCnpj(c.documento);
  }

  useEffect(() => {
    if (!editing) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') fecharModalEdicao();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [editing, fecharModalEdicao]);

  const formEndereco = (
    <>
      <div className="col-12 col-md-3">
        <label className="form-label text-white-50 small mb-1">CEP</label>
        <div className="input-group">
          <input
            className="form-control"
            value={form.cep}
            onChange={(e) => setForm((s) => ({ ...s, cep: e.target.value }))}
            placeholder="00000-000"
            maxLength={9}
          />
          <button type="button" className="btn btn-outline-light" disabled={cepLoading} onClick={() => preencherCep(false)}>
            {cepLoading ? '…' : 'Buscar'}
          </button>
        </div>
        <div className="text-white-50 small mt-1">ViaCEP (Brasil)</div>
      </div>
      <div className="col-12 col-md-6">
        <label className="form-label text-white-50 small mb-1">Logradouro</label>
        <input className="form-control" value={form.logradouro} onChange={(e) => setForm((s) => ({ ...s, logradouro: e.target.value }))} />
      </div>
      <div className="col-6 col-md-3">
        <label className="form-label text-white-50 small mb-1">Número</label>
        <input className="form-control" value={form.numero} onChange={(e) => setForm((s) => ({ ...s, numero: e.target.value }))} />
      </div>
      <div className="col-12 col-md-4">
        <label className="form-label text-white-50 small mb-1">Complemento</label>
        <input className="form-control" value={form.complemento ?? ''} onChange={(e) => setForm((s) => ({ ...s, complemento: e.target.value }))} />
      </div>
      <div className="col-12 col-md-4">
        <label className="form-label text-white-50 small mb-1">Bairro</label>
        <input className="form-control" value={form.bairro} onChange={(e) => setForm((s) => ({ ...s, bairro: e.target.value }))} />
      </div>
      <div className="col-6 col-md-2">
        <label className="form-label text-white-50 small mb-1">UF</label>
        <input className="form-control" maxLength={2} value={form.uf} onChange={(e) => setForm((s) => ({ ...s, uf: e.target.value.toUpperCase() }))} />
      </div>
      <div className="col-6 col-md-6">
        <label className="form-label text-white-50 small mb-1">Cidade</label>
        <input className="form-control" value={form.cidade} onChange={(e) => setForm((s) => ({ ...s, cidade: e.target.value }))} />
      </div>
    </>
  );

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div>
          <h2 className="text-white mb-1">Clientes</h2>
          <div className="text-white-50">Cadastro com CPF/CNPJ validado e endereço por CEP.</div>
        </div>
      </div>

      <div className="card p-2 p-lg-3 mb-3">
        <div className="fw-semibold text-white mb-2">Novo cliente</div>
        <form onSubmit={onSubmit} className="row g-2">
          <div className="col-12 col-md-3">
            <label className="form-label text-white-50 small mb-1">Tipo</label>
            <select
              className="form-select"
              value={form.tipo}
              onChange={(e) => setForm((s) => ({ ...s, tipo: e.target.value as 'PF' | 'PJ' }))}
            >
              <option value="PF">PF (CPF)</option>
              <option value="PJ">PJ (CNPJ)</option>
            </select>
          </div>
          <div className="col-12 col-md-3">
            <label className="form-label text-white-50 small mb-1">{form.tipo === 'PF' ? 'CPF' : 'CNPJ'}</label>
            <input
              className="form-control"
              value={form.documento}
              onChange={(e) => onDocumentInput(e.target.value, form.tipo, false)}
              placeholder={form.tipo === 'PF' ? '000.000.000-00' : '00.000.000/0000-00'}
              required
            />
          </div>
          <div className="col-12 col-md-6">
            <label className="form-label text-white-50 small mb-1">Nome / Razão social</label>
            <input
              className="form-control"
              value={form.nomeRazaoSocial}
              onChange={(e) => setForm((s) => ({ ...s, nomeRazaoSocial: e.target.value }))}
              required
            />
          </div>
          <div className="col-12 col-md-3">
            <label className="form-label text-white-50 small mb-1">Telefone</label>
            <input className="form-control" value={form.telefone} onChange={(e) => setForm((s) => ({ ...s, telefone: e.target.value }))} />
          </div>
          <div className="col-12 col-md-3">
            <label className="form-label text-white-50 small mb-1">Email (opcional)</label>
            <input className="form-control" type="email" value={form.email ?? ''} onChange={(e) => setForm((s) => ({ ...s, email: e.target.value }))} />
          </div>
          {formEndereco}
          <div className="col-12 d-flex align-items-center justify-content-between gap-2 mt-2">
            <button type="submit" className="btn btn-primary" disabled={!canSave || saving}>
              {saving ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </form>
        {toast ? (
          <div className="alert alert-success border-0 mt-3 mb-0 py-2" role="status">
            {toast}
          </div>
        ) : null}
        {err ? <div className="alert alert-danger border-0 mt-3 mb-0">{err}</div> : null}
      </div>

      <div style={{ marginTop: 12 }}>
        <div className="d-flex flex-column flex-md-row flex-wrap align-items-stretch align-items-md-center justify-content-between gap-2 mb-2">
          <div className="fw-semibold text-white">Lista</div>
          <div className="d-flex gap-2 align-items-center flex-grow-1" style={{ minWidth: 'min(100%, 280px)', maxWidth: 420 }}>
            <input
              className="form-control form-control-sm"
              placeholder="Filtrar por nome, documento, telefone, e-mail ou endereço…"
              value={filtroLista}
              onChange={(e) => setFiltroLista(e.target.value)}
              aria-label="Filtrar clientes"
            />
          </div>
        </div>
        {items.length === 0 ? (
          <div className="text-white-50 mt-2">Nenhum cliente ainda.</div>
        ) : (
          <>
            <div className="d-lg-none">
              {itensFiltrados.map((c) => (
                <div key={`mc-${c.id}`} className="app-mobile-card mb-2">
                  <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                    <div className="min-w-0">
                      <div className="app-mobile-label">Nome</div>
                      <button
                        type="button"
                        className="p-0 border-0 bg-transparent fw-bold text-start text-break"
                        style={{ color: '#0b2a5b', cursor: 'pointer' }}
                        onClick={() => {
                          setEditing(null);
                          setVisualizando(c);
                        }}
                      >
                        {c.nomeRazaoSocial}
                      </button>
                    </div>
                    <div className="app-mobile-actions d-flex flex-wrap gap-1 justify-content-end flex-shrink-0">
                      <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => openEdit(c)}>
                        <i className="bi bi-pencil me-1"></i>Editar
                      </button>
                      <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => onRemove(c.id)}>
                        Remover
                      </button>
                    </div>
                  </div>
                  <div className="row g-2 small">
                    <div className="col-4">
                      <div className="app-mobile-label">Tipo</div>
                      <div>{c.tipo}</div>
                    </div>
                    <div className="col-8">
                      <div className="app-mobile-label">Documento</div>
                      <div className="text-break">{c.documento}</div>
                    </div>
                    <div className="col-12">
                      <div className="app-mobile-label">Telefone</div>
                      <div>{c.telefone || '—'}</div>
                    </div>
                    <div className="col-12">
                      <div className="app-mobile-label">E-mail</div>
                      <div className="text-break">{c.email || '—'}</div>
                    </div>
                    <div className="col-12">
                      <div className="app-mobile-label">Endereço</div>
                      <div className="text-break small">{enderecoParaExibicao(c)}</div>
                    </div>
                  </div>
                </div>
              ))}
              {items.length > 0 && itensFiltrados.length === 0 ? (
                <div className="text-white-50 small py-3 text-center">Nenhum cliente corresponde ao filtro.</div>
              ) : null}
            </div>
            <div className="card p-0 table-solid overflow-auto d-none d-lg-block app-table-scroll">
              <table className="table mb-0 table-sticky-actions">
                <thead>
                  <tr>
                    <th>Nome</th>
                    <th>Tipo</th>
                    <th>Documento</th>
                    <th>Telefone</th>
                    <th>Email</th>
                    <th>Endereço</th>
                    <th style={{ width: 1 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {itensFiltrados.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <button
                          type="button"
                          className="p-0 border-0 bg-transparent fw-semibold text-start text-decoration-underline shadow-none align-baseline"
                          style={{ color: 'inherit', cursor: 'pointer' }}
                          onClick={() => {
                            setEditing(null);
                            setVisualizando(c);
                          }}
                        >
                          {c.nomeRazaoSocial}
                        </button>
                      </td>
                      <td>{c.tipo}</td>
                      <td>{c.documento}</td>
                      <td>{c.telefone || '—'}</td>
                      <td>{c.email || '—'}</td>
                      <td className="small">{enderecoParaExibicao(c)}</td>
                      <td className="text-end text-nowrap">
                        <button type="button" className="btn btn-outline-light btn-sm me-1" onClick={() => openEdit(c)}>
                          <i className="bi bi-pencil me-1"></i>Editar
                        </button>
                        <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => onRemove(c.id)}>
                          Remover
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {items.length > 0 && itensFiltrados.length === 0 ? (
                <div className="text-white-50 small px-3 py-2 border-top border-light border-opacity-10">Nenhum cliente corresponde ao filtro.</div>
              ) : null}
            </div>
          </>
        )}
      </div>

      {visualizando ? (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-2 p-md-3"
          style={{ zIndex: 1075, background: 'rgba(15, 23, 42, 0.72)' }}
          role="presentation"
          onMouseDown={(ev) => {
            if (ev.target === ev.currentTarget) fecharVisualizacao();
          }}
        >
          <div
            className="card shadow-lg border border-light border-opacity-25 w-100 overflow-auto"
            style={{ maxWidth: 640, maxHeight: '96vh', background: '#0f172a', color: 'rgba(255,255,255,.92)' }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="visualizarClienteTitulo"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="card-header border-0 border-bottom border-light border-opacity-10 d-flex align-items-center justify-content-between py-3">
              <div id="visualizarClienteTitulo" className="fw-semibold">
                Cliente
              </div>
              <button type="button" className="btn-close btn-close-white" aria-label="Fechar" onClick={fecharVisualizacao}></button>
            </div>
            <div className="card-body pt-3">
              <div className="row g-2 small">
                <div className="col-12">
                  <div className="text-white-50 mb-1">Nome / Razão social</div>
                  <div className="fw-semibold fs-6">{visualizando.nomeRazaoSocial}</div>
                </div>
                <div className="col-6">
                  <div className="text-white-50 mb-1">Tipo</div>
                  <div>{visualizando.tipo === 'PF' ? 'Pessoa física' : 'Pessoa jurídica'}</div>
                </div>
                <div className="col-6">
                  <div className="text-white-50 mb-1">{visualizando.tipo === 'PF' ? 'CPF' : 'CNPJ'}</div>
                  <div>{docParaExibir(visualizando)}</div>
                </div>
                <div className="col-12 col-md-6">
                  <div className="text-white-50 mb-1">Telefone</div>
                  <div>{visualizando.telefone?.trim() ? visualizando.telefone : '—'}</div>
                </div>
                <div className="col-12 col-md-6">
                  <div className="text-white-50 mb-1">E-mail</div>
                  <div>{visualizando.email?.trim() ? visualizando.email : '—'}</div>
                </div>
                <div className="col-12">
                  <div className="text-white-50 mb-1">Endereço</div>
                  <div>{enderecoParaExibicao(visualizando)}</div>
                </div>
              </div>
              <div className="mt-4 d-flex flex-wrap gap-2 justify-content-end">
                <button type="button" className="btn btn-outline-light" onClick={fecharVisualizacao}>
                  Voltar
                </button>
                {onIrParaLocacaoComCliente ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      onIrParaLocacaoComCliente(visualizando.id);
                      fecharVisualizacao();
                    }}
                  >
                    <i className="bi bi-file-earmark-text me-1"></i>
                    Locação
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {editing && editForm ? (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-2 p-md-3 cliente-edit-overlay"
          style={{ zIndex: 1080, background: 'rgba(15, 23, 42, 0.72)' }}
          role="presentation"
          onMouseDown={(ev) => {
            if (ev.target === ev.currentTarget) fecharModalEdicao();
          }}
        >
          <div
            className="card shadow-lg border border-light border-opacity-25 w-100 overflow-auto"
            style={{ maxWidth: 960, maxHeight: '96vh', background: '#0f172a', color: 'rgba(255,255,255,.92)' }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="editClienteTitle"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="card-header border-0 border-bottom border-light border-opacity-10 d-flex align-items-center justify-content-between py-3">
              <div id="editClienteTitle" className="fw-semibold">
                Editar cliente
              </div>
              <button type="button" className="btn-close btn-close-white" aria-label="Fechar" onClick={fecharModalEdicao}></button>
            </div>
            <div className="card-body pt-3">
              <form onSubmit={onSaveEdit} className="row g-2">
                  {err ? (
                    <div className="col-12">
                      <div className="alert alert-danger border-0 mb-0 py-2 small">{err}</div>
                    </div>
                  ) : null}
                  <div className="col-12 col-md-3">
                    <label className="form-label text-white-50 small mb-1">Tipo</label>
                    <select
                      className="form-select"
                      value={editForm.tipo}
                      onChange={(e) => setEditForm((s) => (s ? { ...s, tipo: e.target.value as 'PF' | 'PJ' } : s))}
                    >
                      <option value="PF">PF</option>
                      <option value="PJ">PJ</option>
                    </select>
                  </div>
                  <div className="col-12 col-md-3">
                    <label className="form-label text-white-50 small mb-1">{editForm.tipo === 'PF' ? 'CPF' : 'CNPJ'}</label>
                    <input
                      className="form-control"
                      value={editForm.documento}
                      onChange={(e) => onDocumentInput(e.target.value, editForm.tipo, true)}
                      required
                    />
                  </div>
                  <div className="col-12 col-md-6">
                    <label className="form-label text-white-50 small mb-1">Nome / Razão social</label>
                    <input
                      className="form-control"
                      value={editForm.nomeRazaoSocial}
                      onChange={(e) => setEditForm((s) => (s ? { ...s, nomeRazaoSocial: e.target.value } : s))}
                      required
                    />
                  </div>
                  <div className="col-12 col-md-3">
                    <label className="form-label text-white-50 small mb-1">Telefone</label>
                    <input
                      className="form-control"
                      value={editForm.telefone}
                      onChange={(e) => setEditForm((s) => (s ? { ...s, telefone: e.target.value } : s))}
                    />
                  </div>
                  <div className="col-12 col-md-3">
                    <label className="form-label text-white-50 small mb-1">Email</label>
                    <input
                      className="form-control"
                      type="email"
                      value={editForm.email ?? ''}
                      onChange={(e) => setEditForm((s) => (s ? { ...s, email: e.target.value } : s))}
                    />
                  </div>
                  <div className="col-12 col-md-3">
                    <label className="form-label text-white-50 small mb-1">CEP</label>
                    <div className="input-group">
                      <input
                        className="form-control"
                        value={editForm.cep}
                        onChange={(e) => setEditForm((s) => (s ? { ...s, cep: e.target.value } : s))}
                      />
                      <button type="button" className="btn btn-outline-light" disabled={cepLoading} onClick={() => preencherCep(true)}>
                        Buscar
                      </button>
                    </div>
                  </div>
                  <div className="col-12 col-md-6">
                    <label className="form-label text-white-50 small mb-1">Logradouro</label>
                    <input
                      className="form-control"
                      value={editForm.logradouro}
                      onChange={(e) => setEditForm((s) => (s ? { ...s, logradouro: e.target.value } : s))}
                    />
                  </div>
                  <div className="col-6 col-md-3">
                    <label className="form-label text-white-50 small mb-1">Número</label>
                    <input
                      className="form-control"
                      value={editForm.numero}
                      onChange={(e) => setEditForm((s) => (s ? { ...s, numero: e.target.value } : s))}
                    />
                  </div>
                  <div className="col-12 col-md-4">
                    <label className="form-label text-white-50 small mb-1">Complemento</label>
                    <input
                      className="form-control"
                      value={editForm.complemento ?? ''}
                      onChange={(e) => setEditForm((s) => (s ? { ...s, complemento: e.target.value } : s))}
                    />
                  </div>
                  <div className="col-12 col-md-4">
                    <label className="form-label text-white-50 small mb-1">Bairro</label>
                    <input
                      className="form-control"
                      value={editForm.bairro}
                      onChange={(e) => setEditForm((s) => (s ? { ...s, bairro: e.target.value } : s))}
                    />
                  </div>
                  <div className="col-6 col-md-2">
                    <label className="form-label text-white-50 small mb-1">UF</label>
                    <input
                      className="form-control"
                      maxLength={2}
                      value={editForm.uf}
                      onChange={(e) => setEditForm((s) => (s ? { ...s, uf: e.target.value.toUpperCase() } : s))}
                    />
                  </div>
                  <div className="col-6 col-md-6">
                    <label className="form-label text-white-50 small mb-1">Cidade</label>
                    <input
                      className="form-control"
                      value={editForm.cidade}
                      onChange={(e) => setEditForm((s) => (s ? { ...s, cidade: e.target.value } : s))}
                    />
                  </div>
                  <div className="col-12 mt-2 d-flex gap-2 justify-content-end flex-wrap">
                    <button type="button" className="btn btn-outline-light" onClick={fecharModalEdicao}>
                      Cancelar
                    </button>
                    <button type="submit" className="btn btn-primary" disabled={saving}>
                      {saving ? 'Salvando…' : 'Salvar'}
                    </button>
                  </div>
                </form>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
