import React, { useMemo, useState } from 'react';
import { Check, Link2, Plus, Search, UserPlus, Users, X } from 'lucide-react';
import { Button, Divider, Icon, IconButton, Input, ScrollArea } from '../design-system';
import { useOrbitSettings } from '../context/SettingsContext';
import {
  ORBIT_STATUS_META,
  type DmThreadItem,
  type GroupChatItem,
  type OrbitAvatarId,
  type OrbitPresenceStatus,
  type UserPersonalNote,
  type UserPublicProfile,
} from '../lib/orbitTypes';
import type { OrbitFriendsTabId } from './OrbitFriendsHub';
import { OrbitAvatar } from './OrbitBrand';
import { OrbitEmptyState, OrbitSearchEmptyState } from './OrbitStateViews';
import { useDeletedUserFlag } from '../lib/orbitAdminService';
import { DELETED_USER_DISPLAY_NAME } from '../lib/orbitAdminTypes';

function DmActivePeerButton({
  otherUid,
  displayName,
  avatarId,
  customUrl,
  frame,
  peerStatus,
  onOpenUserProfile,
}: {
  otherUid: string;
  displayName: string;
  avatarId: OrbitAvatarId;
  customUrl?: string;
  frame?: string;
  peerStatus: OrbitPresenceStatus;
  onOpenUserProfile: (uid: string) => void;
}) {
  const isDeleted = useDeletedUserFlag(otherUid, displayName);
  const shownName = isDeleted ? DELETED_USER_DISPLAY_NAME : displayName;
  const shownAvatarId: OrbitAvatarId = isDeleted ? 'monogram' : avatarId;
  const shownCustomUrl = isDeleted ? '' : customUrl;
  const effectiveStatus: OrbitPresenceStatus = isDeleted ? 'offline' : peerStatus;

  return (
    <button
      type="button"
      onClick={() => onOpenUserProfile(otherUid)}
      className="w-11 h-11 rounded-[var(--orb-radius-lg)] orbit-surface hover:bg-[var(--orb-bg-hover)] flex items-center justify-center relative shrink-0 cursor-pointer"
      title={`${shownName} · ${isDeleted ? 'Silinmiş Hesap' : ORBIT_STATUS_META[effectiveStatus].label}`}
      aria-label={`${shownName} profilini aç`}
    >
      <OrbitAvatar
        avatarId={shownAvatarId}
        customUrl={shownCustomUrl}
        displayName={shownName}
        size="sm"
        frame={isDeleted ? undefined : frame}
      />
      {!isDeleted && (
        <span
          title={ORBIT_STATUS_META[effectiveStatus].label}
          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[var(--orb-bg-sidebar)] ${
            ORBIT_STATUS_META[effectiveStatus].dotClass
          }`}
        />
      )}
    </button>
  );
}

function DmThreadRowButton({
  thread,
  otherUid,
  displayName,
  avatarId,
  customUrl,
  frame,
  peerStatus,
  active,
  isBlocked,
  showPreview,
  isUnread,
  onSelectThread,
}: {
  thread: DmThreadItem;
  otherUid: string;
  displayName: string;
  avatarId: OrbitAvatarId;
  customUrl?: string;
  frame?: string;
  peerStatus: OrbitPresenceStatus;
  active: boolean;
  isBlocked: boolean;
  showPreview: boolean;
  isUnread: boolean;
  onSelectThread: (threadId: string) => void;
}) {
  const isDeleted = useDeletedUserFlag(otherUid, displayName);
  const shownName = isDeleted ? DELETED_USER_DISPLAY_NAME : displayName;
  const shownAvatarId: OrbitAvatarId = isDeleted ? 'monogram' : avatarId;
  const shownCustomUrl = isDeleted ? '' : customUrl;
  const effectiveStatus: OrbitPresenceStatus = isDeleted ? 'offline' : peerStatus;

  return (
    <button
      type="button"
      onClick={() => onSelectThread(thread.id)}
      className={`w-full min-h-[44px] sm:min-h-[38px] px-2 py-1.5 rounded-[var(--orb-radius-md)] flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
        active
          ? 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)]'
          : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)]'
      }`}
    >
      <div className="relative shrink-0">
        <OrbitAvatar
          avatarId={shownAvatarId}
          customUrl={shownCustomUrl}
          displayName={shownName}
          size="sm"
          frame={isDeleted ? undefined : frame}
        />
        {!isDeleted && (
          <span
            title={ORBIT_STATUS_META[effectiveStatus].label}
            className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[var(--orb-bg-sidebar)] ${
              ORBIT_STATUS_META[effectiveStatus].dotClass
            }`}
          />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1.5">
          <p
            className={`text-[13px] truncate leading-tight ${
              isUnread
                ? 'font-bold text-[var(--orb-text-primary)]'
                : 'font-medium text-[var(--orb-text-primary)]'
            }`}
          >
            {shownName}
          </p>
          {isDeleted ? (
            <span className="text-[10px] font-semibold text-[var(--orb-text-muted)] shrink-0">
              Silindi
            </span>
          ) : isBlocked ? (
            <span className="text-[10px] font-semibold text-[var(--orb-danger-text)] shrink-0">
              Engelli
            </span>
          ) : isUnread ? (
            <span
              className="w-2 h-2 rounded-full bg-[var(--orb-accent)] shrink-0"
              title="Son gelen mesaj"
            />
          ) : null}
        </div>
        {isBlocked ? (
          <p className="text-[11px] text-[var(--orb-danger-text)] truncate">
            Engellenen kullanıcı
          </p>
        ) : (
          showPreview && (
            <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
              {thread.lastMessage}
            </p>
          )
        )}
      </div>
    </button>
  );
}

export function DmInboxSidebar({
  profile,
  threads,
  activeThreadId,
  notesMap = {},
  liveStatusByUid = {},
  liveProfilesByUid = {},
  onOpenFriendsView,
  onSelectThread,
  onOpenUserProfile,
  groupChats = [],
  activeGroupChatId = null,
  onSelectGroupChat,
  onOpenCreateGroup,
}: {
  profile: UserPublicProfile;
  threads: DmThreadItem[];
  activeThreadId: string | null;
  notesMap?: Record<string, UserPersonalNote>;
  liveStatusByUid?: Record<string, OrbitPresenceStatus>;
  liveProfilesByUid?: Record<string, UserPublicProfile>;
  onOpenFriendsView: (tab?: OrbitFriendsTabId) => void;
  onSelectThread: (threadId: string) => void;
  onOpenUserProfile: (peerUid: string) => void;
  groupChats?: GroupChatItem[];
  activeGroupChatId?: string | null;
  onSelectGroupChat?: (groupId: string) => void;
  onOpenCreateGroup?: () => void;
}) {
  const { settings } = useOrbitSettings();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);

  const friendsList = useMemo(
    () => Object.values(notesMap).filter((n) => n.isFriend && !n.blocked),
    [notesMap]
  );

  const onlineFriendsCount = useMemo(
    () =>
      friendsList.filter((n) => {
        const st = liveStatusByUid[n.targetUid] || liveProfilesByUid[n.targetUid]?.status;
        return st === 'online' || st === 'idle' || st === 'dnd';
      }).length,
    [friendsList, liveStatusByUid, liveProfilesByUid]
  );

  const filteredThreads = useMemo(
    () =>
      threads.filter((t) => {
        const otherUid = t.participantUids.find((id) => id !== profile.uid) || t.participantUids[0];
        const liveP = liveProfilesByUid[otherUid];
        const meta = t.participantProfiles[otherUid];
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          (liveP?.displayName || meta?.displayName || '').toLowerCase().includes(q) ||
          (liveP?.username || meta?.username || '').toLowerCase().includes(q) ||
          t.lastMessage.toLowerCase().includes(q)
        );
      }),
    [threads, profile.uid, liveProfilesByUid, searchQuery]
  );

  const isFriendsViewActive = activeThreadId === null && !activeGroupChatId;

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Header + Quick Search & Add */}
      <div className="px-3 pt-3 pb-2.5 border-b border-[var(--orb-divider)] space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[var(--orb-text-primary)] tracking-tight">
            Mesajlar
          </h2>
          <IconButton
            icon={Plus}
            label="Yeni sohbet veya arkadaş ekle"
            tone="primary"
            size="sm"
            onClick={() => onOpenFriendsView('add')}
          />
        </div>

        <div className="flex items-center gap-2">
          <IconButton
            icon={searchOpen ? X : Search}
            label={searchOpen ? 'Aramayı kapat' : 'Sohbetlerde ara'}
            tone="secondary"
            size="sm"
            active={searchOpen}
            onClick={() => {
              setSearchOpen((prev) => {
                if (prev) setSearchQuery('');
                return !prev;
              });
            }}
          />
          <button
            type="button"
            onClick={() => onOpenFriendsView('add')}
            className="flex-1 h-9 px-3 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] hover:bg-[var(--orb-bg-hover)] text-xs font-semibold text-[var(--orb-text-primary)] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Icon icon={UserPlus} size="xs" tone="primary" />
            <span>Arkadaş Ekle</span>
          </button>
        </div>

        {searchOpen && (
          <Input
            size="sm"
            autoFocus
            leftIcon={Search}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Sohbet bul..."
            aria-label="Sohbet bul"
            className="h-8"
          />
        )}
      </div>

      <ScrollArea className="flex-1 px-2 py-2.5 space-y-3">
        {/* Primary Friends Hub Nav Row */}
        <button
          type="button"
          onClick={() => onOpenFriendsView(onlineFriendsCount > 0 ? 'online' : 'all')}
          aria-label={`Arkadaşlar (${
            friendsList.length > 0
              ? `${onlineFriendsCount} çevrimiçi, ${friendsList.length} toplam`
              : 'tümü'
          })`}
          className={`w-full min-h-[42px] px-2.5 rounded-[var(--orb-radius-md)] flex items-center justify-between gap-3 text-sm font-semibold transition-colors cursor-pointer ${
            isFriendsViewActive
              ? 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)]'
              : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)]'
          }`}
        >
          <span className="inline-flex items-center gap-2.5 min-w-0">
            <Icon
              icon={Users}
              size="sm"
              tone={isFriendsViewActive ? 'primary' : 'muted'}
              className="shrink-0"
            />
            <span className="truncate">Arkadaşlar</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--orb-text-muted)] tabular-nums shrink-0">
            {onlineFriendsCount > 0 && (
              <span className="inline-flex items-center gap-1 text-[var(--orb-success-text)]">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--orb-success)]" />
                {onlineFriendsCount}
              </span>
            )}
            {friendsList.length > 0 && (
              <span>{onlineFriendsCount > 0 ? `/ ${friendsList.length}` : friendsList.length}</span>
            )}
          </span>
        </button>

        {(groupChats.length > 0 || onOpenCreateGroup) && (
          <section className="space-y-1.5" aria-label="Grup sohbetleri">
            <div className="px-2 pt-1 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                Grup Sohbetleri
              </span>
              {onOpenCreateGroup && (
                <Button variant="secondary" size="sm" leftIcon={Users} onClick={onOpenCreateGroup}>
                  Grup
                </Button>
              )}
            </div>
            {groupChats.map((group) => {
              const active = activeGroupChatId === group.id;
              const unread = Boolean(group.lastMessage && group.lastSenderUid && group.lastSenderUid !== profile.uid && !active);
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => onSelectGroupChat?.(group.id)}
                  className={`w-full min-h-[44px] px-2 py-1.5 rounded-[var(--orb-radius-md)] flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)]'
                      : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)]'
                  }`}
                  aria-label={group.name}
                >
                  {group.photoUrl ? (
                    <img src={group.photoUrl} alt="" className="w-8 h-8 rounded-lg object-cover shrink-0" />
                  ) : (
                    <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-600 to-violet-700 flex items-center justify-center text-[11px] font-bold text-white shrink-0">
                      {group.initials || group.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[13px] ${unread ? 'font-bold' : 'font-medium'} text-[var(--orb-text-primary)]`}>
                      {group.name}
                    </span>
                    <span className="block truncate text-[11px] text-[var(--orb-text-muted)]">
                      {group.lastMessage || `${group.memberUids.length} üye`}
                    </span>
                  </span>
                  {unread && <span className="w-2 h-2 rounded-full bg-[var(--orb-accent)] shrink-0" aria-label="Okunmamış mesaj" />}
                </button>
              );
            })}
          </section>
        )}

        {/* Active Peers Strip */}
        {settings.appearance.showDmActivityCards && threads.length > 0 && (
          <div className="px-1 space-y-1.5">
            <p className="px-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
              Şimdi Aktif
            </p>
            <div className="flex items-center gap-2 overflow-x-auto pb-1 px-1">
              {threads
                .filter((t) => {
                  const otherUid = t.participantUids.find((id) => id !== profile.uid) || '';
                  return !notesMap[otherUid]?.blocked;
                })
                .slice(0, 6)
                .map((t) => {
                  const otherUid =
                    t.participantUids.find((id) => id !== profile.uid) || t.participantUids[0];
                  const meta = t.participantProfiles[otherUid];
                  const liveP = liveProfilesByUid[otherUid];
                  const displayName = liveP?.displayName || meta?.displayName;
                  const avatarId = liveP?.avatarId || meta?.avatarId;
                  const customUrl = liveP?.customAvatarUrl ?? meta?.customAvatarUrl;
                  const frame = liveP?.avatarFrame || meta?.avatarFrame;
                  if (!displayName || !avatarId) return null;
                  const peerStatus: OrbitPresenceStatus =
                    liveStatusByUid[otherUid] || liveP?.status || meta?.status || 'offline';
                  return (
                    <DmActivePeerButton
                      key={t.id}
                      otherUid={otherUid}
                      displayName={displayName}
                      avatarId={avatarId}
                      customUrl={customUrl}
                      frame={frame}
                      peerStatus={peerStatus}
                      onOpenUserProfile={onOpenUserProfile}
                    />
                  );
                })}
            </div>
          </div>
        )}

        {/* Section Header when threads exist */}
        {threads.length > 0 && (
          <div className="px-2 pt-1 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
              Direkt Mesajlar
            </span>
            <button
              type="button"
              onClick={() => onOpenFriendsView('all')}
              className="text-[11px] font-medium text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
            >
              Kişiler
            </button>
          </div>
        )}

        {/* Conversation List or Empty State */}
        <div className="space-y-0.5">
          {filteredThreads.length === 0 ? (
            searchQuery.trim() ? (
              <OrbitSearchEmptyState
                compact
                query={searchQuery}
                onClear={() => setSearchQuery('')}
              />
            ) : friendsList.length === 0 ? (
              <OrbitEmptyState
                compact
                pose="happy"
                title="Henüz DM sohbetin yok"
                description="Arkadaş ekle veya profil bağlantını paylaşarak sohbet başlat."
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={UserPlus}
                    onClick={() => onOpenFriendsView('add')}
                  >
                    Arkadaş Ekle
                  </Button>
                }
                secondaryAction={
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={copiedInvite ? Check : Link2}
                    onClick={() => {
                      void navigator.clipboard?.writeText(
                        `https://orbitsohbet.com/kullanici/${profile.username}`
                      );
                      setCopiedInvite(true);
                      window.setTimeout(() => setCopiedInvite(false), 1800);
                    }}
                  >
                    {copiedInvite ? 'Bağlantı Kopyalandı' : 'Davet Et'}
                  </Button>
                }
              />
            ) : (
              <OrbitEmptyState
                compact
                pose="curious"
                title="Henüz mesajlaşma yok"
                description="Arkadaşlar sekmesinden bir arkadaşını seçip mesaj gönderebilirsin."
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={Users}
                    onClick={() => onOpenFriendsView('all')}
                  >
                    Arkadaşları Gör
                  </Button>
                }
              />
            )
          ) : (
            filteredThreads.map((t) => {
              const otherUid =
                t.participantUids.find((id) => id !== profile.uid) || t.participantUids[0];
              const meta = t.participantProfiles[otherUid];
              const liveP = liveProfilesByUid[otherUid];
              const displayName = liveP?.displayName || meta?.displayName;
              const avatarId = liveP?.avatarId || meta?.avatarId;
              const customUrl = liveP?.customAvatarUrl ?? meta?.customAvatarUrl;
              const frame = liveP?.avatarFrame || meta?.avatarFrame;
              if (!displayName || !avatarId) return null;

              const peerStatus: OrbitPresenceStatus =
                liveStatusByUid[otherUid] || liveP?.status || meta?.status || 'offline';
              const active = activeThreadId === t.id;
              const isBlocked = Boolean(notesMap[otherUid]?.blocked);
              const showPreview =
                !isBlocked && settings.appearance.dmPreviewMode !== 'none';
              const isUnread =
                !active &&
                !isBlocked &&
                t.lastSenderUid &&
                t.lastSenderUid !== profile.uid;

              return (
                <DmThreadRowButton
                  key={t.id}
                  thread={t}
                  otherUid={otherUid}
                  displayName={displayName}
                  avatarId={avatarId}
                  customUrl={customUrl}
                  frame={frame}
                  peerStatus={peerStatus}
                  active={active}
                  isBlocked={isBlocked}
                  showPreview={showPreview}
                  isUnread={Boolean(isUnread)}
                  onSelectThread={onSelectThread}
                />
              );
            })
          )}
        </div>

        <Divider className="mx-1 my-2" />

        {/* Invite Link Strip */}
        <div className="mx-1 flex items-center justify-between gap-2 px-1.5">
          <span className="text-[11px] text-[var(--orb-text-muted)] truncate">@{profile.username}</span>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={copiedInvite ? Check : Link2}
            onClick={() => {
              void navigator.clipboard?.writeText(`https://orbitsohbet.com/kullanici/${profile.username}`);
              setCopiedInvite(true);
              window.setTimeout(() => setCopiedInvite(false), 1800);
            }}
            className="whitespace-nowrap shrink-0"
          >
            {copiedInvite ? 'Kopyalandı' : 'Bağlantı'}
          </Button>
        </div>
      </ScrollArea>
    </div>
  );
}
