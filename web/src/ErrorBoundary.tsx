import React, { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('React ErrorBoundary:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 24, fontFamily: 'system-ui', background: '#1e293b', color: '#f8fafc', minHeight: '100vh' }}>
          <h1 style={{ fontSize: '1.25rem', marginBottom: 12 }}>Erro ao renderizar a aplicação</h1>
          <pre
            style={{
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              fontSize: 13,
              background: '#0f172a',
              padding: 16,
              borderRadius: 8,
              border: '1px solid rgba(255,255,255,.12)'
            }}
          >
            {this.state.error.message}
          </pre>
          <p style={{ opacity: 0.85, marginTop: 16, fontSize: 14 }}>
            Abra o console do navegador (F12) para mais detalhes. Após alterar código, recarregue a página.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}
