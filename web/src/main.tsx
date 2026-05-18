import './app.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { AuthProvider } from './auth';
import { ErrorBoundary } from './ErrorBoundary';

function showBootstrapError(message: string, detail?: string) {
  const rootEl = document.getElementById('root');
  if (!rootEl) return;
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  rootEl.innerHTML = `
    <div style="padding:24px;font-family:system-ui;background:#0b1220;color:#f8fafc;min-height:100vh;">
      <h1 style="font-size:1.15rem;margin-bottom:12px;">RS Locação Pro — erro ao iniciar</h1>
      <p style="opacity:.92;margin-bottom:8px;">${esc(message)}</p>
      ${detail ? `<pre style="white-space:pre-wrap;word-break:break-word;font-size:13px;background:#0f172a;padding:12px;border-radius:8px;border:1px solid rgba(255,255,255,.12)">${esc(detail)}</pre>` : ''}
      <p style="opacity:.75;margin-top:12px;font-size:14px;">Abra o Console (F12 → Console) para mais detalhes.</p>
    </div>`;
}

const rootEl = document.getElementById('root');
if (!rootEl) {
  document.body.innerHTML =
    '<p style="padding:24px;background:#0b1220;color:#fff;font-family:system-ui">Elemento #root não encontrado no HTML.</p>';
} else {
  try {
    ReactDOM.createRoot(rootEl).render(
      <React.StrictMode>
        <ErrorBoundary>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ErrorBoundary>
      </React.StrictMode>
    );
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    showBootstrapError('Falha ao montar a interface React.', msg);
  }
}

