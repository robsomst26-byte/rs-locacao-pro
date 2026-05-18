import React, { useEffect, useState } from 'react';
import { defaultModeloContrato, defaultModeloOrcamento, getAppConfig, saveAppConfig } from '../data/config';

const usoSistemaTexto = `Visão geral
Sistema online com Supabase (Auth + Postgres + Storage).
Cada usuário (UID) enxerga somente os próprios dados.

Home (Dashboard)
Filtro por datas: faturamento, custos, gráficos (em evolução).

Estoque
Cadastro de equipamentos (compra, vida útil, preços, status) e upload de fotos.

Clientes
PF/PJ, documento, cadastro e listagem.

Locação
Criar contrato (reserva estoque) ou orçamento (não altera estoque) com cálculo automático.

Contratos
Detalhe, PDF, recibo (em evolução contínua).

Financeiro
Filtro de contratos, manutenção no período, investimentos e custos mensais.

Configurações
Modelos de texto para contrato e orçamento (placeholders \${...}).

Suporte
Menu Suporte → WhatsApp.`;

export function Configuracoes({ uid }: { uid: string }) {
  const [modeloContrato, setModeloContrato] = useState(defaultModeloContrato);
  const [modeloOrcamento, setModeloOrcamento] = useState(defaultModeloOrcamento);
  const [pixChave, setPixChave] = useState('');
  const [pixNomeRecebedor, setPixNomeRecebedor] = useState('');
  const [pixCidade, setPixCidade] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const cfg = await getAppConfig(uid);
        if (cancelled) return;
        if (cfg.modeloContrato) setModeloContrato(cfg.modeloContrato);
        if (cfg.modeloOrcamento) setModeloOrcamento(cfg.modeloOrcamento);
        setPixChave(cfg.pixChave ?? '');
        setPixNomeRecebedor(cfg.pixNomeRecebedor ?? '');
        setPixCidade(cfg.pixCidade ?? '');
      } catch (e: any) {
        if (!cancelled) setErr(e?.message ?? 'Falha ao carregar configurações.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [uid]);

  async function onSaveContrato() {
    setErr(null);
    setSaving(true);
    try {
      await saveAppConfig(uid, { modeloContrato });
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao salvar.');
    } finally {
      setSaving(false);
    }
  }

  async function onSaveOrcamento() {
    setErr(null);
    setSaving(true);
    try {
      await saveAppConfig(uid, { modeloOrcamento });
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao salvar.');
    } finally {
      setSaving(false);
    }
  }

  async function onSavePix() {
    setErr(null);
    setSaving(true);
    try {
      await saveAppConfig(uid, {
        pixChave: pixChave.trim() || null,
        pixNomeRecebedor: pixNomeRecebedor.trim() || null,
        pixCidade: pixCidade.trim() || null
      });
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao salvar.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="d-flex flex-column flex-md-row flex-wrap align-items-stretch align-items-md-center justify-content-between gap-2 mb-3">
        <div>
          <h2 className="text-white mb-1">Configurações</h2>
          <div className="text-white-50">Modelos de documentos (contrato e orçamento)</div>
        </div>
        <button type="button" className="btn btn-outline-light" data-bs-toggle="modal" data-bs-target="#modalUsoSistema">
          <i className="bi bi-book me-1"></i>Uso do sistema
        </button>
      </div>

      <div className="modal fade" id="modalUsoSistema" tabIndex={-1} aria-hidden="true">
        <div className="modal-dialog modal-lg modal-dialog-scrollable">
          <div
            className="modal-content"
            style={{ background: '#0f172a', color: 'rgba(255,255,255,.92)', border: '1px solid rgba(255,255,255,.12)' }}
          >
            <div className="modal-header border-0">
              <div className="fw-semibold">Modo de operação — RS Locação Pro</div>
              <button type="button" className="btn-close btn-close-white" data-bs-dismiss="modal"></button>
            </div>
            <div className="modal-body pt-0 small text-white-50" style={{ whiteSpace: 'pre-line' }}>
              {usoSistemaTexto}
            </div>
          </div>
        </div>
      </div>

      {err ? <div className="alert alert-danger border-0 mb-3">{err}</div> : null}

      <div className="card p-2 p-lg-3 mb-3">
        <div className="fw-semibold text-white">PIX — QR Code em Pagamentos</div>
        <div className="text-white-50 small mt-1">
          Cadastre a chave PIX da empresa para gerar QR Code ao registrar pagamento em PIX na aba Contratos.
        </div>
        <div className="row g-2 mt-3">
          <div className="col-12 col-md-6">
            <label className="form-label text-white-50 small mb-1">Chave PIX</label>
            <input className="form-control" value={pixChave} onChange={(e) => setPixChave(e.target.value)} placeholder="E-mail, CPF, CNPJ, telefone ou chave aleatória" />
          </div>
          <div className="col-12 col-md-3">
            <label className="form-label text-white-50 small mb-1">Nome do recebedor</label>
            <input className="form-control" value={pixNomeRecebedor} onChange={(e) => setPixNomeRecebedor(e.target.value)} placeholder="Como no Pix (máx. 25 caracteres)" />
          </div>
          <div className="col-12 col-md-3">
            <label className="form-label text-white-50 small mb-1">Cidade</label>
            <input className="form-control" value={pixCidade} onChange={(e) => setPixCidade(e.target.value)} placeholder="Ex.: SAO PAULO" />
          </div>
        </div>
        <div className="mt-3 d-flex justify-content-end">
          <button type="button" className="btn btn-outline-light" disabled={saving} onClick={() => void onSavePix()}>
            <i className="bi bi-save me-1"></i>Salvar dados PIX
          </button>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-12 col-xl-6">
          <div className="card p-2 p-lg-3">
            <div className="fw-semibold">Cláusulas / modelo do contrato</div>
            <div className="text-white-50 small mt-1">Texto padrão ao criar um novo contrato.</div>

            <div className="mt-3">
              <textarea className="form-control" rows={14} value={modeloContrato} onChange={(e) => setModeloContrato(e.target.value)} />
              <div className="mt-3 d-flex justify-content-end">
                <button
                  className="btn btn-primary"
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    if (!confirm('Confirmar atualização do modelo do contrato?')) return;
                    void onSaveContrato();
                  }}
                >
                  <i className="bi bi-save me-1"></i>Salvar modelo do contrato
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="col-12 col-xl-6">
          <div className="card p-2 p-lg-3">
            <div className="fw-semibold">Modelo do orçamento</div>
            <div className="text-white-50 small mt-1">Usado ao gerar orçamento (não é contrato).</div>

            <div className="mt-3">
              <textarea className="form-control" rows={14} value={modeloOrcamento} onChange={(e) => setModeloOrcamento(e.target.value)} />
              <div className="mt-3 d-flex justify-content-end">
                <button
                  className="btn btn-primary"
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    if (!confirm('Confirmar atualização do modelo do orçamento?')) return;
                    void onSaveOrcamento();
                  }}
                >
                  <i className="bi bi-save me-1"></i>Salvar modelo do orçamento
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="text-white-50 small mt-3">
        Ajustes de investimento e custos fixos para o dashboard ficam no <span className="text-white">Financeiro</span>.
      </div>
    </>
  );
}
