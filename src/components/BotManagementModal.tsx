import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Bot,
  Check,
  Hash,
  Link2Off,
  ListChecks,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  ScrollText,
  Shield,
  ShieldAlert,
  Sliders,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, ApiError } from '../client/api.ts';
import { useToast } from '../client/ToastContext.tsx';
import type {
  BotActivityLog,
  BotCommandMeta,
  BotPermissionKey,
  Channel,
  Role,
  ServerBotConfig,
} from '../shared/types.ts';
import { BotBadge } from './BotBadge.tsx';
import { BOT_PERMISSION_LABELS } from './OrbitBotProfileModal.tsx';

type SectionKey =
  | 'general'
  | 'commandPerms'
  | 'channelPerms'
  | 'welcome'
  | 'leave'
  | 'automod'
  | 'spam'
  | 'links'
  | 'blockedWords'
  | 'warnings'
  | 'autoRole'
  | 'modLog'
  | 'commandToggles'
  | 'notifications'
  | 'logs';

const SECTIONS: Array<{ key: SectionKey; label: string; icon: typeof Bot }> = [
  { key: 'general', label: 'Genel Ayarlar', icon: Sliders },
  { key: 'commandPerms', label: 'Komut İzinleri', icon: Shield },
  { key: 'channelPerms', label: 'Kanal İzinleri', icon: Hash },
  { key: 'welcome', label: 'Karşılama Mesajları', icon: UserPlus },
  { key: 'leave', label: 'Ayrılma Mesajları', icon: LogOut },
  { key: 'automod', label: 'Otomatik Moderasyon', icon: ShieldAlert },
  { key: 'spam', label: 'Spam Koruması', icon: Sparkles },
  { key: 'links', label: 'Bağlantı & Davet Filtresi', icon: Link2Off },
  { key: 'blockedWords', label: 'Yasaklı Kelime Listesi', icon: AlertTriangle },
  { key: 'warnings', label: 'Uyarı Sistemi', icon: ListChecks },
  { key: 'autoRole', label: 'Otomatik Rol Verme', icon: Users },
  { key: 'modLog', label: 'Moderasyon Kayıt Kanalı', icon: ScrollText },
  { key: 'commandToggles', label: 'Komut Etkinleştirme', icon: Bot },
  { key: 'notifications', label: 'Bildirim Tercihleri', icon: Bell },
  { key: 'logs', label: 'Bot Etkinlik Kayıtları', icon: Activity },
];

interface Props {
  serverId: string;
  serverName: string;
  channels: Channel[];
  roles: Role[];
  onClose: () => void;
  onOpenBotProfile?: () => void;
  onUpdated?: () => void;
}

export function BotManagementModal({
  serverId,
  serverName,
  channels,
  roles,
  onClose,
  onOpenBotProfile,
  onUpdated,
}: Props) {
  const { showToast } = useToast();
  const [section, setSection] = useState<SectionKey>('general');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState<ServerBotConfig | null>(null);
  const [commandsCatalog, setCommandsCatalog] = useState<BotCommandMeta[]>([]);
  const [permissionsCatalog, setPermissionsCatalog] = useState<BotPermissionKey[]>([]);
  const [logs, setLogs] = useState<BotActivityLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  const textChannels = channels.filter((c) => c.type === 'text' || c.type === 'announcement');
  const usableChannels = channels.filter((c) => c.type !== 'category');
  const assignableRoles = roles.filter((r) => !r.isDefault && !r.isAdmin);
  const nonDefaultRoles = roles.filter((r) => !r.isDefault);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        officialBot: ServerBotConfig | null;
        commandsCatalog: BotCommandMeta[];
        permissionsCatalog: BotPermissionKey[];
      }>(`/servers/${serverId}/bots`);
      setConfig(res.officialBot);
      setCommandsCatalog(res.commandsCatalog || []);
      setPermissionsCatalog(res.permissionsCatalog || []);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Bot ayarları yüklenemedi.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadLogs = async () => {
    setLogsLoading(true);
    try {
      const res = await apiFetch<{ logs: BotActivityLog[] }>(`/servers/${serverId}/bots/orbit/logs`);
      setLogs(res.logs);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Etkinlik kayıtları alınamadı.', 'error');
    } finally {
      setLogsLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [serverId]);

  useEffect(() => {
    if (section === 'logs' && config) {
      void loadLogs();
    }
  }, [section, config?.serverId]);

  const handleInstallNow = async () => {
    setSaving(true);
    try {
      const res = await apiFetch<{ officialBot: ServerBotConfig }>(`/servers/${serverId}/bots/orbit`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setConfig(res.officialBot);
      showToast('Orbit Bot sunucuya eklendi.', 'success');
      onUpdated?.();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Orbit Bot eklenemedi.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (!config) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ officialBot: ServerBotConfig }>(`/servers/${serverId}/bots/orbit`, {
        method: 'PATCH',
        body: JSON.stringify({
          enabled: config.enabled,
          prefix: config.prefix,
          aiEnabled: config.aiEnabled,
          welcomeEnabled: config.welcomeEnabled,
          welcomeChannelId: config.welcomeChannelId,
          welcomeMessage: config.welcomeMessage,
          leaveEnabled: config.leaveEnabled,
          leaveChannelId: config.leaveChannelId,
          leaveMessage: config.leaveMessage,
          allowedChannelIds: config.allowedChannelIds,
          botPermissions: config.botPermissions,
          commandPermissions: config.commandPermissions,
          disabledCommands: config.disabledCommands,
          autoRoleId: config.autoRoleId,
          modLogChannelId: config.modLogChannelId,
          automodEnabled: config.automodEnabled,
          spamProtection: config.spamProtection,
          linkFilterEnabled: config.linkFilterEnabled,
          inviteFilterEnabled: config.inviteFilterEnabled,
          blockedWords: config.blockedWords,
          warnThreshold: config.warnThreshold,
          warnAction: config.warnAction,
          notifyOnMod: config.notifyOnMod,
          notifyOnJoinLeave: config.notifyOnJoinLeave,
        }),
      });
      setConfig(res.officialBot);
      showToast('Orbit Bot ayarları kaydedildi.', 'success');
      onUpdated?.();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ayarlar kaydedilemedi.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    setSaving(true);
    try {
      await apiFetch(`/servers/${serverId}/bots/orbit`, { method: 'DELETE' });
      setConfig(null);
      showToast('Orbit Bot sunucudan kaldırıldı.', 'info');
      onUpdated?.();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Bot kaldırılamadı.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleAllowedChannel = (channelId: string) => {
    if (!config) return;
    const exists = config.allowedChannelIds.includes(channelId);
    setConfig({
      ...config,
      allowedChannelIds: exists
        ? config.allowedChannelIds.filter((c) => c !== channelId)
        : [...config.allowedChannelIds, channelId],
    });
  };

  const toggleBotPermission = (perm: BotPermissionKey) => {
    if (!config) return;
    const exists = config.botPermissions.includes(perm);
    setConfig({
      ...config,
      botPermissions: exists
        ? config.botPermissions.filter((p) => p !== perm)
        : [...config.botPermissions, perm],
    });
  };

  const toggleDisabledCommand = (cmdName: string) => {
    if (!config) return;
    const exists = config.disabledCommands.includes(cmdName);
    setConfig({
      ...config,
      disabledCommands: exists
        ? config.disabledCommands.filter((c) => c !== cmdName)
        : [...config.disabledCommands, cmdName],
    });
  };

  const toggleCommandRole = (cmdName: string, roleId: string) => {
    if (!config) return;
    const current = config.commandPermissions[cmdName] || [];
    const next = current.includes(roleId) ? current.filter((r) => r !== roleId) : [...current, roleId];
    const updatedMap = { ...config.commandPermissions };
    if (next.length === 0) {
      delete updatedMap[cmdName];
    } else {
      updatedMap[cmdName] = next;
    }
    setConfig({ ...config, commandPermissions: updatedMap });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-2 sm:p-4" onClick={onClose}>
      <div
        className="w-full max-w-4xl h-[90dvh] flex flex-col rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-[#29293D] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#5865F2] to-[#7C3AED] text-white flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-sm sm:text-base truncate">Orbit Bot Yönetim Paneli</h2>
                <BotBadge verified />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] truncate">{serverName}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onOpenBotProfile && (
              <button
                type="button"
                onClick={onOpenBotProfile}
                className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-[#19192A] hover:bg-slate-200 dark:hover:bg-[#222238] text-xs font-medium hidden sm:inline-flex items-center gap-1.5"
              >
                <Bot className="w-3.5 h-3.5 text-[#A855F7]" />
                Bot Profili
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Bot yönetim panelini kapat"
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex-1 flex items-center justify-center text-sm text-slate-400">Yükleniyor...</div>
        ) : !config ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#7C3AED]/15 text-[#A855F7] flex items-center justify-center">
              <Bot className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold">Orbit Bot Bu Sunucuda Kurulu Değil</h3>
              <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                Resmî Orbit Botu ekleyerek moderasyon komutlarını, otomatik karşılama/ayrılma mesajlarını, spam korumasını ve ses odası müzik kuyruğunu yönetebilirsiniz.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 justify-center">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleInstallNow()}
                className="h-10 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                {saving ? 'Ekleniyor...' : 'Orbit Botu Sunucuya Ekle'}
              </button>
              {onOpenBotProfile && (
                <button
                  type="button"
                  onClick={onOpenBotProfile}
                  className="h-10 px-4 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-semibold"
                >
                  İzin Seçerek Kur
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col md:flex-row">
            {/* Sidebar / Mobile strip */}
            <nav className="md:w-60 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 dark:border-[#29293D] bg-slate-50/70 dark:bg-[#10101A] overflow-x-auto md:overflow-y-auto p-2 flex md:flex-col gap-1">
              {SECTIONS.map((item) => {
                const Icon = item.icon;
                const active = section === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setSection(item.key)}
                    className={`px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-2 whitespace-nowrap transition-colors shrink-0 ${
                      active
                        ? 'bg-[#7C3AED] text-white shadow-sm'
                        : 'text-slate-600 dark:text-[#A1A1B5] hover:bg-slate-200/70 dark:hover:bg-[#19192A]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Section content */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
              {section === 'general' && (
                <div className="space-y-4">
                  <h3 className="text-sm font-bold">Genel Ayarlar</h3>
                  <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] cursor-pointer">
                    <div>
                      <p className="text-xs font-semibold">Orbit Bot Etkin</p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">Devre dışı bırakıldığında bot komutları ve otomasyonlar çalışmaz.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.enabled}
                      onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
                      className="w-4 h-4 accent-[#7C3AED]"
                    />
                  </label>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] space-y-1.5">
                      <label className="block text-xs font-semibold">Komut Öneki (Prefix)</label>
                      <input
                        type="text"
                        maxLength={3}
                        value={config.prefix}
                        onChange={(e) => setConfig({ ...config, prefix: e.target.value })}
                        className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] text-sm font-mono"
                      />
                    </div>
                    <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] cursor-pointer">
                      <div>
                        <p className="text-xs font-semibold">AI Asistan (/ai, /ozet)</p>
                        <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">Gemini AI tabanlı kanal özetleme ve soru yanıtı.</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={config.aiEnabled}
                        onChange={(e) => setConfig({ ...config, aiEnabled: e.target.checked })}
                        className="w-4 h-4 accent-[#7C3AED]"
                      />
                    </label>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold">Botun Sunucudaki İzinleri</p>
                    <div className="grid sm:grid-cols-2 gap-2">
                      {permissionsCatalog.map((perm) => {
                        const checked = config.botPermissions.includes(perm);
                        const meta = BOT_PERMISSION_LABELS[perm];
                        return (
                          <button
                            key={perm}
                            type="button"
                            onClick={() => toggleBotPermission(perm)}
                            className={`p-2.5 rounded-xl border text-left flex items-start gap-2 transition-colors ${
                              checked
                                ? 'bg-[#7C3AED]/10 border-[#A855F7]/50'
                                : 'bg-slate-50 dark:bg-[#19192A] border-slate-200 dark:border-[#29293D] opacity-70'
                            }`}
                          >
                            <span
                              className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                checked ? 'bg-[#7C3AED] border-[#7C3AED] text-white' : 'border-slate-400'
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </span>
                            <span>
                              <span className="block text-xs font-semibold">{meta.label}</span>
                              <span className="block text-[10px] text-slate-500 dark:text-[#A1A1B5]">{meta.desc}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200 dark:border-[#29293D] flex justify-end">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleRemove()}
                      className="h-9 px-3 rounded-xl bg-[#EF4444]/10 hover:bg-[#EF4444]/20 border border-[#EF4444]/30 text-[#EF4444] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Orbit Botu Sunucudan Kaldır
                    </button>
                  </div>
                </div>
              )}

              {section === 'commandPerms' && (
                <div className="space-y-3">
                  <div>
                    <h3 className="text-sm font-bold">Komut İzinleri</h3>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                      Belirli komutları yalnızca seçili rollere kısıtlayabilirsiniz. Hiç rol seçilmezse komutun kendi yetki kuralı geçerli olur.
                    </p>
                  </div>
                  <div className="space-y-2">
                    {commandsCatalog.map((cmd) => {
                      const allowedRoles = config.commandPermissions[cmd.name] || [];
                      return (
                        <div
                          key={cmd.name}
                          className="p-3 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <code className="text-xs font-mono font-bold text-[#A855F7]">/{cmd.name}</code>
                            <span className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                              {allowedRoles.length === 0 ? 'Varsayılan izin' : `${allowedRoles.length} rol`}
                            </span>
                          </div>
                          {nonDefaultRoles.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {nonDefaultRoles.map((role) => {
                                const selected = allowedRoles.includes(role.id);
                                return (
                                  <button
                                    key={role.id}
                                    type="button"
                                    onClick={() => toggleCommandRole(cmd.name, role.id)}
                                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors ${
                                      selected
                                        ? 'bg-[#7C3AED]/15 border-[#A855F7] text-[#C084FC]'
                                        : 'bg-white dark:bg-[#151522] border-slate-200 dark:border-[#29293D] text-slate-500'
                                    }`}
                                  >
                                    {role.name}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {section === 'channelPerms' && (
                <div className="space-y-3">
                  <div>
                    <h3 className="text-sm font-bold">Kanal İzinleri</h3>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                      Botun komutlara ve otomasyona erişebileceği kanalları belirleyin. Hiçbir kanal seçili değilse bot tüm görünür kanallarda çalışır.
                    </p>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {usableChannels.map((ch) => {
                      const active = config.allowedChannelIds.includes(ch.id);
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => toggleAllowedChannel(ch.id)}
                          className={`p-2.5 rounded-xl border text-left flex items-center justify-between text-xs font-medium ${
                            active
                              ? 'bg-[#7C3AED]/15 border-[#A855F7] text-[#C084FC]'
                              : 'bg-slate-50 dark:bg-[#19192A] border-slate-200 dark:border-[#29293D]'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 truncate">
                            <Hash className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{ch.name}</span>
                          </span>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {section === 'welcome' && (
                <div className="space-y-4">
                  <h3 className="text-sm font-bold">Karşılama Mesajları</h3>
                  <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] cursor-pointer">
                    <span className="text-xs font-semibold">Yeni üye katıldığında karşılama mesajı gönder</span>
                    <input
                      type="checkbox"
                      checked={config.welcomeEnabled}
                      onChange={(e) => setConfig({ ...config, welcomeEnabled: e.target.checked })}
                      className="w-4 h-4 accent-[#7C3AED]"
                    />
                  </label>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold">Karşılama Kanalı</label>
                    <select
                      value={config.welcomeChannelId || ''}
                      onChange={(e) => setConfig({ ...config, welcomeChannelId: e.target.value || null })}
                      className="w-full h-9 px-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs"
                    >
                      <option value="">İlk metin kanalı (varsayılan)</option>
                      {textChannels.map((c) => (
                        <option key={c.id} value={c.id}>
                          #{c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold">Karşılama Şablonu</label>
                    <textarea
                      rows={3}
                      maxLength={400}
                      value={config.welcomeMessage}
                      onChange={(e) => setConfig({ ...config, welcomeMessage: e.target.value })}
                      className="w-full p-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs"
                    />
                    <p className="text-[11px] text-slate-500">Değişkenler: {'{user}'}, {'{displayName}'}, {'{server}'}</p>
                  </div>
                </div>
              )}

              {section === 'leave' && (
                <div className="space-y-4">
                  <h3 className="text-sm font-bold">Ayrılma Mesajları</h3>
                  <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] cursor-pointer">
                    <span className="text-xs font-semibold">Üye sunucudan ayrıldığında veya çıkarıldığında bildirim gönder</span>
                    <input
                      type="checkbox"
                      checked={config.leaveEnabled}
                      onChange={(e) => setConfig({ ...config, leaveEnabled: e.target.checked })}
                      className="w-4 h-4 accent-[#7C3AED]"
                    />
                  </label>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold">Ayrılma Kanalı</label>
                    <select
                      value={config.leaveChannelId || ''}
                      onChange={(e) => setConfig({ ...config, leaveChannelId: e.target.value || null })}
                      className="w-full h-9 px-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs"
                    >
                      <option value="">İlk metin kanalı (varsayılan)</option>
                      {textChannels.map((c) => (
                        <option key={c.id} value={c.id}>
                          #{c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold">Ayrılma Şablonu</label>
                    <textarea
                      rows={3}
                      maxLength={400}
                      value={config.leaveMessage}
                      onChange={(e) => setConfig({ ...config, leaveMessage: e.target.value })}
                      className="w-full p-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs"
                    />
                    <p className="text-[11px] text-slate-500">Değişkenler: {'{user}'}, {'{displayName}'}, {'{server}'}</p>
                  </div>
                </div>
              )}

              {section === 'automod' && (
                <div className="space-y-4">
                  <h3 className="text-sm font-bold">Otomatik Moderasyon</h3>
                  <label className="flex items-center justify-between p-4 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] cursor-pointer">
                    <div>
                      <p className="text-xs font-semibold">Orbit Bot Otomatik Moderasyonu</p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                        Spam koruması, bağlantı/davet filtresi ve bot yasaklı kelime denetimini etkinleştirir.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.automodEnabled}
                      onChange={(e) => setConfig({ ...config, automodEnabled: e.target.checked })}
                      className="w-4 h-4 accent-[#7C3AED]"
                    />
                  </label>
                </div>
              )}

              {section === 'spam' && (
                <div className="space-y-4">
                  <h3 className="text-sm font-bold">Spam Koruması</h3>
                  <label className="flex items-center justify-between p-4 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] cursor-pointer">
                    <div>
                      <p className="text-xs font-semibold">Kısa Sürede Flood / Spam Engelleme</p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                        10 saniye içinde art arda 5 veya daha fazla mesaj gönderen normal üyeleri otomatik olarak durdurur.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.spamProtection}
                      onChange={(e) => setConfig({ ...config, spamProtection: e.target.checked })}
                      className="w-4 h-4 accent-[#7C3AED]"
                    />
                  </label>
                </div>
              )}

              {section === 'links' && (
                <div className="space-y-3">
                  <h3 className="text-sm font-bold">Bağlantı ve Davet Filtresi</h3>
                  <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] cursor-pointer">
                    <div>
                      <p className="text-xs font-semibold">Tüm Harici URL Bağlantılarını Engelle</p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">Normal üyelerin http/https bağlantısı paylaşmasını engeller.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.linkFilterEnabled}
                      onChange={(e) => setConfig({ ...config, linkFilterEnabled: e.target.checked })}
                      className="w-4 h-4 accent-[#7C3AED]"
                    />
                  </label>
                  <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] cursor-pointer">
                    <div>
                      <p className="text-xs font-semibold">Davet Bağlantısı Filtresi</p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">Harici sunucu davet bağlantılarının paylaşılmasını engeller.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.inviteFilterEnabled}
                      onChange={(e) => setConfig({ ...config, inviteFilterEnabled: e.target.checked })}
                      className="w-4 h-4 accent-[#7C3AED]"
                    />
                  </label>
                </div>
              )}

              {section === 'blockedWords' && (
                <div className="space-y-3">
                  <h3 className="text-sm font-bold">Yasaklı Kelime Listesi</h3>
                  <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                    Otomatik moderasyon açıkken engellenecek kelimeleri virgülle ayırarak yazın.
                  </p>
                  <textarea
                    rows={4}
                    maxLength={600}
                    value={config.blockedWords}
                    onChange={(e) => setConfig({ ...config, blockedWords: e.target.value })}
                    placeholder="kelime1, kelime2, kelime3"
                    className="w-full p-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs"
                  />
                </div>
              )}

              {section === 'warnings' && (
                <div className="space-y-4">
                  <h3 className="text-sm font-bold">Uyarı Sistemi ve Otomatik Yaptırım</h3>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] space-y-1.5">
                      <label className="block text-xs font-semibold">Yaptırım Eşiği (Uyarı Sayısı)</label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={config.warnThreshold}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            warnThreshold: Math.max(1, Math.min(20, Number(e.target.value) || 3)),
                          })
                        }
                        className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] text-xs"
                      />
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] space-y-1.5">
                      <label className="block text-xs font-semibold">Eşik Aşılınca Uygulanacak İşlem</label>
                      <select
                        value={config.warnAction}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            warnAction: e.target.value as ServerBotConfig['warnAction'],
                          })
                        }
                        className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] text-xs"
                      >
                        <option value="none">Yalnızca kayıt altına al (işlem yok)</option>
                        <option value="timeout">15 Dakika Süreli Susturma</option>
                        <option value="kick">Sunucudan Çıkar</option>
                        <option value="ban">Sunucudan Yasakla</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {section === 'autoRole' && (
                <div className="space-y-3">
                  <h3 className="text-sm font-bold">Otomatik Rol Verme</h3>
                  <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                    Sunucuya yeni katılan üyelere verilecek yönetici-olmayan rolü seçin. Botun &quot;Otomatik Rol Verme&quot; iznine sahip olması gerekir.
                  </p>
                  {!config.botPermissions.includes('MANAGE_MEMBERS') && (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs">
                      Botun &quot;Otomatik Rol Verme&quot; izni şu anda kapalı; Genel Ayarlar bölümünden etkinleştirin.
                    </div>
                  )}
                  <select
                    value={config.autoRoleId || ''}
                    onChange={(e) => setConfig({ ...config, autoRoleId: e.target.value || null })}
                    className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs"
                  >
                    <option value="">Otomatik rol kapalı</option>
                    {assignableRoles.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {section === 'modLog' && (
                <div className="space-y-3">
                  <h3 className="text-sm font-bold">Moderasyon Kayıt Kanalı</h3>
                  <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                    Susturma, uyarı, çıkarma, yasaklama ve kanal kilitleme olaylarının özetleneceği metin kanalını seçin.
                  </p>
                  <select
                    value={config.modLogChannelId || ''}
                    onChange={(e) => setConfig({ ...config, modLogChannelId: e.target.value || null })}
                    className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs"
                  >
                    <option value="">Moderasyon kayıt kanalı kapalı</option>
                    {textChannels.map((c) => (
                      <option key={c.id} value={c.id}>
                        #{c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {section === 'commandToggles' && (
                <div className="space-y-3">
                  <h3 className="text-sm font-bold">Komut Etkinleştirme ve Devre Dışı Bırakma</h3>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {commandsCatalog.map((cmd) => {
                      const disabled = config.disabledCommands.includes(cmd.name);
                      return (
                        <button
                          key={cmd.name}
                          type="button"
                          onClick={() => toggleDisabledCommand(cmd.name)}
                          className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 ${
                            disabled
                              ? 'bg-slate-100 dark:bg-[#10101A] border-slate-200 dark:border-[#29293D] opacity-60'
                              : 'bg-slate-50 dark:bg-[#19192A] border-emerald-500/30'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-mono font-bold text-[#A855F7]">/{cmd.name}</p>
                            <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] truncate">{cmd.description}</p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                              disabled ? 'bg-slate-500/20 text-slate-400' : 'bg-emerald-500/20 text-emerald-400'
                            }`}
                          >
                            {disabled ? 'Kapalı' : 'Açık'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {section === 'notifications' && (
                <div className="space-y-3">
                  <h3 className="text-sm font-bold">Bildirim Tercihleri</h3>
                  <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] cursor-pointer">
                    <div>
                      <p className="text-xs font-semibold">Moderasyon İşlemlerini Kayıt Kanalına Bildir</p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">Moderasyon kayıt kanalı seçiliyse otomatik özet mesajı gönderir.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.notifyOnMod}
                      onChange={(e) => setConfig({ ...config, notifyOnMod: e.target.checked })}
                      className="w-4 h-4 accent-[#7C3AED]"
                    />
                  </label>
                  <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] cursor-pointer">
                    <div>
                      <p className="text-xs font-semibold">Katılma / Ayrılma Sistem Bildirimleri</p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">Üye giriş çıkışlarında bot olay bildirimlerini kaydeder.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.notifyOnJoinLeave}
                      onChange={(e) => setConfig({ ...config, notifyOnJoinLeave: e.target.checked })}
                      className="w-4 h-4 accent-[#7C3AED]"
                    />
                  </label>
                </div>
              )}

              {section === 'logs' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold">Bot Etkinlik Kayıtları</h3>
                    <button
                      type="button"
                      disabled={logsLoading}
                      onClick={() => void loadLogs()}
                      className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-[#19192A] text-xs font-medium inline-flex items-center gap-1"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${logsLoading ? 'animate-spin' : ''}`} />
                      Yenile
                    </button>
                  </div>
                  {logs.length === 0 ? (
                    <p className="text-xs text-slate-400 py-8 text-center">Henüz bot etkinlik kaydı yok.</p>
                  ) : (
                    <div className="space-y-2">
                      {logs.map((log) => (
                        <div
                          key={log.id}
                          className="p-3 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#C084FC]">
                              {log.eventType} {log.commandName ? `· /${log.commandName}` : ''}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                log.status === 'failure'
                                  ? 'bg-[#EF4444]/15 text-[#EF4444]'
                                  : 'bg-emerald-500/15 text-emerald-400'
                              }`}
                            >
                              {log.status === 'failure' ? 'Engellendi / Hata' : 'Başarılı'}
                            </span>
                          </div>
                          <p className="text-slate-600 dark:text-[#CBD5E1]">{log.details}</p>
                          <p className="text-[10px] text-slate-400">
                            {log.actorName || 'Sistem'} · {new Date(log.createdAt).toLocaleString('tr-TR')}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {config && (
          <div className="px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10101A] flex items-center justify-between gap-3 shrink-0">
            <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] hidden sm:block">
              Tüm değişiklikler yalnızca &quot;{serverName}&quot; sunucusuna kaydedilir.
            </p>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-semibold"
              >
                Kapat
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Kaydediliyor...' : 'Ayarları Kaydet'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
