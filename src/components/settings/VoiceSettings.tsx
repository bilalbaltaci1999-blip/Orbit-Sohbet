import React from 'react';
import { Button, Card, Icon, RadioGroup, Select, Slider, Switch } from '../../design-system';
import { VOICE_SOUND_THEMES, playOrbitVoiceSound, type OrbitVoiceSoundTheme } from '../../lib/orbitVoiceSounds';
import { MonitorUp } from 'lucide-react';
import { useOrbitSettings } from '../../context/SettingsContext';
import { useVoiceAudio } from '../../lib/useVoiceAudio';

interface VoiceSettingsProps {
  updateSettings: ReturnType<typeof useOrbitSettings>['updateSettings'];
  settings: ReturnType<typeof useOrbitSettings>['settings'];
  inputDevices: ReturnType<typeof useVoiceAudio>['inputDevices'];
  outputDevices: ReturnType<typeof useVoiceAudio>['outputDevices'];
  handleToggleMicTest: () => void;
  micTesting: boolean;
  liveTestMicLevel: ReturnType<typeof useVoiceAudio>['micLevel'];
  testMicError: ReturnType<typeof useVoiceAudio>['micError'];
  videoDevices: ReturnType<typeof useVoiceAudio>['videoDevices'];
  handleToggleCameraTest: () => void;
  cameraTesting: boolean;
  cameraTestError: string | null;
  cameraTestStream: MediaStream | null;
  cameraTestVideoRef: React.RefObject<HTMLVideoElement | null>;
}

export function VoiceSettings({
  updateSettings,
  settings,
  inputDevices,
  outputDevices,
  handleToggleMicTest,
  micTesting,
  liveTestMicLevel,
  testMicError,
  videoDevices,
  handleToggleCameraTest,
  cameraTesting,
  cameraTestError,
  cameraTestStream,
  cameraTestVideoRef,
}: VoiceSettingsProps) {
  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">Giriş</p>
        <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
          <button
            type="button"
            onClick={() =>
              void updateSettings((p) => ({
                ...p,
                voice: {
                  ...p.voice,
                  inputMode:
                    p.voice.inputMode === 'voice_activity'
                      ? 'push_to_talk'
                      : 'voice_activity',
                },
              }))
            }
            className="min-h-[44px] w-full px-4 py-3 flex items-center justify-between text-sm hover:bg-[var(--orb-bg-hover)] cursor-pointer"
          >
            <span className="font-medium text-[var(--orb-text-primary)]">Giriş Modu</span>
            <span className="text-xs text-[var(--orb-text-muted)]">
              {settings.voice.inputMode === 'voice_activity'
                ? 'Ses Etkinliği'
                : 'Bas-Konuş'}
            </span>
          </button>
          <Switch
            label="Otomatik Hassasiyet"
            checked={settings.voice.autoSensitivity}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                voice: { ...p.voice, autoSensitivity: v },
              }))
            }
          />
          <div className="p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Giriş Cihazı (Mikrofon)"
                size="sm"
                aria-label="Giriş cihazı seç"
                value={settings.voice.voiceInputDeviceId || ''}
                onChange={(e) =>
                  void updateSettings((p) => ({
                    ...p,
                    voice: { ...p.voice, voiceInputDeviceId: e.target.value },
                  }))
                }
                options={[
                  { value: '', label: 'Varsayılan Mikrofon' },
                  ...inputDevices.map((d) => ({
                    value: d.deviceId,
                    label: d.label,
                  })),
                ]}
              />
              <Select
                label="Çıkış Cihazı (Hoparlör)"
                size="sm"
                aria-label="Çıkış cihazı seç"
                value={settings.voice.voiceOutputDeviceId || ''}
                onChange={(e) =>
                  void updateSettings((p) => ({
                    ...p,
                    voice: { ...p.voice, voiceOutputDeviceId: e.target.value },
                  }))
                }
                options={[
                  { value: '', label: 'Varsayılan Çıkış' },
                  ...outputDevices.map((d) => ({
                    value: d.deviceId,
                    label: d.label,
                  })),
                ]}
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-sm font-medium text-[var(--orb-text-primary)]">
                Giriş duyarlılığı
              </span>
              <Button variant="ghost" size="sm" onClick={handleToggleMicTest}>
                {micTesting ? 'Testi Durdur' : 'Mikrofonu Test Et'}
              </Button>
            </div>
            <div className="h-2.5 rounded-full bg-[var(--orb-bg-input)] overflow-hidden">
              <div
                className="h-full bg-[var(--orb-success)] transition-all duration-100"
                style={{
                  width: `${micTesting ? liveTestMicLevel : settings.voice.manualSensitivity}%`,
                }}
              />
            </div>
            {testMicError ? (
              <p className="text-xs text-[var(--orb-danger-text)]">{testMicError}</p>
            ) : (
              <p className="text-xs text-[var(--orb-text-muted)]">
                Mikrofon duyarlılığını test etmek için konuş. Ölçer dolduğunda Orbit
                güzel sesini iletiyor demektir.
              </p>
            )}

            <div className="pt-3 border-t border-[var(--orb-divider)] space-y-3">
              <Select
                label="Kamera Cihazı (Görüntülü Arama)"
                size="sm"
                aria-label="Kamera cihazı seç"
                value={settings.voice.voiceVideoDeviceId || ''}
                onChange={(e) =>
                  void updateSettings((p) => ({
                    ...p,
                    voice: { ...p.voice, voiceVideoDeviceId: e.target.value },
                  }))
                }
                options={[
                  { value: '', label: 'Varsayılan Kamera' },
                  ...videoDevices.map((d) => ({
                    value: d.deviceId,
                    label: d.label,
                  })),
                ]}
              />
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[var(--orb-text-primary)]">
                  Kamera Önizlemesi
                </span>
                <Button variant="ghost" size="sm" onClick={handleToggleCameraTest}>
                  {cameraTesting ? 'Önizlemeyi Durdur' : 'Kamerayı Test Et'}
                </Button>
              </div>
              {cameraTestError && (
                <p className="text-xs text-[var(--orb-danger-text)]">
                  {cameraTestError}
                </p>
              )}
              {cameraTestStream && (
                <video
                  ref={cameraTestVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full max-h-52 rounded-[var(--orb-radius-md)] bg-black object-cover -scale-x-100 border border-[var(--orb-border-subtle)]"
                />
              )}
            </div>
          </div>
        </Card>
      </div>

      <div className="space-y-1.5">
        <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
          Çıkış &amp; Ses Paneli
        </p>
        <Card padding="md" surface="dock" className="space-y-4">
          <Slider
            label="Ses seviyesi"
            value={settings.voice.outputVolume}
            valueSuffix="%"
            onChange={(val) =>
              void updateSettings((p) => ({
                ...p,
                voice: { ...p.voice, outputVolume: val },
              }))
            }
          />
          <div className="pt-2 border-t border-[var(--orb-divider)]">
            <Slider
              label="Ses Paneli Ses Seviyesi"
              value={settings.voice.soundboardVolume}
              valueSuffix="%"
              onChange={(val) =>
                void updateSettings((p) => ({
                  ...p,
                  voice: { ...p.voice, soundboardVolume: val },
                }))
              }
            />
          </div>
        </Card>
      </div>

      <div className="space-y-1.5">
        <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
          Sese Katılma ve Ayrılma Sesleri
        </p>
        <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
          <Switch
            label="Katılma ve ayrılma ses efektleri"
            description="Ses odasına girerken, çıkarken ve diğer üyeler katılıp ayrılırken özel tonlar çal."
            checked={settings.voice.voiceCuesEnabled ?? true}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                voice: { ...p.voice, voiceCuesEnabled: v },
              }))
            }
          />
          <div className="p-4 space-y-3">
            <Select
              label="Ses Teması"
              value={settings.voice.voiceSoundTheme ?? 'orbit'}
              disabled={settings.voice.voiceCuesEnabled === false}
              onChange={(e) =>
                void updateSettings((p) => ({
                  ...p,
                  voice: {
                    ...p.voice,
                    voiceSoundTheme: e.target.value as OrbitVoiceSoundTheme,
                  },
                }))
              }
              options={VOICE_SOUND_THEMES.map((t) => ({
                value: t.value,
                label: `${t.label} — ${t.description}`,
              }))}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  playOrbitVoiceSound('voice_join', {
                    volumePct: settings.voice.soundboardVolume,
                    theme: settings.voice.voiceSoundTheme ?? 'orbit',
                    enabled: true,
                  })
                }
              >
                Katılma Sesini Dinle
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  playOrbitVoiceSound('voice_leave', {
                    volumePct: settings.voice.soundboardVolume,
                    theme: settings.voice.voiceSoundTheme ?? 'orbit',
                    enabled: true,
                  })
                }
              >
                Ayrılma Sesini Dinle
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  playOrbitVoiceSound('peer_join', {
                    volumePct: settings.voice.soundboardVolume,
                    theme: settings.voice.voiceSoundTheme ?? 'orbit',
                    enabled: true,
                  })
                }
              >
                Üye Girişi
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  playOrbitVoiceSound('peer_leave', {
                    volumePct: settings.voice.soundboardVolume,
                    theme: settings.voice.voiceSoundTheme ?? 'orbit',
                    enabled: true,
                  })
                }
              >
                Üye Çıkışı
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <RadioGroup
        label="Gürültü Azaltma"
        value={settings.voice.noiseSuppression}
        onChange={(v) =>
          void updateSettings((p) => ({
            ...p,
            voice: {
              ...p.voice,
              noiseSuppression: v as typeof p.voice.noiseSuppression,
            },
          }))
        }
        options={[
          { value: 'krisp', label: 'Krisp' },
          { value: 'standard', label: 'Standart' },
          { value: 'none', label: 'Yok' },
        ]}
      />

      <div className="space-y-1.5">
        <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
          Ses İşleme &amp; Yayın
        </p>
        <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
          <Switch
            label="Yankı Engelleme"
            checked={settings.voice.echoCancellation}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                voice: { ...p.voice, echoCancellation: v },
              }))
            }
          />
          <Switch
            label="Yayın Kısma"
            description="İnsanlar konuşurken yayın sesini otomatik olarak azalt."
            checked={settings.voice.streamDucking}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                voice: { ...p.voice, streamDucking: v },
              }))
            }
          />
          <Switch
            label="Otomatik Kazanç Kontrolü"
            description="Mikrofon ses seviyesini temiz ve tutarlı tutacak şekilde otomatik olarak ayarla."
            checked={settings.voice.autoGainControl}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                voice: { ...p.voice, autoGainControl: v },
              }))
            }
          />
          <Switch
            label="Gelişmiş Ses Etkinliği"
            description="Otomatik giriş duyarlılığı sesini tespit edemiyorsa bunu kapatmak işe yarayabilir."
            checked={settings.voice.advancedVoiceActivity}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                voice: { ...p.voice, advancedVoiceActivity: v },
              }))
            }
          />
          <Switch
            label="Yayın Ön İzlemelerini Gizle"
            description="Kullanıcılar katılmadan önce yayının ön izlemesini göremez."
            checked={settings.voice.hideStreamPreviews}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                voice: { ...p.voice, hideStreamPreviews: v },
              }))
            }
          />
        </Card>
      </div>

      <div className="space-y-1.5">
        <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)] flex items-center gap-1.5">
          <Icon icon={MonitorUp} size="xs" tone="accent" />
          <span>Ekran Paylaşımı Kalitesi</span>
        </p>
        <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Yayın Çözünürlüğü"
              size="sm"
              aria-label="Ekran paylaşımı çözünürlüğü"
              value={settings.voice.screenShareResolution ?? '1080p'}
              onChange={(e) =>
                void updateSettings((p) => ({
                  ...p,
                  voice: {
                    ...p.voice,
                    screenShareResolution: e.target.value as '720p' | '1080p' | 'source',
                  },
                }))
              }
              options={[
                { value: '720p', label: '720p HD (Düşük Bant Genişliği)' },
                { value: '1080p', label: '1080p Full HD (Önerilen)' },
                { value: 'source', label: 'Kaynak Çözünürlüğü (Kayıpsız)' },
              ]}
            />
            <Select
              label="Kare Hızı (FPS)"
              size="sm"
              aria-label="Ekran paylaşımı kare hızı"
              value={String(settings.voice.screenShareFps ?? 30)}
              onChange={(e) =>
                void updateSettings((p) => ({
                  ...p,
                  voice: {
                    ...p.voice,
                    screenShareFps: Number(e.target.value) as 15 | 30 | 60,
                  },
                }))
              }
              options={[
                { value: '15', label: '15 FPS (Metin & Tasarruf)' },
                { value: '30', label: '30 FPS (Standart Akıcı)' },
                { value: '60', label: '60 FPS (Yüksek Akıcılık)' },
              ]}
            />
          </div>
          <Switch
            label="Paylaşılan Sekme / Sistem Sesini Aktar"
            description="Ekran veya tarayıcı sekmesi paylaşırken mikrofonunla birlikte sekme sesini de yayına ekler."
            checked={settings.voice.screenShareAudio ?? true}
            onChange={(v) =>
              void updateSettings((p) => ({
                ...p,
                voice: { ...p.voice, screenShareAudio: v },
              }))
            }
          />
        </Card>
      </div>
    </div>
  );
}
