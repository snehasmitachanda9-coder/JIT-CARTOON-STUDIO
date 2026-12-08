import React from 'react';
import { AlertTriangle, RotateCcw, RefreshCw } from 'lucide-react';
import { clearLocalStudioCache2D } from '../utils/projectStorage';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage:
        error instanceof Error
          ? error.message || 'Unexpected application error'
          : String(error || 'Unexpected application error'),
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('JIT Studio ErrorBoundary caught crash:', error, info);
  }

  private handleResetCacheAndReload = () => {
    try {
      clearLocalStudioCache2D();
    } catch {
      // ignore storage errors
    }
    try {
      const cleanUrl = `${window.location.origin}${window.location.pathname}`;
      window.location.replace(cleanUrl);
    } catch {
      window.location.reload();
    }
  };

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen w-full bg-[#0B0E14] text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-[#111622] border border-white/10 shadow-2xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white">
                JIT Studio encountered a display issue
              </h1>
              <p className="text-xs text-slate-400">
                Your workspace can recover safely without losing core studio tools.
              </p>
            </div>
          </div>

          {this.state.errorMessage && (
            <div className="px-3 py-2 rounded-lg bg-[#070A11] border border-white/10 text-[11px] font-mono text-rose-300 break-words max-h-24 overflow-y-auto">
              {this.state.errorMessage}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleResetCacheAndReload}
              className="flex-1 h-10 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset Corrupted Cache & Reload</span>
            </button>
            <button
              type="button"
              onClick={this.handleRetry}
              className="h-10 px-4 rounded-xl bg-[#1A2233] hover:bg-[#232D42] text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 border border-white/10 cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
