import React, { useEffect, useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  KeyRound,
  LogOut,
  RefreshCw,
  Send,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { Button, Card, Icon, Input } from '../design-system';
import { sendVerificationCodeEmail, verifyEmailCode } from '../lib/orbitSmtp';
import { validateSixDigitVerificationCode } from '../lib/orbitSmtpTemplates';
import { translateFirebaseAuthError } from '../lib/orbitValidation';
import { OrbitalGeometryRings, OrbitWordmark } from './OrbitBrand';
import { OrbitFoxMascot } from './OrbitFoxMascot';

export function EmailVerificationScreen() {
  const { user, refreshAuthUser, logout, verificationNotice, setVerificationNotice } = useAuth();
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [checkingLink, setCheckingLink] = useState(false);
  const [resendingCode, setResendingCode] = useState(false);
  const [sendingLink, setSendingLink] = useState(false);
  const [showLinkFallback, setShowLinkFallback] = useState(
    () =>
      Boolean(verificationNotice?.text?.includes('bağlantı')) ||
      Boolean(verificationNotice?.text?.includes('SMTP'))
  );
  const [cooldown, setCooldown] = useState(() =>
    verificationNotice?.type === 'info' && !verificationNotice.text.includes('Doğrulama bağlantısı')
      ? 60
      : 0
  );
  const [feedback, setFeedback] = useState<{ type: 'error' | 'info'; text: string } | null>(
    () => verificationNotice
  );

  useEffect(() => {
    if (verificationNotice) {
      setFeedback(verificationNotice);
    }
  }, [verificationNotice]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  // Send an initial 6-digit code once if a returning unverified user opens this screen directly
  useEffect(() => {
    if (!user || user.emailVerified || verificationNotice) return;
    const storageKey = `orbit_otp_autosent_${user.uid}`;
    try {
      if (window.sessionStorage.getItem(storageKey) === '1') return;
      window.sessionStorage.setItem(storageKey, '1');
    } catch {
      // ignore storage errors
    }

    let cancelled = false;
    void sendVerificationCodeEmail(user).then((res) => {
      if (cancelled) return;
      if (res.alreadyVerified) {
        void refreshAuthUser();
        return;
      }
      if (res.ok) {
        setCooldown(res.retryAfterSec || 60);
        setFeedback({ type: 'info', text: res.message });
      } else if (res.code === 'smtp_not_configured') {
        setShowLinkFallback(true);
        void sendEmailVerification(user)
          .then(() => {
            setFeedback({
              type: 'info',
              text: 'Doğrulama bağlantısı e-posta adresine gönderildi. Bağlantıya tıkladıktan sonra aşağıdan kontrol edebilirsin.',
            });
          })
          .catch(() => {
            setFeedback({
              type: 'info',
              text: 'Aşağıdaki "Firebase Doğrulama Bağlantısı Gönder" butonunu kullanarak hesabını doğrulayabilirsin.',
            });
          });
      } else if (res.code === 'send_failed') {
        setShowLinkFallback(true);
        setFeedback({ type: 'error', text: res.message });
      } else if (res.code === 'rate_limited' && res.retryAfterSec) {
        setCooldown(res.retryAfterSec);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [user, verificationNotice, refreshAuthUser]);

  useEffect(() => {
    let lastCheckedAt = 0;
    const checkSilentlyOnReturn = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastCheckedAt < 3500) return;
      lastCheckedAt = now;
      void refreshAuthUser().catch(() => {
        // Silent auto-check ignores transient errors
      });
    };

    window.addEventListener('focus', checkSilentlyOnReturn);
    document.addEventListener('visibilitychange', checkSilentlyOnReturn);
    return () => {
      window.removeEventListener('focus', checkSilentlyOnReturn);
      document.removeEventListener('visibilitychange', checkSilentlyOnReturn);
    };
  }, [refreshAuthUser]);

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || verifying) return;
    setFeedback(null);
    setVerificationNotice(null);

    const codeError = validateSixDigitVerificationCode(code);
    if (codeError) {
      setFeedback({ type: 'error', text: codeError });
      return;
    }

    setVerifying(true);
    try {
      const result = await verifyEmailCode(user, code.trim());
      if (result.ok) {
        await user.getIdToken(true).catch(() => undefined);
        const refreshed = await refreshAuthUser();
        if (!refreshed?.emailVerified) {
          setFeedback({
            type: 'info',
            text: result.message || 'E-posta adresiniz doğrulandı, devam ediliyor...',
          });
        }
        return;
      }

      if (result.code === 'admin_auth_unavailable') {
        setShowLinkFallback(true);
      }
      setFeedback({ type: 'error', text: result.message });
    } catch {
      setFeedback({
        type: 'error',
        text: 'Kod doğrulanırken bir hata oluştu. Lütfen tekrar deneyin.',
      });
    } finally {
      setVerifying(false);
    }
  };

  const handleResendCode = async () => {
    if (!user || cooldown > 0 || resendingCode) return;
    setFeedback(null);
    setVerificationNotice(null);
    setResendingCode(true);
    try {
      const result = await sendVerificationCodeEmail(user);
      if (result.alreadyVerified) {
        await user.getIdToken(true).catch(() => undefined);
        await refreshAuthUser();
        return;
      }
      if (result.ok) {
        setCooldown(result.retryAfterSec || 60);
        setFeedback({ type: 'info', text: result.message });
      } else if (result.code === 'smtp_not_configured') {
        setShowLinkFallback(true);
        try {
          await sendEmailVerification(user);
          setFeedback({
            type: 'info',
            text: 'Doğrulama bağlantısı e-posta adresine gönderildi. Bağlantıya tıkladıktan sonra aşağıdan kontrol edebilirsin.',
          });
        } catch (err) {
          const translated = translateFirebaseAuthError(err);
          setFeedback({ type: 'error', text: translated.message });
        }
      } else {
        if (result.retryAfterSec) setCooldown(result.retryAfterSec);
        if (result.code === 'send_failed') {
          setShowLinkFallback(true);
        }
        setFeedback({ type: 'error', text: result.message });
      }
    } finally {
      setResendingCode(false);
    }
  };

  const handleSendFirebaseLink = async () => {
    if (!user || sendingLink) return;
    setFeedback(null);
    setSendingLink(true);
    try {
      await sendEmailVerification(user);
      setFeedback({
        type: 'info',
        text: 'Firebase doğrulama bağlantısı gönderildi. E-postadaki bağlantıya tıkladıktan sonra kontrol edin.',
      });
    } catch (err) {
      const translated = translateFirebaseAuthError(err);
      setFeedback({ type: 'error', text: translated.message });
    } finally {
      setSendingLink(false);
    }
  };

  const handleCheckFirebaseLink = async () => {
    setFeedback(null);
    setCheckingLink(true);
    try {
      const refreshed = await refreshAuthUser();
      if (refreshed && !refreshed.emailVerified) {
        setFeedback({
          type: 'info',
          text: 'E-posta adresiniz henüz doğrulanmamış görünüyor. 6 haneli kodu girebilir veya bağlantıya tıkladıktan sonra tekrar kontrol edebilirsiniz.',
        });
      }
    } catch (err) {
      const translated = translateFirebaseAuthError(err);
      setFeedback({ type: 'error', text: translated.message });
    } finally {
      setCheckingLink(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--orb-bg-primary)] text-[var(--orb-text-primary)] flex flex-col justify-between p-6 sm:p-10 relative overflow-hidden">
      <OrbitalGeometryRings className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[720px] h-[720px] opacity-40" />

      <header className="max-w-5xl w-full mx-auto flex items-center justify-between relative z-10">
        <OrbitWordmark />
        <Button variant="secondary" size="sm" leftIcon={LogOut} onClick={() => void logout()}>
          Çıkış Yap
        </Button>
      </header>

      <main className="max-w-md w-full mx-auto my-auto relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          <Card elevation={3} padding="lg" surface="surface" className="sm:p-8 space-y-5">
            <div className="flex items-center gap-3.5">
              <div className="p-2 rounded-[var(--orb-radius-xl)] bg-[var(--orb-accent-soft)] border border-[var(--orb-border-subtle)] shrink-0">
                <OrbitFoxMascot
                  pose={feedback?.type === 'info' ? 'happy' : 'curious'}
                  size="sm"
                />
              </div>
              <div className="space-y-0.5 min-w-0">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--orb-text-primary)]">
                  E-posta adresini doğrula
                </h1>
                <p className="text-xs sm:text-sm text-[var(--orb-text-muted)] leading-relaxed">
                  <span className="font-medium text-[var(--orb-text-primary)] break-all">
                    {user?.email}
                  </span>{' '}
                  adresine gelen 6 haneli kodu gir.
                </p>
              </div>
            </div>

            <AnimatePresence>
              {feedback && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                  role="status"
                  className={`rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] p-3.5 text-xs sm:text-sm flex items-start gap-2.5 ${
                    feedback.type === 'error'
                      ? 'bg-[var(--orb-danger-soft)] text-[var(--orb-danger-text)]'
                      : 'bg-[var(--orb-info-soft)] text-[var(--orb-info-text)]'
                  }`}
                >
                  <Icon
                    icon={feedback.type === 'error' ? AlertCircle : CheckCircle2}
                    size="sm"
                    tone={feedback.type === 'error' ? 'danger' : 'info'}
                    className="shrink-0 mt-0.5"
                  />
                  <p className="leading-relaxed">{feedback.text}</p>
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={handleVerifyCode} className="space-y-3" noValidate>
              <Input
                id="email-otp-code"
                label="6 Haneli Doğrulama Kodu"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                leftIcon={KeyRound}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••••"
                className="font-mono text-center text-lg tracking-[0.35em] font-bold"
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={verifying}
                disabled={verifying || code.trim().length !== 6}
              >
                {verifying ? 'Doğrulanıyor...' : 'Kodu Doğrula ve Devam Et'}
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="lg"
                fullWidth
                leftIcon={Send}
                disabled={resendingCode || cooldown > 0}
                loading={resendingCode}
                onClick={handleResendCode}
                className="tabular-nums"
              >
                {cooldown > 0
                  ? `Yeni Kod Gönder (${cooldown} sn)`
                  : resendingCode
                    ? 'Kod Gönderiliyor...'
                    : 'Yeni 6 Haneli Kod Gönder'}
              </Button>
            </form>

            <div className="pt-2 border-t border-[var(--orb-divider)] space-y-2.5">
              <button
                type="button"
                onClick={() => setShowLinkFallback((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-medium text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
              >
                <span>Kod gelmediyse veya bağlantı kullanmak istiyorsan</span>
                <Icon icon={showLinkFallback ? ChevronUp : ChevronDown} size="xs" />
              </button>

              {showLinkFallback && (
                <div className="space-y-2 pt-1">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    fullWidth
                    loading={sendingLink}
                    onClick={handleSendFirebaseLink}
                  >
                    {sendingLink ? 'Bağlantı gönderiliyor...' : 'Firebase Doğrulama Bağlantısı Gönder'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    fullWidth
                    loading={checkingLink}
                    leftIcon={RefreshCw}
                    onClick={handleCheckFirebaseLink}
                  >
                    {checkingLink ? 'Kontrol ediliyor...' : 'Bağlantıya Tıkladım, Kontrol Et'}
                  </Button>
                </div>
              )}
            </div>
          </Card>
        </motion.div>
      </main>

      <div className="h-6" aria-hidden="true" />
    </div>
  );
}
