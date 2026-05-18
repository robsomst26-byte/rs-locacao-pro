import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { requireSupabase, supabase } from '../supabase';
import { STORAGE_BUCKET, userUploadPath } from '../data/storagePaths';
import type { Contrato, StatusPagamento, UnidadeRenovacao } from '../data/locacao';
import {
  addDiasDataIso,
  addMesesDataIso,
  calcularAdicionalRenovacaoTotal,
  calcularValorLocacaoLinhas,
  codigoDocumentoPublico,
  getContrato,
  labelStatusPagamento,
  labelUnidadeRenovacao,
  montarDetalheRenovacaoLinhas,
  parseMoneyBrInput,
  renovarContratoLocacao,
  sincronizarTextoContratoPdf,
  subscribeContratosCollection,
  textoPlaceholderRenovacao,
  updateContratoCampos,
  registrarPagamentoCompleto,
  renderTextoContrato,
  renderTextoOrcamento
} from '../data/locacao';
import { getCliente } from '../data/clientes';
import { defaultModeloContrato, defaultModeloOrcamento, getAppConfig } from '../data/config';
import {
  buildContratoPdfHtml,
  buildOrcamentoPdfHtml,
  buildReciboPagamentoHtml,
  openPrintHtml,
  resolveTextoContratoPdf,
  resolveTextoOrcamentoPdf
} from '../util/pdf';
import { gerarPixQrDataUrl } from '../util/pix';
import { montarUrlWhatsApp, telefoneParaWaMe } from '../util/whatsapp';

const FORMAS_PAG = ['PIX', 'Dinheiro', 'Cartão crédito', 'Cartão débito', 'Transferência', 'Boleto', 'Outro'];

export function Contratos({
  uid,
  abrirContratoId,
  onAbrirContratoConsumed,
  onIrParaLocacaoComOrcamento
}: {
  uid: string;
  abrirContratoId?: string | null;
  onAbrirContratoConsumed?: () => void;
  onIrParaLocacaoComOrcamento?: (orcamentoId: string) => void;
}) {
  const [all, setAll] = useState<Contrato[]>([]);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Contrato | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [tab, setTab] = useState<'visao' | 'texto' | 'pag' | 'entrega'>('visao');
  const [textoEdicao, setTextoEdicao] = useState('');
  const [formaPagamento, setFormaPagamento] = useState('');
  const [valorPagoStr, setValorPagoStr] = useState('');
  const [dataPagamento, setDataPagamento] = useState('');
  const [statusPag, setStatusPag] = useState<StatusPagamento>('A_RECEBER');
  const [obsPag, setObsPag] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [reciboModalAberto, setReciboModalAberto] = useState(false);
  const [telefoneClienteWa, setTelefoneClienteWa] = useState<string | null>(null);
  const [pixQr, setPixQr] = useState<{ dataUrl: string; brCode: string } | null>(null);
  const [pixQrErr, setPixQrErr] = useState<string | null>(null);

  const [modalRenovar, setModalRenovar] = useState(false);
  const [renovarUnidade, setRenovarUnidade] = useState<UnidadeRenovacao>('DIARIA');
  const [renovarQtd, setRenovarQtd] = useState(1);

  const [taxaEntregaEdit, setTaxaEntregaEdit] = useState<string>('');
  const [dataVencimentoEdit, setDataVencimentoEdit] = useState('');
  const [entregaObs, setEntregaObs] = useState('');
  const [fotoEntregaFile, setFotoEntregaFile] = useState<File | null>(null);
  const canvasAssinRef = useRef<HTMLCanvasElement | null>(null);
  const assinDrawing = useRef(false);
  const [assinTouched, setAssinTouched] = useState(false);

  useEffect(() => subscribeContratosCollection(uid, setAll), [uid]);

  useEffect(() => {
    setReciboModalAberto(false);
    setModalRenovar(false);
  }, [detailId]);

  useEffect(() => {
    if (!abrirContratoId) return;
    setDetailId(abrirContratoId);
    setTab('visao');
    onAbrirContratoConsumed?.();
  }, [abrirContratoId, onAbrirContratoConsumed]);

  useEffect(() => {
    if (!detailId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    setErr(null);
    (async () => {
      const x = await getContrato(uid, detailId);
      if (cancelled) return;
      setDetail(x);
      if (x) {
        setTextoEdicao(x.tipo === 'CONTRATO' ? (x.textoContrato ?? '') : (x.textoOrcamento ?? ''));
        setFormaPagamento(x.formaPagamento ?? '');
        const vp = x.valorPago;
        const num = vp != null && vp !== undefined ? Number(vp) : Number(x.valorTotal ?? 0);
        setValorPagoStr(Number.isFinite(num) ? num.toFixed(2) : '');
        setDataPagamento(x.dataPagamento ?? '');
        setStatusPag((x.statusPagamento ?? 'A_RECEBER') as StatusPagamento);
        setObsPag(x.observacoesPagamento ?? '');
      }
      setDetailLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [detailId, uid]);

  useEffect(() => {
    if (!detail?.clienteId) {
      setTelefoneClienteWa(null);
      return;
    }
    let cancelled = false;
    getCliente(uid, detail.clienteId).then((c) => {
      if (cancelled) return;
      if (!c?.telefone) {
        setTelefoneClienteWa(null);
        return;
      }
      setTelefoneClienteWa(telefoneParaWaMe(c.telefone));
    });
    return () => {
      cancelled = true;
    };
  }, [detail?.clienteId, uid]);

  useEffect(() => {
    if (tab !== 'pag' || !detail || detail.tipo !== 'CONTRATO' || formaPagamento !== 'PIX') {
      setPixQr(null);
      setPixQrErr(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const cfg = await getAppConfig(uid);
        if (!cfg.pixChave?.trim()) {
          if (!cancelled) {
            setPixQrErr('Cadastre a chave PIX em Configurações.');
            setPixQr(null);
          }
          return;
        }
        const parsed = parseMoneyBrInput(valorPagoStr);
        const amt = parsed ?? Number(detail.valorTotal ?? 0);
        const r = await gerarPixQrDataUrl({
          pixKey: cfg.pixChave,
          merchantName: cfg.pixNomeRecebedor || 'Recebedor',
          merchantCity: cfg.pixCidade || 'SAO PAULO',
          amount: amt,
          reference: (() => {
            const ref = codigoDocumentoPublico(detail);
            const safe = ref !== '—' ? ref : detail.id.slice(0, 12);
            return safe.replace(/\W/g, '').slice(0, 25);
          })()
        });
        if (cancelled) return;
        if (!r.ok) {
          setPixQrErr(r.message);
          setPixQr(null);
          return;
        }
        setPixQrErr(null);
        setPixQr({ dataUrl: r.dataUrl, brCode: r.brCode });
      } catch (e: any) {
        if (!cancelled) {
          setPixQrErr(e?.message ?? 'Falha ao gerar PIX.');
          setPixQr(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tab, detail, formaPagamento, valorPagoStr, uid]);

  useEffect(() => {
    if (!detail || detail.tipo !== 'CONTRATO') return;
    setTaxaEntregaEdit(String(detail.taxaEntrega ?? 0));
    setEntregaObs(detail.entregaObservacao ?? '');
    setFotoEntregaFile(null);
    setAssinTouched(false);
    const cv = canvasAssinRef.current;
    if (cv) {
      const ctx = cv.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, cv.width, cv.height);
      }
    }
  }, [detail?.id, detail?.tipo]);

  useEffect(() => {
    if (!detail || detail.tipo !== 'CONTRATO') {
      setDataVencimentoEdit('');
      return;
    }
    setDataVencimentoEdit(detail.dataVencimentoPagamento ?? '');
  }, [detail?.id, detail?.tipo, detail?.dataVencimentoPagamento]);

  const previewRenovacao = useMemo(() => {
    if (!detail || detail.tipo !== 'CONTRATO') return null;
    const q = Math.max(1, Math.floor(Number(renovarQtd) || 1));
    const base = detail.dataFim;
    let novaFim: string;
    switch (renovarUnidade) {
      case 'DIARIA':
        novaFim = addDiasDataIso(base, q);
        break;
      case 'SEMANA':
        novaFim = addDiasDataIso(base, q * 7);
        break;
      case 'QUINZENA':
        novaFim = addDiasDataIso(base, q * 15);
        break;
      case 'MENSAL':
        novaFim = addMesesDataIso(base, q);
        break;
      default:
        novaFim = addDiasDataIso(base, q);
    }
    const va = calcularValorLocacaoLinhas(detail.linhas, detail.periodoLocacao, detail.dataInicio, base);
    const adicional = calcularAdicionalRenovacaoTotal(detail.linhas, renovarUnidade, q);
    const vl = Math.round((va + adicional) * 100) / 100;
    const taxa = Number(detail.taxaEntrega ?? 0);
    const total = Math.round((vl + taxa) * 100) / 100;
    const linhasDet = montarDetalheRenovacaoLinhas(detail, base, renovarUnidade, q);
    return { qtd: q, unidade: renovarUnidade, novaFim, valorLocacao: vl, valorAnterior: va, adicional, total, linhasDet };
  }, [detail, renovarQtd, renovarUnidade]);

  const assinLast = useRef({ x: 0, y: 0 });

  const iniciarAssinatura = useCallback(
    (ev: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
      ev.preventDefault();
      if ('touches' in ev && (!ev.touches || ev.touches.length === 0)) return;
      assinDrawing.current = true;
      setAssinTouched(true);
      const cv = canvasAssinRef.current;
      if (!cv) return;
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      const rect = cv.getBoundingClientRect();
      const clientX = 'touches' in ev ? ev.touches[0]!.clientX : ev.nativeEvent.clientX;
      const clientY = 'touches' in ev ? ev.touches[0]!.clientY : ev.nativeEvent.clientY;
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      assinLast.current = { x, y };
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    },
    []
  );

  const moverAssinatura = useCallback(
    (ev: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
      if (!assinDrawing.current) return;
      if ('touches' in ev && (!ev.touches || ev.touches.length === 0)) return;
      ev.preventDefault();
      const cv = canvasAssinRef.current;
      if (!cv) return;
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      const rect = cv.getBoundingClientRect();
      const clientX = 'touches' in ev ? ev.touches[0]!.clientX : ev.nativeEvent.clientX;
      const clientY = 'touches' in ev ? ev.touches[0]!.clientY : ev.nativeEvent.clientY;
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      ctx.beginPath();
      ctx.moveTo(assinLast.current.x, assinLast.current.y);
      ctx.lineTo(x, y);
      ctx.stroke();
      assinLast.current = { x, y };
    },
    []
  );

  const fimAssinatura = useCallback(() => {
    assinDrawing.current = false;
  }, []);

  function limparAssinatura() {
    const cv = canvasAssinRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cv.width, cv.height);
    setAssinTouched(false);
  }

  const contratos = useMemo(() => all.filter((c) => c.tipo === 'CONTRATO'), [all]);
  const orcamentos = useMemo(() => all.filter((c) => c.tipo === 'ORCAMENTO'), [all]);

  const [filtroLista, setFiltroLista] = useState('');
  const [filtroStatusLista, setFiltroStatusLista] = useState<'' | StatusPagamento>('');

  const contratosFiltrados = useMemo(() => {
    const q = filtroLista.trim().toLowerCase();
    return contratos.filter((c) => {
      if (q) {
        const blob = `${c.clienteNome ?? ''} ${c.clienteDocumento ?? ''} ${codigoDocumentoPublico(c)} ${c.dataVencimentoPagamento ?? ''}`.toLowerCase();
        if (!blob.includes(q)) return false;
      }
      if (filtroStatusLista && c.statusPagamento !== filtroStatusLista) return false;
      return true;
    });
  }, [contratos, filtroLista, filtroStatusLista]);

  const orcamentosFiltrados = useMemo(() => {
    const q = filtroLista.trim().toLowerCase();
    return orcamentos.filter((o) => {
      if (q) {
        const blob = `${o.clienteNome ?? ''} ${o.clienteDocumento ?? ''} ${codigoDocumentoPublico(o)}`.toLowerCase();
        if (!blob.includes(q)) return false;
      }
      if (filtroStatusLista && (o.statusPagamento ?? 'A_RECEBER') !== filtroStatusLista) return false;
      return true;
    });
  }, [orcamentos, filtroLista, filtroStatusLista]);

  async function pdfContrato(c: Contrato) {
    const texto = await resolveTextoContratoPdf(uid, c);
    const geradoEm = new Date().toLocaleString('pt-BR');
    const cod = codigoDocumentoPublico(c);
    openPrintHtml(`Contrato ${cod}`, buildContratoPdfHtml(c, texto, geradoEm));
  }

  async function pdfOrcamento(o: Contrato) {
    const texto = await resolveTextoOrcamentoPdf(uid, o);
    const geradoEm = new Date().toLocaleString('pt-BR');
    const cod = codigoDocumentoPublico(o);
    openPrintHtml(`Orçamento ${cod}`, buildOrcamentoPdfHtml(o, texto, geradoEm));
  }

  function fecharDetalhe() {
    setDetailId(null);
    setDetail(null);
    setTab('visao');
    setReciboModalAberto(false);
  }

  function pdfReciboPagamento(c: Contrato) {
    const geradoEm = new Date().toLocaleString('pt-BR');
    const cod = codigoDocumentoPublico(c);
    openPrintHtml(
      `Recibo ${cod}`,
      buildReciboPagamentoHtml({
        contratoCodigo: cod,
        clienteNome: c.clienteNome ?? '—',
        clienteDoc: c.clienteDocumento ?? '—',
        valorPago: Number(c.valorPago ?? c.valorTotal ?? 0),
        dataPagamento: c.dataPagamento ?? '—',
        formaPagamento: c.formaPagamento ?? '—',
        observacoes: c.observacoesPagamento,
        geradoEm,
        dataVencimentoPagamento: c.dataVencimentoPagamento ?? null
      })
    );
  }

  function whatsappRecibo(c: Contrato) {
    if (!telefoneClienteWa) {
      alert('Telefone do cliente não cadastrado ou inválido para WhatsApp.');
      return;
    }
    const cod = codigoDocumentoPublico(c);
    const txt = `Olá! Segue confirmação do pagamento — Contrato ${cod}. Valor: R$ ${Number(c.valorPago ?? c.valorTotal ?? 0).toFixed(2)}. ${c.formaPagamento ? `Forma: ${c.formaPagamento}. ` : ''}RS Locação.`;
    window.open(montarUrlWhatsApp(telefoneClienteWa, txt), '_blank', 'noopener,noreferrer');
  }

  async function aplicarModeloDasConfiguracoes() {
    if (!detail) return;
    setSaving(true);
    setErr(null);
    try {
      const cfg = await getAppConfig(uid);
      const base =
        detail.tipo === 'CONTRATO'
          ? cfg.modeloContrato?.trim()
            ? cfg.modeloContrato
            : defaultModeloContrato
          : cfg.modeloOrcamento?.trim()
            ? cfg.modeloOrcamento
            : defaultModeloOrcamento;
      const rendered =
        detail.tipo === 'CONTRATO' ? renderTextoContrato(base, detail) : renderTextoOrcamento(base, detail);
      setTextoEdicao(rendered);
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao aplicar modelo.');
    } finally {
      setSaving(false);
    }
  }

  async function salvarTexto() {
    if (!detail) return;
    setSaving(true);
    setErr(null);
    try {
      if (detail.tipo === 'CONTRATO') {
        await updateContratoCampos(uid, detail.id, { textoContrato: textoEdicao });
      } else {
        await updateContratoCampos(uid, detail.id, { textoOrcamento: textoEdicao });
      }
      const atual = await getContrato(uid, detail.id);
      if (atual) setDetail(atual);
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao salvar texto.');
    } finally {
      setSaving(false);
    }
  }

  async function salvarPagamento() {
    if (!detail || detail.tipo !== 'CONTRATO') return;
    setSaving(true);
    setErr(null);
    const quitacao = statusPag === 'FATURADO';
    try {
      await registrarPagamentoCompleto(uid, detail.id, {
        valorPago: parseMoneyBrInput(valorPagoStr),
        dataPagamento: dataPagamento || null,
        statusPagamento: statusPag,
        formaPagamento: formaPagamento || null,
        observacoesPagamento: obsPag.trim() || null
      });
      const atual = await getContrato(uid, detail.id);
      if (atual) {
        setDetail(atual);
        setTextoEdicao(atual.textoContrato ?? '');
        setStatusPag((atual.statusPagamento ?? 'A_RECEBER') as StatusPagamento);
        const vpf = atual.valorPago != null ? Number(atual.valorPago) : Number(atual.valorTotal ?? 0);
        setValorPagoStr(Number.isFinite(vpf) ? vpf.toFixed(2) : '');
        setDataPagamento(atual.dataPagamento ?? '');
      }
      if (quitacao) {
        alert('Pagamento registrado: status Pago, texto do contrato e PDFs alinhados ao sistema.');
      }
      setReciboModalAberto(quitacao);
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao salvar pagamento.');
    } finally {
      setSaving(false);
    }
  }

  async function salvarDataVencimentoPagamento() {
    if (!detail || detail.tipo !== 'CONTRATO') return;
    setSaving(true);
    setErr(null);
    try {
      await updateContratoCampos(uid, detail.id, {
        dataVencimentoPagamento: dataVencimentoEdit.trim() || null
      });
      await sincronizarTextoContratoPdf(uid, detail.id);
      const atual = await getContrato(uid, detail.id);
      if (atual) {
        setDetail(atual);
        setDataVencimentoEdit(atual.dataVencimentoPagamento ?? '');
        setTextoEdicao(atual.textoContrato ?? '');
      }
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao salvar vencimento.');
    } finally {
      setSaving(false);
    }
  }

  async function salvarTaxaEntregaCard() {
    if (!detail || detail.tipo !== 'CONTRATO') return;
    setSaving(true);
    setErr(null);
    try {
      const taxa = Math.max(0, Number(String(taxaEntregaEdit).replace(',', '.')) || 0);
      const vl =
        detail.valorLocacao != null
          ? Number(detail.valorLocacao)
          : Math.max(0, Number(detail.valorTotal ?? 0) - Number(detail.taxaEntrega ?? 0));
      const total = Math.round((vl + taxa) * 100) / 100;
      const cfg = await getAppConfig(uid);
      const base = cfg.modeloContrato?.trim() ? cfg.modeloContrato : defaultModeloContrato;
      const draft: Contrato = { ...detail, valorLocacao: vl, taxaEntrega: taxa, valorTotal: total };
      await updateContratoCampos(uid, detail.id, {
        taxaEntrega: taxa,
        valorTotal: total,
        valorLocacao: vl,
        textoContrato: renderTextoContrato(base, draft)
      });
      const atual = await getContrato(uid, detail.id);
      if (atual) {
        setDetail(atual);
        const vpf = atual.valorPago != null ? Number(atual.valorPago) : Number(atual.valorTotal ?? 0);
        setValorPagoStr(Number.isFinite(vpf) ? vpf.toFixed(2) : '');
      }
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao salvar taxa de entrega.');
    } finally {
      setSaving(false);
    }
  }

  async function salvarInformacoesEntrega() {
    if (!detail || detail.tipo !== 'CONTRATO') return;
    const precisaStorage = Boolean(fotoEntregaFile) || assinTouched;
    if (precisaStorage && !supabase) {
      setErr('Supabase Storage não configurado.');
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      let fotoUrl = detail.entregaFotoUrl ?? null;
      const sb = requireSupabase();
      if (fotoEntregaFile) {
        const ext = (fotoEntregaFile.name.split('.').pop() || 'jpg').replace(/[^\w]/g, '') || 'jpg';
        const path = userUploadPath(uid, 'contratos', detail.id, 'entrega', `foto_${Date.now()}.${ext}`);
        const { error: upErr } = await sb.storage.from(STORAGE_BUCKET).upload(path, fotoEntregaFile, {
          contentType: fotoEntregaFile.type || 'image/jpeg',
          upsert: true
        });
        if (upErr) throw upErr;
        fotoUrl = sb.storage.from(STORAGE_BUCKET).getPublicUrl(path).data.publicUrl;
      }
      let assinUrl = detail.entregaAssinaturaDataUrl ?? null;
      const cv = canvasAssinRef.current;
      if (assinTouched && cv) {
        const blob = await new Promise<Blob | null>((resolve) => cv.toBlob(resolve, 'image/png'));
        if (blob && blob.size > 80) {
          const path = userUploadPath(uid, 'contratos', detail.id, 'entrega', `assinatura_${Date.now()}.png`);
          const { error: upErr } = await sb.storage.from(STORAGE_BUCKET).upload(path, blob, {
            contentType: 'image/png',
            upsert: true
          });
          if (upErr) throw upErr;
          assinUrl = sb.storage.from(STORAGE_BUCKET).getPublicUrl(path).data.publicUrl;
        }
      }
      await updateContratoCampos(uid, detail.id, {
        entregaObservacao: entregaObs.trim() || null,
        entregaFotoUrl: fotoUrl,
        entregaAssinaturaDataUrl: assinUrl
      });
      const atual = await getContrato(uid, detail.id);
      if (atual) setDetail(atual);
      setFotoEntregaFile(null);
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao salvar informações de entrega.');
    } finally {
      setSaving(false);
    }
  }

  async function confirmarRenovacao() {
    if (!detail || detail.tipo !== 'CONTRATO') return;
    const q = Math.max(1, Math.floor(Number(renovarQtd) || 1));
    setSaving(true);
    setErr(null);
    try {
      await renovarContratoLocacao(uid, detail.id, { unidade: renovarUnidade, quantidade: q });
      const atual = await getContrato(uid, detail.id);
      if (atual) {
        setDetail(atual);
        setTextoEdicao(atual.textoContrato ?? '');
        setStatusPag((atual.statusPagamento ?? 'A_RECEBER') as StatusPagamento);
        const vpf = atual.valorPago != null ? Number(atual.valorPago) : Number(atual.valorTotal ?? 0);
        setValorPagoStr(Number.isFinite(vpf) ? vpf.toFixed(2) : '');
      }
      setModalRenovar(false);
    } catch (e: any) {
      setErr(e?.message ?? 'Falha ao renovar contrato.');
    } finally {
      setSaving(false);
    }
  }

  if (detailId) {
    if (detailLoading) {
      return <div className="text-white-50 py-4">Carregando contrato…</div>;
    }
    if (!detail) {
      return (
        <div className="card p-3">
          <div className="text-white-50">Registro não encontrado.</div>
          <button type="button" className="btn btn-outline-light mt-2" onClick={() => setDetailId(null)}>
            Voltar
          </button>
        </div>
      );
    }

    const isContrato = detail.tipo === 'CONTRATO';

    return (
      <div className="contrato-detalhe-stack">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
          <div>
            <h2 className="text-white mb-1">
              {isContrato ? 'Contrato' : 'Orçamento'} nº {codigoDocumentoPublico(detail)}
            </h2>
            <div className="text-white-50 small">
              Cliente: <span className="text-white">{detail.clienteNome ?? '—'}</span> • Doc.:{' '}
              <span className="text-white">{detail.clienteDocumento ?? '—'}</span>
            </div>
          </div>
          <div className="d-flex flex-wrap gap-2">
            <button type="button" className="btn btn-outline-light btn-sm" onClick={() => (isContrato ? pdfContrato(detail) : pdfOrcamento(detail))}>
              <i className="bi bi-filetype-pdf me-1"></i>PDF
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={fecharDetalhe}>
              <i className="bi bi-arrow-left me-1"></i>Voltar à lista
            </button>
          </div>
        </div>

        {err ? <div className="alert alert-danger border-0 mb-3">{err}</div> : null}

        <ul className="nav nav-pills gap-2 mb-3 flex-wrap">
          <li className="nav-item">
            <button type="button" className={`nav-link ${tab === 'visao' ? 'active' : ''}`} onClick={() => setTab('visao')}>
              Visão geral
            </button>
          </li>
          <li className="nav-item">
            <button type="button" className={`nav-link ${tab === 'texto' ? 'active' : ''}`} onClick={() => setTab('texto')}>
              Texto / documento
            </button>
          </li>
          {isContrato ? (
            <>
              <li className="nav-item">
                <button type="button" className={`nav-link ${tab === 'pag' ? 'active' : ''}`} onClick={() => setTab('pag')}>
                  Pagamentos
                </button>
              </li>
              <li className="nav-item">
                <button
                  type="button"
                  className={`nav-link ${tab === 'entrega' ? 'active' : ''}`}
                  onClick={() => setTab('entrega')}
                >
                  Informações de entrega
                </button>
              </li>
              <li className="nav-item">
                <button
                  type="button"
                  className="nav-link"
                  disabled={Boolean(detail.encerrado)}
                  title={detail.encerrado ? 'Contrato encerrado — não é possível renovar' : 'Acrescentar dias ao fim do período e recalcular valores'}
                  onClick={() => {
                    setRenovarUnidade('DIARIA');
                    setRenovarQtd(1);
                    setModalRenovar(true);
                  }}
                >
                  Renovar contrato?
                </button>
              </li>
            </>
          ) : null}
        </ul>

        {tab === 'visao' ? (
          <div className="row g-3">
            <div className="col-12 col-xl-8">
              <div className="card p-3 h-100 border-secondary">
                <div className="fw-semibold text-white mb-3">Identificação</div>
                <div className="row g-2 small">
                  <div className="col-sm-6">
                    <span className="text-white-50 d-block">Número</span>
                    <span className="text-white">{codigoDocumentoPublico(detail)}</span>
                  </div>
                  <div className="col-sm-6">
                    <span className="text-white-50 d-block">Tipo</span>
                    <span className="text-white">{isContrato ? 'Contrato' : 'Orçamento'}</span>
                  </div>
                  <div className="col-sm-6">
                    <span className="text-white-50 d-block">Cliente</span>
                    <span className="text-white">{detail.clienteNome ?? '—'}</span>
                  </div>
                  <div className="col-sm-6">
                    <span className="text-white-50 d-block">Documento</span>
                    <span className="text-white">{detail.clienteDocumento ?? '—'}</span>
                  </div>
                  <div className="col-sm-6">
                    <span className="text-white-50 d-block">Período</span>
                    <span className="text-white">
                      {detail.dataInicio} → {detail.dataFim}
                    </span>
                  </div>
                  <div className="col-sm-6">
                    <span className="text-white-50 d-block">Forma de cobrança</span>
                    <span className="text-white">{detail.periodoLocacao}</span>
                  </div>
                  {isContrato ? (
                    <div className="col-12">
                      <span className="text-white-50 d-block small">Vencimento do pagamento (definido pelo locador)</span>
                      <div className="d-flex flex-wrap gap-2 align-items-center mt-1">
                        <input
                          type="date"
                          className="form-control form-control-sm"
                          style={{ maxWidth: 200 }}
                          inputMode="numeric"
                          value={dataVencimentoEdit}
                          onChange={(e) => setDataVencimentoEdit(e.target.value)}
                          disabled={Boolean(detail.encerrado)}
                        />
                        <button
                          type="button"
                          className="btn btn-outline-light btn-sm"
                          disabled={saving || Boolean(detail.encerrado)}
                          onClick={() => void salvarDataVencimentoPagamento()}
                        >
                          Salvar vencimento
                        </button>
                      </div>
                      <div className="text-white-50 small mt-1">
                        Exibido no texto do contrato, PDFs e listagens. Com pagamento pendente após esta data, o status pode passar a &quot;Atrasado&quot; automaticamente.
                      </div>
                    </div>
                  ) : null}
                  {isContrato ? (
                    <>
                      <div className="col-sm-4">
                        <span className="text-white-50 d-block">Status pagamento</span>
                        <span
                          className={`badge ${
                            detail.statusPagamento === 'FATURADO'
                              ? 'text-bg-success'
                              : detail.statusPagamento === 'ATRASADO'
                                ? 'text-bg-danger'
                                : 'text-bg-warning text-dark'
                          }`}
                        >
                          {labelStatusPagamento(detail.statusPagamento)}
                        </span>
                      </div>
                      <div className="col-sm-4">
                        <span className="text-white-50 d-block">Contrato</span>
                        <span className={`badge ${detail.encerrado ? 'text-bg-secondary' : 'text-bg-success'}`}>
                          {detail.encerrado
                            ? detail.statusPagamento === 'FATURADO'
                              ? 'Pago'
                              : 'Encerrado'
                            : 'Ativo'}
                        </span>
                      </div>
                    </>
                  ) : null}
                </div>
              </div>
            </div>
            <div className="col-12 col-xl-4">
              <div className="card p-3 h-100 border-secondary">
                <div className="fw-semibold text-white mb-3">Valores (R$)</div>
                {isContrato ? (
                  <ul className="list-unstyled mb-0 small">
                    <li className="d-flex justify-content-between py-1 border-bottom border-secondary">
                      <span className="text-white-50">Locação</span>
                      <span className="text-white">
                        {Number(detail.valorLocacao ?? Math.max(0, Number(detail.valorTotal ?? 0) - Number(detail.taxaEntrega ?? 0))).toFixed(2)}
                      </span>
                    </li>
                    <li className="py-1 border-bottom border-secondary">
                      <div className="d-flex justify-content-between align-items-center gap-2 flex-wrap">
                        <span className="text-white-50">Taxa entrega</span>
                        <div className="d-flex align-items-center gap-2">
                          <input
                            className="form-control form-control-sm text-end"
                            style={{ width: '7.5rem' }}
                            inputMode="decimal"
                            value={taxaEntregaEdit}
                            onChange={(e) => setTaxaEntregaEdit(e.target.value)}
                          />
                          <button
                            type="button"
                            className="btn btn-outline-light btn-sm"
                            disabled={saving}
                            onClick={() => void salvarTaxaEntregaCard()}
                          >
                            Salvar
                          </button>
                        </div>
                      </div>
                    </li>
                    <li className="d-flex justify-content-between py-2">
                      <span className="text-white fw-semibold">Total</span>
                      <span className="text-white fw-semibold">{Number(detail.valorTotal ?? 0).toFixed(2)}</span>
                    </li>
                  </ul>
                ) : (
                  <div className="text-white">
                    Valor estimado: <strong>{Number(detail.valorTotal ?? 0).toFixed(2)}</strong>
                  </div>
                )}
                <div className="mt-3 d-flex flex-wrap gap-2">
                  <button type="button" className="btn btn-outline-light btn-sm" onClick={() => setTab('texto')}>
                    Editar texto
                  </button>
                  {isContrato ? (
                    <>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => setTab('pag')}>
                        Pagamentos
                      </button>
                      <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => setTab('entrega')}>
                        Informações de entrega
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline-info btn-sm"
                        disabled={Boolean(detail.encerrado)}
                        onClick={() => {
                          setRenovarUnidade('DIARIA');
                          setRenovarQtd(1);
                          setModalRenovar(true);
                        }}
                      >
                        Renovar contrato?
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            </div>
            {isContrato && detail.ultimaRenovacao ? (
              <div className="col-12">
                <div className="card p-3 border-secondary border-info">
                  <div className="fw-semibold text-white mb-2">Última renovação (detalhe por equipamento)</div>
                  <div className="small text-white-50 font-monospace" style={{ whiteSpace: 'pre-wrap' }}>
                    {textoPlaceholderRenovacao(detail.ultimaRenovacao)}
                  </div>
                </div>
              </div>
            ) : null}
            <div className="col-12">
              <div className="card p-3 border-secondary">
                <div className="fw-semibold text-white mb-2">Equipamentos</div>
                <div className="table-responsive app-table-scroll-sm">
                  <table className="table table-sm mb-0 align-middle text-white">
                    <thead>
                      <tr className="text-white-50 small">
                        <th>Item</th>
                        <th className="text-end">Qtd</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(detail.linhas ?? []).map((l) => (
                        <tr key={`${l.equipamentoId}-${l.nome}`}>
                          <td>{l.nome}</td>
                          <td className="text-end">{l.qtd}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        ) : tab === 'texto' ? (
          <div className="card p-3">
            <label className="form-label text-white-50 small">
              {isContrato ? 'Texto do contrato (impresso no PDF)' : 'Texto do orçamento'}
            </label>
            <textarea className="form-control font-monospace small" rows={16} value={textoEdicao} onChange={(e) => setTextoEdicao(e.target.value)} />
            <div className="mt-3 d-flex justify-content-end gap-2 flex-wrap">
              <button type="button" className="btn btn-outline-light" disabled={saving} onClick={() => void aplicarModeloDasConfiguracoes()}>
                <i className="bi bi-arrow-repeat me-1"></i>Aplicar modelo das Configurações
              </button>
              <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void salvarTexto()}>
                Salvar texto
              </button>
            </div>
          </div>
        ) : tab === 'pag' && isContrato ? (
          <div className="card p-3">
            <div className="fw-semibold text-white mb-2">Pagamento / quitação</div>
            <p className="text-white-50 small">
              O valor abaixo corresponde ao total do contrato; ajuste se o pagamento for parcial. Com forma PIX e dados cadastrados em Configurações, o QR Code é gerado aqui.
              {detail.dataVencimentoPagamento ? (
                <>
                  {' '}
                  <span className="text-white">
                    Vencimento acordado: <strong>{detail.dataVencimentoPagamento}</strong>
                  </span>
                </>
              ) : null}
            </p>
            <div className="row g-2">
              <div className="col-12 col-md-4">
                <label className="form-label text-white-50 small">Status</label>
                <select className="form-select" value={statusPag} onChange={(e) => setStatusPag(e.target.value as StatusPagamento)}>
                  <option value="A_RECEBER">Pendente pagamento</option>
                  <option value="FATURADO">Pago (quitação — devolve estoque)</option>
                  <option value="ATRASADO">Atrasado</option>
                </select>
              </div>
              <div className="col-12 col-md-4">
                <label className="form-label text-white-50 small">Forma de pagamento</label>
                <select className="form-select" value={formaPagamento} onChange={(e) => setFormaPagamento(e.target.value)}>
                  <option value="">—</option>
                  {FORMAS_PAG.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-12 col-md-4">
                <label className="form-label text-white-50 small">Valor pago (R$)</label>
                <input
                  className="form-control text-end"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0,00"
                  value={valorPagoStr}
                  onChange={(e) => setValorPagoStr(e.target.value)}
                />
              </div>
              <div className="col-12 col-md-4">
                <label className="form-label text-white-50 small">Data pagamento</label>
                <input className="form-control" type="date" value={dataPagamento} onChange={(e) => setDataPagamento(e.target.value)} />
              </div>
              <div className="col-12">
                <label className="form-label text-white-50 small">Observações</label>
                <textarea className="form-control" rows={3} value={obsPag} onChange={(e) => setObsPag(e.target.value)} />
              </div>
            </div>
            {formaPagamento === 'PIX' ? (
              <div className="mt-3 p-3 rounded border border-secondary">
                <div className="fw-semibold text-white mb-2">PIX — pagamento</div>
                {pixQrErr ? <div className="text-warning small">{pixQrErr}</div> : null}
                {pixQr ? (
                  <div className="d-flex flex-column flex-md-row align-items-start gap-3">
                    <img src={pixQr.dataUrl} alt="QR Code PIX" width={220} height={220} className="bg-white p-2 rounded" />
                    <div className="flex-grow-1 small">
                      <div className="text-white-50 mb-1">Copia e cola</div>
                      <textarea className="form-control font-monospace" rows={4} readOnly value={pixQr.brCode} />
                      <button
                        type="button"
                        className="btn btn-outline-light btn-sm mt-2"
                        onClick={() => void navigator.clipboard.writeText(pixQr.brCode)}
                      >
                        <i className="bi bi-clipboard me-1"></i>Copiar código
                      </button>
                    </div>
                  </div>
                ) : !pixQrErr ? (
                  <div className="text-white-50 small">Gerando QR…</div>
                ) : null}
              </div>
            ) : null}
            <div className="mt-3 d-flex justify-content-end">
              <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void salvarPagamento()}>
                Salvar pagamento
              </button>
            </div>
          </div>
        ) : tab === 'entrega' && isContrato ? (
          <div className="card p-3">
            <div className="fw-semibold text-white mb-2">Informações de entrega</div>
            <p className="text-white-50 small">
              Observações, foto do equipamento no recebimento e rubrica digital do recebedor. Os arquivos são enviados ao Storage e as URLs ficam neste contrato.
            </p>
            <div className="mb-3">
              <label className="form-label text-white-50 small">Observações</label>
              <textarea className="form-control" rows={4} value={entregaObs} onChange={(e) => setEntregaObs(e.target.value)} />
            </div>
            <div className="mb-3">
              <label className="form-label text-white-50 small">Foto do produto / entrega</label>
              <input
                className="form-control"
                type="file"
                accept="image/*"
                onChange={(e) => setFotoEntregaFile(e.target.files?.[0] ?? null)}
              />
              {detail.entregaFotoUrl ? (
                <div className="mt-2">
                  <div className="text-white-50 small mb-1">Salva:</div>
                  <img src={detail.entregaFotoUrl} alt="Entrega" className="img-fluid rounded border border-secondary" style={{ maxHeight: 220 }} />
                </div>
              ) : null}
            </div>
            <div className="mb-3">
              <label className="form-label text-white-50 small">Assinatura / rubrica do recebedor</label>
              <canvas
                ref={canvasAssinRef}
                width={560}
                height={180}
                className="w-100 border border-secondary rounded bg-white"
                style={{ maxWidth: 560, cursor: 'crosshair', touchAction: 'none' }}
                onMouseDown={iniciarAssinatura}
                onMouseMove={moverAssinatura}
                onMouseUp={fimAssinatura}
                onMouseLeave={fimAssinatura}
                onTouchStart={iniciarAssinatura}
                onTouchMove={moverAssinatura}
                onTouchEnd={fimAssinatura}
              />
              <div className="mt-2">
                <button type="button" className="btn btn-outline-light btn-sm" onClick={limparAssinatura}>
                  Limpar assinatura
                </button>
              </div>
              {detail.entregaAssinaturaDataUrl && String(detail.entregaAssinaturaDataUrl).startsWith('http') ? (
                <div className="mt-2 text-white-50 small">Assinatura já registrada (URL).</div>
              ) : null}
            </div>
            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void salvarInformacoesEntrega()}>
                Salvar informações de entrega
              </button>
            </div>
          </div>
        ) : null}

        {modalRenovar && isContrato ? (
          <div
            className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
            style={{ zIndex: 1090, background: 'rgba(15, 23, 42, 0.88)' }}
            role="dialog"
            aria-modal="true"
          >
            <div className="card shadow-lg" style={{ maxWidth: 480, width: '100%', background: '#0f172a', border: '1px solid rgba(255,255,255,.12)' }}>
              <div className="card-body">
                <div className="fw-semibold text-white mb-2">Renovar contrato</div>
                <p className="text-white-50 small">
                  Acrescente tempo após a data fim atual ({detail.dataFim}). A unidade define o preço usado no adicional (ex.: Semana → preço semanal do equipamento × quantidade de semanas), não o período de cobrança do contrato. O status volta a pendente para o novo ciclo.
                </p>
                <div className="mb-2">
                  <label className="form-label text-white-50 small">Período adicional</label>
                  <select
                    className="form-select"
                    value={renovarUnidade}
                    onChange={(e) => setRenovarUnidade(e.target.value as UnidadeRenovacao)}
                  >
                    <option value="DIARIA">Diária</option>
                    <option value="SEMANA">Semana</option>
                    <option value="QUINZENA">Quinzena</option>
                    <option value="MENSAL">Mês</option>
                  </select>
                </div>
                <div className="mb-3">
                  <label className="form-label text-white-50 small">Quantidade ({labelUnidadeRenovacao(renovarUnidade)})</label>
                  <input
                    className="form-control"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    value={renovarQtd}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const n = parseInt(raw, 10);
                      setRenovarQtd(Number.isFinite(n) && n >= 1 ? n : 1);
                    }}
                  />
                </div>
                {previewRenovacao ? (
                  <div className="small text-white-50 border border-secondary rounded p-2 mb-3">
                    <div className="mb-1">
                      Nova data fim: <span className="text-white">{previewRenovacao.novaFim}</span>
                    </div>
                    <div className="mb-1">
                      Locação antes (até {detail.dataFim}):{' '}
                      <span className="text-white">R$ {previewRenovacao.valorAnterior.toFixed(2)}</span>
                    </div>
                    <div className="mb-1">
                      Locação nova (até {previewRenovacao.novaFim}):{' '}
                      <span className="text-white">R$ {previewRenovacao.valorLocacao.toFixed(2)}</span> • Adicional:{' '}
                      <span className="text-white">R$ {previewRenovacao.adicional.toFixed(2)}</span>
                    </div>
                    <div className="mb-2">
                      Total com taxa entrega: <span className="text-white">R$ {previewRenovacao.total.toFixed(2)}</span>
                    </div>
                    <div className="text-white-50 small mb-1">Por equipamento (saldo + adicional)</div>
                    <ul className="list-unstyled mb-0 ps-0">
                      {previewRenovacao.linhasDet.map((r) => (
                        <li key={r.equipamentoId} className="mb-1">
                          <span className="text-white">{r.nome}</span>: R$ {r.anterior.toFixed(2)} + R$ {r.adicional.toFixed(2)} = R${' '}
                          {r.novo.toFixed(2)}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <div className="d-flex flex-wrap gap-2 justify-content-end">
                  <button type="button" className="btn btn-outline-light btn-sm" onClick={() => setModalRenovar(false)}>
                    Cancelar
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" disabled={saving} onClick={() => void confirmarRenovacao()}>
                    Confirmar renovação
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {reciboModalAberto && detail && detail.tipo === 'CONTRATO' ? (
          <div
            className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
            style={{ zIndex: 1080, background: 'rgba(15, 23, 42, 0.88)' }}
            role="dialog"
            aria-modal="true"
          >
            <div className="card shadow-lg" style={{ maxWidth: 420, width: '100%', background: '#0f172a', border: '1px solid rgba(255,255,255,.12)' }}>
              <div className="card-body">
                <div className="fw-semibold text-white mb-2">Pagamento efetuado no sistema</div>
                <p className="text-white-50 small mb-3">
                  Recibo disponível em PDF e para envio ao cliente pelo WhatsApp (se o telefone estiver cadastrado em Clientes).
                </p>
                <div className="d-flex flex-wrap gap-2 justify-content-end">
                  <button type="button" className="btn btn-outline-light btn-sm" onClick={() => setReciboModalAberto(false)}>
                    Fechar
                  </button>
                  <button type="button" className="btn btn-outline-light btn-sm" onClick={() => pdfReciboPagamento(detail)}>
                    <i className="bi bi-filetype-pdf me-1"></i>PDF recibo
                  </button>
                  <button
                    type="button"
                    className="btn btn-success btn-sm"
                    disabled={!telefoneClienteWa}
                    title={telefoneClienteWa ? 'Abrir WhatsApp com mensagem de recibo' : 'Cadastre o telefone do cliente em Clientes'}
                    onClick={() => whatsappRecibo(detail)}
                  >
                    <i className="bi bi-whatsapp me-1"></i>WhatsApp
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div>
          <h2 className="text-white mb-1">Contratos / Orçamentos</h2>
          <div className="text-white-50">Consulta, edição, PDF e orçamento → contrato</div>
        </div>
      </div>

      <div className="card p-2 p-lg-3 mb-3 border-secondary">
        <div className="row g-2 align-items-end">
          <div className="col-12 col-md-5">
            <label className="form-label text-white-50 small mb-1">Buscar</label>
            <input
              className="form-control form-control-sm"
              type="search"
              placeholder="Cliente, documento, código ou data vencimento…"
              value={filtroLista}
              onChange={(e) => setFiltroLista(e.target.value)}
            />
          </div>
          <div className="col-12 col-md-4">
            <label className="form-label text-white-50 small mb-1">Status pagamento</label>
            <select
              className="form-select form-select-sm"
              value={filtroStatusLista}
              onChange={(e) => setFiltroStatusLista(e.target.value as '' | StatusPagamento)}
            >
              <option value="">Todos</option>
              <option value="A_RECEBER">Pendente</option>
              <option value="ATRASADO">Atrasado</option>
              <option value="FATURADO">Pago</option>
            </select>
          </div>
          <div className="col-12 col-md-3">
            <button type="button" className="btn btn-outline-light btn-sm w-100" onClick={() => {
              setFiltroLista('');
              setFiltroStatusLista('');
            }}>
              Limpar filtros
            </button>
          </div>
        </div>
      </div>

      <div className="card p-2 p-lg-3 mb-3">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div className="fw-semibold text-white">Contratos criados</div>
          <div className="text-white-50 small">Exibindo: {contratosFiltrados.length} de {contratos.length}</div>
        </div>

        <div className="d-lg-none mt-3">
          {contratosFiltrados.length === 0 ? (
            <div className="text-white-50 text-center py-4">
              {contratos.length === 0 ? 'Nenhum contrato cadastrado.' : 'Nenhum resultado com os filtros atuais.'}
            </div>
          ) : (
            contratosFiltrados.map((c) => (
              <div key={`cc-${c.id}`} className="app-mobile-card mb-2">
                <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                  <div className="min-w-0">
                    <div className="app-mobile-label">Contrato</div>
                    <div className="fw-bold">{codigoDocumentoPublico(c)}</div>
                  </div>
                  <div className="app-mobile-actions d-flex flex-wrap gap-1 justify-content-end flex-shrink-0">
                    <button
                      className="btn btn-outline-primary btn-sm"
                      type="button"
                      onClick={() => {
                        setDetailId(c.id);
                        setTab('visao');
                      }}
                    >
                      <i className="bi bi-box-arrow-up-right me-1"></i>Abrir
                    </button>
                    <button className="btn btn-outline-primary btn-sm" type="button" onClick={(e) => { e.stopPropagation(); void pdfContrato(c); }}>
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

        <div className="d-none d-lg-block table-responsive app-table-scroll mt-3">
          <table className="table table-sm align-middle table-solid table-sticky-actions mb-0">
            <thead>
              <tr>
                <th>#</th>
                <th>Cliente</th>
                <th>Período</th>
                <th>Venc. pag.</th>
                <th>Valor</th>
                <th>Status</th>
                <th className="text-end">Ações</th>
              </tr>
            </thead>
            <tbody>
              {contratosFiltrados.map((c) => (
                <tr key={c.id}>
                  <td>{codigoDocumentoPublico(c)}</td>
                  <td>{c.clienteNome ?? '—'}</td>
                  <td>
                    {c.dataInicio} → {c.dataFim}
                  </td>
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
                  <td className="text-end">
                    <div className="table-actions-inline">
                      <button
                        className="btn btn-outline-light btn-sm d-inline-flex align-items-center"
                        type="button"
                        onClick={() => {
                          setDetailId(c.id);
                          setTab('visao');
                        }}
                      >
                        <i className="bi bi-box-arrow-up-right me-1"></i>Abrir
                      </button>
                      <button
                        className="btn btn-outline-light btn-sm d-inline-flex align-items-center"
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void pdfContrato(c);
                        }}
                      >
                        <i className="bi bi-filetype-pdf me-1"></i>PDF
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {contratosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-white-50 text-center py-4">
                    {contratos.length === 0 ? 'Nenhum contrato cadastrado.' : 'Nenhum resultado com os filtros atuais.'}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card p-2 p-lg-3">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div className="fw-semibold text-white">Orçamentos criados</div>
          <div className="text-white-50 small">Exibindo: {orcamentosFiltrados.length} de {orcamentos.length}</div>
        </div>

        <div className="d-lg-none mt-3">
          {orcamentosFiltrados.length === 0 ? (
            <div className="text-white-50 text-center py-4">
              {orcamentos.length === 0 ? 'Nenhum orçamento cadastrado.' : 'Nenhum resultado com os filtros atuais.'}
            </div>
          ) : (
            orcamentosFiltrados.map((o) => (
              <div key={`oc-${o.id}`} className="app-mobile-card mb-2">
                <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                  <div className="min-w-0">
                    <div className="app-mobile-label">Orçamento</div>
                    <div className="fw-bold">{codigoDocumentoPublico(o)}</div>
                  </div>
                </div>
                <div className="mb-2">
                  <div className="app-mobile-label">Cliente</div>
                  <div className="fw-semibold text-break">{o.clienteNome ?? '—'}</div>
                </div>
                <div className="row g-2 small mb-2">
                  <div className="col-12">
                    <div className="app-mobile-label">Período</div>
                    <div>
                      {o.dataInicio} → {o.dataFim}
                    </div>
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
                <div className="app-mobile-actions d-flex flex-wrap gap-1">
                  <button
                    className="btn btn-outline-primary btn-sm"
                    type="button"
                    onClick={() => {
                      setDetailId(o.id);
                      setTab('visao');
                    }}
                  >
                    <i className="bi bi-box-arrow-up-right me-1"></i>Abrir
                  </button>
                  <button className="btn btn-outline-primary btn-sm" type="button" onClick={() => void pdfOrcamento(o)}>
                    <i className="bi bi-filetype-pdf me-1"></i>PDF
                  </button>
                  <button className="btn btn-success btn-sm" type="button" onClick={() => onIrParaLocacaoComOrcamento?.(o.id)}>
                    <i className="bi bi-file-earmark-plus me-1"></i>Contrato
                  </button>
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
                <th className="text-end">Ações</th>
              </tr>
            </thead>
            <tbody>
              {orcamentosFiltrados.map((o) => (
                <tr key={o.id}>
                  <td>{codigoDocumentoPublico(o)}</td>
                  <td>{o.clienteNome ?? '—'}</td>
                  <td>
                    {o.dataInicio} → {o.dataFim}
                  </td>
                  <td>{o.periodoLocacao}</td>
                  <td>{Number(o.valorTotal ?? 0).toFixed(2)}</td>
                  <td className="text-end">
                    <div className="table-actions-inline">
                      <button
                        className="btn btn-outline-light btn-sm d-inline-flex align-items-center"
                        type="button"
                        onClick={() => {
                          setDetailId(o.id);
                          setTab('visao');
                        }}
                      >
                        <i className="bi bi-box-arrow-up-right me-1"></i>Abrir
                      </button>
                      <button className="btn btn-outline-light btn-sm d-inline-flex align-items-center" type="button" onClick={() => void pdfOrcamento(o)}>
                        <i className="bi bi-filetype-pdf me-1"></i>PDF
                      </button>
                      <button
                        className="btn btn-outline-primary btn-sm d-inline-flex align-items-center"
                        type="button"
                        onClick={() => onIrParaLocacaoComOrcamento?.(o.id)}
                      >
                        <i className="bi bi-file-earmark-plus me-1"></i>Gerar contrato
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {orcamentosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-white-50 text-center py-4">
                    {orcamentos.length === 0 ? 'Nenhum orçamento cadastrado.' : 'Nenhum resultado com os filtros atuais.'}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
