import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mockCreateUser = vi.fn();
const mockSendVerification = vi.fn();
const mockSendVerificationCodeEmail = vi.fn();
const mockUpdateProfile = vi.fn();
const mockSavePendingDraft = vi.fn();

vi.mock('firebase/auth', () => ({
  createUserWithEmailAndPassword: (...args: unknown[]) => mockCreateUser(...args),
  sendEmailVerification: (...args: unknown[]) => mockSendVerification(...args),
  sendPasswordResetEmail: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signInWithPopup: vi.fn(),
  signInWithRedirect: vi.fn(),
  updateProfile: (...args: unknown[]) => mockUpdateProfile(...args),
}));

vi.mock('../lib/orbitSmtp', () => ({
  sendVerificationCodeEmail: (...args: unknown[]) => mockSendVerificationCodeEmail(...args),
  verifyEmailCode: vi.fn(),
}));

vi.mock('../lib/firebase', () => ({
  auth: { currentUser: null },
  googleProvider: {},
  resolvedFirebaseProjectId: 'orbit-test-project',
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    savePendingDraft: mockSavePendingDraft,
    authRedirectError: null,
    clearAuthRedirectError: vi.fn(),
    setVerificationNotice: vi.fn(),
  }),
}));

import { AuthScreen } from './AuthScreen';

describe('AuthScreen registration & official legal modals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateProfile.mockResolvedValue(undefined);
    mockSendVerification.mockResolvedValue(undefined);
    mockSendVerificationCodeEmail.mockResolvedValue({
      ok: true,
      message: '6 haneli doğrulama kodu gönderildi.',
      retryAfterSec: 60,
    });
    mockCreateUser.mockResolvedValue({
      user: { uid: 'uid-123', email: 'deniz@ornek.com' },
    });
  });

  it('shows structured registration fields, clickable Terms & Privacy modals, and triggers 6-digit OTP verification email', async () => {
    const user = userEvent.setup();
    render(<AuthScreen />);

    await user.click(screen.getByRole('tab', { name: 'Kayıt Ol' }));

    const emailInput = await screen.findByLabelText('E-posta');
    const displayInput = screen.getByLabelText('Görünen Ad');
    const usernameInput = screen.getByLabelText('Kullanıcı Adı');
    const passwordInput = screen.getByLabelText('Şifre');
    const checkboxes = screen.getAllByRole('checkbox');

    expect(emailInput).toBeInTheDocument();
    expect(displayInput).toBeInTheDocument();
    expect(usernameInput).toBeInTheDocument();
    expect(passwordInput).toBeInTheDocument();
    expect(checkboxes).toHaveLength(1);

    const consentCheckbox = checkboxes[0];
    expect(consentCheckbox).not.toBeChecked();

    const termsButtons = screen.getAllByRole('button', { name: 'Hizmet Şartları' });
    await user.click(termsButtons[0]);

    expect(
      screen.getByRole('dialog', { name: 'Orbit Sohbet — Hizmet Şartları' })
    ).toBeInTheDocument();
    expect(screen.getByText('ORB-HS-2026')).toBeInTheDocument();
    expect(screen.getByText('Taraflar, Amaç ve Hizmet Kapsamı')).toBeInTheDocument();
    expect(consentCheckbox).not.toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Okudum, Kapat' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    const privacyButtons = screen.getAllByRole('button', { name: 'Gizlilik Politikası' });
    await user.click(privacyButtons[0]);

    expect(
      screen.getByRole('dialog', { name: 'Orbit Sohbet — Gizlilik Politikası' })
    ).toBeInTheDocument();
    expect(screen.getByText('ORB-GP-2026')).toBeInTheDocument();
    expect(screen.getByText('Gizlilik Taahhüdümüz ve Veri Sorumlusu')).toBeInTheDocument();
    expect(consentCheckbox).not.toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Okudum, Kapat' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await user.type(emailInput, 'deniz@ornek.com');
    await user.type(displayInput, 'Deniz Yılmaz');
    await user.type(usernameInput, 'Deniz_01');
    await user.type(passwordInput, 'GucluSifre123!');
    await user.click(consentCheckbox);
    expect(consentCheckbox).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Kayıt Ol ve Devam Et' }));

    await waitFor(() => {
      expect(mockSavePendingDraft).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'deniz@ornek.com',
          displayName: 'Deniz Yılmaz',
          username: 'deniz_01',
          authProvider: 'password',
          acceptedTerms: true,
        })
      );
      expect(mockCreateUser).toHaveBeenCalledTimes(1);
      expect(mockUpdateProfile).toHaveBeenCalledTimes(1);
      expect(mockSendVerificationCodeEmail).toHaveBeenCalledTimes(1);
    });
  });

  it('falls back to Firebase verification link when SMTP is not configured', async () => {
    mockSendVerificationCodeEmail.mockResolvedValueOnce({
      ok: false,
      code: 'smtp_not_configured',
      message: 'SMTP kapalı',
    });

    const user = userEvent.setup();
    render(<AuthScreen />);

    await user.click(screen.getByRole('tab', { name: 'Kayıt Ol' }));
    await user.type(await screen.findByLabelText('E-posta'), 'deniz@ornek.com');
    await user.type(screen.getByLabelText('Görünen Ad'), 'Deniz Yılmaz');
    await user.type(screen.getByLabelText('Kullanıcı Adı'), 'Deniz_01');
    await user.type(screen.getByLabelText('Şifre'), 'GucluSifre123!');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Kayıt Ol ve Devam Et' }));

    await waitFor(() => {
      expect(mockSendVerificationCodeEmail).toHaveBeenCalledTimes(1);
      expect(mockSendVerification).toHaveBeenCalledTimes(1);
    });
  });

  it('renders semantic footer links to /hizmet-sartlari and /gizlilik-politikasi', async () => {
    const user = userEvent.setup();
    const onNavigatePath = vi.fn();
    render(<AuthScreen onNavigatePath={onNavigatePath} />);

    const termsLink = screen.getByRole('link', { name: 'Hizmet Şartları' });
    const privacyLink = screen.getByRole('link', { name: 'Gizlilik Politikası' });

    expect(termsLink).toHaveAttribute('href', '/hizmet-sartlari');
    expect(privacyLink).toHaveAttribute('href', '/gizlilik-politikasi');

    await user.click(termsLink);
    expect(onNavigatePath).toHaveBeenCalledWith('/hizmet-sartlari');

    await user.click(privacyLink);
    expect(onNavigatePath).toHaveBeenCalledWith('/gizlilik-politikasi');
  });
});
