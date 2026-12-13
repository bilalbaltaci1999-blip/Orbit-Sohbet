import { useEffect, useState } from 'react';
import { AlertTriangle, Megaphone, Save, Shield, Wrench } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Icon,
  Input,
  Modal,
  Select,
  Switch,
  Textarea,
  useToast,
} from '../../design-system';
import { savePlatformSystemSettings } from '../../lib/orbitAdminService';
import {
  formatAdminTimestamp,
  type AdminSessionState,
  type PlatformSystemSettings,
} from '../../lib/orbitAdminTypes';

export function AdminSystemSettingsTab({
  session,
  systemSettings,
}: {
  session: AdminSessionState;
  systemSettings: PlatformSystemSettings;
}) {
  const { toast } = useToast();
  const [maintenanceMode, setMaintenanceMode] = useState(systemSettings.maintenanceMode);
  const [maintenanceMessage, setMaintenanceMessage] = useState(systemSettings.maintenanceMessage);
  const [scheduledMaintenanceNotice, setScheduledMaintenanceNotice] = useState(
    systemSettings.scheduledMaintenanceNotice
  );
  const [registrationsPaused, setRegistrationsPaused] = useState(
    systemSettings.registrationsPaused
  );
  const [registrationsPausedMessage, setRegistrationsPausedMessage] = useState(
    systemSettings.registrationsPausedMessage
  );
  const [globalAnnouncementEnabled, setGlobalAnnouncementEnabled] = useState(
    systemSettings.globalAnnouncementEnabled
  );
  const [globalAnnouncementText, setGlobalAnnouncementText] = useState(
    systemSettings.globalAnnouncementText
  );
  const [globalAnnouncementTone, setGlobalAnnouncementTone] = useState<'info' | 'warning' | 'danger'>(
    systemSettings.globalAnnouncementTone
  );
  const [requireFreshReauthForDelete, setRequireFreshReauthForDelete] = useState(
    systemSettings.requireFreshReauthForDelete
  );
  const [allowAppealsOnSanctions, setAllowAppealsOnSanctions] = useState(
    systemSettings.allowAppealsOnSanctions
  );
  const [autoExpireSuspensions, setAutoExpireSuspensions] = useState(
    systemSettings.autoExpireSuspensions
  );

  const [confirmMaintenanceOpen, setConfirmMaintenanceOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMaintenanceMode(systemSettings.maintenanceMode);
    setMaintenanceMessage(systemSettings.maintenanceMessage);
    setScheduledMaintenanceNotice(systemSettings.scheduledMaintenanceNotice);
    setRegistrationsPaused(systemSettings.registrationsPaused);
    setRegistrationsPausedMessage(systemSettings.registrationsPausedMessage);
    setGlobalAnnouncementEnabled(systemSettings.globalAnnouncementEnabled);
    setGlobalAnnouncementText(systemSettings.globalAnnouncementText);
    setGlobalAnnouncementTone(systemSettings.globalAnnouncementTone);
    setRequireFreshReauthForDelete(systemSettings.requireFreshReauthForDelete);
    setAllowAppealsOnSanctions(systemSettings.allowAppealsOnSanctions);
    setAutoExpireSuspensions(systemSettings.autoExpireSuspensions);
  }, [systemSettings]);

  const executeSave = async () => {
    setSaving(true);
    try {
      await savePlatformSystemSettings(session, {
        maintenanceMode,
        maintenanceMessage,
        scheduledMaintenanceNotice,
        registrationsPaused,
        registrationsPausedMessage,
        globalAnnouncementEnabled,
        globalAnnouncementText,
        globalAnnouncementTone,
        requireFreshReauthForDelete,
        allowAppealsOnSanctions,
        autoExpireSuspensions,
      });
      toast({
        tone: 'success',
        title: 'Sistem ayarları kaydedildi',
        description: 'Değişiklikler tüm ORBIT oturumlarında canlı olarak etkinleştirildi.',
      });
      setConfirmMaintenanceOpen(false);
    } catch (err) {
      toast({
        tone: 'danger',
        title: 'Ayarlar kaydedilemedi',
        description: err instanceof Error ? err.message : 'Yetki veya ağ hatası.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveClick = () => {
    if (maintenanceMode && !systemSettings.maintenanceMode) {
      setConfirmMaintenanceOpen(true);
      return;
    }
    void executeSave();
  };

  return (
    <div className="space-y-4">
      <Card surface="surface" padding="md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-sm font-bold text-[var(--orb-text-primary)]">
              Canlı Platform Sistem Ayarları
            </h2>
            <p className="text-xs text-[var(--orb-text-muted)]">
              Son güncelleme: {formatAdminTimestamp(systemSettings.updatedAtMs)}
              {systemSettings.updatedByLabel ? ` • İşleyen: ${systemSettings.updatedByLabel}` : ''}
            </p>
          </div>
          <Button variant="primary" size="md" leftIcon={Save} loading={saving} onClick={handleSaveClick}>
            Ayarları Kaydet
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Maintenance & Registration */}
        <Card surface="surface" padding="md" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Icon icon={Wrench} size="sm" tone="warning" />
              <h3 className="text-sm font-bold text-[var(--orb-text-primary)]">
                Bakım Modu ve Yeni Kayıt Kontrolü
              </h3>
            </div>
            <Badge tone={maintenanceMode ? 'warning' : 'success'} size="sm">
              {maintenanceMode ? 'Bakım Açık' : 'Normal Yayın'}
            </Badge>
          </div>

          <div className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] overflow-hidden divide-y divide-[var(--orb-divider)]">
            <Switch
              label="Genel Bakım Modu"
              description="Açıldığında normal kullanıcılar bakım ekranını görür; Platform Sahibi ve yetkililer giriş yapıp paneli kullanabilir."
              checked={maintenanceMode}
              onChange={setMaintenanceMode}
            />
            <Switch
              label="Yeni Kullanıcı Kayıtlarını Duraklat"
              description="Yeni hesap oluşturma işlemlerini durdurur; mevcut üyeler giriş yapmaya devam edebilir."
              checked={registrationsPaused}
              onChange={setRegistrationsPaused}
            />
          </div>

          <Textarea
            label="Bakım Ekranı Mesajı"
            value={maintenanceMessage}
            onChange={(e) => setMaintenanceMessage(e.target.value)}
            rows={2}
          />

          <Input
            label="Planlı Bakım Ön Duyurusu (Giriş ekranında gösterilir)"
            placeholder="ör. Bu gece 02:00 - 02:30 arası kısa bakım çalışması planlanmıştır."
            value={scheduledMaintenanceNotice}
            onChange={(e) => setScheduledMaintenanceNotice(e.target.value)}
          />

          <Textarea
            label="Kayıt Duraklatma Bilgilendirme Metni"
            value={registrationsPausedMessage}
            onChange={(e) => setRegistrationsPausedMessage(e.target.value)}
            rows={2}
          />
        </Card>

        {/* Global Announcement & Moderation Policies */}
        <div className="space-y-4">
          <Card surface="surface" padding="md" className="space-y-4">
            <div className="flex items-center gap-2">
              <Icon icon={Megaphone} size="sm" tone="accent" />
              <h3 className="text-sm font-bold text-[var(--orb-text-primary)]">
                Global Platform Duyuru Bandı
              </h3>
            </div>

            <div className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] overflow-hidden">
              <Switch
                label="Uygulama İçi Duyuruyu Yayınla"
                description="Açık olduğunda ORBIT çalışma alanının üst kısmında sabit bir duyuru bandı görünür."
                checked={globalAnnouncementEnabled}
                onChange={setGlobalAnnouncementEnabled}
              />
            </div>

            <Select
              label="Duyuru Önem Seviyesi"
              value={globalAnnouncementTone}
              options={[
                { value: 'info', label: 'Bilgilendirme (Mavi)' },
                { value: 'warning', label: 'Uyarı / Bakım Bildirimi (Amber)' },
                { value: 'danger', label: 'Acil Güvenlik Duyurusu (Kırmızı)' },
              ]}
              onChange={(e) =>
                setGlobalAnnouncementTone(e.target.value as 'info' | 'warning' | 'danger')
              }
            />

            <Textarea
              label="Duyuru Metni"
              placeholder="Tüm aktif ORBIT kullanıcılarına gösterilecek duyuruyu yazın..."
              value={globalAnnouncementText}
              onChange={(e) => setGlobalAnnouncementText(e.target.value)}
              rows={2}
            />
          </Card>

          <Card surface="surface" padding="md" className="space-y-3">
            <div className="flex items-center gap-2">
              <Icon icon={Shield} size="sm" tone="info" />
              <h3 className="text-sm font-bold text-[var(--orb-text-primary)]">
                Güvenlik ve Moderasyon Politikaları
              </h3>
            </div>

            <div className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] overflow-hidden divide-y divide-[var(--orb-divider)]">
              <Switch
                label="Kalıcı Silmede Yeniden Kimlik Doğrulama Zorunluluğu"
                description="Platform Sahibi kalıcı hesap silmeden önce parolası veya Google ile yeniden doğrulanır."
                checked={requireFreshReauthForDelete}
                onChange={setRequireFreshReauthForDelete}
              />
              <Switch
                label="Askıya Alma ve Yasaklarda İtiraz Formuna İzin Ver"
                description="Kısıtlı kullanıcılar hesap durum ekranından moderasyon inceleme itirazı gönderebilir."
                checked={allowAppealsOnSanctions}
                onChange={setAllowAppealsOnSanctions}
              />
              <Switch
                label="Süresi Dolan Askıya Almaları Otomatik Sonlandır"
                description="Bitiş zamanı geçen geçici askıya almalar sunucu zamanı doğrulamasıyla otomatik kalkar."
                checked={autoExpireSuspensions}
                onChange={setAutoExpireSuspensions}
              />
            </div>
          </Card>
        </div>
      </div>

      {/* Explicit confirmation before turning ON maintenance mode */}
      <Modal
        open={confirmMaintenanceOpen}
        onClose={() => setConfirmMaintenanceOpen(false)}
        size="sm"
        title="Bakım Modunu Etkinleştir"
        description="Bakım modu açıldığında yetkili olmayan tüm kullanıcıların çalışma alanı erişimi kısıtlanacaktır."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setConfirmMaintenanceOpen(false)}>
              Vazgeç
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={saving}
              onClick={() => void executeSave()}
            >
              Bakım Modunu Aç ve Kaydet
            </Button>
          </>
        }
      >
        <div className="flex items-start gap-2.5 text-xs text-[var(--orb-text-muted)]">
          <Icon icon={AlertTriangle} size="md" tone="warning" className="shrink-0" />
          <span>
            Platform Sahibi veya aktif moderatörler bakım ekranındaki yetkili giriş bağlantısı
            üzerinden oturum açıp bakım modunu tekrar kapatabilir.
          </span>
        </div>
      </Modal>
    </div>
  );
}
