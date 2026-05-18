import React, { useCallback, useMemo, useState } from 'react';
import { MenuKey, Sidebar } from './Sidebar';

export function AppShell({
  pageTitle,
  activeMenu,
  onNavigate,
  onDrawerDismiss,
  right,
  children
}: {
  pageTitle: string;
  activeMenu: MenuKey;
  onNavigate: (key: MenuKey) => void;
  /** Fecha o offcanvas no celular (ex.: antes do modal Suporte). */
  onDrawerDismiss?: () => void;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [suporteDuvida, setSuporteDuvida] = useState('');

  const waNum = '5541991673747';

  const montarTexto = useCallback(() => {
    const u = suporteDuvida.trim();
    return `Olá, preciso de suporte — RS Locação Pro (online).\n\n${u || '(descreva sua dúvida acima)'}`;
  }, [suporteDuvida]);

  const openWhatsapp = useCallback(() => {
    if (!navigator.onLine) {
      alert('Sem conexão com a internet. Escreva sua dúvida no campo acima e use Copiar texto para enviar depois pelo WhatsApp.');
      return;
    }
    const url = `https://wa.me/${waNum}?text=${encodeURIComponent(montarTexto())}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }, [montarTexto]);

  const copiarTexto = useCallback(async () => {
    const t = montarTexto();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(t);
        alert('Texto copiado.');
        return;
      }
    } catch {
      // fallthrough
    }
    prompt('Copie o texto:', t);
  }, [montarTexto]);

  const waHelp = useMemo(
    () => (
      <>
        Com internet, abrimos o WhatsApp Web/App com sua mensagem. Sem internet, descreva abaixo e copie quando estiver online.
      </>
    ),
    []
  );

  return (
    <div className="d-flex app-shell flex-grow-1 w-100 min-vh-100">
      <div
        className="offcanvas-lg offcanvas-start sidebar-offcanvas"
        tabIndex={-1}
        id="appSidebar"
        aria-labelledby="appSidebarLabel"
      >
        <div className="offcanvas-header pb-0 d-lg-none">
          <h5 className="offcanvas-title text-white" id="appSidebarLabel">
            Menu
          </h5>
          <button type="button" className="btn-close btn-close-white" data-bs-dismiss="offcanvas" aria-label="Fechar"></button>
        </div>
        <div className="offcanvas-body p-0">
          <div className="sidebar d-flex flex-column vh-100">
            <Sidebar active={activeMenu} onNavigate={onNavigate} onDrawerDismiss={onDrawerDismiss} />
          </div>
        </div>
      </div>

      <main className="content flex-grow-1">
        <div className="modal fade" id="modalSuporte" tabIndex={-1} aria-hidden="true">
          <div className="modal-dialog modal-dialog-centered">
            <div
              className="modal-content"
              style={{ background: '#0f172a', color: 'rgba(255,255,255,.92)', border: '1px solid rgba(255,255,255,.12)' }}
            >
              <div className="modal-header border-0">
                <div>
                  <div className="fw-semibold">
                    <i className="bi bi-whatsapp me-1"></i>Suporte RS Locação
                  </div>
                  <div className="text-white-50 small">Atendimento via WhatsApp (+55 41 99167-3747)</div>
                </div>
                <button type="button" className="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Fechar"></button>
              </div>
              <div className="modal-body pt-0">
                <p className="text-white-50 small mb-3">{waHelp}</p>
                <label className="form-label text-white-50 small">Sua dúvida</label>
                <textarea
                  className="form-control mb-3"
                  rows={5}
                  value={suporteDuvida}
                  onChange={(e) => setSuporteDuvida(e.target.value)}
                  placeholder="Ex.: Erro ao gerar PDF, dúvida sobre locação, equipamento..."
                />
                <div className="d-flex flex-wrap gap-2 justify-content-end">
                  <button type="button" className="btn btn-outline-light" data-bs-dismiss="modal">
                    Fechar
                  </button>
                  <button type="button" className="btn btn-outline-secondary" onClick={() => void copiarTexto()}>
                    Copiar texto
                  </button>
                  <button type="button" className="btn btn-success" onClick={openWhatsapp}>
                    <i className="bi bi-whatsapp me-1"></i>Abrir WhatsApp
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="app-topbar sticky-top border-bottom border-light border-opacity-10">
          <div className="container-fluid py-3 px-3 px-lg-4 d-flex align-items-center gap-2">
            <button
              className="btn btn-outline-light d-lg-none"
              type="button"
              data-bs-toggle="offcanvas"
              data-bs-target="#appSidebar"
              aria-controls="appSidebar"
            >
              <i className="bi bi-list"></i>
            </button>
            <div className="flex-grow-1">
              <div className="text-white fw-semibold">{pageTitle}</div>
              <div className="text-white-50 small d-none d-md-block">Gestão de estoque, clientes, locação e financeiro</div>
            </div>
            {right}
          </div>
        </div>

        <div className="container-fluid py-2 py-lg-3 px-2 px-sm-3 px-lg-4">{children}</div>
      </main>
    </div>
  );
}

