import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ClipboardList,
  FileWarning,
  LayoutDashboard,
  Menu,
  RefreshCw,
  Server,
  Settings2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { Badge, Button, Card, Icon, IconButton } from '../../design-system';
import { OrbitWordmark } from '../OrbitBrand';
import { logUnauthorizedAdminAttempt } from '../../lib/orbitAdminService';
import {
  getAccessibleAdminSections,
  type AdminSessionState,
  type PlatformAdminSectionId,
  type PlatformSystemSettings,
} from '../../lib/orbitAdminTypes';
import { AdminAuditLogsTab } from './AdminAuditLogsTab';
import { AdminModeratorsTab } from './AdminModeratorsTab';
import { AdminModerationTab } from './AdminModerationTab';
import { AdminOverviewTab } from './AdminOverviewTab';
import { AdminSecurityTab } from './AdminSecurityTab';
import { AdminServersTab } from './AdminServersTab';
import { AdminSystemSettingsTab } from './AdminSystemSettingsTab';
import { AdminUsersTab } from './AdminUsersTab';

const SECTION_META: Record<
  PlatformAdminSectionId,
  { label: string; description: string; icon: typeof LayoutDashboard }
> = {
  overview: {
    label: 'Genel Bakış',
    description: 'Platform sağlığı, canlı istatistikler ve son olaylar',
    icon: LayoutDashboard,
  },
  users: {
    label: 'Kullanıcı Yönetimi',
    description: 'Hesaplar, uyarılar, askıya alma, yasaklama ve kalıcı silme',
    icon: Users,
  },
  moderation: {
    label: 'Moderasyon ve Şikâyetler',
    description: 'Kullanıcı şikâyetleri ve yaptırım itiraz kuyruğu',
    icon: FileWarning,
  },
  servers: {
    label: 'Sunucu Yönetimi',
    description: 'Sunucu dizini, üye çıkarma ve sahiplik devri',
    icon: Server,
  },
  moderators: {
    label: 'Moderatör Yönetimi',
    description: 'Platform Sahibi tarafından atanan yetkili moderatörler',
    icon: ShieldCheck,
  },
  audit: {
    label: 'Denetim Kayıtları',
    description: 'Değiştirilemez yönetim ve moderasyon işlem geçmişi',
    icon: ClipboardList,
  },
  settings: {
    label: 'Sistem Ayarları',
    description: 'Bakım modu, yeni kayıt kontrolü ve global duyuru',
    icon: Settings2,
  },
  security: {
    label: 'Güvenlik ve İşlem Kontrolleri',
    description: 'Güvenlik olayları, hesap silme takibi ve veri dışa aktarma',
    icon: ShieldAlert,
  },
};

export function OrbitAdminPanel({
  session,
  systemSettings,
  onClose,
}: {
  session: AdminSessionState;
  systemSettings: PlatformSystemSettings;
  onClose: () => void;
}) {
  const accessibleSections = useMemo(() => getAccessibleAdminSections(session), [session]);
  const [activeSection, setActiveSection] = useState<PlatformAdminSectionId>(
    accessibleSections[0] || 'overview'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);

  useEffect(() => {
    if (!session.authorized || accessibleSections.length === 0) {
      if (session.uid) {
        void logUnauthorizedAdminAttempt(
          session.uid,
          session.email || session.uid,
          'Yetkisiz kullanıcı Yönetim Paneli bileşenine erişmeye çalıştı.'
        );
      }
      return;
    }
    if (!accessibleSections.includes(activeSection)) {
      setActiveSection(accessibleSections[0]);
    }
  }, [session.authorized, session.uid, session.email, accessibleSections, activeSection]);

  if (!session.authorized || accessibleSections.length === 0) {
    return (
      <div className="fixed inset-0 z-[var(--orb-z-modal)] orbit-bg flex items-center justify-center p-6">
        <Card surface="surface" padding="lg" className="max-w-md w-full space-y-4 border-[var(--orb-danger)]/50">
          <div className="flex items-start gap-3">
            <Icon icon={ShieldAlert} size="lg" tone="danger" />
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[var(--orb-text-primary)]">
                Yönetim Paneli Erişimi Reddedildi
              </h2>
              <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                Bu alan yalnızca doğrulanmış Platform Sahibine ve Platform Sahibi tarafından açıkça
                yetkilendirilmiş moderatörlere açıktır.
              </p>
            </div>
          </div>
          <div className="flex justify-end">
            <Button variant="primary" size="sm" onClick={onClose}>
              ORBIT’e Dön
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const currentMeta = SECTION_META[activeSection];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-4 py-4 border-b border-[var(--orb-divider)] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <OrbitWordmark size="sm" label="ORBIT Admin" />
          <Badge tone={session.role === 'owner' ? 'accent' : 'info'} size="sm" icon={Shield}>
            {session.role === 'owner' ? 'Platform Sahibi' : 'Moderatör'}
          </Badge>
        </div>
        <p className="text-[11px] text-[var(--orb-text-muted)] truncate">{session.email}</p>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto orbit-scroll" aria-label="Yönetim Bölümleri">
        {accessibleSections.map((id) => {
          const meta = SECTION_META[id];
          const active = activeSection === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveSection(id);
                setMobileMenuOpen(false);
              }}
              className={`min-h-[42px] w-full px-3 py-2 rounded-[var(--orb-radius-md)] flex items-center gap-2.5 text-left text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--orb-accent-soft)] text-[var(--orb-accent-text)] border border-[var(--orb-accent)]/35'
                  : 'text-[var(--orb-text-muted)] hover:bg-[var(--orb-bg-hover)] hover:text-[var(--orb-text-primary)] border border-transparent'
              }`}
            >
              <Icon icon={meta.icon} size="sm" tone={active ? 'accent' : 'muted'} />
              <span className="truncate">{meta.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[var(--orb-divider)]">
        <Button variant="secondary" size="sm" fullWidth leftIcon={ArrowLeft} onClick={onClose}>
          Sohbete Dön
        </Button>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[var(--orb-z-modal)] orbit-bg flex flex-col lg:flex-row overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-72 shrink-0 flex-col bg-[var(--orb-bg-dock)] border-r border-[var(--orb-border-subtle)]">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-[var(--orb-backdrop)] flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 max-w-[85vw] h-full bg-[var(--orb-bg-dock)] border-r border-[var(--orb-border-subtle)] relative"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute top-3 right-3">
              <IconButton
                icon={X}
                label="Menüyü kapat"
                size="sm"
                onClick={() => setMobileMenuOpen(false)}
              />
            </div>
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="px-4 sm:px-6 py-3.5 bg-[var(--orb-bg-surface)] border-b border-[var(--orb-divider)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden">
              <IconButton
                icon={Menu}
                label="Yönetim menüsünü aç"
                size="sm"
                onClick={() => setMobileMenuOpen(true)}
              />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-extrabold font-display text-[var(--orb-text-primary)] truncate">
                {currentMeta.label}
              </h1>
              <p className="text-xs text-[var(--orb-text-muted)] truncate">
                {currentMeta.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={RefreshCw}
              onClick={() => setRefreshNonce((n) => n + 1)}
            >
              <span className="hidden sm:inline">Yenile</span>
            </Button>
            <Button variant="ghost" size="sm" leftIcon={ArrowLeft} onClick={onClose}>
              <span className="hidden sm:inline">ORBIT’e Dön</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto orbit-scroll p-4 sm:p-6">
          <div className="max-w-7xl mx-auto">
            {activeSection === 'overview' && (
              <AdminOverviewTab
                session={session}
                refreshNonce={refreshNonce}
                onNavigateTab={(tab) => {
                  if (accessibleSections.includes(tab)) {
                    setActiveSection(tab);
                  }
                }}
              />
            )}
            {activeSection === 'users' && (
              <AdminUsersTab
                session={session}
                systemSettings={systemSettings}
                refreshNonce={refreshNonce}
              />
            )}
            {activeSection === 'moderation' && (
              <AdminModerationTab session={session} refreshNonce={refreshNonce} />
            )}
            {activeSection === 'servers' && (
              <AdminServersTab session={session} refreshNonce={refreshNonce} />
            )}
            {activeSection === 'moderators' && (
              <AdminModeratorsTab session={session} refreshNonce={refreshNonce} />
            )}
            {activeSection === 'audit' && <AdminAuditLogsTab refreshNonce={refreshNonce} />}
            {activeSection === 'settings' && (
              <AdminSystemSettingsTab session={session} systemSettings={systemSettings} />
            )}
            {activeSection === 'security' && (
              <AdminSecurityTab session={session} refreshNonce={refreshNonce} />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
