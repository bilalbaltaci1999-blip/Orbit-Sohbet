import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Check,
  EyeOff,
  Link2,
  Plus,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Divider,
  Icon,
  IconButton,
  Input,
  Modal,
  ScrollArea,
  Tabs,
} from '../design-system';
import { useOrbitSettings } from '../context/SettingsContext';
import {
  createOrGetDmThread,
  fetchUserProfile,
  lookupUserByUsername,
  upsertPersonalNote,
} from '../lib/orbitFirestore';
import {
  ORBIT_STATUS_META,
  type DmThreadItem,
  type OrbitPresenceStatus,
  type UserPersonalNote,
  type UserPublicProfile,
} from '../lib/orbitTypes';
import { normalizeUsernameInput } from '../lib/orbitValidation';
import { OrbitAvatar } from './OrbitBrand';
import { OrbitEmptyState, OrbitSearchEmptyState } from './OrbitStateViews';

export function DmInboxSidebar({
  profile,
  threads,
  activeThreadId,
  notesMap = {},
  liveStatusByUid,
  externalOpenDirectoryNonce,
  onSelectThread,
  onOpenUserProfile,
}: {
  profile: UserPublicProfile;
  threads: DmThreadItem[];
  activeThreadId: string | null;
  notesMap?: Record<string, UserPersonalNote>;
  liveStatusByUid?: Record<string, OrbitPresenceStatus>;
  externalOpenDirectoryNonce?: number;
  onSelectThread: (threadId: string) => void;
  onOpenUserProfile: (peerUid: string) => void;
}) {
  const { settings } = useOrbitSettings();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [directoryTab, setDirectoryTab] = useState<'friends' | 'blocked' | 'ignored' | 'add'>('friends');
  const [friendUsernameInput, setFriendUsernameInput] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [resolvedProfiles, setResolvedProfiles] = useState<Record<string, UserPublicProfile>>({});

  useEffect(() => {
    if (externalOpenDirectoryNonce && externalOpenDirectoryNonce > 0) {
      setDirectoryTab('add');
      setLookupError(null);
      setDirectoryOpen(true);
    }
  }, [externalOpenDirectoryNonce]);

  const relationNotes = useMemo(
    () =>
      Object.values(notesMap).filter(
        (n) => n.isFriend || n.blocked || n.ignored
      ),
    [notesMap]
  );

  useEffect(() => {
    if (!directoryOpen || relationNotes.length === 0) return;
    const missing = relationNotes
      .map((n) => n.targetUid)
      .filter((uid) => !resolvedProfiles[uid]);
    if (missing.length === 0) return;
    Promise.all(missing.map((uid) => fetchUserProfile(uid).catch(() => null))).then(
      (results) => {
        setResolvedProfiles((prev) => {
          const next = { ...prev };
          for (const p of results) {
            if (p) next[p.uid] = p;
          }
          return next;
        });
      }
    );
  }, [directoryOpen, relationNotes, resolvedProfiles]);

  const friendsList = relationNotes.filter((n) => n.isFriend && !n.blocked);
  const blockedList = relationNotes.filter((n) => n.blocked);
  const ignoredList = relationNotes.filter((n) => n.ignored && !n.blocked);

  const filteredThreads = threads.filter((t) => {
    const otherUid = t.participantUids.find((id) => id !== profile.uid) || t.participantUids[0];
    const meta = t.participantProfiles[otherUid];
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (meta?.displayName || '').toLowerCase().includes(q) ||
      (meta?.username || '').toLowerCase().includes(q) ||
      t.lastMessage.toLowerCase().includes(q)
    );
  });

  const handleStartDmByUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    const clean = normalizeUsernameInput(friendUsernameInput);
    if (clean.length < 3) {
      setLookupError('En az 3 karakterli bir @kullanıcı_adı girin.');
      return;
    }
    if (clean === profile.username) {
      setLookupError('Kendi hesabınıza doğrudan mesaj başlatamazsınız.');
      return;
    }
    setLookingUp(true);
    try {
      const target = await lookupUserByUsername(clean);
      if (!target) {
        setLookupError(`@${clean} kullanıcısı bulunamadı.`);
        setLookingUp(false);
        return;
      }
      const existingNote = notesMap[target.uid];
      if (existingNote?.blocked) {
        setLookupError(`@${clean} engellediğiniz kullanıcılar arasında. Önce engeli kaldırın.`);
        setLookingUp(false);
        return;
      }
      const threadId = await createOrGetDmThread(profile, target);
      setFriendUsernameInput('');
      setDirectoryOpen(false);
      onSelectThread(threadId);
    } catch {
      setLookupError('Kullanıcı aranırken hata oluştu.');
    } finally {
      setLookingUp(false);
    }
  };

  const handleRelationUpdate = async (
    noteItem: UserPersonalNote,
    patch: Partial<Pick<UserPersonalNote, 'isFriend' | 'blocked' | 'ignored'>>
  ) => {
    await upsertPersonalNote({
      ownerUid: profile.uid,
      targetUid: noteItem.targetUid,
      note: noteItem.note || '',
      isFriend: patch.isFriend ?? noteItem.isFriend,
      blocked: patch.blocked ?? noteItem.blocked,
      ignored: patch.ignored ?? noteItem.ignored,
    });
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Mesajlar Header + Quick Actions (IMG_1836) */}
      <div className="px-3 pt-3 pb-2.5 border-b border-[var(--orb-divider)] space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[var(--orb-text-primary)] tracking-tight">
            Mesajlar
          </h2>
          {friendsList.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setDirectoryTab('friends');
                setLookupError(null);
                setDirectoryOpen(true);
              }}
              className="text-xs font-semibold text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] inline-flex items-center gap-1 cursor-pointer"
            >
              <Icon icon={Users} size="xs" tone="muted" />
              <span>Arkadaşlar ({friendsList.length})</span>
            </button>
          )}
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
            onClick={() => {
              setDirectoryTab('add');
              setLookupError(null);
              setDirectoryOpen(true);
            }}
            className="flex-1 h-9 px-3 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] hover:bg-[var(--orb-bg-hover)] text-xs font-semibold text-[var(--orb-text-primary)] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Icon icon={UserPlus} size="xs" tone="primary" />
            <span>Arkadaş Ekle</span>
          </button>
          <IconButton
            icon={Plus}
            label="Yeni DM oluştur"
            tone="primary"
            size="sm"
            onClick={() => {
              setDirectoryTab('add');
              setLookupError(null);
              setDirectoryOpen(true);
            }}
          />
        </div>

        {searchOpen && (
          <Input
            size="sm"
            autoFocus
            leftIcon={Search}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Sohbet bul veya başlat"
            aria-label="Sohbet bul veya başlat"
            className="h-8"
          />
        )}
      </div>

      <ScrollArea className="flex-1 px-2 py-2.5 space-y-3">
        {/* Active Friends Strip */}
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
                .slice(0, 5)
                .map((t) => {
                  const otherUid =
                    t.participantUids.find((id) => id !== profile.uid) || t.participantUids[0];
                  const meta = t.participantProfiles[otherUid];
                  if (!meta) return null;
                  const peerStatus: OrbitPresenceStatus =
                    liveStatusByUid?.[otherUid] || meta.status || 'offline';
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onOpenUserProfile(otherUid)}
                      className="w-11 h-11 rounded-[var(--orb-radius-lg)] orbit-surface hover:bg-[var(--orb-bg-hover)] flex items-center justify-center relative shrink-0 cursor-pointer"
                      title={`${meta.displayName} · ${ORBIT_STATUS_META[peerStatus].label}`}
                      aria-label={`${meta.displayName} profilini aç`}
                    >
                      <OrbitAvatar
                        avatarId={meta.avatarId}
                        customUrl={meta.customAvatarUrl}
                        displayName={meta.displayName}
                        size="sm"
                        frame={meta.avatarFrame}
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

        {/* Friends quick row when no threads yet but user has saved friends */}
        {friendsList.length > 0 && threads.length === 0 && (
          <button
            type="button"
            onClick={() => {
              setDirectoryTab('friends');
              setLookupError(null);
              setDirectoryOpen(true);
            }}
            className="w-full min-h-[40px] px-2.5 rounded-[var(--orb-radius-md)] flex items-center justify-between gap-3 text-sm font-medium text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2.5">
              <Icon icon={Users} size="sm" tone="muted" />
              <span>Arkadaşlar</span>
            </span>
            <Badge tone="neutral" size="sm">
              {friendsList.length}
            </Badge>
          </button>
        )}

        {/* Section Header when threads exist */}
        {threads.length > 0 && (
          <div className="px-2 pt-1 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
              Direkt Mesajlar
            </span>
            <button
              type="button"
              onClick={() => {
                setDirectoryTab('friends');
                setLookupError(null);
                setDirectoryOpen(true);
              }}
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
                title="Arkadaşlarını davet et."
                description="Henüz arkadaş listen boş. Kullanıcı adıyla arkadaş ekleyebilir veya kişisel davet bağlantını paylaşabilirsin."
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={UserPlus}
                    onClick={() => {
                      setDirectoryTab('add');
                      setLookupError(null);
                      setDirectoryOpen(true);
                    }}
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
                description="Arkadaşlar listesinden birini seçerek ilk direkt mesajını başlatabilirsin."
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={Users}
                    onClick={() => {
                      setDirectoryTab('friends');
                      setLookupError(null);
                      setDirectoryOpen(true);
                    }}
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
              if (!meta) return null;
              const peerStatus: OrbitPresenceStatus =
                liveStatusByUid?.[otherUid] || meta.status || 'offline';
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
                      avatarId={meta.avatarId}
                      customUrl={meta.customAvatarUrl}
                      displayName={meta.displayName}
                      size="sm"
                      frame={meta.avatarFrame}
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
                        {meta.displayName}
                      </p>
                      {isBlocked ? (
                        <Badge tone="danger" size="sm">
                          Engelli
                        </Badge>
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
          >
            {copiedInvite ? 'Kopyalandı' : 'Bağlantı'}
          </Button>
        </div>
      </ScrollArea>

      {/* Friends & Relations Directory Modal */}
      <Modal
        open={directoryOpen}
        onClose={() => setDirectoryOpen(false)}
        title="Arkadaşlar ve Kişiler"
        description="Arkadaş listeni yönet, engellenen/yoksayılan kişileri düzenle veya @kullanıcı_adı ile yeni sohbet başlat."
        size="md"
      >
        <div className="space-y-4">
          <Tabs
            variant="underline"
            value={directoryTab}
            onChange={(id) => setDirectoryTab(id as typeof directoryTab)}
            items={[
              { id: 'friends', label: `Arkadaşlar (${friendsList.length})` },
              { id: 'blocked', label: `Engellenen (${blockedList.length})` },
              { id: 'ignored', label: `Yoksayılan (${ignoredList.length})` },
              { id: 'add', label: 'Yeni Ekle' },
            ]}
          />

          {directoryTab === 'add' ? (
            <form onSubmit={handleStartDmByUsername} className="space-y-4 pt-1">
              <Input
                label="Kullanıcı Adı"
                autoFocus
                value={friendUsernameInput}
                onChange={(e) => setFriendUsernameInput(normalizeUsernameInput(e.target.value))}
                placeholder="kullanici_adi"
                error={lookupError || undefined}
                className="font-mono"
              />
              <Button
                type="submit"
                variant="primary"
                fullWidth
                loading={lookingUp}
              >
                {lookingUp ? 'Aranıyor...' : 'Sohbet Başlat'}
              </Button>
            </form>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto orbit-scroll">
              {(directoryTab === 'friends'
                ? friendsList
                : directoryTab === 'blocked'
                  ? blockedList
                  : ignoredList
              ).length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <Icon
                    icon={
                      directoryTab === 'blocked'
                        ? Ban
                        : directoryTab === 'ignored'
                          ? EyeOff
                          : Users
                    }
                    size="lg"
                    tone="muted"
                    className="mx-auto"
                  />
                  <p className="text-xs text-[var(--orb-text-muted)]">
                    {directoryTab === 'friends'
                      ? 'Henüz arkadaş listende kimse yok. Yeni Ekle sekmesinden @kullanıcı_adı ile sohbet başlatabilirsin.'
                      : directoryTab === 'blocked'
                        ? 'Engellenmiş kullanıcı bulunmuyor.'
                        : 'Yoksayılan kullanıcı bulunmuyor.'}
                  </p>
                </div>
              ) : (
                (directoryTab === 'friends'
                  ? friendsList
                  : directoryTab === 'blocked'
                    ? blockedList
                    : ignoredList
                ).map((item) => {
                  const p = resolvedProfiles[item.targetUid];
                  return (
                    <div
                      key={item.targetUid}
                      className="orbit-surface rounded-[var(--orb-radius-md)] px-3 py-2.5 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setDirectoryOpen(false);
                          onOpenUserProfile(item.targetUid);
                        }}
                        className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                      >
                        <OrbitAvatar
                          avatarId={p?.avatarId || 'eclipse'}
                          customUrl={p?.customAvatarUrl}
                          displayName={p?.displayName || item.targetUid.slice(0, 6)}
                          size="sm"
                          frame={p?.avatarFrame}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--orb-text-primary)] truncate">
                            {p?.displayName || 'Orbit Kullanıcısı'}
                          </p>
                          <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                            @{p?.username || item.targetUid.slice(0, 10)}
                            {item.note ? ` · "${item.note}"` : ''}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {directoryTab === 'friends' && p && (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => {
                              void createOrGetDmThread(profile, p).then((tid) => {
                                setDirectoryOpen(false);
                                onSelectThread(tid);
                              });
                            }}
                          >
                            Mesaj
                          </Button>
                        )}
                        {directoryTab === 'friends' && (
                          <IconButton
                            icon={UserMinus}
                            label="Arkadaşlıktan çıkar"
                            tone="danger"
                            size="sm"
                            onClick={() => void handleRelationUpdate(item, { isFriend: false })}
                          />
                        )}
                        {directoryTab === 'blocked' && (
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={UserCheck}
                            onClick={() => void handleRelationUpdate(item, { blocked: false })}
                          >
                            Engeli Kaldır
                          </Button>
                        )}
                        {directoryTab === 'ignored' && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void handleRelationUpdate(item, { ignored: false })}
                          >
                            Geri Al
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
