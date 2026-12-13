import React, { useEffect, useMemo, useState } from 'react';
import { Timestamp } from 'firebase/firestore';
import {
  Ban,
  Bookmark,
  Check,
  Compass,
  EyeOff,
  Link2,
  Menu,
  MessageCircle,
  MoreVertical,
  Search,
  User,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  Button,
  Card,
  Dropdown,
  Icon,
  IconButton,
  Input,
  ScrollArea,
  type DropdownItem,
} from '../design-system';
import {
  createOrGetDmThread,
  fetchUserProfile,
  lookupUserByUsername,
  notifyFriendAddedOrAccepted,
  upsertPersonalNote,
} from '../lib/orbitFirestore';
import {
  ORBIT_STATUS_META,
  type DmThreadItem,
  type OrbitPresenceStatus,
  type UserPersonalNote,
  type UserPublicProfile,
} from '../lib/orbitTypes';
import { normalizeUsernameInput, resolveActiveCustomStatus } from '../lib/orbitValidation';
import { OrbitAvatar, OrbitDisplayName } from './OrbitBrand';
import { OrbitEmptyState, OrbitSearchEmptyState } from './OrbitStateViews';
import { checkUidDeleted } from '../lib/orbitAdminService';
import { DELETED_USER_DISPLAY_NAME, DELETED_USER_HANDLE } from '../lib/orbitAdminTypes';

export type OrbitFriendsTabId = 'online' | 'all' | 'blocked' | 'ignored' | 'add';

export function OrbitFriendsHub({
  profile,
  notesMap = {},
  threads = [],
  liveStatusByUid = {},
  liveProfilesByUid = {},
  initialTab = 'online',
  tabNonce = 0,
  onSelectThread,
  onOpenUserProfile,
  onOpenMobileMenu,
  onOpenBookmarksDrawer,
  onOpenExplore,
  onInviteToServers,
  onToast,
}: {
  profile: UserPublicProfile;
  notesMap?: Record<string, UserPersonalNote>;
  threads?: DmThreadItem[];
  liveStatusByUid?: Record<string, OrbitPresenceStatus>;
  liveProfilesByUid?: Record<string, UserPublicProfile>;
  initialTab?: OrbitFriendsTabId;
  tabNonce?: number;
  onSelectThread: (threadId: string) => void;
  onOpenUserProfile: (uid: string) => void;
  onOpenMobileMenu?: () => void;
  onOpenBookmarksDrawer?: () => void;
  onOpenExplore?: () => void;
  onInviteToServers?: (target: UserPublicProfile) => void;
  onToast?: (msg: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<OrbitFriendsTabId>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [resolvedProfiles, setResolvedProfiles] = useState<Record<string, UserPublicProfile>>({});
  const [loadingProfiles, setLoadingProfiles] = useState(false);

  // Add friend form state
  const [friendInput, setFriendInput] = useState('');
  const [addingBusy, setAddingBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [addedFriend, setAddedFriend] = useState<UserPublicProfile | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [openingDmUid, setOpeningDmUid] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
    setAddError(null);
  }, [initialTab, tabNonce]);

  const relationNotes = useMemo(
    () => Object.values(notesMap).filter((n) => n.isFriend || n.blocked || n.ignored),
    [notesMap]
  );

  // Merge thread participant fallbacks, live subscriptions, and one-off fetched profiles
  const mergedProfiles = useMemo(() => {
    const map: Record<string, Partial<UserPublicProfile>> = {};
    for (const t of threads) {
      for (const uid of t.participantUids) {
        if (uid === profile.uid) continue;
        const meta = t.participantProfiles?.[uid];
        if (meta) {
          map[uid] = {
            uid,
            displayName: meta.displayName,
            username: meta.username,
            avatarId: meta.avatarId,
            customAvatarUrl: meta.customAvatarUrl,
            avatarFrame: meta.avatarFrame,
            status: meta.status,
          };
        }
      }
    }
    for (const [uid, p] of Object.entries(resolvedProfiles)) {
      map[uid] = { ...map[uid], ...p };
    }
    for (const [uid, p] of Object.entries(liveProfilesByUid)) {
      map[uid] = { ...map[uid], ...p };
    }
    return map;
  }, [threads, profile.uid, resolvedProfiles, liveProfilesByUid]);

  // Fetch any missing friend/relation profiles that aren't already in liveProfilesByUid
  useEffect(() => {
    const missing = relationNotes
      .map((n) => n.targetUid)
      .filter((uid) => !liveProfilesByUid[uid] && !resolvedProfiles[uid]);
    if (missing.length === 0) return;

    let cancelled = false;
    setLoadingProfiles(true);
    Promise.all(
      missing.map(async (uid) => {
        const fetched = await fetchUserProfile(uid).catch(() => null);
        if (fetched) return fetched;
        const deletedRecord = await checkUidDeleted(uid).catch(() => null);
        if (!deletedRecord) return null;
        return {
          uid,
          username: DELETED_USER_HANDLE,
          displayName: DELETED_USER_DISPLAY_NAME,
          avatarId: 'monogram',
          bio: 'Bu hesap kalıcı olarak silinmiştir.',
          status: 'offline',
          betaCohort: 'open_beta',
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        } as UserPublicProfile;
      })
    )
      .then((results) => {
        if (cancelled) return;
        setResolvedProfiles((prev) => {
          const next = { ...prev };
          for (const p of results) {
            if (p) next[p.uid] = p;
          }
          return next;
        });
      })
      .finally(() => {
        if (!cancelled) setLoadingProfiles(false);
      });

    return () => {
      cancelled = true;
    };
  }, [relationNotes, liveProfilesByUid, resolvedProfiles]);

  const getStatusForUid = (uid: string): OrbitPresenceStatus => {
    return (
      liveStatusByUid[uid] ||
      liveProfilesByUid[uid]?.status ||
      mergedProfiles[uid]?.status ||
      'offline'
    );
  };

  const friendsList = useMemo(
    () => relationNotes.filter((n) => n.isFriend && !n.blocked),
    [relationNotes]
  );

  const onlineFriendsList = useMemo(
    () =>
      friendsList.filter((n) => {
        const st = getStatusForUid(n.targetUid);
        return st === 'online' || st === 'idle' || st === 'dnd';
      }),
    [friendsList, liveStatusByUid, liveProfilesByUid, mergedProfiles]
  );

  const blockedList = useMemo(() => relationNotes.filter((n) => n.blocked), [relationNotes]);
  const ignoredList = useMemo(
    () => relationNotes.filter((n) => n.ignored && !n.blocked),
    [relationNotes]
  );

  // Active friends rail combines online friends + active DM peers (not blocked)
  const activeRailPeers = useMemo(() => {
    const seen = new Set<string>();
    const items: Array<{
      uid: string;
      profile: Partial<UserPublicProfile>;
      status: OrbitPresenceStatus;
      isFriend: boolean;
    }> = [];

    for (const item of friendsList) {
      const uid = item.targetUid;
      if (seen.has(uid)) continue;
      const st = getStatusForUid(uid);
      const p = mergedProfiles[uid];
      const hasCustom = p ? Boolean(resolveActiveCustomStatus(p as UserPublicProfile)) : false;
      if (st !== 'offline' || hasCustom) {
        seen.add(uid);
        items.push({ uid, profile: p || { uid }, status: st, isFriend: true });
      }
    }

    for (const t of threads) {
      const otherUid = t.participantUids.find((id) => id !== profile.uid) || '';
      if (!otherUid || seen.has(otherUid) || notesMap[otherUid]?.blocked) continue;
      const st = getStatusForUid(otherUid);
      const p = mergedProfiles[otherUid];
      if (st !== 'offline') {
        seen.add(otherUid);
        items.push({ uid: otherUid, profile: p || { uid: otherUid }, status: st, isFriend: false });
      }
    }

    return items.slice(0, 12);
  }, [friendsList, threads, profile.uid, notesMap, liveStatusByUid, liveProfilesByUid, mergedProfiles]);

  const currentRawList = useMemo(() => {
    switch (activeTab) {
      case 'online':
        return onlineFriendsList;
      case 'all':
        return friendsList;
      case 'blocked':
        return blockedList;
      case 'ignored':
        return ignoredList;
      default:
        return [];
    }
  }, [activeTab, onlineFriendsList, friendsList, blockedList, ignoredList]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...currentRawList].sort((a, b) => {
      const nameA = (mergedProfiles[a.targetUid]?.displayName || a.targetUid).toLowerCase();
      const nameB = (mergedProfiles[b.targetUid]?.displayName || b.targetUid).toLowerCase();
      return nameA.localeCompare(nameB, 'tr');
    });
    if (!q) return sorted;
    return sorted.filter((item) => {
      const p = mergedProfiles[item.targetUid];
      return (
        (p?.displayName || '').toLowerCase().includes(q) ||
        (p?.username || '').toLowerCase().includes(q) ||
        (item.note || '').toLowerCase().includes(q)
      );
    });
  }, [currentRawList, searchQuery, mergedProfiles]);

  const handleRelationUpdate = async (
    noteItem: UserPersonalNote,
    patch: Partial<Pick<UserPersonalNote, 'isFriend' | 'blocked' | 'ignored'>>,
    feedback?: string
  ) => {
    try {
      await upsertPersonalNote({
        ownerUid: profile.uid,
        targetUid: noteItem.targetUid,
        note: noteItem.note || '',
        isFriend: patch.isFriend ?? noteItem.isFriend,
        blocked: patch.blocked ?? noteItem.blocked,
        ignored: patch.ignored ?? noteItem.ignored,
      });
      if (patch.isFriend === true && !noteItem.isFriend) {
        void notifyFriendAddedOrAccepted({
          sender: profile,
          targetUid: noteItem.targetUid,
        });
      }
      if (feedback) onToast?.(feedback);
    } catch {
      onToast?.('İşlem güncellenirken bir hata oluştu.');
    }
  };

  const handleStartDm = async (targetUid: string) => {
    if (openingDmUid) return;
    setOpeningDmUid(targetUid);
    try {
      const deleted = await checkUidDeleted(targetUid).catch(() => null);
      if (deleted) {
        onToast?.('Bu hesap kalıcı olarak silindiği için mesaj başlatılamaz.');
        return;
      }
      const fullProfile =
        liveProfilesByUid[targetUid] ||
        resolvedProfiles[targetUid] ||
        (await fetchUserProfile(targetUid));
      if (!fullProfile || fullProfile.displayName === DELETED_USER_DISPLAY_NAME) {
        onToast?.('Kullanıcı profili yüklenemedi veya hesap silinmiş.');
        return;
      }
      const threadId = await createOrGetDmThread(profile, fullProfile);
      onSelectThread(threadId);
    } catch {
      onToast?.('Sohbet başlatılırken bir hata oluştu.');
    } finally {
      setOpeningDmUid(null);
    }
  };

  const handleAddFriendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    setAddedFriend(null);
    const clean = normalizeUsernameInput(friendInput);
    if (clean.length < 3) {
      setAddError('En az 3 karakterli geçerli bir @kullanıcı_adı girin.');
      return;
    }
    if (clean === profile.username) {
      setAddError('Kendi hesabını arkadaş olarak ekleyemezsin.');
      return;
    }

    setAddingBusy(true);
    try {
      const target = await lookupUserByUsername(clean);
      if (!target) {
        setAddError(`@${clean} kullanıcı adına sahip kimse bulunamadı.`);
        return;
      }
      const targetDeleted = await checkUidDeleted(target.uid).catch(() => null);
      if (targetDeleted) {
        setAddError('Bu kullanıcı hesabı kalıcı olarak silindiği için arkadaş olarak eklenemez.');
        return;
      }

      const existing = notesMap[target.uid];
      if (existing?.blocked) {
        setAddError(
          `@${clean} engellediğin kullanıcılar arasında. Eklemek için önce Engellenen sekmesinden engeli kaldır.`
        );
        return;
      }

      if (existing?.isFriend) {
        setAddedFriend(target);
        setFriendInput('');
        onToast?.(`@${target.username} zaten arkadaş listende.`);
        return;
      }

      await upsertPersonalNote({
        ownerUid: profile.uid,
        targetUid: target.uid,
        note: existing?.note || '',
        ignored: false,
        blocked: false,
        isFriend: true,
      });
      void notifyFriendAddedOrAccepted({
        sender: profile,
        targetUid: target.uid,
      });

      setResolvedProfiles((prev) => ({ ...prev, [target.uid]: target }));
      setAddedFriend(target);
      setFriendInput('');
      onToast?.(`@${target.username} arkadaş olarak eklendi.`);
    } catch {
      setAddError('Kullanıcı eklenirken beklenmeyen bir hata oluştu.');
    } finally {
      setAddingBusy(false);
    }
  };

  const listHeading =
    activeTab === 'online'
      ? `ÇEVRİM İÇİ — ${filteredList.length}`
      : activeTab === 'all'
        ? `TÜM ARKADAŞLAR — ${filteredList.length}`
        : activeTab === 'blocked'
          ? `ENGELLENEN — ${filteredList.length}`
          : `YOKSAYILAN — ${filteredList.length}`;

  const navTabs: Array<{ id: OrbitFriendsTabId; label: string; count?: number }> = [
    { id: 'online', label: 'Çevrim İçi', count: onlineFriendsList.length },
    { id: 'all', label: 'Tümü', count: friendsList.length },
    ...(blockedList.length > 0 || activeTab === 'blocked'
      ? [{ id: 'blocked' as const, label: 'Engellenen', count: blockedList.length }]
      : []),
    ...(ignoredList.length > 0 || activeTab === 'ignored'
      ? [{ id: 'ignored' as const, label: 'Yoksayılan', count: ignoredList.length }]
      : []),
  ];

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0">
      {/* Top Workspace Bar */}
      <header className="h-12 px-3 sm:px-4 border-b border-[var(--orb-divider)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1 overflow-x-auto orbit-scroll">
          {onOpenMobileMenu && (
            <IconButton
              icon={Menu}
              label="Menüyü aç"
              size="sm"
              onClick={onOpenMobileMenu}
              className="lg:hidden -ml-1 shrink-0"
            />
          )}

          <div className="flex items-center gap-2 shrink-0 pr-2 border-r border-[var(--orb-divider)]">
            <Icon icon={Users} size="sm" tone="primary" />
            <h1 className="text-sm font-bold text-[var(--orb-text-primary)] whitespace-nowrap">
              Arkadaşlar
            </h1>
          </div>

          <nav aria-label="Arkadaş filtreleri" className="flex items-center gap-1 shrink-0">
            {navTabs.map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`h-8 px-2.5 rounded-[var(--orb-radius-sm)] text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)]'
                      : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && tab.count > 0 && (
                    <span className="text-[11px] font-medium text-[var(--orb-text-muted)] tabular-nums">
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <Button
            type="button"
            variant={activeTab === 'add' ? 'secondary' : 'primary'}
            size="sm"
            leftIcon={UserPlus}
            onClick={() => {
              setActiveTab('add');
              setAddError(null);
            }}
            className="whitespace-nowrap shrink-0 ml-1"
          >
            Arkadaş Ekle
          </Button>
        </div>

        {onOpenBookmarksDrawer && (
          <IconButton
            icon={Bookmark}
            label="Kaydedilenler ve Hatırlatıcılar"
            size="sm"
            onClick={onOpenBookmarksDrawer}
            className="shrink-0"
          />
        )}
      </header>

      {/* Main Content + Right Active Rail */}
      <div className="flex-1 flex min-w-0 min-h-0">
        {/* Primary Friends Stage */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {activeTab === 'add' ? (
            <ScrollArea className="flex-1 p-4 sm:p-6">
              <div className="max-w-xl space-y-5">
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-[var(--orb-text-primary)]">
                    Arkadaş Ekle
                  </h2>
                  <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                    Orbit kullanıcı adını yazarak kişiyi doğrudan arkadaş listene ekleyebilir ve
                    birebir sohbet başlatabilirsin.
                  </p>
                </div>

                <form
                  onSubmit={handleAddFriendSubmit}
                  className="orbit-surface rounded-[var(--orb-radius-lg)] p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-start">
                    <div className="flex-1 min-w-0">
                      <Input
                        size="md"
                        autoFocus
                        value={friendInput}
                        onChange={(e) => {
                          setFriendInput(normalizeUsernameInput(e.target.value));
                          if (addError) setAddError(null);
                        }}
                        placeholder="kullanici_adi girin (örn. kaan_orbit)"
                        aria-label="Arkadaş kullanıcı adı"
                        error={addError || undefined}
                        className="font-mono"
                      />
                    </div>
                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      loading={addingBusy}
                      leftIcon={UserPlus}
                      className="whitespace-nowrap shrink-0"
                    >
                      {addingBusy ? 'Ekleniyor...' : 'Arkadaş Ekle'}
                    </Button>
                  </div>
                  <p className="text-[11px] text-[var(--orb-text-muted)]">
                    Kendi kullanıcı adın:{' '}
                    <span className="font-mono font-semibold text-[var(--orb-text-primary)]">
                      @{profile.username}
                    </span>
                  </p>
                </form>

                {addedFriend && (
                  <Card
                    padding="md"
                    surface="dock"
                    elevation={0}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        <OrbitAvatar
                          avatarId={addedFriend.avatarId}
                          customUrl={addedFriend.customAvatarUrl}
                          displayName={addedFriend.displayName}
                          size="md"
                          frame={addedFriend.avatarFrame}
                          decoration={addedFriend.avatarDecoration}
                        />
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[var(--orb-bg-dock)] ${
                            ORBIT_STATUS_META[getStatusForUid(addedFriend.uid)].dotClass
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--orb-text-primary)] truncate">
                          <OrbitDisplayName
                            name={addedFriend.displayName}
                            styleId={addedFriend.displayNameStyle}
                          />
                        </p>
                        <p className="text-xs text-[var(--orb-success-text)] truncate">
                          @{addedFriend.username} · Arkadaş listene eklendi
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        leftIcon={MessageCircle}
                        loading={openingDmUid === addedFriend.uid}
                        onClick={() => void handleStartDm(addedFriend.uid)}
                        className="whitespace-nowrap shrink-0"
                      >
                        Mesaj Gönder
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => onOpenUserProfile(addedFriend.uid)}
                        className="whitespace-nowrap shrink-0"
                      >
                        Profil
                      </Button>
                    </div>
                  </Card>
                )}

                <Card
                  padding="md"
                  surface="dock"
                  elevation={0}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-semibold text-[var(--orb-text-primary)]">
                      Kişisel Profil Bağlantın
                    </p>
                    <p className="text-xs font-mono text-[var(--orb-text-muted)] truncate">
                      https://orbitsohbet.com/kullanici/{profile.username}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    leftIcon={copiedInvite ? Check : Link2}
                    onClick={() => {
                      void navigator.clipboard?.writeText(
                        `https://orbitsohbet.com/kullanici/${profile.username}`
                      );
                      setCopiedInvite(true);
                      onToast?.('Profil bağlantısı kopyalandı.');
                      window.setTimeout(() => setCopiedInvite(false), 1800);
                    }}
                    className="whitespace-nowrap shrink-0"
                  >
                    {copiedInvite ? 'Kopyalandı' : 'Bağlantıyı Kopyala'}
                  </Button>
                </Card>
              </div>
            </ScrollArea>
          ) : (
            <>
              {/* Inline Search + List Header */}
              <div className="px-4 sm:px-6 pt-4 pb-2 space-y-3 shrink-0">
                <Input
                  size="sm"
                  leftIcon={Search}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Arkadaşlarda ara (ad, @kullanıcı_adı veya not)..."
                  aria-label="Arkadaşlarda ara"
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

                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)] tabular-nums">
                  {listHeading}
                </p>
              </div>

              <ScrollArea className="flex-1 px-4 sm:px-6 pb-6">
                {loadingProfiles && filteredList.length > 0 ? (
                  <div className="divide-y divide-[var(--orb-divider)]">
                    {filteredList.slice(0, 4).map((item) => (
                      <div
                        key={`skel-${item.targetUid}`}
                        className="py-3 flex items-center justify-between gap-3 animate-pulse"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-[var(--orb-bg-hover)]" />
                          <div className="space-y-1.5">
                            <div className="w-28 h-3.5 rounded bg-[var(--orb-bg-hover)]" />
                            <div className="w-20 h-3 rounded bg-[var(--orb-bg-hover)]" />
                          </div>
                        </div>
                        <div className="w-20 h-8 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-hover)]" />
                      </div>
                    ))}
                  </div>
                ) : filteredList.length === 0 ? (
                  searchQuery.trim() ? (
                    <OrbitSearchEmptyState
                      query={searchQuery}
                      onClear={() => setSearchQuery('')}
                    />
                  ) : activeTab === 'online' ? (
                    friendsList.length > 0 ? (
                      <OrbitEmptyState
                        pose="curious"
                        title="Şu an çevrimiçi arkadaşın yok."
                        description="Arkadaşlarından biri çevrimiçi olduğunda burada görünecek."
                        action={
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={Users}
                            onClick={() => setActiveTab('all')}
                          >
                            Tüm Arkadaşları Gör ({friendsList.length})
                          </Button>
                        }
                      />
                    ) : (
                      <OrbitEmptyState
                        pose="happy"
                        title="Henüz arkadaş listende kimse yok."
                        description="Kullanıcı adıyla ilk arkadaşını ekleyebilir veya topluluk sunucularından yeni kişilerle tanışabilirsin."
                        action={
                          <Button
                            variant="primary"
                            size="sm"
                            leftIcon={UserPlus}
                            onClick={() => setActiveTab('add')}
                          >
                            Arkadaş Ekle
                          </Button>
                        }
                        secondaryAction={
                          onOpenExplore ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              leftIcon={Compass}
                              onClick={onOpenExplore}
                            >
                              Toplulukları Keşfet
                            </Button>
                          ) : undefined
                        }
                      />
                    )
                  ) : activeTab === 'all' ? (
                    <OrbitEmptyState
                      pose="happy"
                      title="Arkadaş listen henüz boş."
                      description="Arkadaş eklemek için sağ üstteki Arkadaş Ekle butonunu kullanabilirsin."
                      action={
                        <Button
                          variant="primary"
                          size="sm"
                          leftIcon={UserPlus}
                          onClick={() => setActiveTab('add')}
                        >
                          Arkadaş Ekle
                        </Button>
                      }
                    />
                  ) : (
                    <div className="py-12 text-center space-y-2.5">
                      <Icon
                        icon={activeTab === 'blocked' ? Ban : EyeOff}
                        size="lg"
                        tone="muted"
                        className="mx-auto"
                      />
                      <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
                        {activeTab === 'blocked'
                          ? 'Engellenen kullanıcı bulunmuyor'
                          : 'Yoksayılan kullanıcı bulunmuyor'}
                      </p>
                      <p className="text-xs text-[var(--orb-text-muted)] max-w-sm mx-auto">
                        {activeTab === 'blocked'
                          ? 'Engellediğin kişiler buradan yönetilir ve sana mesaj gönderemez.'
                          : 'Yoksaydığın kişilerin mesajları sohbet akışında gizlenir.'}
                      </p>
                    </div>
                  )
                ) : (
                  <div className="divide-y divide-[var(--orb-divider)] border-t border-[var(--orb-divider)]">
                    {filteredList.map((item) => {
                      const p = mergedProfiles[item.targetUid];
                      const status = getStatusForUid(item.targetUid);
                      const statusMeta = ORBIT_STATUS_META[status];
                      const customStatus = p
                        ? resolveActiveCustomStatus(p as UserPublicProfile)
                        : null;
                      const isTargetDeleted = p?.displayName === DELETED_USER_DISPLAY_NAME;
                      const displayName = isTargetDeleted
                        ? DELETED_USER_DISPLAY_NAME
                        : p?.displayName || 'Orbit Kullanıcısı';
                      const username = isTargetDeleted
                        ? DELETED_USER_HANDLE
                        : p?.username || item.targetUid.slice(0, 10);

                      const dropdownItems: DropdownItem[] = [
                        {
                          id: 'profile',
                          label: 'Profili Görüntüle',
                          icon: User,
                          onSelect: () => onOpenUserProfile(item.targetUid),
                        },
                        ...(!isTargetDeleted && onInviteToServers && activeTab !== 'blocked' && activeTab !== 'ignored'
                          ? [
                              {
                                id: 'invite-servers',
                                label: 'Sunuculara Davet Et',
                                icon: UserPlus,
                                onSelect: () => {
                                  const resolvedTarget: UserPublicProfile = {
                                    uid: item.targetUid,
                                    username: p?.username || username,
                                    displayName: p?.displayName || displayName,
                                    avatarId: p?.avatarId || 'eclipse',
                                    customAvatarUrl: p?.customAvatarUrl,
                                    avatarFrame: p?.avatarFrame,
                                    status,
                                    bio: p?.bio || '',
                                    orbsBalance: p?.orbsBalance ?? 0,
                                    createdAt: p?.createdAt || Timestamp.now(),
                                    updatedAt: p?.updatedAt || Timestamp.now(),
                                  };
                                  onInviteToServers(resolvedTarget);
                                },
                              },
                            ]
                          : []),
                        ...(activeTab !== 'blocked' && activeTab !== 'ignored'
                          ? [
                              {
                                id: 'ignore',
                                label: item.ignored ? 'Yoksaymayı Kaldır' : 'Yoksay',
                                icon: EyeOff,
                                onSelect: () =>
                                  void handleRelationUpdate(
                                    item,
                                    { ignored: !item.ignored },
                                    item.ignored
                                      ? 'Yoksayma kaldırıldı.'
                                      : `@${username} yoksayıldı.`
                                  ),
                              },
                              {
                                id: 'block',
                                label: 'Engelle',
                                icon: Ban,
                                tone: 'danger' as const,
                                onSelect: () =>
                                  void handleRelationUpdate(
                                    item,
                                    { blocked: true, isFriend: false },
                                    `@${username} engellendi.`
                                  ),
                              },
                              {
                                id: 'remove',
                                label: 'Arkadaşlıktan Çıkar',
                                icon: UserMinus,
                                tone: 'danger' as const,
                                onSelect: () =>
                                  void handleRelationUpdate(
                                    item,
                                    { isFriend: false },
                                    `@${username} arkadaşlıktan çıkarıldı.`
                                  ),
                              },
                            ]
                          : []),
                      ];

                      return (
                        <div
                          key={item.targetUid}
                          className="group min-h-[60px] py-2.5 px-2 -mx-2 rounded-[var(--orb-radius-md)] hover:bg-[var(--orb-bg-hover)] flex items-center justify-between gap-3 transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenUserProfile(item.targetUid)}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="relative shrink-0">
                              <OrbitAvatar
                                avatarId={p?.avatarId || 'eclipse'}
                                customUrl={p?.customAvatarUrl}
                                displayName={displayName}
                                size="md"
                                frame={p?.avatarFrame}
                                decoration={p?.avatarDecoration}
                              />
                              <span
                                title={statusMeta.label}
                                className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[var(--orb-bg-primary)] ${statusMeta.dotClass}`}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-sm font-semibold text-[var(--orb-text-primary)] truncate">
                                  <OrbitDisplayName
                                    name={displayName}
                                    styleId={p?.displayNameStyle}
                                  />
                                </span>
                                <span className="text-xs font-mono text-[var(--orb-text-muted)] truncate hidden sm:inline">
                                  @{username}
                                </span>
                              </div>
                              <p className="text-xs text-[var(--orb-text-muted)] truncate">
                                {customStatus
                                  ? `${customStatus.emoji ? `${customStatus.emoji} ` : ''}${customStatus.text}`
                                  : statusMeta.label}
                                {item.note ? ` · Not: "${item.note}"` : ''}
                              </p>
                            </div>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {(activeTab === 'online' || activeTab === 'all') && (
                              <>
                                {!isTargetDeleted && (
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    leftIcon={MessageCircle}
                                    loading={openingDmUid === item.targetUid}
                                    onClick={() => void handleStartDm(item.targetUid)}
                                    aria-label={`${displayName} ile mesajlaş`}
                                    className="whitespace-nowrap shrink-0"
                                  >
                                    <span className="hidden sm:inline">Mesaj</span>
                                  </Button>
                                )}
                                <Dropdown
                                  align="end"
                                  trigger={({ buttonProps }) => (
                                    <IconButton
                                      {...buttonProps}
                                      icon={MoreVertical}
                                      label={`${displayName} için seçenekler`}
                                      size="sm"
                                    />
                                  )}
                                  items={dropdownItems}
                                />
                              </>
                            )}

                            {activeTab === 'blocked' && (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                leftIcon={UserCheck}
                                onClick={() =>
                                  void handleRelationUpdate(
                                    item,
                                    { blocked: false },
                                    `@${username} engeli kaldırıldı.`
                                  )
                                }
                                className="whitespace-nowrap shrink-0"
                              >
                                Engeli Kaldır
                              </Button>
                            )}

                            {activeTab === 'ignored' && (
                              <>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() =>
                                    void handleRelationUpdate(
                                      item,
                                      { ignored: false },
                                      `@${username} artık yoksayılmıyor.`
                                    )
                                  }
                                  className="whitespace-nowrap shrink-0"
                                >
                                  Geri Al
                                </Button>
                                <IconButton
                                  icon={Ban}
                                  label="Kullanıcıyı engelle"
                                  tone="danger"
                                  size="sm"
                                  onClick={() =>
                                    void handleRelationUpdate(
                                      item,
                                      { blocked: true, ignored: false, isFriend: false },
                                      `@${username} engellendi.`
                                    )
                                  }
                                />
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </ScrollArea>
            </>
          )}
        </div>

        {/* Right "Şimdi Aktif" Rail (Desktop >= xl) */}
        <aside
          aria-label="Şimdi Aktif"
          className="hidden xl:flex w-80 shrink-0 border-l border-[var(--orb-divider)] orbit-sidebar flex-col min-h-0"
        >
          <div className="px-4 py-3.5 border-b border-[var(--orb-divider)] flex items-center justify-between gap-2 shrink-0">
            <h2 className="text-sm font-bold text-[var(--orb-text-primary)]">Şimdi Aktif</h2>
            {activeRailPeers.length > 0 && (
              <span className="text-xs font-semibold text-[var(--orb-text-muted)] tabular-nums">
                {activeRailPeers.length}
              </span>
            )}
          </div>

          <ScrollArea className="flex-1 p-3 space-y-2">
            {activeRailPeers.length === 0 ? (
              <div className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] p-5 text-center space-y-1.5">
                <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
                  Şu an ortam sakin
                </p>
                <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                  Bir arkadaşın çevrimiçi olduğunda veya özel durum paylaştığında burada görebilirsin.
                </p>
              </div>
            ) : (
              activeRailPeers.map(({ uid, profile: p, status }) => {
                const name = p.displayName || 'Orbit Kullanıcısı';
                const statusMeta = ORBIT_STATUS_META[status];
                const customStatus = resolveActiveCustomStatus(p as UserPublicProfile);
                return (
                  <button
                    key={`active-${uid}`}
                    type="button"
                    onClick={() => void handleStartDm(uid)}
                    className="w-full rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] hover:bg-[var(--orb-bg-hover)] p-3 flex items-center gap-3 text-left transition-colors cursor-pointer"
                  >
                    <div className="relative shrink-0">
                      <OrbitAvatar
                        avatarId={p.avatarId || 'eclipse'}
                        customUrl={p.customAvatarUrl}
                        displayName={name}
                        size="sm"
                        frame={p.avatarFrame}
                      />
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[var(--orb-bg-dock)] ${statusMeta.dotClass}`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[var(--orb-text-primary)] truncate">
                        {name}
                      </p>
                      <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                        {customStatus
                          ? `${customStatus.emoji ? `${customStatus.emoji} ` : ''}${customStatus.text}`
                          : statusMeta.label}
                      </p>
                    </div>
                    <Icon icon={MessageCircle} size="xs" tone="muted" className="shrink-0" />
                  </button>
                );
              })
            )}
          </ScrollArea>
        </aside>
      </div>
    </div>
  );
}
