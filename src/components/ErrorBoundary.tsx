import {Component, type ErrorInfo, type ReactNode} from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {hasError: false, errorMessage: ''};
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage:
        error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Workbench render error:', error, info);
  }

  handleRecover = () => {
    this.setState({hasError: false, errorMessage: ''});
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] p-6 text-[#1C1917]">
          <div className="w-full max-w-md space-y-4 rounded-xl border border-[#E5E0D8] bg-white p-6">
            <h1 className="font-display text-lg font-semibold text-[#1C1917]">
              Something went wrong in the workbench
            </h1>
            <p className="text-sm leading-relaxed text-[#57534E]">
              {this.state.errorMessage}
            </p>
            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={this.handleRecover}
                className="rounded-lg bg-[#8C5828] px-4 py-2 text-sm font-medium text-white hover:bg-[#73461E]"
              >
                Recover Workbench
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg border border-[#E5E0D8] bg-white px-4 py-2 text-sm font-medium text-[#57534E] hover:text-[#1C1917]"
              >
                Reload Page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
