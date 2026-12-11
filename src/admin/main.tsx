import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import AdminApp from './AdminApp';
import './admin.css';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AdminErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Erreur inattendue de rendu.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('WYX LX ADMIN render error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#030307] px-4 text-[#F4F5FA]">
          <div className="neon-panel w-full max-w-md rounded-xl p-7 text-center">
            <h1 className="font-display text-xl font-semibold text-white">
              Erreur d’affichage WYX LX ADMIN
            </h1>
            <p className="mt-2 text-xs text-rose-300">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="neon-button-primary mt-5 inline-flex min-h-[42px] items-center justify-center rounded-lg px-5 text-xs font-semibold text-white"
            >
              Recharger le portail
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('admin-root')!).render(
  <StrictMode>
    <AdminErrorBoundary>
      <AdminApp />
    </AdminErrorBoundary>
  </StrictMode>
);
