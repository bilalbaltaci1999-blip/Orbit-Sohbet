import { Button, Card, RadioGroup, Switch } from '../../design-system';
import { useOrbitSettings } from '../../context/SettingsContext';

interface ChatSettingsProps {
  settings: ReturnType<typeof useOrbitSettings>['settings'];
  updateSettings: ReturnType<typeof useOrbitSettings>['updateSettings'];
}

export function ChatSettings({
  settings,
  updateSettings,
}: ChatSettingsProps) {
  return (
    <div className="space-y-5">
      <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
        <Switch
          label="Sohbette bağlantı olarak paylaşıldığında görselleri göster"
          checked={settings.chat.showLinkedMedia}
          onChange={(v) =>
            void updateSettings((p) => ({
              ...p,
              chat: { ...p.chat, showLinkedMedia: v },
            }))
          }
        />
        <Switch
          label="Doğrudan Orbit'e yüklendiğinde görselleri göster"
          checked={settings.chat.showUploadedMedia}
          onChange={(v) =>
            void updateSettings((p) => ({
              ...p,
              chat: { ...p.chat, showUploadedMedia: v },
            }))
          }
        />
        <Switch
          label="Görsel açıklamaları ile"
          description="Ekran okuyucular için görselleri tanımlamak amacıyla kullanılır."
          checked={settings.chat.showImageDescriptions}
          onChange={(v) =>
            void updateSettings((p) => ({
              ...p,
              chat: { ...p.chat, showImageDescriptions: v },
            }))
          }
        />
        <Switch
          label="Cihaza kaydet"
          checked={settings.chat.saveCameraToDevice}
          onChange={(v) =>
            void updateSettings((p) => ({
              ...p,
              chat: { ...p.chat, saveCameraToDevice: v },
            }))
          }
        />
      </Card>

      <RadioGroup
        label="Video Yüklemeleri"
        value={settings.chat.videoUploadQuality}
        onChange={(v) =>
          void updateSettings((p) => ({
            ...p,
            chat: { ...p.chat, videoUploadQuality: v as typeof p.chat.videoUploadQuality },
          }))
        }
        options={[
          { value: 'best', label: 'En İyi Kalite' },
          { value: 'standard', label: 'Standart (önerilen)' },
          { value: 'saver', label: 'Veri Tasarrufu' },
        ]}
      />

      <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
        <Switch
          label="Veri Tasarrufu Modu"
          checked={settings.chat.dataSaverMode}
          onChange={(v) =>
            void updateSettings((p) => ({
              ...p,
              chat: { ...p.chat, dataSaverMode: v },
            }))
          }
        />
        <Switch
          label="Eklemeleri ve bağlantı ön izlemelerini göster"
          checked={settings.chat.showEmbeds}
          onChange={(v) =>
            void updateSettings((p) => ({
              ...p,
              chat: { ...p.chat, showEmbeds: v },
            }))
          }
        />
        <Switch
          label="Emoji tepkilerini göster"
          checked={settings.chat.showEmojiReactions}
          onChange={(v) =>
            void updateSettings((p) => ({
              ...p,
              chat: { ...p.chat, showEmojiReactions: v },
            }))
          }
        />
        <Switch
          label="Mesajındaki ifadeleri otomatik olarak emojiye dönüştür."
          description="Örneğin :) yazdığında Orbit bunu 🙂 olarak değiştirir."
          checked={settings.chat.autoConvertEmoticons}
          onChange={(v) =>
            void updateSettings((p) => ({
              ...p,
              chat: { ...p.chat, autoConvertEmoticons: v },
            }))
          }
        />
        <Switch
          label="Yazarken emoji önerilerini göster"
          checked={settings.chat.showEmojiSuggestions}
          onChange={(v) =>
            void updateSettings((p) => ({
              ...p,
              chat: { ...p.chat, showEmojiSuggestions: v },
            }))
          }
        />
      </Card>

      <RadioGroup
        label="Spoiler içeriği göster"
        value={settings.chat.spoilerMode}
        onChange={(v) =>
          void updateSettings((p) => ({
            ...p,
            chat: { ...p.chat, spoilerMode: v as typeof p.chat.spoilerMode },
          }))
        }
        options={[
          { value: 'click', label: 'Tıklayınca' },
          { value: 'always', label: 'Her zaman' },
          { value: 'moderated', label: 'Moderasyon yaptığım sunucularda' },
        ]}
      />

      <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
        <Switch
          label="Otomatik tamamlamada çıkartmalar"
          checked={settings.chat.stickersInAutocomplete}
          onChange={(v) =>
            void updateSettings((p) => ({
              ...p,
              chat: { ...p.chat, stickersInAutocomplete: v },
            }))
          }
        />
        <Switch
          label="Mesajlara tepki vermek için çift dokun"
          checked={settings.chat.doubleTapToReact}
          onChange={(v) =>
            void updateSettings((p) => ({
              ...p,
              chat: { ...p.chat, doubleTapToReact: v },
            }))
          }
        />
        <div className="px-4 py-3 flex items-center justify-between">
          <span className="text-sm font-medium text-[var(--orb-text-primary)]">
            Çift dokun tepki emojisi
          </span>
          <div className="flex gap-1.5">
            {['❤️', '🔥', '😂', '🪐'].map((em) => (
              <Button
                key={em}
                variant={settings.chat.doubleTapEmoji === em ? 'primary' : 'secondary'}
                size="sm"
                onClick={() =>
                  void updateSettings((p) => ({
                    ...p,
                    chat: { ...p.chat, doubleTapEmoji: em },
                  }))
                }
              >
                {em}
              </Button>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}
