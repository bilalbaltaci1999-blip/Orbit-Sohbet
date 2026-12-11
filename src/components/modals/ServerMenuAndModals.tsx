import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Bell,
  BellOff,
  CalendarPlus,
  Camera,
  Check,
  CheckCheck,
  Clock,
  Copy,
  Edit3,
  FolderPlus,
  Hash,
  Image as ImageIcon,
  Link2,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  MessagesSquare,
  Pin,
  Plug,
  Plus,
  Rocket,
  ScrollText,
  Search,
  Send,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smile,
  Sparkles,
  Star,
  Trash2,
  Upload,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Icon,
  IconButton,
  Input,
  Modal,
  RadioGroup,
  ScrollArea,
  Select,
  Slider,
  Switch,
  Tabs,
  Textarea,
} from '../../design-system';
import { auth } from '../../lib/firebase';
import {
  compressAvatarFileToDataUrl,
  compressBannerFileToDataUrl,
  compressImageFileToDataUrl,
} from '../../lib/orbitMediaUtils';
import {
  fetchSmtpStatus,
  sendSmtpServerInvite,
  type SmtpStatusResponse,
} from '../../lib/orbitSmtp';
import {
  boostServerWithOrbs,
  createServerCategory,
  createServerChannel,
  createServerEmoji,
  createServerEvent,
  createServerInviteWithOptions,
  deleteServerChannel,
  deleteServerEmoji,
  duplicateServerChannel,
  leaveOrbitServer,
  revokeServerInvite,
  updateChannelPermissionOverrides,
  updateJoinedServerPrefs,
  updateOrbitServerSettings,
  updateServerCategorySettings,
  updateServerChannelSettings,
  updateServerEmoji,
  updateServerMemberProfile,
} from '../../lib/orbitFirestore';
import {
  ORBIT_AVATAR_ASSETS,
  ORBIT_AVATAR_DECORATION_PRESETS,
  ORBIT_BANNER_PRESETS,
  ORBIT_DISPLAY_NAME_STYLES,
  ORBIT_NAMEPLATE_PRESETS,
  SERVER_ICON_PRESETS,
  type ChannelMessageItem,
  type ChannelPermissionOverride,
  type JoinedServerRef,
  type OrbitAvatarId,
  type OrbitChannelType,
  type OrbitPermissionKey,
  type OrbitServer,
  type ServerCategoryItem,
  type ServerChannelItem,
  type ServerEmojiItem,
  type ServerInviteItem,
  type ServerMemberItem,
  type ServerRoleItem,
  type UserPublicProfile,
} from '../../lib/orbitTypes';
import {
  isInviteUsable,
  normalizeChannelNameInput,
  normalizeEmojiNameInput,
  ORBIT_LIMITS,
  validateChannelName,
  validateCustomEmojiImage,
  validateEmail,
  validateEmojiName,
  validateNickname,
  validateServerName,
} from '../../lib/orbitValidation';
import { OrbitAvatar, OrbitDisplayName, OrbitNameplateBackdrop } from '../OrbitBrand';

async function prepareCustomEmojiDataUrl(file: File): Promise<string> {
  const compressed = await compressImageFileToDataUrl(file);
  if (compressed.dataUrl.length <= 155000) {
    return compressed.dataUrl;
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Emoji görseli küçültülemedi.'));
        return;
      }
      const scale = Math.min(128 / img.naturalWidth, 128 / img.naturalHeight);
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      ctx.drawImage(img, Math.floor((128 - w) / 2), Math.floor((128 - h) / 2), w, h);
      const webp = canvas.toDataURL('image/webp', 0.8);
      resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Emoji görseli okunamadı.'));
    img.src = compressed.dataUrl;
  });
}

export function ServerMenuSheet({
  open,
  server,
  membership,
  profile,
  serverEmojis = [],
  canManageRoles = false,
  canManageChannels = false,
  developerMode = false,
  onToast,
  onClose,
  onMarkAllRead,
  onOpenBrowseChannels,
  onOpenServerSettings,
  onOpenRoleManager,
  onOpenCreateChannel,
  onOpenCreateCategory,
  onOpenCreateEvent,
  onOpenBoost,
  onOpenServerProfileEdit,
  onOpenSafetyReport,
  onLeftServer,
}: {
  open: boolean;
  server: OrbitServer;
  membership: JoinedServerRef;
  profile: UserPublicProfile;
  serverEmojis?: ServerEmojiItem[];
  canManageRoles?: boolean;
  canManageChannels?: boolean;
  developerMode?: boolean;
  onToast?: (msg: string) => void;
  onClose: () => void;
  onMarkAllRead: () => void;
  onOpenBrowseChannels: () => void;
  onOpenServerSettings: () => void;
  onOpenRoleManager?: () => void;
  onOpenCreateChannel: () => void;
  onOpenCreateCategory: () => void;
  onOpenCreateEvent: () => void;
  onOpenBoost?: () => void;
  onOpenServerProfileEdit: () => void;
  onOpenSafetyReport: () => void;
  onLeftServer?: () => void;
}) {
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!open) {
      setLeaveConfirmOpen(false);
      setLeaving(false);
    }
  }, [open]);

  if (!open) return null;

  const isOwner = server.ownerUid === profile.uid;
  const previewEmojis = serverEmojis.slice(0, 19);
  const remainingEmojisCount = Math.max(0, serverEmojis.length - previewEmojis.length);

  const updatePref = (patch: Partial<JoinedServerRef>) => {
    void updateJoinedServerPrefs(profile.uid, server.id, {
      muted: patch.muted,
      showAllChannels: patch.showAllChannels,
      hideMutedChannels: patch.hideMutedChannels,
      allowDms: patch.allowDms,
      allowMessageRequests: patch.allowMessageRequests,
    });
  };

  const handleCopyInvite = () => {
    const link = `https://orbit.chat/davet/${server.inviteCode}`;
    void navigator.clipboard?.writeText(link);
    setCopiedInvite(true);
    window.setTimeout(() => setCopiedInvite(false), 1800);
  };

  const handleConfirmLeave = async () => {
    if (isOwner || leaving) return;
    setLeaving(true);
    try {
      await leaveOrbitServer(profile.uid, server.id);
      onLeftServer?.();
      onToast?.(`${server.name} sunucusundan ayrıldın.`);
      setLeaveConfirmOpen(false);
      onClose();
    } catch {
      onToast?.('Sunucudan ayrılırken bir hata oluştu.');
      setLeaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      bodyClassName="p-4 overflow-y-auto orbit-scroll flex-1 min-h-0 space-y-3.5"
    >
      <div
        className="w-10 h-1 rounded-full bg-[var(--orb-border-strong)] mx-auto sm:hidden"
        aria-hidden="true"
      />

      {/* Server Cover Banner (when set) */}
      {(server.bannerUrl || server.bannerStyle) && (
        <div
          className={`relative -mx-4 -mt-4 h-20 bg-gradient-to-br ${
            ORBIT_BANNER_PRESETS.find((b) => b.id === server.bannerStyle)?.grad || server.iconColor
          } overflow-hidden`}
        >
          {server.bannerUrl && (
            <img
              src={server.bannerUrl}
              alt={`${server.name} sunucu afişi`}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
        </div>
      )}

      {/* Header */}
      <div className={`flex items-start justify-between gap-3 ${server.bannerUrl || server.bannerStyle ? '-mt-7 relative z-10' : ''}`}>
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-12 h-12 rounded-[var(--orb-radius-xl)] bg-gradient-to-br ${server.iconColor} flex items-center justify-center text-sm font-bold text-[var(--orb-text-on-accent)] shrink-0 shadow-[var(--orb-shadow-2)] overflow-hidden ring-2 ring-[var(--orb-bg-surface)]`}
          >
            {server.iconUrl ? (
              <img
                src={server.iconUrl}
                alt={server.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              server.initials
            )}
          </div>
          <div className="min-w-0 space-y-1 pt-1">
            <h2 className="text-base font-bold text-[var(--orb-text-primary)] truncate inline-flex items-center gap-1.5 max-w-full">
              {server.isVerified && (
                <Icon icon={BadgeCheck} size="sm" tone="accent" className="shrink-0" />
              )}
              <span className="truncate">{server.name}</span>
            </h2>
            <div className="flex items-center gap-2 flex-wrap text-xs text-[var(--orb-text-muted)] tabular-nums">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] text-[11px] font-medium text-[var(--orb-text-primary)]">
                <Icon icon={Shield} size="xs" tone="accent" />
                <span>
                  {server.isDiscoverable || server.template === 'community'
                    ? 'Topluluk Sunucusu'
                    : `Sv.${server.boostLevel} Sunucu`}
                </span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[var(--orb-success)]" />
                <span>{server.onlineCount} Online</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[var(--orb-text-subtle)]" />
                <span>{server.memberCount} Üye</span>
              </span>
            </div>
          </div>
        </div>
        <IconButton icon={X} label="Menüyü kapat" size="sm" onClick={onClose} />
      </div>

      {/* Quick Action Buttons */}
      <div className="grid grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() => {
            onClose();
            if (onOpenBoost) {
              onOpenBoost();
            } else {
              onOpenCreateEvent();
            }
          }}
          className="min-h-[44px] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-lg)] py-2.5 px-1 flex flex-col items-center gap-1 hover:bg-[var(--orb-bg-hover)] cursor-pointer transition-colors"
        >
          <Icon icon={Rocket} size="md" tone="accent" />
          <span className="text-[11px] font-medium text-[var(--orb-text-primary)]">Takviye</span>
        </button>
        <button
          type="button"
          onClick={handleCopyInvite}
          className="min-h-[44px] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-lg)] py-2.5 px-1 flex flex-col items-center gap-1 hover:bg-[var(--orb-bg-hover)] cursor-pointer transition-colors"
        >
          <Icon
            icon={copiedInvite ? Check : UserPlus}
            size="md"
            tone={copiedInvite ? 'success' : 'accent'}
          />
          <span className="text-[11px] font-medium text-[var(--orb-text-primary)]">
            {copiedInvite ? 'Kopyalandı' : 'Davet Et'}
          </span>
        </button>
        <button
          type="button"
          onClick={() => updatePref({ muted: !membership.muted })}
          className="min-h-[44px] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-lg)] py-2.5 px-1 flex flex-col items-center gap-1 hover:bg-[var(--orb-bg-hover)] cursor-pointer transition-colors"
        >
          <Icon
            icon={membership.muted ? BellOff : Bell}
            size="md"
            tone={membership.muted ? 'warning' : 'primary'}
          />
          <span className="text-[11px] font-medium text-[var(--orb-text-primary)]">
            {membership.muted ? 'Sessizde' : 'Bildirimler'}
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenServerSettings();
          }}
          className="min-h-[44px] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-lg)] py-2.5 px-1 flex flex-col items-center gap-1 hover:bg-[var(--orb-bg-hover)] cursor-pointer transition-colors"
        >
          <Icon icon={Settings} size="md" tone="primary" />
          <span className="text-[11px] font-medium text-[var(--orb-text-primary)]">Ayarlar</span>
        </button>
      </div>

      <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] divide-y divide-[var(--orb-divider)] overflow-hidden">
        <button
          type="button"
          onClick={() => {
            onMarkAllRead();
            onClose();
          }}
          className="min-h-[44px] w-full px-4 py-2.5 text-left text-sm font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] flex items-center gap-3 cursor-pointer transition-colors"
        >
          <span className="w-5 h-5 flex items-center justify-center shrink-0">
            <Icon icon={CheckCheck} size="md" tone="success" />
          </span>
          <span className="truncate">Okunmuş Olarak İşaretle</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenBrowseChannels();
          }}
          className="min-h-[44px] w-full px-4 py-2.5 text-left text-sm font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] flex items-center gap-3 cursor-pointer transition-colors"
        >
          <span className="w-5 h-5 flex items-center justify-center shrink-0">
            <Icon icon={Search} size="md" tone="muted" />
          </span>
          <span className="truncate">Kanallara Göz At</span>
        </button>
      </div>

      <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] divide-y divide-[var(--orb-divider)] overflow-hidden">
        {onOpenRoleManager && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenRoleManager();
            }}
            className="min-h-[44px] w-full px-4 py-2.5 text-left text-sm font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] flex items-center gap-3 cursor-pointer transition-colors"
          >
            <span className="w-5 h-5 flex items-center justify-center shrink-0">
              <Icon icon={Shield} size="md" tone="accent" />
            </span>
            <span className="truncate">
              {canManageRoles ? 'Roller & İzinleri Yönet' : 'Sunucu Rollerini Gör'}
            </span>
          </button>
        )}
        {canManageChannels && (
          <>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCreateChannel();
              }}
              className="min-h-[44px] w-full px-4 py-2.5 text-left text-sm font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] flex items-center gap-3 cursor-pointer transition-colors"
            >
              <span className="w-5 h-5 flex items-center justify-center shrink-0">
                <Icon icon={Plus} size="md" tone="muted" />
              </span>
              <span className="truncate">Kanal Oluştur</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCreateCategory();
              }}
              className="min-h-[44px] w-full px-4 py-2.5 text-left text-sm font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] flex items-center gap-3 cursor-pointer transition-colors"
            >
              <span className="w-5 h-5 flex items-center justify-center shrink-0">
                <Icon icon={FolderPlus} size="md" tone="muted" />
              </span>
              <span className="truncate">Kategori Oluştur</span>
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenCreateEvent();
          }}
          className="min-h-[44px] w-full px-4 py-2.5 text-left text-sm font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] flex items-center gap-3 cursor-pointer transition-colors"
        >
          <span className="w-5 h-5 flex items-center justify-center shrink-0">
            <Icon icon={CalendarPlus} size="md" tone="muted" />
          </span>
          <span className="truncate">Etkinlik Oluştur</span>
        </button>
      </div>

      <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] divide-y divide-[var(--orb-divider)] overflow-hidden">
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenServerProfileEdit();
          }}
          className="min-h-[44px] w-full px-4 py-2.5 text-left text-sm font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] flex items-center gap-3 cursor-pointer transition-colors"
        >
          <span className="w-5 h-5 flex items-center justify-center shrink-0">
            <Icon icon={Edit3} size="md" tone="muted" />
          </span>
          <span className="truncate">Sunucu Başına Profilini Düzenle</span>
        </button>
        <Switch
          label="Tüm Kanalları Göster"
          checked={membership.showAllChannels ?? true}
          onChange={(val) => updatePref({ showAllChannels: val })}
        />
        <Switch
          label="Sust. Kanalları Gizle"
          checked={membership.hideMutedChannels ?? false}
          onChange={(val) => updatePref({ hideMutedChannels: val })}
        />
        <Switch
          label="Direkt Mesajlara İzin Ver"
          description="Sunucudaki herkes sana mesaj gönderebilir"
          checked={membership.allowDms ?? true}
          onChange={(val) => updatePref({ allowDms: val })}
        />
        <Switch
          label="Mesaj İsteklerine İzin Ver"
          description="Tanımadığın üyelerden gelen mesajları filtrele"
          checked={membership.allowMessageRequests ?? true}
          onChange={(val) => updatePref({ allowMessageRequests: val })}
        />
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenSafetyReport();
          }}
          className="min-h-[44px] w-full px-4 py-2.5 text-left text-sm font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] flex items-center gap-3 cursor-pointer transition-colors"
        >
          <span className="w-5 h-5 flex items-center justify-center shrink-0">
            <Icon icon={ShieldAlert} size="md" tone="warning" />
          </span>
          <span className="truncate">Sunucuyu Bildir &amp; Güvenlik</span>
        </button>
        {!isOwner && (
          <button
            type="button"
            onClick={() => setLeaveConfirmOpen((v) => !v)}
            className="min-h-[44px] w-full px-4 py-2.5 text-left text-sm font-semibold text-[var(--orb-danger-text)] hover:bg-[var(--orb-danger-soft)] flex items-center gap-3 cursor-pointer transition-colors"
          >
            <span className="w-5 h-5 flex items-center justify-center shrink-0">
              <Icon icon={LogOut} size="md" tone="danger" />
            </span>
            <span className="truncate">Sunucudan Ayrıl</span>
          </button>
        )}
      </div>

      {leaveConfirmOpen && !isOwner && (
        <Card surface="surface" padding="sm" className="border border-[var(--orb-danger)] space-y-2.5">
          <p className="text-xs text-[var(--orb-text-primary)] leading-relaxed">
            <strong>{server.name}</strong> sunucusundan ayrılmak istediğine emin misin? Davet kodu
            olmadan yeniden katılamayabilirsin.
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              fullWidth
              onClick={() => setLeaveConfirmOpen(false)}
            >
              Vazgeç
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              fullWidth
              loading={leaving}
              onClick={() => void handleConfirmLeave()}
            >
              Ayrıl
            </Button>
          </div>
        </Card>
      )}

      {developerMode && (
        <div className="space-y-1.5">
          <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
            Geliştirici modu
          </p>
          <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] divide-y divide-[var(--orb-divider)] overflow-hidden">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(server.id);
                onToast?.(`Sunucu ID kopyalandı: ${server.id}`);
                onClose();
              }}
              className="min-h-[44px] w-full px-4 py-2.5 text-left text-sm font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] flex items-center gap-3 cursor-pointer transition-colors"
            >
              <span className="w-5 h-5 flex items-center justify-center shrink-0">
                <Icon icon={Copy} size="sm" tone="muted" />
              </span>
              <span className="truncate">Sunucu ID&apos;sini Kopyala</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const iconUrl = `https://orbit.chat/sunucu/${server.id}/ikon?preset=${encodeURIComponent(
                  server.iconColor
                )}`;
                void navigator.clipboard?.writeText(iconUrl);
                onToast?.('Sunucu simgesi görseli bağlantısı kopyalandı.');
                onClose();
              }}
              className="min-h-[44px] w-full px-4 py-2.5 text-left text-sm font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] flex items-center gap-3 cursor-pointer transition-colors"
            >
              <span className="w-5 h-5 flex items-center justify-center shrink-0">
                <Icon icon={Link2} size="sm" tone="muted" />
              </span>
              <span className="truncate">Sunucu Simgesi Görseli Bağlantısını Kopyala</span>
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div className="px-1 flex items-center justify-between">
          <span className="text-xs font-semibold text-[var(--orb-text-muted)]">
            Sunucu Emojisi
          </span>
          <span className="text-[11px] font-medium text-[var(--orb-text-subtle)] tabular-nums">
            {serverEmojis.length} emoji
          </span>
        </div>
        <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] p-3">
          {previewEmojis.length === 0 ? (
            <p className="text-xs text-[var(--orb-text-muted)] text-center py-2">
              Bu sunucuda henüz özel emoji eklenmemiş.
            </p>
          ) : (
            <div className="grid grid-cols-9 gap-1.5">
              {previewEmojis.map((em) => (
                <div
                  key={em.id}
                  title={`:${em.name}:`}
                  className="aspect-square rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-surface)] border border-[var(--orb-border-subtle)] flex items-center justify-center p-1"
                >
                  <img
                    src={em.imageUrl}
                    alt={em.name}
                    className="w-5 h-5 object-contain"
                  />
                </div>
              ))}
              {remainingEmojisCount > 0 && (
                <div className="aspect-square rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-elevated)] border border-[var(--orb-border-subtle)] flex items-center justify-center text-[10px] font-bold text-[var(--orb-text-muted)] tabular-nums">
                  +{remainingEmojisCount}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

export function ServerProfileModal({
  open,
  server,
  member,
  profile,
  onClose,
  onToast,
}: {
  open: boolean;
  server: OrbitServer | null;
  member: ServerMemberItem | null;
  profile: UserPublicProfile;
  onClose: () => void;
  onToast: (msg: string) => void;
}) {
  const [nickname, setNickname] = useState('');
  const [displayNameStyle, setDisplayNameStyle] = useState('default');
  const [serverPronouns, setServerPronouns] = useState('');
  const [serverBio, setServerBio] = useState('');
  const [serverAvatarId, setServerAvatarId] = useState<OrbitAvatarId>(profile.avatarId);
  const [serverAvatarUrl, setServerAvatarUrl] = useState('');
  const [serverBannerStyle, setServerBannerStyle] = useState('nebula');
  const [serverBannerUrl, setServerBannerUrl] = useState('');
  const [serverNameplate, setServerNameplate] = useState('none');
  const [avatarDecoration, setAvatarDecoration] = useState('none');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const avatarFileRef = useRef<HTMLInputElement | null>(null);
  const bannerFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setNickname(member?.nickname || '');
    setDisplayNameStyle(member?.displayNameStyle || 'default');
    setServerPronouns(member?.serverPronouns || '');
    setServerBio(member?.serverBio || '');
    setServerAvatarId(member?.serverAvatarId || member?.avatarId || profile.avatarId);
    setServerAvatarUrl(member?.serverAvatarUrl || '');
    setServerBannerStyle(member?.serverBannerStyle || profile.bannerStyle || 'nebula');
    setServerBannerUrl(member?.serverBannerUrl || '');
    setServerNameplate(member?.serverNameplate || 'none');
    setAvatarDecoration(member?.avatarDecoration || profile.avatarDecoration || 'none');
    setError(null);
    setSaving(false);
  }, [open, member, profile.avatarId, profile.bannerStyle, profile.avatarDecoration]);

  if (!open || !server) return null;

  const effectiveStyleId =
    displayNameStyle !== 'default' ? displayNameStyle : profile.displayNameStyle || 'default';

  const bannerGrad =
    ORBIT_BANNER_PRESETS.find((b) => b.id === serverBannerStyle)?.grad ||
    ORBIT_BANNER_PRESETS[0].grad;

  const effectivePreviewBanner = serverBannerUrl || profile.customBannerUrl || '';
  const effectivePreviewAvatar = serverAvatarUrl || profile.customAvatarUrl || '';

  const handleUploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await compressAvatarFileToDataUrl(file);
      setServerAvatarUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sunucu profil fotoğrafı yüklenemedi.');
    }
  };

  const handleUploadBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await compressBannerFileToDataUrl(file);
      setServerBannerUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sunucu profil afişi yüklenemedi.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const nickErr = validateNickname(nickname);
    if (nickErr) {
      setError(nickErr);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await updateServerMemberProfile({
        serverId: server.id,
        uid: profile.uid,
        nickname,
        displayNameStyle,
        serverPronouns,
        serverBio,
        serverAvatarId,
        serverAvatarUrl,
        serverBannerStyle,
        serverBannerUrl,
        serverNameplate,
        avatarDecoration,
      });
      onToast(`${server.name} sunucu profilin güncellendi.`);
      onClose();
    } catch {
      setError('Sunucu profili kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} size="md" title={`${server.name} · Sunucu Profili`}>
      <form onSubmit={handleSave} className="space-y-4">
        <input
          ref={avatarFileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={(e) => void handleUploadAvatar(e)}
          className="hidden"
        />
        <input
          ref={bannerFileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={(e) => void handleUploadBanner(e)}
          className="hidden"
        />

        {error && (
          <div
            role="alert"
            className="rounded-[var(--orb-radius-md)] border border-[var(--orb-danger)] bg-[var(--orb-danger-soft)] p-3 text-xs text-[var(--orb-danger-text)] flex items-center gap-2"
          >
            <Icon icon={AlertCircle} size="sm" tone="danger" />
            <span>{error}</span>
          </div>
        )}

        <div className="rounded-[var(--orb-radius-xl)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] overflow-hidden">
          <div className={`h-20 bg-gradient-to-br ${bannerGrad} relative overflow-hidden`}>
            {effectivePreviewBanner && (
              <img
                src={effectivePreviewBanner}
                alt="Sunucu profil afişi önizleme"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/10" />
          </div>
          <div className="px-4 pb-3.5 -mt-7 relative flex items-end gap-3">
            <div className="p-1 rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-dock)] shrink-0">
              <OrbitAvatar
                avatarId={serverAvatarId}
                customUrl={effectivePreviewAvatar}
                displayName={nickname.trim() || profile.displayName}
                size="lg"
                frame={member?.avatarFrame || profile.avatarFrame}
                decoration={avatarDecoration}
              />
            </div>
            <div className="min-w-0 pb-0.5">
              <p className="text-sm font-bold text-[var(--orb-text-primary)] truncate">
                <OrbitDisplayName
                  name={nickname.trim() || profile.displayName}
                  styleId={effectiveStyleId}
                />
              </p>
              <p className="text-xs text-[var(--orb-text-muted)] truncate">
                @{profile.username}
                {serverPronouns.trim() ? ` · ${serverPronouns.trim()}` : ''}
              </p>
            </div>
          </div>
          {serverNameplate !== 'none' && (
            <div className="mx-3 mb-3 relative rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] overflow-hidden px-3 py-2 flex items-center justify-between">
              <OrbitNameplateBackdrop styleId={serverNameplate} />
              <span className="relative z-10 text-xs font-semibold text-white">
                <OrbitDisplayName
                  name={nickname.trim() || profile.displayName}
                  styleId={effectiveStyleId}
                />
              </span>
              <span className="relative z-10 text-[10px] text-white/75">Sunucu İsim Plakası</span>
            </div>
          )}
        </div>

        {/* Custom Server Photo & Banner Controls */}
        <Card surface="dock" padding="sm" elevation={0} className="space-y-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
            Sunucuya Özel Fotoğraf &amp; Afiş
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                fullWidth
                leftIcon={Camera}
                onClick={() => avatarFileRef.current?.click()}
              >
                {serverAvatarUrl ? 'Fotoğrafı Değiştir' : 'Fotoğraf Yükle'}
              </Button>
              {serverAvatarUrl && (
                <IconButton
                  icon={Trash2}
                  label="Özel sunucu fotoğrafını kaldır"
                  size="sm"
                  tone="danger"
                  onClick={() => setServerAvatarUrl('')}
                />
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                fullWidth
                leftIcon={ImageIcon}
                onClick={() => bannerFileRef.current?.click()}
              >
                {serverBannerUrl ? 'Afişi Değiştir' : 'Afiş Yükle'}
              </Button>
              {serverBannerUrl && (
                <IconButton
                  icon={Trash2}
                  label="Özel sunucu afişini kaldır"
                  size="sm"
                  tone="danger"
                  onClick={() => setServerBannerUrl('')}
                />
              )}
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            id="srv-prof-nick"
            label="SUNUCU TAKMA ADI"
            maxLength={32}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder={profile.displayName}
          />
          <Input
            id="srv-prof-pronouns"
            label="ZAMİRLER"
            maxLength={24}
            value={serverPronouns}
            onChange={(e) => setServerPronouns(e.target.value)}
            placeholder="ör. o / they"
          />
        </div>

        <Textarea
          id="srv-prof-bio"
          label="SUNUCUYA ÖZEL HAKKIMDA"
          rows={3}
          maxLength={160}
          value={serverBio}
          onChange={(e) => setServerBio(e.target.value)}
          placeholder="Bu sunucudaki rolünü veya kısa tanıtımını yaz..."
        />

        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
            Varsayılan Avatar Seçimi
          </p>
          <div className="grid grid-cols-4 gap-2">
            {(
              [
                { id: 'eclipse' as const, label: ORBIT_AVATAR_ASSETS.eclipse.label },
                { id: 'horizon' as const, label: ORBIT_AVATAR_ASSETS.horizon.label },
                { id: 'acoustics' as const, label: ORBIT_AVATAR_ASSETS.acoustics.label },
                { id: 'monogram' as const, label: 'Monogram' },
              ]
            ).map((opt) => {
              const selected = serverAvatarId === opt.id && !serverAvatarUrl;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setServerAvatarId(opt.id);
                    setServerAvatarUrl('');
                  }}
                  className={`p-2 rounded-[var(--orb-radius-lg)] border flex flex-col items-center gap-1.5 cursor-pointer transition-colors ${
                    selected
                      ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                      : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] hover:bg-[var(--orb-bg-hover)]'
                  }`}
                >
                  <OrbitAvatar
                    avatarId={opt.id}
                    displayName={nickname.trim() || profile.displayName}
                    size="sm"
                  />
                  <span className="text-[11px] font-medium text-[var(--orb-text-primary)] truncate max-w-full">
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="SUNUCU AFİŞ TEMASI"
            value={serverBannerStyle}
            onChange={(e) => setServerBannerStyle(e.target.value)}
            options={ORBIT_BANNER_PRESETS.map((b) => ({ value: b.id, label: b.label }))}
          />
          <Select
            label="AVATAR DEKORASYONU"
            value={avatarDecoration}
            onChange={(e) => setAvatarDecoration(e.target.value)}
            options={ORBIT_AVATAR_DECORATION_PRESETS.map((d) => ({ value: d.id, label: d.label }))}
          />
        </div>

        <Select
          label="SUNUCU İSİM PLAKASI"
          value={serverNameplate}
          onChange={(e) => setServerNameplate(e.target.value)}
          options={ORBIT_NAMEPLATE_PRESETS.map((n) => ({ value: n.id, label: n.label }))}
        />

        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
            Sunucu İçi Görünen Ad Stili
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {ORBIT_DISPLAY_NAME_STYLES.map((st) => {
              const selected = displayNameStyle === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setDisplayNameStyle(st.id)}
                  className={`min-h-[44px] px-3 py-2 rounded-[var(--orb-radius-lg)] border text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                      : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] hover:bg-[var(--orb-bg-hover)]'
                  }`}
                >
                  <p className="text-xs font-bold truncate">
                    <OrbitDisplayName
                      name={nickname.trim() || profile.displayName}
                      styleId={st.id}
                    />
                  </p>
                  <p className="text-[10px] text-[var(--orb-text-muted)] truncate">{st.label}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2 pt-1">
          <Button type="button" variant="secondary" fullWidth onClick={onClose}>
            Vazgeç
          </Button>
          <Button type="submit" variant="primary" fullWidth loading={saving}>
            {saving ? 'Kaydediliyor...' : 'Sunucu Profilini Kaydet'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function ServerSettingsModal({
  open,
  server,
  profile,
  canManageRoles = false,
  canManageInvites = false,
  canManageEmojis = false,
  invites = [],
  emojis = [],
  onOpenRoleManager,
  onClose,
  onLeftServer,
  onToast,
}: {
  open: boolean;
  server: OrbitServer | null;
  profile: UserPublicProfile;
  canManageRoles?: boolean;
  canManageInvites?: boolean;
  canManageEmojis?: boolean;
  invites?: ServerInviteItem[];
  emojis?: ServerEmojiItem[];
  onOpenRoleManager?: () => void;
  onClose: () => void;
  onLeftServer: () => void;
  onToast: (msg: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<'genel' | 'guvenlik' | 'davetler' | 'emojiler'>('genel');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [iconColor, setIconColor] = useState('');
  const [iconUrl, setIconUrl] = useState('');
  const [bannerStyle, setBannerStyle] = useState('nebula');
  const [bannerUrl, setBannerUrl] = useState('');
  const [verificationLevel, setVerificationLevel] = useState<'none' | 'low' | 'medium' | 'high'>('low');
  const [defaultNotifications, setDefaultNotifications] = useState<'all' | 'mentions'>('all');
  const [isDiscoverable, setIsDiscoverable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [smtpStatus, setSmtpStatus] = useState<SmtpStatusResponse | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteNotice, setInviteNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const iconFileRef = useRef<HTMLInputElement | null>(null);
  const bannerFileRef = useRef<HTMLInputElement | null>(null);

  // Custom invite creation state
  const [expiresHours, setExpiresHours] = useState('24');
  const [maxUsesOpt, setMaxUsesOpt] = useState('0');
  const [creatingInvite, setCreatingInvite] = useState(false);

  // Custom emoji creation & rename state
  const [emojiName, setEmojiName] = useState('');
  const [emojiUrl, setEmojiUrl] = useState('');
  const [emojiBusy, setEmojiBusy] = useState(false);
  const [emojiError, setEmojiError] = useState<string | null>(null);
  const [renamingEmojiId, setRenamingEmojiId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renamingBusy, setRenamingBusy] = useState(false);

  const wasOpenRef = useRef(false);
  const loadedServerIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open || !server) {
      wasOpenRef.current = false;
      loadedServerIdRef.current = null;
      return;
    }
    if (wasOpenRef.current && loadedServerIdRef.current === server.id) {
      return;
    }
    wasOpenRef.current = true;
    loadedServerIdRef.current = server.id;
    setActiveTab('genel');
    setName(server.name);
    setDescription(server.description || '');
    setIconColor(server.iconColor || SERVER_ICON_PRESETS[0].id);
    setIconUrl(server.iconUrl || '');
    setBannerStyle(server.bannerStyle || 'nebula');
    setBannerUrl(server.bannerUrl || '');
    setVerificationLevel(server.verificationLevel || 'low');
    setDefaultNotifications(server.defaultNotifications || 'all');
    setIsDiscoverable(server.isDiscoverable);
    setError(null);
    setBusy(false);
    setInviteEmail('');
    setInviteNotice(null);
    setEmojiName('');
    setEmojiUrl('');
    setEmojiError(null);
    setRenamingEmojiId(null);
    setRenameDraft('');
    setRenamingBusy(false);
    let active = true;
    void fetchSmtpStatus().then((status) => {
      if (active) setSmtpStatus(status);
    });
    return () => {
      active = false;
    };
  }, [open, server]);

  if (!open || !server) return null;

  const isOwner = server.ownerUid === profile.uid;
  const allowInvites = isOwner || canManageInvites;
  const allowEmojis = isOwner || canManageEmojis;

  const currentBannerGrad =
    ORBIT_BANNER_PRESETS.find((b) => b.id === bannerStyle)?.grad ||
    ORBIT_BANNER_PRESETS[0].grad;

  const handlePickServerIcon = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await compressAvatarFileToDataUrl(file);
      setIconUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sunucu logosu yüklenemedi.');
    }
  };

  const handlePickServerBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await compressBannerFileToDataUrl(file);
      setBannerUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sunucu afişi yüklenemedi.');
    }
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!isOwner) return;
    const err = validateServerName(name);
    if (err) {
      setError(err);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await updateOrbitServerSettings({
        serverId: server.id,
        ownerUid: profile.uid,
        name,
        description,
        isDiscoverable,
        iconColor,
        iconUrl,
        bannerStyle,
        bannerUrl,
        verificationLevel,
        defaultNotifications,
      });
      onToast('Sunucu ayarları ve marka görünümü güncellendi.');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Sunucu ayarları kaydedilemedi.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    if (isOwner) return;
    setBusy(true);
    try {
      await leaveOrbitServer(profile.uid, server.id);
      onLeftServer();
      onToast(`${server.name} sunucusundan ayrıldın.`);
      onClose();
    } catch {
      setError('Sunucudan ayrılırken bir hata oluştu.');
      setBusy(false);
    }
  };

  const handleCreateCustomInvite = async () => {
    if (!allowInvites) return;
    setCreatingInvite(true);
    setError(null);
    try {
      const created = await createServerInviteWithOptions({
        server,
        createdBy: profile.uid,
        expiresInHours: Number(expiresHours) || 0,
        maxUses: Number(maxUsesOpt) || 0,
      });
      void navigator.clipboard?.writeText(`https://orbit.chat/davet/${created.code}`);
      onToast(`Özel davet oluşturuldu ve kopyalandı: ${created.code}`);
    } catch {
      setError('Özel davet bağlantısı oluşturulamadı.');
    } finally {
      setCreatingInvite(false);
    }
  };

  const handlePickEmojiFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setEmojiError(null);
    try {
      const dataUrl = await prepareCustomEmojiDataUrl(file);
      setEmojiUrl(dataUrl);
      if (!emojiName) {
        const base = file.name.replace(/\.[^.]+$/, '');
        setEmojiName(normalizeEmojiNameInput(base));
      }
    } catch (err) {
      setEmojiError(err instanceof Error ? err.message : 'Görsel yüklenemedi.');
    }
  };

  const handleCreateEmoji = async () => {
    const cleanName = normalizeEmojiNameInput(emojiName);
    const nameErr = validateEmojiName(cleanName);
    if (nameErr) {
      setEmojiError(nameErr);
      return;
    }
    const imgErr = validateCustomEmojiImage(emojiUrl);
    if (imgErr) {
      setEmojiError(imgErr);
      return;
    }
    setEmojiBusy(true);
    setEmojiError(null);
    try {
      await createServerEmoji({
        serverId: server.id,
        name: cleanName,
        imageUrl: emojiUrl,
        createdBy: profile.uid,
      });
      setEmojiName('');
      setEmojiUrl('');
      onToast(`:${cleanName}: sunucu emojisi eklendi.`);
    } catch {
      setEmojiError('Sunucu emojisi kaydedilemedi.');
    } finally {
      setEmojiBusy(false);
    }
  };

  const handleRenameEmoji = async (emo: ServerEmojiItem) => {
    const cleanName = normalizeEmojiNameInput(renameDraft);
    const nameErr = validateEmojiName(cleanName);
    if (nameErr) {
      setEmojiError(nameErr);
      return;
    }
    setRenamingBusy(true);
    setEmojiError(null);
    try {
      await updateServerEmoji(server.id, emo.id, cleanName);
      setRenamingEmojiId(null);
      setRenameDraft('');
      onToast(`:${emo.name}: -> :${cleanName}: olarak yeniden adlandırıldı.`);
    } catch {
      setEmojiError('Emoji adı güncellenemedi.');
    } finally {
      setRenamingBusy(false);
    }
  };

  const navItems: Array<{
    id: 'genel' | 'guvenlik' | 'davetler' | 'emojiler';
    label: string;
    icon: typeof Settings;
    badge?: number;
  }> = [
    { id: 'genel', label: 'Genel & Marka', icon: Sparkles },
    { id: 'guvenlik', label: 'Güvenlik & Moderasyon', icon: ShieldCheck },
    { id: 'davetler', label: 'Davetler', icon: Link2, badge: invites.length || 1 },
    { id: 'emojiler', label: 'Özel Emojiler', icon: Smile, badge: emojis.length },
  ];

  return (
    <Modal
      open={Boolean(open && server)}
      onClose={onClose}
      size="xl"
      title={`${server.name} · Sunucu Ayarları`}
      bodyClassName="p-0 overflow-hidden flex-1 min-h-0 flex flex-col md:flex-row"
    >
      <input
        ref={iconFileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={(e) => void handlePickServerIcon(e)}
        className="hidden"
      />
      <input
        ref={bannerFileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={(e) => void handlePickServerBanner(e)}
        className="hidden"
      />

      {/* Desktop Left Navigation Rail */}
      <aside className="hidden md:flex md:w-60 shrink-0 flex-col justify-between border-r border-[var(--orb-divider)] bg-[var(--orb-bg-dock)] p-3">
        <div className="space-y-1">
          <p className="px-2.5 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
            Sunucu Yönetimi
          </p>
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[40px] w-full px-3 py-2 rounded-[var(--orb-radius-md)] flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)]'
                    : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Icon icon={item.icon} size="sm" tone={active ? 'accent' : 'muted'} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-[var(--orb-radius-sm)] bg-[var(--orb-bg-surface)] text-[var(--orb-text-muted)] tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          {onOpenRoleManager && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenRoleManager();
              }}
              className="mt-2 min-h-[40px] w-full px-3 py-2 rounded-[var(--orb-radius-md)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-surface)] hover:bg-[var(--orb-bg-hover)] flex items-center justify-between gap-2 text-xs font-semibold text-[var(--orb-text-primary)] cursor-pointer transition-colors"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Icon icon={Shield} size="sm" tone="accent" />
                <span className="truncate">{canManageRoles ? 'Roller & İzinler' : 'Sunucu Rolleri'}</span>
              </span>
              <span className="text-[11px] text-[var(--orb-accent-text)]">Aç →</span>
            </button>
          )}
        </div>

        <div className="pt-3 border-t border-[var(--orb-divider)] space-y-2">
          <div className="px-2 space-y-0.5">
            <p className="text-[11px] font-semibold text-[var(--orb-text-primary)] truncate">
              {name || server.name}
            </p>
            <p className="text-[11px] text-[var(--orb-text-muted)] tabular-nums">
              {server.memberCount} üye · Sv.{server.boostLevel} Takviye
            </p>
          </div>
          {!isOwner && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              fullWidth
              leftIcon={LogOut}
              loading={busy}
              onClick={() => void handleLeave()}
            >
              Sunucudan Ayrıl
            </Button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <ScrollArea className="flex-1 min-h-0">
        <div className="p-4 sm:p-6 space-y-4">
          <div className="md:hidden">
            <Tabs
              value={activeTab}
              onChange={(v) => setActiveTab(v as 'genel' | 'guvenlik' | 'davetler' | 'emojiler')}
              variant="segmented"
              ariaLabel="Sunucu ayar sekmeleri"
              items={[
                { id: 'genel', label: 'Genel' },
                { id: 'guvenlik', label: 'Güvenlik' },
                { id: 'davetler', label: 'Davetler', badge: invites.length || 1 },
                { id: 'emojiler', label: 'Emojiler', badge: emojis.length },
              ]}
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[var(--orb-radius-md)] border border-[var(--orb-danger)] bg-[var(--orb-danger-soft)] p-3 text-xs text-[var(--orb-danger-text)] flex items-center gap-2"
            >
              <Icon icon={AlertCircle} size="sm" tone="danger" />
              <span>{error}</span>
            </div>
          )}

          {activeTab === 'genel' && (
            <form onSubmit={handleSave} className="space-y-4">
              {/* Live Server Branding Card */}
              <Card
                padding="none"
                surface="dock"
                elevation={0}
                className="overflow-hidden border border-[var(--orb-border-subtle)]"
              >
                <div className={`relative h-28 bg-gradient-to-br ${currentBannerGrad} overflow-hidden`}>
                  {bannerUrl && (
                    <img
                      src={bannerUrl}
                      alt={`${name || server.name} afiş önizlemesi`}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                    {server.isVerified && (
                      <Badge tone="accent" icon={BadgeCheck} size="sm">
                        Doğrulanmış
                      </Badge>
                    )}
                    <Badge tone="neutral" size="sm">
                      Sv.{server.boostLevel} Takviye
                    </Badge>
                  </div>
                </div>

                <div className="px-4 pb-4 -mt-8 relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="flex items-end gap-3 min-w-0">
                    <div
                      className={`w-16 h-16 rounded-[var(--orb-radius-xl)] bg-gradient-to-br ${iconColor || server.iconColor} flex items-center justify-center text-lg font-bold text-white shrink-0 shadow-[var(--orb-shadow-3)] ring-4 ring-[var(--orb-bg-dock)] overflow-hidden`}
                    >
                      {iconUrl ? (
                        <img
                          src={iconUrl}
                          alt={name || server.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        (name.trim().slice(0, 2) || server.initials).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0 pb-0.5">
                      <p className="text-base font-bold text-[var(--orb-text-primary)] truncate">
                        {name || server.name}
                      </p>
                      <p className="text-xs text-[var(--orb-text-muted)] tabular-nums">
                        {server.onlineCount} çevrim içi · {server.memberCount} üye
                      </p>
                    </div>
                  </div>

                  {isOwner && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        leftIcon={Camera}
                        onClick={() => iconFileRef.current?.click()}
                      >
                        {iconUrl ? 'Logoyu Değiştir' : 'Logo Yükle'}
                      </Button>
                      {iconUrl && (
                        <IconButton
                          icon={Trash2}
                          label="Sunucu logosunu kaldır"
                          size="sm"
                          tone="danger"
                          onClick={() => setIconUrl('')}
                        />
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        leftIcon={ImageIcon}
                        onClick={() => bannerFileRef.current?.click()}
                      >
                        {bannerUrl ? 'Afişi Değiştir' : 'Afiş Yükle'}
                      </Button>
                      {bannerUrl && (
                        <IconButton
                          icon={Trash2}
                          label="Sunucu afişini kaldır"
                          size="sm"
                          tone="danger"
                          onClick={() => setBannerUrl('')}
                        />
                      )}
                    </div>
                  )}
                </div>
              </Card>

              {isOwner && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  <Card surface="dock" padding="sm" elevation={0} className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                      İkon Arka Plan Rengi
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {SERVER_ICON_PRESETS.map((preset) => {
                        const selected = (iconColor || server.iconColor) === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setIconColor(preset.id)}
                            title={preset.label}
                            aria-label={preset.label}
                            aria-pressed={selected}
                            className={`w-8 h-8 rounded-[var(--orb-radius-lg)] bg-gradient-to-br ${preset.id} flex items-center justify-center cursor-pointer transition-transform ${
                              selected
                                ? 'ring-2 ring-[var(--orb-text-primary)] scale-105'
                                : 'opacity-80 hover:opacity-100'
                            }`}
                          >
                            {selected && <Icon icon={Check} size="sm" tone="onAccent" />}
                          </button>
                        );
                      })}
                    </div>
                  </Card>

                  <Card surface="dock" padding="sm" elevation={0} className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                      Afiş Renk Teması
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {ORBIT_BANNER_PRESETS.map((preset) => {
                        const selected = bannerStyle === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setBannerStyle(preset.id)}
                            title={preset.label}
                            aria-label={preset.label}
                            aria-pressed={selected}
                            className={`h-8 px-2.5 rounded-[var(--orb-radius-lg)] bg-gradient-to-r ${preset.grad} text-[11px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer transition-transform ${
                              selected
                                ? 'ring-2 ring-[var(--orb-text-primary)] scale-105'
                                : 'opacity-80 hover:opacity-100'
                            }`}
                          >
                            {selected && <Icon icon={Check} size="xs" tone="onAccent" />}
                            <span>{preset.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </Card>
                </div>
              )}

              <Input
                id="srv-settings-name"
                label="SUNUCU ADI"
                type="text"
                maxLength={48}
                disabled={!isOwner}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />

              <Textarea
                id="srv-settings-desc"
                label="SUNUCU AÇIKLAMASI"
                rows={3}
                maxLength={240}
                disabled={!isOwner}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />

              {isOwner && (
                <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] overflow-hidden">
                  <Switch
                    label="Keşfet Vitrininde Listele"
                    description="Topluluğu keşfet sayfasında görünür yap"
                    checked={isDiscoverable}
                    onChange={setIsDiscoverable}
                  />
                </div>
              )}

              {smtpStatus?.configured && (
                <div className="space-y-2 rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--orb-text-primary)] inline-flex items-center gap-1.5">
                      <Icon icon={Mail} size="xs" tone="accent" />
                      <span>E-posta ile Davet Gönder</span>
                    </span>
                    <span className="text-[11px] text-[var(--orb-text-muted)]">SMTP Aktif</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      id="srv-invite-email"
                      type="email"
                      size="sm"
                      value={inviteEmail}
                      disabled={inviteBusy}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="arkadas@ornek.com"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      leftIcon={Send}
                      loading={inviteBusy}
                      disabled={inviteBusy}
                      onClick={() => {
                        const emailErr = validateEmail(inviteEmail);
                        if (emailErr) {
                          setInviteNotice({ type: 'error', text: emailErr });
                          return;
                        }
                        if (!auth.currentUser) {
                          setInviteNotice({
                            type: 'error',
                            text: 'Davet göndermek için aktif oturum gereklidir.',
                          });
                          return;
                        }
                        setInviteNotice(null);
                        setInviteBusy(true);
                        void sendSmtpServerInvite(auth.currentUser, {
                          recipientEmail: inviteEmail.trim(),
                          serverName: server.name,
                          inviteCode: server.inviteCode,
                          inviterName: profile.displayName,
                        }).then((res) => {
                          setInviteNotice({
                            type: res.ok ? 'success' : 'error',
                            text: res.message,
                          });
                          if (res.ok) setInviteEmail('');
                          setInviteBusy(false);
                        });
                      }}
                    >
                      Gönder
                    </Button>
                  </div>
                  {inviteNotice && (
                    <p
                      role="status"
                      className={`text-xs ${
                        inviteNotice.type === 'success'
                          ? 'text-[var(--orb-success-text)]'
                          : 'text-[var(--orb-danger-text)]'
                      }`}
                    >
                      {inviteNotice.text}
                    </p>
                  )}
                </div>
              )}

              {onOpenRoleManager && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenRoleManager();
                  }}
                  className="md:hidden min-h-[44px] w-full px-4 py-3 rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] hover:bg-[var(--orb-bg-hover)] flex items-center justify-between text-sm font-semibold text-[var(--orb-text-primary)] cursor-pointer transition-colors"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon icon={Shield} size="md" tone="accent" />
                    <span>
                      {canManageRoles ? 'Roller ve İzinleri Yönet' : 'Sunucu Rollerini Görüntüle'}
                    </span>
                  </span>
                  <span className="text-xs text-[var(--orb-accent-text)]">Aç →</span>
                </button>
              )}

              {isOwner ? (
                <Button type="submit" variant="primary" fullWidth loading={busy}>
                  {busy ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="danger"
                  fullWidth
                  leftIcon={LogOut}
                  loading={busy}
                  onClick={() => void handleLeave()}
                >
                  Sunucudan Ayrıl
                </Button>
              )}
            </form>
          )}

          {activeTab === 'guvenlik' && (
            <div className="space-y-4">
              <RadioGroup
                label="ÜYE DOĞRULAMA DÜZEYİ"
                value={verificationLevel}
                disabled={!isOwner}
                onChange={(v) => setVerificationLevel(v as 'none' | 'low' | 'medium' | 'high')}
                options={[
                  {
                    value: 'none',
                    label: 'Kısıtlama Yok',
                    description: 'Sunucuya katılan herkes hemen mesaj gönderebilir.',
                  },
                  {
                    value: 'low',
                    label: 'Düşük — Doğrulanmış E-posta',
                    description: 'Üyelerin Orbit hesabında doğrulanmış e-posta adresi bulunmalıdır.',
                  },
                  {
                    value: 'medium',
                    label: 'Orta — 5 Dakika Bekleme',
                    description: 'Yeni katılan üyeler kanallara yazmadan önce kısa süre bekler.',
                  },
                  {
                    value: 'high',
                    label: 'Yüksek — Sıkı Moderasyon',
                    description: 'Spam ve baskınlara karşı maksimum katılımcı koruması uygular.',
                  },
                ]}
              />

              <RadioGroup
                label="VARSAYILAN BİLDİRİM AYARI"
                value={defaultNotifications}
                disabled={!isOwner}
                onChange={(v) => setDefaultNotifications(v as 'all' | 'mentions')}
                options={[
                  {
                    value: 'all',
                    label: 'Tüm Mesajlar',
                    description: 'Yeni katılan üyeler tüm kanal mesajlarından bildirim alır.',
                  },
                  {
                    value: 'mentions',
                    label: 'Yalnızca @bahsetmeler',
                    description: 'Büyük topluluklar için önerilir; yalnızca etiketlemelerde uyarır.',
                  },
                ]}
              />

              {isOwner && (
                <Button
                  type="button"
                  variant="primary"
                  fullWidth
                  loading={busy}
                  onClick={() => void handleSave()}
                >
                  {busy ? 'Kaydediliyor...' : 'Güvenlik ve Marka Ayarlarını Kaydet'}
                </Button>
              )}
            </div>
          )}

        {activeTab === 'davetler' && (
          <div className="space-y-4">
            <Card surface="dock" padding="sm" elevation={0} className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                  Kalıcı Ana Davet Bağlantısı
                </p>
                <Badge tone="accent" size="sm">
                  Ana Kod
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-[var(--orb-accent-text)] truncate">
                  https://orbit.chat/davet/{server.inviteCode}
                </span>
                <Button
                  size="sm"
                  variant="primary"
                  leftIcon={copied ? Check : Copy}
                  onClick={() => {
                    void navigator.clipboard?.writeText(
                      `https://orbit.chat/davet/${server.inviteCode}`
                    );
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1600);
                  }}
                >
                  {copied ? 'Kopyalandı' : 'Kopyala'}
                </Button>
              </div>
            </Card>

            {allowInvites && (
              <Card surface="dock" padding="sm" elevation={0} className="space-y-3">
                <p className="text-xs font-bold text-[var(--orb-text-primary)]">
                  Süreli / Kullanım Limitli Özel Davet Oluştur
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Select
                    id="srv-inv-exp"
                    label="GEÇERLİLİK SÜRESİ"
                    size="sm"
                    value={expiresHours}
                    onChange={(e) => setExpiresHours(e.target.value)}
                    options={[
                      { value: '1', label: '1 Saat' },
                      { value: '6', label: '6 Saat' },
                      { value: '24', label: '1 Gün' },
                      { value: '168', label: '7 Gün' },
                      { value: '0', label: 'Süresiz' },
                    ]}
                  />
                  <Select
                    id="srv-inv-max"
                    label="KULLANIM LİMİTİ"
                    size="sm"
                    value={maxUsesOpt}
                    onChange={(e) => setMaxUsesOpt(e.target.value)}
                    options={[
                      { value: '0', label: 'Limitsiz' },
                      { value: '1', label: '1 Kullanım' },
                      { value: '5', label: '5 Kullanım' },
                      { value: '10', label: '10 Kullanım' },
                      { value: '25', label: '25 Kullanım' },
                      { value: '100', label: '100 Kullanım' },
                    ]}
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  fullWidth
                  leftIcon={Link2}
                  loading={creatingInvite}
                  onClick={() => void handleCreateCustomInvite()}
                >
                  Özel Davet Bağlantısı Oluştur
                </Button>
              </Card>
            )}

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                Aktif Özel Davetler ({invites.length})
              </p>
              {invites.length === 0 ? (
                <Card surface="dock" padding="md" elevation={0}>
                  <p className="text-xs text-[var(--orb-text-muted)] text-center">
                    Henüz özel süreli davet oluşturulmamış.
                  </p>
                </Card>
              ) : (
                <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] divide-y divide-[var(--orb-divider)] overflow-hidden">
                  {invites.map((inv) => {
                    const status = isInviteUsable(inv);
                    const usesLabel = `${inv.usesCount || 0} / ${inv.maxUses ? inv.maxUses : '∞'} kullanım`;
                    const expiryLabel =
                      inv.expiresAtMs && inv.expiresAtMs > 0
                        ? new Date(inv.expiresAtMs).toLocaleString('tr-TR', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'Süresiz';
                    return (
                      <div
                        key={inv.code}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[var(--orb-accent-text)]">
                              {inv.code}
                            </span>
                            <Badge tone={status.usable ? 'success' : 'danger'} size="sm">
                              {status.usable ? 'Aktif' : 'Geçersiz'}
                            </Badge>
                          </div>
                          <p className="text-[11px] text-[var(--orb-text-muted)] tabular-nums mt-0.5">
                            {usesLabel} · Bitiş: {expiryLabel}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <IconButton
                            icon={Copy}
                            label="Davet bağlantısını kopyala"
                            size="sm"
                            onClick={() => {
                              void navigator.clipboard?.writeText(
                                `https://orbit.chat/davet/${inv.code}`
                              );
                              onToast(`Kopyalandı: ${inv.code}`);
                            }}
                          />
                          {allowInvites && (
                            <IconButton
                              icon={Trash2}
                              label="Daveti iptal et"
                              size="sm"
                              tone="danger"
                              onClick={() => {
                                void revokeServerInvite(server.id, inv.code)
                                  .then(() => {
                                    onToast(`Davet iptal edildi: ${inv.code}`);
                                  })
                                  .catch(() => {
                                    onToast('Davet iptal edilemedi.');
                                  });
                              }}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'emojiler' && (
          <div className="space-y-4">
            {allowEmojis && (
              <Card surface="dock" padding="sm" elevation={0} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[var(--orb-text-primary)] inline-flex items-center gap-1.5">
                    <Icon icon={Smile} size="sm" tone="accent" />
                    <span>Özel Sunucu Emojisi Ekle</span>
                  </p>
                  <label className="min-h-[32px] px-2.5 py-1 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-surface)] border border-[var(--orb-border-subtle)] hover:bg-[var(--orb-bg-hover)] text-xs font-medium text-[var(--orb-text-primary)] inline-flex items-center gap-1.5 cursor-pointer">
                    <Icon icon={Upload} size="xs" tone="accent" />
                    <span>Dosya Yükle</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="sr-only"
                      onChange={(e) => void handlePickEmojiFile(e)}
                    />
                  </label>
                </div>

                {emojiError && (
                  <p role="alert" className="text-xs text-[var(--orb-danger-text)]">
                    {emojiError}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Input
                    id="srv-emoji-name"
                    label="EMOJİ ADI"
                    size="sm"
                    value={emojiName}
                    maxLength={24}
                    onChange={(e) => setEmojiName(normalizeEmojiNameInput(e.target.value))}
                    placeholder="ornek_roket"
                  />
                  <Input
                    id="srv-emoji-url"
                    label="GÖRSEL VEYA HTTPS URL"
                    size="sm"
                    value={emojiUrl}
                    onChange={(e) => setEmojiUrl(e.target.value)}
                    placeholder="https://... veya Dosya Yükle"
                  />
                </div>

                {emojiUrl && (
                  <div className="flex items-center gap-2.5 text-xs text-[var(--orb-text-muted)]">
                    <img
                      src={emojiUrl}
                      alt={emojiName || 'Önizleme'}
                      className="w-8 h-8 rounded object-contain border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-surface)]"
                    />
                    <span className="font-mono">:{emojiName || 'emoji'}:</span>
                  </div>
                )}

                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  fullWidth
                  loading={emojiBusy}
                  disabled={!emojiName || !emojiUrl}
                  onClick={() => void handleCreateEmoji()}
                >
                  Sunucu Emojisi Olarak Kaydet
                </Button>
              </Card>
            )}

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                Yüklü Sunucu Emojileri ({emojis.length} / 50)
              </p>
              {emojis.length === 0 ? (
                <Card surface="dock" padding="md" elevation={0}>
                  <p className="text-xs text-[var(--orb-text-muted)] text-center">
                    Henüz özel sunucu emojisi yüklenmedi. Eklenen emojiler sohbette :ad: şeklinde
                    kullanılabilir.
                  </p>
                </Card>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {emojis.map((emo) => {
                    const isRenaming = renamingEmojiId === emo.id;
                    return (
                      <Card
                        key={emo.id}
                        surface="dock"
                        padding="sm"
                        elevation={0}
                        className="flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <img
                            src={emo.imageUrl}
                            alt={`:${emo.name}:`}
                            className="w-7 h-7 object-contain rounded shrink-0"
                          />
                          {isRenaming ? (
                            <Input
                              size="sm"
                              aria-label="Yeni emoji adı"
                              maxLength={24}
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(normalizeEmojiNameInput(e.target.value))}
                              placeholder={emo.name}
                            />
                          ) : (
                            <span className="text-xs font-mono text-[var(--orb-text-primary)] truncate">
                              :{emo.name}:
                            </span>
                          )}
                        </div>
                        {allowEmojis && (
                          <div className="flex items-center gap-1 shrink-0">
                            {isRenaming ? (
                              <>
                                <IconButton
                                  icon={Check}
                                  label="Emoji adını kaydet"
                                  size="sm"
                                  tone="primary"
                                  disabled={renamingBusy}
                                  onClick={() => void handleRenameEmoji(emo)}
                                />
                                <IconButton
                                  icon={X}
                                  label="İptal"
                                  size="sm"
                                  onClick={() => {
                                    setRenamingEmojiId(null);
                                    setRenameDraft('');
                                  }}
                                />
                              </>
                            ) : (
                              <>
                                <IconButton
                                  icon={Edit3}
                                  label="Emojiyi yeniden adlandır"
                                  size="sm"
                                  onClick={() => {
                                    setRenamingEmojiId(emo.id);
                                    setRenameDraft(emo.name);
                                    setEmojiError(null);
                                  }}
                                />
                                <IconButton
                                  icon={Trash2}
                                  label="Emojiyi kaldır"
                                  size="sm"
                                  tone="danger"
                                  onClick={() => {
                                    void deleteServerEmoji(server.id, emo.id)
                                      .then(() => {
                                        onToast(`:${emo.name}: emojisi kaldırıldı.`);
                                      })
                                      .catch(() => {
                                        onToast('Emoji kaldırılamadı.');
                                      });
                                  }}
                                />
                              </>
                            )}
                          </div>
                        )}
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
        </div>
      </ScrollArea>
    </Modal>
  );
}

export function BrowseChannelsModal({
  open,
  channels,
  categories,
  favoriteChannelIds,
  onClose,
  onSelectChannel,
  onToggleFavorite,
}: {
  open: boolean;
  channels: ServerChannelItem[];
  categories: ServerCategoryItem[];
  favoriteChannelIds: string[];
  onClose: () => void;
  onSelectChannel: (channelId: string) => void;
  onToggleFavorite: (channelId: string) => void;
}) {
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!open) return;
    setSearch('');
  }, [open]);

  if (!open) return null;

  const filtered = channels.filter(
    (c) =>
      !search.trim() ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.topic.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <Modal open={open} onClose={onClose} size="lg" title="Kanallara Göz At">
      <div className="space-y-3">
        <Input
          leftIcon={Search}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Kanal adı veya konu ara..."
          aria-label="Kanal ara"
        />

        <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] divide-y divide-[var(--orb-divider)] overflow-hidden">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--orb-text-muted)]">
              Eşleşen kanal bulunamadı.
            </p>
          ) : (
            filtered.map((ch) => {
              const cat = categories.find((c) => c.id === ch.categoryId);
              const isFav = favoriteChannelIds.includes(ch.id);
              const chIcon =
                ch.type === 'announcement'
                  ? Megaphone
                  : ch.type === 'voice'
                    ? Volume2
                    : ch.type === 'rules'
                      ? ScrollText
                      : ch.type === 'forum'
                        ? MessagesSquare
                        : ch.type === 'media'
                          ? ImageIcon
                          : Hash;
              const chTone =
                ch.type === 'announcement'
                  ? 'warning'
                  : ch.type === 'voice'
                    ? 'success'
                    : ch.type === 'rules'
                      ? 'info'
                      : 'accent';

              return (
                <div
                  key={ch.id}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--orb-bg-hover)] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectChannel(ch.id);
                      onClose();
                    }}
                    className="min-h-[44px] flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <Icon icon={chIcon} size="md" tone={chTone} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--orb-text-primary)] truncate">
                        {ch.name}
                      </p>
                      <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                        {cat ? `${cat.name} · ` : ''}
                        {ch.topic || 'Konu eklenmemiş'}
                      </p>
                    </div>
                  </button>
                  <IconButton
                    icon={Star}
                    label={isFav ? 'Favorilerden çıkar' : 'Favorilere ekle'}
                    size="sm"
                    active={isFav}
                    onClick={() => onToggleFavorite(ch.id)}
                    className={isFav ? 'text-[var(--orb-warning-text)]' : ''}
                  />
                </div>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
}

const CHANNEL_OVERRIDE_PERMS: {
  key: OrbitPermissionKey;
  label: string;
  description: string;
}[] = [
  {
    key: 'viewChannel',
    label: 'Kanalı Görüntüle',
    description: 'Seçili rolün bu kanalı listede görüp okuyabilmesi.',
  },
  {
    key: 'sendMessages',
    label: 'Mesaj Gönder',
    description: 'Metin/duyuru/forum kanallarında yeni mesaj yazabilmesi.',
  },
  {
    key: 'attachFiles',
    label: 'Dosya & Medya Ekle',
    description: 'Fotoğraf, GIF ve sesli mesaj gönderebilmesi.',
  },
  {
    key: 'embedLinks',
    label: 'Bağlantı Önizlemesi',
    description: 'Paylaşılan bağlantıların zengin önizleme kartı göstermesi.',
  },
  {
    key: 'addReactions',
    label: 'Tepki Ekle',
    description: 'Mesajlara emoji veya sunucu emojisi tepkisi bırakması.',
  },
  {
    key: 'createThreads',
    label: 'Alt Konu Aç',
    description: 'Mesajlar altında tartışma alt konusu başlatabilmesi.',
  },
  {
    key: 'pinMessages',
    label: 'Mesaj Sabitle',
    description: 'Mesajları sabitlenenler listesine ekleyip çıkarabilmesi.',
  },
  {
    key: 'deleteMessages',
    label: 'Başkasının Mesajını Sil',
    description: 'Diğer üyelerin mesajlarını moderasyon amacıyla silebilmesi.',
  },
  {
    key: 'manageMessages',
    label: 'Mesajları Yönet',
    description: 'Sabitleme ve moderasyon dahil tüm mesaj yönetim izinleri.',
  },
  {
    key: 'connectVoice',
    label: 'Sesli Kanala Katıl',
    description: 'Ses odasına bağlanabilme yetkisi.',
  },
];

export function CategorySettingsModal({
  open,
  category,
  roles = [],
  canManagePermissions = false,
  onClose,
  onToast,
}: {
  open: boolean;
  category: ServerCategoryItem | null;
  roles?: ServerRoleItem[];
  canManagePermissions?: boolean;
  onClose: () => void;
  onToast?: (msg: string) => void;
}) {
  const [name, setName] = useState('');
  const [overrides, setOverrides] = useState<Record<string, ChannelPermissionOverride>>({});
  const [selectedRoleId, setSelectedRoleId] = useState('role-everyone');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !category) return;
    setName(category.name);
    setOverrides(category.permissionOverrides || {});
    setSelectedRoleId(roles[0]?.id || 'role-everyone');
    setError(null);
    setSaving(false);
  }, [open, category, roles]);

  if (!open || !category) return null;

  const setOverrideTriState = (
    roleId: string,
    perm: OrbitPermissionKey,
    mode: 'allow' | 'neutral' | 'deny'
  ) => {
    setOverrides((prev) => {
      const current = prev[roleId] || { allow: [], deny: [] };
      const allow = current.allow.filter((p) => p !== perm);
      const deny = current.deny.filter((p) => p !== perm);
      if (mode === 'allow') allow.push(perm);
      if (mode === 'deny') deny.push(perm);
      return {
        ...prev,
        [roleId]: { allow, deny },
      };
    });
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Kategori adı boş bırakılamaz.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await updateServerCategorySettings({
        serverId: category.serverId,
        categoryId: category.id,
        name: name.trim(),
        permissionOverrides: overrides,
      });
      onToast?.('Kategori ayarları ve izinleri güncellendi.');
      onClose();
    } catch {
      setError('Kategori ayarları kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} size="md" title={`Kategori: ${category.name}`}>
      <div className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-[var(--orb-radius-md)] border border-[var(--orb-danger)] bg-[var(--orb-danger-soft)] p-3 text-xs text-[var(--orb-danger-text)]"
          >
            {error}
          </div>
        )}

        <Input
          id="cat-edit-name"
          label="KATEGORİ ADI"
          value={name}
          maxLength={48}
          onChange={(e) => setName(e.target.value)}
        />

        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
            Alt Kanallara Devredilen İzinler
          </p>
          <div className="flex flex-wrap gap-1.5">
            {[...roles]
              .sort((a, b) => (a.isDefault ? -1 : b.isDefault ? 1 : b.position - a.position))
              .map((r) => {
                const active = selectedRoleId === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedRoleId(r.id)}
                    aria-pressed={active}
                    className={`min-h-[34px] px-2.5 py-1 rounded-[var(--orb-radius-md)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border transition-colors ${
                      active
                        ? 'bg-[var(--orb-accent-soft)] border-[var(--orb-accent)] text-[var(--orb-text-primary)]'
                        : 'bg-[var(--orb-bg-dock)] border-[var(--orb-border-subtle)] text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: r.color }}
                      aria-hidden="true"
                    />
                    <span>{r.name}</span>
                  </button>
                );
              })}
          </div>

          <ScrollArea maxHeight="260px" className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] divide-y divide-[var(--orb-divider)]">
            {CHANNEL_OVERRIDE_PERMS.map((perm) => {
              const roleOv = overrides[selectedRoleId] || { allow: [], deny: [] };
              const state: 'allow' | 'neutral' | 'deny' = roleOv.allow.includes(perm.key)
                ? 'allow'
                : roleOv.deny.includes(perm.key)
                  ? 'deny'
                  : 'neutral';
              return (
                <div key={perm.key} className="p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--orb-text-primary)]">
                      {perm.label}
                    </p>
                    <p className="text-[11px] text-[var(--orb-text-muted)] leading-snug">
                      {perm.description}
                    </p>
                  </div>
                  <div className="flex items-center rounded-[var(--orb-radius-md)] overflow-hidden border border-[var(--orb-border-subtle)] shrink-0">
                    {(
                      [
                        {
                          id: 'deny',
                          label: 'Reddet',
                          cls: 'bg-[var(--orb-danger)] text-[var(--orb-text-on-danger)]',
                        },
                        {
                          id: 'neutral',
                          label: '/',
                          cls: 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)]',
                        },
                        {
                          id: 'allow',
                          label: 'İzin',
                          cls: 'bg-[var(--orb-success)] text-[var(--orb-text-on-accent)]',
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!canManagePermissions}
                        aria-pressed={state === opt.id}
                        onClick={() => setOverrideTriState(selectedRoleId, perm.key, opt.id)}
                        className={`px-2 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50 transition-colors ${
                          state === opt.id
                            ? opt.cls
                            : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </ScrollArea>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" fullWidth onClick={onClose}>
            Vazgeç
          </Button>
          <Button variant="primary" fullWidth loading={saving} onClick={() => void handleSave()}>
            {saving ? 'Kaydediliyor...' : 'Kaydet'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

const CHANNEL_SLOWMODE_STEPS = [0, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600] as const;

function formatSlowmodeStepLabel(seconds: number): string {
  if (seconds <= 0) return 'Kapalı';
  if (seconds < 60) return `${seconds} sn`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} dk`;
  return '1 saat';
}

function getSlowmodeSliderIndex(seconds: number): number {
  let closestIdx = 0;
  let closestDiff = Infinity;
  CHANNEL_SLOWMODE_STEPS.forEach((step, idx) => {
    const diff = Math.abs(step - seconds);
    if (diff < closestDiff) {
      closestDiff = diff;
      closestIdx = idx;
    }
  });
  return closestIdx;
}

export type ChannelSettingsSubView =
  | 'main'
  | 'pins'
  | 'invites'
  | 'permissions'
  | 'notifications'
  | 'integrations';

export function ChannelSettingsModal({
  open,
  channel,
  categories,
  pinnedMessages,
  roles = [],
  inviteCode,
  channelCount = 1,
  userUid = '',
  membership = null,
  initialSubView = 'main',
  canDelete = false,
  canManagePermissions = false,
  onDuplicated,
  onDeleted,
  onToast,
  onClose,
}: {
  open: boolean;
  channel: ServerChannelItem | null;
  categories: ServerCategoryItem[];
  pinnedMessages: ChannelMessageItem[];
  roles?: ServerRoleItem[];
  inviteCode: string;
  channelCount?: number;
  userUid?: string;
  membership?: JoinedServerRef | null;
  initialSubView?: ChannelSettingsSubView;
  canDelete?: boolean;
  canManagePermissions?: boolean;
  onDuplicated?: (newChannelId: string) => void;
  onDeleted?: (channelId: string) => void;
  onToast?: (msg: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(channel?.name || '');
  const [topic, setTopic] = useState(channel?.topic || '');
  const [categoryId, setCategoryId] = useState(channel?.categoryId || '');
  const [channelType, setChannelType] = useState<OrbitChannelType>(channel?.type || 'text');
  const [isPrivate, setIsPrivate] = useState(channel?.isPrivate || false);
  const [slowmodeSeconds, setSlowmodeSeconds] = useState(String(channel?.slowmodeSeconds || 0));
  const [threadAutoArchiveMinutes, setThreadAutoArchiveMinutes] = useState(
    String(channel?.threadAutoArchiveMinutes || 1440)
  );
  const [overrides, setOverrides] = useState<Record<string, ChannelPermissionOverride>>(
    channel?.permissionOverrides || {}
  );
  const [selectedRoleId, setSelectedRoleId] = useState<string>('role-everyone');
  const [subView, setSubView] = useState<ChannelSettingsSubView>(initialSubView);
  const [saving, setSaving] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);

  useEffect(() => {
    if (!channel || !open) return;
    setName(channel.name);
    setTopic(channel.topic);
    setCategoryId(channel.categoryId);
    setChannelType(channel.type);
    setIsPrivate(channel.isPrivate);
    setSlowmodeSeconds(String(channel.slowmodeSeconds || 0));
    setThreadAutoArchiveMinutes(String(channel.threadAutoArchiveMinutes || 1440));
    setOverrides(channel.permissionOverrides || {});
    setSelectedRoleId(roles[0]?.id || 'role-everyone');
    setSubView(initialSubView || 'main');
    setConfirmDelete(false);
    setError(null);
    setCopiedRef(false);
  }, [channel, open, roles, initialSubView]);

  if (!open || !channel) return null;

  const currentNotifMode: 'all' | 'mentions' | 'muted' =
    membership?.channelNotifications?.[channel.id] ||
    (membership?.mutedChannelIds?.includes(channel.id) ? 'muted' : 'mentions');

  const notifLabelMap: Record<'all' | 'mentions' | 'muted', string> = {
    all: 'Tüm Mesajlar',
    mentions: 'Yalnızca Bahsetmeler',
    muted: 'Sessize Alındı',
  };

  const handleUpdateChannelNotification = async (nextMode: 'all' | 'mentions' | 'muted') => {
    if (!userUid) return;
    try {
      const nextMap = {
        ...(membership?.channelNotifications || {}),
        [channel.id]: nextMode,
      };
      const baseMuted = membership?.mutedChannelIds || [];
      const nextMuted =
        nextMode === 'muted'
          ? Array.from(new Set([...baseMuted, channel.id]))
          : baseMuted.filter((id) => id !== channel.id);

      await updateJoinedServerPrefs(userUid, channel.serverId, {
        channelNotifications: nextMap,
        mutedChannelIds: nextMuted,
      });
      onToast?.(`#${channel.name} bildirim ayarı: ${notifLabelMap[nextMode]}`);
    } catch {
      setError('Kanal bildirim ayarı kaydedilemedi.');
    }
  };

  const setOverrideTriState = (
    roleId: string,
    perm: OrbitPermissionKey,
    mode: 'allow' | 'neutral' | 'deny'
  ) => {
    setOverrides((prev) => {
      const current = prev[roleId] || { allow: [], deny: [] };
      const allow = current.allow.filter((p) => p !== perm);
      const deny = current.deny.filter((p) => p !== perm);
      if (mode === 'allow') allow.push(perm);
      if (mode === 'deny') deny.push(perm);
      return {
        ...prev,
        [roleId]: { allow, deny },
      };
    });
  };

  const handleSave = async () => {
    const vErr = validateChannelName(name);
    if (vErr) {
      setError(vErr);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await updateServerChannelSettings({
        serverId: channel.serverId,
        channelId: channel.id,
        name,
        topic,
        categoryId: categoryId || channel.categoryId,
        type: channel.type === 'voice' ? 'voice' : channelType,
        isPrivate,
        slowmodeSeconds: Number(slowmodeSeconds) || 0,
        threadAutoArchiveMinutes: Number(threadAutoArchiveMinutes) || 1440,
        permissionOverrides: overrides,
      });
      onToast?.('Kanal ayarları güncellendi.');
      onClose();
    } catch {
      setError('Kanal ayarları güncellenemedi.');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePermissions = async () => {
    setSaving(true);
    setError(null);
    try {
      await updateChannelPermissionOverrides({
        serverId: channel.serverId,
        channelId: channel.id,
        isPrivate,
        permissionOverrides: overrides,
      });
      setSubView('main');
    } catch {
      setError('Kanal izinleri kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async () => {
    if (!userUid) return;
    setDuplicating(true);
    setError(null);
    try {
      const newId = await duplicateServerChannel({
        serverId: channel.serverId,
        sourceChannel: {
          name: channel.name,
          topic: channel.topic,
          type: channel.type,
          categoryId: categoryId || channel.categoryId,
          isPrivate,
          slowmodeSeconds: Number(slowmodeSeconds) || 0,
          threadAutoArchiveMinutes: Number(threadAutoArchiveMinutes) || 1440,
          permissionOverrides: overrides,
        },
        position: channelCount + 1,
        createdBy: userUid,
      });
      onDuplicated?.(newId);
      onClose();
    } catch {
      setError('Kanal çoğaltılamadı.');
    } finally {
      setDuplicating(false);
    }
  };

  const modalTitle =
    subView === 'main'
      ? 'Kanal Ayarları'
      : subView === 'pins'
        ? 'Sabitlenmiş Mesajlar'
        : subView === 'permissions'
          ? 'Kanal İzin Matrisi'
          : subView === 'notifications'
            ? 'Kanal Bildirim Ayarları'
            : subView === 'integrations'
              ? 'Kanal Entegrasyonları'
              : 'Kanal Davetleri';

  return (
    <Modal
      open={Boolean(open && channel)}
      onClose={onClose}
      size="md"
      bodyClassName="p-0 overflow-hidden flex-1 min-h-0 flex flex-col"
    >
      <div className="px-4 py-3.5 border-b border-[var(--orb-divider)] flex items-center justify-between gap-2 shrink-0">
        <IconButton
          icon={subView === 'main' ? X : ArrowLeft}
          label={subView === 'main' ? 'Kapat' : 'Geri dön'}
          size="sm"
          onClick={() => (subView === 'main' ? onClose() : setSubView('main'))}
        />
        <h2 className="text-base font-bold text-[var(--orb-text-primary)] truncate">
          {modalTitle}
        </h2>
        {subView === 'main' ? (
          <Button size="sm" variant="primary" loading={saving} onClick={() => void handleSave()}>
            {saving ? 'Kaydediliyor' : 'Kaydet'}
          </Button>
        ) : subView === 'permissions' && canManagePermissions ? (
          <Button
            size="sm"
            variant="primary"
            loading={saving}
            onClick={() => void handleSavePermissions()}
          >
            {saving ? 'Kaydediliyor' : 'Uygula'}
          </Button>
        ) : (
          <span className="w-12 shrink-0" />
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mx-5 mt-3 rounded-[var(--orb-radius-md)] border border-[var(--orb-danger)] bg-[var(--orb-danger-soft)] p-3 text-xs text-[var(--orb-danger-text)]"
        >
          {error}
        </div>
      )}

      <ScrollArea className="flex-1 min-h-0">
        {subView === 'main' && (
          <div className="p-5 space-y-4">
            <Input
              id="ch-edit-name"
              label="KANAL ADI"
              type="text"
              maxLength={ORBIT_LIMITS.CHANNEL_NAME_MAX}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />

            <div className="space-y-1.5">
              <div className="relative">
                <Textarea
                  id="ch-edit-topic"
                  label="KANAL BAŞLIĞI"
                  rows={3}
                  maxLength={ORBIT_LIMITS.CHANNEL_TOPIC_MAX}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Üyelerin bu kanalda neler konuşabileceğini açıkla..."
                />
                <span className="absolute right-3 bottom-2 text-[11px] text-[var(--orb-text-muted)] tabular-nums pointer-events-none">
                  {ORBIT_LIMITS.CHANNEL_TOPIC_MAX - topic.length}
                </span>
              </div>
            </div>

            <Select
              id="ch-edit-cat"
              label="KATEGORİ"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              options={categories.map((cat) => ({ value: cat.id, label: cat.name }))}
            />

            {channel.type === 'voice' ? (
              <Card surface="dock" padding="sm" elevation={0} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Icon icon={Volume2} size="sm" tone="success" />
                  <span className="text-xs font-semibold text-[var(--orb-text-primary)]">
                    Sesli Sohbet Kanalı
                  </span>
                </div>
                <Badge tone="success" size="sm">Ses Odası</Badge>
              </Card>
            ) : (
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                  Kanal Türü
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {(
                    [
                      { id: 'text', label: 'Metin', icon: Hash },
                      { id: 'announcement', label: 'Duyuru', icon: Megaphone },
                      { id: 'forum', label: 'Forum', icon: MessagesSquare },
                      { id: 'media', label: 'Medya', icon: ImageIcon },
                      { id: 'rules', label: 'Kurallar', icon: ScrollText },
                    ] as const
                  ).map((t) => {
                    const selected = channelType === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setChannelType(t.id)}
                        className={`min-h-[48px] p-2 rounded-[var(--orb-radius-lg)] border text-[11px] font-semibold flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                          selected
                            ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)] text-[var(--orb-text-primary)]'
                            : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                        }`}
                      >
                        <Icon icon={t.icon} size="sm" tone={selected ? 'accent' : 'muted'} />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <Card surface="dock" padding="sm" elevation={0} className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                  Yavaş Mod Bekleme Süresi
                </span>
                <Badge
                  tone={Number(slowmodeSeconds) > 0 ? 'accent' : 'neutral'}
                  size="sm"
                >
                  {formatSlowmodeStepLabel(Number(slowmodeSeconds) || 0)}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[0, 5, 15, 30, 60, 300].map((sec) => {
                  const active = (Number(slowmodeSeconds) || 0) === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSlowmodeSeconds(String(sec))}
                      className={`px-2.5 py-1 rounded-[var(--orb-radius-md)] text-[11px] font-semibold border cursor-pointer transition-colors ${
                        active
                          ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)] text-[var(--orb-text-primary)]'
                          : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-surface)] text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                      }`}
                    >
                      {formatSlowmodeStepLabel(sec)}
                    </button>
                  );
                })}
              </div>
              <Slider
                label="Mesajlar arası bekleme"
                min={0}
                max={CHANNEL_SLOWMODE_STEPS.length - 1}
                step={1}
                value={getSlowmodeSliderIndex(Number(slowmodeSeconds) || 0)}
                onChange={(idx) =>
                  setSlowmodeSeconds(String(CHANNEL_SLOWMODE_STEPS[idx] ?? 0))
                }
              />
              <p className="text-[11px] text-[var(--orb-text-muted)] leading-relaxed">
                Üyeler her mesaj arasında belirlenen süre kadar beklemek zorundadır; kanalı yönetme yetkisi olanlar etkilenmez.
              </p>
            </Card>

            <RadioGroup
              label="ETKİN OLMADIĞINDA GİZLE"
              value={threadAutoArchiveMinutes}
              onChange={(val) => setThreadAutoArchiveMinutes(val)}
              options={[
                { value: '60', label: '1 Saat', description: 'Kısa süreli tartışma alt konuları' },
                { value: '1440', label: '24 Saat', description: 'Varsayılan alt konu arşiv süresi' },
                { value: '4320', label: '3 Gün', description: 'Orta vadeli topluluk konuları' },
                { value: '10080', label: '1 Hafta', description: 'Uzun soluklu proje alt konuları' },
              ]}
            />

            <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] overflow-hidden">
              <Switch
                label="Özel Kanal İzinleri"
                description="Seçili üyelere özel erişim uygula"
                checked={isPrivate}
                onChange={setIsPrivate}
              />
            </div>

            <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] divide-y divide-[var(--orb-divider)] overflow-hidden">
              <button
                type="button"
                onClick={() => setSubView('notifications')}
                className="min-h-[44px] w-full px-4 py-3 flex items-center justify-between text-sm font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] cursor-pointer transition-colors"
              >
                <span className="inline-flex items-center gap-3">
                  <Icon icon={Bell} size="md" tone="accent" />
                  <span>Bildirim Ayarları</span>
                </span>
                <span className="text-xs text-[var(--orb-text-muted)]">
                  {notifLabelMap[currentNotifMode]}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSubView('permissions')}
                className="min-h-[44px] w-full px-4 py-3 flex items-center justify-between text-sm font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] cursor-pointer transition-colors"
              >
                <span className="inline-flex items-center gap-3">
                  <Icon icon={Lock} size="md" tone="accent" />
                  <span>Kanal İzinleri &amp; Rol Matrisi</span>
                </span>
                <span className="text-xs text-[var(--orb-text-muted)] tabular-nums">
                  {Object.keys(overrides).length} rol
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSubView('integrations')}
                className="min-h-[44px] w-full px-4 py-3 flex items-center justify-between text-sm font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] cursor-pointer transition-colors"
              >
                <span className="inline-flex items-center gap-3">
                  <Icon icon={Plug} size="md" tone="muted" />
                  <span>Entegrasyonlar</span>
                </span>
                <span className="text-xs text-[var(--orb-text-muted)]">
                  {channel.type === 'announcement' ? 'Duyuru Akışı' : 'Bağlantı & Hook'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSubView('pins')}
                className="min-h-[44px] w-full px-4 py-3 flex items-center justify-between text-sm font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] cursor-pointer transition-colors"
              >
                <span className="inline-flex items-center gap-3">
                  <Icon icon={Pin} size="md" tone="muted" />
                  <span>Sabitlenmiş Mesajlar</span>
                </span>
                <span className="text-xs text-[var(--orb-text-muted)] tabular-nums">
                  {pinnedMessages.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSubView('invites')}
                className="min-h-[44px] w-full px-4 py-3 flex items-center justify-between text-sm font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] cursor-pointer transition-colors"
              >
                <span className="inline-flex items-center gap-3">
                  <Icon icon={Link2} size="md" tone="muted" />
                  <span>Davetler</span>
                </span>
                <span className="text-xs font-mono text-[var(--orb-accent-text)]">{inviteCode}</span>
              </button>
            </div>

            {(canDelete || canManagePermissions) && userUid && (
              <Button
                type="button"
                variant="secondary"
                fullWidth
                size="md"
                leftIcon={Copy}
                loading={duplicating}
                onClick={() => void handleDuplicate()}
              >
                Kanalı Çoğalt ({channel.name}-kopya)
              </Button>
            )}

            {canDelete && (
              <div className="pt-1">
                {!confirmDelete ? (
                  <Button
                    variant="danger"
                    fullWidth
                    size="md"
                    onClick={() => setConfirmDelete(true)}
                  >
                    Kanalı Sil
                  </Button>
                ) : (
                  <div className="rounded-[var(--orb-radius-xl)] border border-[var(--orb-danger)] bg-[var(--orb-danger-soft)] p-3 space-y-2.5">
                    <p className="text-xs text-[var(--orb-danger-text)] font-medium">
                      #{channel.name} kanalını kalıcı olarak silmek istediğine emin misin?
                    </p>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        fullWidth
                        onClick={() => setConfirmDelete(false)}
                      >
                        Vazgeç
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        fullWidth
                        loading={saving}
                        onClick={() => {
                          setSaving(true);
                          void deleteServerChannel(channel.serverId, channel.id)
                            .then(() => {
                              onDeleted?.(channel.id);
                              onClose();
                            })
                            .catch(() => {
                              setError('Kanal silinemedi. Yalnızca sunucu sahibi silebilir.');
                              setSaving(false);
                            });
                        }}
                      >
                        Evet, Kanalı Sil
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {subView === 'pins' && (
          <div className="p-5 space-y-2.5">
            {pinnedMessages.length === 0 ? (
              <p className="text-sm text-[var(--orb-text-muted)] text-center py-8">
                Bu kanalda henüz sabitlenmiş mesaj yok.
              </p>
            ) : (
              pinnedMessages.map((m) => (
                <Card key={m.id} surface="dock" padding="sm" elevation={0} className="space-y-1">
                  <p className="text-xs font-semibold text-[var(--orb-text-primary)]">
                    {m.authorName}
                  </p>
                  <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                    {m.content}
                  </p>
                </Card>
              ))
            )}
          </div>
        )}

        {subView === 'permissions' && (
          <div className="p-5 space-y-4">
            <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] overflow-hidden">
              <Switch
                label="Özel Kanal (Sadece İzinli Roller)"
                description="Açık olduğunda görüntüleme izni açıkça verilmeyen roller kanalı göremez."
                checked={isPrivate}
                disabled={!canManagePermissions}
                onChange={(val) => {
                  if (canManagePermissions) setIsPrivate(val);
                }}
              />
            </div>

            {roles.length === 0 ? (
              <p className="text-xs text-[var(--orb-text-muted)] text-center py-6">
                Önce Roller &amp; İzin Yöneticisinden sunucu rollerini başlat.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {[...roles]
                    .sort((a, b) => (a.isDefault ? -1 : b.isDefault ? 1 : b.position - a.position))
                    .map((r) => {
                      const active = selectedRoleId === r.id;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setSelectedRoleId(r.id)}
                          aria-pressed={active}
                          className={`min-h-[36px] px-2.5 py-1.5 rounded-[var(--orb-radius-md)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border transition-colors ${
                            active
                              ? 'bg-[var(--orb-accent-soft)] border-[var(--orb-accent)] text-[var(--orb-text-primary)]'
                              : 'bg-[var(--orb-bg-dock)] border-[var(--orb-border-subtle)] text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: r.color }}
                            aria-hidden="true"
                          />
                          <span>{r.name}</span>
                        </button>
                      );
                    })}
                </div>

                <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] divide-y divide-[var(--orb-divider)] overflow-hidden">
                  {CHANNEL_OVERRIDE_PERMS.map((perm) => {
                    const roleOv = overrides[selectedRoleId] || { allow: [], deny: [] };
                    const state: 'allow' | 'neutral' | 'deny' = roleOv.allow.includes(perm.key)
                      ? 'allow'
                      : roleOv.deny.includes(perm.key)
                        ? 'deny'
                        : 'neutral';
                    return (
                      <div key={perm.key} className="p-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--orb-text-primary)]">
                              {perm.label}
                            </p>
                            <p className="text-[11px] text-[var(--orb-text-muted)] leading-snug">
                              {perm.description}
                            </p>
                          </div>
                          <div className="flex items-center rounded-[var(--orb-radius-md)] overflow-hidden border border-[var(--orb-border-subtle)] shrink-0">
                            {(
                              [
                                {
                                  id: 'deny',
                                  label: 'Reddet',
                                  cls: 'bg-[var(--orb-danger)] text-[var(--orb-text-on-danger)]',
                                },
                                {
                                  id: 'neutral',
                                  label: '/',
                                  cls: 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)]',
                                },
                                {
                                  id: 'allow',
                                  label: 'İzin',
                                  cls: 'bg-[var(--orb-success)] text-[var(--orb-text-on-accent)]',
                                },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                disabled={!canManagePermissions}
                                aria-pressed={state === opt.id}
                                onClick={() => setOverrideTriState(selectedRoleId, perm.key, opt.id)}
                                className={`px-2 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50 transition-colors ${
                                  state === opt.id
                                    ? opt.cls
                                    : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {subView === 'notifications' && (
          <div className="p-5 space-y-4">
            <RadioGroup
              label={`#${channel.name} BİLDİRİM TERCİHİ`}
              value={currentNotifMode}
              onChange={(val) =>
                void handleUpdateChannelNotification(val as 'all' | 'mentions' | 'muted')
              }
              options={[
                {
                  value: 'all',
                  label: 'Tüm Mesajlar',
                  description: 'Bu kanaldaki her yeni mesaj için anlık bildirim al.',
                },
                {
                  value: 'mentions',
                  label: 'Yalnızca @bahsetmeler',
                  description: 'Sadece senden veya rollerinden bahsedildiğinde uyar.',
                },
                {
                  value: 'muted',
                  label: 'Hiçbir Şey (Sessize Al)',
                  description: 'Kanalı sustur; yalnızca okunmamış rozetleri gizle.',
                },
              ]}
            />
          </div>
        )}

        {subView === 'integrations' && (
          <div className="p-5 space-y-3">
            <Card surface="dock" padding="md" elevation={0} className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[var(--orb-text-primary)]">
                  Kanal Referansı ve Takip Akışı
                </p>
                <Badge tone={channel.type === 'announcement' ? 'warning' : 'accent'} size="sm">
                  {channel.type === 'announcement' ? 'Duyuru Kanalı' : 'Standart Kanal'}
                </Badge>
              </div>
              <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                Diğer topluluklar ve araçlar için doğrudan kanal derin bağlantısı ve sabitlenmiş referans kimliği:
              </p>
              <div className="bg-[var(--orb-bg-surface)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-md)] p-2.5 flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-[var(--orb-accent-text)] truncate select-all">
                  https://orbit.chat/kanal/{channel.serverId}/{channel.id}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    void navigator.clipboard?.writeText(
                      `https://orbit.chat/kanal/${channel.serverId}/${channel.id}`
                    );
                    setCopiedRef(true);
                    window.setTimeout(() => setCopiedRef(false), 1600);
                  }}
                >
                  {copiedRef ? 'Kopyalandı' : 'Kopyala'}
                </Button>
              </div>
            </Card>
            <Card surface="dock" padding="md" elevation={0} className="space-y-1.5">
              <p className="text-xs font-bold text-[var(--orb-text-primary)]">
                Yavaş Mod &amp; Alt Konu Otomasyonu
              </p>
              <p className="text-xs text-[var(--orb-text-muted)]">
                Yavaş mod: <strong>{formatSlowmodeStepLabel(Number(slowmodeSeconds) || 0)}</strong> ·
                Alt konu arşivleme: <strong>{Number(threadAutoArchiveMinutes) >= 1440 ? `${Math.round(Number(threadAutoArchiveMinutes) / 1440)} gün` : `${Math.round(Number(threadAutoArchiveMinutes) / 60)} saat`}</strong>
              </p>
            </Card>
          </div>
        )}

        {subView === 'invites' && (
          <div className="p-5 space-y-3">
            <p className="text-xs text-[var(--orb-text-muted)]">
              Bu sunucunun aktif davet bağlantısı:
            </p>
            <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-md)] p-3 flex items-center justify-between gap-2">
              <span className="font-mono text-xs text-[var(--orb-accent-text)] select-all truncate">
                https://orbit.chat/davet/{inviteCode}
              </span>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  void navigator.clipboard?.writeText(`https://orbit.chat/davet/${inviteCode}`);
                  setCopiedInvite(true);
                  window.setTimeout(() => setCopiedInvite(false), 1600);
                }}
              >
                {copiedInvite ? 'Kopyalandı' : 'Kopyala'}
              </Button>
            </div>
            {(channel.slowmodeSeconds || 0) > 0 && (
              <p className="text-[11px] text-[var(--orb-text-muted)] inline-flex items-center gap-1.5">
                <Icon icon={Clock} size="xs" tone="accent" />
                <span>Bu kanalda {channel.slowmodeSeconds} saniyelik yavaş mod aktif.</span>
              </p>
            )}
          </div>
        )}
      </ScrollArea>
    </Modal>
  );
}

export function QuickCreateEntityModal({
  mode,
  serverId,
  serverName,
  categories,
  defaultCategoryId,
  userUid,
  senderProfile,
  memberUids,
  onCreatedChannel,
  onClose,
}: {
  mode: 'channel' | 'category' | 'event' | null;
  serverId: string;
  serverName?: string;
  categories: ServerCategoryItem[];
  defaultCategoryId: string;
  userUid: string;
  senderProfile?: UserPublicProfile;
  memberUids?: string[];
  onCreatedChannel?: (channelId: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [channelType, setChannelType] = useState<OrbitChannelType>('text');
  const [categoryId, setCategoryId] = useState(defaultCategoryId || categories[0]?.id || '');
  const [isPrivate, setIsPrivate] = useState(false);
  const [desc, setDesc] = useState('');
  const [startsAt, setStartsAt] = useState('Bu Akşam · 21:00');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wasOpenRef = useRef(false);
  const prevModeRef = useRef<'channel' | 'category' | 'event' | null>(null);

  useEffect(() => {
    if (!mode) {
      wasOpenRef.current = false;
      prevModeRef.current = null;
      return;
    }
    if (wasOpenRef.current && prevModeRef.current === mode) {
      return;
    }
    wasOpenRef.current = true;
    prevModeRef.current = mode;
    setName('');
    setDesc('');
    setIsPrivate(false);
    setChannelType('text');
    setCategoryId(defaultCategoryId || categories[0]?.id || '');
    setStartsAt('Bu Akşam · 21:00');
    setBusy(false);
    setError(null);
  }, [mode, defaultCategoryId, categories]);

  if (!mode) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !name.trim()) return;
    setError(null);

    if (mode === 'category') {
      const cleanCat = name.trim().slice(0, 48);
      if (cleanCat.length < 1) {
        setError('Kategori adı boş bırakılamaz.');
        return;
      }
    } else if (mode === 'channel') {
      const normalized =
        channelType === 'voice'
          ? name.trim().slice(0, 48)
          : normalizeChannelNameInput(name).slice(0, 48);
      const chErr = validateChannelName(normalized);
      if (chErr) {
        setError(chErr);
        return;
      }
    } else if (mode === 'event') {
      const cleanTitle = name.trim().slice(0, 80);
      if (cleanTitle.length < 2) {
        setError('Etkinlik başlığı en az 2 karakter olmalıdır.');
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === 'category') {
        await createServerCategory({
          serverId,
          name: name.trim().slice(0, 48),
          position: categories.length,
        });
      } else if (mode === 'channel') {
        const targetCategoryId = categoryId || categories[0]?.id || 'cat-genel-alan';
        const chId = await createServerChannel({
          serverId,
          categoryId: targetCategoryId,
          name:
            channelType === 'voice'
              ? name.trim().slice(0, 48)
              : normalizeChannelNameInput(name).slice(0, 48) || 'yeni-kanal',
          type: channelType,
          topic: desc,
          position: 10,
          isPrivate,
          createdBy: userUid,
        });
        onCreatedChannel?.(chId);
      } else if (mode === 'event') {
        await createServerEvent({
          serverId,
          title: name.trim().slice(0, 80),
          description: desc || 'Topluluk buluşması',
          locationLabel: 'Sesli Sohbet',
          startsAtLabel: startsAt,
          createdBy: userUid,
          notificationContext: senderProfile
            ? {
                serverName,
                senderProfile,
                memberUids,
              }
            : undefined,
        });
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'İşlem kaydedilemedi. Lütfen tekrar deneyin.'
      );
      setBusy(false);
    }
  };

  const titleText =
    mode === 'channel'
      ? 'Kanal Oluştur'
      : mode === 'category'
        ? 'Kategori Oluştur'
        : 'Etkinlik Oluştur';

  return (
    <Modal open={Boolean(mode)} onClose={onClose} size="md" title={titleText}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-[var(--orb-radius-md)] border border-[var(--orb-danger)] bg-[var(--orb-danger-soft)] p-3 text-xs text-[var(--orb-danger-text)]"
          >
            {error}
          </div>
        )}

        {mode === 'channel' && (
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {(
              [
                { id: 'text', label: 'Metin', icon: Hash },
                { id: 'announcement', label: 'Duyuru', icon: Megaphone },
                { id: 'voice', label: 'Sesli', icon: Volume2 },
                { id: 'forum', label: 'Forum', icon: MessagesSquare },
                { id: 'media', label: 'Medya', icon: ImageIcon },
              ] as const
            ).map((t) => {
              const selected = channelType === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setChannelType(t.id)}
                  className={`min-h-[56px] p-2.5 rounded-[var(--orb-radius-xl)] border text-xs font-semibold flex flex-col items-center gap-1.5 cursor-pointer transition-colors ${
                    selected
                      ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)] text-[var(--orb-text-primary)]'
                      : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                  }`}
                >
                  <Icon icon={t.icon} size="md" tone={selected ? 'accent' : 'muted'} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        )}

        <Input
          label={mode === 'event' ? 'ETKİNLİK BAŞLIĞI' : 'AD'}
          type="text"
          maxLength={mode === 'event' ? 80 : 48}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={
            mode === 'channel'
              ? 'ör. proje-sohbet'
              : mode === 'category'
                ? 'ör. Etkinlik Alanı'
                : 'ör. Haftalık Topluluk Yayını'
          }
        />

        {mode === 'channel' && categories.length > 0 && (
          <Select
            label="KATEGORİ"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            options={categories.map((cat) => ({ value: cat.id, label: cat.name }))}
          />
        )}

        {mode === 'channel' && (
          <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] overflow-hidden">
            <Switch
              label="Özel Kanal"
              description="Sadece izin verilen roller ve üyeler görebilir"
              checked={isPrivate}
              onChange={setIsPrivate}
            />
          </div>
        )}

        {mode === 'event' && (
          <div className="space-y-2.5">
            <Input
              label="TARİH / SAAT"
              type="text"
              size="sm"
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              placeholder="Tarih / Saat"
            />
            <Textarea
              label="AÇIKLAMA"
              rows={2}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="Etkinlik açıklaması..."
            />
          </div>
        )}

        <Button
          type="submit"
          variant="primary"
          fullWidth
          disabled={!name.trim()}
          loading={busy}
        >
          {busy ? 'Kaydediliyor...' : 'Oluştur'}
        </Button>
      </form>
    </Modal>
  );
}

export function ServerBoostModal({
  open,
  server,
  profile,
  onClose,
  onToast,
  onOpenWallet,
}: {
  open: boolean;
  server: OrbitServer | null;
  profile: UserPublicProfile;
  onClose: () => void;
  onToast: (msg: string) => void;
  onOpenWallet?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setBusy(false);
    setError(null);
  }, [open]);

  if (!open || !server) return null;

  const cost = profile.isNova ? 250 : 500;
  const currentOrbs = profile.orbsBalance ?? 0;
  const canAfford = currentOrbs >= cost;
  const isMaxed = server.boostLevel >= 10;

  const handleBoost = async () => {
    if (busy || isMaxed) return;
    setBusy(true);
    setError(null);
    try {
      const res = await boostServerWithOrbs({
        serverId: server.id,
        uid: profile.uid,
        currentOrbs,
        currentBoostLevel: server.boostLevel,
        isNova: profile.isNova,
      });
      onToast(
        `${server.name} Seviye ${res.nextBoostLevel} Takviyeye yükseltildi (-${res.cost} ORBS).`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sunucu takviyesi tamamlanamadı.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} size="md" title={`${server.name} · Sunucu Takviyesi`}>
      <div className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-[var(--orb-radius-md)] border border-[var(--orb-danger)] bg-[var(--orb-danger-soft)] p-3 text-xs text-[var(--orb-danger-text)] flex items-center gap-2"
          >
            <Icon icon={AlertCircle} size="sm" tone="danger" />
            <span>{error}</span>
          </div>
        )}

        <Card surface="dock" padding="md" elevation={0} className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-11 h-11 rounded-[var(--orb-radius-xl)] bg-gradient-to-br ${server.iconColor} flex items-center justify-center text-sm font-bold text-white shrink-0 overflow-hidden`}
              >
                {server.iconUrl ? (
                  <img
                    src={server.iconUrl}
                    alt={server.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  server.initials
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[var(--orb-text-primary)] truncate">
                  Mevcut Takviye Seviyesi: {server.boostLevel} / 10
                </p>
                <p className="text-xs text-[var(--orb-text-muted)]">
                  {isMaxed
                    ? 'Bu sunucu en yüksek takviye seviyesine ulaştı.'
                    : `Sonraki seviye için maliyet: ${cost} ORBS${
                        profile.isNova ? ' (NOVA %50 indirimli)' : ''
                      }`}
                </p>
              </div>
            </div>
            <Badge tone="accent" size="sm">
              Sv.{server.boostLevel}
            </Badge>
          </div>
          <div className="h-2 rounded-full bg-[var(--orb-bg-surface)] overflow-hidden border border-[var(--orb-border-subtle)]">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all"
              style={{ width: `${Math.min(100, (server.boostLevel / 10) * 100)}%` }}
            />
          </div>
        </Card>

        <Card surface="dock" padding="sm" elevation={0} className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--orb-text-muted)] font-medium">ORBS Bakiyen</span>
            <span className="font-bold text-[var(--orb-text-primary)] tabular-nums">
              {currentOrbs} ORBS
            </span>
          </div>
          <p className="text-[11px] text-[var(--orb-text-muted)] leading-relaxed">
            Takviyeler sunucunun özel emoji kapasitesini, yüksek bit hızlı ses odalarını ve topluluk rozet görünürlüğünü artırır.
          </p>
        </Card>

        <div className="flex items-center gap-2">
          {!canAfford && onOpenWallet ? (
            <Button
              type="button"
              variant="secondary"
              fullWidth
              onClick={() => {
                onClose();
                onOpenWallet();
              }}
            >
              ORBS / NOVA Cüzdanını Aç
            </Button>
          ) : (
            <Button type="button" variant="secondary" fullWidth onClick={onClose}>
              Kapat
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            fullWidth
            leftIcon={Rocket}
            loading={busy}
            disabled={isMaxed || !canAfford}
            onClick={() => void handleBoost()}
          >
            {isMaxed ? 'Maksimum Seviye' : `Takviye Yap (-${cost} ORBS)`}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
