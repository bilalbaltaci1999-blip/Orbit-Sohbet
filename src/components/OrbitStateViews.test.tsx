import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OpeningSplash } from './OpeningSplash';
import {
  OrbitCelebrationOverlay,
  OrbitDndBanner,
  OrbitEmptyState,
  OrbitFirstWelcomeModal,
  OrbitMaintenanceScreen,
  OrbitNotFoundPage,
  OrbitNotificationPromptCard,
  OrbitSearchEmptyState,
} from './OrbitStateViews';

describe('Orbit state views & mascot screens', () => {
  it('renders opening splash with Turkish copy and fox mascot without skip button', () => {
    const onComplete = vi.fn();
    render(<OpeningSplash ready={false} onComplete={onComplete} />);
    expect(screen.getByText('Orbit')).toBeInTheDocument();
    expect(screen.getByText('Yörüngeye giriliyor…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Geç' })).not.toBeInTheDocument();
  });

  it('renders empty chat / search / welcome / notification / DND / celebration / 404 / maintenance views', () => {
    const handlers = {
      clear: vi.fn(),
      create: vi.fn(),
      join: vi.fn(),
      dismiss: vi.fn(),
      allow: vi.fn(),
      disableDnd: vi.fn(),
      goHome: vi.fn(),
      goBack: vi.fn(),
      retry: vi.fn(),
      closeCelebration: vi.fn(),
    };

    render(
      <div>
        <OrbitEmptyState title="Burası sessiz. İlk mesajı sen yaz." />
        <OrbitSearchEmptyState query="orbit" onClear={handlers.clear} />
        <OrbitFirstWelcomeModal
          open
          displayName="Kaan"
          onCreateCommunity={handlers.create}
          onJoinCommunity={handlers.join}
          onDismiss={handlers.dismiss}
        />
        <OrbitNotificationPromptCard
          onAllow={handlers.allow}
          onDismiss={handlers.dismiss}
        />
        <OrbitDndBanner onDisableDnd={handlers.disableDnd} />
        <OrbitCelebrationOverlay
          celebration={{ title: 'İlk topluluğunu kurdun!', subtitle: 'Başarıyla açıldı.' }}
          onClose={handlers.closeCelebration}
        />
        <OrbitNotFoundPage onGoHome={handlers.goHome} onGoBack={handlers.goBack} />
        <OrbitMaintenanceScreen onRetry={handlers.retry} />
      </div>
    );

    expect(screen.getByText('Burası sessiz. İlk mesajı sen yaz.')).toBeInTheDocument();
    expect(screen.getByText('Hiçbir şey bulamadım.')).toBeInTheDocument();
    expect(screen.getByText('Hoş geldin! İlk topluluğunu kuralım.')).toBeInTheDocument();
    expect(screen.getByText('Mesaj gelince haber vereyim mi?')).toBeInTheDocument();
    expect(
      screen.getByText('Rahatsız Etmeyin modu açık — bildirimler sessize alındı.')
    ).toBeInTheDocument();
    expect(screen.getByText('İlk topluluğunu kurdun!')).toBeInTheDocument();
    expect(screen.getByText('Bu yörüngede bir şey yok.')).toBeInTheDocument();
    expect(screen.getByText('Birazdan döneceğim.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ana Sayfaya Dön' }));
    expect(handlers.goHome).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Tekrar Dene' }));
    expect(handlers.retry).toHaveBeenCalledTimes(1);
  });
});
