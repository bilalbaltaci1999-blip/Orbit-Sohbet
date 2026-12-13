import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowDown,
  AtSign,
  Bookmark,
  Bot,
  CheckCheck,
  Clock,
  Compass,
  Copy,
  Eye,
  EyeOff,
  Film,
  Fingerprint,
  Flag,
  Forward,
  Hash,
  HeadphoneOff,
  Headphones,
  Image as ImageIcon,
  ImagePlus,
  LayoutGrid,
  Link2,
  Loader2,
  Maximize2,
  Megaphone,
  Menu,
  MessagesSquare,
  MessageSquareDot,
  MessageSquareText,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  Pencil,
  PhoneCall,
  PhoneOff,
  Pin,
  Plus,
  Reply,
  ScrollText,
  Search,
  Send,
  Settings,
  ShieldCheck,
  SmilePlus,
  Spool,
  Star,
  Trash2,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Badge,
  Button,
  Card,
  Icon,
  IconButton,
  Input,
  Modal,
  ScrollArea,
  Select,
} from '../design-system';
import { useOrbitSettings } from '../context/SettingsContext';
import { db } from '../lib/firebase';
import {
  createMessageReminder,
  deleteChannelMessage,
  deleteDmMessage,
  deleteUserBookmark,
  editChannelMessage,
  editDmMessage,
  notifyMessageReaction,
  saveUserBookmark,
  sendChannelMessage,
  sendDmMessage,
  sendVoiceCallNotification,
  updateChannelMessageActions,
  updateDmMessageReactions,
  type MessageAttachmentInput,
} from '../lib/orbitFirestore';
import {
  clearDraft,
  getChannelDraftKey,
  getDmDraftKey,
  loadDraft,
  saveDraft,
} from '../lib/orbitDrafts';
import { shouldGroupMessages } from '../lib/orbitMarkdown';
import { compressImageFileToDataUrl, useVoiceMessageRecorder } from '../lib/orbitMediaUtils';
import {
  executeOrbitBotCommand,
  ORBIT_BOT_AVATAR_ID,
  ORBIT_BOT_COMMANDS,
  ORBIT_BOT_NAME,
  ORBIT_BOT_USERNAME,
} from '../lib/orbitBot';
import {
  ORBIT_STATUS_META,
  type ChannelMessageItem,
  type DmMessageItem,
  type DmThreadItem,
  type JoinedServerRef,
  type OrbitPresenceStatus,
  type OrbitServer,
  type ServerChannelItem,
  type ServerEmojiItem,
  type ServerMemberItem,
  type ServerRoleItem,
  type UserPersonalNote,
  type UserPublicProfile,
} from '../lib/orbitTypes';
import { getHighestMemberRole } from '../lib/orbitPermissions';
import { useDeletedUserFlag } from '../lib/orbitAdminService';
import { DELETED_USER_DISPLAY_NAME, DELETED_USER_HANDLE } from '../lib/orbitAdminTypes';
import { ORBIT_STICKERS } from '../lib/orbitStickers';
import {
  convertEmoticons,
  extractCaretTriggerToken,
  formatAudioDuration,
  formatVoiceElapsedDuration,
  getRemainingSlowmodeSeconds,
  insertTextAtSelection,
  toggleMessageReaction,
  validateAttachmentPayload,
  validateReminderNote,
} from '../lib/orbitValidation';
import { useLongPress } from '../lib/useLongPress';
import type { VoiceDeviceOption } from '../lib/useVoiceAudio';
import type { VoiceRemotePeerMedia } from '../lib/useVoiceChannelRtc';
import { playOrbitSoundboardTone } from '../lib/orbitVoiceSounds';
import { OrbitAvatar, OrbitVerifiedBadge } from './OrbitBrand';
import { OrbitBotAvatar } from './OrbitFoxMascot';
import { OrbitMarkdown } from './OrbitMarkdown';
import {
  OrbitAnimatedGif,
  OrbitImageLightbox,
  OrbitMediaPicker,
  OrbitVoicePlayer,
} from './OrbitMediaComponents';
import { MessageFeedSkeleton } from './OrbitSkeletons';
import { OrbitEmptyState, OrbitSearchEmptyState } from './OrbitStateViews';
import { ThreadDrawer } from './ThreadDrawer';
import { ContextActionSheet, type ContextActionItem } from './modals/ContextActionSheet';

const SOUNDBOARD_EFFECTS = [
  { id: 'chime', label: 'Orbit Çanı', freq: 587.33 },
  { id: 'ping', label: 'Yörünge Sinyali', freq: 880 },
  { id: 'pulse', label: 'Kozmik Bas', freq: 196 },
  { id: 'spark', label: 'Başarı Sesi', freq: 783.99 },
];

export function VoiceElapsedClock({
  startedAtMs,
  className = '',
}: {
  startedAtMs: number | null | undefined;
  className?: string;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!startedAtMs || startedAtMs <= 0) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [startedAtMs]);

  if (!startedAtMs || startedAtMs <= 0) return null;

  return (
    <span className={`tabular-nums ${className}`}>
      {formatVoiceElapsedDuration(nowMs - startedAtMs)}
    </span>
  );
}

function RemoteVideoTile({
  stream,
  label,
  badge,
  muted = false,
  allowAudioToggle = false,
  onExpand,
}: {
  stream: MediaStream;
  label: string;
  badge: string;
  muted?: boolean;
  allowAudioToggle?: boolean;
  onExpand?: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [tileMuted, setTileMuted] = useState(muted);

  useEffect(() => {
    setTileMuted(muted);
  }, [muted]);

  useEffect(() => {
    const el = videoRef.current;
    if (el) {
      el.srcObject = stream;
      el.muted = tileMuted || muted;
      void el.play().catch(() => undefined);
    }
  }, [stream, tileMuted, muted]);

  return (
    <div className="orbit-surface rounded-[var(--orb-radius-lg)] overflow-hidden border border-[var(--orb-border-subtle)] bg-black/80 group">
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-white/10 bg-black/60">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-white truncate">{label}</span>
          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-200 border border-indigo-400/25 shrink-0">
            {badge}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {allowAudioToggle && stream.getAudioTracks().length > 0 && (
            <button
              type="button"
              onClick={() => setTileMuted((v) => !v)}
              title={tileMuted ? 'Yayın sesini aç' : 'Yayın sesini kapat'}
              aria-label={tileMuted ? 'Yayın sesini aç' : 'Yayın sesini kapat'}
              className="p-1 rounded text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <Icon icon={tileMuted ? VolumeX : Volume2} size="xs" />
            </button>
          )}
          {onExpand && (
            <button
              type="button"
              onClick={onExpand}
              title="Tam ekranda izle"
              aria-label="Tam ekranda izle"
              className="p-1 rounded text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <Icon icon={Maximize2} size="xs" />
            </button>
          )}
        </div>
      </div>
      <div
        role={onExpand ? 'button' : undefined}
        tabIndex={onExpand ? 0 : undefined}
        onClick={() => onExpand?.()}
        onKeyDown={(e) => {
          if (onExpand && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onExpand();
          }
        }}
        className={onExpand ? 'cursor-pointer relative' : 'relative'}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={tileMuted || muted}
          className="w-full max-h-60 object-contain bg-black"
        />
      </div>
    </div>
  );
}

function MessageRow({
  msg,
  viewerUid,
  viewerUsername,
  isDm,
  grouped,
  canDelete,
  canPin,
  canEdit,
  canReact,
  canReply,
  canOpenThread,
  isEditing,
  editingDraft,
  onChangeEditingDraft,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  authorColor,
  authorCustomAvatarUrl,
  authorStatus,
  spoilerHidden,
  authorHidden,
  onRevealAuthorHidden,
  isHighlighted,
  isBookmarked,
  serverEmojis = [],
  showReactions,
  showEmbeds,
  openLinksInApp,
  linkWarning,
  dataSaverMode,
  showImageDescriptions,
  doubleTapEnabled,
  doubleTapEmoji,
  onRevealSpoiler,
  onOpenUserProfile,
  onMentionClick,
  onJumpToReply,
  onReact,
  onOpenReactionInspect,
  onOpenEmojiPicker,
  onOpenImageLightbox,
  onReply,
  onForward,
  onOpenThread,
  onTogglePin,
  onDelete,
  onLongPress,
}: {
  msg: ChannelMessageItem | DmMessageItem;
  viewerUid: string;
  viewerUsername: string;
  isDm: boolean;
  grouped: boolean;
  canDelete: boolean;
  canPin: boolean;
  canEdit: boolean;
  canReact: boolean;
  canReply: boolean;
  canOpenThread: boolean;
  isEditing: boolean;
  editingDraft: string;
  onChangeEditingDraft: (val: string) => void;
  onStartEdit: () => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  authorColor?: string;
  authorCustomAvatarUrl?: string;
  authorStatus?: OrbitPresenceStatus;
  spoilerHidden: boolean;
  authorHidden: boolean;
  onRevealAuthorHidden: () => void;
  isHighlighted?: boolean;
  isBookmarked?: boolean;
  serverEmojis?: ServerEmojiItem[];
  showReactions: boolean;
  showEmbeds: boolean;
  openLinksInApp: boolean;
  linkWarning: boolean;
  dataSaverMode: boolean;
  showImageDescriptions: boolean;
  doubleTapEnabled: boolean;
  doubleTapEmoji: string;
  onRevealSpoiler: () => void;
  onOpenUserProfile: () => void;
  onMentionClick: (handle: string) => void;
  onJumpToReply?: (targetId: string) => void;
  onReact: (emoji: string) => void;
  onOpenReactionInspect: () => void;
  onOpenEmojiPicker: () => void;
  onOpenImageLightbox: (url: string, name?: string) => void;
  onReply?: () => void;
  onForward?: () => void;
  onOpenThread?: () => void;
  onTogglePin?: () => void;
  onDelete: () => void;
  onLongPress: () => void;
}) {
  const [loadSaverGif, setLoadSaverGif] = useState(false);
  const channelMsg = !isDm ? (msg as ChannelMessageItem) : null;
  const isOrbitSystemOrBot =
    msg.authorUid === 'orbit-bot' ||
    msg.authorUid === 'system' ||
    msg.authorName.toLowerCase().includes('orbit bot');
  const isAuthorDeleted = useDeletedUserFlag(
    isOrbitSystemOrBot ? null : msg.authorUid,
    msg.authorName
  );
  const shownAuthorName = isAuthorDeleted ? DELETED_USER_DISPLAY_NAME : msg.authorName;
  const shownAuthorAvatarId = isAuthorDeleted ? 'monogram' : msg.authorAvatarId;
  const shownAuthorCustomAvatarUrl = isAuthorDeleted ? '' : authorCustomAvatarUrl;
  const shownAuthorStatus = isAuthorDeleted ? undefined : authorStatus;
  const emojiMap = useMemo(() => {
    const map = new Map<string, ServerEmojiItem>();
    for (const item of serverEmojis) map.set(item.name, item);
    return map;
  }, [serverEmojis]);
  const { isPressing, consumeSuppressedClick, bind } = useLongPress({
    onLongPress: () => onLongPress(),
  });
  const lastTouchTapRef = useRef<{ time: number; x: number; y: number }>({
    time: 0,
    x: 0,
    y: 0,
  });
  const lastTouchReactAtRef = useRef<number>(0);
  const touchDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const timeLabel = msg.createdAt?.toDate
    ? msg.createdAt.toDate().toLocaleTimeString('tr-TR', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Şimdi';
  const normalizedUser = viewerUsername.toLowerCase();
  const isViewerMentioned = Boolean(
    channelMsg?.mentions?.includes(normalizedUser) ||
      channelMsg?.mentions?.includes('herkes') ||
      channelMsg?.mentions?.includes('everyone') ||
      new RegExp(`@(?:${normalizedUser}|herkes|everyone)\\b`, 'i').test(msg.content)
  );

  if (authorHidden) {
    return (
      <div
        data-msg-id={msg.id}
        className="px-3 py-1.5 rounded-[var(--orb-radius-md)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] flex items-center justify-between gap-2 text-xs text-[var(--orb-text-muted)]"
      >
        <span className="inline-flex items-center gap-1.5 truncate">
          <Icon icon={EyeOff} size="xs" tone="muted" />
          <span className="truncate">Engellenen veya yok sayılan üyeden gizlenmiş mesaj</span>
        </span>
        <Button variant="ghost" size="sm" onClick={onRevealAuthorHidden}>
          Göster
        </Button>
      </div>
    );
  }

  return (
    <motion.div
      data-msg-id={msg.id}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0, scale: isPressing ? 0.99 : 1 }}
      transition={{ duration: 0.14 }}
      {...bind}
      onPointerDown={(e) => {
        if (e.pointerType === 'touch') {
          touchDownPosRef.current = { x: e.clientX, y: e.clientY };
        }
        bind.onPointerDown(e);
      }}
      onPointerUp={(e) => {
        bind.onPointerUp();
        if (e.pointerType !== 'touch') return;
        const startPos = touchDownPosRef.current;
        touchDownPosRef.current = null;
        if (!doubleTapEnabled || !canReact || isEditing || !startPos) return;
        if (Math.hypot(e.clientX - startPos.x, e.clientY - startPos.y) > 12) return;
        const targetEl = e.target as HTMLElement | null;
        if (targetEl?.closest('button, a, input, textarea, [role="button"]')) return;

        const now = Date.now();
        const prev = lastTouchTapRef.current;
        if (
          now - prev.time < 320 &&
          Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 28
        ) {
          lastTouchTapRef.current = { time: 0, x: 0, y: 0 };
          lastTouchReactAtRef.current = now;
          onReact(doubleTapEmoji);
        } else {
          lastTouchTapRef.current = { time: now, x: e.clientX, y: e.clientY };
        }
      }}
      onClick={() => {
        if (consumeSuppressedClick()) return;
      }}
      onDoubleClick={() => {
        if (Date.now() - lastTouchReactAtRef.current < 500) return;
        if (doubleTapEnabled && canReact && !isEditing) {
          onReact(doubleTapEmoji);
        }
      }}
      className={`group relative flex items-start gap-3 -mx-2 px-2 rounded-[var(--orb-radius-md)] transition-colors select-none md:select-text orbit-no-callout touch-manipulation ${
        grouped ? 'py-0.5' : 'py-1.5 mt-1'
      } ${
        isHighlighted
          ? 'bg-[var(--orb-accent-soft)] ring-1 ring-[var(--orb-accent)]'
          : isPressing
            ? 'bg-[var(--orb-accent-soft)]'
            : isViewerMentioned
              ? 'bg-[var(--orb-warning-soft)] border-l-2 border-[var(--orb-warning-text)] pl-1.5'
              : 'hover:bg-[var(--orb-bg-hover)]'
      }`}
    >
      {grouped ? (
        <div className="w-10 shrink-0 flex items-center justify-center pt-1">
          <span className="text-[10px] text-[var(--orb-text-muted)] tabular-nums opacity-0 group-hover:opacity-100 transition-opacity">
            {timeLabel}
          </span>
        </div>
      ) : (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenUserProfile();
          }}
          className="shrink-0 mt-0.5 cursor-pointer"
          aria-label={`${shownAuthorName} profilini aç`}
        >
          {isOrbitSystemOrBot ? (
            <OrbitBotAvatar size="md" />
          ) : (
            <span className="relative inline-flex">
              <OrbitAvatar
                avatarId={shownAuthorAvatarId}
                customUrl={shownAuthorCustomAvatarUrl}
                displayName={shownAuthorName}
                size="md"
              />
              {shownAuthorStatus && (
                <span
                  title={ORBIT_STATUS_META[shownAuthorStatus].label}
                  className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[var(--orb-bg-primary)] ${
                    ORBIT_STATUS_META[shownAuthorStatus].dotClass
                  }`}
                />
              )}
            </span>
          )}
        </button>
      )}

      <div className="min-w-0 flex-1 space-y-1">
        {msg.forwardedFrom && (
          <div className="text-[11px] text-[var(--orb-text-muted)] inline-flex items-center gap-1 italic">
            <Icon icon={Forward} size="xs" tone="muted" />
            <span>İletildi · {msg.forwardedFrom}</span>
          </div>
        )}

        {channelMsg?.replyPreview && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (channelMsg.replyTargetId && onJumpToReply) {
                onJumpToReply(channelMsg.replyTargetId);
              }
            }}
            className={`text-[11px] text-[var(--orb-text-muted)] flex items-center gap-1.5 pl-2 border-l-2 border-[var(--orb-accent)] text-left max-w-full ${
              channelMsg.replyTargetId ? 'hover:text-[var(--orb-text-primary)] cursor-pointer' : ''
            }`}
          >
            <Icon icon={Reply} size="xs" tone="muted" className="shrink-0" />
            <span className="truncate">{channelMsg.replyPreview}</span>
          </button>
        )}

        {!grouped && (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenUserProfile();
                }}
                style={!isAuthorDeleted && authorColor ? { color: authorColor } : undefined}
                className="text-sm font-semibold text-[var(--orb-text-primary)] hover:underline cursor-pointer truncate"
              >
                {shownAuthorName}
              </button>
              {isOrbitSystemOrBot && (
                <span className="inline-flex items-center gap-1 shrink-0">
                  <OrbitVerifiedBadge variant="official" size="xs" />
                  <Badge tone="accent" size="sm">
                    ORBIT BOT
                  </Badge>
                </span>
              )}
              <span className="text-[11px] text-[var(--orb-text-muted)] tabular-nums shrink-0">
                {timeLabel}
              </span>
              {channelMsg?.pinned && (
                <Icon icon={Pin} size="xs" tone="warning" className="shrink-0" />
              )}
              {isBookmarked && (
                <Icon icon={Bookmark} size="xs" tone="accent" className="shrink-0" />
              )}
            </div>

            {/* Quick Inline Message Actions */}
            <div className="flex items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity orbit-surface rounded-[var(--orb-radius-sm)] px-1 py-0.5 shrink-0">
              {canReact && (
                <button
                  type="button"
                  onClick={onOpenEmojiPicker}
                  className="p-1 rounded text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
                  title="Emoji tepkisi seç"
                  aria-label="Emoji tepkisi seç"
                >
                  <Icon icon={SmilePlus} size="xs" />
                </button>
              )}
              {channelMsg && canReply && onReply && (
                <button
                  type="button"
                  onClick={onReply}
                  className="p-1 rounded text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
                  title="Yanıtla"
                  aria-label="Yanıtla"
                >
                  <Icon icon={Reply} size="xs" />
                </button>
              )}
              {channelMsg && canOpenThread && onOpenThread && (
                <button
                  type="button"
                  onClick={onOpenThread}
                  className="p-1 rounded text-[var(--orb-text-muted)] hover:text-[var(--orb-accent-text)] cursor-pointer"
                  title="Alt Konu"
                  aria-label="Alt Konu"
                >
                  <Icon icon={MessageSquareText} size="xs" />
                </button>
              )}
              {onForward && (
                <button
                  type="button"
                  onClick={onForward}
                  className="p-1 rounded text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
                  title="İlet"
                  aria-label="Mesajı ilet"
                >
                  <Icon icon={Forward} size="xs" />
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={onStartEdit}
                  className="p-1 rounded text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
                  title="Düzenle"
                  aria-label="Mesajı düzenle"
                >
                  <Icon icon={Pencil} size="xs" />
                </button>
              )}
              {channelMsg && onTogglePin && canPin && (
                <button
                  type="button"
                  onClick={onTogglePin}
                  className={`p-1 rounded cursor-pointer ${
                    channelMsg.pinned
                      ? 'text-[var(--orb-warning-text)]'
                      : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-warning-text)]'
                  }`}
                  title={channelMsg.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}
                  aria-label="Sabitle"
                >
                  <Icon icon={Pin} size="xs" />
                </button>
              )}
              {canDelete && (
                <button
                  type="button"
                  onClick={onDelete}
                  className="p-1 rounded text-[var(--orb-text-muted)] hover:text-[var(--orb-danger-text)] cursor-pointer"
                  title="Mesajı sil"
                  aria-label="Sil"
                >
                  <Icon icon={Trash2} size="xs" />
                </button>
              )}
            </div>
          </div>
        )}

        {grouped && (
          <div className="hidden md:flex items-center gap-0.5 absolute right-2 -top-3 z-[var(--orb-z-sticky)] opacity-0 group-hover:opacity-100 transition-opacity orbit-surface rounded-[var(--orb-radius-sm)] px-1 py-0.5 shadow-[var(--orb-shadow-2)]">
            {canReact && (
              <button
                type="button"
                onClick={onOpenEmojiPicker}
                className="p-1 rounded text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
                title="Emoji tepkisi seç"
                aria-label="Emoji tepkisi seç"
              >
                <Icon icon={SmilePlus} size="xs" />
              </button>
            )}
            {channelMsg && canReply && onReply && (
              <button
                type="button"
                onClick={onReply}
                className="p-1 rounded text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
                title="Yanıtla"
                aria-label="Yanıtla"
              >
                <Icon icon={Reply} size="xs" />
              </button>
            )}
            {channelMsg && canOpenThread && onOpenThread && (
              <button
                type="button"
                onClick={onOpenThread}
                className="p-1 rounded text-[var(--orb-text-muted)] hover:text-[var(--orb-accent-text)] cursor-pointer"
                title="Alt Konu"
                aria-label="Alt Konu"
              >
                <Icon icon={MessageSquareText} size="xs" />
              </button>
            )}
            {onForward && (
              <button
                type="button"
                onClick={onForward}
                className="p-1 rounded text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
                title="İlet"
                aria-label="Mesajı ilet"
              >
                <Icon icon={Forward} size="xs" />
              </button>
            )}
            {canEdit && (
              <button
                type="button"
                onClick={onStartEdit}
                className="p-1 rounded text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
                title="Düzenle"
                aria-label="Mesajı düzenle"
              >
                <Icon icon={Pencil} size="xs" />
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={onDelete}
                className="p-1 rounded text-[var(--orb-text-muted)] hover:text-[var(--orb-danger-text)] cursor-pointer"
                title="Mesajı sil"
                aria-label="Sil"
              >
                <Icon icon={Trash2} size="xs" />
              </button>
            )}
          </div>
        )}

        {isEditing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSaveEdit();
            }}
            className="space-y-1.5 pt-0.5"
          >
            <Input
              size="sm"
              autoFocus
              value={editingDraft}
              onChange={(e) => onChangeEditingDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  onCancelEdit();
                }
              }}
              aria-label="Mesajı düzenle"
            />
            <div className="flex items-center gap-2 text-[11px] text-[var(--orb-text-muted)]">
              <button
                type="submit"
                className="text-[var(--orb-accent-text)] hover:underline font-semibold cursor-pointer"
              >
                Kaydet (Enter)
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={onCancelEdit}
                className="hover:text-[var(--orb-text-primary)] cursor-pointer"
              >
                İptal (Esc)
              </button>
            </div>
          </form>
        ) : spoilerHidden ? (
          <button
            type="button"
            onClick={onRevealSpoiler}
            className="px-3 py-1.5 rounded-[var(--orb-radius-sm)] bg-[var(--orb-bg-primary)] border border-[var(--orb-border-subtle)] text-xs text-[var(--orb-text-muted)] inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--orb-bg-hover)]"
          >
            <Icon icon={Eye} size="xs" tone="muted" />
            <span>Spoiler içeriği görmek için dokun</span>
          </button>
        ) : (
          <div className="space-y-1.5">
            {msg.content.trim().length > 0 && (
              <div>
                <OrbitMarkdown
                  content={msg.content}
                  currentUsername={viewerUsername}
                  serverEmojis={serverEmojis}
                  showEmbeds={showEmbeds}
                  openLinksInApp={openLinksInApp}
                  linkWarning={linkWarning}
                  onMentionClick={onMentionClick}
                />
                {msg.editedAt && (
                  <span className="text-[10px] text-[var(--orb-text-muted)] ml-1">(düzenlendi)</span>
                )}
              </div>
            )}

            {msg.attachmentUrl && msg.attachmentType === 'image' && (
              <button
                type="button"
                onClick={() => onOpenImageLightbox(msg.attachmentUrl!, msg.attachmentName)}
                className="block text-left rounded-[var(--orb-radius-lg)] overflow-hidden border border-[var(--orb-border-subtle)] hover:border-[var(--orb-accent)] transition-colors cursor-pointer bg-[var(--orb-bg-primary)] max-w-[320px]"
              >
                <img
                  src={msg.attachmentUrl}
                  alt={msg.attachmentName || 'Paylaşılan fotoğraf'}
                  referrerPolicy="no-referrer"
                  className="max-w-[320px] max-h-[260px] object-cover"
                />
                {showImageDescriptions && msg.attachmentName && (
                  <span className="block px-2.5 py-1 text-[11px] text-[var(--orb-text-muted)] bg-[var(--orb-bg-dock)] border-t border-[var(--orb-border-subtle)] truncate">
                    {msg.attachmentName}
                  </span>
                )}
              </button>
            )}

            {msg.attachmentUrl && msg.attachmentType === 'gif' && (
              dataSaverMode && !msg.attachmentUrl.startsWith('gif://') && !loadSaverGif ? (
                <button
                  type="button"
                  onClick={() => setLoadSaverGif(true)}
                  className="px-3 py-2 rounded-[var(--orb-radius-md)] orbit-surface hover:border-[var(--orb-accent)] text-xs text-[var(--orb-text-muted)] inline-flex items-center gap-2 cursor-pointer"
                >
                  <Icon icon={Film} size="xs" tone="accent" />
                  <span>Veri Tasarrufu Açık · GIF&apos;i Yükle ({msg.attachmentName || 'GIF'})</span>
                </button>
              ) : (
                <OrbitAnimatedGif
                  url={msg.attachmentUrl}
                  name={msg.attachmentName}
                  onClick={
                    msg.attachmentUrl.startsWith('gif://')
                      ? undefined
                      : () => onOpenImageLightbox(msg.attachmentUrl!, msg.attachmentName || 'Paylaşılan GIF')
                  }
                />
              )
            )}

            {msg.attachmentUrl && msg.attachmentType === 'voice' && (
              <OrbitVoicePlayer
                url={msg.attachmentUrl}
                durationSec={msg.attachmentDurationSec || 0}
                waveform={msg.attachmentWaveform}
                name={msg.attachmentName}
              />
            )}
          </div>
        )}

        {channelMsg && (channelMsg.threadCount || 0) > 0 && onOpenThread && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenThread();
            }}
            className="mt-1 px-2.5 py-1 rounded-[var(--orb-radius-md)] orbit-surface hover:border-[var(--orb-accent)] text-[11px] font-semibold text-[var(--orb-accent-text)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Icon icon={MessageSquareText} size="xs" tone="accent" />
            <span>
              Alt Konu · {channelMsg.threadCount} yanıt {channelMsg.threadClosed ? '(Kapalı)' : '→'}
            </span>
          </button>
        )}

        {showReactions && msg.reactions && Object.keys(msg.reactions).length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {Object.entries(msg.reactions)
              .sort(([aKey, aCnt], [bKey, bCnt]) => (bCnt - aCnt) || aKey.localeCompare(bKey))
              .map(([emoji, count]) => {
              const reactedByViewer = Boolean(msg.reactionUsers?.[emoji]?.includes(viewerUid));
              const customName =
                emoji.startsWith(':') && emoji.endsWith(':') ? emoji.slice(1, -1) : null;
              const customEmoji = customName ? emojiMap.get(customName) : undefined;
              return (
                <button
                  key={emoji}
                  type="button"
                  disabled={!canReact}
                  onClick={() => canReact && onReact(emoji)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    onOpenReactionInspect();
                  }}
                  className={`px-2 py-0.5 rounded-[var(--orb-radius-sm)] text-xs inline-flex items-center gap-1 tabular-nums transition-colors ${
                    canReact ? 'cursor-pointer' : 'cursor-default opacity-80'
                  } ${
                    reactedByViewer
                      ? 'bg-[var(--orb-accent-soft)] border border-[var(--orb-accent)] text-[var(--orb-text-primary)]'
                      : 'orbit-surface hover:border-[var(--orb-accent)]'
                  }`}
                >
                  {customEmoji ? (
                    <img
                      src={customEmoji.imageUrl}
                      alt={emoji}
                      className="w-4 h-4 object-contain"
                    />
                  ) : (
                    <span>{emoji}</span>
                  )}
                  <span className="text-[11px] text-[var(--orb-text-muted)]">{count}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={onOpenReactionInspect}
              className="text-[10px] text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] px-1 cursor-pointer"
              title="Tepkileri Görüntüle"
            >
              Kimler?
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
}

export function ChannelStage({
  profile,
  serverId,
  serverName,
  serverVerified = false,
  isOfficialServer = false,
  serverMeta = null,
  channel,
  dmThread,
  members,
  roles = [],
  serverEmojis = [],
  notesMap = {},
  bookmarkedMessageIds = [],
  allJoinedServers = [],
  dmThreadsList = [],
  canSubscribeServerChannel = true,
  canSendMessages = true,
  canManageMessages = false,
  canConnectVoice = true,
  canShareScreen = true,
  canMentionEveryone = false,
  canAttachFiles = true,
  canEmbedLinks = true,
  canAddReactions = true,
  canCreateThreads = true,
  canPinMessages,
  canDeleteOthersMessages,
  isFavorite,
  onToggleFavorite,
  onOpenChannelSettings,
  onOpenUserProfile,
  onToggleMembersDrawer,
  showMembersDrawer,
  onOpenMobileMenu,
  onOpenDmDirectory,
  onOpenExplore,
  onOpenBookmarksDrawer,
  onPinnedMessagesChange,
  onToast,
  voiceConnectedChannelId,
  voiceConnectedAtMs,
  voiceMuted,
  voiceDeafened,
  liveMicLevel = 0,
  liveIsSpeaking = false,
  inputDevices = [],
  outputDevices = [],
  micError = null,
  voiceCameraStream = null,
  voiceScreenStream = null,
  voiceCameraError = null,
  voiceScreenShareError = null,
  voiceRemotePeers = {},
  isPushToTalkPressed = false,
  onSetPushToTalkPressed,
  onToggleVoiceCamera,
  onStopVoiceCamera,
  onToggleVoiceScreenShare,
  onStopVoiceScreenShare,
  onToggleVoiceJoin,
  onToggleVoiceMute,
  onToggleVoiceDeafen,
  onDisconnectVoice,
  onStartDirectCall,
  onReportMessage,
}: {
  profile: UserPublicProfile;
  serverId: string | null;
  serverName?: string;
  serverVerified?: boolean;
  isOfficialServer?: boolean;
  serverMeta?: OrbitServer | null;
  channel: ServerChannelItem | null;
  dmThread: DmThreadItem | null;
  members: ServerMemberItem[];
  roles?: ServerRoleItem[];
  serverEmojis?: ServerEmojiItem[];
  notesMap?: Record<string, UserPersonalNote>;
  bookmarkedMessageIds?: string[];
  allJoinedServers?: JoinedServerRef[];
  dmThreadsList?: DmThreadItem[];
  canSubscribeServerChannel?: boolean;
  canSendMessages?: boolean;
  canManageMessages?: boolean;
  canConnectVoice?: boolean;
  canShareScreen?: boolean;
  canMentionEveryone?: boolean;
  canAttachFiles?: boolean;
  canEmbedLinks?: boolean;
  canAddReactions?: boolean;
  canCreateThreads?: boolean;
  canPinMessages?: boolean;
  canDeleteOthersMessages?: boolean;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onOpenChannelSettings: () => void;
  onOpenUserProfile: (uid: string) => void;
  onToggleMembersDrawer: () => void;
  showMembersDrawer: boolean;
  onOpenMobileMenu?: () => void;
  onOpenDmDirectory?: () => void;
  onOpenExplore?: () => void;
  onOpenBookmarksDrawer?: () => void;
  onPinnedMessagesChange?: (pins: ChannelMessageItem[]) => void;
  onToast?: (msg: string) => void;
  voiceConnectedChannelId: string | null;
  voiceConnectedAtMs?: number | null;
  voiceMuted: boolean;
  voiceDeafened: boolean;
  liveMicLevel?: number;
  liveIsSpeaking?: boolean;
  inputDevices?: VoiceDeviceOption[];
  outputDevices?: VoiceDeviceOption[];
  micError?: string | null;
  voiceCameraStream?: MediaStream | null;
  voiceScreenStream?: MediaStream | null;
  voiceCameraError?: string | null;
  voiceScreenShareError?: string | null;
  voiceRemotePeers?: Record<string, VoiceRemotePeerMedia>;
  isPushToTalkPressed?: boolean;
  onSetPushToTalkPressed?: (pressed: boolean) => void;
  onToggleVoiceCamera?: () => void;
  onStopVoiceCamera?: () => void;
  onToggleVoiceScreenShare?: () => void;
  onStopVoiceScreenShare?: () => void;
  onToggleVoiceJoin: (channelId: string) => void;
  onToggleVoiceMute: () => void;
  onToggleVoiceDeafen: () => void;
  onDisconnectVoice: () => void;
  onStartDirectCall?: (peer: UserPublicProfile, mode: 'voice' | 'video', dmThreadId: string) => void;
  onReportMessage?: (msg: ChannelMessageItem | DmMessageItem) => void;
}) {
  const { settings, updateSettings } = useOrbitSettings();
  const [messages, setMessages] = useState<ChannelMessageItem[]>([]);
  const [dmMessages, setDmMessages] = useState<DmMessageItem[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(true);
  const [composerText, setComposerText] = useState('');
  const [markSpoiler, setMarkSpoiler] = useState(false);
  const [markAdminNotice, setMarkAdminNotice] = useState(false);
  const [replyTo, setReplyTo] = useState<ChannelMessageItem | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [activeThreadMessageId, setActiveThreadMessageId] = useState<string | null>(null);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({});
  const [revealedHiddenMsgs, setRevealedHiddenMsgs] = useState<Record<string, boolean>>({});
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [unreadAfterMsgId, setUnreadAfterMsgId] = useState<string | null>(null);
  const [lastSentByChannel, setLastSentByChannel] = useState<Record<string, number>>(() => {
    try {
      const raw = window.localStorage.getItem(`orbit_slowmode_${profile.uid}`);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as Record<string, number>;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });
  const [slowmodeNowTick, setSlowmodeNowTick] = useState(() => Date.now());
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [pickerMode, setPickerMode] = useState<'closed' | 'emoji' | 'sticker' | 'gif'>('closed');
  const [isSending, setIsSending] = useState(false);
  const isSendingRef = useRef(false);
  const [reactionTargetMsg, setReactionTargetMsg] = useState<
    ChannelMessageItem | DmMessageItem | null
  >(null);
  const [inspectReactionsMsg, setInspectReactionsMsg] = useState<
    ChannelMessageItem | DmMessageItem | null
  >(null);
  const [forwardMsg, setForwardMsg] = useState<ChannelMessageItem | DmMessageItem | null>(null);
  const [forwardServerId, setForwardServerId] = useState<string>('');
  const [forwardChannels, setForwardChannels] = useState<ServerChannelItem[]>([]);
  const [forwardSearch, setForwardSearch] = useState('');
  const [forwardingBusy, setForwardingBusy] = useState(false);
  const [reminderMsg, setReminderMsg] = useState<ChannelMessageItem | DmMessageItem | null>(null);
  const [reminderDate, setReminderDate] = useState('');
  const [reminderTime, setReminderTime] = useState('');
  const [reminderNote, setReminderNote] = useState('');
  const [reminderError, setReminderError] = useState<string | null>(null);
  const [reminderBusy, setReminderBusy] = useState(false);
  const [appTargetMsg, setAppTargetMsg] = useState<ChannelMessageItem | DmMessageItem | null>(null);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [pendingAttachment, setPendingAttachment] = useState<MessageAttachmentInput | null>(null);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; name?: string } | null>(null);
  const [showPins, setShowPins] = useState(false);
  const [contextMessage, setContextMessage] = useState<ChannelMessageItem | DmMessageItem | null>(null);
  const [editingDoubleTapEmoji, setEditingDoubleTapEmoji] = useState(false);
  const [scrollMetrics, setScrollMetrics] = useState({ scrollTop: 0, viewportHeight: 640 });
  const [showJumpToBottom, setShowJumpToBottom] = useState(false);
  const [composerCaretPos, setComposerCaretPos] = useState(0);
  const [expandedStream, setExpandedStream] = useState<{
    stream: MediaStream;
    label: string;
    badge: string;
    isLocalScreen?: boolean;
    mirror?: boolean;
    muted?: boolean;
  } | null>(null);
  const [revealedPreviewStreams, setRevealedPreviewStreams] = useState<Record<string, boolean>>({});
  const feedRef = useRef<HTMLDivElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const composerSelectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });
  const composerTextRef = useRef(composerText);
  composerTextRef.current = composerText;
  const expandedVideoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const voiceRecorder = useVoiceMessageRecorder();
  const dmPeerUidForHook = dmThread
    ? dmThread.participantUids.find((u) => u !== profile.uid) || dmThread.participantUids[0]
    : null;
  const dmPeerMetaForHook =
    dmPeerUidForHook && dmThread ? dmThread.participantProfiles[dmPeerUidForHook] : null;
  const isDmPeerDeleted = useDeletedUserFlag(dmPeerUidForHook, dmPeerMetaForHook?.displayName);

  const syncComposerCaret = (el: HTMLInputElement | null) => {
    if (!el) return;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    composerSelectionRef.current = { start, end };
    setComposerCaretPos(start);
  };

  const screenStream = voiceScreenStream;
  const screenShareError = voiceScreenShareError;
  const stopScreenShare = () => {
    onStopVoiceScreenShare?.();
  };
  const handleToggleScreenShare = () => {
    onToggleVoiceScreenShare?.();
  };

  const effectiveCanPin = canPinMessages ?? canManageMessages;
  const effectiveCanDeleteOthers = canDeleteOthersMessages ?? canManageMessages;
  const effectiveCanAttach = Boolean(dmThread || canAttachFiles);
  const effectiveCanReact = Boolean(dmThread || canAddReactions);
  const effectiveCanThread = Boolean(!dmThread && canCreateThreads);
  const effectiveShowEmbeds =
    !settings.chat.dataSaverMode &&
    settings.chat.showEmbeds &&
    Boolean(dmThread || canEmbedLinks);
  const slowmodeSeconds = !dmThread && channel?.slowmodeSeconds ? channel.slowmodeSeconds : 0;
  const lastSentInCurrentChannel = channel ? lastSentByChannel[channel.id] : undefined;
  const remainingSlowmodeSec = !dmThread && channel
    ? getRemainingSlowmodeSeconds(
        lastSentInCurrentChannel,
        slowmodeSeconds,
        canManageMessages
      )
    : 0;

  const isSlowmodeActive = remainingSlowmodeSec > 0;

  useEffect(() => {
    if (!channel || slowmodeSeconds <= 0 || !isSlowmodeActive) return;
    const timer = window.setInterval(() => setSlowmodeNowTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [channel, slowmodeSeconds, isSlowmodeActive]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(`orbit_slowmode_${profile.uid}`);
      if (!raw) {
        setLastSentByChannel({});
        return;
      }
      const parsed = JSON.parse(raw) as Record<string, number>;
      setLastSentByChannel(parsed && typeof parsed === 'object' ? parsed : {});
    } catch {
      setLastSentByChannel({});
    }
  }, [profile.uid]);

  useEffect(() => {
    if (!forwardMsg) return;
    const fallbackSrv = serverId || allJoinedServers[0]?.serverId || '';
    setForwardServerId((prev) => prev || fallbackSrv);
    setForwardSearch('');
  }, [forwardMsg, serverId, allJoinedServers]);

  useEffect(() => {
    if (!reminderMsg) return;
    const d = new Date(Date.now() + 60 * 60 * 1000);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    setReminderDate(`${yyyy}-${mm}-${dd}`);
    setReminderTime(`${hh}:${min}`);
    setReminderNote('');
    setReminderError(null);
  }, [reminderMsg]);

  useEffect(() => {
    if (!forwardMsg || !forwardServerId) {
      setForwardChannels([]);
      return;
    }
    let cancelled = false;
    void getDocs(
      query(collection(db, 'servers', forwardServerId, 'channels'), orderBy('position', 'asc'))
    )
      .then((snap) => {
        if (cancelled) return;
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ServerChannelItem, 'id'>) }))
          .filter((ch) => ch.type !== 'voice');
        setForwardChannels(list);
      })
      .catch(() => {
        if (!cancelled) setForwardChannels([]);
      });
    return () => {
      cancelled = true;
    };
  }, [forwardMsg, forwardServerId]);

  const draftKey = dmThread
    ? getDmDraftKey(dmThread.id)
    : serverId && channel && channel.type !== 'voice'
      ? getChannelDraftKey(serverId, channel.id)
      : '';

  const isInThisVoice = Boolean(
    channel?.type === 'voice' && voiceConnectedChannelId === channel.id
  );

  // Subscribe to Server Channel messages
  useEffect(() => {
    if (!serverId || !channel || channel.type === 'voice' || !canSubscribeServerChannel) {
      setMessages([]);
      setMessagesLoading(false);
      return;
    }
    setMessagesLoading(true);
    const q = query(
      collection(db, 'servers', serverId, 'channels', channel.id, 'messages'),
      orderBy('createdAt', 'asc')
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMessages(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChannelMessageItem, 'id'>) }))
        );
        setMessagesLoading(false);
      },
      (err) => {
        console.error('Channel messages listener error:', err);
        setMessagesLoading(false);
      }
    );
    return () => unsub();
  }, [serverId, channel, canSubscribeServerChannel]);

  useEffect(() => {
    onPinnedMessagesChange?.(messages.filter((m) => m.pinned));
  }, [messages, onPinnedMessagesChange]);

  // Subscribe to DM messages
  useEffect(() => {
    if (!dmThread) {
      setDmMessages([]);
      return;
    }
    setMessagesLoading(true);
    const q = query(
      collection(db, 'dmThreads', dmThread.id, 'messages'),
      where('participantUids', 'array-contains', profile.uid)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<DmMessageItem, 'id'>) }))
          .sort((a, b) => (a.createdAt?.toMillis() || 0) - (b.createdAt?.toMillis() || 0));
        setDmMessages(list);
        setMessagesLoading(false);
      },
      (err) => {
        console.error('DM messages listener error:', err);
        setMessagesLoading(false);
      }
    );
    return () => unsub();
  }, [dmThread, profile.uid]);

  useEffect(() => {
    if (!showJumpToBottom) {
      endRef.current?.scrollIntoView({ behavior: settings.accessibility.reducedMotion ? 'auto' : 'smooth' });
    }
  }, [messages.length, dmMessages.length, showJumpToBottom, settings.accessibility.reducedMotion]);

  useEffect(() => {
    setShowPins(false);
    setPlusMenuOpen(false);
    setPickerMode('closed');
    setReactionTargetMsg(null);
    setPendingAttachment(null);
    setMarkSpoiler(false);
    setMarkAdminNotice(false);
    setReplyTo(null);
    setContextMessage(null);
    setEditingDoubleTapEmoji(false);
    setEditingMessageId(null);
    setEditingDraft('');
    setActiveThreadMessageId(null);
    setShowJumpToBottom(false);
    setExpandedStream(null);
    setRevealedPreviewStreams({});
    composerSelectionRef.current = { start: 0, end: 0 };
    setComposerCaretPos(0);
    setScrollMetrics({ scrollTop: 0, viewportHeight: feedRef.current?.clientHeight || 640 });
    setComposerText(draftKey ? loadDraft(draftKey) : '');
  }, [channel?.id, dmThread?.id, draftKey]);

  useEffect(() => {
    const videoEl = screenVideoRef.current;
    if (videoEl) {
      videoEl.srcObject = screenStream;
      if (screenStream) void videoEl.play().catch(() => undefined);
    }
  }, [screenStream, settings.voice.hideStreamPreviews, revealedPreviewStreams]);

  useEffect(() => {
    const camEl = cameraVideoRef.current;
    if (camEl) {
      camEl.srcObject = voiceCameraStream;
      if (voiceCameraStream) void camEl.play().catch(() => undefined);
    }
  }, [voiceCameraStream, settings.voice.hideStreamPreviews, revealedPreviewStreams]);

  useEffect(() => {
    const el = expandedVideoRef.current;
    if (el && expandedStream) {
      el.srcObject = expandedStream.stream;
      el.muted = Boolean(expandedStream.muted ?? voiceDeafened);
      void el.play().catch(() => undefined);
    }
  }, [expandedStream, voiceDeafened]);

  useEffect(() => {
    if (!expandedStream) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpandedStream(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expandedStream]);

  useEffect(() => {
    if (voiceRecorder.error) {
      onToast?.(voiceRecorder.error);
      voiceRecorder.clearError();
    }
  }, [voiceRecorder, onToast]);

  useEffect(() => {
    if (!draftKey) return;
    saveDraft(draftKey, composerText);
  }, [draftKey, composerText]);

  const handleSaveEditedMessage = async (msg: ChannelMessageItem | DmMessageItem) => {
    const clean = editingDraft.trim();
    if (!clean || clean === msg.content) {
      setEditingMessageId(null);
      setEditingDraft('');
      return;
    }
    setEditingMessageId(null);
    setEditingDraft('');
    try {
      if (dmThread) {
        await editDmMessage({
          threadId: dmThread.id,
          messageId: msg.id,
          content: clean,
        });
      } else if (serverId && channel) {
        await editChannelMessage({
          serverId,
          channelId: channel.id,
          messageId: msg.id,
          content: clean,
          notificationContext: {
            senderProfile: profile,
            serverName,
            channelName: channel.name,
            members: members.map((m) => ({ uid: m.uid, username: m.username })),
          },
        });
      }
    } catch {
      onToast?.('Mesaj güncellenemedi.');
    }
  };

  const handleMentionClick = (handle: string) => {
    const normalized = handle.toLowerCase();
    const matched = members.find((m) => m.username.toLowerCase() === normalized);
    if (matched) {
      onOpenUserProfile(matched.uid);
    }
  };

  const handlePhotoFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setPlusMenuOpen(false);
    setPickerMode('closed');
    setIsCompressingPhoto(true);
    try {
      const processed = await compressImageFileToDataUrl(file);
      const nextAttachment: MessageAttachmentInput = {
        type: processed.isAnimatedGif ? 'gif' : 'image',
        url: processed.dataUrl,
        name: processed.fileName,
      };
      const err = validateAttachmentPayload(nextAttachment);
      if (err) {
        onToast?.(err);
        return;
      }
      setPendingAttachment(nextAttachment);
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Fotoğraf yüklenemedi.');
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  const dispatchOutgoingMessage = async (
    textToSend: string,
    attachmentToSend?: MessageAttachmentInput
  ) => {
    if (!dmThread && !canSendMessages) return;
    if (!dmThread && channel && remainingSlowmodeSec > 0) {
      onToast?.(`Yavaş mod aktif: ${remainingSlowmodeSec} saniye bekle.`);
      throw new Error('slowmode_active');
    }
    if (attachmentToSend && !effectiveCanAttach) {
      onToast?.('Bu kanalda dosya/medya ekleme iznin yok.');
      return;
    }
    const processedText = textToSend.trim()
      ? convertEmoticons(textToSend.trim(), settings.chat.autoConvertEmoticons)
      : '';
    if (!processedText && !attachmentToSend) return;

    if (attachmentToSend) {
      const err = validateAttachmentPayload(attachmentToSend);
      if (err) {
        onToast?.(err);
        return;
      }
    }

    const currentSpoiler = markSpoiler;
    const currentAdminNotice =
      Boolean(markAdminNotice && canManageMessages) ||
      Boolean(canManageMessages && channel?.type === 'rules');
    const currentReply = replyTo;

    if (dmThread) {
      await sendDmMessage({
        threadId: dmThread.id,
        participantUids: dmThread.participantUids,
        profile,
        content: processedText,
        isSpoiler: currentSpoiler,
        attachment: attachmentToSend,
      });
    } else if (serverId && channel) {
      if (!attachmentToSend && processedText.startsWith('/')) {
        const botResult = executeOrbitBotCommand({
          rawText: processedText,
          callerDisplayName: profile.displayName,
          callerUsername: profile.username,
          canManageMessages,
          server: serverMeta,
          channelName: channel.name,
          activeVoiceUsersCount: members.filter((m) => Boolean(m.voiceChannelId)).length,
        });
        if (botResult.matched) {
          if (!botResult.handled || !botResult.replyContent) {
            onToast?.(botResult.error || 'Komut çalıştırılamadı.');
            throw new Error('bot_command_error');
          }
          await sendChannelMessage({
            serverId,
            channelId: channel.id,
            profile,
            content: botResult.replyContent,
            replyPreview:
              botResult.isAdminNotice
                ? undefined
                : `@${profile.username} komut çalıştırdı: ${processedText.slice(0, 80)}`,
            overrideAuthor: {
              displayName: ORBIT_BOT_NAME,
              username: ORBIT_BOT_USERNAME,
              avatarId: ORBIT_BOT_AVATAR_ID,
            },
            initialReactions: botResult.initialReactions,
            notificationContext: {
              serverName,
              channelName: channel.name,
              channelType: channel.type,
              members: members.map((m) => ({ uid: m.uid, username: m.username })),
              isAdminNotice: Boolean(botResult.isAdminNotice),
            },
          });
          return;
        }
      }

      await sendChannelMessage({
        serverId,
        channelId: channel.id,
        profile,
        content: processedText,
        replyTargetId: currentReply?.id,
        replyPreview: currentReply
          ? `${currentReply.authorName}: ${currentReply.content || currentReply.attachmentName || 'Medya eki'}`
          : undefined,
        isSpoiler: currentSpoiler,
        attachment: attachmentToSend,
        notificationContext: {
          serverName,
          channelName: channel.name,
          channelType: channel.type,
          replyTargetAuthorUid: currentReply?.authorUid,
          members: members.map((m) => ({ uid: m.uid, username: m.username })),
          isAdminNotice: currentAdminNotice,
        },
      });
      if (slowmodeSeconds > 0) {
        const nowMs = Date.now();
        setLastSentByChannel((prev) => {
          const next = { ...prev, [channel.id]: nowMs };
          try {
            window.localStorage.setItem(`orbit_slowmode_${profile.uid}`, JSON.stringify(next));
          } catch {
            // ignore storage errors
          }
          return next;
        });
      }
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSendingRef.current) return;
    if (!dmThread && (!canSendMessages || remainingSlowmodeSec > 0)) return;
    const raw = composerText.trim();
    const currentAttachment = pendingAttachment || undefined;
    if (!raw && !currentAttachment) return;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      onToast?.('Bağlantı koptu, taslak mesajın korundu. İnternet gelince tekrar gönder.');
      return;
    }

    const prevSpoiler = markSpoiler;
    const prevAdminNotice = markAdminNotice;
    const prevReply = replyTo;

    isSendingRef.current = true;
    setIsSending(true);
    setComposerText('');
    if (draftKey) clearDraft(draftKey);
    setPendingAttachment(null);
    setMarkSpoiler(false);
    setMarkAdminNotice(false);
    setReplyTo(null);
    setPickerMode('closed');
    setPlusMenuOpen(false);

    try {
      await dispatchOutgoingMessage(raw, currentAttachment);
    } catch (err) {
      setComposerText(raw);
      if (draftKey && raw) saveDraft(draftKey, raw);
      if (currentAttachment) setPendingAttachment(currentAttachment);
      setMarkSpoiler(prevSpoiler);
      setMarkAdminNotice(prevAdminNotice);
      setReplyTo(prevReply);
      if (
        !(err instanceof Error && (err.message === 'slowmode_active' || err.message === 'bot_command_error'))
      ) {
        onToast?.('Mesaj gönderilemedi, içeriğin korundu.');
      }
    } finally {
      isSendingRef.current = false;
      setIsSending(false);
    }
  };

  const handleSendStickerImmediate = async (stickerToken: string) => {
    if (isSendingRef.current) return;
    if (!dmThread && (!canSendMessages || remainingSlowmodeSec > 0)) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      onToast?.('Bağlantı koptu, çevrimdışıyken çıkartma gönderilemez.');
      return;
    }
    isSendingRef.current = true;
    setIsSending(true);
    setPickerMode('closed');
    try {
      await dispatchOutgoingMessage(stickerToken);
    } catch (err) {
      if (!(err instanceof Error && err.message === 'slowmode_active')) {
        onToast?.('Çıkartma gönderilemedi.');
      }
    } finally {
      isSendingRef.current = false;
      setIsSending(false);
    }
  };

  const handleSendGifImmediate = async (gif: { url: string; name: string }) => {
    if (isSendingRef.current) return;
    if (!dmThread && (!canSendMessages || remainingSlowmodeSec > 0)) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      onToast?.('Bağlantı koptu, taslak mesajın korundu.');
      return;
    }
    const raw = composerText.trim();
    isSendingRef.current = true;
    setIsSending(true);
    setComposerText('');
    if (draftKey) clearDraft(draftKey);
    setPendingAttachment(null);
    setMarkSpoiler(false);
    setReplyTo(null);
    setPickerMode('closed');
    try {
      await dispatchOutgoingMessage(raw, {
        type: 'gif',
        url: gif.url,
        name: gif.name,
      });
    } catch {
      setComposerText(raw);
      if (draftKey && raw) saveDraft(draftKey, raw);
      onToast?.('GIF gönderilemedi.');
    } finally {
      isSendingRef.current = false;
      setIsSending(false);
    }
  };

  const handleSendVoiceNote = async () => {
    const note = await voiceRecorder.stopAndExport();
    if (!note) return;
    try {
      await dispatchOutgoingMessage('', {
        type: 'voice',
        url: note.dataUrl,
        name: note.fileName,
        durationSec: note.durationSec,
        waveform: note.waveform,
      });
      setMarkSpoiler(false);
      setReplyTo(null);
    } catch {
      onToast?.('Sesli mesaj gönderilemedi.');
    }
  };

  const handleToggleChannelReaction = async (msg: ChannelMessageItem, emoji: string) => {
    if (!serverId || !channel) return;
    const hadReacted = Boolean(msg.reactionUsers?.[emoji]?.includes(profile.uid));
    const toggled = toggleMessageReaction(msg.reactions, msg.reactionUsers, emoji, profile.uid);
    try {
      await updateChannelMessageActions({
        serverId,
        channelId: channel.id,
        messageId: msg.id,
        reactions: toggled.reactions,
        reactionUsers: toggled.reactionUsers,
      });
      if (!hadReacted && msg.authorUid !== profile.uid) {
        void notifyMessageReaction({
          sender: profile,
          recipientUid: msg.authorUid,
          messageId: msg.id,
          emoji,
          messagePreview: msg.content || msg.attachmentName || 'Medya eki',
          serverId,
          serverName,
          channelId: channel.id,
          channelName: channel.name,
        });
      }
    } catch {
      onToast?.('Tepki güncellenemedi.');
    }
  };

  const handleToggleDmReaction = async (msg: DmMessageItem, emoji: string) => {
    if (!dmThread) return;
    const hadReacted = Boolean(msg.reactionUsers?.[emoji]?.includes(profile.uid));
    const toggled = toggleMessageReaction(msg.reactions, msg.reactionUsers, emoji, profile.uid);
    try {
      await updateDmMessageReactions({
        threadId: dmThread.id,
        messageId: msg.id,
        reactions: toggled.reactions,
        reactionUsers: toggled.reactionUsers,
      });
      if (!hadReacted && msg.authorUid !== profile.uid) {
        void notifyMessageReaction({
          sender: profile,
          recipientUid: msg.authorUid,
          messageId: msg.id,
          emoji,
          messagePreview: msg.content || msg.attachmentName || 'Medya eki',
          dmThreadId: dmThread.id,
        });
      }
    } catch {
      onToast?.('Tepki güncellenemedi.');
    }
  };

  const isTypingActive = composerText.trim().length > 0;

  // VOICE CHANNEL STAGE
  if (channel?.type === 'voice') {
    const voiceMembers = members.filter((m) => m.voiceChannelId === channel.id);

    return (
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <header className="h-12 px-3 sm:px-4 border-b border-[var(--orb-divider)] bg-[var(--orb-bg-surface)]/45 backdrop-blur-sm flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {onOpenMobileMenu && (
              <IconButton
                icon={Menu}
                label="Menüyü aç"
                size="sm"
                onClick={onOpenMobileMenu}
                className="lg:hidden -ml-1"
              />
            )}
            <Icon icon={Volume2} size="md" tone="success" className="shrink-0" />
            {serverVerified && (
              <OrbitVerifiedBadge
                variant={isOfficialServer ? 'official' : 'partner'}
                size="sm"
              />
            )}
            <h2 className="text-sm font-bold text-[var(--orb-text-primary)] truncate">
              {channel.name}
            </h2>
            {isInThisVoice && voiceConnectedAtMs && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--orb-radius-md)] bg-[var(--orb-success-soft)] text-[var(--orb-success-text)] text-[11px] font-semibold shrink-0">
                <Icon icon={Clock} size="xs" tone="success" />
                <VoiceElapsedClock startedAtMs={voiceConnectedAtMs} />
              </span>
            )}
            {channel.topic && (
              <>
                <span className="hidden md:inline-block w-px h-4 bg-[var(--orb-divider)] mx-1" />
                <p className="text-xs text-[var(--orb-text-muted)] truncate hidden md:block">
                  {channel.topic}
                </p>
              </>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <IconButton
              icon={Settings}
              label="Kanal Ayarları"
              size="sm"
              onClick={onOpenChannelSettings}
            />
            <IconButton
              icon={Users}
              label="Üye listesi"
              size="sm"
              active={showMembersDrawer}
              onClick={onToggleMembersDrawer}
            />
          </div>
        </header>

        <ScrollArea className="flex-1 p-3 sm:p-6 pb-24 lg:pb-8">
          <div className="min-h-full w-full flex">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="w-full max-w-2xl m-auto"
            >
              <Card surface="surface" elevation={3} padding="lg" className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[var(--orb-success-text)]">
                    Gürültü Azaltma:{' '}
                    {settings.voice.noiseSuppression === 'krisp'
                      ? 'Krisp Aktif'
                      : settings.voice.noiseSuppression === 'standard'
                        ? 'Standart'
                        : 'Kapalı'}
                  </p>
                  <h3 className="text-xl font-bold text-[var(--orb-text-primary)] mt-1">
                    {channel.name}
                  </h3>
                  <p className="text-xs text-[var(--orb-text-muted)]">
                    Ses Çıkış %{settings.voice.outputVolume} · Giriş:{' '}
                    {settings.voice.inputMode === 'voice_activity' ? 'Ses Etkinliği' : 'Bas-Konuş'}
                  </p>
                  {isInThisVoice && voiceConnectedAtMs && (
                    <p className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--orb-radius-md)] bg-[var(--orb-success-soft)] border border-[var(--orb-success)]/30 text-xs font-semibold text-[var(--orb-success-text)]">
                      <Icon icon={Clock} size="xs" tone="success" />
                      <span>Odada geçen süre:</span>
                      <VoiceElapsedClock startedAtMs={voiceConnectedAtMs} className="font-bold" />
                    </p>
                  )}
                </div>
                <Button
                  variant={isInThisVoice ? 'danger' : 'primary'}
                  leftIcon={isInThisVoice ? PhoneOff : Volume2}
                  disabled={!isInThisVoice && !canConnectVoice}
                  onClick={() =>
                    isInThisVoice ? onDisconnectVoice() : onToggleVoiceJoin(channel.id)
                  }
                  className={
                    !isInThisVoice
                      ? '!bg-[var(--orb-success)] !text-[var(--orb-text-on-success)] hover:opacity-90'
                      : ''
                  }
                >
                  {isInThisVoice
                    ? 'Bağlantıyı Kes'
                    : canConnectVoice
                      ? 'Sese Katıl'
                      : 'Ses İzni Yok'}
                </Button>
              </div>

              {/* Voice Participants Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {voiceMembers.length === 0 ? (
                  <div className="col-span-full py-10 text-center orbit-surface rounded-[var(--orb-radius-lg)] text-xs text-[var(--orb-text-muted)]">
                    Bu sesli odada şu an kimse yok. Katılmak için yukarıdaki butona dokun.
                  </div>
                ) : (
                  voiceMembers.map((m) => {
                    const participantSpeaking =
                      m.uid === profile.uid
                        ? isInThisVoice && !voiceMuted && !voiceDeafened && liveIsSpeaking
                        : !m.voiceMuted && !m.voiceDeafened && Boolean(m.isSpeaking);
                    const participantStartedAtMs =
                      m.uid === profile.uid && isInThisVoice && voiceConnectedAtMs
                        ? voiceConnectedAtMs
                        : typeof m.voiceJoinedAtMs === 'number' && m.voiceJoinedAtMs > 0
                          ? m.voiceJoinedAtMs
                          : null;
                      const isSharingScreen =
                        m.uid === profile.uid
                          ? Boolean(screenStream)
                          : Boolean(voiceRemotePeers[m.uid]?.screenEnabled);
                      return (
                        <button
                          key={m.uid}
                          type="button"
                          onClick={() => onOpenUserProfile(m.uid)}
                          className={`orbit-surface rounded-[var(--orb-radius-lg)] p-4 flex flex-col items-center gap-2.5 transition-colors hover:bg-[var(--orb-bg-hover)] cursor-pointer ${
                            participantSpeaking
                              ? 'ring-2 ring-[var(--orb-success)]'
                              : isSharingScreen
                                ? 'ring-1 ring-[var(--orb-accent)]'
                                : ''
                          }`}
                        >
                          <div className="relative flex items-center justify-center">
                            {participantSpeaking && !settings.accessibility.reducedMotion && (
                              <motion.span
                                aria-hidden="true"
                                initial={{ scale: 1, opacity: 0.7 }}
                                animate={{ scale: [1, 1.24, 1], opacity: [0.65, 0, 0.65] }}
                                transition={{ duration: 1.2, repeat: Infinity, ease: 'easeOut' }}
                                className="absolute inset-0 rounded-full border-2 border-[var(--orb-success)] pointer-events-none"
                              />
                            )}
                            <OrbitAvatar
                              avatarId={m.avatarId}
                              customUrl={
                                m.serverAvatarUrl ||
                                m.customAvatarUrl ||
                                (m.uid === profile.uid ? profile.customAvatarUrl : undefined)
                              }
                              displayName={m.displayName}
                              size="lg"
                              frame={m.avatarFrame}
                            />
                            {(() => {
                              const participantStatus: OrbitPresenceStatus =
                                m.uid === profile.uid ? profile.status : m.status || 'online';
                              return (
                                <span
                                  title={ORBIT_STATUS_META[participantStatus].label}
                                  className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full border-2 border-[var(--orb-bg-surface)] ${
                                    ORBIT_STATUS_META[participantStatus].dotClass
                                  }`}
                                />
                              );
                            })()}
                          </div>
                          <div className="text-center min-w-0 w-full">
                            <p className="text-xs font-semibold text-[var(--orb-text-primary)] truncate">
                              {m.displayName}
                            </p>
                            <p className="text-[10px] text-[var(--orb-text-muted)] inline-flex items-center justify-center gap-1">
                              {m.voiceDeafened ? (
                                <>
                                  <Icon icon={HeadphoneOff} size="xs" tone="danger" />
                                  <span>Sağır</span>
                                </>
                              ) : m.voiceMuted ? (
                                <>
                                  <Icon icon={MicOff} size="xs" tone="danger" />
                                  <span>Susturuldu</span>
                                </>
                              ) : participantSpeaking ? (
                                <span className="text-[var(--orb-success-text)] font-semibold">
                                  Konuşuyor
                                </span>
                              ) : (
                                'Konuşmaya Açık'
                              )}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center justify-center gap-1">
                              {isSharingScreen && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--orb-radius-sm)] bg-[var(--orb-accent-soft)] text-[10px] font-bold text-[var(--orb-accent-text)]">
                                  <Icon icon={MonitorUp} size="xs" tone="accent" className="w-2.5 h-2.5" />
                                  <span>Ekran Paylaşıyor</span>
                                </span>
                              )}
                              {participantStartedAtMs && (
                                <span className="inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded-[var(--orb-radius-sm)] bg-[var(--orb-success-soft)] text-[10px] font-semibold text-[var(--orb-success-text)]">
                                  <Icon icon={Clock} size="xs" tone="success" className="w-2.5 h-2.5" />
                                  <VoiceElapsedClock startedAtMs={participantStartedAtMs} />
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
              </div>

              {isInThisVoice && (
                <div className="space-y-4 pt-4 border-t border-[var(--orb-divider)]">
                  {micError && (
                    <div
                      role="alert"
                      className="rounded-[var(--orb-radius-md)] border border-[var(--orb-danger)] bg-[var(--orb-danger-soft)] px-3 py-2 text-xs text-[var(--orb-danger-text)]"
                    >
                      {micError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Select
                      size="sm"
                      label="Mikrofon Cihazı"
                      aria-label="Ses odası mikrofon cihazı"
                      value={settings.voice.voiceInputDeviceId || ''}
                      onChange={(e) =>
                        void updateSettings((p) => ({
                          ...p,
                          voice: { ...p.voice, voiceInputDeviceId: e.target.value },
                        }))
                      }
                      options={[
                        { value: '', label: 'Varsayılan Mikrofon' },
                        ...inputDevices.map((d) => ({ value: d.deviceId, label: d.label })),
                      ]}
                    />
                    <Select
                      size="sm"
                      label="Çıkış Cihazı"
                      aria-label="Ses odası çıkış cihazı"
                      value={settings.voice.voiceOutputDeviceId || ''}
                      onChange={(e) =>
                        void updateSettings((p) => ({
                          ...p,
                          voice: { ...p.voice, voiceOutputDeviceId: e.target.value },
                        }))
                      }
                      options={[
                        { value: '', label: 'Varsayılan Hoparlör' },
                        ...outputDevices.map((d) => ({ value: d.deviceId, label: d.label })),
                      ]}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[var(--orb-text-muted)]">
                      <span>Canlı Mikrofon Seviyesi</span>
                      <span className="tabular-nums">
                        {voiceDeafened
                          ? 'Sağırlaştırıldı'
                          : voiceMuted
                            ? 'Sessiz'
                            : `%${liveMicLevel}`}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--orb-bg-primary)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--orb-success)] transition-all duration-100"
                        style={{ width: `${liveMicLevel}%` }}
                      />
                    </div>
                  </div>

                  {/* Voice Action Controls */}
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button
                      variant={voiceMuted ? 'danger' : 'secondary'}
                      size="sm"
                      leftIcon={voiceMuted ? MicOff : Mic}
                      onClick={onToggleVoiceMute}
                    >
                      {voiceMuted ? 'Mikrofonu Aç' : 'Sustur'}
                    </Button>

                    <Button
                      variant={voiceDeafened ? 'danger' : 'secondary'}
                      size="sm"
                      leftIcon={voiceDeafened ? HeadphoneOff : Headphones}
                      onClick={onToggleVoiceDeafen}
                    >
                      {voiceDeafened ? 'Kulaklığı Aç' : 'Sağırlaştır'}
                    </Button>

                    {settings.voice.inputMode === 'push_to_talk' && (
                      <Button
                        variant={isPushToTalkPressed ? 'primary' : 'secondary'}
                        size="sm"
                        leftIcon={Mic}
                        onPointerDown={() => onSetPushToTalkPressed?.(true)}
                        onPointerUp={() => onSetPushToTalkPressed?.(false)}
                        onPointerLeave={() => onSetPushToTalkPressed?.(false)}
                        onPointerCancel={() => onSetPushToTalkPressed?.(false)}
                      >
                        {isPushToTalkPressed ? 'Konuşuluyor (Bırak)' : 'Bas-Konuş (Basılı Tut / Space)'}
                      </Button>
                    )}

                    <Button
                      variant={voiceCameraStream ? 'primary' : 'secondary'}
                      size="sm"
                      leftIcon={voiceCameraStream ? VideoOff : Video}
                      onClick={() => onToggleVoiceCamera?.()}
                    >
                      {voiceCameraStream ? 'Kamerayı Kapat' : 'Kamera Aç'}
                    </Button>

                    <Button
                      variant={screenStream ? 'primary' : 'secondary'}
                      size="sm"
                      leftIcon={MonitorUp}
                      disabled={!screenStream && !canShareScreen}
                      onClick={() => handleToggleScreenShare()}
                    >
                      {screenStream
                        ? 'Paylaşımı Durdur'
                        : !canShareScreen
                          ? 'Ekran İzni Yok'
                          : 'Ekran Paylaş'}
                    </Button>
                  </div>

                  {(screenShareError || voiceCameraError) && (
                    <div
                      role="alert"
                      className="rounded-[var(--orb-radius-md)] border border-[var(--orb-danger)] bg-[var(--orb-danger-soft)] px-3 py-2 text-xs text-[var(--orb-danger-text)]"
                    >
                      {screenShareError || voiceCameraError}
                    </div>
                  )}

                  {voiceCameraStream && (
                    <div className="orbit-surface rounded-[var(--orb-radius-lg)] p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--orb-accent-text)] inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                          <span>Senin Kameran Açık</span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          {(!settings.voice.hideStreamPreviews || revealedPreviewStreams['local-cam']) && (
                            <IconButton
                              icon={Maximize2}
                              label="Kamerayı büyüt"
                              size="sm"
                              onClick={() =>
                                setExpandedStream({
                                  stream: voiceCameraStream,
                                  label: `${profile.displayName} (Kameran)`,
                                  badge: 'Kamera',
                                  mirror: true,
                                  muted: true,
                                })
                              }
                            />
                          )}
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => onStopVoiceCamera?.()}
                          >
                            Kamerayı Kapat
                          </Button>
                        </div>
                      </div>
                      {settings.voice.hideStreamPreviews && !revealedPreviewStreams['local-cam'] ? (
                        <div className="text-center py-2 space-y-2">
                          <p className="text-[11px] text-[var(--orb-text-muted)]">
                            Yayın önizlemesi Ses ve Görüntü ayarların gereği gizlendi.
                          </p>
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={Eye}
                            onClick={() =>
                              setRevealedPreviewStreams((prev) => ({ ...prev, 'local-cam': true }))
                            }
                          >
                            Önizlemeyi Göster
                          </Button>
                        </div>
                      ) : (
                        <video
                          ref={cameraVideoRef}
                          autoPlay
                          playsInline
                          muted
                          className="w-full max-h-56 rounded-[var(--orb-radius-md)] bg-black object-cover -scale-x-100 border border-[var(--orb-border-subtle)]"
                        />
                      )}
                    </div>
                  )}

                  {screenStream && (
                    <div className="orbit-surface rounded-[var(--orb-radius-lg)] p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--orb-accent-text)] inline-flex items-center gap-1.5 min-w-0">
                          <span className="w-2 h-2 rounded-full bg-[var(--orb-danger)] animate-pulse shrink-0" />
                          <span className="truncate">
                            Canlı Ekran Paylaşımı:{' '}
                            {screenStream.getVideoTracks()[0]?.label || 'Ekran Akışı'}
                          </span>
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {(!settings.voice.hideStreamPreviews || revealedPreviewStreams['local-screen']) && (
                            <IconButton
                              icon={Maximize2}
                              label="Ekran paylaşımını büyüt"
                              size="sm"
                              onClick={() =>
                                setExpandedStream({
                                  stream: screenStream,
                                  label: screenStream.getVideoTracks()[0]?.label || 'Senin Ekranın',
                                  badge: 'Senin Ekranın',
                                  isLocalScreen: true,
                                  muted: true,
                                })
                              }
                            />
                          )}
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={stopScreenShare}
                          >
                            Durdur
                          </Button>
                        </div>
                      </div>
                      {settings.voice.hideStreamPreviews && !revealedPreviewStreams['local-screen'] ? (
                        <div className="text-center py-2 space-y-2">
                          <p className="text-[11px] text-[var(--orb-text-muted)]">
                            Yayın önizlemesi Ses ve Görüntü ayarların gereği gizlendi.
                          </p>
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={Eye}
                            onClick={() =>
                              setRevealedPreviewStreams((prev) => ({
                                ...prev,
                                'local-screen': true,
                              }))
                            }
                          >
                            Önizlemeyi Göster
                          </Button>
                        </div>
                      ) : (
                        <video
                          ref={screenVideoRef}
                          autoPlay
                          playsInline
                          muted
                          onClick={() =>
                            setExpandedStream({
                              stream: screenStream,
                              label: screenStream.getVideoTracks()[0]?.label || 'Senin Ekranın',
                              badge: 'Senin Ekranın',
                              isLocalScreen: true,
                              muted: true,
                            })
                          }
                          className="w-full max-h-64 rounded-[var(--orb-radius-md)] bg-black object-contain border border-[var(--orb-border-subtle)] cursor-pointer"
                        />
                      )}
                    </div>
                  )}

                  {/* Remote Voice Participants Camera / Screen Share Streams */}
                  {Object.values(voiceRemotePeers).some(
                    (rp) => rp.videoStream && (rp.videoEnabled || rp.screenEnabled)
                  ) && (
                    <div className="space-y-2.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                        Canlı Katılımcı Yayınları
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {Object.values(voiceRemotePeers)
                          .filter((rp) => rp.videoStream && (rp.videoEnabled || rp.screenEnabled))
                          .map((rp) => {
                            const peerMember = voiceMembers.find((m) => m.uid === rp.uid);
                            const peerLabel = peerMember?.displayName || 'Üye';
                            const badgeLabel = rp.screenEnabled ? 'Ekran Paylaşımı' : 'Kamera';
                            const isHidden =
                              settings.voice.hideStreamPreviews && !revealedPreviewStreams[rp.uid];
                            if (isHidden) {
                              return (
                                <div
                                  key={rp.uid}
                                  className="orbit-surface rounded-[var(--orb-radius-lg)] p-4 flex flex-col items-center justify-center gap-2 text-center border border-[var(--orb-border-subtle)]"
                                >
                                  <p className="text-xs font-semibold text-[var(--orb-text-primary)]">
                                    {peerLabel} · {badgeLabel}
                                  </p>
                                  <p className="text-[11px] text-[var(--orb-text-muted)]">
                                    Yayın önizlemesi gizlendi.
                                  </p>
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    leftIcon={Eye}
                                    onClick={() =>
                                      setRevealedPreviewStreams((prev) => ({
                                        ...prev,
                                        [rp.uid]: true,
                                      }))
                                    }
                                  >
                                    Önizlemeyi Göster
                                  </Button>
                                </div>
                              );
                            }
                            return (
                              <RemoteVideoTile
                                key={rp.uid}
                                stream={rp.videoStream!}
                                label={peerLabel}
                                badge={badgeLabel}
                                muted
                                onExpand={() =>
                                  setExpandedStream({
                                    stream: rp.videoStream!,
                                    label: peerLabel,
                                    badge: badgeLabel,
                                    muted: true,
                                  })
                                }
                              />
                            );
                          })}
                      </div>
                    </div>
                  )}

                  {/* Soundboard */}
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                      Ses Paneli (Seviye: %{settings.voice.soundboardVolume})
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {SOUNDBOARD_EFFECTS.map((fx) => (
                        <Button
                          key={fx.id}
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            playOrbitSoundboardTone(fx.freq, settings.voice.soundboardVolume)
                          }
                        >
                          {fx.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </Card>
          </motion.div>
          </div>
        </ScrollArea>

        {/* Fullscreen / Theater Screen Share Viewer */}
        <AnimatePresence>
          {expandedStream && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[var(--orb-z-modal)] bg-black/90 backdrop-blur-sm flex flex-col p-3 sm:p-6"
              onClick={() => setExpandedStream(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center justify-between gap-3 pb-3 text-white shrink-0"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Badge tone="accent" size="sm">
                    {expandedStream.badge}
                  </Badge>
                  <p className="text-sm font-bold truncate">{expandedStream.label}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {expandedStream.isLocalScreen && (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        stopScreenShare();
                        setExpandedStream(null);
                      }}
                    >
                      Paylaşımı Durdur
                    </Button>
                  )}
                  <IconButton
                    icon={Minimize2}
                    label="Tam ekrandan çık"
                    size="sm"
                    onClick={() => setExpandedStream(null)}
                  />
                </div>
              </div>
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex-1 min-h-0 flex items-center justify-center"
              >
                <video
                  ref={expandedVideoRef}
                  autoPlay
                  playsInline
                  muted={Boolean(expandedStream.muted ?? voiceDeafened)}
                  className={`max-w-full max-h-full rounded-[var(--orb-radius-xl)] bg-black object-contain border border-white/15 ${
                    expandedStream.mirror ? '-scale-x-100' : ''
                  }`}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // TEXT CHANNEL OR DM STAGE
  const peerUid = dmThread
    ? dmThread.participantUids.find((u) => u !== profile.uid) || dmThread.participantUids[0]
    : null;
  const peerMeta = peerUid && dmThread ? dmThread.participantProfiles[peerUid] : null;

  const activeMessages = (dmThread ? dmMessages : messages).filter((m) =>
    searchQuery.trim()
      ? m.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.authorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (m.attachmentName || '').toLowerCase().includes(searchQuery.toLowerCase())
      : true
  );

  const pinnedList = messages.filter((m) => m.pinned);
  const activeThreadMessage =
    !dmThread && activeThreadMessageId
      ? messages.find((m) => m.id === activeThreadMessageId) || null
      : null;

  const mentionMatch = !dmThread
    ? extractCaretTriggerToken(composerText, composerCaretPos, '@')
    : null;
  const mentionSuggestions = mentionMatch
    ? (() => {
        const q = mentionMatch.query.toLowerCase();
        const items: { handle: string; label: string; sublabel: string }[] = [];
        if (canMentionEveryone && 'herkes'.startsWith(q)) {
          items.push({
            handle: 'herkes',
            label: '@herkes',
            sublabel: 'Bu kanaldaki herkese bildirim gönder',
          });
        }
        for (const m of members) {
          if (
            m.username.toLowerCase().includes(q) ||
            m.displayName.toLowerCase().includes(q)
          ) {
            items.push({
              handle: m.username,
              label: m.nickname || m.displayName,
              sublabel: `@${m.username}`,
            });
          }
          if (items.length >= 6) break;
        }
        return items;
      })()
    : [];

  const applyMentionSuggestion = (handle: string) => {
    const token = extractCaretTriggerToken(composerTextRef.current, composerCaretPos, '@');
    const snippet = `@${handle} `;
    const res = token
      ? insertTextAtSelection(composerTextRef.current, snippet, token.replaceStart, token.replaceEnd)
      : insertTextAtSelection(
          composerTextRef.current,
          snippet,
          composerSelectionRef.current.start,
          composerSelectionRef.current.end
        );
    setComposerText(res.nextText);
    composerSelectionRef.current = { start: res.nextCaret, end: res.nextCaret };
    setComposerCaretPos(res.nextCaret);
    window.requestAnimationFrame(() => {
      const el = composerInputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(res.nextCaret, res.nextCaret);
    });
  };

  const jumpToMessageById = (targetId: string) => {
    const el = feedRef.current?.querySelector(`[data-msg-id="${targetId}"]`) as HTMLElement | null;
    if (!el) {
      onToast?.('Orijinal mesaj görünür alanda değil.');
      return;
    }
    el.scrollIntoView({ behavior: settings.accessibility.reducedMotion ? 'auto' : 'smooth', block: 'center' });
    setHighlightedMsgId(targetId);
    window.setTimeout(() => {
      setHighlightedMsgId((prev) => (prev === targetId ? null : prev));
    }, 1800);
  };

  const handleForwardToTarget = async (target: {
    type: 'channel' | 'dm';
    serverId?: string;
    channelId?: string;
    dmThread?: DmThreadItem;
  }) => {
    if (!forwardMsg) return;
    setForwardingBusy(true);
    const sourceLabel = dmThread
      ? `DM (${peerMeta?.displayName || forwardMsg.authorName})`
      : `#${channel?.name || 'kanal'}`;
    const attachmentInput: MessageAttachmentInput | undefined = forwardMsg.attachmentUrl
      ? {
          type: forwardMsg.attachmentType || 'image',
          url: forwardMsg.attachmentUrl,
          name: forwardMsg.attachmentName,
          durationSec: forwardMsg.attachmentDurationSec,
          waveform: forwardMsg.attachmentWaveform,
        }
      : undefined;
    try {
      if (target.type === 'channel' && target.serverId && target.channelId) {
        const targetSrv = allJoinedServers.find((s) => s.serverId === target.serverId);
        const targetCh = forwardChannels.find((c) => c.id === target.channelId);
        await sendChannelMessage({
          serverId: target.serverId,
          channelId: target.channelId,
          profile,
          content: forwardMsg.content || '',
          forwardedFrom: `${forwardMsg.authorName} · ${sourceLabel}`,
          isSpoiler: forwardMsg.isSpoiler,
          attachment: attachmentInput,
          notificationContext: {
            serverName: targetSrv?.name,
            channelName: targetCh?.name,
            channelType: targetCh?.type,
          },
        });
      } else if (target.type === 'dm' && target.dmThread) {
        await sendDmMessage({
          threadId: target.dmThread.id,
          participantUids: target.dmThread.participantUids,
          profile,
          content: forwardMsg.content || '',
          forwardedFrom: `${forwardMsg.authorName} · ${sourceLabel}`,
          isSpoiler: forwardMsg.isSpoiler,
          attachment: attachmentInput,
        });
      }
      onToast?.('Mesaj başarıyla iletildi.');
      setForwardMsg(null);
    } catch {
      onToast?.('Mesaj iletilemedi. Hedef izinlerini kontrol edin.');
    } finally {
      setForwardingBusy(false);
    }
  };

  const handleCreateReminderPreset = async (offsetMinutes: number) => {
    if (!reminderMsg) return;
    const noteErr = validateReminderNote(reminderNote);
    if (noteErr) {
      setReminderError(noteErr);
      return;
    }
    setReminderBusy(true);
    setReminderError(null);
    try {
      await createMessageReminder({
        ownerUid: profile.uid,
        sourceType: dmThread ? 'dm' : 'channel',
        serverId: serverId || undefined,
        channelId: channel?.id,
        channelName: dmThread ? peerMeta?.displayName || 'DM' : channel?.name,
        threadId: dmThread?.id,
        messageId: reminderMsg.id,
        authorName: reminderMsg.authorName,
        contentPreview: reminderMsg.content || reminderMsg.attachmentName || 'Medya eki',
        remindAtMs: Date.now() + offsetMinutes * 60 * 1000,
        customNote: reminderNote.trim() || undefined,
      });
      onToast?.(
        `Hatırlatıcı kuruldu (${
          offsetMinutes >= 60 ? `${Math.round(offsetMinutes / 60)} saat` : `${offsetMinutes} dk`
        } sonra).`
      );
      setReminderMsg(null);
    } catch {
      onToast?.('Hatırlatıcı oluşturulamadı.');
    } finally {
      setReminderBusy(false);
    }
  };

  const handleCreateCustomReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reminderMsg) return;
    if (!reminderDate || !reminderTime) {
      setReminderError('Lütfen tarih ve saat seç.');
      return;
    }
    const noteErr = validateReminderNote(reminderNote);
    if (noteErr) {
      setReminderError(noteErr);
      return;
    }
    const targetMs = new Date(`${reminderDate}T${reminderTime}:00`).getTime();
    if (!Number.isFinite(targetMs) || targetMs <= Date.now() + 15_000) {
      setReminderError('Hatırlatıcı zamanı şu andan ileri bir tarih/saat olmalıdır.');
      return;
    }
    setReminderBusy(true);
    setReminderError(null);
    try {
      await createMessageReminder({
        ownerUid: profile.uid,
        sourceType: dmThread ? 'dm' : 'channel',
        serverId: serverId || undefined,
        channelId: channel?.id,
        channelName: dmThread ? peerMeta?.displayName || 'DM' : channel?.name,
        threadId: dmThread?.id,
        messageId: reminderMsg.id,
        authorName: reminderMsg.authorName,
        contentPreview: reminderMsg.content || reminderMsg.attachmentName || 'Medya eki',
        remindAtMs: targetMs,
        customNote: reminderNote.trim() || undefined,
      });
      onToast?.(
        `Özel hatırlatıcı kuruldu: ${new Date(targetMs).toLocaleString('tr-TR', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })}`
      );
      setReminderMsg(null);
    } catch {
      onToast?.('Özel hatırlatıcı oluşturulamadı.');
    } finally {
      setReminderBusy(false);
    }
  };

  const emojiMatch = extractCaretTriggerToken(composerText, composerCaretPos, ':');
  const customEmojiSuggestions =
    emojiMatch && serverEmojis.length > 0 && settings.chat.showEmojiSuggestions
      ? serverEmojis
          .filter((em) => em.name.includes(emojiMatch.query.toLowerCase()))
          .slice(0, 6)
      : [];
  const stickerSuggestions =
    emojiMatch && settings.chat.stickersInAutocomplete
      ? ORBIT_STICKERS.filter((st) => {
          const q = emojiMatch.query.toLowerCase();
          return (
            st.id.includes(q) ||
            st.label.toLowerCase().includes(q) ||
            st.keywords.some((k) => k.toLowerCase().includes(q))
          );
        }).slice(0, 4)
      : [];

  const applyAutocompleteToken = (tokenText: string) => {
    const match = extractCaretTriggerToken(composerTextRef.current, composerCaretPos, ':');
    const snippet = `${tokenText} `;
    const res = match
      ? insertTextAtSelection(composerTextRef.current, snippet, match.replaceStart, match.replaceEnd)
      : insertTextAtSelection(
          composerTextRef.current,
          snippet,
          composerSelectionRef.current.start,
          composerSelectionRef.current.end
        );
    setComposerText(res.nextText);
    composerSelectionRef.current = { start: res.nextCaret, end: res.nextCaret };
    setComposerCaretPos(res.nextCaret);
    window.requestAnimationFrame(() => {
      const el = composerInputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(res.nextCaret, res.nextCaret);
    });
  };

  const slashMatch = !dmThread ? composerText.match(/^\/([a-zçğıöşüA-ZÇĞİÖŞÜ0-9_-]*)$/) : null;
  const slashCommandSuggestions = slashMatch
    ? ORBIT_BOT_COMMANDS.filter((cmd) => {
        if (cmd.adminOnly && !canManageMessages) return false;
        const normalizedQuery = slashMatch[1]
          .toLowerCase()
          .replace(/ı/g, 'i')
          .replace(/ğ/g, 'g')
          .replace(/ü/g, 'u')
          .replace(/ş/g, 's')
          .replace(/ö/g, 'o')
          .replace(/ç/g, 'c');
        return cmd.name.startsWith(normalizedQuery);
      })
    : [];

  const applySlashCommandSuggestion = (cmdName: string) => {
    const needsArgs = cmdName === 'anket' || cmdName === 'duyuru';
    setComposerText(needsArgs ? `/${cmdName} ` : `/${cmdName}`);
    composerInputRef.current?.focus();
  };

  const messageContextItems: ContextActionItem[] = contextMessage
    ? (() => {
        const isDm = Boolean(dmThread);
        const channelMsg = !isDm ? (contextMessage as ChannelMessageItem) : null;
        const dmMsg = isDm ? (contextMessage as DmMessageItem) : null;
        const isAuthor = contextMessage.authorUid === profile.uid;
        const canDeleteTarget = isAuthor || (!isDm && effectiveCanDeleteOthers);
        const authorHandle = channelMsg?.authorUsername || peerMeta?.username || '';
        const isBookmarkedMsg = bookmarkedMessageIds.includes(contextMessage.id);
        const copyLinkUrl = `https://orbitsohbet.com/channels/${serverId || '@me'}/${channel?.id || dmThread?.id || 'genel'}/${contextMessage.id}`;

        return [
          // Group 1: Edit, Reply, Forward, Thread
          ...(isAuthor
            ? [
                {
                  id: 'edit',
                  group: 'primary',
                  label: 'Mesajı Düzenle',
                  icon: <Pencil className="w-[18px] h-[18px]" />,
                  onClick: () => {
                    setEditingMessageId(contextMessage.id);
                    setEditingDraft(contextMessage.content);
                  },
                },
              ]
            : []),
          ...(channelMsg && canSendMessages
            ? [
                {
                  id: 'reply',
                  group: 'primary',
                  label: 'Yanıtla',
                  icon: <Reply className="w-[18px] h-[18px]" />,
                  onClick: () => setReplyTo(channelMsg),
                },
              ]
            : []),
          {
            id: 'forward',
            group: 'primary',
            label: 'İlet',
            icon: <Forward className="w-[18px] h-[18px]" />,
            onClick: () => setForwardMsg(contextMessage),
          },
          ...(channelMsg && (effectiveCanThread || (channelMsg.threadCount || 0) > 0)
            ? [
                {
                  id: 'thread',
                  group: 'primary',
                  label:
                    (channelMsg.threadCount || 0) > 0
                      ? 'Alt Başlığı Aç'
                      : 'Alt Başlık Oluştur',
                  icon: <Spool className="w-[18px] h-[18px]" />,
                  onClick: () => setActiveThreadMessageId(channelMsg.id),
                },
              ]
            : []),

          // Group 2: Utilities, Pin, Bookmark, Reminders, Apps, Mention, Links & ID
          {
            id: 'copy',
            group: 'utility',
            label: 'Metni Kopyala',
            icon: <Copy className="w-[18px] h-[18px]" />,
            onClick: () => {
              void navigator.clipboard?.writeText(
                contextMessage.content || contextMessage.attachmentName || ''
              );
              onToast?.('Mesaj içeriği panoya kopyalandı.');
            },
          },
          {
            id: 'mark-unread',
            group: 'utility',
            label: 'Okunmadı Olarak İşaretle',
            icon: <MessageSquareDot className="w-[18px] h-[18px]" />,
            onClick: () => {
              setUnreadAfterMsgId(contextMessage.id);
              onToast?.('Okunmamış ayracı eklendi.');
            },
          },
          ...(channelMsg && effectiveCanPin
            ? [
                {
                  id: 'pin',
                  group: 'utility',
                  label: channelMsg.pinned ? 'Sabitlemeyi Kaldır' : 'Mesajı Sabitle',
                  icon: <Pin className="w-[18px] h-[18px]" />,
                  tone: channelMsg.pinned ? ('amber' as const) : ('default' as const),
                  onClick: () => {
                    if (serverId && channel) {
                      void updateChannelMessageActions({
                        serverId,
                        channelId: channel.id,
                        messageId: channelMsg.id,
                        pinned: !channelMsg.pinned,
                      });
                      onToast?.(
                        channelMsg.pinned ? 'Sabitleme kaldırıldı.' : 'Mesaj kanala sabitlendi.'
                      );
                    }
                  },
                },
              ]
            : []),
          {
            id: 'bookmark',
            group: 'utility',
            label: isBookmarkedMsg ? 'İşareti Kaldır' : 'Mesajı İşaretle',
            icon: (
              <Bookmark
                className={`w-[18px] h-[18px] ${isBookmarkedMsg ? 'fill-current' : ''}`}
              />
            ),
            tone: isBookmarkedMsg ? ('accent' as const) : ('default' as const),
            onClick: () => {
              if (isBookmarkedMsg) {
                void deleteUserBookmark(profile.uid, `bmk-${contextMessage.id.slice(0, 64)}`)
                  .then(() => onToast?.('Mesaj kaydedilenlerden kaldırıldı.'))
                  .catch(() => onToast?.('İşaret kaldırılamadı.'));
                return;
              }
              void saveUserBookmark({
                ownerUid: profile.uid,
                sourceType: isDm ? 'dm' : 'channel',
                serverId: serverId || undefined,
                channelId: channel?.id,
                channelName: isDm ? peerMeta?.displayName || 'DM' : channel?.name,
                threadId: dmThread?.id,
                messageId: contextMessage.id,
                authorName: contextMessage.authorName,
                contentPreview:
                  contextMessage.content || contextMessage.attachmentName || 'Medya eki',
              })
                .then(() => onToast?.('Mesaj kaydedilenlere eklendi.'))
                .catch(() => onToast?.('Mesaj kaydedilemedi.'));
            },
          },
          {
            id: 'reminder',
            group: 'utility',
            label: 'Hatırlatıcı Oluştur',
            icon: <Clock className="w-[18px] h-[18px]" />,
            hasSubmenu: true,
            onClick: () => setReminderMsg(contextMessage),
          },
          {
            id: 'apps',
            group: 'utility',
            label: 'Uygulamalar',
            icon: <Bot className="w-[18px] h-[18px]" />,
            hasSubmenu: true,
            onClick: () => setAppTargetMsg(contextMessage),
          },
          ...(contextMessage.reactions && Object.keys(contextMessage.reactions).length > 0
            ? [
                {
                  id: 'inspect-reactions',
                  group: 'utility',
                  label: 'Tepkileri Görüntüle',
                  icon: <SmilePlus className="w-[18px] h-[18px]" />,
                  hasSubmenu: true,
                  onClick: () => setInspectReactionsMsg(contextMessage),
                },
              ]
            : []),
          ...(authorHandle
            ? [
                {
                  id: 'mention',
                  group: 'utility',
                  label: 'Bahset',
                  sublabel: `@${authorHandle}`,
                  icon: <AtSign className="w-[18px] h-[18px]" />,
                  onClick: () => {
                    const { start, end } = composerSelectionRef.current;
                    const before = composerTextRef.current.slice(0, start);
                    const prefix = before && !before.endsWith(' ') ? ' ' : '';
                    const res = insertTextAtSelection(
                      composerTextRef.current,
                      `${prefix}@${authorHandle} `,
                      start,
                      end
                    );
                    setComposerText(res.nextText);
                    composerSelectionRef.current = { start: res.nextCaret, end: res.nextCaret };
                    setComposerCaretPos(res.nextCaret);
                    window.requestAnimationFrame(() => {
                      const el = composerInputRef.current;
                      if (!el) return;
                      el.focus();
                      el.setSelectionRange(res.nextCaret, res.nextCaret);
                    });
                  },
                },
              ]
            : []),
          {
            id: 'copy-link',
            group: 'utility',
            label: 'Mesaj Bağlantısını Kopyala',
            icon: <Link2 className="w-[18px] h-[18px]" />,
            onClick: () => {
              void navigator.clipboard?.writeText(copyLinkUrl);
              onToast?.('Mesaj bağlantısı panoya kopyalandı.');
            },
          },
          {
            id: 'copy-id',
            group: 'utility',
            label: "Mesaj ID'sini Kopyala",
            icon: <Fingerprint className="w-[18px] h-[18px]" />,
            onClick: () => {
              void navigator.clipboard?.writeText(contextMessage.id);
              onToast?.(`Mesaj ID kopyalandı: ${contextMessage.id}`);
            },
          },

          // Group 3: Danger Card (Delete / Report)
          ...(!isAuthor && onReportMessage
            ? [
                {
                  id: 'report',
                  group: 'danger',
                  label: 'Mesajı Bildir',
                  icon: <Flag className="w-[18px] h-[18px]" />,
                  tone: 'danger' as const,
                  onClick: () => onReportMessage(contextMessage),
                },
              ]
            : []),
          ...(canDeleteTarget
            ? [
                {
                  id: 'delete',
                  group: 'danger',
                  label: 'Mesajı Sil',
                  icon: <Trash2 className="w-[18px] h-[18px]" />,
                  tone: 'danger' as const,
                  onClick: () => {
                    if (channelMsg && serverId && channel) {
                      void deleteChannelMessage(serverId, channel.id, channelMsg.id);
                    } else if (dmMsg && dmThread) {
                      void deleteDmMessage(dmThread.id, dmMsg.id);
                    }
                  },
                },
              ]
            : []),
        ];
      })()
    : [];

  // DEDICATED DM / HOME EMPTY STATE (when no server channel and no DM thread active)
  if (!channel && !dmThread) {
    return (
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <header className="h-12 px-3 sm:px-4 border-b border-[var(--orb-divider)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {onOpenMobileMenu && (
              <IconButton
                icon={Menu}
                label="Menüyü aç"
                size="sm"
                onClick={onOpenMobileMenu}
                className="lg:hidden -ml-1"
              />
            )}
            <Icon icon={MessageSquareText} size="md" tone="accent" />
            <h2 className="text-sm font-bold text-[var(--orb-text-primary)] truncate">
              Doğrudan Mesajlar
            </h2>
          </div>
          {onOpenBookmarksDrawer && (
            <IconButton
              icon={Bookmark}
              label="Kaydedilenler ve Hatırlatıcılar"
              size="sm"
              onClick={onOpenBookmarksDrawer}
            />
          )}
        </header>

        <div className="flex-1 flex items-center justify-center p-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
            className="w-full max-w-md"
          >
            <Card surface="surface" elevation={2} padding="lg" className="text-center space-y-5">
              <div className="w-16 h-16 rounded-[var(--orb-radius-xl)] bg-[var(--orb-accent-soft)] border border-[var(--orb-accent)]/60 flex items-center justify-center mx-auto rotate-3">
                <Icon icon={MessageSquareText} size="xl" tone="accent" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-bold text-[var(--orb-text-primary)]">
                  Birebir sohbetlerine buradan başla
                </h3>
                <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                  Soldaki listeden bir arkadaşını seçebilir, kullanıcı adıyla yeni DM başlatabilir veya topluluk sunucularını keşfedebilirsin.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                {onOpenDmDirectory && (
                  <Button
                    variant="primary"
                    size="md"
                    leftIcon={UserPlus}
                    onClick={onOpenDmDirectory}
                  >
                    Arkadaş Ekle / Yeni DM
                  </Button>
                )}
                {onOpenExplore && (
                  <Button
                    variant="secondary"
                    size="md"
                    leftIcon={Compass}
                    onClick={onOpenExplore}
                  >
                    Sunucuları Keşfet
                  </Button>
                )}
              </div>
            </Card>
          </motion.div>
        </div>
      </div>
    );
  }

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          setIsDraggingFile(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDraggingFile(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFile(false);
        const file = e.dataTransfer?.files?.[0];
        if (file && file.type.startsWith('image/')) {
          void handlePhotoFileSelected(file);
        }
      }}
      className="flex-1 flex min-w-0 min-h-0 relative"
    >
      {isDraggingFile && (
        <div className="absolute inset-3 z-[var(--orb-z-modal)] rounded-[var(--orb-radius-xl)] border-2 border-dashed border-[var(--orb-accent)] bg-[var(--orb-accent-soft)] backdrop-blur-sm flex flex-col items-center justify-center gap-2 pointer-events-none">
          <Icon icon={ImagePlus} size="xl" tone="accent" />
          <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
            Fotoğraf veya GIF yüklemek için bırak
          </p>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
        {/* Unified 48px Header */}
        <header className="h-12 px-3 sm:px-4 border-b border-[var(--orb-divider)] bg-[var(--orb-bg-surface)]/45 backdrop-blur-sm flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {onOpenMobileMenu && (
              <IconButton
                icon={Menu}
                label="Kanalları ve menüyü aç"
                size="sm"
                onClick={onOpenMobileMenu}
                className="lg:hidden -ml-1"
              />
            )}

            {dmThread && peerMeta ? (() => {
              const peerStatus: OrbitPresenceStatus = isDmPeerDeleted
                ? 'offline'
                : (peerUid ? members.find((m) => m.uid === peerUid)?.status : undefined) ||
                  peerMeta.status ||
                  'offline';
              const shownPeerDisplayName = isDmPeerDeleted
                ? DELETED_USER_DISPLAY_NAME
                : peerMeta.displayName;
              const shownPeerUsername = isDmPeerDeleted
                ? DELETED_USER_HANDLE
                : peerMeta.username;
              const shownPeerAvatarId = isDmPeerDeleted ? 'monogram' : peerMeta.avatarId;
              const shownPeerAvatarUrl = isDmPeerDeleted ? '' : peerMeta.customAvatarUrl;
              return (
                <>
                  <OrbitAvatar
                    avatarId={shownPeerAvatarId}
                    customUrl={shownPeerAvatarUrl}
                    displayName={shownPeerDisplayName}
                    size="xs"
                    frame={isDmPeerDeleted ? undefined : peerMeta.avatarFrame}
                  />
                  <button
                    type="button"
                    onClick={() => peerUid && onOpenUserProfile(peerUid)}
                    className="text-sm font-bold text-[var(--orb-text-primary)] truncate hover:underline cursor-pointer"
                  >
                    {shownPeerDisplayName}
                  </button>
                  {!isDmPeerDeleted && (
                    <span
                      title={ORBIT_STATUS_META[peerStatus].label}
                      aria-label={`Durum: ${ORBIT_STATUS_META[peerStatus].label}`}
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        ORBIT_STATUS_META[peerStatus].dotClass
                      }`}
                    />
                  )}
                  <span className="text-xs text-[var(--orb-text-muted)] truncate hidden sm:inline">
                    @{shownPeerUsername} ·{' '}
                    {isDmPeerDeleted ? 'Silinmiş Hesap' : ORBIT_STATUS_META[peerStatus].label}
                  </span>
                </>
              );
            })() : channel ? (
              <>
                {channel.type === 'announcement' ? (
                  <Icon icon={Megaphone} size="sm" tone="warning" className="shrink-0" />
                ) : channel.type === 'rules' ? (
                  <Icon icon={ScrollText} size="sm" tone="info" className="shrink-0" />
                ) : channel.type === 'forum' ? (
                  <Icon icon={MessagesSquare} size="sm" tone="accent" className="shrink-0" />
                ) : channel.type === 'media' ? (
                  <Icon icon={ImageIcon} size="sm" tone="success" className="shrink-0" />
                ) : (
                  <Icon icon={Hash} size="md" tone="muted" className="shrink-0" />
                )}
                {serverVerified && (
                  <OrbitVerifiedBadge
                    variant={isOfficialServer ? 'official' : 'partner'}
                    size="sm"
                  />
                )}
                <h2 className="text-sm font-bold text-[var(--orb-text-primary)] truncate">
                  {channel.name}
                </h2>
                {slowmodeSeconds > 0 && (
                  <Badge tone="warning" size="sm" className="shrink-0">
                    Yavaş mod · {slowmodeSeconds}s
                  </Badge>
                )}
                {channel.topic && (
                  <>
                    <span className="hidden md:inline-block w-px h-4 bg-[var(--orb-divider)] mx-1 shrink-0" />
                    <p className="text-xs text-[var(--orb-text-muted)] truncate hidden md:block">
                      {channel.topic}
                    </p>
                  </>
                )}
              </>
            ) : null}
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            {dmThread && peerMeta && peerUid && !isDmPeerDeleted && (
              <>
                <IconButton
                  icon={PhoneCall}
                  label="Sesli Arama Başlat"
                  size="sm"
                  onClick={() => {
                    if (onStartDirectCall) {
                      onStartDirectCall(
                        {
                          uid: peerMeta.uid,
                          username: peerMeta.username,
                          displayName: peerMeta.displayName,
                          avatarId: peerMeta.avatarId,
                          customAvatarUrl: peerMeta.customAvatarUrl,
                          status: peerMeta.status,
                          bio: '',
                          betaCohort: 'open_beta',
                          createdAt: profile.createdAt,
                          updatedAt: profile.updatedAt,
                        },
                        'voice',
                        dmThread.id
                      );
                    } else {
                      void sendVoiceCallNotification({
                        sender: profile,
                        recipientUid: peerUid,
                        dmThreadId: dmThread.id,
                      });
                      onToast?.(`${peerMeta.displayName} kullanıcısına sesli arama bildirimi gönderildi.`);
                    }
                  }}
                />
                <IconButton
                  icon={Video}
                  label="Görüntülü Arama Başlat"
                  size="sm"
                  onClick={() => {
                    if (onStartDirectCall) {
                      onStartDirectCall(
                        {
                          uid: peerMeta.uid,
                          username: peerMeta.username,
                          displayName: peerMeta.displayName,
                          avatarId: peerMeta.avatarId,
                          customAvatarUrl: peerMeta.customAvatarUrl,
                          status: peerMeta.status,
                          bio: '',
                          betaCohort: 'open_beta',
                          createdAt: profile.createdAt,
                          updatedAt: profile.updatedAt,
                        },
                        'video',
                        dmThread.id
                      );
                    } else {
                      void sendVoiceCallNotification({
                        sender: profile,
                        recipientUid: peerUid,
                        dmThreadId: dmThread.id,
                        isVideo: true,
                      });
                      onToast?.(`${peerMeta.displayName} kullanıcısına görüntülü arama bildirimi gönderildi.`);
                    }
                  }}
                />
              </>
            )}
            {dmThread && onOpenBookmarksDrawer && (
              <IconButton
                icon={Bookmark}
                label="Kaydedilenler ve Hatırlatıcılar"
                size="sm"
                onClick={onOpenBookmarksDrawer}
              />
            )}
            {channel && (
              <IconButton
                icon={Star}
                label={isFavorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
                size="sm"
                active={isFavorite}
                onClick={onToggleFavorite}
                className={isFavorite ? '[&_svg]:text-[var(--orb-warning-text)] [&_svg]:fill-current' : ''}
              />
            )}
            {channel && (
              <div className="relative">
                <IconButton
                  icon={Pin}
                  label="Sabitlenmiş Mesajlar"
                  size="sm"
                  active={showPins}
                  onClick={() => setShowPins((v) => !v)}
                  className={showPins ? '[&_svg]:text-[var(--orb-warning-text)]' : ''}
                />
                {pinnedList.length > 0 && (
                  <span className="pointer-events-none absolute top-1 right-1 w-2 h-2 rounded-full bg-[var(--orb-warning)]" />
                )}
              </div>
            )}
            <IconButton
              icon={Search}
              label="Mesajlarda ara"
              size="sm"
              active={searchOpen}
              onClick={() => setSearchOpen((v) => !v)}
            />
            {channel && (
              <>
                <IconButton
                  icon={Users}
                  label="Üye listesi"
                  size="sm"
                  active={showMembersDrawer}
                  onClick={onToggleMembersDrawer}
                />
                <IconButton
                  icon={Settings}
                  label="Kanal Ayarları"
                  size="sm"
                  onClick={onOpenChannelSettings}
                />
              </>
            )}
          </div>
        </header>

        {/* Search Bar Drawer */}
        <AnimatePresence>
          {searchOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="px-4 py-2 border-b border-[var(--orb-divider)] overflow-hidden shrink-0"
            >
              <Input
                size="sm"
                autoFocus
                leftIcon={Search}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Mesaj geçmişinde ara..."
                aria-label="Mesaj geçmişinde ara"
                rightElement={
                  searchQuery ? (
                    <IconButton
                      icon={X}
                      label="Aramayı temizle"
                      size="sm"
                      onClick={() => setSearchQuery('')}
                    />
                  ) : undefined
                }
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Pinned Messages Popover */}
        <AnimatePresence>
          {showPins && channel && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="mx-3 sm:mx-4 mt-2 orbit-panel rounded-[var(--orb-radius-lg)] p-3 space-y-2 max-h-60 overflow-y-auto orbit-scroll z-[var(--orb-z-dropdown)] shrink-0"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--orb-text-primary)] inline-flex items-center gap-1.5">
                  <Icon icon={Pin} size="xs" tone="warning" />
                  <span>Sabitlenmiş Mesajlar ({pinnedList.length})</span>
                </span>
                <IconButton
                  icon={X}
                  label="Kapat"
                  size="sm"
                  onClick={() => setShowPins(false)}
                />
              </div>
              {pinnedList.length === 0 ? (
                <p className="text-xs text-[var(--orb-text-muted)] py-3 text-center">
                  Bu kanalda henüz sabitlenmiş mesaj yok.
                </p>
              ) : (
                <div className="space-y-2">
                  {pinnedList.map((pm) => (
                    <div
                      key={pm.id}
                      className="orbit-surface rounded-[var(--orb-radius-md)] p-2.5 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-semibold text-[var(--orb-text-primary)]">
                          {pm.authorName}
                        </p>
                        <p className="text-xs text-[var(--orb-text-muted)] break-words">
                          {pm.content}
                        </p>
                      </div>
                      {serverId && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            void updateChannelMessageActions({
                              serverId,
                              channelId: channel.id,
                              messageId: pm.id,
                              pinned: false,
                            })
                          }
                          className="text-[var(--orb-danger-text)] shrink-0"
                        >
                          Kaldır
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Messages Feed (Windowed Virtualization above 60 items) */}
        <div
          ref={feedRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
            setShowJumpToBottom(distFromBottom > 240);
            setScrollMetrics({
              scrollTop: el.scrollTop,
              viewportHeight: el.clientHeight || 640,
            });
          }}
          className="flex-1 overflow-y-auto orbit-scroll px-3 sm:px-5 py-4 space-y-3 relative"
        >
          {/* Media Channel Visual Gallery Strip */}
          {channel?.type === 'media' && activeMessages.some((m) => m.attachmentType === 'image' || m.attachmentType === 'gif') && (
            <Card surface="dock" padding="sm" className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--orb-text-primary)]">
                <span className="inline-flex items-center gap-1.5">
                  <Icon icon={ImageIcon} size="xs" tone="success" />
                  <span>Medya Galerisi</span>
                </span>
                <span className="text-[11px] text-[var(--orb-text-muted)]">
                  Son görseller
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {activeMessages
                  .filter((m) => m.attachmentUrl && (m.attachmentType === 'image' || m.attachmentType === 'gif'))
                  .slice(-6)
                  .reverse()
                  .map((mediaMsg) => (
                    <button
                      key={`gal-${mediaMsg.id}`}
                      type="button"
                      onClick={() => {
                        if (mediaMsg.attachmentType === 'image' && mediaMsg.attachmentUrl) {
                          setLightboxImage({ url: mediaMsg.attachmentUrl, name: mediaMsg.attachmentName });
                        } else {
                          jumpToMessageById(mediaMsg.id);
                        }
                      }}
                      className="aspect-square rounded-[var(--orb-radius-md)] overflow-hidden border border-[var(--orb-border-subtle)] hover:border-[var(--orb-accent)] cursor-pointer bg-[var(--orb-bg-primary)]"
                    >
                      {mediaMsg.attachmentType === 'gif' ? (
                        <OrbitAnimatedGif
                          url={mediaMsg.attachmentUrl!}
                          name={mediaMsg.attachmentName}
                          compact
                        />
                      ) : (
                        <img
                          src={mediaMsg.attachmentUrl}
                          alt={mediaMsg.attachmentName || 'Medya'}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      )}
                    </button>
                  ))}
              </div>
            </Card>
          )}

          {messagesLoading ? (
            <MessageFeedSkeleton />
          ) : activeMessages.length === 0 ? (
            searchQuery.trim() ? (
              <OrbitSearchEmptyState
                query={searchQuery}
                onClear={() => setSearchQuery('')}
              />
            ) : (
              <OrbitEmptyState
                pose="happy"
                title="Burası sessiz. İlk mesajı sen yaz."
                description={
                  dmThread && peerMeta
                    ? `@${peerMeta.username} ile sohbetin başlangıcı burası. İlk mesajını veya bir Orbit tilki çıkartmasını hemen gönderebilirsin.`
                    : channel?.type === 'forum'
                      ? 'Bu forum kanalında ilk başlığı veya tartışmayı başlatarak alt konu akışı oluşturabilirsin.'
                      : channel?.type === 'media'
                        ? 'Bu medya kanalı fotoğraf ve GIF paylaşımları için hazır. İlk paylaşımı sen yap.'
                        : `#${channel?.name || 'kanal'} kanalının ilk mesajı henüz yazılmadı. Aşağıdaki alana yazarak sohbeti başlat.`
                }
                action={
                  dmThread || canSendMessages ? (
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={Send}
                      onClick={() => composerInputRef.current?.focus()}
                    >
                      İlk Mesajı Yaz
                    </Button>
                  ) : undefined
                }
              />
            )
          ) : (
            (() => {
              const shouldVirtualize = activeMessages.length > 120;
              const ESTIMATED_ROW_HEIGHT = 68;
              const startIdx = shouldVirtualize
                ? Math.max(0, Math.floor(scrollMetrics.scrollTop / ESTIMATED_ROW_HEIGHT) - 12)
                : 0;
              const endIdx = shouldVirtualize
                ? Math.min(
                    activeMessages.length,
                    Math.ceil(
                      (scrollMetrics.scrollTop + scrollMetrics.viewportHeight) / ESTIMATED_ROW_HEIGHT
                    ) + 12
                  )
                : activeMessages.length;
              const topSpacer = shouldVirtualize ? startIdx * ESTIMATED_ROW_HEIGHT : 0;
              const bottomSpacer = shouldVirtualize
                ? Math.max(0, (activeMessages.length - endIdx) * ESTIMATED_ROW_HEIGHT)
                : 0;
              const visibleSlice = activeMessages.slice(startIdx, endIdx);

              return (
                <>
                  {topSpacer > 0 && <div style={{ height: topSpacer }} aria-hidden="true" />}
                  {visibleSlice.map((msg, localIdx) => {
                    const absoluteIdx = startIdx + localIdx;
                    const prevMsg = absoluteIdx > 0 ? activeMessages[absoluteIdx - 1] : null;
                    const grouped = shouldGroupMessages(prevMsg, msg);
                    const isAuthor = msg.authorUid === profile.uid;
                    const authorRel = notesMap[msg.authorUid];
                    const authorHidden = Boolean(
                      !isAuthor &&
                        (authorRel?.blocked || authorRel?.ignored) &&
                        !revealedHiddenMsgs[msg.id]
                    );
                    const spoilerHidden =
                      msg.isSpoiler &&
                      settings.chat.spoilerMode !== 'always' &&
                      !revealedSpoilers[msg.id];
                    const channelMsg = !dmThread ? (msg as ChannelMessageItem) : null;
                    const dmMsg = dmThread ? (msg as DmMessageItem) : null;
                    const authorMember = !dmThread
                      ? members.find((m) => m.uid === msg.authorUid)
                      : undefined;
                    const authorHighestRole = authorMember
                      ? getHighestMemberRole(authorMember, roles)
                      : null;
                    const authorStatus: OrbitPresenceStatus | undefined = isAuthor
                      ? profile.status
                      : dmThread
                        ? msg.authorUid === peerUid
                          ? (peerUid ? members.find((m) => m.uid === peerUid)?.status : undefined) ||
                            peerMeta?.status
                          : undefined
                        : authorMember?.status;

                    return (
                      <React.Fragment key={msg.id}>
                        {unreadAfterMsgId === msg.id && (
                          <div className="flex items-center gap-2 my-2" role="separator">
                            <span className="h-px flex-1 bg-[var(--orb-danger)]" />
                            <span className="px-2 py-0.5 rounded-[var(--orb-radius-sm)] bg-[var(--orb-danger)] text-[10px] font-bold uppercase tracking-wider text-white">
                              Yeni · Okunmamış
                            </span>
                            <button
                              type="button"
                              onClick={() => setUnreadAfterMsgId(null)}
                              className="text-[10px] text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
                            >
                              Kapat
                            </button>
                            <span className="h-px flex-1 bg-[var(--orb-danger)]" />
                          </div>
                        )}
                        <MessageRow
                          msg={msg}
                          viewerUid={profile.uid}
                          viewerUsername={profile.username}
                          isDm={Boolean(dmThread)}
                          grouped={channel?.type === 'forum' ? false : grouped}
                          canDelete={isAuthor || (!dmThread && effectiveCanDeleteOthers)}
                          canPin={Boolean(!dmThread && effectiveCanPin)}
                          canEdit={isAuthor}
                          canReact={effectiveCanReact}
                          canReply={Boolean(dmThread || canSendMessages)}
                          canOpenThread={Boolean(
                            !dmThread && (effectiveCanThread || (channelMsg?.threadCount || 0) > 0)
                          )}
                          isEditing={editingMessageId === msg.id}
                          editingDraft={editingDraft}
                          onChangeEditingDraft={setEditingDraft}
                          onStartEdit={() => {
                            setEditingMessageId(msg.id);
                            setEditingDraft(msg.content);
                          }}
                          onSaveEdit={() => void handleSaveEditedMessage(msg)}
                          onCancelEdit={() => {
                            setEditingMessageId(null);
                            setEditingDraft('');
                          }}
                          authorColor={authorHighestRole?.color}
                          authorCustomAvatarUrl={
                            dmThread
                              ? isAuthor
                                ? profile.customAvatarUrl
                                : peerMeta?.customAvatarUrl
                              : authorMember?.serverAvatarUrl ||
                                authorMember?.customAvatarUrl ||
                                (isAuthor ? profile.customAvatarUrl : undefined)
                          }
                          authorStatus={authorStatus}
                          spoilerHidden={Boolean(spoilerHidden)}
                          authorHidden={authorHidden}
                          onRevealAuthorHidden={() =>
                            setRevealedHiddenMsgs((prev) => ({ ...prev, [msg.id]: true }))
                          }
                          isHighlighted={highlightedMsgId === msg.id}
                          isBookmarked={bookmarkedMessageIds.includes(msg.id)}
                          serverEmojis={serverEmojis}
                          showReactions={settings.chat.showEmojiReactions}
                          showEmbeds={effectiveShowEmbeds}
                          openLinksInApp={settings.browser.openLinksInApp}
                          linkWarning={settings.privacy.linkWarning}
                          dataSaverMode={settings.chat.dataSaverMode}
                          showImageDescriptions={settings.chat.showImageDescriptions}
                          doubleTapEnabled={settings.chat.doubleTapToReact}
                          doubleTapEmoji={settings.chat.doubleTapEmoji || '❤️'}
                          onRevealSpoiler={() =>
                            setRevealedSpoilers((prev) => ({ ...prev, [msg.id]: true }))
                          }
                          onOpenUserProfile={() => onOpenUserProfile(msg.authorUid)}
                          onMentionClick={handleMentionClick}
                          onJumpToReply={jumpToMessageById}
                          onReact={(emoji) => {
                            if (!effectiveCanReact) {
                              onToast?.('Bu kanalda tepki ekleme iznin yok.');
                              return;
                            }
                            if (channelMsg) void handleToggleChannelReaction(channelMsg, emoji);
                            else if (dmMsg) void handleToggleDmReaction(dmMsg, emoji);
                          }}
                          onOpenReactionInspect={() => setInspectReactionsMsg(msg)}
                          onOpenEmojiPicker={() => {
                            if (!effectiveCanReact) return;
                            setPickerMode('closed');
                            setPlusMenuOpen(false);
                            setReactionTargetMsg(msg);
                          }}
                          onOpenImageLightbox={(url, name) => setLightboxImage({ url, name })}
                          onReply={
                            channelMsg && canSendMessages ? () => setReplyTo(channelMsg) : undefined
                          }
                          onForward={() => setForwardMsg(msg)}
                          onOpenThread={
                            channelMsg && (effectiveCanThread || (channelMsg.threadCount || 0) > 0)
                              ? () => setActiveThreadMessageId(channelMsg.id)
                              : undefined
                          }
                          onTogglePin={
                            channelMsg && serverId && channel && effectiveCanPin
                              ? () =>
                                  void updateChannelMessageActions({
                                    serverId,
                                    channelId: channel.id,
                                    messageId: channelMsg.id,
                                    pinned: !channelMsg.pinned,
                                  })
                              : undefined
                          }
                          onDelete={() => {
                            if (channelMsg && serverId && channel) {
                              void deleteChannelMessage(serverId, channel.id, channelMsg.id);
                            } else if (dmMsg && dmThread) {
                              void deleteDmMessage(dmThread.id, dmMsg.id);
                            }
                          }}
                          onLongPress={() => setContextMessage(msg)}
                        />
                      </React.Fragment>
                    );
                  })}
                  {bottomSpacer > 0 && <div style={{ height: bottomSpacer }} aria-hidden="true" />}
                </>
              );
            })()
          )}
          <div ref={endRef} />
        </div>

        <AnimatePresence>
          {showJumpToBottom && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="px-4 pb-1.5 flex justify-end shrink-0"
            >
              <Button
                variant="primary"
                size="sm"
                leftIcon={ArrowDown}
                onClick={() => {
                  setShowJumpToBottom(false);
                  endRef.current?.scrollIntoView({ behavior: 'smooth' });
                }}
              >
                En Alta İn
              </Button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Live Typing Indicator */}
        <div className="px-4 sm:px-5 h-5 flex items-center shrink-0">
          {isTypingActive && (
            <div className="inline-flex items-center gap-1.5 text-[11px] text-[var(--orb-text-muted)]">
              <span
                className={`inline-flex items-center gap-0.5 ${
                  settings.typing.animation === 'pulse'
                    ? 'animate-pulse'
                    : settings.typing.animation === 'bounce'
                      ? 'animate-bounce'
                      : ''
                }`}
              >
                {settings.typing.emojis.map((em, idx) =>
                  settings.typing.animation === 'orbit' ? (
                    <motion.span
                      key={idx}
                      animate={{ y: [0, -3.5, 0], scale: [1, 1.15, 1] }}
                      transition={{
                        duration: 0.9,
                        repeat: Infinity,
                        delay: idx * 0.14,
                        ease: 'easeInOut',
                      }}
                      className="inline-block"
                    >
                      {em}
                    </motion.span>
                  ) : (
                    <span key={idx}>{em}</span>
                  )
                )}
              </span>
              <span>
                <strong className="text-[var(--orb-text-primary)]">{profile.displayName}</strong>{' '}
                {settings.typing.formatText || 'yazıyor...'}
              </span>
            </div>
          )}
        </div>

        {/* Hidden Photo Input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            void handlePhotoFileSelected(picked);
            e.target.value = '';
          }}
        />

        {/* Composer */}
        {!dmThread && !canSendMessages ? (
          <div className="px-3 sm:px-4 pb-4 pt-1 shrink-0">
            <div className="orbit-surface rounded-[var(--orb-radius-md)] px-4 py-2.5 text-xs text-[var(--orb-text-muted)] text-center">
              Bu kanalda mesaj gönderme iznin bulunmuyor (yalnızca okuma).
            </div>
          </div>
        ) : dmThread && isDmPeerDeleted ? (
          <div className="px-3 sm:px-4 pb-4 pt-1 shrink-0">
            <div className="orbit-surface rounded-[var(--orb-radius-md)] px-4 py-2.5 text-xs text-[var(--orb-text-muted)] text-center">
              Bu hesap kalıcı olarak silindi. Yeni mesaj gönderilemez.
            </div>
          </div>
        ) : (
          <form onSubmit={handleSend} className="px-3 sm:px-4 pb-4 pt-1 space-y-2 relative shrink-0">
            {replyTo && (
              <div className="px-3 py-1.5 rounded-t-[var(--orb-radius-md)] orbit-surface flex items-center justify-between text-xs">
                <span className="text-[var(--orb-text-muted)] truncate">
                  Yanıtlanıyor:{' '}
                  <strong className="text-[var(--orb-text-primary)]">{replyTo.authorName}</strong>
                </span>
                <IconButton
                  icon={X}
                  label="Yanıtı iptal et"
                  size="sm"
                  onClick={() => setReplyTo(null)}
                />
              </div>
            )}

            {/* Pending Photo/Media Attachment Strip */}
            {pendingAttachment && (
              <div className="orbit-panel rounded-[var(--orb-radius-lg)] p-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {pendingAttachment.type === 'image' ? (
                    <img
                      src={pendingAttachment.url}
                      alt={pendingAttachment.name || 'Yüklenen fotoğraf'}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 rounded-[var(--orb-radius-md)] object-cover border border-[var(--orb-border-subtle)] shrink-0"
                    />
                  ) : (
                    <div className="w-20 shrink-0">
                      <OrbitAnimatedGif
                        url={pendingAttachment.url}
                        name={pendingAttachment.name}
                        compact
                      />
                    </div>
                  )}
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-semibold text-[var(--orb-text-primary)] truncate">
                      {pendingAttachment.name || 'Medya eki'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setMarkSpoiler((v) => !v)}
                      className={`text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                        markSpoiler
                          ? 'text-[var(--orb-warning-text)]'
                          : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                      }`}
                    >
                      <Icon icon={markSpoiler ? EyeOff : Eye} size="xs" />
                      <span>{markSpoiler ? 'Spoiler İşaretli' : 'Spoiler Ekle'}</span>
                    </button>
                  </div>
                </div>
                <IconButton
                  icon={Trash2}
                  label="Eki kaldır"
                  tone="danger"
                  size="sm"
                  onClick={() => setPendingAttachment(null)}
                />
              </div>
            )}

            {plusMenuOpen && (
              <div className="orbit-panel rounded-[var(--orb-radius-lg)] p-1.5 w-56 space-y-0.5 mb-1">
                {effectiveCanAttach && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setPlusMenuOpen(false);
                        fileInputRef.current?.click();
                      }}
                      className="w-full min-h-[44px] sm:min-h-[36px] px-3 py-2 rounded-[var(--orb-radius-md)] text-left text-xs font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] flex items-center gap-2 cursor-pointer"
                    >
                      <Icon icon={ImagePlus} size="xs" tone="info" />
                      <span>Fotoğraf / Görsel Yükle</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPlusMenuOpen(false);
                        setReactionTargetMsg(null);
                        setPickerMode('gif');
                      }}
                      className="w-full min-h-[44px] sm:min-h-[36px] px-3 py-2 rounded-[var(--orb-radius-md)] text-left text-xs font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] flex items-center gap-2 cursor-pointer"
                    >
                      <Icon icon={Film} size="xs" tone="accent" />
                      <span>GIF Ara ve Gönder</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPlusMenuOpen(false);
                    setReactionTargetMsg(null);
                    setPickerMode('sticker');
                  }}
                  className="w-full min-h-[44px] sm:min-h-[36px] px-3 py-2 rounded-[var(--orb-radius-md)] text-left text-xs font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] flex items-center gap-2 cursor-pointer"
                >
                  <Icon icon={SmilePlus} size="xs" tone="accent" />
                  <span>Tilki Çıkartması Gönder</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMarkSpoiler((v) => !v);
                    setPlusMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] sm:min-h-[36px] px-3 py-2 rounded-[var(--orb-radius-md)] text-left text-xs font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] flex items-center justify-between cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Icon icon={markSpoiler ? EyeOff : Eye} size="xs" tone={markSpoiler ? 'warning' : 'muted'} />
                    <span>Spoiler Olarak İşaretle</span>
                  </span>
                  {markSpoiler && (
                    <span className="text-[10px] text-[var(--orb-warning-text)] font-bold">
                      AÇIK
                    </span>
                  )}
                </button>
                {!dmThread && (
                  <button
                    type="button"
                    onClick={() => {
                      setPlusMenuOpen(false);
                      setComposerText('/');
                      composerInputRef.current?.focus();
                    }}
                    className="w-full min-h-[44px] sm:min-h-[36px] px-3 py-2 rounded-[var(--orb-radius-md)] text-left text-xs font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] flex items-center gap-2 cursor-pointer"
                  >
                    <Icon icon={Bot} size="xs" tone="accent" />
                    <span>Orbit Bot Komutları (/)</span>
                  </button>
                )}
                {!dmThread && canManageMessages && (
                  <button
                    type="button"
                    onClick={() => {
                      setMarkAdminNotice((v) => !v);
                      setPlusMenuOpen(false);
                    }}
                    className="w-full min-h-[44px] sm:min-h-[36px] px-3 py-2 rounded-[var(--orb-radius-md)] text-left text-xs font-medium text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] flex items-center justify-between cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Icon
                        icon={ShieldCheck}
                        size="xs"
                        tone={markAdminNotice ? 'warning' : 'muted'}
                      />
                      <span>Yönetici Duyurusu</span>
                    </span>
                    {markAdminNotice && (
                      <span className="text-[10px] text-[var(--orb-warning-text)] font-bold">
                        AÇIK
                      </span>
                    )}
                  </button>
                )}
              </div>
            )}

            {/* Searchable Emoji, Sticker & GIF Picker (Composer) */}
            <AnimatePresence>
              {pickerMode !== 'closed' && (
                <div className={`flex ${pickerMode === 'emoji' ? 'justify-start' : 'justify-end'}`}>
                  <OrbitMediaPicker
                    mode={pickerMode}
                    allowGifTab={effectiveCanAttach}
                    allowStickerTab
                    allowCustomTokens={!dmThread}
                    serverEmojis={serverEmojis}
                    onSwitchTab={(tab) => setPickerMode(tab)}
                    onSelectEmoji={(em) => {
                      const { start, end } = composerSelectionRef.current;
                      const res = insertTextAtSelection(composerTextRef.current, em, start, end);
                      setComposerText(res.nextText);
                      composerSelectionRef.current = { start: res.nextCaret, end: res.nextCaret };
                      setComposerCaretPos(res.nextCaret);
                      window.requestAnimationFrame(() => {
                        const el = composerInputRef.current;
                        if (!el) return;
                        el.focus();
                        el.setSelectionRange(res.nextCaret, res.nextCaret);
                      });
                    }}
                    onSelectSticker={(token) => void handleSendStickerImmediate(token)}
                    onSelectGif={(gif) => void handleSendGifImmediate(gif)}
                    onClose={() => setPickerMode('closed')}
                  />
                </div>
              )}
            </AnimatePresence>

            {/* Searchable Emoji Reaction Picker (Message Row) */}
            <AnimatePresence>
              {reactionTargetMsg && (
                <div className="flex justify-end">
                  <OrbitMediaPicker
                    mode="emoji"
                    allowGifTab={false}
                    allowStickerTab={false}
                    allowCustomTokens={!dmThread}
                    serverEmojis={serverEmojis}
                    onSelectEmoji={(em) => {
                      if (dmThread) {
                        void handleToggleDmReaction(reactionTargetMsg as DmMessageItem, em);
                      } else {
                        void handleToggleChannelReaction(reactionTargetMsg as ChannelMessageItem, em);
                      }
                      setReactionTargetMsg(null);
                    }}
                    onClose={() => setReactionTargetMsg(null)}
                  />
                </div>
              )}
            </AnimatePresence>

            {(customEmojiSuggestions.length > 0 || stickerSuggestions.length > 0) && (
              <div className="orbit-panel rounded-[var(--orb-radius-lg)] p-1.5 space-y-0.5 mb-1 max-w-sm">
                <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                  {customEmojiSuggestions.length > 0 && stickerSuggestions.length > 0
                    ? 'Emojiler ve Çıkartmalar'
                    : customEmojiSuggestions.length > 0
                      ? 'Sunucu Emojileri'
                      : 'Orbit Çıkartmaları'}
                </p>
                {customEmojiSuggestions.map((em) => (
                  <button
                    key={em.id}
                    type="button"
                    onClick={() => applyAutocompleteToken(`:${em.name}:`)}
                    className="w-full min-h-[36px] px-2.5 py-1.5 rounded-[var(--orb-radius-md)] text-left hover:bg-[var(--orb-bg-hover)] flex items-center gap-2 cursor-pointer"
                  >
                    <img
                      src={em.imageUrl}
                      alt={em.name}
                      className="w-5 h-5 object-contain shrink-0"
                    />
                    <span className="text-xs font-mono text-[var(--orb-text-primary)]">
                      :{em.name}:
                    </span>
                  </button>
                ))}
                {stickerSuggestions.map((st) => (
                  <button
                    key={`auto-${st.id}`}
                    type="button"
                    onClick={() => applyAutocompleteToken(st.token)}
                    className="w-full min-h-[36px] px-2.5 py-1.5 rounded-[var(--orb-radius-md)] text-left hover:bg-[var(--orb-bg-hover)] flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="text-xs font-semibold text-[var(--orb-text-primary)]">
                      🦊 {st.label}
                    </span>
                    <span className="text-[11px] font-mono text-[var(--orb-text-muted)]">
                      {st.token}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {slashCommandSuggestions.length > 0 && (
              <div className="orbit-panel rounded-[var(--orb-radius-lg)] p-1.5 space-y-0.5 mb-1 max-w-md shadow-[var(--orb-shadow-3)]">
                <div className="px-2 py-1 flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--orb-accent-text)] inline-flex items-center gap-1.5">
                    <Icon icon={Bot} size="xs" tone="accent" />
                    <span>Orbit Bot Komutları</span>
                  </span>
                  <OrbitVerifiedBadge variant="official" size="xs" />
                </div>
                {slashCommandSuggestions.map((cmd) => (
                  <button
                    key={cmd.name}
                    type="button"
                    onClick={() => applySlashCommandSuggestion(cmd.name)}
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-[var(--orb-radius-md)] text-left hover:bg-[var(--orb-bg-hover)] flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <span className="text-xs font-mono font-semibold text-[var(--orb-text-primary)] shrink-0">
                      {cmd.usage}
                    </span>
                    <span className="text-[11px] text-[var(--orb-text-muted)] truncate">
                      {cmd.description}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {mentionSuggestions.length > 0 && (
              <div className="orbit-panel rounded-[var(--orb-radius-lg)] p-1.5 space-y-0.5 mb-1 max-w-sm">
                <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                  Bahset
                </p>
                {mentionSuggestions.map((item) => (
                  <button
                    key={item.handle}
                    type="button"
                    onClick={() => applyMentionSuggestion(item.handle)}
                    className="w-full min-h-[36px] px-2.5 py-1.5 rounded-[var(--orb-radius-md)] text-left hover:bg-[var(--orb-bg-hover)] flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="text-xs font-semibold text-[var(--orb-text-primary)] truncate">
                      {item.label}
                    </span>
                    <span className="text-[11px] text-[var(--orb-text-muted)] shrink-0">
                      {item.sublabel}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {remainingSlowmodeSec > 0 && (
              <div className="px-3 py-1 rounded-[var(--orb-radius-md)] bg-[var(--orb-warning-soft)] border border-[var(--orb-warning)] text-[11px] font-medium text-[var(--orb-warning-text)] flex items-center justify-between">
                <span>Yavaş mod aktif — yeni mesaj göndermek için bekle</span>
                <span className="font-mono font-bold tabular-nums">{remainingSlowmodeSec} sn</span>
              </div>
            )}

            {voiceRecorder.isRecording ? (
              <div className="orbit-input rounded-[var(--orb-radius-lg)] px-3 py-2 flex items-center gap-3 border border-[var(--orb-danger)] bg-[var(--orb-danger-soft)]">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--orb-danger)] animate-pulse shrink-0" />
                <span className="text-xs font-semibold text-[var(--orb-danger-text)] tabular-nums shrink-0">
                  {formatAudioDuration(voiceRecorder.durationSec)} / {formatAudioDuration(voiceRecorder.maxSeconds)}
                </span>

                <div className="flex-1 flex items-center gap-[3px] h-7 min-w-0" aria-hidden="true">
                  {voiceRecorder.liveBars.map((bar, idx) => (
                    <span
                      key={idx}
                      style={{ height: `${Math.max(18, bar)}%` }}
                      className="flex-1 min-w-[2px] rounded-full bg-[var(--orb-danger-text)] transition-[height] duration-75"
                    />
                  ))}
                </div>

                <IconButton
                  icon={Trash2}
                  label="Ses kaydını iptal et"
                  tone="danger"
                  size="sm"
                  onClick={voiceRecorder.cancelRecording}
                />
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={Send}
                  onClick={() => void handleSendVoiceNote()}
                >
                  Gönder
                </Button>
              </div>
            ) : (
              <div className="orbit-input rounded-[var(--orb-radius-lg)] px-2.5 py-1.5 flex items-center gap-1 sm:gap-1.5 border border-[var(--orb-border-subtle)] focus-within:border-[var(--orb-accent)]/60 shadow-[var(--orb-shadow-1)] transition-colors">
                <IconButton
                  icon={SmilePlus}
                  label="Emoji seç"
                  size="sm"
                  tone={pickerMode === 'emoji' ? 'primary' : 'ghost'}
                  onClick={() => {
                    setPlusMenuOpen(false);
                    setReactionTargetMsg(null);
                    setPickerMode((prev) => (prev === 'emoji' ? 'closed' : 'emoji'));
                  }}
                />

                <IconButton
                  icon={Plus}
                  label="Ek Seçenekler"
                  size="sm"
                  active={markSpoiler || plusMenuOpen}
                  onClick={() => {
                    setPlusMenuOpen((v) => !v);
                    setPickerMode('closed');
                    setReactionTargetMsg(null);
                  }}
                />

                <input
                  ref={composerInputRef}
                  type="text"
                  value={composerText}
                  onChange={(e) => {
                    setComposerText(e.target.value);
                    syncComposerCaret(e.currentTarget);
                  }}
                  onClick={(e) => syncComposerCaret(e.currentTarget)}
                  onKeyUp={(e) => syncComposerCaret(e.currentTarget)}
                  onSelect={(e) => syncComposerCaret(e.currentTarget)}
                  onFocus={(e) => syncComposerCaret(e.currentTarget)}
                  onPaste={(e) => {
                    if (!effectiveCanAttach) return;
                    const files = e.clipboardData?.files;
                    if (files && files.length > 0 && files[0].type.startsWith('image/')) {
                      e.preventDefault();
                      void handlePhotoFileSelected(files[0]);
                    }
                  }}
                  placeholder={
                    remainingSlowmodeSec > 0
                      ? `Yavaş mod: ${remainingSlowmodeSec} sn bekle...`
                      : markSpoiler
                        ? 'Spoiler mesaj yaz...'
                        : dmThread && peerMeta
                          ? `@${peerMeta.username} kullanıcısına mesaj gönder`
                          : `#${channel?.name || 'kanal'} kanalına yaz veya /yardim dene`
                  }
                  aria-label="Mesaj yaz"
                  className="flex-1 bg-transparent text-sm text-[var(--orb-text-primary)] placeholder:text-[var(--orb-text-subtle)] focus:outline-none min-w-0 px-1"
                />

                {!dmThread && (
                  <IconButton
                    icon={Bot}
                    label="Orbit Bot Komutları (/)"
                    size="sm"
                    active={composerText.startsWith('/')}
                    onClick={() => {
                      setPlusMenuOpen(false);
                      setPickerMode('closed');
                      setComposerText((prev) => (prev.startsWith('/') ? '' : '/'));
                      composerInputRef.current?.focus();
                    }}
                    className="hidden sm:inline-flex"
                  />
                )}

                {effectiveCanAttach && (
                  <>
                    <IconButton
                      icon={isCompressingPhoto ? Loader2 : ImagePlus}
                      label="Fotoğraf yükle"
                      size="sm"
                      disabled={isCompressingPhoto}
                      onClick={() => fileInputRef.current?.click()}
                      className={`hidden sm:inline-flex ${isCompressingPhoto ? '[&_svg]:animate-spin' : ''}`}
                    />

                    <Button
                      variant={pickerMode === 'gif' ? 'primary' : 'ghost'}
                      size="sm"
                      aria-label="GIF ara ve gönder"
                      onClick={() => {
                        setPlusMenuOpen(false);
                        setReactionTargetMsg(null);
                        setPickerMode((prev) => (prev === 'gif' ? 'closed' : 'gif'));
                      }}
                      className="hidden sm:inline-flex px-2"
                    >
                      GIF
                    </Button>
                  </>
                )}

                {effectiveCanAttach && (
                  <IconButton
                    icon={Mic}
                    label="Sesli mesaj kaydet"
                    size="sm"
                    onClick={() => {
                      setPlusMenuOpen(false);
                      setPickerMode('closed');
                      void voiceRecorder.startRecording();
                    }}
                  />
                )}

                <IconButton
                  type="submit"
                  icon={isSending ? Loader2 : Send}
                  tone="primary"
                  size="sm"
                  disabled={
                    isSending ||
                    remainingSlowmodeSec > 0 ||
                    (!composerText.trim() && !pendingAttachment)
                  }
                  className={isSending ? '[&_svg]:animate-spin' : ''}
                  label="Mesaj gönder"
                />
              </div>
            )}
          </form>
        )}

        {/* Long-Press / Right-Click Context Action Sheet for Messages */}
        <ContextActionSheet
          open={Boolean(contextMessage)}
          hideHeader
          title={contextMessage?.authorName || 'Mesaj'}
          subtitle={(contextMessage?.content || contextMessage?.attachmentName || 'Medya eki').slice(0, 48)}
          topSlot={
            contextMessage && effectiveCanReact ? (() => {
              const dtEmojiActive = settings.chat.doubleTapEmoji || '❤️';
              const quickEmojiStrip = Array.from(
                new Set([dtEmojiActive, '❤️', '✅', '🔥', '👍', '🪐'])
              ).slice(0, 5);
              const doubleTapCandidates = [
                '❤️',
                '✅',
                '🔥',
                '👍',
                '🪐',
                '😂',
                '🎉',
                '🙏',
                '👀',
                '💯',
                '😮',
                '😢',
              ];

              return (
                <div className="space-y-2.5 pb-1">
                  <div className="grid grid-cols-6 gap-2">
                    {quickEmojiStrip.map((emoji) => {
                      const alreadyReacted = Boolean(
                        contextMessage.reactionUsers?.[emoji]?.includes(profile.uid)
                      );
                      return (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            if (dmThread) {
                              void handleToggleDmReaction(contextMessage as DmMessageItem, emoji);
                            } else {
                              void handleToggleChannelReaction(
                                contextMessage as ChannelMessageItem,
                                emoji
                              );
                            }
                            setContextMessage(null);
                            setEditingDoubleTapEmoji(false);
                          }}
                          className={`h-12 rounded-[14px] border text-[22px] flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
                            alreadyReacted
                              ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                              : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-elevated)] hover:bg-[var(--orb-bg-hover)]'
                          }`}
                          aria-label={`${emoji} tepkisi bırak`}
                        >
                          {emoji}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        const target = contextMessage;
                        setContextMessage(null);
                        setEditingDoubleTapEmoji(false);
                        setPickerMode('closed');
                        setPlusMenuOpen(false);
                        setReactionTargetMsg(target);
                      }}
                      className="h-12 rounded-[14px] bg-[var(--orb-bg-elevated)] hover:bg-[var(--orb-bg-hover)] border border-[var(--orb-border-subtle)] flex items-center justify-center transition-all active:scale-95 cursor-pointer"
                      aria-label="Tüm emojilerden tepki seç"
                    >
                      <SmilePlus className="w-5 h-5 text-[var(--orb-text-muted)]" />
                    </button>
                  </div>

                  <div className="flex items-center justify-center gap-1.5 text-[12px] text-[var(--orb-text-muted)] pt-0.5">
                    <span>
                      Bir mesaja iki kez dokunarak{' '}
                      <span className="text-sm align-middle">{dtEmojiActive}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingDoubleTapEmoji((v) => !v)}
                      className="font-semibold text-[var(--orb-accent-text)] hover:underline cursor-pointer"
                    >
                      {editingDoubleTapEmoji ? 'Kapat' : 'Düzenle'}
                    </button>
                  </div>

                  {editingDoubleTapEmoji && (
                    <div className="grid grid-cols-6 gap-1.5 p-2 rounded-[14px] bg-[var(--orb-bg-elevated)] border border-[var(--orb-border-subtle)]">
                      {doubleTapCandidates.map((dtEmoji) => {
                        const activeDt = dtEmojiActive === dtEmoji;
                        return (
                          <button
                            key={dtEmoji}
                            type="button"
                            onClick={() => {
                              void updateSettings((prev) => ({
                                ...prev,
                                chat: { ...prev.chat, doubleTapEmoji: dtEmoji },
                              }));
                              setEditingDoubleTapEmoji(false);
                              onToast?.(`Çift dokunma tepkisi ${dtEmoji} olarak güncellendi.`);
                            }}
                            className={`h-9 rounded-[10px] border text-base flex items-center justify-center cursor-pointer transition-colors ${
                              activeDt
                                ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                                : 'border-transparent hover:bg-[var(--orb-bg-hover)]'
                            }`}
                          >
                            {dtEmoji}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })() : undefined
          }
          items={messageContextItems}
          onClose={() => {
            setContextMessage(null);
            setEditingDoubleTapEmoji(false);
          }}
        />

        {/* Reaction Users Viewer Modal */}
        <Modal
          open={Boolean(inspectReactionsMsg)}
          onClose={() => setInspectReactionsMsg(null)}
          title="Mesaj Tepkileri"
          size="sm"
        >
          {inspectReactionsMsg && (
            <div className="space-y-3">
              {Object.entries(inspectReactionsMsg.reactions || {})
                .sort(([aKey, aCnt], [bKey, bCnt]) => (bCnt - aCnt) || aKey.localeCompare(bKey))
                .map(([emoji, count]) => {
                const uids = inspectReactionsMsg.reactionUsers?.[emoji] || [];
                const customName =
                  emoji.startsWith(':') && emoji.endsWith(':') ? emoji.slice(1, -1) : null;
                const customEmoji = customName
                  ? serverEmojis.find((se) => se.name === customName)
                  : undefined;
                return (
                  <Card key={emoji} surface="dock" padding="sm" className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--orb-text-primary)]">
                        {customEmoji ? (
                          <img
                            src={customEmoji.imageUrl}
                            alt={emoji}
                            className="w-5 h-5 object-contain"
                          />
                        ) : (
                          <span>{emoji}</span>
                        )}
                        <span className="text-xs text-[var(--orb-text-muted)]">
                          {count} tepki
                        </span>
                      </span>
                    </div>
                    {uids.length === 0 ? (
                      <p className="text-[11px] text-[var(--orb-text-muted)]">
                        Katılımcı kaydı bulunmuyor.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {uids.map((uid) => {
                          const member = members.find((m) => m.uid === uid);
                          const dmMeta = dmThread?.participantProfiles[uid];
                          const label =
                            uid === profile.uid
                              ? profile.displayName
                              : member?.nickname ||
                                member?.displayName ||
                                dmMeta?.displayName ||
                                uid.slice(0, 8);
                          return (
                            <button
                              key={uid}
                              type="button"
                              onClick={() => {
                                setInspectReactionsMsg(null);
                                onOpenUserProfile(uid);
                              }}
                              className="px-2 py-1 rounded-[var(--orb-radius-sm)] orbit-surface text-xs text-[var(--orb-text-primary)] hover:border-[var(--orb-accent)] cursor-pointer"
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </Modal>

        {/* Forward Message Modal */}
        <Modal
          open={Boolean(forwardMsg)}
          onClose={() => !forwardingBusy && setForwardMsg(null)}
          title="Mesajı İlet"
          description="Hedef kanal veya doğrudan mesaj sohbeti seçin"
          size="md"
        >
          {forwardMsg && (
            <div className="space-y-4">
              <Card surface="dock" padding="sm" className="space-y-1">
                <p className="text-xs font-semibold text-[var(--orb-text-primary)]">
                  {forwardMsg.authorName}
                </p>
                <p className="text-xs text-[var(--orb-text-muted)] line-clamp-2">
                  {forwardMsg.content || forwardMsg.attachmentName || 'Medya eki'}
                </p>
              </Card>

              <Input
                size="sm"
                leftIcon={Search}
                value={forwardSearch}
                onChange={(e) => setForwardSearch(e.target.value)}
                placeholder="Hedef kanal veya kişi ara..."
                aria-label="İletim hedefi ara"
              />

              {(() => {
                const q = forwardSearch.trim().toLowerCase();
                const filteredChannels = q
                  ? forwardChannels.filter(
                      (ch) =>
                        ch.name.toLowerCase().includes(q) ||
                        ch.topic.toLowerCase().includes(q)
                    )
                  : forwardChannels;
                const filteredDms = q
                  ? dmThreadsList.filter((thread) => {
                      const otherUid =
                        thread.participantUids.find((u) => u !== profile.uid) ||
                        thread.participantUids[0];
                      const meta = thread.participantProfiles[otherUid];
                      return (
                        (meta?.displayName || '').toLowerCase().includes(q) ||
                        (meta?.username || '').toLowerCase().includes(q)
                      );
                    })
                  : dmThreadsList;

                return (
                  <>
                    {allJoinedServers.length > 0 && (
                      <div className="space-y-2">
                        <Select
                          size="sm"
                          label="Sunucu Kanalına İlet"
                          value={forwardServerId}
                          onChange={(e) => setForwardServerId(e.target.value)}
                          options={allJoinedServers.map((s) => ({
                            value: s.serverId,
                            label: s.name,
                          }))}
                        />
                        {filteredChannels.length === 0 ? (
                          <p className="text-xs text-[var(--orb-text-muted)] py-2">
                            Eşleşen sunucu kanalı bulunamadı.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto orbit-scroll">
                            {filteredChannels.map((ch) => (
                              <Button
                                key={ch.id}
                                variant="secondary"
                                size="sm"
                                disabled={forwardingBusy}
                                leftIcon={Hash}
                                onClick={() =>
                                  void handleForwardToTarget({
                                    type: 'channel',
                                    serverId: forwardServerId,
                                    channelId: ch.id,
                                  })
                                }
                                className="justify-start truncate"
                              >
                                {ch.name}
                              </Button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {dmThreadsList.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
                          Doğrudan Mesaja İlet
                        </p>
                        {filteredDms.length === 0 ? (
                          <p className="text-xs text-[var(--orb-text-muted)] py-2">
                            Eşleşen DM sohbeti bulunamadı.
                          </p>
                        ) : (
                          <div className="space-y-1.5 max-h-40 overflow-y-auto orbit-scroll">
                            {filteredDms.map((thread) => {
                              const otherUid =
                                thread.participantUids.find((u) => u !== profile.uid) ||
                                thread.participantUids[0];
                              const meta = thread.participantProfiles[otherUid];
                              return (
                                <button
                                  key={thread.id}
                                  type="button"
                                  disabled={forwardingBusy}
                                  onClick={() =>
                                    void handleForwardToTarget({ type: 'dm', dmThread: thread })
                                  }
                                  className="w-full px-3 py-2 rounded-[var(--orb-radius-md)] orbit-surface hover:border-[var(--orb-accent)] flex items-center justify-between gap-2 text-left cursor-pointer"
                                >
                                  <span className="text-xs font-semibold text-[var(--orb-text-primary)] truncate">
                                    {meta?.displayName || 'DM Sohbeti'}
                                  </span>
                                  <span className="text-[11px] text-[var(--orb-accent-text)] shrink-0">
                                    İlet →
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          )}
        </Modal>

        {/* Reminder Modal */}
        <Modal
          open={Boolean(reminderMsg)}
          onClose={() => !reminderBusy && setReminderMsg(null)}
          title="Hatırlatıcı Oluştur"
          description="Hızlı zaman seç veya özel tarih/saat ve not belirle"
          size="md"
        >
          {reminderMsg && (
            <div className="space-y-3.5">
              <Card surface="dock" padding="sm" className="space-y-1">
                <p className="text-xs font-semibold text-[var(--orb-text-primary)]">
                  {reminderMsg.authorName}
                </p>
                <p className="text-xs text-[var(--orb-text-muted)] line-clamp-2">
                  {reminderMsg.content || reminderMsg.attachmentName || 'Medya eki'}
                </p>
              </Card>

              {reminderError && (
                <div
                  role="alert"
                  className="rounded-[var(--orb-radius-md)] border border-[var(--orb-danger)] bg-[var(--orb-danger-soft)] px-3 py-2 text-xs text-[var(--orb-danger-text)]"
                >
                  {reminderError}
                </div>
              )}

              <Input
                id="rem-custom-note"
                label="HATIRLATICI NOTU (İSTEĞE BAĞLI)"
                size="sm"
                maxLength={160}
                value={reminderNote}
                onChange={(e) => setReminderNote(e.target.value)}
                placeholder="ör. Akşam yanıtla ve dosyayı kontrol et"
              />

              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                  Hızlı Seçenekler
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: '15 Dakika Sonra', mins: 15 },
                    { label: '1 Saat Sonra', mins: 60 },
                    { label: '3 Saat Sonra', mins: 180 },
                    { label: 'Yarın (24 Saat)', mins: 1440 },
                  ].map((opt) => (
                    <Button
                      key={opt.mins}
                      variant="secondary"
                      size="sm"
                      leftIcon={Clock}
                      disabled={reminderBusy}
                      onClick={() => void handleCreateReminderPreset(opt.mins)}
                    >
                      {opt.label}
                    </Button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleCreateCustomReminder} className="space-y-2.5 pt-1 border-t border-[var(--orb-divider)]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                  Özel Tarih ve Saat
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Input
                    id="rem-custom-date"
                    label="TARİH"
                    type="date"
                    size="sm"
                    value={reminderDate}
                    onChange={(e) => setReminderDate(e.target.value)}
                  />
                  <Input
                    id="rem-custom-time"
                    label="SAAT"
                    type="time"
                    size="sm"
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                  />
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  fullWidth
                  leftIcon={Clock}
                  loading={reminderBusy}
                >
                  Özel Hatırlatıcı Kur
                </Button>
              </form>
            </div>
          )}
        </Modal>

        {/* Message Apps (Uygulamalar) Modal */}
        <Modal
          open={Boolean(appTargetMsg)}
          onClose={() => setAppTargetMsg(null)}
          title="Mesaj Uygulamaları"
          size="sm"
          footer={
            <Button variant="secondary" onClick={() => setAppTargetMsg(null)}>
              Kapat
            </Button>
          }
        >
          {appTargetMsg && (
            <div className="space-y-3">
              <Card surface="dock" padding="sm" elevation={0} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[var(--orb-text-primary)] truncate">
                    {appTargetMsg.authorName}
                  </p>
                  <Badge tone="neutral" size="sm">
                    {(appTargetMsg.content || '').trim()
                      ? `${(appTargetMsg.content || '').trim().split(/\s+/).length} kelime`
                      : appTargetMsg.attachmentType || 'Medya'}
                  </Badge>
                </div>
                <p className="text-xs text-[var(--orb-text-muted)] line-clamp-3">
                  {appTargetMsg.content || appTargetMsg.attachmentName || 'Medya eki'}
                </p>
              </Card>

              <div className="space-y-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  fullWidth
                  leftIcon={Bookmark}
                  onClick={() => {
                    const target = appTargetMsg;
                    setAppTargetMsg(null);
                    void saveUserBookmark({
                      ownerUid: profile.uid,
                      sourceType: dmThread ? 'dm' : 'channel',
                      serverId: serverId || undefined,
                      channelId: channel?.id,
                      channelName: dmThread ? peerMeta?.displayName || 'DM' : channel?.name,
                      threadId: dmThread?.id,
                      messageId: target.id,
                      authorName: target.authorName,
                      contentPreview: target.content || target.attachmentName || 'Medya eki',
                    })
                      .then(() => onToast?.('Mesaj kaydedilenlere eklendi.'))
                      .catch(() => onToast?.('Mesaj kaydedilemedi.'));
                  }}
                >
                  Kaydedilenlere Aktar
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  fullWidth
                  leftIcon={Clock}
                  onClick={() => {
                    const target = appTargetMsg;
                    setAppTargetMsg(null);
                    setReminderMsg(target);
                  }}
                >
                  Zamanlı Hatırlatıcı Kur
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  fullWidth
                  leftIcon={Copy}
                  onClick={() => {
                    const payload = {
                      messageId: appTargetMsg.id,
                      author: appTargetMsg.authorName,
                      channel: dmThread ? peerMeta?.displayName || 'DM' : channel?.name || '',
                      content: appTargetMsg.content || '',
                      attachmentType: appTargetMsg.attachmentType || null,
                    };
                    void navigator.clipboard?.writeText(JSON.stringify(payload, null, 2));
                    onToast?.('Mesaj JSON özeti panoya kopyalandı.');
                    setAppTargetMsg(null);
                  }}
                >
                  Yapılandırılmış JSON Kopyala
                </Button>
              </div>
            </div>
          )}
        </Modal>

        <OrbitImageLightbox
          image={lightboxImage}
          onClose={() => setLightboxImage(null)}
        />
      </div>

      <AnimatePresence>
        {activeThreadMessage && serverId && channel && (
          <ThreadDrawer
            serverId={serverId}
            serverName={serverName}
            channelId={channel.id}
            channelName={channel.name}
            parentMessage={activeThreadMessage}
            profile={profile}
            canSendMessages={canSendMessages}
            canManageMessages={canManageMessages}
            autoArchiveMinutes={channel.threadAutoArchiveMinutes}
            serverEmojis={serverEmojis}
            showEmbeds={effectiveShowEmbeds}
            openLinksInApp={settings.browser.openLinksInApp}
            linkWarning={settings.privacy.linkWarning}
            onClose={() => setActiveThreadMessageId(null)}
            onOpenUserProfile={onOpenUserProfile}
            onToast={onToast}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
