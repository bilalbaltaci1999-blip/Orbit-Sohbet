import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowUpCircle,
  Ban,
  Check,
  Coins,
  CreditCard,
  Crown,
  Flag,
  Gift,
  LayoutDashboard,
  LifeBuoy,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  Send,
  Server,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Target,
  Trash2,
  Trophy,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { apiFetch, ApiError, resolveMediaUrl } from '../client/api.ts';
import { useAuth } from '../client/AuthContext.tsx';
import { useToast } from '../client/ToastContext.tsx';
import { BADGE_CATALOG, CURATED_BADGE_KEYS, type ServerOfficialBadgeKey } from '../shared/badges.ts';
import type {
  AchievementItem,
  FounderEconomyOverview,
  FounderOverview,
  InviteCampaign,
  MarketCategoryKey,
  MarketProduct,
  PaymentEventItem,
  PlatformAnnouncement,
  PlatformReleaseHighlight,
  PlatformReleaseNote,
  PlatformStatus,
  QuestItem,
  SupportTicket,
} from '../shared/types.ts';
import { BadgeGlyph } from './BadgeStrip.tsx';
import { OrbitLogo } from './OrbitLogo.tsx';

type FounderTabId =
  | 'overview'
  | 'economy'
  | 'maintenance'
  | 'users'
  | 'servers'
  | 'reports'
  | 'support'
  | 'invites'
  | 'payments'
  | 'logs';

interface FounderUserRow {
  userId: string;
  email: string;
  emailVerified: boolean;
  isDisabled: boolean;
  isFounder: boolean;
  isBot: boolean;
  username: string;
  discriminator: string;
  displayName: string;
  avatarUrl: string | null;
  nitroTier: 'none' | 'nitro';
  nitroExpiresAt: string | null;
  xp: number;
  badges: string[];
  createdAt: string;
}

interface FounderServerRow {
  id: string;
  name: string;
  description: string;
  iconUrl: string | null;
  ownerId: string;
  ownerName: string;
  ownerUsername: string;
  isDiscoverable: boolean;
  officialBadgeKey: ServerOfficialBadgeKey;
  isSuspended: boolean;
  suspendedReason: string;
  memberCount: number;
  boostCount: number;
  createdAt: string;
}

interface FounderReportRow {
  id: string;
  reporterId: string;
  reporterName: string;
  targetType: string;
  targetId: string;
  serverId: string | null;
  serverName: string | null;
  reason: string;
  status: 'open' | 'reviewed' | 'resolved' | 'dismissed';
  createdAt: string;
}

function formatTrDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const normalized = iso.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function FounderPanel() {
  const navigate = useNavigate();
  const { profile: me } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<FounderTabId>('overview');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<FounderOverview | null>(null);

  // Settings & Announcements & Releases
  const [settingsForm, setSettingsForm] = useState<Partial<PlatformStatus>>({});
  const [savingSettings, setSavingSettings] = useState(false);
  const [announcements, setAnnouncements] = useState<PlatformAnnouncement[]>([]);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annSeverity, setAnnSeverity] = useState<PlatformAnnouncement['severity']>('info');
  const [releases, setReleases] = useState<PlatformReleaseNote[]>([]);
  const [releaseVersion, setReleaseVersion] = useState('');
  const [releaseTitle, setReleaseTitle] = useState('');
  const [releaseSummary, setReleaseSummary] = useState('');
  const [releaseBumpVersion, setReleaseBumpVersion] = useState(true);
  const [releaseHighlights, setReleaseHighlights] = useState<PlatformReleaseHighlight[]>([
    { category: 'feature', title: '', description: '' },
  ]);
  const [publishingRelease, setPublishingRelease] = useState(false);
  const [recoveringServerId, setRecoveringServerId] = useState<string | null>(null);
  const [recoveringAllServers, setRecoveringAllServers] = useState(false);

  // Users
  const [userQuery, setUserQuery] = useState('');
  const [users, setUsers] = useState<FounderUserRow[]>([]);

  // Servers
  const [serverQuery, setServerQuery] = useState('');
  const [servers, setServers] = useState<FounderServerRow[]>([]);

  // Reports
  const [reports, setReports] = useState<FounderReportRow[]>([]);

  // Support Inbox
  const [supportFilter, setSupportFilter] = useState('');
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [replyNextStatus, setReplyNextStatus] = useState<'in_review' | 'resolved' | 'closed'>('resolved');

  // Invites
  const [campaigns, setCampaigns] = useState<InviteCampaign[]>([]);
  const [topInviters, setTopInviters] = useState<
    Array<{ inviterId: string; displayName: string; username: string; verifiedCount: number; rejectedCount: number }>
  >([]);
  const [newCampName, setNewCampName] = useState('');
  const [newCampReq, setNewCampReq] = useState('3');
  const [newCampDays, setNewCampDays] = useState('7');

  // Payments
  const [paymentStatus, setPaymentStatus] = useState<{
    stripeConfigured: boolean;
    stripePriceConfigured: boolean;
    events: PaymentEventItem[];
  } | null>(null);

  // Economy, Tasks, Market & Achievements Studio
  const [economyOverview, setEconomyOverview] = useState<FounderEconomyOverview | null>(null);
  const [founderTasks, setFounderTasks] = useState<QuestItem[]>([]);
  const [founderProducts, setFounderProducts] = useState<MarketProduct[]>([]);
  const [founderAchievements, setFounderAchievements] = useState<AchievementItem[]>([]);
  const [grantUserId, setGrantUserId] = useState('');
  const [grantAmount, setGrantAmount] = useState('250');
  const [grantReason, setGrantReason] = useState('Kurucu Topluluk Ödülü');
  const [submittingGrant, setSubmittingGrant] = useState(false);

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskType, setNewTaskType] = useState('community');
  const [newTaskAction, setNewTaskAction] = useState('message');
  const [newTaskTargetCount, setNewTaskTargetCount] = useState('5');
  const [newTaskDifficulty, setNewTaskDifficulty] = useState<'easy' | 'medium' | 'hard' | 'epic'>('medium');
  const [newTaskXp, setNewTaskXp] = useState('80');
  const [newTaskOrbs, setNewTaskOrbs] = useState('120');
  const [newTaskRequiresStart, setNewTaskRequiresStart] = useState(true);
  const [creatingTask, setCreatingTask] = useState(false);

  const [newProdSlug, setNewProdSlug] = useState('');
  const [newProdTitle, setNewProdTitle] = useState('');
  const [newProdDesc, setNewProdDesc] = useState('');
  const [newProdCat, setNewProdCat] = useState<MarketCategoryKey>('title');
  const [newProdRarity, setNewProdRarity] = useState<'standard' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'cosmic'>('epic');
  const [newProdPrice, setNewProdPrice] = useState('350');
  const [newProdDiscount, setNewProdDiscount] = useState('0');
  const [newProdEquipSlot, setNewProdEquipSlot] = useState('title');
  const [newProdEquipValue, setNewProdEquipValue] = useState('Galaktik Öncü');
  const [newProdColor, setNewProdColor] = useState('#7C3AED');
  const [newProdLimited, setNewProdLimited] = useState(false);
  const [newProdStock, setNewProdStock] = useState('25');
  const [creatingProduct, setCreatingProduct] = useState(false);

  const [newAchKey, setNewAchKey] = useState('');
  const [newAchTitle, setNewAchTitle] = useState('');
  const [newAchDesc, setNewAchDesc] = useState('');
  const [newAchRarity, setNewAchRarity] = useState<'standard' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'cosmic'>('epic');
  const [newAchXp, setNewAchXp] = useState('150');
  const [newAchOrbs, setNewAchOrbs] = useState('100');
  const [creatingAch, setCreatingAch] = useState(false);
  const [grantAchUserId, setGrantAchUserId] = useState('');
  const [grantAchKey, setGrantAchKey] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, annRes, relRes] = await Promise.all([
        apiFetch<FounderOverview>('/founder/overview'),
        apiFetch<{ announcements: PlatformAnnouncement[] }>('/founder/announcements'),
        apiFetch<{ releases: PlatformReleaseNote[]; dbReleases: PlatformReleaseNote[] }>('/founder/releases'),
      ]);
      setOverview(ov);
      setSettingsForm(ov.settings);
      setAnnouncements(annRes.announcements || []);
      setReleases(relRes.releases || []);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Kurucu verileri alınamadı.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const loadUsers = useCallback(async (q = '') => {
    try {
      const res = await apiFetch<{ users: FounderUserRow[] }>(`/founder/users?q=${encodeURIComponent(q)}`);
      setUsers((res?.users || []).filter((u): u is FounderUserRow => Boolean(u && u.userId)));
    } catch {
      // ignore
    }
  }, []);

  const loadServers = useCallback(async (q = '') => {
    try {
      const res = await apiFetch<{ servers: FounderServerRow[] }>(`/founder/servers?q=${encodeURIComponent(q)}`);
      setServers((res?.servers || []).filter((s): s is FounderServerRow => Boolean(s && s.id)));
    } catch {
      // ignore
    }
  }, []);

  const loadReports = useCallback(async () => {
    try {
      const res = await apiFetch<{ reports: FounderReportRow[] }>('/founder/reports');
      setReports((res?.reports || []).filter((r): r is FounderReportRow => Boolean(r && r.id)));
    } catch {
      // ignore
    }
  }, []);

  const loadSupport = useCallback(async (status = '') => {
    try {
      const res = await apiFetch<{ tickets: SupportTicket[] }>(
        `/founder/support${status ? `?status=${encodeURIComponent(status)}` : ''}`
      );
      setTickets((res?.tickets || []).filter((t): t is SupportTicket => Boolean(t && t.id)));
    } catch {
      // ignore
    }
  }, []);

  const loadInvites = useCallback(async () => {
    try {
      const res = await apiFetch<{
        campaigns: InviteCampaign[];
        topInviters: Array<{
          inviterId: string;
          displayName: string;
          username: string;
          verifiedCount: number;
          rejectedCount: number;
        }>;
      }>('/founder/invites/stats');
      setCampaigns((res?.campaigns || []).filter((c): c is InviteCampaign => Boolean(c && c.id)));
      setTopInviters((res?.topInviters || []).filter((i) => Boolean(i && i.inviterId)));
    } catch {
      // ignore
    }
  }, []);

  const loadPayments = useCallback(async () => {
    try {
      const res = await apiFetch<{
        stripeConfigured: boolean;
        stripePriceConfigured: boolean;
        events: PaymentEventItem[];
      }>('/founder/payments');
      setPaymentStatus(res);
    } catch {
      // ignore
    }
  }, []);

  const loadEconomyData = useCallback(async () => {
    try {
      const [econRes, taskRes, prodRes, achRes] = await Promise.all([
        apiFetch<FounderEconomyOverview>('/founder/economy/overview'),
        apiFetch<{ tasks: QuestItem[] }>('/founder/tasks'),
        apiFetch<{ products: MarketProduct[] }>('/founder/market/products'),
        apiFetch<{ achievements: AchievementItem[] }>('/founder/achievements'),
      ]);
      setEconomyOverview(econRes);
      setFounderTasks(taskRes.tasks || []);
      setFounderProducts(prodRes.products || []);
      setFounderAchievements(achRes.achievements || []);
      if (users.length === 0) {
        const uRes = await apiFetch<{ users: FounderUserRow[] }>('/founder/users?q=');
        const cleaned = (uRes?.users || []).filter((u): u is FounderUserRow => Boolean(u && u.userId));
        setUsers(cleaned);
        if (cleaned[0] && !grantUserId) setGrantUserId(cleaned[0].userId);
        if (cleaned[0] && !grantAchUserId) setGrantAchUserId(cleaned[0].userId);
      }
      if ((achRes.achievements || []).length > 0 && !grantAchKey) {
        setGrantAchKey(achRes.achievements[0].key);
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ekonomi verileri alınamadı.', 'error');
    }
  }, [showToast, users.length, grantUserId, grantAchUserId, grantAchKey]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (tab === 'users') void loadUsers(userQuery);
    else if (tab === 'economy') void loadEconomyData();
    else if (tab === 'servers') void loadServers(serverQuery);
    else if (tab === 'reports') void loadReports();
    else if (tab === 'support') void loadSupport(supportFilter);
    else if (tab === 'invites') void loadInvites();
    else if (tab === 'payments') void loadPayments();
  }, [tab, loadUsers, loadEconomyData, loadServers, loadReports, loadSupport, loadInvites, loadPayments, userQuery, serverQuery, supportFilter]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await apiFetch<{ settings: PlatformStatus }>('/founder/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          maintenanceMode: Boolean(settingsForm.maintenanceMode),
          maintenanceMessage: settingsForm.maintenanceMessage,
          appVersion: settingsForm.appVersion,
          minSupportedVersion: settingsForm.minSupportedVersion,
          novaTrialEnabled: Boolean(settingsForm.novaTrialEnabled),
          novaTrialDays: Number(settingsForm.novaTrialDays) || 30,
          novaMonthlyPriceLabel: settingsForm.novaMonthlyPriceLabel,
          novaYearlyPriceLabel: settingsForm.novaYearlyPriceLabel,
          novaCheckoutNote: settingsForm.novaCheckoutNote,
        }),
      });
      setSettingsForm(res.settings);
      setOverview((prev) => (prev ? { ...prev, settings: res.settings } : prev));
      showToast('Platform ayarları güncellendi.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Platform ayarları kaydedilemedi.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) {
      showToast('Duyuru başlığı ve metni gereklidir.', 'error');
      return;
    }
    try {
      await apiFetch('/founder/announcements', {
        method: 'POST',
        body: JSON.stringify({ title: annTitle.trim(), body: annBody.trim(), severity: annSeverity, isActive: true }),
      });
      setAnnTitle('');
      setAnnBody('');
      await loadOverview();
      showToast('Platform duyurusu yayınlandı.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Duyuru oluşturulamadı.', 'error');
    }
  };

  const handlePublishRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedHighlights = releaseHighlights
      .map((h) => ({
        category: h.category,
        title: h.title.trim(),
        description: h.description.trim(),
      }))
      .filter((h) => h.title.length > 0);
    if (!releaseVersion.trim() || !releaseTitle.trim() || !releaseSummary.trim() || cleanedHighlights.length === 0) {
      showToast('Sürüm numarası, başlık, özet ve en az bir yenilik maddesi gereklidir.', 'error');
      return;
    }
    setPublishingRelease(true);
    try {
      await apiFetch('/founder/releases', {
        method: 'POST',
        body: JSON.stringify({
          version: releaseVersion.trim(),
          title: releaseTitle.trim(),
          summary: releaseSummary.trim(),
          highlights: cleanedHighlights,
          bumpAppVersion: releaseBumpVersion,
          isActive: true,
        }),
      });
      setReleaseVersion('');
      setReleaseTitle('');
      setReleaseSummary('');
      setReleaseHighlights([{ category: 'feature', title: '', description: '' }]);
      await loadOverview();
      showToast('Sürüm notları yayınlandı ve kullanıcılara güncelleme bildirimi gönderildi.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Sürüm notu yayınlanamadı.', 'error');
    } finally {
      setPublishingRelease(false);
    }
  };

  const handleGrantOrbs = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = grantUserId.trim();
    const delta = Number(grantAmount);
    if (!targetId || !Number.isInteger(delta) || delta === 0 || !grantReason.trim()) {
      showToast('Kullanıcı ID, sıfırdan farklı tam sayı ORBS ve açıklama girin.', 'error');
      return;
    }
    setSubmittingGrant(true);
    try {
      await apiFetch('/founder/economy/grant', {
        method: 'POST',
        body: JSON.stringify({ userId: targetId, amountDelta: delta, reason: grantReason.trim() }),
      });
      showToast(delta > 0 ? `+${delta} ORBS bakiyeye tanımlandı.` : `${delta} ORBS bakiyeden düşüldü.`, 'success');
      await loadEconomyData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'ORBS işlemi başarısız.', 'error');
    } finally {
      setSubmittingGrant(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newTaskTitle.trim().length < 3 || newTaskDesc.trim().length < 5) {
      showToast('Görev başlığı (3+) ve açıklaması (5+) gereklidir.', 'error');
      return;
    }
    setCreatingTask(true);
    try {
      await apiFetch('/founder/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: newTaskTitle.trim(),
          description: newTaskDesc.trim(),
          questType: newTaskType,
          targetAction: newTaskAction,
          targetCount: Math.max(1, Number(newTaskTargetCount) || 1),
          difficulty: newTaskDifficulty,
          rewardXp: Math.max(0, Number(newTaskXp) || 0),
          rewardOrbs: Math.max(0, Number(newTaskOrbs) || 0),
          requiresStart: newTaskRequiresStart,
          isActive: true,
        }),
      });
      setNewTaskTitle('');
      setNewTaskDesc('');
      showToast('Yeni görev eklendi.', 'success');
      await loadEconomyData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Görev eklenemedi.', 'error');
    } finally {
      setCreatingTask(false);
    }
  };

  const handleToggleTaskActive = async (task: QuestItem) => {
    try {
      await apiFetch(`/founder/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !task.isActive }),
      });
      await loadEconomyData();
      showToast('Görev durumu güncellendi.', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Görev güncellenemedi.', 'error');
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      await apiFetch(`/founder/tasks/${taskId}`, { method: 'DELETE' });
      await loadEconomyData();
      showToast('Görev silindi.', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Görev silinemedi.', 'error');
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[a-z0-9-]{3,60}$/.test(newProdSlug.trim()) || newProdTitle.trim().length < 2) {
      showToast('Geçerli slug (küçük harf, rakam, tire) ve ürün adı girin.', 'error');
      return;
    }
    setCreatingProduct(true);
    try {
      await apiFetch('/founder/market/products', {
        method: 'POST',
        body: JSON.stringify({
          slug: newProdSlug.trim(),
          title: newProdTitle.trim(),
          description: newProdDesc.trim() || `${newProdTitle.trim()} — özel ORBIT Market ürünü.`,
          category: newProdCat,
          rarity: newProdRarity,
          priceOrbs: Math.max(1, Number(newProdPrice) || 100),
          discountPercent: Math.min(90, Math.max(0, Number(newProdDiscount) || 0)),
          equipSlot: newProdEquipSlot.trim() || newProdCat,
          equipValue: newProdEquipValue.trim() || newProdSlug.trim(),
          previewColor: /^#[0-9a-fA-F]{6}$/.test(newProdColor) ? newProdColor : '#7C3AED',
          isFeatured: true,
          isNew: true,
          isLimited: newProdLimited,
          stockTotal: newProdLimited ? Math.max(1, Number(newProdStock) || 10) : null,
          isActive: true,
        }),
      });
      setNewProdSlug('');
      setNewProdTitle('');
      setNewProdDesc('');
      showToast('Market ürünü yayınlandı.', 'success');
      await loadEconomyData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ürün yayınlanamadı.', 'error');
    } finally {
      setCreatingProduct(false);
    }
  };

  const handleToggleProduct = async (p: MarketProduct, patch: Partial<{ isActive: boolean; isFeatured: boolean; discountPercent: number }>) => {
    try {
      await apiFetch(`/founder/market/products/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await loadEconomyData();
      showToast('Ürün güncellendi.', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ürün güncellenemedi.', 'error');
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    try {
      await apiFetch(`/founder/market/products/${productId}`, { method: 'DELETE' });
      await loadEconomyData();
      showToast('Market ürünü kaldırıldı.', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ürün kaldırılamadı.', 'error');
    }
  };

  const handleCreateAchievement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[a-z0-9_]{3,48}$/.test(newAchKey.trim()) || newAchTitle.trim().length < 2) {
      showToast('Anahtar (küçük harf/alt çizgi) ve başlık zorunludur.', 'error');
      return;
    }
    setCreatingAch(true);
    try {
      await apiFetch('/founder/achievements', {
        method: 'POST',
        body: JSON.stringify({
          key: newAchKey.trim(),
          title: newAchTitle.trim(),
          description: newAchDesc.trim() || `${newAchTitle.trim()} özel platform başarısı.`,
          category: 'community',
          rarity: newAchRarity,
          target: 1,
          xpReward: Math.max(0, Number(newAchXp) || 100),
          rewardOrbs: Math.max(0, Number(newAchOrbs) || 50),
          color: '#7C3AED',
        }),
      });
      setNewAchKey('');
      setNewAchTitle('');
      setNewAchDesc('');
      showToast('Özel başarı tanımlandı.', 'success');
      await loadEconomyData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Başarı oluşturulamadı.', 'error');
    } finally {
      setCreatingAch(false);
    }
  };

  const handleGrantAchievement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantAchUserId.trim() || !grantAchKey.trim()) {
      showToast('Kullanıcı ve başarı seçin.', 'error');
      return;
    }
    try {
      await apiFetch('/founder/achievements/grant', {
        method: 'POST',
        body: JSON.stringify({ userId: grantAchUserId.trim(), achievementKey: grantAchKey.trim() }),
      });
      showToast('Başarı kullanıcıya tanımlandı.', 'success');
      await loadEconomyData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Başarı tanımlanamadı.', 'error');
    }
  };

  const navItems: Array<{ id: FounderTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Genel Bakış', icon: LayoutDashboard },
    { id: 'economy', label: 'Ekonomi & Market', icon: Coins },
    { id: 'maintenance', label: 'Bakım & Duyuru', icon: Wrench },
    { id: 'users', label: 'Kullanıcılar', icon: Users },
    { id: 'servers', label: 'Sunucular', icon: Server },
    { id: 'reports', label: 'Şikâyetler', icon: Flag },
    { id: 'support', label: 'Destek Gelen Kutusu', icon: LifeBuoy },
    { id: 'invites', label: 'Davet & Kampanyalar', icon: Gift },
    { id: 'payments', label: 'Nova & Ödemeler', icon: CreditCard },
    { id: 'logs', label: 'Hata & Denetim Kaydı', icon: Activity },
  ];

  return (
    <div className="min-h-dvh bg-[#0B0B12] text-[#F8FAFC] flex flex-col">
      {/* Top Bar */}
      <header className="h-14 px-4 border-b border-[#29293D] bg-[#10111B] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/channels/@me')}
            className="h-9 px-3 rounded-xl border border-[#29293D] hover:bg-[#19192A] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            ORBIT&apos;e Dön
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <OrbitLogo size={32} />
            <div className="min-w-0">
              <p className="text-sm font-bold font-display flex items-center gap-1.5 truncate">
                <span>Admin & Kurucu Paneli</span>
                <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              </p>
              <p className="text-[11px] font-mono text-[#A1A1B5] truncate">{me?.email}</p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          className="h-9 px-3 rounded-xl border border-[#29293D] hover:bg-[#19192A] text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Yenile
        </button>
      </header>

      <div className="flex-1 flex flex-col md:flex-row min-h-0">
        {/* Sidebar / Mobile Scroll Tabs */}
        <nav className="md:w-60 shrink-0 border-b md:border-b-0 md:border-r border-[#29293D] bg-[#10111B] p-2.5 flex md:flex-col gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors ${
                  active ? 'bg-[#7C3AED] text-white' : 'text-[#A1A1B5] hover:text-white hover:bg-[#19192A]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {tab === 'overview' && overview && (
            <div className="space-y-6 max-w-5xl">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {[
                  { label: 'Toplam Kullanıcı', val: overview.totalUsers, accent: 'text-white' },
                  { label: 'Aktif Oturumlar', val: overview.activeSessions, accent: 'text-emerald-400' },
                  { label: 'Aktif Orbit Nova', val: overview.activeNovaUsers, accent: 'text-[#C084FC]' },
                  { label: 'Toplam Sunucu', val: overview.totalServers, accent: 'text-sky-400' },
                  { label: 'Açık Destek Talebi', val: overview.openTickets, accent: 'text-cyan-400' },
                  { label: 'Açık Şikâyetler', val: overview.openReports, accent: 'text-amber-400' },
                  { label: 'Doğrulanmış Davet', val: overview.verifiedReferrals, accent: 'text-emerald-400' },
                  { label: 'Son 24s Hata', val: overview.recentErrorsCount, accent: 'text-rose-400' },
                ].map((card) => (
                  <div key={card.label} className="p-4 rounded-2xl border border-[#29293D] bg-[#151522] space-y-1">
                    <p className="text-[11px] font-semibold text-[#A1A1B5]">{card.label}</p>
                    <p className={`text-2xl font-bold font-mono tabular-nums ${card.accent}`}>{card.val}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-[#29293D] bg-[#151522] p-4 flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <p className="text-xs font-bold text-[#A1A1B5] uppercase tracking-wider">Platform Durumu</p>
                  <p className="text-sm font-semibold mt-0.5">
                    {overview.settings.maintenanceMode
                      ? 'Bakım Modu AKTİF (Sadece Kurucu erişebilir)'
                      : `Sistem Çevrimiçi · Sürüm v${overview.settings.appVersion}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('maintenance')}
                  className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold"
                >
                  Bakım &amp; Sürüm Ayarları
                </button>
              </div>
            </div>
          )}

          {tab === 'maintenance' && (
            <div className="space-y-6 max-w-3xl">
              <form onSubmit={handleSaveSettings} className="rounded-2xl border border-[#29293D] bg-[#151522] p-5 space-y-4">
                <h2 className="text-sm font-bold font-display flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-[#A855F7]" />
                  Bakım Modu, Sürüm &amp; Orbit Nova Yapılandırması
                </h2>

                <label className="flex items-center justify-between p-3.5 rounded-xl border border-[#29293D] bg-[#10111B] cursor-pointer">
                  <div>
                    <p className="text-xs font-bold text-amber-400">Platform Bakım Modu</p>
                    <p className="text-[11px] text-[#A1A1B5]">
                      Etkinleştirildiğinde kurucu dışındaki kullanıcılar bakım ekranını görür ve yazma istekleri engellenir.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(settingsForm.maintenanceMode)}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, maintenanceMode: e.target.checked }))}
                  />
                </label>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#A1A1B5]">Bakım Bilgilendirme Mesajı</label>
                  <textarea
                    rows={2}
                    value={settingsForm.maintenanceMessage || ''}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, maintenanceMessage: e.target.value }))}
                    className="w-full p-3 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#A1A1B5]">Uygulama Sürümü</label>
                    <input
                      type="text"
                      value={settingsForm.appVersion || ''}
                      onChange={(e) => setSettingsForm((p) => ({ ...p, appVersion: e.target.value }))}
                      className="w-full h-9 px-3 rounded-xl bg-[#10111B] border border-[#29293D] text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#A1A1B5]">Minimum Desteklenen Sürüm</label>
                    <input
                      type="text"
                      value={settingsForm.minSupportedVersion || ''}
                      onChange={(e) => setSettingsForm((p) => ({ ...p, minSupportedVersion: e.target.value }))}
                      className="w-full h-9 px-3 rounded-xl bg-[#10111B] border border-[#29293D] text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-[#29293D] space-y-3">
                  <label className="flex items-center justify-between p-3 rounded-xl border border-[#29293D] bg-[#10111B] cursor-pointer">
                    <span className="text-xs font-semibold">İlk Ay Ücretsiz Nova Denemesi Açık</span>
                    <input
                      type="checkbox"
                      checked={settingsForm.novaTrialEnabled !== false}
                      onChange={(e) => setSettingsForm((p) => ({ ...p, novaTrialEnabled: e.target.checked }))}
                    />
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#A1A1B5]">Deneme Süresi (Gün)</label>
                      <input
                        type="number"
                        min={1}
                        max={90}
                        value={settingsForm.novaTrialDays ?? 30}
                        onChange={(e) => setSettingsForm((p) => ({ ...p, novaTrialDays: Number(e.target.value) }))}
                        className="w-full h-9 px-3 rounded-xl bg-[#10111B] border border-[#29293D] text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#A1A1B5]">Aylık Etiket</label>
                      <input
                        type="text"
                        value={settingsForm.novaMonthlyPriceLabel || ''}
                        onChange={(e) => setSettingsForm((p) => ({ ...p, novaMonthlyPriceLabel: e.target.value }))}
                        className="w-full h-9 px-3 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#A1A1B5]">Yıllık Etiket</label>
                      <input
                        type="text"
                        value={settingsForm.novaYearlyPriceLabel || ''}
                        onChange={(e) => setSettingsForm((p) => ({ ...p, novaYearlyPriceLabel: e.target.value }))}
                        className="w-full h-9 px-3 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="h-9 px-5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold"
                  >
                    {savingSettings ? 'Kaydediliyor...' : 'Ayarları Kaydet'}
                  </button>
                </div>
              </form>

              {/* Global Announcements */}
              <div className="rounded-2xl border border-[#29293D] bg-[#151522] p-5 space-y-4">
                <h3 className="text-sm font-bold font-display flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-cyan-400" />
                  Küresel Platform Duyuruları
                </h3>
                <form onSubmit={handleCreateAnnouncement} className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={annTitle}
                      onChange={(e) => setAnnTitle(e.target.value)}
                      placeholder="Duyuru başlığı"
                      className="sm:col-span-2 h-9 px-3 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                    />
                    <select
                      value={annSeverity}
                      onChange={(e) => setAnnSeverity(e.target.value as PlatformAnnouncement['severity'])}
                      className="h-9 px-3 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                    >
                      <option value="info">Bilgi</option>
                      <option value="success">Başarı / Yenilik</option>
                      <option value="warning">Uyarı</option>
                      <option value="critical">Kritik</option>
                    </select>
                  </div>
                  <textarea
                    rows={2}
                    value={annBody}
                    onChange={(e) => setAnnBody(e.target.value)}
                    placeholder="Tüm kullanıcılara üst şeritte görünecek duyuru metni..."
                    className="w-full p-3 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                  />
                  <button
                    type="submit"
                    className="h-9 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold"
                  >
                    Duyuruyu Yayınla
                  </button>
                </form>

                <div className="space-y-2">
                  {announcements.map((a) => (
                    <div
                      key={a.id}
                      className="p-3 rounded-xl border border-[#29293D] bg-[#10111B] flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold truncate">
                          {a.title} {!a.isActive && <span className="text-[#A1A1B5]">(Pasif)</span>}
                        </p>
                        <p className="text-[#A1A1B5] truncate">{a.body}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/founder/announcements/${a.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ isActive: !a.isActive }),
                            });
                            await loadOverview();
                          }}
                          className="h-8 px-2.5 rounded-lg border border-[#29293D] hover:bg-[#19192A]"
                        >
                          {a.isActive ? 'Pasifleştir' : 'Aktifleştir'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/founder/announcements/${a.id}`, { method: 'DELETE' });
                            await loadOverview();
                          }}
                          className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/15"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Publish App Update & Release Notes */}
              <div className="rounded-2xl border border-[#29293D] bg-[#151522] p-5 space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <h3 className="text-sm font-bold font-display flex items-center gap-2">
                    <ArrowUpCircle className="w-4 h-4 text-[#C084FC]" />
                    Sürüm &amp; Güncelleme Yayınla
                  </h3>
                  <span className="text-[11px] font-mono tabular-nums text-[#A1A1B5]">
                    Aktif Sürüm: v{overview?.settings.appVersion || '2.6.0'}
                  </span>
                </div>
                <p className="text-xs text-[#A1A1B5] leading-relaxed">
                  Buradan yeni bir güncelleme notu yayınladığınızda kullanıcıların ekranında yenilikler listelenir ve tek tıkla &quot;Şimdi Güncelle&quot; butonu görünür.
                </p>

                <form onSubmit={handlePublishRelease} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={releaseVersion}
                      onChange={(e) => setReleaseVersion(e.target.value)}
                      placeholder="Sürüm (ör. 2.6.1)"
                      className="h-9 px-3 rounded-xl bg-[#10111B] border border-[#29293D] text-xs font-mono"
                    />
                    <input
                      type="text"
                      value={releaseTitle}
                      onChange={(e) => setReleaseTitle(e.target.value)}
                      placeholder="Güncelleme başlığı (ör. Yeni Ses & Üye Yedeği)"
                      className="sm:col-span-2 h-9 px-3 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={releaseSummary}
                    onChange={(e) => setReleaseSummary(e.target.value)}
                    placeholder="Güncellemenin kısa özeti..."
                    className="w-full p-3 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                  />

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#A1A1B5]">Güncellenen Özellikler &amp; Yenilikler</span>
                      <button
                        type="button"
                        onClick={() =>
                          setReleaseHighlights((prev) =>
                            prev.length < 12 ? [...prev, { category: 'feature', title: '', description: '' }] : prev
                          )
                        }
                        className="h-7 px-2.5 rounded-lg border border-[#29293D] hover:bg-[#19192A] text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" />
                        Özellik Ekle
                      </button>
                    </div>
                    {releaseHighlights.map((hl, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl border border-[#29293D] bg-[#10111B] grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                      >
                        <select
                          value={hl.category}
                          onChange={(e) =>
                            setReleaseHighlights((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, category: e.target.value as PlatformReleaseHighlight['category'] }
                                  : item
                              )
                            )
                          }
                          className="sm:col-span-3 h-8 px-2 rounded-lg bg-[#151522] border border-[#29293D] text-xs"
                        >
                          <option value="feature">Yeni Özellik</option>
                          <option value="improvement">İyileştirme</option>
                          <option value="fix">Düzeltme</option>
                          <option value="security">Güvenlik &amp; Yedek</option>
                          <option value="nova">Orbit Nova</option>
                        </select>
                        <input
                          type="text"
                          value={hl.title}
                          onChange={(e) =>
                            setReleaseHighlights((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item))
                            )
                          }
                          placeholder="Özellik başlığı"
                          className="sm:col-span-4 h-8 px-2.5 rounded-lg bg-[#151522] border border-[#29293D] text-xs"
                        />
                        <input
                          type="text"
                          value={hl.description}
                          onChange={(e) =>
                            setReleaseHighlights((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, description: e.target.value } : item))
                            )
                          }
                          placeholder="Kısa açıklama"
                          className="sm:col-span-4 h-8 px-2.5 rounded-lg bg-[#151522] border border-[#29293D] text-xs"
                        />
                        <button
                          type="button"
                          disabled={releaseHighlights.length <= 1}
                          onClick={() =>
                            setReleaseHighlights((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="sm:col-span-1 h-8 rounded-lg text-rose-400 hover:bg-rose-500/15 disabled:opacity-30 inline-flex items-center justify-center"
                          title="Maddeyi sil"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={releaseBumpVersion}
                        onChange={(e) => setReleaseBumpVersion(e.target.checked)}
                      />
                      <span>Platform sürümünü otomatik bu numaraya yükselt</span>
                    </label>
                    <button
                      type="submit"
                      disabled={publishingRelease}
                      className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <ArrowUpCircle className="w-3.5 h-3.5" />
                      {publishingRelease ? 'Yayınlanıyor...' : 'Güncellemeyi Yayınla'}
                    </button>
                  </div>
                </form>

                {releases.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-[#29293D]">
                    <p className="text-[11px] font-semibold text-[#A1A1B5]">Yayınlanmış Sürümler</p>
                    {releases.map((rel) => (
                      <div
                        key={rel.id}
                        className="p-3 rounded-xl border border-[#29293D] bg-[#10111B] flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0 space-y-1">
                          <p className="font-bold">
                            <span className="font-mono text-[#C084FC] mr-1.5">v{rel.version}</span>
                            {rel.title}
                            {rel.isBuiltin && (
                              <span className="ml-2 text-[10px] font-normal text-[#A1A1B5]">(Yerleşik)</span>
                            )}
                          </p>
                          <p className="text-[#A1A1B5]">{rel.summary}</p>
                        </div>
                        {!rel.isBuiltin && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/founder/releases/${rel.id}`, { method: 'DELETE' });
                              await loadOverview();
                              showToast('Sürüm kaydı kaldırıldı.', 'info');
                            }}
                            className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/15 shrink-0"
                            title="Sürümü kaldır"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'users' && (
            <div className="space-y-4 max-w-5xl">
              <div className="flex items-center gap-2">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-[#A1A1B5] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={userQuery}
                    onChange={(e) => setUserQuery(e.target.value)}
                    placeholder="E-posta, kullanıcı adı veya ID ile ara..."
                    className="w-full h-9 pl-9 pr-3 rounded-xl bg-[#151522] border border-[#29293D] text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2">
                {users.map((u) => {
                  const userBadges = new Set(u.badges || []);
                  return (
                    <div
                      key={u.userId}
                      className="p-3.5 rounded-2xl border border-[#29293D] bg-[#151522] space-y-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-bold flex items-center gap-1.5">
                            <span>{u.displayName}</span>
                            <span className="font-mono text-[#A1A1B5]">
                              @{u.username}#{u.discriminator}
                            </span>
                            {u.isFounder && <Crown className="w-3.5 h-3.5 text-amber-400" />}
                            {u.nitroTier === 'nitro' && (
                              <span className="px-1.5 py-0.5 rounded bg-[#7C3AED]/20 text-[#C084FC] text-[10px] font-bold">
                                NOVA
                              </span>
                            )}
                            {u.isDisabled && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 text-[10px] font-bold">
                                ASKIDA
                              </span>
                            )}
                          </p>
                          <p className="font-mono text-[11px] text-[#A1A1B5]">{u.email}</p>
                        </div>

                        {!u.isFounder && (
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await apiFetch(`/founder/users/${u.userId}/nova`, {
                                    method: 'POST',
                                    body: JSON.stringify({
                                      action: u.nitroTier === 'nitro' ? 'revoke' : 'grant',
                                      days: 30,
                                    }),
                                  });
                                  await loadUsers(userQuery);
                                  showToast('Kullanıcı Nova durumu güncellendi.', 'success');
                                } catch (err) {
                                  showToast(err instanceof ApiError ? err.message : 'İşlem başarısız.', 'error');
                                }
                              }}
                              className="h-8 px-3 rounded-lg border border-[#7C3AED]/40 text-[#C084FC] hover:bg-[#7C3AED]/15 inline-flex items-center gap-1"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              {u.nitroTier === 'nitro' ? 'Nova Kaldır' : '30 Gün Nova Ver'}
                            </button>

                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await apiFetch(
                                    `/founder/users/${u.userId}/${u.isDisabled ? 'enable' : 'disable'}`,
                                    { method: 'POST' }
                                  );
                                  await loadUsers(userQuery);
                                  showToast(u.isDisabled ? 'Hesap yeniden açıldı.' : 'Hesap askıya alındı.', 'info');
                                } catch (err) {
                                  showToast(err instanceof ApiError ? err.message : 'İşlem başarısız.', 'error');
                                }
                              }}
                              className={`h-8 px-3 rounded-lg border inline-flex items-center gap-1 ${
                                u.isDisabled
                                  ? 'border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/15'
                                  : 'border-rose-500/40 text-rose-400 hover:bg-rose-500/15'
                              }`}
                            >
                              <Ban className="w-3.5 h-3.5" />
                              {u.isDisabled ? 'Aktifleştir' : 'Askıya Al'}
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="pt-2 border-t border-[#29293D]/80 flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1B5] mr-1">
                          Rozetler:
                        </span>
                        {CURATED_BADGE_KEYS.filter((k) => k !== 'platform_founder').map((badgeKey) => {
                          const meta = BADGE_CATALOG[badgeKey];
                          const owned = userBadges.has(badgeKey);
                          return (
                            <button
                              key={badgeKey}
                              type="button"
                              onClick={async () => {
                                try {
                                  await apiFetch(`/founder/users/${u.userId}/badges`, {
                                    method: 'POST',
                                    body: JSON.stringify({
                                      badgeKey,
                                      action: owned ? 'revoke' : 'grant',
                                    }),
                                  });
                                  await loadUsers(userQuery);
                                  showToast(
                                    owned ? `${meta.label} kaldırıldı.` : `${meta.label} tanımlandı.`,
                                    owned ? 'info' : 'success'
                                  );
                                } catch (err) {
                                  showToast(err instanceof ApiError ? err.message : 'Rozet güncellenemedi.', 'error');
                                }
                              }}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-medium transition-colors ${
                                owned
                                  ? 'bg-[#7C3AED]/15 border-[#A855F7]/50 text-[#F8FAFC] hover:bg-rose-500/15 hover:border-rose-500/40'
                                  : 'bg-[#10111B] border-[#29293D] text-[#A1A1B5] hover:border-[#A855F7]/50 hover:text-white'
                              }`}
                            >
                              <BadgeGlyph badgeKey={badgeKey} color={meta.color} sizePx={12} />
                              <span>{meta.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'servers' && (
            <div className="space-y-4 max-w-5xl">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative max-w-md flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-[#A1A1B5] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={serverQuery}
                    onChange={(e) => setServerQuery(e.target.value)}
                    placeholder="Sunucu adı veya ID ile ara..."
                    className="w-full h-9 pl-9 pr-3 rounded-xl bg-[#151522] border border-[#29293D] text-xs"
                  />
                </div>

                <button
                  type="button"
                  disabled={recoveringAllServers}
                  onClick={async () => {
                    setRecoveringAllServers(true);
                    try {
                      const res = await apiFetch<{
                        ok: boolean;
                        recoveredCount: number;
                        serversChecked: number;
                      }>('/founder/recover-all', {
                        method: 'POST',
                        body: JSON.stringify({}),
                      });
                      await loadServers(serverQuery);
                      showToast(
                        res.recoveredCount > 0
                          ? `${res.serversChecked} sunucu tarandı, ${res.recoveredCount} eksik üye geri getirildi.`
                          : `${res.serversChecked} sunucu tarandı: tüm sunucu üyeleri zaten kayıtlı.`,
                        'success'
                      );
                    } catch (err) {
                      showToast(err instanceof ApiError ? err.message : 'Toplu üye kurtarma tamamlanamadı.', 'error');
                    } finally {
                      setRecoveringAllServers(false);
                    }
                  }}
                  className="h-9 px-3.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  <UserCheck className="w-4 h-4" />
                  {recoveringAllServers ? 'Tüm Üyeler Kurtarılıyor...' : 'Tüm Sunucu Üyelerini Kurtar'}
                </button>
              </div>

              <div className="space-y-2">
                {servers.map((s) => (
                  <div
                    key={s.id}
                    className="p-3.5 rounded-2xl border border-[#29293D] bg-[#151522] flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-bold flex items-center gap-2">
                        <span>{s.name}</span>
                        <span className="font-mono text-[10px] text-[#A1A1B5]">
                          {s.memberCount} üye · {s.boostCount} koruyucu
                        </span>
                        {s.isSuspended && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 text-[10px] font-bold">
                            ASKIDA
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-[#A1A1B5]">
                        Sahip: {s.ownerName} (@{s.ownerUsername}) · ID: <span className="font-mono">{s.id}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        disabled={recoveringServerId === s.id}
                        onClick={async () => {
                          setRecoveringServerId(s.id);
                          try {
                            const res = await apiFetch<{
                              ok: boolean;
                              recoveredCount: number;
                              totalMembers: number;
                            }>(`/founder/servers/${s.id}/recover-members`, {
                              method: 'POST',
                              body: JSON.stringify({}),
                            });
                            await loadServers(serverQuery);
                            showToast(
                              res.recoveredCount > 0
                                ? `${s.name}: ${res.recoveredCount} üye geri getirildi (Toplam ${res.totalMembers} üye).`
                                : `${s.name}: Tüm mevcut üyeler zaten bağlı (Toplam ${res.totalMembers} üye).`,
                              'success'
                            );
                          } catch (err) {
                            showToast(err instanceof ApiError ? err.message : 'Üyeler kurtarılamadı.', 'error');
                          } finally {
                            setRecoveringServerId(null);
                          }
                        }}
                        className="h-8 px-3 rounded-lg border border-[#7C3AED]/40 text-[#C084FC] hover:bg-[#7C3AED]/15 inline-flex items-center gap-1.5 disabled:opacity-60"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        {recoveringServerId === s.id ? 'Kurtarılıyor...' : 'Üyeleri Kurtar'}
                      </button>

                      <select
                        value={s.officialBadgeKey}
                        onChange={async (e) => {
                          await apiFetch(`/founder/servers/${s.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ officialBadgeKey: e.target.value }),
                          });
                          await loadServers(serverQuery);
                          showToast('Sunucu statüsü güncellendi.', 'success');
                        }}
                        className="h-8 px-2.5 rounded-lg bg-[#10111B] border border-[#29293D] text-xs"
                      >
                        <option value="none">Standart Sunucu</option>
                        <option value="orbit_partner">Orbit Partneri</option>
                        <option value="orbit_official">Orbit Resmî</option>
                      </select>

                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/founder/servers/${s.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({
                              isSuspended: !s.isSuspended,
                              suspendedReason: !s.isSuspended ? 'Kurucu incelemesi nedeniyle askıya alındı' : '',
                            }),
                          });
                          await loadServers(serverQuery);
                          showToast(s.isSuspended ? 'Sunucu askısı kaldırıldı.' : 'Sunucu askıya alındı.', 'info');
                        }}
                        className={`h-8 px-3 rounded-lg border ${
                          s.isSuspended
                            ? 'border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/15'
                            : 'border-rose-500/40 text-rose-400 hover:bg-rose-500/15'
                        }`}
                      >
                        {s.isSuspended ? 'Askıyı Kaldır' : 'Askıya Al'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'reports' && (
            <div className="space-y-3 max-w-4xl">
              {reports.length === 0 ? (
                <p className="text-xs text-[#A1A1B5]">Bekleyen şikâyet kaydı yok.</p>
              ) : (
                reports.map((r) => (
                  <div
                    key={r.id}
                    className="p-4 rounded-2xl border border-[#29293D] bg-[#151522] flex flex-wrap items-start justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <p className="font-bold">
                        {r.targetType} · <span className="font-mono text-[#C084FC]">{r.targetId}</span>
                      </p>
                      <p className="text-[#CBD5E1]">{r.reason}</p>
                      <p className="text-[11px] text-[#A1A1B5]">
                        Bildiren: {r.reporterName} {r.serverName ? `· Sunucu: ${r.serverName}` : ''} ·{' '}
                        {formatTrDate(r.createdAt)}
                      </p>
                    </div>
                    <select
                      value={r.status}
                      onChange={async (e) => {
                        await apiFetch(`/founder/reports/${r.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: e.target.value }),
                        });
                        await loadReports();
                        showToast('Şikâyet durumu güncellendi.', 'success');
                      }}
                      className="h-8 px-2.5 rounded-lg bg-[#10111B] border border-[#29293D] text-xs"
                    >
                      <option value="open">Açık</option>
                      <option value="reviewed">İncelendi</option>
                      <option value="resolved">Çözüldü</option>
                      <option value="dismissed">Reddedildi</option>
                    </select>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'support' && (
            <div className="space-y-4 max-w-5xl">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-sm font-bold font-display">Destek Talepleri Gelen Kutusu</h2>
                <select
                  value={supportFilter}
                  onChange={(e) => setSupportFilter(e.target.value)}
                  className="h-8 px-3 rounded-lg bg-[#151522] border border-[#29293D] text-xs"
                >
                  <option value="">Tümü</option>
                  <option value="open">Açık</option>
                  <option value="in_review">İnceleniyor</option>
                  <option value="resolved">Çözüldü</option>
                  <option value="closed">Kapalı</option>
                </select>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-2">
                  {(tickets || []).filter((t): t is SupportTicket => Boolean(t && t.id)).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={async () => {
                        const res = await apiFetch<{ ticket: SupportTicket }>(`/support/tickets/${t.id}`);
                        if (res?.ticket?.id) setSelectedTicket(res.ticket);
                      }}
                      className={`w-full p-3 rounded-xl border text-left transition-colors text-xs ${
                        selectedTicket?.id === t.id
                          ? 'border-[#A855F7] bg-[#7C3AED]/15'
                          : 'border-[#29293D] bg-[#151522] hover:bg-[#19192A]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-[#C084FC]">{t.ticketCode}</span>
                        <span className="text-[10px] font-semibold uppercase text-[#A1A1B5]">{t.status}</span>
                      </div>
                      <p className="font-semibold mt-1 truncate">{t.subject}</p>
                      <p className="text-[11px] text-[#A1A1B5] truncate">
                        {t.authorName} ({t.authorEmail}) · {formatTrDate(t.updatedAt)}
                      </p>
                    </button>
                  ))}
                  {tickets.length === 0 && (
                    <p className="text-xs text-[#A1A1B5]">Gösterilecek destek talebi bulunamadı.</p>
                  )}
                </div>

                {selectedTicket && (
                  <div className="rounded-2xl border border-[#29293D] bg-[#151522] p-4 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono font-bold text-[#C084FC]">{selectedTicket.ticketCode}</p>
                        <h3 className="text-sm font-bold">{selectedTicket.subject}</h3>
                        <p className="text-[11px] text-[#A1A1B5]">
                          Sürüm: {selectedTicket.appVersion} · Kategori: {selectedTicket.category}
                        </p>
                      </div>
                      <select
                        value={selectedTicket.status}
                        onChange={async (e) => {
                          await apiFetch(`/founder/support/${selectedTicket.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ status: e.target.value }),
                          });
                          const detail = await apiFetch<{ ticket: SupportTicket }>(`/support/tickets/${selectedTicket.id}`);
                          setSelectedTicket(detail.ticket);
                          await loadSupport(supportFilter);
                        }}
                        className="h-8 px-2.5 rounded-lg bg-[#10111B] border border-[#29293D] text-xs"
                      >
                        <option value="open">Açık</option>
                        <option value="in_review">İnceleniyor</option>
                        <option value="resolved">Çözüldü</option>
                        <option value="closed">Kapalı</option>
                      </select>
                    </div>

                    <p className="whitespace-pre-wrap p-3 rounded-xl bg-[#10111B] border border-[#29293D]">
                      {selectedTicket.description}
                    </p>

                    {selectedTicket.attachmentUrl && (
                      <img
                        src={resolveMediaUrl(selectedTicket.attachmentUrl)}
                        alt="Kullanıcı eki"
                        className="max-h-48 rounded-lg border border-[#29293D] object-contain"
                      />
                    )}

                    {(selectedTicket.replies || []).filter((rep) => Boolean(rep && rep.id)).map((rep) => (
                      <div
                        key={rep.id}
                        className={`p-2.5 rounded-xl border ${
                          rep.isStaff ? 'border-[#7C3AED]/40 bg-[#7C3AED]/10' : 'border-[#29293D] bg-[#10111B]'
                        }`}
                      >
                        <p className="font-bold text-[11px] mb-0.5">
                          {rep.authorName} · {formatTrDate(rep.createdAt)}
                        </p>
                        <p className="whitespace-pre-wrap">{rep.body}</p>
                      </div>
                    ))}

                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!replyBody.trim()) return;
                        await apiFetch(`/founder/support/${selectedTicket.id}/reply`, {
                          method: 'POST',
                          body: JSON.stringify({ body: replyBody.trim(), status: replyNextStatus }),
                        });
                        setReplyBody('');
                        const detail = await apiFetch<{ ticket: SupportTicket }>(`/support/tickets/${selectedTicket.id}`);
                        setSelectedTicket(detail.ticket);
                        await loadSupport(supportFilter);
                        showToast('Destek yanıtı gönderildi.', 'success');
                      }}
                      className="space-y-2 pt-2 border-t border-[#29293D]"
                    >
                      <textarea
                        rows={2}
                        value={replyBody}
                        onChange={(e) => setReplyBody(e.target.value)}
                        placeholder="Kullanıcıya resmi destek yanıtı yazın..."
                        className="w-full p-2.5 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <select
                          value={replyNextStatus}
                          onChange={(e) => setReplyNextStatus(e.target.value as 'in_review' | 'resolved' | 'closed')}
                          className="h-8 px-2.5 rounded-lg bg-[#10111B] border border-[#29293D] text-xs"
                        >
                          <option value="in_review">Durum: İnceleniyor</option>
                          <option value="resolved">Durum: Çözüldü</option>
                          <option value="closed">Durum: Kapalı</option>
                        </select>
                        <button
                          type="submit"
                          className="h-8 px-4 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold inline-flex items-center gap-1.5"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Yanıtla
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'invites' && (
            <div className="space-y-6 max-w-4xl">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newCampName.trim()) return;
                  await apiFetch('/founder/invites/campaigns', {
                    method: 'POST',
                    body: JSON.stringify({
                      name: newCampName.trim(),
                      description: `${newCampReq} doğrulanmış davet ile ${newCampDays} gün Orbit Nova.`,
                      requiredInvites: Number(newCampReq) || 3,
                      rewardType: 'nova_trial',
                      rewardValue: `nova_${newCampDays}d`,
                      trialDays: Number(newCampDays) || 7,
                      isActive: true,
                    }),
                  });
                  setNewCampName('');
                  await loadInvites();
                  showToast('Yeni davet kampanyası oluşturuldu.', 'success');
                }}
                className="rounded-2xl border border-[#29293D] bg-[#151522] p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs"
              >
                <input
                  type="text"
                  value={newCampName}
                  onChange={(e) => setNewCampName(e.target.value)}
                  placeholder="Yeni kampanya adı"
                  className="sm:col-span-2 h-9 px-3 rounded-xl bg-[#10111B] border border-[#29293D]"
                />
                <input
                  type="number"
                  min={1}
                  value={newCampReq}
                  onChange={(e) => setNewCampReq(e.target.value)}
                  placeholder="Gerekli davet"
                  className="h-9 px-3 rounded-xl bg-[#10111B] border border-[#29293D]"
                />
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    value={newCampDays}
                    onChange={(e) => setNewCampDays(e.target.value)}
                    placeholder="Nova gün"
                    className="w-20 h-9 px-2.5 rounded-xl bg-[#10111B] border border-[#29293D]"
                  />
                  <button
                    type="submit"
                    className="flex-1 h-9 px-3 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold"
                  >
                    Ekle
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                {campaigns.map((c) => (
                  <div
                    key={c.id}
                    className="p-3.5 rounded-xl border border-[#29293D] bg-[#151522] flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <p className="font-bold">
                        {c.name} ({c.requiredInvites} davet)
                      </p>
                      <p className="text-[#A1A1B5]">{c.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/founder/invites/campaigns/${c.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ isActive: !c.isActive }),
                        });
                        await loadInvites();
                      }}
                      className={`h-8 px-3 rounded-lg border ${
                        c.isActive
                          ? 'border-emerald-500/40 text-emerald-400'
                          : 'border-[#29293D] text-[#A1A1B5]'
                      }`}
                    >
                      {c.isActive ? 'Aktif' : 'Pasif'}
                    </button>
                  </div>
                ))}
              </div>

              {topInviters.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#A1A1B5]">En Çok Davet Edenler</h3>
                  {topInviters.map((inv) => (
                    <div
                      key={inv.inviterId}
                      className="p-3 rounded-xl border border-[#29293D] bg-[#151522] flex items-center justify-between text-xs"
                    >
                      <span>
                        {inv.displayName} (@{inv.username})
                      </span>
                      <span className="font-mono text-emerald-400">
                        {inv.verifiedCount} doğrulandı · {inv.rejectedCount} reddedildi
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'economy' && (
            <div className="space-y-6 max-w-6xl text-xs">
              {/* KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {[
                  { label: 'Dolaşımdaki ORBS', val: economyOverview?.totalCirculatingOrbs ?? 0, accent: 'text-amber-400' },
                  { label: 'Toplam Basılan', val: economyOverview?.totalLifetimeMinted ?? 0, accent: 'text-emerald-400' },
                  { label: 'Toplam Harcanan', val: economyOverview?.totalLifetimeSpent ?? 0, accent: 'text-sky-400' },
                  { label: 'Market Satın Alımı', val: economyOverview?.totalPurchases ?? 0, accent: 'text-[#C084FC]' },
                  { label: 'İşaretli İşlemler', val: economyOverview?.flaggedTransactionsCount ?? 0, accent: 'text-rose-400' },
                ].map((kpi) => (
                  <div key={kpi.label} className="p-4 rounded-2xl border border-[#29293D] bg-[#151522] space-y-1">
                    <p className="text-[11px] font-semibold text-[#A1A1B5]">{kpi.label}</p>
                    <p className={`text-xl font-bold font-mono tabular-nums ${kpi.accent}`}>
                      {kpi.val.toLocaleString('tr-TR')}
                    </p>
                  </div>
                ))}
              </div>

              {/* ORBS Grant / Audit Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <form
                  onSubmit={handleGrantOrbs}
                  className="lg:col-span-5 rounded-2xl border border-[#29293D] bg-[#151522] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-sm flex items-center gap-2">
                      <Coins className="w-4 h-4 text-amber-400" />
                      ORBS Bakiye Tanımla / Düş
                    </h3>
                    <span className="text-[10px] font-mono text-[#A1A1B5]">Atomik Defter</span>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] text-[#A1A1B5] font-medium block">Hedef Kullanıcı</label>
                    <div className="flex gap-2">
                      <select
                        value={grantUserId}
                        onChange={(e) => setGrantUserId(e.target.value)}
                        className="flex-1 h-9 px-2.5 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                      >
                        <option value="">Kullanıcı seçin veya aşağıya ID yazın</option>
                        {users.map((u) => (
                          <option key={u.userId} value={u.userId}>
                            {u.displayName} (@{u.username})
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      value={grantUserId}
                      onChange={(e) => setGrantUserId(e.target.value)}
                      placeholder="userId (veya listeden seçin)"
                      className="w-full h-9 px-3 rounded-xl bg-[#10111B] border border-[#29293D] font-mono text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-[#A1A1B5] block mb-1">Miktar (+ ekle / - düş)</label>
                      <input
                        type="number"
                        value={grantAmount}
                        onChange={(e) => setGrantAmount(e.target.value)}
                        className="w-full h-9 px-3 rounded-xl bg-[#10111B] border border-[#29293D] font-mono tabular-nums text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-[#A1A1B5] block mb-1">Açıklama</label>
                      <input
                        type="text"
                        value={grantReason}
                        onChange={(e) => setGrantReason(e.target.value)}
                        placeholder="Etkinlik ödülü"
                        className="w-full h-9 px-3 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={submittingGrant}
                    className="w-full h-9 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {submittingGrant ? 'İşleniyor...' : 'ORBS İşlemini Uygula'}
                  </button>
                </form>

                <div className="lg:col-span-7 rounded-2xl border border-[#29293D] bg-[#151522] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-sm flex items-center gap-2">
                      <Activity className="w-4 h-4 text-sky-400" />
                      Son Ekonomi Hareketleri & Şüpheli Kayıtlar
                    </h3>
                    <span className="text-[11px] font-mono text-[#A1A1B5] tabular-nums">
                      {(economyOverview?.recentTransactions || []).length} kayıt
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                    {(economyOverview?.recentTransactions || []).map((tx) => (
                      <div
                        key={tx.id}
                        className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                          tx.isFlagged ? 'bg-rose-500/10 border-rose-500/35' : 'bg-[#10111B] border-[#29293D]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-semibold truncate">
                            {tx.displayName || tx.username || tx.userId} ·{' '}
                            <span className="text-[#A1A1B5] font-normal">{tx.description}</span>
                          </p>
                          <p className="text-[10px] font-mono text-[#A1A1B5]">
                            {tx.txType} · Sonrası: {tx.balanceAfter} ORBS · {formatTrDate(tx.createdAt)}
                          </p>
                        </div>
                        <span
                          className={`font-mono font-bold tabular-nums shrink-0 ${
                            tx.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                        </span>
                      </div>
                    ))}
                    {(!economyOverview || economyOverview.recentTransactions.length === 0) && (
                      <p className="text-[#A1A1B5] py-4 text-center">Henüz ORBS işlem kaydı yok.</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Tasks Studio */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <form
                  onSubmit={handleCreateTask}
                  className="lg:col-span-5 rounded-2xl border border-[#29293D] bg-[#151522] p-4 space-y-2.5"
                >
                  <h3 className="font-bold text-sm flex items-center gap-2">
                    <Target className="w-4 h-4 text-emerald-400" />
                    Yeni Görev Oluştur
                  </h3>
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="Görev başlığı (örn. Galaktik Sohbet Maratonu)"
                    className="w-full h-9 px-3 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                  />
                  <textarea
                    rows={2}
                    value={newTaskDesc}
                    onChange={(e) => setNewTaskDesc(e.target.value)}
                    placeholder="Görev açıklaması..."
                    className="w-full p-2.5 rounded-xl bg-[#10111B] border border-[#29293D] text-xs resize-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newTaskType}
                      onChange={(e) => setNewTaskType(e.target.value)}
                      className="h-9 px-2.5 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                    >
                      {['daily', 'weekly', 'monthly', 'event', 'starter', 'social', 'community', 'achievement', 'challenge', 'secret'].map((k) => (
                        <option key={k} value={k}>
                          Kategori: {k}
                        </option>
                      ))}
                    </select>
                    <select
                      value={newTaskAction}
                      onChange={(e) => setNewTaskAction(e.target.value)}
                      className="h-9 px-2.5 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                    >
                      {['message', 'reaction', 'voice', 'friend', 'event_rsvp', 'login', 'profile_complete', 'first_post', 'join_server', 'invite', 'market_purchase'].map((a) => (
                        <option key={a} value={a}>
                          Tetik: {a}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <div>
                      <label className="text-[10px] text-[#A1A1B5] block mb-0.5">Hedef</label>
                      <input
                        type="number"
                        min={1}
                        value={newTaskTargetCount}
                        onChange={(e) => setNewTaskTargetCount(e.target.value)}
                        className="w-full h-8 px-2 rounded-lg bg-[#10111B] border border-[#29293D] font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-[#A1A1B5] block mb-0.5">Zorluk</label>
                      <select
                        value={newTaskDifficulty}
                        onChange={(e) => setNewTaskDifficulty(e.target.value as 'easy' | 'medium' | 'hard' | 'epic')}
                        className="w-full h-8 px-1.5 rounded-lg bg-[#10111B] border border-[#29293D]"
                      >
                        <option value="easy">Kolay</option>
                        <option value="medium">Orta</option>
                        <option value="hard">Zor</option>
                        <option value="epic">Epik</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-[#A1A1B5] block mb-0.5">XP</label>
                      <input
                        type="number"
                        min={0}
                        value={newTaskXp}
                        onChange={(e) => setNewTaskXp(e.target.value)}
                        className="w-full h-8 px-2 rounded-lg bg-[#10111B] border border-[#29293D] font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-[#A1A1B5] block mb-0.5">ORBS</label>
                      <input
                        type="number"
                        min={0}
                        value={newTaskOrbs}
                        onChange={(e) => setNewTaskOrbs(e.target.value)}
                        className="w-full h-8 px-2 rounded-lg bg-[#10111B] border border-[#29293D] font-mono tabular-nums text-amber-300"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-[11px] text-[#CBD5E1] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newTaskRequiresStart}
                      onChange={(e) => setNewTaskRequiresStart(e.target.checked)}
                    />
                    Başlat butonu gerektir (&quot;Görevi Başlat&quot;)
                  </label>
                  <button
                    type="submit"
                    disabled={creatingTask}
                    className="w-full h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {creatingTask ? 'Ekleniyor...' : 'Görevi Yayınla'}
                  </button>
                </form>

                <div className="lg:col-span-7 rounded-2xl border border-[#29293D] bg-[#151522] p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-sm">Aktif & Tanımlı Görevler ({founderTasks.length})</h3>
                  </div>
                  <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                    {founderTasks.map((t) => (
                      <div
                        key={t.id}
                        className="p-2.5 rounded-xl bg-[#10111B] border border-[#29293D] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold truncate flex items-center gap-2">
                            <span>{t.title}</span>
                            <span className="text-[10px] font-mono text-[#A1A1B5]">
                              {t.questType} · {t.targetCount}x {t.targetAction}
                            </span>
                          </p>
                          <p className="text-[10px] font-mono text-[#A1A1B5] tabular-nums">
                            +{t.rewardOrbs ?? 0} ORBS · +{t.rewardXp} XP · {t.isActive ? 'Aktif' : 'Pasif'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleToggleTaskActive(t)}
                            className={`px-2 py-1 rounded-lg text-[11px] font-semibold ${
                              t.isActive
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-slate-700/40 text-slate-300'
                            }`}
                          >
                            {t.isActive ? 'Aktif' : 'Pasif'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteTask(t.id)}
                            aria-label="Görevi sil"
                            className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Market Studio */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <form
                  onSubmit={handleCreateProduct}
                  className="lg:col-span-5 rounded-2xl border border-[#29293D] bg-[#151522] p-4 space-y-2.5"
                >
                  <h3 className="font-bold text-sm flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4 text-[#C084FC]" />
                    ORBIT Market Ürünü Ekle
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newProdSlug}
                      onChange={(e) => setNewProdSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                      placeholder="urun-slug"
                      className="h-9 px-2.5 rounded-xl bg-[#10111B] border border-[#29293D] font-mono text-xs"
                    />
                    <input
                      type="text"
                      value={newProdTitle}
                      onChange={(e) => setNewProdTitle(e.target.value)}
                      placeholder="Ürün adı"
                      className="h-9 px-2.5 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                    />
                  </div>
                  <input
                    type="text"
                    value={newProdDesc}
                    onChange={(e) => setNewProdDesc(e.target.value)}
                    placeholder="Kısa ürün açıklaması"
                    className="w-full h-9 px-2.5 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newProdCat}
                      onChange={(e) => {
                        const val = e.target.value as MarketCategoryKey;
                        setNewProdCat(val);
                        setNewProdEquipSlot(val);
                      }}
                      className="h-9 px-2 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                    >
                      {[
                        'title',
                        'avatar_frame',
                        'profile_effect',
                        'nameplate',
                        'display_name_style',
                        'card_frame',
                        'chat_effect',
                        'profile_bg',
                        'animation',
                        'server_theme',
                        'limited_event',
                      ].map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <select
                      value={newProdRarity}
                      onChange={(e) => setNewProdRarity(e.target.value as 'standard' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'cosmic')}
                      className="h-9 px-2 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                    >
                      <option value="standard">Standart</option>
                      <option value="uncommon">Nadir Değil</option>
                      <option value="rare">Nadir</option>
                      <option value="epic">Epik</option>
                      <option value="legendary">Efsanevi</option>
                      <option value="cosmic">Kozmik</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] text-[#A1A1B5] block mb-0.5">Fiyat (ORBS)</label>
                      <input
                        type="number"
                        min={1}
                        value={newProdPrice}
                        onChange={(e) => setNewProdPrice(e.target.value)}
                        className="w-full h-8 px-2 rounded-lg bg-[#10111B] border border-[#29293D] font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-[#A1A1B5] block mb-0.5">İndirim %</label>
                      <input
                        type="number"
                        min={0}
                        max={90}
                        value={newProdDiscount}
                        onChange={(e) => setNewProdDiscount(e.target.value)}
                        className="w-full h-8 px-2 rounded-lg bg-[#10111B] border border-[#29293D] font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-[#A1A1B5] block mb-0.5">Renk</label>
                      <input
                        type="text"
                        value={newProdColor}
                        onChange={(e) => setNewProdColor(e.target.value)}
                        className="w-full h-8 px-2 rounded-lg bg-[#10111B] border border-[#29293D] font-mono"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newProdEquipSlot}
                      onChange={(e) => setNewProdEquipSlot(e.target.value)}
                      placeholder="Slot (title / avatar_frame)"
                      className="h-8 px-2.5 rounded-lg bg-[#10111B] border border-[#29293D] font-mono"
                    />
                    <input
                      type="text"
                      value={newProdEquipValue}
                      onChange={(e) => setNewProdEquipValue(e.target.value)}
                      placeholder="Slot değeri"
                      className="h-8 px-2.5 rounded-lg bg-[#10111B] border border-[#29293D] font-mono"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-[11px] text-[#CBD5E1] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newProdLimited}
                        onChange={(e) => setNewProdLimited(e.target.checked)}
                      />
                      Sınırlı stok
                    </label>
                    {newProdLimited && (
                      <input
                        type="number"
                        min={1}
                        value={newProdStock}
                        onChange={(e) => setNewProdStock(e.target.value)}
                        className="w-24 h-8 px-2 rounded-lg bg-[#10111B] border border-[#29293D] font-mono tabular-nums"
                        placeholder="Stok"
                      />
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={creatingProduct}
                    className="w-full h-9 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {creatingProduct ? 'Ekleniyor...' : 'Ürünü Markete Ekle'}
                  </button>
                </form>

                <div className="lg:col-span-7 rounded-2xl border border-[#29293D] bg-[#151522] p-4 space-y-2.5">
                  <h3 className="font-bold text-sm">Market Ürün Kataloğu ({founderProducts.length})</h3>
                  <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                    {founderProducts.map((p) => (
                      <div
                        key={p.id}
                        className="p-2.5 rounded-xl bg-[#10111B] border border-[#29293D] flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: p.previewColor }}
                          />
                          <div className="min-w-0">
                            <p className="font-semibold truncate">
                              {p.title}{' '}
                              <span className="text-[10px] font-mono text-[#A1A1B5]">({p.category})</span>
                            </p>
                            <p className="text-[10px] font-mono text-[#A1A1B5] tabular-nums">
                              {p.effectivePriceOrbs} ORBS{p.discountPercent > 0 ? ` (-%${p.discountPercent})` : ''}
                              {p.isLimited ? ` · Stok ${p.stockRemaining ?? 0}/${p.stockTotal ?? 0}` : ''}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleToggleProduct(p, { isFeatured: !p.isFeatured })}
                            className={`px-2 py-1 rounded-lg text-[10px] font-semibold ${
                              p.isFeatured ? 'bg-amber-500/20 text-amber-300' : 'bg-white/5 text-[#A1A1B5]'
                            }`}
                          >
                            {p.isFeatured ? 'Öne Çıkan' : 'Normal'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleProduct(p, { isActive: !p.isActive })}
                            className={`px-2 py-1 rounded-lg text-[10px] font-semibold ${
                              p.isActive ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-700/40 text-slate-300'
                            }`}
                          >
                            {p.isActive ? 'Aktif' : 'Gizli'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteProduct(p.id)}
                            aria-label="Ürünü sil"
                            className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Custom Achievements Studio */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <form
                  onSubmit={handleCreateAchievement}
                  className="rounded-2xl border border-[#29293D] bg-[#151522] p-4 space-y-2.5"
                >
                  <h3 className="font-bold text-sm flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-400" />
                    Özel Başarı Tanımla
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newAchKey}
                      onChange={(e) => setNewAchKey(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                      placeholder="basari_anahtari"
                      className="h-9 px-2.5 rounded-xl bg-[#10111B] border border-[#29293D] font-mono text-xs"
                    />
                    <input
                      type="text"
                      value={newAchTitle}
                      onChange={(e) => setNewAchTitle(e.target.value)}
                      placeholder="Başarı adı"
                      className="h-9 px-2.5 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                    />
                  </div>
                  <input
                    type="text"
                    value={newAchDesc}
                    onChange={(e) => setNewAchDesc(e.target.value)}
                    placeholder="Kısa başarı açıklaması"
                    className="w-full h-9 px-2.5 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={newAchRarity}
                      onChange={(e) => setNewAchRarity(e.target.value as 'standard' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'cosmic')}
                      className="h-8 px-2 rounded-lg bg-[#10111B] border border-[#29293D]"
                    >
                      <option value="rare">Nadir</option>
                      <option value="epic">Epik</option>
                      <option value="legendary">Efsanevi</option>
                      <option value="cosmic">Kozmik</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={newAchXp}
                      onChange={(e) => setNewAchXp(e.target.value)}
                      placeholder="XP"
                      className="h-8 px-2 rounded-lg bg-[#10111B] border border-[#29293D] font-mono tabular-nums"
                    />
                    <input
                      type="number"
                      min={0}
                      value={newAchOrbs}
                      onChange={(e) => setNewAchOrbs(e.target.value)}
                      placeholder="ORBS"
                      className="h-8 px-2 rounded-lg bg-[#10111B] border border-[#29293D] font-mono tabular-nums"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={creatingAch}
                    className="w-full h-9 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold"
                  >
                    {creatingAch ? 'Kaydediliyor...' : 'Başarıyı Kaydet'}
                  </button>
                </form>

                <form
                  onSubmit={handleGrantAchievement}
                  className="rounded-2xl border border-[#29293D] bg-[#151522] p-4 space-y-2.5"
                >
                  <h3 className="font-bold text-sm flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-cyan-400" />
                    Kullanıcıya Doğrudan Başarı Ver
                  </h3>
                  <select
                    value={grantAchUserId}
                    onChange={(e) => setGrantAchUserId(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                  >
                    <option value="">Kullanıcı seçin</option>
                    {users.map((u) => (
                      <option key={u.userId} value={u.userId}>
                        {u.displayName} (@{u.username})
                      </option>
                    ))}
                  </select>
                  <select
                    value={grantAchKey}
                    onChange={(e) => setGrantAchKey(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-xl bg-[#10111B] border border-[#29293D] text-xs"
                  >
                    {founderAchievements.map((a) => (
                      <option key={a.key} value={a.key}>
                        {a.title} (+{a.rewardOrbs ?? 0} ORBS · +{a.xpReward} XP)
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="w-full h-9 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold"
                  >
                    Başarıyı Tanımla
                  </button>
                </form>
              </div>
            </div>
          )}

          {tab === 'payments' && paymentStatus && (
            <div className="space-y-4 max-w-4xl text-xs">
              <div className="p-4 rounded-2xl border border-[#29293D] bg-[#151522] space-y-1.5">
                <p className="font-bold flex items-center gap-2">
                  <Check
                    className={`w-4 h-4 ${
                      paymentStatus.stripeConfigured && paymentStatus.stripePriceConfigured
                        ? 'text-emerald-400'
                        : 'text-amber-400'
                    }`}
                  />
                  Ödeme Altyapısı Durumu
                </p>
                <p className="text-[#A1A1B5]">
                  Stripe API: {paymentStatus.stripeConfigured ? 'Tanımlı' : 'Eksik'} · Fiyat Planları:{' '}
                  {paymentStatus.stripePriceConfigured ? 'Tanımlı' : 'Eksik'}
                </p>
                <p className="text-[11px] text-[#A1A1B5]">
                  Türkiye TL sanal POS için üye işyeri onayıyla iyzico veya PayTR entegrasyonu eklenebilir; şu an ilk ay ücretsiz deneme kayıtları aşağıda denetlenir.
                </p>
              </div>

              <div className="space-y-2">
                {paymentStatus.events.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3 rounded-xl border border-[#29293D] bg-[#151522] flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-bold">
                        {ev.eventType} · {ev.provider}
                      </p>
                      <p className="text-[11px] text-[#A1A1B5]">
                        {ev.displayName || 'Kullanıcı'} ({ev.userEmail || '—'}) · {formatTrDate(ev.createdAt)}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-[#7C3AED]/15 text-[#C084FC] font-mono">
                      {ev.status}
                    </span>
                  </div>
                ))}
                {paymentStatus.events.length === 0 && (
                  <p className="text-[#A1A1B5]">Henüz kayıtlı deneme veya ödeme olayı yok.</p>
                )}
              </div>
            </div>
          )}

          {tab === 'logs' && overview && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 max-w-6xl text-xs">
              <div className="rounded-2xl border border-[#29293D] bg-[#151522] p-4 space-y-2.5">
                <h3 className="font-bold flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-amber-400" />
                  Kurucu Denetim Kayıtları ({overview.recentAuditLogs.length})
                </h3>
                <div className="space-y-2 max-h-[520px] overflow-y-auto">
                  {overview.recentAuditLogs.map((a) => (
                    <div key={a.id} className="p-2.5 rounded-xl bg-[#10111B] border border-[#29293D] space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-[#C084FC]">{a.action}</span>
                        <span className="font-mono text-[10px] text-[#A1A1B5]">{formatTrDate(a.createdAt)}</span>
                      </div>
                      <p className="text-[11px] text-[#A1A1B5]">
                        Hedef: {a.targetType} {a.targetId || ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-[#29293D] bg-[#151522] p-4 space-y-2.5">
                <h3 className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-400" />
                  Sistem Hata Kayıtları ({overview.recentErrors.length})
                </h3>
                <div className="space-y-2 max-h-[520px] overflow-y-auto">
                  {overview.recentErrors.map((err) => (
                    <div key={err.id} className="p-2.5 rounded-xl bg-[#10111B] border border-[#29293D] space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-rose-400">
                          {err.statusCode} · {err.method} {err.route}
                        </span>
                        <span className="font-mono text-[10px] text-[#A1A1B5]">{formatTrDate(err.createdAt)}</span>
                      </div>
                      <p className="text-[11px] text-[#CBD5E1] break-words">{err.message}</p>
                    </div>
                  ))}
                  {overview.recentErrors.length === 0 && (
                    <p className="text-[#A1A1B5]">Son dönemde kayıtlı sunucu hatası bulunmuyor.</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
