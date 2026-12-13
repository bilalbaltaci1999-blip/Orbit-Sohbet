import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  BookOpen,
  ChevronRight,
  Compass,
  Gamepad2,
  GraduationCap,
  Heart,
  Link2,
  MapPin,
  Palette,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Button,
  Checkbox,
  Divider,
  Icon,
  IconButton,
  Input,
  ScrollArea,
} from '../../design-system';
import {
  createOrbitServerWithTemplate,
  fetchInvitePreview,
  joinServerViaInvite,
} from '../../lib/orbitFirestore';
import type {
  OrbitServerTemplateId,
  ServerInviteItem,
  UserPublicProfile,
} from '../../lib/orbitTypes';
import {
  extractInviteCodeFromInput,
  isInviteUsable,
  validateServerName,
} from '../../lib/orbitValidation';
import { OrbitAvatar } from '../OrbitBrand';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

type ModalStep = 'select' | 'customize' | 'join' | 'student_hub' | 'invite_preview';

const TEMPLATES: Array<{
  id: OrbitServerTemplateId;
  label: string;
  subtitle: string;
  icon: typeof Gamepad2;
  toneClass: string;
  tint: string;
}> = [
  {
    id: 'gaming',
    label: 'Oyun',
    subtitle: 'Takım lobisi, duyurular ve ses odaları',
    icon: Gamepad2,
    toneClass: 'text-[var(--orb-accent-text)]',
    tint: 'bg-[var(--orb-accent-soft)]',
  },
  {
    id: 'school',
    label: 'Okul Kulübü',
    subtitle: 'Etkinlik duyuruları ve kulüp buluşmaları',
    icon: BookOpen,
    toneClass: 'text-[var(--orb-info-text)]',
    tint: 'bg-[var(--orb-info-soft)]',
  },
  {
    id: 'study',
    label: 'Çalışma Grubu',
    subtitle: 'Soru-cevap ve odak ses kanalları',
    icon: GraduationCap,
    toneClass: 'text-[var(--orb-success-text)]',
    tint: 'bg-[var(--orb-success-soft)]',
  },
  {
    id: 'friends',
    label: 'Arkadaşlar',
    subtitle: 'Günlük sohbet ve ortak oyun odası',
    icon: Heart,
    toneClass: 'text-[var(--orb-danger-text)]',
    tint: 'bg-[var(--orb-danger-soft)]',
  },
  {
    id: 'creators',
    label: 'Sanatçılar ve Zanaatkârlar',
    subtitle: 'Eser vitrini ve stüdyo geri bildirimi',
    icon: Palette,
    toneClass: 'text-[var(--orb-warning-text)]',
    tint: 'bg-[var(--orb-warning-soft)]',
  },
  {
    id: 'community',
    label: 'Yerel Topluluk',
    subtitle: 'Şehir, mahalle ve etkinlik koordinasyonu',
    icon: MapPin,
    toneClass: 'text-[var(--orb-success-text)]',
    tint: 'bg-[var(--orb-success-soft)]',
  },
];

export function CreateJoinServerModal({
  open,
  profile,
  initialStep = 'select',
  onClose,
  onServerEntered,
  onServerCreated,
}: {
  open: boolean;
  profile: UserPublicProfile;
  initialStep?: ModalStep;
  onClose: () => void;
  onServerEntered: (serverId: string) => void;
  onServerCreated?: (serverId: string) => void;
}) {
  const [step, setStep] = useState<ModalStep>(initialStep);
  const [template, setTemplate] = useState<OrbitServerTemplateId>('custom');
  const [serverName, setServerName] = useState(`${profile.displayName} Sunucusu`);
  const [isDiscoverable, setIsDiscoverable] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [campusEmail, setCampusEmail] = useState('');
  const [previewInvite, setPreviewInvite] = useState<ServerInviteItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wasOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;
    setStep(initialStep);
    setTemplate('custom');
    setServerName(`${profile.displayName} Sunucusu`.trim().slice(0, 48));
    setIsDiscoverable(false);
    setInviteInput('');
    setPreviewInvite(null);
    setBusy(false);
    setError(null);
  }, [open, initialStep, profile.displayName]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open) return null;

  const resetAndClose = () => {
    setError(null);
    setBusy(false);
    setStep(initialStep);
    onClose();
  };

  const handleSelectTemplate = (tpl: OrbitServerTemplateId, defaultLabel?: string) => {
    setTemplate(tpl);
    const rawName =
      tpl === 'custom'
        ? `${profile.displayName} Sunucusu`
        : `${profile.displayName} · ${defaultLabel || 'Topluluk'}`;
    setServerName(rawName.trim().slice(0, 48));
    setError(null);
    setStep('customize');
  };

  const handleCreateServer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    const cleanName = serverName.trim().slice(0, 48);
    const err = validateServerName(cleanName);
    if (err) {
      setError(err);
      return;
    }
    setBusy(true);
    try {
      const serverId = await createOrbitServerWithTemplate({
        profile,
        name: cleanName,
        template,
        isDiscoverable,
      });
      onServerCreated?.(serverId);
      onServerEntered(serverId);
      resetAndClose();
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Sunucu oluşturulamadı. Lütfen tekrar deneyin.'
      );
      setBusy(false);
    }
  };

  const handleLookupInvite = async (e?: React.FormEvent, overrideCode?: string) => {
    if (e) e.preventDefault();
    setError(null);
    const code = extractInviteCodeFromInput(overrideCode ?? inviteInput);
    if (!code) {
      setError('Lütfen geçerli bir davet bağlantısı veya kodu girin.');
      return;
    }
    setBusy(true);
    try {
      const found = await fetchInvitePreview(code);
      if (!found) {
        setError(`"${code}" kodlu aktif bir sunucu daveti bulunamadı. Örn: TESTSQUAD veya ORBITRESMI.`);
        setBusy(false);
        return;
      }
      setPreviewInvite(found);
      setStep('invite_preview');
    } catch {
      setError('Davet bilgisi alınırken hata oluştu.');
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptInvite = async () => {
    if (!previewInvite) return;
    setBusy(true);
    setError(null);
    try {
      await joinServerViaInvite(profile, previewInvite);
      onServerEntered(previewInvite.serverId);
      resetAndClose();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Sunucuya katılırken bir sorun oluştu.');
      setBusy(false);
    }
  };

  const handleJoinStudentHub = async (hubName: string) => {
    if (busy) return;
    const cleanHubName = (hubName.trim().slice(0, 48) || 'Orbit Öğrenci Merkezi');
    const nameErr = validateServerName(cleanHubName);
    if (nameErr) {
      setError(nameErr);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const serverId = await createOrbitServerWithTemplate({
        profile,
        name: cleanHubName,
        template: 'school',
        isDiscoverable: true,
      });
      onServerCreated?.(serverId);
      onServerEntered(serverId);
      resetAndClose();
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Öğrenci Merkezi oluşturulamadı.'
      );
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[var(--orb-z-modal)] bg-[var(--orb-backdrop)] backdrop-blur-xs flex items-center justify-center p-4"
        onClick={resetAndClose}
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Sunucu oluştur veya katıl"
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 8 }}
          transition={{ duration: 0.18, ease: EASE_OUT }}
          onClick={(e) => e.stopPropagation()}
          className="orbit-panel w-full max-w-[440px] rounded-[var(--orb-radius-xl)] overflow-hidden shadow-[var(--orb-shadow-4)]"
        >
          {/* Top bar */}
          {step !== 'invite_preview' && (
            <div className="px-4 pt-4 pb-1 flex items-center justify-between">
              {step !== 'select' ? (
                <IconButton
                  icon={ArrowLeft}
                  label="Geri"
                  size="sm"
                  onClick={() => {
                    setError(null);
                    setStep(step === 'student_hub' ? 'join' : 'select');
                  }}
                />
              ) : (
                <span className="w-9" />
              )}
              <IconButton icon={X} label="Kapat" size="sm" onClick={resetAndClose} />
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mx-5 mb-3 rounded-[var(--orb-radius-md)] border border-[var(--orb-danger)] bg-[var(--orb-danger-soft)] p-3 text-xs text-[var(--orb-danger-text)] flex items-start gap-2"
            >
              <Icon icon={AlertCircle} size="sm" tone="danger" className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {step === 'select' && (
            <ScrollArea maxHeight="82vh" className="px-5 pb-5 space-y-4">
              <div className="text-center space-y-1">
                <h2 className="text-xl font-bold text-[var(--orb-text-primary)]">
                  Sunucunu Oluştur
                </h2>
                <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                  Sunucun, arkadaşlarınla takıldığınız yerdir. Kendi sunucunu oluştur ve konuşmaya başla.
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleSelectTemplate('custom')}
                className="w-full px-3.5 py-3 rounded-[var(--orb-radius-lg)] orbit-surface hover:bg-[var(--orb-bg-hover)] flex items-center gap-3 transition-colors cursor-pointer"
              >
                <div className="w-10 h-10 rounded-[var(--orb-radius-lg)] bg-[var(--orb-success-soft)] flex items-center justify-center shrink-0">
                  <Icon icon={Sparkles} size="md" tone="success" />
                </div>
                <span className="text-sm font-semibold text-[var(--orb-text-primary)] flex-1 text-left">
                  Kendim Oluşturayım
                </span>
                <Icon icon={ChevronRight} size="sm" tone="muted" className="shrink-0" />
              </button>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[var(--orb-text-muted)] px-1">
                  Bir şablon kullanarak başla
                </p>
                <div className="orbit-surface rounded-[var(--orb-radius-lg)] divide-y divide-[var(--orb-divider)] overflow-hidden">
                  {TEMPLATES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectTemplate(item.id, item.label)}
                      className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-[var(--orb-bg-hover)] transition-colors cursor-pointer text-left"
                    >
                      <div
                        className={`w-9 h-9 rounded-[var(--orb-radius-md)] flex items-center justify-center shrink-0 ${item.tint} ${item.toneClass}`}
                      >
                        <Icon icon={item.icon} size="md" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
                          {item.label}
                        </p>
                        <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                          {item.subtitle}
                        </p>
                      </div>
                      <Icon icon={ChevronRight} size="sm" tone="muted" className="shrink-0" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 space-y-2 text-center border-t border-[var(--orb-divider)]">
                <p className="text-sm font-bold text-[var(--orb-text-primary)]">
                  Zaten davetin var mı?
                </p>
                <Button
                  variant="primary"
                  fullWidth
                  onClick={() => {
                    setError(null);
                    setStep('join');
                  }}
                >
                  Bir Sunucuya Katıl
                </Button>
              </div>
            </ScrollArea>
          )}

          {step === 'customize' && (
            <form onSubmit={handleCreateServer} className="px-5 pb-5 space-y-4">
              <div className="text-center space-y-1">
                <h2 className="text-xl font-bold text-[var(--orb-text-primary)]">
                  Sunucunu Özelleştir
                </h2>
                <p className="text-xs text-[var(--orb-text-muted)]">
                  Yeni sunucuna bir isim ver. İstediğin zaman ayarlarından değiştirebilirsin.
                </p>
              </div>

              <Input
                id="srv-name"
                label="Sunucu Adı"
                maxLength={48}
                value={serverName}
                onChange={(e) => setServerName(e.target.value)}
              />

              <div className="p-3 rounded-[var(--orb-radius-md)] orbit-surface">
                <Checkbox
                  label="Keşfet Vitrininde Göster"
                  description="Diğer Orbit üyeleri topluluğunu bulabilir."
                  checked={isDiscoverable}
                  onCheckedChange={setIsDiscoverable}
                />
              </div>

              <Button type="submit" variant="primary" fullWidth loading={busy}>
                {busy ? 'Oluşturuluyor...' : 'Sunucuyu Oluştur'}
              </Button>
            </form>
          )}

          {step === 'join' && (
            <form onSubmit={(e) => void handleLookupInvite(e)} className="px-5 pb-5 space-y-4">
              <div className="text-center space-y-1">
                <h2 className="text-xl font-bold text-[var(--orb-text-primary)]">
                  Var olan bir sunucuya katıl
                </h2>
                <p className="text-xs text-[var(--orb-text-muted)]">
                  Var olan bir sunucuya katılmak için aşağıya bir davet bağlantısı veya kodu gir.
                </p>
              </div>

              <div className="space-y-1.5">
                <Input
                  id="join-invite-input"
                  label="Davet Bağlantısı"
                  leftIcon={Link2}
                  value={inviteInput}
                  onChange={(e) => setInviteInput(e.target.value)}
                  placeholder="https://orbitsohbet.com/davet/TESTSQUAD"
                />
                <p className="text-[11px] text-[var(--orb-text-muted)] leading-relaxed">
                  Örnek kodlar:{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setInviteInput('TESTSQUAD');
                      void handleLookupInvite(undefined, 'TESTSQUAD');
                    }}
                    className="text-[var(--orb-accent-text)] hover:underline font-mono cursor-pointer"
                  >
                    TESTSQUAD
                  </button>
                  {', '}
                  <button
                    type="button"
                    onClick={() => {
                      setInviteInput('ORBITRESMI');
                      void handleLookupInvite(undefined, 'ORBITRESMI');
                    }}
                    className="text-[var(--orb-accent-text)] hover:underline font-mono cursor-pointer"
                  >
                    ORBITRESMI
                  </button>
                </p>
              </div>

              <Button type="submit" variant="primary" fullWidth loading={busy}>
                {busy ? 'Kontrol Ediliyor...' : 'Davet Bağlantısıyla Katıl'}
              </Button>

              <Divider label="ya da" />

              <Button variant="secondary" fullWidth onClick={() => setStep('student_hub')}>
                Bir Öğrenci Merkezi&apos;ne katıl
              </Button>
            </form>
          )}

          {step === 'student_hub' && (
            <div className="px-5 pb-5 space-y-4">
              <div className="text-center space-y-1">
                <div className="w-12 h-12 rounded-[var(--orb-radius-xl)] bg-[var(--orb-info-soft)] flex items-center justify-center mx-auto">
                  <Icon icon={Compass} size="lg" tone="info" />
                </div>
                <h2 className="text-lg font-bold text-[var(--orb-text-primary)]">
                  Öğrenci Merkezi
                </h2>
                <p className="text-xs text-[var(--orb-text-muted)]">
                  Okul veya üniversite çalışma kulübü alanı başlat ya da mevcut merkeze bağlan.
                </p>
              </div>

              <Input
                id="campus-mail"
                label="Kampüs veya Kulüp Adı"
                maxLength={48}
                value={campusEmail}
                onChange={(e) => setCampusEmail(e.target.value)}
                placeholder="Örn. Bilgisayar Mühendisliği Kulübü"
              />

              <Button
                variant="primary"
                fullWidth
                loading={busy}
                onClick={() =>
                  void handleJoinStudentHub(campusEmail.trim().slice(0, 48) || 'Orbit Öğrenci Merkezi')
                }
              >
                {busy ? 'Bağlanılıyor...' : 'Öğrenci Merkezini Aç'}
              </Button>
            </div>
          )}

          {step === 'invite_preview' && previewInvite && (() => {
            const inviteCheck = isInviteUsable(previewInvite);
            return (
              <div className="relative overflow-hidden">
                <div className={`h-24 bg-gradient-to-br ${previewInvite.iconColor} relative overflow-hidden`}>
                  {previewInvite.bannerUrl && (
                    <img
                      src={previewInvite.bannerUrl}
                      alt={`${previewInvite.serverName} afişi`}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/15" />
                  <div className="absolute top-3 right-3">
                    <IconButton
                      icon={X}
                      label="Kapat"
                      size="sm"
                      tone="secondary"
                      onClick={resetAndClose}
                      className="bg-black/55 hover:bg-black/75 text-white border-white/15 backdrop-blur-xs"
                    />
                  </div>
                </div>

                <div className="px-5 pb-5 -mt-8 relative z-10 text-center space-y-4">
                  <div
                    className={`w-16 h-16 mx-auto rounded-[var(--orb-radius-xl)] bg-gradient-to-br ${previewInvite.iconColor} ring-4 ring-[var(--orb-bg-surface)] shadow-[var(--orb-shadow-3)] flex items-center justify-center text-xl font-bold text-white overflow-hidden`}
                  >
                    {previewInvite.iconUrl ? (
                      <img
                        src={previewInvite.iconUrl}
                        alt={previewInvite.serverName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      previewInvite.serverInitials
                    )}
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs text-[var(--orb-text-muted)]">
                      Şuraya katılmak için davet edildin
                    </p>
                    <h2 className="text-xl font-bold text-[var(--orb-text-primary)] inline-flex items-center justify-center gap-1.5">
                      {previewInvite.verified && (
                        <Icon icon={BadgeCheck} size="md" tone="accent" className="shrink-0" />
                      )}
                      <span>{previewInvite.serverName}</span>
                    </h2>
                    <div className="flex items-center justify-center gap-4 text-xs text-[var(--orb-text-muted)] pt-1 tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[var(--orb-success)]" />
                        {previewInvite.onlineCount.toLocaleString('tr-TR')} Çevrim içi
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Icon icon={Users} size="xs" tone="muted" />
                        {previewInvite.memberCount.toLocaleString('tr-TR')} Üye
                      </span>
                    </div>
                    {(previewInvite.maxUses || previewInvite.expiresAtMs) && (
                      <p className="text-[11px] text-[var(--orb-text-muted)] pt-1 tabular-nums">
                        {previewInvite.maxUses
                          ? `Kullanım: ${previewInvite.usesCount || 0}/${previewInvite.maxUses}`
                          : ''}
                        {previewInvite.maxUses && previewInvite.expiresAtMs ? ' · ' : ''}
                        {previewInvite.expiresAtMs
                          ? `Son geçerlilik: ${new Date(previewInvite.expiresAtMs).toLocaleString('tr-TR')}`
                          : ''}
                      </p>
                    )}
                  </div>

                  {!inviteCheck.usable && (
                    <div
                      role="alert"
                      className="rounded-[var(--orb-radius-md)] border border-[var(--orb-danger)] bg-[var(--orb-danger-soft)] p-2.5 text-xs text-[var(--orb-danger-text)]"
                    >
                      {inviteCheck.reason}
                    </div>
                  )}

                  <div className="space-y-2 pt-1">
                    <Button
                      variant="primary"
                      size="lg"
                      fullWidth
                      loading={busy}
                      disabled={!inviteCheck.usable}
                      onClick={() => void handleAcceptInvite()}
                    >
                      <OrbitAvatar
                        avatarId={profile.avatarId}
                        customUrl={profile.customAvatarUrl}
                        displayName={profile.displayName}
                        size="xs"
                      />
                      <span>{busy ? 'Katılınıyor...' : 'Daveti Kabul Et'}</span>
                    </Button>
                    <Button variant="secondary" fullWidth onClick={resetAndClose}>
                      Hayır, teşekkürler
                    </Button>
                  </div>
                </div>
              </div>
            );
          })()}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
