import React from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';
import { Button, Card, Icon } from '../design-system';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Beklenmeyen bir uygulama hatası oluştu.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Orbit ErrorBoundary:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let displayMessage = this.state.message;
    try {
      const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string };
      if (parsed && parsed.error) {
        displayMessage = `Veri erişim hatası (${parsed.operationType || 'işlem'}): ${parsed.error}`;
      }
    } catch {
      // Plain text error
    }

    return (
      <div className="min-h-screen bg-[var(--orb-bg-primary)] text-[var(--orb-text-primary)] flex items-center justify-center p-6">
        <Card elevation={3} padding="lg" surface="surface" className="max-w-md w-full space-y-5">
          <div className="w-11 h-11 rounded-[var(--orb-radius-lg)] bg-[var(--orb-danger-soft)] border border-[var(--orb-border-subtle)] flex items-center justify-center">
            <Icon icon={AlertTriangle} size="lg" tone="danger" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-semibold text-[var(--orb-text-primary)]">
              Bir sorunla karşılaştık
            </h1>
            <p className="text-sm text-[var(--orb-text-muted)] leading-relaxed break-words">
              {displayMessage}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              leftIcon={RefreshCw}
              onClick={() => this.setState({ hasError: false, message: '' })}
            >
              Tekrar Dene
            </Button>
            <Button
              variant="primary"
              leftIcon={RotateCcw}
              onClick={() => window.location.reload()}
            >
              Uygulamayı Yenile
            </Button>
          </div>
        </Card>
      </div>
    );
  }
}
