import React from 'react';

export type MenuKey = 'home' | 'estoque' | 'clientes' | 'locacao' | 'contratos' | 'financeiro' | 'configuracoes';

export function Sidebar({
  active,
  onNavigate,
  onDrawerDismiss
}: {
  active: MenuKey;
  onNavigate: (key: MenuKey) => void;
  onDrawerDismiss?: () => void;
}) {
  return (
    <div className="d-flex flex-column h-100 p-3">
      <a className="d-flex align-items-center mb-3 text-white text-decoration-none" href="#" onClick={(e) => e.preventDefault()}>
        <span className="fs-5 fw-semibold">RS Locação</span>
        <span className="ms-2 badge badge-soft rounded-pill">Pro</span>
      </a>

      <hr className="border-light opacity-10" />

      <ul className="nav nav-pills flex-column gap-1">
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link text-start w-100 ${active === 'home' ? 'active' : ''}`}
            onClick={() => onNavigate('home')}
          >
            <i className="bi bi-speedometer2 me-2"></i> Home
          </button>
        </li>
        <li>
          <button
            type="button"
            className={`nav-link text-start w-100 ${active === 'estoque' ? 'active' : ''}`}
            onClick={() => onNavigate('estoque')}
          >
            <i className="bi bi-box-seam me-2"></i> Estoque
          </button>
        </li>
        <li>
          <button
            type="button"
            className={`nav-link text-start w-100 ${active === 'clientes' ? 'active' : ''}`}
            onClick={() => onNavigate('clientes')}
          >
            <i className="bi bi-people me-2"></i> Clientes
          </button>
        </li>
        <li>
          <button
            type="button"
            className={`nav-link text-start w-100 ${active === 'locacao' ? 'active' : ''}`}
            onClick={() => onNavigate('locacao')}
          >
            <i className="bi bi-file-earmark-text me-2"></i> Locação
          </button>
        </li>
        <li>
          <button
            type="button"
            className={`nav-link text-start w-100 d-flex align-items-start gap-2 ${active === 'contratos' ? 'active' : ''}`}
            onClick={() => onNavigate('contratos')}
          >
            <i className="bi bi-archive mt-1"></i>
            <span className="d-flex flex-column lh-sm">
              <span>Contratos</span>
              <span className="small text-white-50 fw-normal">Orçamentos</span>
            </span>
          </button>
        </li>
        <li>
          <button
            type="button"
            className={`nav-link text-start w-100 ${active === 'financeiro' ? 'active' : ''}`}
            onClick={() => onNavigate('financeiro')}
          >
            <i className="bi bi-cash-coin me-2"></i> Financeiro
          </button>
        </li>
        <li>
          <button
            type="button"
            className={`nav-link text-start w-100 ${active === 'configuracoes' ? 'active' : ''}`}
            onClick={() => onNavigate('configuracoes')}
          >
            <i className="bi bi-gear me-2"></i> Configurações
          </button>
        </li>
        <li className="nav-item mt-1">
          <button
            type="button"
            className="nav-link text-start w-100"
            data-bs-toggle="modal"
            data-bs-target="#modalSuporte"
            onClick={() => onDrawerDismiss?.()}
          >
            <i className="bi bi-whatsapp me-2"></i> Suporte
          </button>
        </li>
      </ul>
    </div>
  );
}

