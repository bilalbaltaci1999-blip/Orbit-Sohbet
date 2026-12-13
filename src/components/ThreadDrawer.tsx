import React, { useEffect, useRef, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  Bell,
  BellOff,
  Lock,
  MessageSquareText,
  Send,
  SmilePlus,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { Badge, Button, Icon, IconButton, ScrollArea } from '../design-system';
import { db } from '../lib/firebase';
import { sendThreadMessage, updateChannelMessageActions } from '../lib/orbitFirestore';
import type {
  ChannelMessageItem,
  ServerEmojiItem,
  ThreadMessageItem,
  UserPublicProfile,
} from '../lib/orbitTypes';
import { insertTextAtSelection } from '../lib/orbitValidation';
import { OrbitAvatar } from './OrbitBrand';
import { OrbitMarkdown } from './OrbitMarkdown';
import { OrbitMediaPicker } from './OrbitMediaComponents';
import { useDeletedUserFlag } from '../lib/orbitAdminService';
import { DELETED_USER_DISPLAY_NAME } from '../lib/orbitAdminTypes';

function formatAutoArchiveLabel(mins?: number): string {
  if (!mins) return '24 saat';
  if (mins < 1440) return `${Math.round(mins / 60)} saat`;
  const days = Math.round(mins / 1440);
  return `${days} gün`;
}

function ThreadReplyItem({
  reply,
  currentUsername,
  serverEmojis,
  showEmbeds,
  openLinksInApp,
  linkWarning,
  onOpenUserProfile,
}: {
  reply: ThreadMessageItem;
  currentUsername: string;
  serverEmojis: ServerEmojiItem[];
  showEmbeds: boolean;
  openLinksInApp: boolean;
  linkWarning: boolean;
  onOpenUserProfile: (uid: string) => void;
}) {
  const isDeleted = useDeletedUserFlag(reply.authorUid, reply.authorName);
  const shownName = isDeleted ? DELETED_USER_DISPLAY_NAME : reply.authorName;
  const shownAvatarId = isDeleted ? 'monogram' : reply.authorAvatarId;

  return (
    <div className="flex items-start gap-2.5">
      <button
        type="button"
        onClick={() => onOpenUserProfile(reply.authorUid)}
        className="shrink-0 mt-0.5 cursor-pointer"
      >
        <OrbitAvatar avatarId={shownAvatarId} displayName={shownName} size="sm" />
      </button>
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-baseline gap-1.5">
          <button
            type="button"
            onClick={() => onOpenUserProfile(reply.authorUid)}
            className="text-xs font-semibold text-[var(--orb-text-primary)] hover:underline cursor-pointer truncate"
          >
            {shownName}
          </button>
          <span className="text-[10px] text-[var(--orb-text-muted)] tabular-nums shrink-0">
            {reply.createdAt?.toDate
              ? reply.createdAt.toDate().toLocaleTimeString('tr-TR', {
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'Şimdi'}
          </span>
        </div>
        <OrbitMarkdown
          content={reply.content}
          currentUsername={currentUsername}
          serverEmojis={serverEmojis}
          showEmbeds={showEmbeds}
          openLinksInApp={openLinksInApp}
          linkWarning={linkWarning}
        />
      </div>
    </div>
  );
}

export function ThreadDrawer({
  serverId,
  serverName,
  channelId,
  channelName,
  parentMessage,
  profile,
  canSendMessages,
  canManageMessages = false,
  autoArchiveMinutes,
  serverEmojis = [],
  showEmbeds,
  openLinksInApp = false,
  linkWarning = false,
  onClose,
  onOpenUserProfile,
  onToast,
}: {
  serverId: string;
  serverName?: string;
  channelId: string;
  channelName?: string;
  parentMessage: ChannelMessageItem;
  profile: UserPublicProfile;
  canSendMessages: boolean;
  canManageMessages?: boolean;
  autoArchiveMinutes?: number;
  serverEmojis?: ServerEmojiItem[];
  showEmbeds: boolean;
  openLinksInApp?: boolean;
  linkWarning?: boolean;
  onClose: () => void;
  onOpenUserProfile: (uid: string) => void;
  onToast?: (msg: string) => void;
}) {
  const [replies, setReplies] = useState<ThreadMessageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [togglingState, setTogglingState] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const caretRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const isParentDeleted = useDeletedUserFlag(parentMessage.authorUid, parentMessage.authorName);
  const shownParentName = isParentDeleted ? DELETED_USER_DISPLAY_NAME : parentMessage.authorName;
  const shownParentAvatarId = isParentDeleted ? 'monogram' : parentMessage.authorAvatarId;

  const syncThreadCaret = (el: HTMLInputElement | null) => {
    if (!el) return;
    caretRef.current = {
      start: el.selectionStart ?? el.value.length,
      end: el.selectionEnd ?? el.value.length,
    };
  };

  const explicitParticipants = parentMessage.threadParticipantUids || [];
  const participantSet = new Set([
    parentMessage.authorUid,
    ...explicitParticipants,
    ...replies.map((r) => r.authorUid),
  ]);
  const isJoined = explicitParticipants.includes(profile.uid);
  const isClosed = Boolean(parentMessage.threadClosed);
  const canModerateThread =
    canManageMessages || parentMessage.authorUid === profile.uid;

  useEffect(() => {
    setEmojiOpen(false);
    caretRef.current = { start: 0, end: 0 };
  }, [parentMessage.id]);

  useEffect(() => {
    setLoading(true);
    const q = query(
      collection(
        db,
        'servers',
        serverId,
        'channels',
        channelId,
        'messages',
        parentMessage.id,
        'threads'
      ),
      orderBy('createdAt', 'asc')
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const seen = new Set<string>();
        const list: ThreadMessageItem[] = [];
        for (const d of snap.docs) {
          if (seen.has(d.id)) continue;
          seen.add(d.id);
          list.push({ ...(d.data() as Omit<ThreadMessageItem, 'id'>), id: d.id });
        }
        setReplies(list);
        setLoading(false);
      },
      (err) => {
        console.error('Thread listener error:', err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [serverId, channelId, parentMessage.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [replies.length]);

  const handleToggleJoin = async () => {
    setTogglingState(true);
    const next = isJoined
      ? explicitParticipants.filter((u) => u !== profile.uid)
      : Array.from(new Set([...explicitParticipants, profile.uid]));
    try {
      await updateChannelMessageActions({
        serverId,
        channelId,
        messageId: parentMessage.id,
        threadParticipantUids: next,
      });
      onToast?.(
        isJoined ? 'Alt konu takibinden ayrıldın.' : 'Alt konuya katıldın ve bildirimler açık.'
      );
    } catch {
      onToast?.('Alt konu katılımı güncellenemedi.');
    } finally {
      setTogglingState(false);
    }
  };

  const handleToggleClosed = async () => {
    if (!canModerateThread) return;
    setTogglingState(true);
    try {
      await updateChannelMessageActions({
        serverId,
        channelId,
        messageId: parentMessage.id,
        threadClosed: !isClosed,
      });
      onToast?.(
        !isClosed
          ? 'Alt konu kapatıldı ve arşivlendi.'
          : 'Alt konu yeniden açıldı.'
      );
    } catch {
      onToast?.('Alt konu durumu güncellenemedi.');
    } finally {
      setTogglingState(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || !canSendMessages || isClosed || sending) return;
    setSending(true);
    setDraft('');
    setEmojiOpen(false);
    caretRef.current = { start: 0, end: 0 };
    try {
      await sendThreadMessage({
        serverId,
        channelId,
        messageId: parentMessage.id,
        profile,
        content: clean,
        notificationContext: {
          serverName,
          channelName,
          parentAuthorUid: parentMessage.authorUid,
          threadParticipantUids: Array.from(participantSet),
        },
      });
      if (!explicitParticipants.includes(profile.uid)) {
        void updateChannelMessageActions({
          serverId,
          channelId,
          messageId: parentMessage.id,
          threadParticipantUids: Array.from(new Set([...explicitParticipants, profile.uid])),
        });
      }
    } catch {
      setDraft(clean);
      onToast?.('Konu yanıtı gönderilemedi.');
    } finally {
      setSending(false);
    }
  };

  return (
    <motion.aside
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 24 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-y-0 right-0 z-[var(--orb-z-drawer)] w-full sm:w-96 xl:static xl:w-92 orbit-sidebar border-l border-[var(--orb-divider)] flex flex-col shrink-0 shadow-[var(--orb-shadow-4)] xl:shadow-none"
    >
      {/* Header */}
      <div className="h-12 px-3.5 border-b border-[var(--orb-divider)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Icon icon={MessageSquareText} size="sm" tone="accent" className="shrink-0" />
          <span className="text-sm font-bold text-[var(--orb-text-primary)] truncate">
            Alt Konu
          </span>
          <span className="text-xs text-[var(--orb-text-muted)] tabular-nums shrink-0">
            ({replies.length})
          </span>
          {isClosed && (
            <Badge tone="warning" size="sm">
              Kapalı
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <IconButton
            icon={isJoined ? BellOff : Bell}
            label={isJoined ? 'Alt konudan ayrıl' : 'Alt konuya katıl'}
            size="sm"
            active={isJoined}
            disabled={togglingState}
            onClick={() => void handleToggleJoin()}
          />
          {canModerateThread && (
            <IconButton
              icon={isClosed ? Unlock : Lock}
              label={isClosed ? 'Alt konuyu aç' : 'Alt konuyu kapat'}
              size="sm"
              tone="ghost"
              active={isClosed}
              className={isClosed ? 'text-[var(--orb-warning-text)]' : ''}
              disabled={togglingState}
              onClick={() => void handleToggleClosed()}
            />
          )}
          <IconButton icon={X} label="Alt konuyu kapat" size="sm" onClick={onClose} />
        </div>
      </div>

      {/* Thread Meta Bar */}
      <div className="px-3.5 py-2 border-b border-[var(--orb-divider)] bg-[var(--orb-bg-surface)] flex items-center justify-between gap-2 text-[11px] text-[var(--orb-text-muted)] shrink-0">
        <span className="inline-flex items-center gap-1.5">
          <Icon icon={Users} size="xs" tone="muted" />
          <span className="tabular-nums">{participantSet.size} katılımcı</span>
        </span>
        <span>Otomatik arşiv: {formatAutoArchiveLabel(autoArchiveMinutes)}</span>
      </div>

      {/* Parent Message Summary */}
      <div className="p-3.5 border-b border-[var(--orb-divider)] bg-[var(--orb-bg-dock)] space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <OrbitAvatar
              avatarId={shownParentAvatarId}
              displayName={shownParentName}
              size="xs"
            />
            <button
              type="button"
              onClick={() => onOpenUserProfile(parentMessage.authorUid)}
              className="text-xs font-semibold text-[var(--orb-text-primary)] hover:underline cursor-pointer truncate"
            >
              {shownParentName}
            </button>
            <span className="text-[10px] text-[var(--orb-text-muted)] shrink-0">Başlatan</span>
          </div>
          <Button
            variant={isJoined ? 'secondary' : 'primary'}
            size="sm"
            disabled={togglingState}
            onClick={() => void handleToggleJoin()}
          >
            {isJoined ? 'Ayrıl' : 'Katıl'}
          </Button>
        </div>
        <ScrollArea maxHeight="7rem">
          <OrbitMarkdown
            content={parentMessage.content || parentMessage.attachmentName || 'Medya eki'}
            currentUsername={profile.username}
            serverEmojis={serverEmojis}
            showEmbeds={false}
            openLinksInApp={openLinksInApp}
            linkWarning={linkWarning}
          />
        </ScrollArea>
      </div>

      {/* Replies Feed */}
      <ScrollArea className="flex-1 p-3.5 space-y-3">
        {loading ? (
          <p className="text-xs text-[var(--orb-text-muted)] text-center py-8">
            Yanıtlar yükleniyor...
          </p>
        ) : replies.length === 0 ? (
          <div className="py-10 text-center space-y-1.5">
            <p className="text-xs font-semibold text-[var(--orb-text-primary)]">
              Bu alt konuda henüz yanıt yok
            </p>
            <p className="text-[11px] text-[var(--orb-text-muted)]">
              Aşağıdan bu mesaj üzerine odaklanan ilk yanıtı gönder.
            </p>
          </div>
        ) : (
          replies.map((r) => (
            <ThreadReplyItem
              key={r.id}
              reply={r}
              currentUsername={profile.username}
              serverEmojis={serverEmojis}
              showEmbeds={showEmbeds}
              openLinksInApp={openLinksInApp}
              linkWarning={linkWarning}
              onOpenUserProfile={onOpenUserProfile}
            />
          ))
        )}
        <div ref={endRef} />
      </ScrollArea>

      {/* Composer */}
      {isClosed ? (
        <div className="p-3 border-t border-[var(--orb-divider)] text-xs text-[var(--orb-warning-text)] bg-[var(--orb-warning-soft)] text-center shrink-0">
          Bu alt konu arşivlenip kapatıldığı için yeni yanıt gönderilemez.
        </div>
      ) : canSendMessages ? (
        <div className="p-3 border-t border-[var(--orb-divider)] space-y-2 shrink-0 relative">
          {emojiOpen && (
            <div className="flex justify-start">
              <OrbitMediaPicker
                mode="emoji"
                allowGifTab={false}
                allowStickerTab={false}
                allowCustomTokens
                serverEmojis={serverEmojis}
                onSelectEmoji={(em) => {
                  const { start, end } = caretRef.current;
                  const { nextText, nextCaret } = insertTextAtSelection(
                    draftRef.current,
                    em,
                    start,
                    end
                  );
                  setDraft(nextText);
                  caretRef.current = { start: nextCaret, end: nextCaret };
                  window.requestAnimationFrame(() => {
                    const el = inputRef.current;
                    if (!el) return;
                    el.focus();
                    el.setSelectionRange(nextCaret, nextCaret);
                  });
                }}
                onClose={() => setEmojiOpen(false)}
              />
            </div>
          )}
          <form onSubmit={handleSendReply}>
            <div className="orbit-input rounded-[var(--orb-radius-md)] px-2.5 py-2 flex items-center gap-1.5">
              <IconButton
                icon={SmilePlus}
                label="Emoji ekle"
                size="sm"
                tone={emojiOpen ? 'primary' : 'ghost'}
                onClick={() => setEmojiOpen((v) => !v)}
              />
              <input
                ref={inputRef}
                type="text"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  syncThreadCaret(e.currentTarget);
                }}
                onClick={(e) => syncThreadCaret(e.currentTarget)}
                onKeyUp={(e) => syncThreadCaret(e.currentTarget)}
                onSelect={(e) => syncThreadCaret(e.currentTarget)}
                onFocus={(e) => syncThreadCaret(e.currentTarget)}
                placeholder="Alt konuya yanıt yaz..."
                aria-label="Alt konuya yanıt yaz"
                className="flex-1 bg-transparent text-xs text-[var(--orb-text-primary)] placeholder:text-[var(--orb-text-subtle)] focus:outline-none min-w-0"
              />
              <IconButton
                type="submit"
                icon={Send}
                tone="primary"
                size="sm"
                disabled={!draft.trim() || sending}
                label="Alt konuya yanıt gönder"
              />
            </div>
          </form>
        </div>
      ) : (
        <div className="p-3 border-t border-[var(--orb-divider)] text-[11px] text-[var(--orb-text-muted)] text-center shrink-0">
          Bu kanalda mesaj gönderme iznin yok.
        </div>
      )}
    </motion.aside>
  );
}

