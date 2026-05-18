import React, { useCallback, useEffect, useState } from 'react';
import { supabase, supabaseInitError } from './supabase';
import { useAuth } from './auth';
import { upsertAccessPing } from './data/access';
import { sincronizarContratosAtrasados } from './data/locacao';
import { Clientes } from './screens/Clientes';
import { AppShell } from './layout/AppShell';
import { MenuKey } from './layout/Sidebar';
import { Home } from './screens/Home';
import { Estoque } from './screens/Estoque';
import { Locacao } from './screens/Locacao';
import { Contratos } from './screens/Contratos';
import { Financeiro } from './screens/Financeiro';
import { Configuracoes } from './screens/Configuracoes';

const MENU_KEYS: MenuKey[] = ['home', 'estoque', 'clientes', 'locacao', 'contratos', 'financeiro', 'configuracoes'];

const MQ_MOBILE_SIDEBAR = '(max-width: 991.98px)';

function parseMenuFromHash(): MenuKey | null {
  const raw = window.location.hash.replace(/^#/, '');
  return MENU_KEYS.includes(raw as MenuKey) ? (raw as MenuKey) : null;
}

function closeMobileOffcanvas() {
  try {
    if (typeof window.matchMedia === 'function' && !window.matchMedia(MQ_MOBILE_SIDEBAR).matches) return;
    const el = document.getElementById('appSidebar');
    if (!el) return;
    type BSOff = { getInstance: (n: HTMLElement) => unknown; getOrCreateInstance: (n: HTMLElement) => { hide: () => void } };
    const OC = (window as Window & { bootstrap?: { Offcanvas: BSOff } }).bootstrap?.Offcanvas;
    if (!OC) return;
    const inst = (OC.getInstance(el) ?? OC.getOrCreateInstance(el)) as { hide: () => void };
    inst.hide();
  } catch {
    /* noop */
  }
}

export function App() {
  const { user, loading } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [accessOk, setAccessOk] = useState<boolean | null>(null);
  const [activeMenu, setActiveMenu] = useState<MenuKey>(() => parseMenuFromHash() ?? 'home');
  const [email, setEmail] = useState('admin@gmail.com');
  const [password, setPassword] = useState('admin');

  const [seedOrcamentoId, setSeedOrcamentoId] = useState<string | null>(null);
  const [seedClienteLocacaoId, setSeedClienteLocacaoId] = useState<string | null>(null);
  const [contratoAbrirId, setContratoAbrirId] = useState<string | null>(null);

  const navigateMenu = useCallback((k: MenuKey) => {
    setActiveMenu(k);
    window.history.pushState({ rs: 'app', m: k }, '', `#${k}`);
    queueMicrotask(() => closeMobileOffcanvas());
  }, []);

  useEffect(() => {
    if (!user) return;
    const fromHash = parseMenuFromHash() ?? 'home';
    setActiveMenu(fromHash);
    const st = window.history.state as { rs?: string } | null;
    if (!st?.rs || st.rs !== 'app') {
      window.history.replaceState({ rs: 'app', m: fromHash }, '', `#${fromHash}`);
    }
  }, [user?.id]);

  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const st = e.state as { rs?: string; m?: MenuKey } | null;
      if (st?.rs === 'app' && st.m && MENU_KEYS.includes(st.m)) {
        setActiveMenu(st.m);
      } else if (!e.state) {
        const h = parseMenuFromHash();
        setActiveMenu(h ?? 'home');
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (activeMenu === 'home') return;
    const st = window.history.state as { rs?: string } | null;
    if (st?.rs === 'dash') {
      window.history.replaceState({ rs: 'app', m: activeMenu }, '', `#${activeMenu}`);
    }
  }, [activeMenu]);

  const handleLogin = useCallback(async () => {
    setError(null);
    if (supabaseInitError || !supabase) {
      setError(supabaseInitError ?? 'Supabase não inicializado.');
      return;
    }
    const { error: signErr } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password
    });
    if (signErr) setError(signErr.message);
  }, [email, password]);

  const onAbrirContratoConsumed = useCallback(() => setContratoAbrirId(null), []);
  const onSeedClienteLocacaoConsumed = useCallback(() => setSeedClienteLocacaoId(null), []);

  const handleLogout = useCallback(async () => {
    if (!confirm('Confirma sair da conta neste dispositivo?')) return;
    setError(null);
    if (!supabase) return;
    await supabase.auth.signOut();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const uidPing = user?.id;
    async function run() {
      if (!uidPing) return;
      try {
        await upsertAccessPing(uidPing);
        if (!cancelled) setAccessOk(true);
      } catch {
        if (!cancelled) setAccessOk(false);
      }
    }
    setAccessOk(null);
    run();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id || accessOk !== true) return;
    void sincronizarContratosAtrasados(user.id);
    const interval = window.setInterval(() => void sincronizarContratosAtrasados(user.id), 15 * 60 * 1000);
    const onVis = () => {
      if (document.visibilityState === 'visible') void sincronizarContratosAtrasados(user.id);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [user?.id, accessOk]);

  if (loading) {
    return (
      <LoadingShell>
        Carregando…
      </LoadingShell>
    );
  }

  if (supabaseInitError) {
    return (
      <div className="container py-5" style={{ maxWidth: 820 }}>
        <div className="card p-4">
          <h2 className="text-white mb-2">RS Locação Pro</h2>
          <div className="alert alert-danger border-0 mb-3">Configuração do Supabase incompleta.</div>
          <motionlessDiv className="text-white-50">{supabaseInitError}</motionlessDiv>
          <p className="text-white-50 mt-3 mb-0">
            Crie um arquivo <code>web/.env</code> com as variáveis do <code>web/.env.example</code> e reinicie o dev server.
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="container py-5" style={{ maxWidth: 480 }}>
        <div className="card p-4">
          <h2 className="text-white mb-1">RS Locação Pro</h2>
          <div className="text-white-50 mb-3">Entre com e-mail e senha (Supabase Auth).</div>
          <div className="mb-3">
            <label className="form-label text-white-50">E-mail</label>
            <input
              type="email"
              className="form-control"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
            />
          </div>
          <div className="mb-3">
            <label className="form-label text-white-50">Senha</label>
            <input
              type="password"
              className="form-control"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>
          <button type="button" className="btn btn-primary w-100" onClick={handleLogin}>
            Entrar
          </button>
          {error ? <div className="alert alert-danger border-0 mt-3 mb-0">{error}</div> : null}
        </div>
      </div>
    );
  }

  const uid = user.id;

  return (
    <>
      <AppShell
        onDrawerDismiss={closeMobileOffcanvas}
        pageTitle={
          activeMenu === 'home'
            ? 'Home'
            : activeMenu === 'estoque'
              ? 'Estoque'
              : activeMenu === 'clientes'
                ? 'Clientes'
                : activeMenu === 'locacao'
                  ? 'Locação'
                  : activeMenu === 'contratos'
                    ? 'Contratos'
                    : activeMenu === 'financeiro'
                      ? 'Financeiro'
                      : activeMenu === 'configuracoes'
                        ? 'Configurações'
                        : 'Suporte'
        }
        activeMenu={activeMenu}
        onNavigate={navigateMenu}
        right={
          <button className="btn btn-outline-light" onClick={handleLogout}>
            Sair
          </button>
        }
      >
        {activeMenu === 'home' ? (
          <Home uid={uid} accessOk={accessOk} />
        ) : accessOk === null ? (
          <div className="text-white-50 py-4 px-2">Verificando permissão de acesso ao ambiente…</div>
        ) : accessOk === false ? (
          <div className="alert alert-warning border-0">
            Seu usuário ainda não está liberado. O e-mail <code>admin@gmail.com</code> é liberado automaticamente; outros
            usuários precisam constar em <code>allowed_uids</code> no Supabase.
          </div>
        ) : activeMenu === 'estoque' ? (
          <Estoque uid={uid} />
        ) : activeMenu === 'clientes' ? (
          <Clientes
            uid={uid}
            onIrParaLocacaoComCliente={(id) => {
              setSeedClienteLocacaoId(id);
              navigateMenu('locacao');
            }}
          />
        ) : activeMenu === 'locacao' ? (
          <Locacao
            uid={uid}
            seedOrcamentoId={seedOrcamentoId}
            onSeedOrcamentoConsumed={() => setSeedOrcamentoId(null)}
            seedClienteId={seedClienteLocacaoId}
            onSeedClienteConsumed={onSeedClienteLocacaoConsumed}
            onAbrirContratoParaEdicao={(id) => {
              setContratoAbrirId(id);
              navigateMenu('contratos');
            }}
            onAposCriarContrato={(id) => {
              setContratoAbrirId(id);
              navigateMenu('contratos');
            }}
          />
        ) : activeMenu === 'contratos' ? (
          <Contratos
            uid={uid}
            abrirContratoId={contratoAbrirId}
            onAbrirContratoConsumed={onAbrirContratoConsumed}
            onIrParaLocacaoComOrcamento={(id) => {
              setSeedOrcamentoId(id);
              navigateMenu('locacao');
            }}
          />
        ) : activeMenu === 'financeiro' ? (
          <Financeiro uid={uid} />
        ) : (
          <Configuracoes uid={uid} />
        )}

        {error ? <div className="alert alert-danger border-0 mt-3 mb-0">{error}</div> : null}
      </AppShell>

      <footer className="app-page-footer border-top border-light border-opacity-10 py-2 px-3 text-center text-white-50 small">
        RS Locação • Online (Supabase)
      </footer>
    </>
  );
}

function LoadingShell({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        padding: 24,
        fontFamily: 'system-ui',
        minHeight: '100vh',
        background: '#0b1220',
        color: 'rgba(255,255,255,.92)'
      }}
    >
      {children}
    </div>
  );
}

function motionlessDiv({
  children,
  className,
  style
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className={className} style={style}>
      {children}
    </div>
  );
}
