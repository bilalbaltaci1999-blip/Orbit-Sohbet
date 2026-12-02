import { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  Hash,
  Plus,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  Slash,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, ApiError } from '../client/api.ts';
import { useToast } from '../client/ToastContext.tsx';
import type { BotPermissionKey, BotPublicProfile } from '../shared/types.ts';
import { BotBadge } from './BotBadge.tsx';
import { UserAvatar } from './UserAvatar.tsx';

export const BOT_PERMISSION_LABELS: Record<BotPermissionKey, { label: string; desc: string }> = {
  SEND_MESSAGES: { label: 'Mesaj Gönderme', desc: 'Komut yanıtları, anketler ve karşılama/ayrılma mesajları yazar.' },
  DELETE_MESSAGES: { label: 'Mesaj Temizleme', desc: '/clear komutu ile toplu mesaj silme işlemi yapar.' },
  MUTE_MEMBERS: { label: 'Üye Susturma', desc: '/timeout, /untimeout ve otomatik uyarı yaptırımlarını uygular.' },
  KICK_MEMBERS: { label: 'Üye Çıkarma', desc: '/kick komutu ile üyeleri sunucudan çıkarabilir.' },
  BAN_MEMBERS: { label: 'Üye Yasaklama', desc: '/ban ve /unban komutlarını çalıştırabilir.' },
  MANAGE_CHANNELS: { label: 'Kanal Yönetimi', desc: '/lock, /unlock ve /slowmode komutlarını uygular.' },
  MANAGE_MEMBERS: { label: 'Otomatik Rol Verme', desc: 'Yeni katılan üyelere belirlenen başlangıç rolünü atar.' },
};

const CATEGORY_LABELS: Record<'all' | 'general' | 'moderation' | 'utility' | 'music', string> = {
  all: 'Tümü',
  general: 'Genel',
  moderation: 'Moderasyon',
  utility: 'Araçlar',
  music: 'Müzik',
};

interface Props {
  initialServerId?: string;
  onClose: () => void;
  onOpenBotPanel?: (serverId: string) => void;
  onBotChanged?: () => void;
}

export function OrbitBotProfileModal({ initialServerId, onClose, onOpenBotPanel, onBotChanged }: Props) {
  const { showToast } = useToast();
  const [botProfile, setBotProfile] = useState<BotPublicProfile | null>(null);
  const [permissionsCatalog, setPermissionsCatalog] = useState<BotPermissionKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'commands' | 'permissions'>('overview');
  const [selectedServerId, setSelectedServerId] = useState<string>(initialServerId || '');
  const [selectedPerms, setSelectedPerms] = useState<BotPermissionKey[]>([
    'SEND_MESSAGES',
    'DELETE_MESSAGES',
    'MUTE_MEMBERS',
    'KICK_MEMBERS',
    'BAN_MEMBERS',
    'MANAGE_CHANNELS',
    'MANAGE_MEMBERS',
  ]);
  const [selectedChannels, setSelectedChannels] = useState<string[]>([]);
  const [commandCategory, setCommandCategory] = useState<'all' | 'general' | 'moderation' | 'utility' | 'music'>('all');
  const [commandQuery, setCommandQuery] = useState('');
  const [busy, setBusy] = useState(false);

  const loadProfile = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ botProfile: BotPublicProfile; permissionsCatalog: BotPermissionKey[] }>('/bots/orbit');
      setBotProfile(res.botProfile);
      setPermissionsCatalog(res.permissionsCatalog);
      setSelectedServerId((prev) => {
        if (prev && res.botProfile.manageableServers.some((s) => s.serverId === prev)) return prev;
        return res.botProfile.manageableServers[0]?.serverId || '';
      });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Orbit Bot profili yüklenemedi.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProfile();
  }, []);

  const selectedServer = useMemo(
    () => botProfile?.manageableServers.find((s) => s.serverId === selectedServerId) || null,
    [botProfile, selectedServerId]
  );

  useEffect(() => {
    setSelectedChannels([]);
  }, [selectedServerId]);

  const filteredCommands = useMemo(() => {
    if (!botProfile) return [];
    const q = commandQuery.trim().toLowerCase();
    return botProfile.commands.filter((cmd) => {
      if (commandCategory !== 'all' && cmd.category !== commandCategory) return false;
      if (!q) return true;
      return (
        cmd.name.toLowerCase().includes(q) ||
        cmd.description.toLowerCase().includes(q) ||
        cmd.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [botProfile, commandCategory, commandQuery]);

  const togglePerm = (perm: BotPermissionKey) => {
    setSelectedPerms((prev) => (prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]));
  };

  const toggleChannel = (channelId: string) => {
    setSelectedChannels((prev) => (prev.includes(channelId) ? prev.filter((c) => c !== channelId) : [...prev, channelId]));
  };

  const handleInstall = async () => {
    if (!selectedServer) return;
    setBusy(true);
    try {
      await apiFetch(`/servers/${selectedServer.serverId}/bots/orbit`, {
        method: 'POST',
        body: JSON.stringify({
          botPermissions: selectedPerms,
          allowedChannelIds: selectedChannels,
        }),
      });
      showToast(`Orbit Bot "${selectedServer.name}" sunucusuna eklendi.`, 'success');
      await loadProfile();
      onBotChanged?.();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Bot sunucuya eklenemedi.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleUninstall = async () => {
    if (!selectedServer) return;
    setBusy(true);
    try {
      await apiFetch(`/servers/${selectedServer.serverId}/bots/orbit`, { method: 'DELETE' });
      showToast(`Orbit Bot "${selectedServer.name}" sunucusundan kaldırıldı.`, 'info');
      await loadProfile();
      onBotChanged?.();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Bot kaldırılamadı.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4" onClick={onClose}>
      <div
        className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header banner */}
        <div className="relative h-24 bg-gradient-to-r from-[#4F46E5] via-[#7C3AED] to-[#6366F1] shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Bot profilini kapat"
            className="absolute top-3 right-3 p-1.5 rounded-lg bg-black/40 text-white hover:bg-black/60 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading || !botProfile ? (
          <div className="py-16 text-center text-sm text-slate-400">Orbit Bot profili yükleniyor...</div>
        ) : (
          <>
            <div className="px-5 sm:px-6 -mt-8 pb-4 border-b border-slate-200 dark:border-[#29293D] shrink-0">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex items-end gap-3.5">
                  <div className="ring-4 ring-white dark:ring-[#151522] rounded-full bg-[#151522]">
                    <UserAvatar
                      src={botProfile.profile.avatarUrl}
                      name={botProfile.profile.displayName}
                      status="online"
                      size="xl"
                    />
                  </div>
                  <div className="pb-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-xl font-bold font-display">{botProfile.profile.displayName}</h2>
                      <BotBadge verified={botProfile.verified} />
                    </div>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5] flex items-center gap-1.5 mt-0.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                      <span>{botProfile.statusText}</span>
                      <span>·</span>
                      <span>{botProfile.joinedServerCount} aktif sunucu</span>
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 text-[11px] font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Sistem Onaylı Resmî Bot
                </span>
              </div>

              {botProfile.profile.bio && (
                <p className="mt-3 text-xs text-slate-600 dark:text-[#CBD5E1] leading-relaxed">
                  {botProfile.profile.bio}
                </p>
              )}

              <div className="flex items-center gap-1.5 mt-4">
                <button
                  type="button"
                  onClick={() => setActiveTab('overview')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    activeTab === 'overview'
                      ? 'bg-[#7C3AED] text-white'
                      : 'bg-slate-100 dark:bg-[#19192A] text-slate-500 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Sunucuya Ekle & Durum
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('commands')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    activeTab === 'commands'
                      ? 'bg-[#7C3AED] text-white'
                      : 'bg-slate-100 dark:bg-[#19192A] text-slate-500 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Komutlar ({botProfile.commands.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('permissions')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    activeTab === 'permissions'
                      ? 'bg-[#7C3AED] text-white'
                      : 'bg-slate-100 dark:bg-[#19192A] text-slate-500 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Bot İzinleri
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
              {activeTab === 'overview' && (
                <>
                  {botProfile.manageableServers.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A] p-4 text-xs text-slate-500 dark:text-[#A1A1B5] flex items-center gap-3">
                      <Server className="w-5 h-5 text-slate-400 shrink-0" />
                      <div>
                        <p className="font-semibold text-slate-700 dark:text-slate-200">Yönetebildiğiniz sunucu bulunamadı</p>
                        <p className="mt-0.5">Orbit Botu eklemek veya kaldırmak için bir sunucuda Sunucuyu Yönet iznine sahip olmalısınız.</p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-500 dark:text-[#A1A1B5] mb-1.5">
                          İşlem Yapılacak Sunucuyu Seçin
                        </label>
                        <select
                          value={selectedServerId}
                          onChange={(e) => setSelectedServerId(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-sm font-medium"
                        >
                          {botProfile.manageableServers.map((srv) => (
                            <option key={srv.serverId} value={srv.serverId}>
                              {srv.name} ({srv.memberCount} üye) — {srv.installed ? (srv.enabled ? 'Kurulu · Etkin' : 'Kurulu · Devre Dışı') : 'Kurulu Değil'}
                            </option>
                          ))}
                        </select>
                      </div>

                      {selectedServer && (
                        <>
                          {selectedServer.installed ? (
                            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-3">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold">
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>Orbit Bot "{selectedServer.name}" sunucusunda {selectedServer.enabled ? 'aktif' : 'devre dışı'}</span>
                                </div>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {onOpenBotPanel && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onClose();
                                      onOpenBotPanel(selectedServer.serverId);
                                    }}
                                    className="h-9 px-3.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                                  >
                                    <Settings className="w-3.5 h-3.5" />
                                    Bot Yönetim Panelini Aç
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleUninstall()}
                                  className="h-9 px-3.5 rounded-xl bg-[#EF4444]/15 hover:bg-[#EF4444]/25 border border-[#EF4444]/35 text-[#EF4444] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Botu Sunucudan Kaldır
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A] p-4 space-y-4">
                              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                                <Shield className="w-4 h-4 text-[#A855F7]" />
                                <span>İzin Onayı & Kanal Kapsamı</span>
                              </div>

                              <div className="space-y-1.5">
                                <p className="text-[11px] font-semibold text-slate-500 dark:text-[#A1A1B5]">Verilecek Bot İzinleri</p>
                                <div className="grid sm:grid-cols-2 gap-2">
                                  {permissionsCatalog.map((perm) => {
                                    const checked = selectedPerms.includes(perm);
                                    const meta = BOT_PERMISSION_LABELS[perm];
                                    return (
                                      <button
                                        key={perm}
                                        type="button"
                                        onClick={() => togglePerm(perm)}
                                        className={`text-left p-2.5 rounded-xl border transition-colors flex items-start gap-2 ${
                                          checked
                                            ? 'bg-[#7C3AED]/10 border-[#A855F7]/50 text-slate-900 dark:text-white'
                                            : 'bg-white dark:bg-[#151522] border-slate-200 dark:border-[#29293D] text-slate-500'
                                        }`}
                                      >
                                        <span
                                          className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                                            checked ? 'bg-[#7C3AED] border-[#7C3AED] text-white' : 'border-slate-400'
                                          }`}
                                        >
                                          {checked && <Check className="w-3 h-3" />}
                                        </span>
                                        <span className="min-w-0">
                                          <span className="block text-xs font-semibold">{meta.label}</span>
                                          <span className="block text-[10px] text-slate-400 leading-snug">{meta.desc}</span>
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {selectedServer.channels.length > 0 && (
                                <div className="space-y-1.5">
                                  <p className="text-[11px] font-semibold text-slate-500 dark:text-[#A1A1B5]">
                                    Erişebildiği Kanallar ({selectedChannels.length === 0 ? 'Tümü seçili' : `${selectedChannels.length} kanal`})
                                  </p>
                                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                                    {selectedServer.channels.map((ch) => {
                                      const active = selectedChannels.includes(ch.id);
                                      return (
                                        <button
                                          key={ch.id}
                                          type="button"
                                          onClick={() => toggleChannel(ch.id)}
                                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border inline-flex items-center gap-1 ${
                                            active
                                              ? 'bg-[#7C3AED]/15 border-[#A855F7] text-[#C084FC]'
                                              : 'bg-white dark:bg-[#151522] border-slate-200 dark:border-[#29293D] text-slate-500'
                                          }`}
                                        >
                                          <Hash className="w-3 h-3" />
                                          {ch.name}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleInstall()}
                                className="w-full h-10 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                              >
                                <Plus className="w-4 h-4" />
                                {busy ? 'Ekleniyor...' : `İzinleri Onayla ve "${selectedServer.name}" Sunucusuna Ekle`}
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </>
              )}

              {activeTab === 'commands' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={commandQuery}
                      onChange={(e) => setCommandQuery(e.target.value)}
                      placeholder="Komut ara (/ban, /poll, /play...)"
                      className="flex-1 min-w-[180px] h-9 px-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs"
                    />
                    <div className="flex items-center gap-1 flex-wrap">
                      {(['all', 'general', 'moderation', 'utility', 'music'] as const).map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCommandCategory(cat)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                            commandCategory === cat
                              ? 'bg-[#7C3AED] text-white'
                              : 'bg-slate-100 dark:bg-[#19192A] text-slate-500 dark:text-[#A1A1B5]'
                          }`}
                        >
                          {CATEGORY_LABELS[cat]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    {filteredCommands.map((cmd) => (
                      <div
                        key={cmd.name}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] flex flex-col gap-1"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <code className="text-xs font-mono font-bold text-[#A855F7] flex items-center gap-1">
                            <Slash className="w-3 h-3" />
                            {cmd.usage}
                          </code>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-200 dark:bg-[#151522] text-slate-500 dark:text-[#A1A1B5]">
                            {CATEGORY_LABELS[cmd.category]}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-[#CBD5E1]">{cmd.description}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'permissions' && (
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                    Orbit Bot yalnızca sunucu yöneticisinin onayladığı izinler ve kanallar kapsamında çalışır. Yetkisi olmayan sunucularda veya kanallarda hiçbir işlem gerçekleştirmez.
                  </p>
                  {permissionsCatalog.map((perm) => {
                    const meta = BOT_PERMISSION_LABELS[perm];
                    return (
                      <div
                        key={perm}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] flex items-start gap-2.5"
                      >
                        <Bot className="w-4 h-4 text-[#A855F7] shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-semibold">{meta.label}</p>
                          <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-0.5">{meta.desc}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
