import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Gözlənilməz xəta baş verdi.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#050709] text-[#F2EFE9] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#090E13] border border-[#15516E]/60 p-8 space-y-5 text-center">
            <p className="font-mono text-[11px] tracking-[0.26em] uppercase text-[#D4A359]">
              UÇURUM · SİSTEM BİLDİRİŞİ
            </p>
            <h1 className="font-display text-3xl text-[#F2EFE9]">
              Texniki xəta baş verdi
            </h1>
            <p className="text-xs text-[#9CA8B3] leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-6 bg-[#15516E] hover:bg-[#1C6A8F] text-[#F2EFE9] text-[11px] tracking-[0.22em] uppercase cursor-pointer"
            >
              Səhifəni Yenilə
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
