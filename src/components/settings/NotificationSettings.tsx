import React from 'react';
import { Badge, Button, Card, Icon, Input, RadioGroup, Switch } from '../../design-system';
import { Bell, BellOff } from 'lucide-react';
import { detectPushPlatform, obtainFcmDeviceToken, registerOrbitServiceWorker, requestBrowserNotificationPermission, showOrbitSystemNotification, type BrowserPushPermission } from '../../lib/orbitPush';
import { updateOrbitStatus, upsertUserPushToken } from '../../lib/orbitFirestore';
import { playOrbitNotificationSound } from '../../lib/orbitNotifications';
import { useOrbitSettings } from '../../context/SettingsContext';
import { useAuth } from '../../context/AuthContext';
import { type JoinedServerRef } from '../../lib/orbitTypes';

interface NotificationSettingsProps {
  settings: ReturnType<typeof useOrbitSettings>['settings'];
  browserPerm: BrowserPushPermission;
  swReady: boolean;
  vapidConfigured: boolean | null;
  pushDiagnosticMsg: string | null;
  pushSyncBusy: boolean;
  setPushSyncBusy: React.Dispatch<React.SetStateAction<boolean>>;
  setPushDiagnosticMsg: React.Dispatch<React.SetStateAction<string | null>>;
  setBrowserPerm: React.Dispatch<React.SetStateAction<BrowserPushPermission>>;
  setSwReady: React.Dispatch<React.SetStateAction<boolean>>;
  updateSettings: ReturnType<typeof useOrbitSettings>['updateSettings'];
  profile: NonNullable<ReturnType<typeof useAuth>['profile']>;
  dndBusy: boolean;
  setDndBusy: React.Dispatch<React.SetStateAction<boolean>>;
  joinedServers: JoinedServerRef[];
}

export function NotificationSettings({
  settings,
  browserPerm,
  swReady,
  vapidConfigured,
  pushDiagnosticMsg,
  pushSyncBusy,
  setPushSyncBusy,
  setPushDiagnosticMsg,
  setBrowserPerm,
  setSwReady,
  updateSettings,
  profile,
  dndBusy,
  setDndBusy,
  joinedServers,
}: NotificationSettingsProps) {
  return (
    <div className="space-y-5">
      {/* Web Push & Browser Permission Status Card */}
      <Card padding="lg" surface="dock" className="space-y-3.5">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-full bg-[var(--orb-bg-input)] flex items-center justify-center shrink-0">
            <Icon
              icon={
                settings.notifications.allDisabled
                  ? BellOff
                  : settings.notifications.pushEnabled
                    ? Bell
                    : BellOff
              }
              size="lg"
              tone={
                settings.notifications.allDisabled ||
                !settings.notifications.pushEnabled
                  ? 'muted'
                  : 'accent'
              }
            />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-base font-bold text-[var(--orb-text-primary)]">
                {settings.notifications.allDisabled
                  ? 'Tüm bildirimler kapalı'
                  : settings.notifications.pushEnabled && browserPerm === 'granted'
                    ? 'Anlık bildirimler etkin'
                    : 'Tarayıcı & Push Kurulumu'}
              </p>
              <Badge
                tone={
                  browserPerm === 'granted'
                    ? 'success'
                    : browserPerm === 'denied'
                      ? 'danger'
                      : 'warning'
                }
                size="sm"
              >
                {browserPerm === 'granted'
                  ? 'İzin Verildi'
                  : browserPerm === 'denied'
                    ? 'İzin Engelli'
                    : browserPerm === 'default'
                      ? 'İzin Bekliyor'
                      : 'Desteklenmiyor'}
              </Badge>
            </div>
            <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
              Service Worker: {swReady ? 'Aktif' : 'Kayıt bekleniyor'} · VAPID:{' '}
              {vapidConfigured === null
                ? 'Kontrol ediliyor'
                : vapidConfigured
                  ? 'Hazır'
                  : 'Yapılandırılmamış (uygulama/tarayıcı bildirimi aktif)'}
            </p>
          </div>
        </div>

        {pushDiagnosticMsg && (
          <div
            role="status"
            className="rounded-[var(--orb-radius-md)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-surface)] px-3 py-2 text-xs text-[var(--orb-text-primary)]"
          >
            {pushDiagnosticMsg}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            size="md"
            loading={pushSyncBusy}
            onClick={() => {
              void (async () => {
                setPushSyncBusy(true);
                setPushDiagnosticMsg(null);
                try {
                  const perm = await requestBrowserNotificationPermission();
                  setBrowserPerm(perm);
                  const reg = await registerOrbitServiceWorker();
                  setSwReady(Boolean(reg));
                  if (perm === 'denied') {
                    setPushDiagnosticMsg(
                      'Tarayıcı bildirim izni engellenmiş. Tarayıcı adres çubuğundaki kilit simgesinden izin verin.'
                    );
                    return;
                  }
                  if (perm === 'granted') {
                    await updateSettings((p) => ({
                      ...p,
                      notifications: {
                        ...p.notifications,
                        allDisabled: false,
                        pushEnabled: true,
                        systemNotifications: true,
                      },
                    }));
                    const res = await obtainFcmDeviceToken();
                    if (res.ok && res.token) {
                      await upsertUserPushToken({
                        uid: profile.uid,
                        token: res.token,
                        platform: detectPushPlatform(),
                        userAgent:
                          typeof navigator !== 'undefined' ? navigator.userAgent : '',
                        permission: 'granted',
                      });
                      setPushDiagnosticMsg(
                        'Cihaz push tokenı hesabına kaydedildi ve senkronize edildi.'
                      );
                    } else {
                      setPushDiagnosticMsg(res.message);
                    }
                  } else {
                    setPushDiagnosticMsg(
                      'Bildirim izni onaylanmadı. Tarayıcı isteminden "İzin Ver" seçeneğini seçin.'
                    );
                  }
                } finally {
                  setPushSyncBusy(false);
                }
              })();
            }}
          >
            {browserPerm === 'granted'
              ? 'İzni & Push Tokenı Yenile'
              : 'Tarayıcı Bildirimlerine İzin Ver'}
          </Button>

          <Button
            variant="secondary"
            size="md"
            onClick={() => {
              void (async () => {
                if (settings.notifications.soundEnabled !== false) {
                  playOrbitNotificationSound('mention');
                }
                const shown = await showOrbitSystemNotification({
                  title: 'Orbit Bildirim Testi',
                  body: 'Gerçek zamanlı Orbit bildirimlerin ve ses uyarısı çalışıyor.',
                  tag: `orbit-test-${Date.now()}`,
                  targetUrl: '/',
                  type: 'mention',
                });
                setPushDiagnosticMsg(
                  shown
                    ? 'Test bildirimi tarayıcıya gönderildi.'
                    : 'Bildirim sesi test edildi. Masaüstü/mobil bildirim penceresi için tarayıcı izni gereklidir.'
                );
              })();
            }}
          >
            Test Bildirimi Gönder
          </Button>
        </div>
      </Card>

      {/* Master Controls & DND & Sound */}
      <div className="space-y-2">
        <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
          Genel Bildirim Kontrolleri
        </p>
        <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
          <Switch
            label="Tüm bildirimleri kapat"
            description="Açık olduğunda yeni uyarılar, sesler ve push bildirimleri susturulur."
            checked={Boolean(settings.notifications.allDisabled)}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                notifications: {
                  ...p.notifications,
                  allDisabled: v,
                  pushEnabled: v ? false : true,
                },
              }))
            }
          />
          <Switch
            label="Rahatsız Etmeyin Modu"
            description="Hesap durumunu Rahatsız Etmeyin olarak ayarlar ve açılır bildirimleri engeller."
            checked={profile.status === 'dnd'}
            disabled={dndBusy}
            onChange={(v) => {
              void (async () => {
                setDndBusy(true);
                try {
                  await updateOrbitStatus(
                    profile.uid,
                    v ? 'dnd' : 'online',
                    {
                      serverIds: joinedServers.map((s) => s.serverId),
                    }
                  );
                } finally {
                  setDndBusy(false);
                }
              })();
            }}
          />
          <Switch
            label="Bildirim sesi"
            description="Yeni mesaj, bahsetme ve aramalarda kısa ses uyarısı çalar."
            checked={settings.notifications.soundEnabled !== false}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                notifications: { ...p.notifications, soundEnabled: v },
              }))
            }
          />
          <Switch
            label="Uygulama içi bildirimler"
            checked={settings.notifications.inAppNotifications}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                notifications: { ...p.notifications, inAppNotifications: v },
              }))
            }
          />
          <Switch
            label="Tarayıcı & arka plan push bildirimleri"
            checked={settings.notifications.systemNotifications}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                notifications: { ...p.notifications, systemNotifications: v },
              }))
            }
          />
          <Switch
            label="Telefon uygulaması ile çağrıları entegre et"
            checked={settings.notifications.integratePhoneCalls}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                notifications: { ...p.notifications, integratePhoneCalls: v },
              }))
            }
          />
        </Card>
      </div>

      {/* Per-Event Notification Categories */}
      <div className="space-y-2">
        <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
          Olay Türüne Göre Bildirimler
        </p>
        <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
          <Switch
            label="Özel mesaj bildirimleri (DM)"
            checked={settings.notifications.dmMessages !== false}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                notifications: { ...p.notifications, dmMessages: v },
              }))
            }
          />
          <Switch
            label="Grup & sunucu kanal mesajları"
            checked={settings.notifications.groupMessages !== false}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                notifications: { ...p.notifications, groupMessages: v },
              }))
            }
          />
          <Switch
            label="Mesaj & alt konu yanıtları"
            checked={settings.notifications.replyNotifications !== false}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                notifications: { ...p.notifications, replyNotifications: v },
              }))
            }
          />
          <Switch
            label="@Etiketlenme (Bahsetme) bildirimleri"
            checked={settings.notifications.mentionNotifications !== false}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                notifications: { ...p.notifications, mentionNotifications: v },
              }))
            }
          />
          <Switch
            label="Arkadaşlık ekleme & kabul bildirimleri"
            checked={settings.notifications.friendAlerts !== false}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                notifications: { ...p.notifications, friendAlerts: v },
              }))
            }
          />
          <Switch
            label="Sunucu duyuruları ve etkinlikler"
            checked={settings.notifications.communityActivityAlerts}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                notifications: { ...p.notifications, communityActivityAlerts: v },
              }))
            }
          />
          <Switch
            label="Sesli ve görüntülü arama çağrıları"
            checked={settings.notifications.voiceActivityAlerts}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                notifications: { ...p.notifications, voiceActivityAlerts: v },
              }))
            }
          />
          <Switch
            label="Yönetici ve moderatör duyuruları"
            checked={settings.notifications.adminAlerts !== false}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                notifications: { ...p.notifications, adminAlerts: v },
              }))
            }
          />
        </Card>
      </div>

      <RadioGroup
        label="Tepki Bildirimleri"
        value={settings.notifications.reactionNotifications}
        onChange={(v) =>
          void updateSettings((p) => ({
            ...p,
            notifications: {
              ...p.notifications,
              reactionNotifications: v as typeof p.notifications.reactionNotifications,
            },
          }))
        }
        options={[
          { value: 'all', label: 'Tüm Mesajlar' },
          { value: 'dm', label: 'Sadece Direkt Mesajlar' },
          { value: 'never', label: 'Asla' },
        ]}
      />

      <div className="space-y-2">
        <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
          Sosyal Etkinlik Bildirimleri
        </p>
        <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
          <Switch
            label="Arkadaşların yayın yaptığında bildirimler al"
            checked={settings.notifications.friendStreamAlerts}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                notifications: { ...p.notifications, friendStreamAlerts: v },
              }))
            }
          />
          <Switch
            label="Arkadaşlık Yıl Dönümü"
            checked={settings.notifications.friendAnniversaryAlerts}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                notifications: { ...p.notifications, friendAnniversaryAlerts: v },
              }))
            }
          />
          <Switch
            label="Çevrim İçi Arkadaşlar"
            checked={settings.notifications.friendsOnlineAlerts}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                notifications: { ...p.notifications, friendsOnlineAlerts: v },
              }))
            }
          />
          <Switch
            label="Durum Bildirimleri"
            checked={settings.notifications.statusUpdates}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                notifications: { ...p.notifications, statusUpdates: v },
              }))
            }
          />
          <Switch
            label="Arkadaş Oyun Etkinliği"
            checked={settings.notifications.friendGameActivity}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                notifications: { ...p.notifications, friendGameActivity: v },
              }))
            }
          />
          <Switch
            label="Profil Güncellemeleri"
            checked={settings.notifications.profileUpdates}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                notifications: { ...p.notifications, profileUpdates: v },
              }))
            }
          />
        </Card>
      </div>

      <div className="space-y-2">
        <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
          Sessiz Saatler Zamanlaması
        </p>
        <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
          <Switch
            label="Sessiz Saatleri Etkinleştir"
            description="Belirlenen saat aralığında yeni bildirim uyarılarını ve sesleri susturur."
            checked={Boolean(settings.notifications.quietHoursEnabled)}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                notifications: {
                  ...p.notifications,
                  quietHoursEnabled: v,
                  quietHoursStart: p.notifications.quietHoursStart || '23:00',
                  quietHoursEnd: p.notifications.quietHoursEnd || '08:00',
                },
              }))
            }
          />
          {settings.notifications.quietHoursEnabled && (
            <div className="p-4 grid grid-cols-2 gap-3">
              <Input
                label="Başlangıç Saati"
                type="time"
                size="sm"
                value={settings.notifications.quietHoursStart || '23:00'}
                onChange={(e) =>
                  void updateSettings((p) => ({
                    ...p,
                    notifications: {
                      ...p.notifications,
                      quietHoursStart: e.target.value,
                    },
                  }))
                }
              />
              <Input
                label="Bitiş Saati"
                type="time"
                size="sm"
                value={settings.notifications.quietHoursEnd || '08:00'}
                onChange={(e) =>
                  void updateSettings((p) => ({
                    ...p,
                    notifications: {
                      ...p.notifications,
                      quietHoursEnd: e.target.value,
                    },
                  }))
                }
              />
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
