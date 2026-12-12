import React from 'react';
import { Badge, Button, Card, RadioGroup } from '../../design-system';
import { motion } from 'motion/react';
import { Dices, RotateCcw } from 'lucide-react';
import { useOrbitSettings } from '../../context/SettingsContext';
import { useAuth } from '../../context/AuthContext';

const RANDOM_EMOJIS = ['🪐', '⚡', '✨', '🚀', '🎧', '💜', '🔥', '🎮', '🌙', '💫'];

const TYPING_FORMAT_PRESETS = [
  'yazıyor...',
  'düşünüyor...',
  'yörüngede süzülüyor...',
  'bir fikir paylaşıyor...',
  'hızlıca yazıyor...',
];

interface TypingSettingsProps {
  settings: ReturnType<typeof useOrbitSettings>['settings'];
  profile: NonNullable<ReturnType<typeof useAuth>['profile']>;
  setEmojiSlotIdx: React.Dispatch<React.SetStateAction<number | null>>;
  emojiSlotIdx: number | null;
  updateSettings: ReturnType<typeof useOrbitSettings>['updateSettings'];
  resetTypingSettings: ReturnType<typeof useOrbitSettings>['resetTypingSettings'];
}

export function TypingSettings({
  settings,
  profile,
  setEmojiSlotIdx,
  emojiSlotIdx,
  updateSettings,
  resetTypingSettings,
}: TypingSettingsProps) {
  return (
    <div className="space-y-5">
      <Card padding="lg" surface="dock" className="flex items-center justify-center gap-2.5">
        <span
          className={`inline-flex items-center gap-1 text-base ${
            settings.typing.animation === 'pulse'
              ? 'animate-pulse'
              : settings.typing.animation === 'bounce'
                ? 'animate-bounce'
                : ''
          }`}
        >
          {settings.typing.emojis.map((em, idx) => (
            <motion.span
              key={`${idx}-${settings.typing.animation}`}
              animate={
                settings.typing.animation === 'orbit'
                  ? {
                      y: [0, -4, 0],
                      rotate: [0, 10, -10, 0],
                    }
                  : undefined
              }
              transition={
                settings.typing.animation === 'orbit'
                  ? {
                      duration: 1.4,
                      repeat: Infinity,
                      delay: idx * 0.16,
                      ease: 'easeInOut',
                    }
                  : undefined
              }
            >
              {em}
            </motion.span>
          ))}
        </span>
        <span className="text-sm text-[var(--orb-text-muted)]">
          <strong className="text-[var(--orb-text-primary)]">
            {profile.displayName}
          </strong>{' '}
          {settings.typing.formatText}
        </span>
      </Card>

      <div className="space-y-2">
        <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
          Emojiler
        </p>
        <div className="grid grid-cols-3 gap-2.5">
          {settings.typing.emojis.map((em, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setEmojiSlotIdx(emojiSlotIdx === idx ? null : idx)}
              className={`h-14 rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-dock)] border text-2xl flex items-center justify-center cursor-pointer transition-colors ${
                emojiSlotIdx === idx
                  ? 'border-[var(--orb-accent)] ring-1 ring-[var(--orb-focus-ring)]'
                  : 'border-[var(--orb-border-subtle)] hover:bg-[var(--orb-bg-hover)]'
              }`}
            >
              {em}
            </button>
          ))}
        </div>
        {emojiSlotIdx !== null && (
          <Card padding="sm" surface="dock" className="flex flex-wrap gap-1.5">
            {RANDOM_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => {
                  const next: [string, string, string] = [...settings.typing.emojis];
                  next[emojiSlotIdx] = em;
                  void updateSettings((p) => ({
                    ...p,
                    typing: { ...p.typing, emojis: next },
                  }));
                  setEmojiSlotIdx(null);
                }}
                className="w-10 h-10 rounded-[var(--orb-radius-md)] hover:bg-[var(--orb-bg-hover)] text-lg cursor-pointer"
              >
                {em}
              </button>
            ))}
          </Card>
        )}
      </div>

      <Card padding="md" surface="dock" className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-[var(--orb-text-primary)]">
          Animasyon
        </span>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'none', label: 'Yok' },
              { id: 'pulse', label: 'Nabız' },
              { id: 'orbit', label: 'Yörünge' },
              { id: 'bounce', label: 'Zıplama' },
            ] as const
          ).map((a) => (
            <Button
              key={a.id}
              variant={settings.typing.animation === a.id ? 'primary' : 'secondary'}
              size="sm"
              onClick={() =>
                void updateSettings((p) => ({
                  ...p,
                  typing: { ...p.typing, animation: a.id },
                }))
              }
            >
              {a.label}
            </Button>
          ))}
        </div>
      </Card>

      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
            Biçimlendirme
          </p>
          <Badge tone="accent" size="sm">
            5 YENİ
          </Badge>
        </div>
        <RadioGroup
          value={settings.typing.formatText}
          onChange={(txt) =>
            void updateSettings((p) => ({
              ...p,
              typing: { ...p.typing, formatText: txt },
            }))
          }
          options={TYPING_FORMAT_PRESETS.map((txt) => ({ value: txt, label: txt }))}
        />
      </div>

      <div className="space-y-2">
        <Button
          variant="secondary"
          size="lg"
          fullWidth
          leftIcon={Dices}
          onClick={() => {
            const pick = () =>
              RANDOM_EMOJIS[Math.floor(Math.random() * RANDOM_EMOJIS.length)];
            const randTxt =
              TYPING_FORMAT_PRESETS[
                Math.floor(Math.random() * TYPING_FORMAT_PRESETS.length)
              ];
            const animChoices = ['pulse', 'orbit', 'bounce'] as const;
            const randAnim = animChoices[Math.floor(Math.random() * animChoices.length)];
            void updateSettings((p) => ({
              ...p,
              typing: {
                emojis: [pick(), pick(), pick()],
                animation: randAnim,
                formatText: randTxt,
              },
            }));
          }}
        >
          Beni Şaşırt
        </Button>
        <Button
          variant="ghost"
          size="lg"
          fullWidth
          leftIcon={RotateCcw}
          onClick={() => void resetTypingSettings()}
        >
          Sıfırla
        </Button>
      </div>
    </div>
  );
}
