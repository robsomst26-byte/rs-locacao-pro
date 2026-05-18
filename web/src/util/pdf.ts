import type { Contrato } from '../data/locacao';
import { codigoDocumentoPublico, labelStatusPagamento, renderTextoContrato, renderTextoOrcamento } from '../data/locacao';
import type { Equipamento } from '../data/equipamentos';
import { getAppConfig, defaultModeloContrato, defaultModeloOrcamento } from '../data/config';

function buildFullDocument(title: string, innerHtml: string) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>${escapeHtml(title)}</title>
</head>
<body>${innerHtml}</body>
</html>`;
}

/**
 * Abre HTML para impressão / "Salvar como PDF".
 * Usa Blob URL (melhor em mobile) + fallback em iframe se pop-up for bloqueado.
 */
export function openPrintHtml(title: string, innerHtml: string) {
  const html = buildFullDocument(title, innerHtml);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const schedulePrint = (win: Window) => {
    const run = () => {
      try {
        win.focus();
        win.print();
      } catch {
        /* noop */
      }
    };
    setTimeout(run, 120);
    win.addEventListener('load', () => setTimeout(run, 200));
  };

  const w = window.open(url, '_blank', 'noopener,noreferrer');

  if (!w) {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('title', title);
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.src = url;
    document.body.appendChild(iframe);
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => {
          document.body.removeChild(iframe);
          URL.revokeObjectURL(url);
        }, 1500);
      }
    };
    return;
  }

  schedulePrint(w);
  w.addEventListener(
    'afterprint',
    () => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        /* noop */
      }
    },
    { once: true }
  );
  setTimeout(() => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      /* noop */
    }
  }, 120_000);
}

export function openPrintHtmlConfirmed(
  title: string,
  innerHtml: string,
  msg = 'Abrir visualização para imprimir ou salvar como PDF?'
) {
  if (!confirm(msg)) return;
  openPrintHtml(title, innerHtml);
}

export function escapeHtml(s: string) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

/** Preenche texto do PDF se o documento no Firestore estiver vazio (usa modelo das Configurações). */
export async function resolveTextoContratoPdf(uid: string, c: Contrato): Promise<string> {
  const raw = (c.textoContrato ?? '').trim();
  if (raw) return c.textoContrato!;
  const cfg = await getAppConfig(uid);
  const modelo = cfg.modeloContrato?.trim() ? cfg.modeloContrato! : defaultModeloContrato;
  return renderTextoContrato(modelo, c);
}

export async function resolveTextoOrcamentoPdf(uid: string, o: Contrato): Promise<string> {
  const raw = (o.textoOrcamento ?? '').trim();
  if (raw) return o.textoOrcamento!;
  const cfg = await getAppConfig(uid);
  const modelo = cfg.modeloOrcamento?.trim() ? cfg.modeloOrcamento! : defaultModeloOrcamento;
  return renderTextoOrcamento(modelo, o);
}

export function buildContratoPdfHtml(contrato: Contrato, textoRenderizado: string, geradoEm: string) {
  const taxa = Number(contrato.taxaEntrega ?? 0);
  const total = Number(contrato.valorTotal ?? 0);
  const vloc =
    contrato.valorLocacao != null
      ? Number(contrato.valorLocacao)
      : Math.max(0, Number.isFinite(total) ? total - taxa : 0);

  const cod = codigoDocumentoPublico(contrato);
  const linhas = (contrato.linhas ?? []).map((l, i) => {
    const item = String(i + 1).padStart(3, '0');
    return `<tr>
      <td>${escapeHtml(item)}</td>
      <td>${escapeHtml(l.nome)}</td>
      <td>${escapeHtml(String(l.qtd ?? 1))}</td>
      <td>—</td>
    </tr>`;
  });

  const ren = contrato.ultimaRenovacao;
  const renHtml = ren
    ? `<div class="box"><div><b>Última renovação</b> (${escapeHtml(ren.em)})</div>
       <div class="muted">Fim anterior ${escapeHtml(ren.dataFimAnterior)} → ${escapeHtml(ren.novaDataFim)} — adicional locação R$ ${escapeHtml(ren.adicionalTotal.toFixed(2))}</div>
       <table style="margin-top:8px"><thead><tr><th>Equipamento</th><th>Saldo ant.</th><th>Adic.</th><th>Novo</th></tr></thead><tbody>
       ${ren.linhas
         .map(
           (r) =>
             `<tr><td>${escapeHtml(r.nome)}</td><td>R$ ${escapeHtml(r.anterior.toFixed(2))}</td><td>R$ ${escapeHtml(r.adicional.toFixed(2))}</td><td>R$ ${escapeHtml(r.novo.toFixed(2))}</td></tr>`
         )
         .join('')}
       </tbody></table></div>`
    : '';

  return `
  <style>
    body { font-family: Arial, sans-serif; font-size: 12px; color:#111; }
    h1 { font-size: 18px; margin: 0 0 6px 0; }
    .muted { color: #666; }
    .box { border: 1px solid #ddd; padding: 10px; margin: 10px 0; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border-bottom: 1px solid #eee; padding: 6px; text-align: left; }
  </style>
  <h1>Contrato de Locação</h1>
  <div class="muted">Gerado em ${escapeHtml(geradoEm)}</div>
  <div class="box">
    <div><b>Contrato nº:</b> ${escapeHtml(cod)}</div>
    <div><b>Cliente:</b> ${escapeHtml(contrato.clienteNome ?? '')}</div>
    <div><b>Documento:</b> ${escapeHtml(contrato.clienteDocumento ?? '')}</div>
    <div><b>Período:</b> ${escapeHtml(contrato.dataInicio)} até ${escapeHtml(contrato.dataFim)}</div>
    <div><b>Forma de cobrança:</b> ${escapeHtml(contrato.periodoLocacao)}</div>
    <div><b>Status de pagamento:</b> ${escapeHtml(labelStatusPagamento(contrato.statusPagamento))}</div>
    ${contrato.formaPagamento ? `<div><b>Forma de quitação:</b> ${escapeHtml(contrato.formaPagamento)}</div>` : ''}
    ${contrato.valorPago != null ? `<div><b>Valor pago:</b> R$ ${escapeHtml(String(contrato.valorPago))}</div>` : ''}
    ${contrato.dataPagamento ? `<div><b>Data pagamento:</b> ${escapeHtml(contrato.dataPagamento)}</div>` : ''}
    ${contrato.dataVencimentoPagamento ? `<div><b>Vencimento do pagamento:</b> ${escapeHtml(contrato.dataVencimentoPagamento)}</div>` : ''}
    <div><b>Valor da locação (equipamentos):</b> R$ ${escapeHtml(vloc.toFixed(2))}</div>
    <div><b>Taxa de entrega:</b> R$ ${escapeHtml(taxa.toFixed(2))}</div>
    <div><b>Valor total do contrato:</b> R$ ${escapeHtml(total.toFixed(2))}</div>
  </div>
  ${renHtml}
  <div class="box">
    <div><b>Texto do contrato</b></div>
    <div style="white-space: pre-wrap; margin-top: 6px;">${escapeHtml(textoRenderizado)}</div>
  </div>
  <div class="box">
    <div><b>Equipamentos</b></div>
    <table>
      <thead><tr><th>#</th><th>Nome</th><th>Qtd</th><th>Status</th></tr></thead>
      <tbody>${linhas.join('')}</tbody>
    </table>
  </div>
  <div class="muted">Assinatura do cliente: ________________________________</div>
  `;
}

export function buildOrcamentoPdfHtml(orc: Contrato, textoRenderizado: string, geradoEm: string) {
  const codOrc = codigoDocumentoPublico(orc);
  const linhas = (orc.linhas ?? []).map((l, i) => {
    const item = String(i + 1).padStart(3, '0');
    return `<tr>
      <td>${escapeHtml(item)}</td>
      <td>${escapeHtml(l.nome)}</td>
      <td>${escapeHtml(String(l.qtd ?? 1))}</td>
    </tr>`;
  });

  return `
  <style>
    body { font-family: Arial, sans-serif; font-size: 12px; color:#111; }
    h1 { font-size: 18px; margin: 0 0 6px 0; }
    .muted { color: #666; }
    .box { border: 1px solid #ddd; padding: 10px; margin: 10px 0; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border-bottom: 1px solid #eee; padding: 6px; text-align: left; }
  </style>
  <h1>Orçamento de Locação</h1>
  <div class="muted">Emitido em ${escapeHtml(geradoEm)}</div>
  <div class="box">
    <div><b>Orçamento nº:</b> ${escapeHtml(codOrc)}</div>
    <div><b>Cliente:</b> ${escapeHtml(orc.clienteNome ?? '—')}</div>
    <div><b>Documento:</b> ${escapeHtml(orc.clienteDocumento ?? '—')}</div>
    <div><b>Período sugerido:</b> ${escapeHtml(orc.dataInicio)} até ${escapeHtml(orc.dataFim)}</div>
    <div><b>Forma de cobrança:</b> ${escapeHtml(orc.periodoLocacao)}</div>
    <div><b>Valor estimado:</b> R$ ${escapeHtml(String(orc.valorTotal ?? 0))}</div>
  </div>
  <div class="box">
    <div><b>Texto do orçamento</b></div>
    <div style="white-space: pre-wrap; margin-top: 6px;">${escapeHtml(textoRenderizado)}</div>
  </div>
  <div class="box">
    <div><b>Equipamentos previstos</b></div>
    <table>
      <thead><tr><th>#</th><th>Nome</th><th>Qtd</th></tr></thead>
      <tbody>${linhas.join('')}</tbody>
    </table>
  </div>
  <div class="muted">Documento para fins de cotação — não substitui contrato assinado.</div>
  `;
}

export function buildReciboPagamentoHtml(opts: {
  contratoCodigo: string;
  clienteNome: string;
  clienteDoc: string;
  valorPago: number;
  dataPagamento: string;
  formaPagamento: string;
  observacoes?: string | null;
  geradoEm: string;
  /** yyyy-mm-dd — limite definido pelo locador */
  dataVencimentoPagamento?: string | null;
}) {
  const obs = (opts.observacoes ?? '').trim();
  return `
  <style>
    body { font-family: Arial, sans-serif; font-size: 13px; color:#111; }
    h1 { font-size: 20px; margin: 0 0 8px 0; text-align: center; }
    .muted { color: #666; font-size: 11px; text-align: center; }
    .box { border: 2px solid #0f172a; border-radius: 8px; padding: 16px; margin: 16px auto; max-width: 520px; }
    .row { margin: 8px 0; }
    .label { color: #444; font-size: 11px; text-transform: uppercase; letter-spacing: .03em; }
    .value { font-size: 15px; font-weight: 600; }
    hr { border: 0; border-top: 1px solid #ddd; margin: 12px 0; }
  </style>
  <h1>Recibo de pagamento</h1>
  <div class="muted">Emitido em ${escapeHtml(opts.geradoEm)}</div>
  <div class="box">
    <div class="row"><span class="label">Contrato</span><br/><span class="value">${escapeHtml(opts.contratoCodigo)}</span></div>
    <hr/>
    <div class="row"><span class="label">Cliente</span><br/><span class="value">${escapeHtml(opts.clienteNome)}</span></div>
    <div class="row"><span class="label">Documento</span><br/><span class="value">${escapeHtml(opts.clienteDoc)}</span></div>
    <hr/>
    <div class="row"><span class="label">Valor recebido</span><br/><span class="value">R$ ${escapeHtml(Number(opts.valorPago ?? 0).toFixed(2))}</span></div>
    <div class="row"><span class="label">Data do pagamento</span><br/><span class="value">${escapeHtml(opts.dataPagamento || '—')}</span></div>
    ${opts.dataVencimentoPagamento ? `<div class="row"><span class="label">Vencimento acordado</span><br/><span class="value">${escapeHtml(opts.dataVencimentoPagamento)}</span></div>` : ''}
    <div class="row"><span class="label">Forma de pagamento</span><br/><span class="value">${escapeHtml(opts.formaPagamento || '—')}</span></div>
    ${obs ? `<div class="row"><span class="label">Observações</span><br/><span class="value" style="font-weight:400;font-size:13px;">${escapeHtml(obs)}</span></div>` : ''}
  </div>
  <div class="muted">Documento emitido eletronicamente — RS Locação Pro.</div>
  `;
}

/** Faceplate para identificação / impressão do equipamento (estrutura legada). */
export function buildFaceplateEquipamentoHtml(eq: Equipamento) {
  const shortId = eq.id.length > 12 ? eq.id.slice(0, 12) + '…' : eq.id;
  return `
  <style>
    @media print { .no-print { display: none !important; } }
    body { background: #ffffff; color: #0b2a5b; margin: 0; padding: 12px; font-family: Arial, sans-serif; }
    .plate {
      border: 2px solid #0b2a5b;
      border-radius: 10px;
      padding: 16px;
      max-width: 520px;
      margin: 12px auto;
    }
    .k { color: rgba(11,42,91,.75); font-size: 12px; text-transform: uppercase; letter-spacing: .04em; }
    .v { font-weight: 700; font-size: 18px; }
    .id { font-size: 44px; font-weight: 900; line-height: 1; word-break: break-all; }
    .qr {
      width: 110px; height: 110px;
      border: 2px dashed rgba(11,42,91,.35);
      border-radius: 10px;
      display: grid;
      place-items: center;
      color: rgba(11,42,91,.65);
      font-size: 11px;
      text-align: center;
      padding: 8px;
      flex-shrink: 0;
    }
    .row-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
  </style>
  <div class="no-print" style="max-width:520px;margin:0 auto 8px auto;">
    <button type="button" onclick="window.print()" style="padding:10px 16px;background:#0d6efd;color:#fff;border:none;border-radius:6px;font-size:14px;">Imprimir</button>
  </div>
  <div class="plate">
    <div class="row-top">
      <div style="flex:1;min-width:0;">
        <div class="k">Equipamento</div>
        <div class="v">${escapeHtml(eq.nome)}</div>
        <div style="margin-top:12px;">
          <div class="k">ID (Firestore)</div>
          <div class="id">${escapeHtml(shortId)}</div>
        </div>
        <div style="margin-top:12px;display:flex;gap:16px;flex-wrap:wrap;">
          <div>
            <div class="k">Status</div>
            <div class="v">${escapeHtml(eq.status)}</div>
          </div>
          <div>
            <div class="k">Aquisição</div>
            <div class="v">${escapeHtml(eq.dataAquisicao || '—')}</div>
          </div>
        </div>
      </div>
      <div class="qr">QR (opcional)<br><span style="font-size:10px;">${escapeHtml(eq.id)}</span></div>
    </div>
    <div style="margin-top:12px;padding-top:12px;border-top:1px solid rgba(11,42,91,.25)">
      <div class="k">Empresa</div>
      <div class="v">RS Locação</div>
    </div>
  </div>
  `;
}

export function buildReciboPdfHtml(contrato: Contrato, geradoEm: string) {
  const valorPago = contrato.valorPago != null ? contrato.valorPago : contrato.valorTotal;
  const codRec = codigoDocumentoPublico(contrato);
  const ren = contrato.ultimaRenovacao;
  const renHtml = ren
    ? `<div class="box"><div><b>Última renovação</b> (${escapeHtml(ren.em)})</div>
     <div class="muted">Fim anterior ${escapeHtml(ren.dataFimAnterior)} → ${escapeHtml(ren.novaDataFim)} — adicional locação R$ ${escapeHtml(ren.adicionalTotal.toFixed(2))}</div>
     <table style="margin-top:8px"><thead><tr><th>Equipamento</th><th>Saldo ant.</th><th>Adic.</th><th>Novo</th></tr></thead><tbody>
     ${ren.linhas
       .map(
         (r) =>
           `<tr><td>${escapeHtml(r.nome)}</td><td>R$ ${escapeHtml(r.anterior.toFixed(2))}</td><td>R$ ${escapeHtml(r.adicional.toFixed(2))}</td><td>R$ ${escapeHtml(r.novo.toFixed(2))}</td></tr>`
       )
       .join('')}
     </tbody></table></div>`
    : '';
  const linhas = (contrato.linhas ?? []).map((l, i) => {
    const item = String(i + 1).padStart(3, '0');
    return `<tr>
      <td>${escapeHtml(item)}</td>
      <td>${escapeHtml(l.nome)}</td>
      <td>${escapeHtml(String(l.qtd ?? 1))}</td>
    </tr>`;
  });

  return `
  <style>
    body { font-family: Arial, sans-serif; font-size: 12px; color:#111; }
    h1 { font-size: 18px; margin: 0 0 6px 0; }
    .muted { color: #666; }
    .box { border: 1px solid #ddd; padding: 10px; margin: 10px 0; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border-bottom: 1px solid #eee; padding: 6px; text-align: left; }
  </style>
  <h1>Recibo de Pagamento</h1>
  <div class="muted">Emitido em ${escapeHtml(geradoEm)}</div>
  <div class="box">
    <div><b>Contrato nº:</b> ${escapeHtml(codRec)}</div>
    <div><b>Cliente:</b> ${escapeHtml(contrato.clienteNome ?? '')}</div>
    <div><b>Documento:</b> ${escapeHtml(contrato.clienteDocumento ?? '')}</div>
    <div><b>Período:</b> ${escapeHtml(contrato.dataInicio)} até ${escapeHtml(contrato.dataFim)}</div>
    <div><b>Valor do contrato:</b> R$ ${escapeHtml(String(contrato.valorTotal ?? 0))}</div>
    <div><b>Valor pago:</b> R$ ${escapeHtml(String(valorPago ?? 0))}</div>
    <div><b>Data pagamento:</b> ${escapeHtml(contrato.dataPagamento ?? '')}</div>
    ${contrato.dataVencimentoPagamento ? `<div><b>Vencimento acordado:</b> ${escapeHtml(contrato.dataVencimentoPagamento)}</div>` : ''}
    <div><b>Status:</b> ${escapeHtml(labelStatusPagamento(contrato.statusPagamento))}</div>
  </div>
  ${renHtml}
  <div class="box">
    <div><b>Equipamentos</b></div>
    <table>
      <thead><tr><th>#</th><th>Nome</th><th>Qtd</th></tr></thead>
      <tbody>${linhas.join('')}</tbody>
    </table>
  </div>
  <div class="muted">Assinatura/Carimbo: ________________________________</div>
  `;
}
