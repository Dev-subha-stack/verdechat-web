import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('VerdeChat ErrorBoundary:', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    let displayMsg = this.state.message;
    try {
      const parsed = JSON.parse(this.state.message);
      if (parsed?.error) displayMsg = `${parsed.error}${parsed.path ? ` (${parsed.path})` : ''}`;
    } catch {
      // Raw error message
    }
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#F0F2F5] dark:bg-[#0B141A] p-6">
        <div className="max-w-md w-full rounded-xl bg-white dark:bg-[#111B21] border border-[#E9EDEF] dark:border-[#222D34] p-6 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-500/10 text-red-500">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="font-display text-lg font-semibold text-[#111B21] dark:text-[#E9EDEF]">
            Something went wrong
          </h2>
          <p className="mt-2 text-sm text-[#667781] dark:text-[#8696A0] break-words">
            {displayMsg}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#00A884] px-4 py-2 text-sm font-medium text-white hover:bg-[#008069] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            Reload VerdeChat
          </button>
        </div>
      </div>
    );
  }
}
