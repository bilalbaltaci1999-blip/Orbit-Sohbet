import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Hash,
  Lock,
  Megaphone,
  MessageSquareText,
  Radio,
  RotateCcw,
  Shield,
  Sliders,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { apiFetch, ApiError } from '../client/api.ts';
import { useToast } from '../client/ToastContext.tsx';
import { markChannelDeleted } from '../client/workspaceSync.ts';
import type {
  Channel,
  ChannelOverridePermission,
  ChannelPermissionOverride,
  Role,
} from '../shared/types.ts';

interface Props {
  channel: Channel;
  categories: Channel[];
  roles: Role[];
  canManageRoles: boolean;
  onClose: () => void;
  onSaved: () => void;
  onDeleted: (deletedChannelId: string) => void;
}

const SLOWMODE_PRESETS: Array<{ seconds: number; label: string }> = [
  { seconds: 0, label: 'Kapalı' },
  { seconds: 5, label: '5 sn' },
  { seconds: 10, label: '10 sn' },
  { seconds: 15, label: '15 sn' },
  { seconds: 30, label: '30 sn' },
  { seconds: 60, label: '1 dk' },
  { seconds: 120, label: '2 dk' },
  { seconds: 300, label: '5 dk' },
  { seconds: 600, label: '10 dk' },
  { seconds: 900, label: '15 dk' },
  { seconds: 1800, label: '30 dk' },
  { seconds: 3600, label: '1 saat' },
  { seconds: 7200, label: '2 saat' },
  { seconds: 21600, label: '6 saat' },
];

interface PermItemMeta {
  key: ChannelOverridePermission;
  label: string;
  desc: string;
  group: 'general' | 'text' | 'voice';
}

const CHANNEL_PERM_ITEMS: PermItemMeta[] = [
  {
    key: 'VIEW_CHANNEL',
    label: 'Kanalı Görüntüle',
    desc: 'Üyelerin bu kanalı ve içeriklerini görmesini sağlar.',
    group: 'general',
  },
  {
    key: 'CREATE_INVITES',
    label: 'Davet Oluştur',
    desc: 'Bu kanala doğrudan sunucu davet bağlantısı üretir.',
    group: 'general',
  },
  {
    key: 'SEND_MESSAGES',
    label: 'Mesaj Gönder',
    desc: 'Üyelerin metin, emoji, GIF ve yanıt göndermesine izin verir.',
    group: 'text',
  },
  {
    key: 'ATTACH_FILES',
    label: 'Dosya, Görsel ve Ses Ekle',
    desc: 'Görsel, video, sesli not ve dosya yüklemeye izin verir.',
    group: 'text',
  },
  {
    key: 'PIN_MESSAGES',
    label: 'Mesaj Sabitle',
    desc: 'Kanaldaki önemli mesajları üst alana sabitleyebilir.',
    group: 'text',
  },
  {
    key: 'DELETE_MESSAGES',
    label: 'Mesajları Yönet / Sil',
    desc: 'Diğer üyelerin mesajlarını silebilir veya temizleyebilir.',
    group: 'text',
  },
  {
    key: 'SEND_ANNOUNCEMENTS',
    label: 'Duyuru Yayınla',
    desc: 'Duyuru kanallarında yayın yapmaya izin verir.',
    group: 'text',
  },
  {
    key: 'CONNECT_VOICE',
    label: 'Ses Kanalına Bağlan',
    desc: 'Üyelerin bu ses veya sahne odasına katılmasını sağlar.',
    group: 'voice',
  },
  {
    key: 'SPEAK_VOICE',
    label: 'Sesli Konuşma',
    desc: 'Üyelerin ses kanalında mikrofon açıp konuşmasına izin verir.',
    group: 'voice',
  },
  {
    key: 'SCREEN_SHARE',
    label: 'Kamera & Ekran Paylaşımı',
    desc: 'Ses odasında kamera açma ve ekran yayınlamaya izin verir.',
    group: 'voice',
  },
];

function formatSlowmodeLabel(sec: number): string {
  if (!sec || sec <= 0) return 'Kapalı';
  if (sec < 60) return `${sec} saniye`;
  if (sec < 3600) {
    const m = Math.floor(sec / 60);
    const rem = sec % 60;
    return rem > 0 ? `${m} dk ${rem} sn` : `${m} dakika`;
  }
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return m > 0 ? `${h} saat ${m} dk` : `${h} saat`;
}

export function ChannelEditModal({
  channel,
  categories,
  roles,
  canManageRoles,
  onClose,
  onSaved,
  onDeleted,
}: Props) {
  const { showToast } = useToast();
  const isCategory = channel.type === 'category';
  const isVoice = channel.type === 'voice';

  const [tab, setTab] = useState<'general' | 'slowmode' | 'permissions'>('general');
  const [name, setName] = useState(channel.name);
  const [topic, setTopic] = useState(channel.topic || '');
  const [parentId, setParentId] = useState<string>(channel.parentId || '');
  const [isPrivate, setIsPrivate] = useState(Boolean(channel.isPrivate));
  const [isStage, setIsStage] = useState(Boolean(channel.isStage));
  const [isLocked, setIsLocked] = useState(Boolean(channel.isLocked));
  const [slowmodeSeconds, setSlowmodeSeconds] = useState<number>(channel.slowmodeSeconds ?? 0);
  const [allowedRoleIds, setAllowedRoleIds] = useState<string[]>(channel.allowedRoleIds || []);

  const editableRoles = useMemo(() => roles.filter((r) => !r.isAdmin), [roles]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>(() => editableRoles[0]?.id || roles[0]?.id || '');
  const [overridesMap, setOverridesMap] = useState<Record<string, ChannelPermissionOverride>>({});
  const [overridesLoaded, setOverridesLoaded] = useState(false);
  const [overridesLoading, setOverridesLoading] = useState(false);

  const [nameError, setNameError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (isCategory) return;
    setOverridesLoading(true);
    apiFetch<{ overrides: ChannelPermissionOverride[] }>(`/channels/${channel.id}/overrides`)
      .then((res) => {
        const next: Record<string, ChannelPermissionOverride> = {};
        for (const ov of res.overrides || []) {
          next[ov.roleId] = ov;
        }
        setOverridesMap(next);
        setOverridesLoaded(true);
      })
      .catch(() => {
        // User may only have MANAGE_CHANNELS without MANAGE_ROLES on older servers or similar
        setOverridesLoaded(false);
      })
      .finally(() => setOverridesLoading(false));
  }, [channel.id, isCategory]);

  const relevantPermItems = useMemo(() => {
    return CHANNEL_PERM_ITEMS.filter((item) => {
      if (item.group === 'general') return true;
      if (item.group === 'voice') return isVoice;
      if (item.key === 'SEND_ANNOUNCEMENTS') return channel.type === 'announcement';
      return !isVoice;
    });
  }, [channel.type, isVoice]);

  const setRoleOverrideState = (
    roleId: string,
    perm: ChannelOverridePermission,
    state: 'allow' | 'inherit' | 'deny'
  ) => {
    setOverridesMap((prev) => {
      const existing = prev[roleId] || {
        channelId: channel.id,
        roleId,
        allowPerms: [],
        denyPerms: [],
      };
      const allow = existing.allowPerms.filter((p) => p !== perm);
      const deny = existing.denyPerms.filter((p) => p !== perm);
      if (state === 'allow') allow.push(perm);
      if (state === 'deny') deny.push(perm);
      return {
        ...prev,
        [roleId]: {
          channelId: channel.id,
          roleId,
          allowPerms: allow,
          denyPerms: deny,
        },
      };
    });
  };

  const resetRoleOverrides = (roleId: string) => {
    setOverridesMap((prev) => {
      const next = { ...prev };
      delete next[roleId];
      return next;
    });
  };

  const toggleAllowedRole = (rid: string) => {
    setAllowedRoleIds((prev) => (prev.includes(rid) ? prev.filter((x) => x !== rid) : [...prev, rid]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = isCategory
      ? name.trim().slice(0, 40)
      : name.trim().toLowerCase().replace(/\s+/g, '-').slice(0, 40);

    if (!cleanedName) {
      setNameError('Kanal adı boş bırakılamaz.');
      setTab('general');
      return;
    }

    setSaving(true);
    try {
      await apiFetch(`/channels/${channel.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: cleanedName,
          topic: topic.trim().slice(0, 200),
          parentId: isCategory ? null : parentId || null,
          isPrivate,
          isStage: isVoice ? isStage : false,
          isLocked,
          slowmodeSeconds: isCategory ? 0 : Math.max(0, Math.min(21600, Math.round(slowmodeSeconds))),
          allowedRoleIds: isPrivate ? allowedRoleIds : [],
        }),
      });

      if (!isCategory && overridesLoaded) {
        await apiFetch(`/channels/${channel.id}/overrides`, {
          method: 'PUT',
          body: JSON.stringify({
            overrides: Object.values(overridesMap),
          }),
        });
      }

      showToast(`#${cleanedName} kanal ayarları kaydedildi.`, 'success');
      onSaved();
      onClose();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Kanal ayarları kaydedilemedi.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await apiFetch(`/channels/${channel.id}`, { method: 'DELETE' });
      await markChannelDeleted(undefined, channel.serverId, channel.id);
      showToast(`#${channel.name} kanalı silindi.`, 'info');
      onDeleted(channel.id);
      onClose();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Kanal silinemedi.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const ChannelTypeIcon =
    channel.type === 'voice'
      ? isStage
        ? Radio
        : Volume2
      : channel.type === 'announcement'
      ? Megaphone
      : channel.type === 'forum'
      ? MessageSquareText
      : Hash;

  const selectedRole = editableRoles.find((r) => r.id === selectedRoleId) || editableRoles[0];
  const activeOverride = selectedRole ? overridesMap[selectedRole.id] : undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <form
        noValidate
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90dvh] rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] shadow-2xl flex flex-col overflow-hidden animate-orbit-enter"
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#29293D] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#7C3AED]/15 border border-[#7C3AED]/30 flex items-center justify-center shrink-0">
              <ChannelTypeIcon className="w-4.5 h-4.5 text-[#C084FC]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold font-display truncate">Kanalı Düzenle · #{channel.name}</h3>
              <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                Kanal adı, başlığı, yavaş mod ve rol izinlerini yapılandırın
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A] text-slate-400"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 pt-2.5 pb-2 border-b border-slate-200 dark:border-[#29293D] flex items-center gap-1.5 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setTab('general')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
              tab === 'general'
                ? 'bg-[#7C3AED] text-white'
                : 'bg-slate-100 dark:bg-[#19192A] text-slate-600 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            Genel & Başlık
          </button>
          {!isCategory && (
            <>
              <button
                type="button"
                onClick={() => setTab('slowmode')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                  tab === 'slowmode'
                    ? 'bg-[#7C3AED] text-white'
                    : 'bg-slate-100 dark:bg-[#19192A] text-slate-600 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                Yavaş Mod
                {slowmodeSeconds > 0 && (
                  <span className="px-1.5 py-0.2 rounded bg-black/25 text-[10px] font-mono tabular-nums">
                    {formatSlowmodeLabel(slowmodeSeconds)}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setTab('permissions')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                  tab === 'permissions'
                    ? 'bg-[#7C3AED] text-white'
                    : 'bg-slate-100 dark:bg-[#19192A] text-slate-600 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                Kanal İzinleri
              </button>
            </>
          )}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'general' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                  {isCategory ? 'Kategori Adı' : 'Kanal Adı'}
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (nameError) setNameError('');
                  }}
                  placeholder={isCategory ? 'ör. TOPLULUK' : 'ör. genel-sohbet'}
                  className={`w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border text-sm outline-none ${
                    nameError
                      ? 'border-[#EF4444]'
                      : 'border-slate-200 dark:border-[#29293D] focus:border-[#A855F7]'
                  }`}
                />
                {!isCategory && name.trim() && (
                  <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                    Görünüm:{' '}
                    <span className="font-mono text-[#C084FC]">
                      #{name.trim().toLowerCase().replace(/\s+/g, '-').slice(0, 40)}
                    </span>
                  </p>
                )}
                {nameError && (
                  <p role="alert" className="text-xs text-[#EF4444]">
                    {nameError}
                  </p>
                )}
              </div>

              {!isCategory && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                      Kanal Başlığı / Konusu
                    </label>
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums">{topic.length}/200</span>
                  </div>
                  <textarea
                    rows={3}
                    maxLength={200}
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="Üyelerin kanal üst çubuğunda göreceği açıklama veya kurallar..."
                    className="w-full p-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-sm outline-none focus:border-[#A855F7] resize-none"
                  />
                </div>
              )}

              {!isCategory && categories.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                    Kategori
                  </label>
                  <select
                    value={parentId}
                    onChange={(e) => setParentId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]"
                  >
                    <option value="">Kategorisiz</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {!isCategory && (
                <div className="space-y-2 pt-1">
                  <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] cursor-pointer">
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-amber-400" />
                        Kanalı Kilitle (Salt Okunur)
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                        Aktif edildiğinde yalnızca kanal yöneticileri mesaj gönderebilir.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={isLocked}
                      onChange={(e) => setIsLocked(e.target.checked)}
                      className="w-4 h-4 accent-[#7C3AED]"
                    />
                  </label>

                  {isVoice && (
                    <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] cursor-pointer">
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold flex items-center gap-1.5 text-fuchsia-400">
                          <Radio className="w-3.5 h-3.5" />
                          Sahne Modu
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                          Konuşmacılar ve el kaldırma sırası ile etkinlik yayını yapılmasını sağlar.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={isStage}
                        onChange={(e) => setIsStage(e.target.checked)}
                        className="w-4 h-4 accent-[#7C3AED]"
                      />
                    </label>
                  )}
                </div>
              )}

              {/* Danger Zone: Delete Channel */}
              <div className="pt-3 border-t border-slate-200 dark:border-[#29293D] flex flex-wrap items-center justify-between gap-2">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="h-9 px-3 rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Kanalı Sil
                  </button>
                ) : (
                  <div className="w-full p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-rose-300">
                      #{channel.name} kalıcı olarak silinsin mi?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="h-8 px-3 rounded-lg text-xs text-slate-300 hover:bg-white/5"
                      >
                        Vazgeç
                      </button>
                      <button
                        type="button"
                        disabled={deleting}
                        onClick={() => void handleDelete()}
                        className="h-8 px-3 rounded-lg bg-[#EF4444] hover:bg-rose-600 text-white text-xs font-bold disabled:opacity-50"
                      >
                        {deleting ? 'Siliniyor...' : 'Evet, Kanalı Sil'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'slowmode' && !isCategory && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold">Mesaj Bekleme Süresi (Yavaş Mod)</p>
                  <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                    Üyelerin yeni mesaj göndermeden önce beklemesi gereken minimum süre. Yöneticiler etkilenmez.
                  </p>
                </div>
                <span className="px-3 py-1.5 rounded-xl bg-[#7C3AED]/15 border border-[#7C3AED]/35 text-xs font-bold text-[#C084FC] shrink-0 tabular-nums">
                  {formatSlowmodeLabel(slowmodeSeconds)}
                </span>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                  Hızlı Seçenekler
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {SLOWMODE_PRESETS.map((preset) => {
                    const active = slowmodeSeconds === preset.seconds;
                    return (
                      <button
                        key={preset.seconds}
                        type="button"
                        onClick={() => setSlowmodeSeconds(preset.seconds)}
                        className={`h-9 px-2.5 rounded-xl border text-xs font-semibold transition-colors tabular-nums ${
                          active
                            ? 'bg-[#7C3AED] border-[#A855F7] text-white'
                            : 'bg-slate-50 dark:bg-[#19192A] border-slate-200 dark:border-[#29293D] text-slate-600 dark:text-slate-300 hover:border-[#A855F7]/50'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <label className="text-xs font-semibold">Özel Süre (Saniye)</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={21600}
                      value={slowmodeSeconds}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setSlowmodeSeconds(Number.isFinite(v) ? Math.max(0, Math.min(21600, Math.round(v))) : 0);
                      }}
                      className="w-24 h-8 px-2.5 rounded-lg bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs font-mono text-right tabular-nums outline-none focus:border-[#A855F7]"
                    />
                    <span className="text-xs text-slate-400">sn</span>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={3600}
                  step={5}
                  value={Math.min(3600, slowmodeSeconds)}
                  onChange={(e) => setSlowmodeSeconds(Number(e.target.value))}
                  className="w-full accent-[#7C3AED]"
                />
                <div className="flex justify-between text-[10px] font-mono text-slate-400">
                  <span>Kapalı (0)</span>
                  <span>5 dk</span>
                  <span>30 dk</span>
                  <span>1 saat+ (üstten girilebilir)</span>
                </div>
              </div>
            </div>
          )}

          {tab === 'permissions' && !isCategory && (
            <div className="space-y-4">
              {/* Private Channel Access Toggle */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] space-y-3">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-[#C084FC]" />
                      Özel Kanal
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                      Yalnızca seçili roller ve kanal yöneticileri bu kanalı görebilir.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={isPrivate}
                    onChange={(e) => setIsPrivate(e.target.checked)}
                    className="w-4 h-4 accent-[#7C3AED]"
                  />
                </label>

                {isPrivate && (
                  <div className="pt-2 border-t border-slate-200 dark:border-[#29293D] space-y-2">
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-[#A1A1B5]">
                      Erişebilecek Roller
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {roles
                        .filter((r) => !r.isDefault && !r.isAdmin)
                        .map((r) => {
                          const checked = allowedRoleIds.includes(r.id);
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => toggleAllowedRole(r.id)}
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                                checked
                                  ? 'border-[#A855F7] bg-[#7C3AED]/20 text-[#C084FC]'
                                  : 'border-slate-200 dark:border-[#29293D] text-slate-500 dark:text-[#A1A1B5]'
                              }`}
                            >
                              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: r.color }} />
                              {r.name}
                              {checked && <Check className="w-3 h-3" />}
                            </button>
                          );
                        })}
                      {roles.filter((r) => !r.isDefault && !r.isAdmin).length === 0 && (
                        <span className="text-[11px] text-slate-400">
                          Sunucuda ek rol bulunmuyor; yalnızca yöneticiler erişebilir.
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Per-Role Permission Overrides */}
              {overridesLoading ? (
                <div className="py-8 text-center text-xs text-slate-400">Kanal izinleri yükleniyor...</div>
              ) : !overridesLoaded ? (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-300">
                  {canManageRoles
                    ? 'İzin matrisi şu anda yüklenemedi.'
                    : 'Detaylı rol izin geçersiz kılmaları için kanal veya rol yönetimi izni gerekir.'}
                </div>
              ) : editableRoles.length > 0 && selectedRole ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                      Rol Bazlı İzin Geçersiz Kılmaları
                    </p>
                    <button
                      type="button"
                      onClick={() => resetRoleOverrides(selectedRole.id)}
                      className="text-[11px] text-slate-400 hover:text-[#C084FC] inline-flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      {selectedRole.name} İzinlerini Sıfırla
                    </button>
                  </div>

                  {/* Role selector tabs */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {editableRoles.map((r) => {
                      const active = r.id === selectedRole.id;
                      const ov = overridesMap[r.id];
                      const customCount = (ov?.allowPerms.length || 0) + (ov?.denyPerms.length || 0);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setSelectedRoleId(r.id)}
                          className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                            active
                              ? 'border-[#A855F7] bg-[#7C3AED]/15 text-slate-900 dark:text-white'
                              : 'border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] text-slate-500 dark:text-[#A1A1B5]'
                          }`}
                        >
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: r.color }} />
                          <span>{r.name}</span>
                          {customCount > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full bg-[#7C3AED] text-white text-[10px] font-mono tabular-nums">
                              {customCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Permission rows for selected role */}
                  <div className="space-y-2">
                    {relevantPermItems.map((perm) => {
                      const state = activeOverride?.allowPerms.includes(perm.key)
                        ? 'allow'
                        : activeOverride?.denyPerms.includes(perm.key)
                        ? 'deny'
                        : 'inherit';

                      return (
                        <div
                          key={perm.key}
                          className="p-3 rounded-xl bg-slate-50 dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold">{perm.label}</p>
                            <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">{perm.desc}</p>
                          </div>
                          <div className="inline-flex rounded-xl border border-slate-200 dark:border-[#29293D] overflow-hidden shrink-0 bg-white dark:bg-[#151522]">
                            {(
                              [
                                { s: 'deny', label: '✕', title: 'Reddet', cls: 'bg-[#EF4444] text-white' },
                                { s: 'inherit', label: '/', title: 'Varsayılan (Rolden Miras)', cls: 'bg-slate-600 text-white' },
                                { s: 'allow', label: '✓', title: 'İzin Ver', cls: 'bg-[#22C55E] text-slate-950' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.s}
                                type="button"
                                title={opt.title}
                                onClick={() => setRoleOverrideState(selectedRole.id, perm.key, opt.s)}
                                className={`w-8 h-8 text-xs font-extrabold transition-colors ${
                                  state === opt.s ? opt.cls : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-[#19192A]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#29293D] bg-slate-50/70 dark:bg-[#10111B]/70 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl text-xs font-medium text-slate-600 dark:text-[#A1A1B5] hover:bg-slate-200/60 dark:hover:bg-[#19192A]"
          >
            İptal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
          >
            {saving ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
          </button>
        </div>
      </form>
    </div>
  );
}
