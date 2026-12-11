import React, { useMemo, useState } from 'react';
import { Check, Link2, Plus, Search, UserPlus, Users, UsersRound, X } from 'lucide-react';
import { Button, Divider, Icon, IconButton, Input, ScrollArea } from '../design-system';
import { useOrbitSettings } from '../context/SettingsContext';
import {
  ORBIT_STATUS_META,
  type DmThreadItem,
  type GroupChatItem,
  type OrbitPresenceStatus,
  type UserPersonalNote,
  type UserPublicProfile,
} from '../lib/orbitTypes';
import type { OrbitFriendsTabId } from './OrbitFriendsHub';
import { OrbitAvatar } from './OrbitBrand';
import { OrbitEmptyState, OrbitSearchEmptyState } from './OrbitStateViews';

export function DmInboxSidebar({
  profile,
  threads,
  activeThreadId,
  groupChats = [],
  activeGroupChatId = null,
  notesMap = {},
  liveStatusByUid = {},
  liveProfilesByUid = {},
  onOpenFriendsView,
  onSelectThread,
  onSelectGroupChat,
  onOpenCreateGroup,
  onOpenUserProfile,
}: {
  profile: UserPublicProfile;
  threads: DmThreadItem[];
  activeThreadId: string | null;
  groupChats?: GroupChatItem[];
  activeGroupChatId?: string | null;
  notesMap?: Record<string, UserPersonalNote>;
  liveStatusByUid?: Record<string, OrbitPresenceStatus>;
  liveProfilesByUid?: Record<string, UserPublicProfile>;
  onOpenFriendsView: (tab?: OrbitFriendsTabId) => void;
  onSelectThread: (threadId: string) => void;
  onSelectGroupChat?: (groupId: string) => void;
  onOpenCreateGroup?: () => void;
  onOpenUserProfile: (peerUid: string) => void;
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

  const filteredGroups = useMemo(
    () =>
      groupChats.filter((g) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          g.name.toLowerCase().includes(q) ||
          (g.lastMessage || '').toLowerCase().includes(q)
        );
      }),
    [groupChats, searchQuery]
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
          <div className="flex items-center gap-1">
            {onOpenCreateGroup && (
              <IconButton
                icon={UsersRound}
                label="Yeni grup sohbeti oluştur"
                tone="secondary"
                size="sm"
                onClick={onOpenCreateGroup}
              />
            )}
            <IconButton
              icon={Plus}
              label="Yeni sohbet veya arkadaş ekle"
              tone="primary"
              size="sm"
              onClick={() => onOpenFriendsView('add')}
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5">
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
            className="flex-1 h-9 px-2.5 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] hover:bg-[var(--orb-bg-hover)] text-xs font-semibold text-[var(--orb-text-primary)] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer min-w-0"
          >
            <Icon icon={UserPlus} size="xs" tone="primary" className="shrink-0" />
            <span className="truncate">Arkadaş Ekle</span>
          </button>
          {onOpenCreateGroup && (
            <button
              type="button"
              onClick={onOpenCreateGroup}
              className="h-9 px-2.5 rounded-[var(--orb-radius-md)] bg-[var(--orb-accent-soft)] border border-[var(--orb-accent)]/30 hover:bg-[var(--orb-accent)]/20 text-xs font-semibold text-[var(--orb-accent-text)] inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer shrink-0"
              title="Arkadaşlarınla grup sohbeti kur"
            >
              <Icon icon={UsersRound} size="xs" tone="accent" />
              <span>Grup</span>
            </button>
          )}
        </div>

        {searchOpen && (
          <Input
            size="sm"
            autoFocus
            leftIcon={Search}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Sohbet veya grup bul..."
            aria-label="Sohbet veya grup bul"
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
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onOpenUserProfile(otherUid)}
                      className="w-11 h-11 rounded-[var(--orb-radius-lg)] orbit-surface hover:bg-[var(--orb-bg-hover)] flex items-center justify-center relative shrink-0 cursor-pointer"
                      title={`${displayName} · ${ORBIT_STATUS_META[peerStatus].label}`}
                      aria-label={`${displayName} profilini aç`}
                    >
                      <OrbitAvatar
                        avatarId={avatarId}
                        customUrl={customUrl}
                        displayName={displayName}
                        size="sm"
                        frame={frame}
                      />
                      <span
                        title={ORBIT_STATUS_META[peerStatus].label}
                        className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[var(--orb-bg-sidebar)] ${
                          ORBIT_STATUS_META[peerStatus].dotClass
                        }`}
                      />
                    </button>
                  );
                })}
            </div>
          </div>
        )}

        {/* Group Chats Section */}
        {filteredGroups.length > 0 && onSelectGroupChat && (
          <div className="space-y-1">
            <div className="px-2 pt-1 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                Grup Sohbetleri
              </span>
              {onOpenCreateGroup && (
                <button
                  type="button"
                  onClick={onOpenCreateGroup}
                  className="text-[11px] font-medium text-[var(--orb-accent-text)] hover:underline cursor-pointer"
                >
                  + Yeni
                </button>
              )}
            </div>
            <div className="space-y-0.5">
              {filteredGroups.map((g) => {
                const active = activeGroupChatId === g.id;
                const isUnread =
                  !active &&
                  Boolean(g.lastSenderUid) &&
                  g.lastSenderUid !== profile.uid;
                const showPreview = settings.appearance.dmPreviewMode !== 'none';
                const initials = g.name
                  .split(/\s+/)
                  .map((w) => w[0] || '')
                  .join('')
                  .slice(0, 2)
                  .toUpperCase() || 'GR';
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onSelectGroupChat(g.id)}
                    className={`w-full min-h-[44px] sm:min-h-[40px] px-2 py-1.5 rounded-[var(--orb-radius-md)] flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)]'
                        : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)]'
                    }`}
                  >
                    {g.photoUrl ? (
                      <img
                        src={g.photoUrl}
                        alt={g.name}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-[var(--orb-radius-md)] object-cover border border-[var(--orb-border-subtle)] shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-[var(--orb-radius-md)] bg-gradient-to-br from-indigo-500 to-fuchsia-600 flex items-center justify-center text-xs font-bold text-white shrink-0">
                        {initials}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <p
                          className={`text-[13px] truncate leading-tight ${
                            isUnread
                              ? 'font-bold text-[var(--orb-text-primary)]'
                              : 'font-medium text-[var(--orb-text-primary)]'
                          }`}
                        >
                          {g.name}
                        </p>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <span className="text-[10px] font-semibold text-[var(--orb-text-muted)] tabular-nums">
                            {g.memberUids.length} üye
                          </span>
                          {isUnread && (
                            <span
                              className="w-2 h-2 rounded-full bg-[var(--orb-accent)] shrink-0"
                              title="Son gelen mesaj"
                            />
                          )}
                        </span>
                      </div>
                      {showPreview && (
                        <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                          {g.lastMessage || 'Grup sohbeti başlatıldı'}
                        </p>
                      )}
                    </div>
                  </button>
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
            filteredGroups.length > 0 ? null : searchQuery.trim() ? (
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
                        `https://orbit.chat/kullanici/${profile.username}`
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
                description="Arkadaşlar sekmesinden bir arkadaşını seçebilir veya yeni bir grup sohbeti kurabilirsin."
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
              const active = activeThreadId === t.id && !activeGroupChatId;
              const isBlocked = Boolean(notesMap[otherUid]?.blocked);
              const showPreview =
                !isBlocked && settings.appearance.dmPreviewMode !== 'none';
              const isUnread =
                !active &&
                !isBlocked &&
                t.lastSenderUid &&
                t.lastSenderUid !== profile.uid;

              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectThread(t.id)}
                  className={`w-full min-h-[44px] sm:min-h-[38px] px-2 py-1.5 rounded-[var(--orb-radius-md)] flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)]'
                      : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)]'
                  }`}
                >
                  <div className="relative shrink-0">
                    <OrbitAvatar
                      avatarId={avatarId}
                      customUrl={customUrl}
                      displayName={displayName}
                      size="sm"
                      frame={frame}
                    />
                    <span
                      title={ORBIT_STATUS_META[peerStatus].label}
                      className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[var(--orb-bg-sidebar)] ${
                        ORBIT_STATUS_META[peerStatus].dotClass
                      }`}
                    />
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
                        {displayName}
                      </p>
                      {isBlocked ? (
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
                          {t.lastMessage}
                        </p>
                      )
                    )}
                  </div>
                </button>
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
              void navigator.clipboard?.writeText(`https://orbit.chat/kullanici/${profile.username}`);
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
