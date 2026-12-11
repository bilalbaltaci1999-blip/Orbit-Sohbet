import React, { useEffect, useRef, useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  LogOut,
  MailCheck,
  RefreshCw,
  Send,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { Button, Card, Icon } from '../design-system';
import { sendVerificationCodeEmail, verifyEmailCode } from '../lib/orbitSmtp';
import { validateSixDigitVerificationCode } from '../lib/orbitSmtpTemplates';
import { translateFirebaseAuthError } from '../lib/orbitValidation';
import authLoungeBackdropImg from '../assets/images/auth_lounge_backdrop_1796933244319.jpg';
import { OrbitWordmark } from './OrbitBrand';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export function EmailVerificationScreen() {
  const { user, refreshAuthUser, logout, verificationNotice, setVerificationNotice } = useAuth();
  const [code, setCode] = useState('');
  const [otpFocused, setOtpFocused] = useState(false);
  const otpInputRef = useRef<HTMLInputElement | null>(null);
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
              text: 'Aşağıdaki "Doğrulama Bağlantısı Gönder" butonunu kullanarak hesabını doğrulayabilirsin.',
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
        text: 'Doğrulama bağlantısı gönderildi. E-postadaki bağlantıya tıkladıktan sonra kontrol edin.',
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
          text: 'E-posta adresiniz henüz doğrulanmamış görünüyor. Kodu girebilir veya bağlantıya tıkladıktan sonra tekrar deneyebilirsiniz.',
        });
      }
    } catch (err) {
      const translated = translateFirebaseAuthError(err);
      setFeedback({ type: 'error', text: translated.message });
    } finally {
      setCheckingLink(false);
    }
  };

  const digits = Array.from({ length: 6 }, (_, i) => code[i] || '');
  const activeSlot = Math.min(code.length, 5);

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[var(--orb-bg-primary)] text-[var(--orb-text-primary)] flex flex-col items-center justify-center px-4 py-8 sm:p-6">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <img
          src={authLoungeBackdropImg}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center opacity-50 scale-[1.02]"
        />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,color-mix(in_srgb,var(--orb-bg-primary)_68%,transparent)_0%,color-mix(in_srgb,var(--orb-bg-primary)_52%,transparent)_45%,var(--orb-bg-primary)_100%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_75%_65%_at_50%_45%,transparent_15%,color-mix(in_srgb,var(--orb-bg-primary)_86%,transparent)_82%)]" />
        <div className="absolute inset-x-0 top-0 h-[360px] bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,var(--orb-accent-soft)_0%,transparent_75%)] opacity-60" />
      </div>

      <main className="relative z-10 w-full max-w-[456px] mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: EASE_OUT }}
        >
          <Card
            elevation={3}
            padding="lg"
            surface="surface"
            className="p-5 sm:p-8 space-y-5 bg-[var(--orb-bg-surface)]/92 backdrop-blur-xl border border-[var(--orb-border-subtle)] shadow-[var(--orb-shadow-4)]"
          >
            <div className="flex items-center justify-between gap-3 pb-1">
              <OrbitWordmark />
              <Button
                variant="ghost"
                size="sm"
                leftIcon={LogOut}
                onClick={() => void logout()}
                className="whitespace-nowrap shrink-0"
              >
                Çıkış Yap
              </Button>
            </div>
            <div className="space-y-1.5 text-center">
              <div className="w-11 h-11 mx-auto mb-2 rounded-[var(--orb-radius-lg)] bg-[var(--orb-accent-soft)] border border-[var(--orb-border-subtle)] flex items-center justify-center">
                <Icon icon={MailCheck} size="md" tone="accent" />
              </div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--orb-text-primary)] text-balance">
                E-postanı doğrula
              </h1>
              <p className="text-xs sm:text-sm text-[var(--orb-text-muted)] leading-relaxed">
                <span className="font-semibold text-[var(--orb-text-primary)] break-all">
                  {user?.email}
                </span>{' '}
                adresine gönderilen 6 haneli kodu gir.
              </p>
            </div>

            <AnimatePresence>
              {feedback && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: EASE_OUT }}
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

            <form onSubmit={handleVerifyCode} className="space-y-4" noValidate>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="email-otp-code"
                    className="block text-xs font-semibold text-[var(--orb-text-muted)]"
                  >
                    6 Haneli Doğrulama Kodu
                  </label>
                  <span className="font-mono text-xs text-[var(--orb-text-muted)] tabular-nums">
                    {code.length}/6
                  </span>
                </div>

                <div
                  onClick={() => otpInputRef.current?.focus()}
                  className="relative cursor-text select-none"
                >
                  <input
                    ref={otpInputRef}
                    id="email-otp-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    aria-label="6 Haneli Doğrulama Kodu"
                    value={code}
                    onFocus={() => setOtpFocused(true)}
                    onBlur={() => setOtpFocused(false)}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-text z-10"
                  />

                  <div className="grid grid-cols-7 items-center gap-1.5 sm:gap-2">
                    {digits.slice(0, 3).map((digit, idx) => {
                      const isCurrent = otpFocused && activeSlot === idx;
                      return (
                        <div
                          key={idx}
                          className={`h-12 sm:h-14 rounded-[var(--orb-radius-lg)] border flex items-center justify-center font-mono text-lg sm:text-xl font-bold tabular-nums transition-all ${
                            isCurrent
                              ? 'border-[var(--orb-focus-ring)] bg-[var(--orb-bg-elevated)] ring-2 ring-[var(--orb-accent-soft)] text-[var(--orb-text-primary)]'
                              : digit
                                ? 'border-[var(--orb-accent)]/60 bg-[var(--orb-bg-dock)] text-[var(--orb-text-primary)]'
                                : 'border-[var(--orb-border-strong)] bg-[var(--orb-bg-input)] text-[var(--orb-text-subtle)]'
                          }`}
                        >
                          {digit || (isCurrent ? '|' : '·')}
                        </div>
                      );
                    })}

                    <div
                      aria-hidden="true"
                      className="flex items-center justify-center text-[var(--orb-text-subtle)] font-mono text-base font-bold"
                    >
                      —
                    </div>

                    {digits.slice(3, 6).map((digit, offset) => {
                      const idx = offset + 3;
                      const isCurrent = otpFocused && activeSlot === idx;
                      return (
                        <div
                          key={idx}
                          className={`h-12 sm:h-14 rounded-[var(--orb-radius-lg)] border flex items-center justify-center font-mono text-lg sm:text-xl font-bold tabular-nums transition-all ${
                            isCurrent
                              ? 'border-[var(--orb-focus-ring)] bg-[var(--orb-bg-elevated)] ring-2 ring-[var(--orb-accent-soft)] text-[var(--orb-text-primary)]'
                              : digit
                                ? 'border-[var(--orb-accent)]/60 bg-[var(--orb-bg-dock)] text-[var(--orb-text-primary)]'
                                : 'border-[var(--orb-border-strong)] bg-[var(--orb-bg-input)] text-[var(--orb-text-subtle)]'
                          }`}
                        >
                          {digit || (isCurrent ? '|' : '·')}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  fullWidth
                  leftIcon={code.trim().length === 6 ? Check : undefined}
                  loading={verifying}
                  disabled={verifying || code.trim().length !== 6}
                >
                  {verifying ? 'Doğrulanıyor...' : 'Doğrula ve Giriş Yap'}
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
                      : 'Yeni Kod Gönder'}
                </Button>
              </div>
            </form>

            <div className="pt-2 border-t border-[var(--orb-divider)] space-y-2">
              <button
                type="button"
                onClick={() => setShowLinkFallback((v) => !v)}
                className="w-full min-h-[44px] py-1.5 flex items-center justify-between gap-2 text-left text-xs font-medium text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
              >
                <span>Doğrulama bağlantısı ile onayla</span>
                <Icon
                  icon={showLinkFallback ? ChevronUp : ChevronDown}
                  size="xs"
                  className="shrink-0"
                />
              </button>

              {showLinkFallback && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    fullWidth
                    loading={sendingLink}
                    onClick={handleSendFirebaseLink}
                  >
                    {sendingLink ? 'Gönderiliyor...' : 'Bağlantı Gönder'}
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
                    {checkingLink ? 'Kontrol ediliyor...' : 'Bağlantıyı Kontrol Et'}
                  </Button>
                </div>
              )}
            </div>
          </Card>
        </motion.div>
      </main>
    </div>
  );
}
