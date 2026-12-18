import React from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';
import { Button } from '../ui/Button.tsx';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected interface error occurred.',
    };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#f6f5f0] flex items-center justify-center p-4 font-body">
        <div className="max-w-md w-full bg-white border border-[#dadcd2] rounded-2xl p-6 shadow-card text-center space-y-4">
          <div className="w-11 h-11 rounded-xl bg-[#fdf0f0] border border-[#e8bcbc] text-[#a32020] flex items-center justify-center mx-auto">
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h1 className="text-[20px] font-semibold text-[#141812]">
              Suraksha Workspace Recovery
            </h1>
            <p className="text-[13px] text-[#586056] leading-relaxed">
              {this.state.message} Your local offline queue remains preserved.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <Button
              variant="brand"
              size="sm"
              onClick={() => window.location.reload()}
              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
            >
              Reload Page
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.href = '/';
              }}
              leftIcon={<Home className="w-3.5 h-3.5" />}
            >
              Return Home
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
