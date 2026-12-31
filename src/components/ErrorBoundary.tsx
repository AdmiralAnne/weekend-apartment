import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let message = error.message || 'Something went wrong.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        message = parsed.error;
      }
    } catch {
      // plain error string
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('App ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh w-full bg-[#2C2824] flex items-center justify-center p-4">
          <div className="w-full max-w-[400px] bg-[#F6F1E3] zine-card p-5 text-[#1C1917]">
            <h1 className="font-pixel text-sm mb-3">OOPS! STUCK DOOR</h1>
            <p className="text-[12px] leading-relaxed mb-4">
              {this.state.message.includes('permission') || this.state.message.includes('PERMISSION_DENIED')
                ? 'Could not sync with the building right now. Please reload or check your invite link.'
                : /failed to fetch dynamically imported module|importing a module script failed|loading chunk/i.test(
                    this.state.message
                  )
                ? 'A newer version of the building is available or a panel failed to load. Please reload.'
                : this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="zine-btn bg-[#E8A849] text-[#1C1917] font-pixel text-xs px-4 min-h-[46px] w-full"
            >
              RELOAD TOWER
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
