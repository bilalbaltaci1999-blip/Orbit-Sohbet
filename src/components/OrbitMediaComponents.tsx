import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  Link2,
  Pause,
  Play,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Button, Card, Icon, IconButton, Input } from '../design-system';
import {
  EMOJI_CATEGORIES,
  loadRecentEmojis,
  recordRecentEmoji,
  searchOrbitEmojis,
  type EmojiCategoryId,
} from '../lib/orbitEmojiCatalog';
import {
  findGifPresetByUrl,
  GIF_CATEGORIES,
  isGifProtocolUrl,
  ORBIT_GIF_CATALOG,
  searchOrbitGifs,
  type GifCategoryId,
  type OrbitGifPreset,
} from '../lib/orbitGifCatalog';
import { formatAudioDuration, validateAttachmentPayload } from '../lib/orbitValidation';
import { ORBIT_STICKERS } from '../lib/orbitStickers';
import type { ServerEmojiItem } from '../lib/orbitTypes';
import { OrbitFoxMascot } from './OrbitFoxMascot';
import { OrbitSearchEmptyState } from './OrbitStateViews';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export function OrbitAnimatedGif({
  url,
  name,
  compact = false,
  onClick,
}: {
  url: string;
  name?: string;
  compact?: boolean;
  onClick?: () => void;
}) {
  const shouldReduceMotion = useReducedMotion();
  const preset = findGifPresetByUrl(url);

  if (!preset && !isGifProtocolUrl(url)) {
    return (
      <div
        onClick={onClick}
        className={`relative overflow-hidden rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-primary)] ${
          compact ? 'h-24 w-full' : 'max-w-[300px]'
        } ${onClick ? 'cursor-pointer' : ''}`}
      >
        <img
          src={url}
          alt={name || 'Paylaşılan GIF'}
          referrerPolicy="no-referrer"
          className={`w-full ${compact ? 'h-24 object-cover' : 'max-h-[240px] object-cover'}`}
        />
        <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded-[var(--orb-radius-sm)] bg-[var(--orb-backdrop)] text-[10px] font-bold tracking-wider text-white">
          GIF
        </span>
      </div>
    );
  }

  const item: OrbitGifPreset = preset || ORBIT_GIF_CATALOG[0];
  const barHeights = [36, 74, 52, 92, 64, 82, 46];

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      style={{
        backgroundImage: `linear-gradient(135deg, ${item.accentFrom}, ${item.accentTo})`,
      }}
      className={`relative overflow-hidden rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] select-none shadow-[var(--orb-shadow-2)] ${
        compact ? 'h-24 w-full p-2.5' : 'w-full max-w-[280px] h-40 p-3.5'
      } ${onClick ? 'cursor-pointer hover:brightness-110 transition-[filter]' : ''}`}
    >
      <motion.div
        aria-hidden="true"
        animate={
          shouldReduceMotion
            ? undefined
            : {
                scale: [1, 1.08, 1],
                rotate: [0, 6, 0],
              }
        }
        transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -right-8 -top-8 w-36 h-36 rounded-full border border-white/25 bg-white/10 pointer-events-none"
      />
      <motion.div
        aria-hidden="true"
        animate={
          shouldReduceMotion
            ? undefined
            : {
                scale: [1.05, 0.94, 1.05],
                x: [0, 8, 0],
              }
        }
        transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -left-6 -bottom-8 w-28 h-28 rounded-full border border-white/20 bg-black/15 pointer-events-none"
      />

      <div className="relative z-10 h-full flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="px-1.5 py-0.5 rounded bg-black/45 text-[10px] font-bold tracking-wider text-white">
            GIF
          </span>
          <span className="text-[10px] font-bold tracking-wider text-white/90 uppercase">
            {item.badgeText}
          </span>
        </div>

        <div className="flex items-center justify-center my-auto">
          {item.motif === 'pulse' ? (
            <div className="flex items-end gap-1 h-9">
              {barHeights.map((h, idx) => (
                <motion.span
                  key={idx}
                  animate={
                    shouldReduceMotion
                      ? undefined
                      : {
                          scaleY: [0.45, 1, 0.55],
                        }
                  }
                  transition={{
                    duration: 0.9,
                    repeat: Infinity,
                    delay: idx * 0.1,
                    ease: 'easeInOut',
                  }}
                  style={{ height: `${Math.round((h / 100) * (compact ? 24 : 34))}px` }}
                  className="w-1.5 rounded-full bg-white/90 origin-bottom"
                />
              ))}
            </div>
          ) : item.motif === 'rocket' ? (
            <motion.span
              animate={
                shouldReduceMotion
                  ? undefined
                  : {
                      y: [3, -5, 3],
                      x: [-2, 3, -2],
                      rotate: [-4, 4, -4],
                    }
              }
              transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
              className={compact ? 'text-2xl' : 'text-4xl'}
            >
              {item.emojiLead}
            </motion.span>
          ) : item.motif === 'radar' ? (
            <div className="relative flex items-center justify-center">
              {!shouldReduceMotion && (
                <motion.span
                  animate={{ scale: [0.7, 1.65], opacity: [0.7, 0] }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: 'easeOut' }}
                  className="absolute w-10 h-10 rounded-full border-2 border-white/75"
                />
              )}
              <span className={compact ? 'text-2xl' : 'text-4xl'}>{item.emojiLead}</span>
            </div>
          ) : (
            <motion.span
              animate={
                shouldReduceMotion
                  ? undefined
                  : {
                      scale: [1, 1.16, 0.96, 1],
                      rotate: [0, -6, 6, 0],
                    }
              }
              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
              className={compact ? 'text-2xl' : 'text-4xl'}
            >
              {item.emojiLead}
            </motion.span>
          )}
        </div>

        <div className="min-w-0">
          <p className={`${compact ? 'text-xs' : 'text-xs'} font-bold text-white truncate`}>
            {name || item.title}
          </p>
          {!compact && <p className="text-[11px] text-white/80 truncate">{item.subtitle}</p>}
        </div>
      </div>
    </div>
  );
}

const DEFAULT_WAVEFORM = [
  24, 42, 68, 54, 88, 72, 40, 62, 92, 58, 44, 76, 84, 48, 36, 70, 94, 66, 52, 78, 42, 60, 82, 46,
  34, 58, 44, 28,
];

export function OrbitVoicePlayer({
  url,
  durationSec,
  waveform,
  name,
}: {
  url: string;
  durationSec: number;
  waveform?: number[];
  name?: string;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(Math.max(1, durationSec || 1));
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1);
  const [audioError, setAudioError] = useState(false);

  const bars = useMemo(
    () => (waveform && waveform.length >= 8 ? waveform.slice(0, 32) : DEFAULT_WAVEFORM),
    [waveform]
  );

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = playbackRate;
  }, [playbackRate]);

  useEffect(() => {
    const el = audioRef.current;
    return () => {
      if (el) {
        el.pause();
      }
    };
  }, []);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    setAudioError(false);
    if (playing) {
      el.pause();
      setPlaying(false);
      return;
    }
    try {
      await el.play();
      setPlaying(true);
    } catch {
      setAudioError(true);
      setPlaying(false);
    }
  };

  const handleSeekRatio = (ratio: number) => {
    const el = audioRef.current;
    if (!el || !totalDuration) return;
    const target = Math.max(0, Math.min(totalDuration, ratio * totalDuration));
    el.currentTime = target;
    setCurrentTime(target);
  };

  const progressRatio = totalDuration > 0 ? Math.min(1, currentTime / totalDuration) : 0;

  return (
    <Card padding="sm" surface="dock" className="w-full max-w-[340px] space-y-2">
      <audio
        ref={audioRef}
        src={url}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setTotalDuration(Math.round(d));
          }
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onError={() => {
          setAudioError(true);
          setPlaying(false);
        }}
      />

      <div className="flex items-center gap-3">
        <IconButton
          icon={playing ? Pause : Play}
          tone="primary"
          size="md"
          label={playing ? 'Sesli mesajı duraklat' : 'Sesli mesajı oynat'}
          onClick={() => void togglePlay()}
          className="rounded-full"
        />

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center gap-[3px] h-7" role="group" aria-label="Ses dalgası">
            {bars.map((amp, idx) => {
              const barRatio = (idx + 0.5) / bars.length;
              const active = barRatio <= progressRatio;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSeekRatio(idx / bars.length)}
                  aria-label={`${Math.round((idx / bars.length) * 100)}% konumuna atla`}
                  style={{ height: `${Math.max(20, Math.min(100, amp))}%` }}
                  className={`flex-1 min-w-[3px] rounded-full transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--orb-accent-text)]'
                      : playing
                        ? 'bg-[var(--orb-border-strong)]'
                        : 'bg-[var(--orb-bg-input)] hover:bg-[var(--orb-border-strong)]'
                  }`}
                />
              );
            })}
          </div>

          <div className="flex items-center justify-between text-xs text-[var(--orb-text-muted)] tabular-nums">
            <span className="inline-flex items-center gap-1 truncate">
              <Icon icon={Volume2} size="xs" tone="accent" className="shrink-0" />
              <span className="truncate">{name || 'Sesli Mesaj'}</span>
            </span>
            <span className="shrink-0">
              {formatAudioDuration(playing || currentTime > 0 ? currentTime : totalDuration)} /{' '}
              {formatAudioDuration(totalDuration)}
            </span>
          </div>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() =>
            setPlaybackRate((prev) => (prev === 1 ? 1.5 : prev === 1.5 ? 2 : 1))
          }
          title="Oynatma hızı"
          className="tabular-nums"
        >
          {playbackRate}x
        </Button>
      </div>

      {audioError && (
        <p className="text-xs text-[var(--orb-danger-text)]">
          Ses dosyası bu tarayıcıda oynatılamadı.
        </p>
      )}
    </Card>
  );
}

export function OrbitMediaPicker({
  mode,
  allowGifTab = true,
  allowStickerTab = true,
  allowCustomTokens = true,
  serverEmojis = [],
  onSwitchTab,
  onSelectEmoji,
  onSelectSticker,
  onSelectGif,
  onClose,
}: {
  mode: 'emoji' | 'sticker' | 'gif';
  allowGifTab?: boolean;
  allowStickerTab?: boolean;
  allowCustomTokens?: boolean;
  serverEmojis?: ServerEmojiItem[];
  onSwitchTab?: (tab: 'emoji' | 'sticker' | 'gif') => void;
  onSelectEmoji: (emoji: string) => void;
  onSelectSticker?: (stickerToken: string, label: string) => void;
  onSelectGif?: (gif: { url: string; name: string }) => void;
  onClose: () => void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [emojiCategory, setEmojiCategory] = useState<EmojiCategoryId | 'server'>('all');
  const [gifCategory, setGifCategory] = useState<GifCategoryId>('all');
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => loadRecentEmojis());
  const [customGifOpen, setCustomGifOpen] = useState(false);
  const [customGifUrl, setCustomGifUrl] = useState('');
  const [customGifError, setCustomGifError] = useState<string | null>(null);

  const filteredServerEmojis = useMemo(() => {
    if (!allowCustomTokens || serverEmojis.length === 0) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return serverEmojis;
    return serverEmojis.filter((e) => e.name.toLowerCase().includes(q));
  }, [allowCustomTokens, serverEmojis, searchQuery]);

  const emojis = useMemo(
    () =>
      emojiCategory === 'server'
        ? []
        : searchOrbitEmojis(searchQuery, emojiCategory, recentEmojis),
    [searchQuery, emojiCategory, recentEmojis]
  );

  const stickers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return ORBIT_STICKERS;
    return ORBIT_STICKERS.filter(
      (s) =>
        s.label.toLowerCase().includes(q) ||
        s.caption.toLowerCase().includes(q) ||
        s.keywords.some((k) => k.includes(q))
    );
  }, [searchQuery]);

  const gifs = useMemo(
    () => searchOrbitGifs(searchQuery, gifCategory),
    [searchQuery, gifCategory]
  );

  const handlePickEmoji = (emoji: string) => {
    const updated = recordRecentEmoji(emoji);
    setRecentEmojis(updated);
    onSelectEmoji(emoji);
  };

  const handleApplyCustomGif = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSelectGif) return;
    const clean = customGifUrl.trim();
    const err = validateAttachmentPayload({ type: 'gif', url: clean });
    if (err) {
      setCustomGifError(err);
      return;
    }
    setCustomGifError(null);
    onSelectGif({ url: clean, name: 'Bağlantılı GIF' });
    setCustomGifUrl('');
    setCustomGifOpen(false);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 6, scale: 0.98 }}
      transition={{ duration: 0.16, ease: EASE_OUT }}
      className="bg-[var(--orb-bg-surface)] rounded-[var(--orb-radius-xl)] border border-[var(--orb-border-strong)] shadow-[var(--orb-shadow-4)] w-full sm:w-[390px] overflow-hidden z-[var(--orb-z-popover)]"
    >
      <div className="px-3 pt-3 pb-2 border-b border-[var(--orb-divider)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto">
          <Button
            variant={mode === 'emoji' ? 'primary' : 'ghost'}
            size="sm"
            onClick={() => {
              setSearchQuery('');
              onSwitchTab?.('emoji');
            }}
          >
            😊 Emojiler
          </Button>
          {allowStickerTab && (
            <Button
              variant={mode === 'sticker' ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => {
                setSearchQuery('');
                onSwitchTab?.('sticker');
              }}
            >
              🦊 Çıkartma
            </Button>
          )}
          {allowGifTab && (
            <Button
              variant={mode === 'gif' ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => {
                setSearchQuery('');
                onSwitchTab?.('gif');
              }}
            >
              🎞️ GIF
            </Button>
          )}
        </div>
        <IconButton icon={X} label="Seçiciyi kapat" size="sm" onClick={onClose} />
      </div>

      <div className="p-3 pb-2 space-y-2.5">
        <Input
          type="text"
          size="sm"
          autoFocus
          leftIcon={Search}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={
            mode === 'emoji'
              ? 'Emoji ara (kalp, gülme, uzay, ateş...)'
              : mode === 'sticker'
                ? 'Tilki çıkartması ara (mutlu, üzgün, şaşkın...)'
                : 'GIF ara (kutlama, gg, roket, kahve...)'
          }
          rightElement={
            searchQuery ? (
              <IconButton
                icon={X}
                label="Aramayı temizle"
                size="sm"
                onClick={() => setSearchQuery('')}
              />
            ) : undefined
          }
        />

        {mode === 'emoji' ? (
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setEmojiCategory('recent')}
              className={`px-2.5 py-1 rounded-[var(--orb-radius-sm)] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                emojiCategory === 'recent'
                  ? 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)]'
                  : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
              }`}
            >
              Son
            </button>
            {allowCustomTokens && serverEmojis.length > 0 && (
              <button
                type="button"
                onClick={() => setEmojiCategory('server')}
                className={`px-2.5 py-1 rounded-[var(--orb-radius-sm)] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  emojiCategory === 'server'
                    ? 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)]'
                    : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                }`}
              >
                Sunucu ({serverEmojis.length})
              </button>
            )}
            {EMOJI_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setEmojiCategory(cat.id)}
                className={`px-2.5 py-1 rounded-[var(--orb-radius-sm)] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  emojiCategory === cat.id
                    ? 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)]'
                    : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        ) : mode === 'sticker' ? (
          <p className="text-[11px] font-medium text-[var(--orb-text-muted)] px-0.5">
            Orbit Tilki Çıkartma Paketi · Sohbette göndermek için dokun
          </p>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {GIF_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setGifCategory(cat.id)}
                  className={`px-2.5 py-1 rounded-[var(--orb-radius-sm)] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    gifCategory === cat.id
                      ? 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)]'
                      : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
            <IconButton
              icon={Link2}
              tone="secondary"
              size="sm"
              label="Harici https:// GIF bağlantısı yapıştır"
              onClick={() => setCustomGifOpen((v) => !v)}
            />
          </div>
        )}

        {mode === 'gif' && customGifOpen && onSelectGif && (
          <form onSubmit={handleApplyCustomGif} className="space-y-1.5 pt-1">
            <div className="flex items-center gap-1.5">
              <Input
                type="url"
                size="sm"
                value={customGifUrl}
                onChange={(e) => setCustomGifUrl(e.target.value)}
                placeholder="https://... (GIF bağlantısı yapıştır)"
              />
              <Button type="submit" variant="primary" size="sm">
                Ekle
              </Button>
            </div>
            {customGifError && (
              <p className="text-xs text-[var(--orb-danger-text)]">{customGifError}</p>
            )}
          </form>
        )}
      </div>

      <div className="px-3 pb-3 max-h-64 overflow-y-auto orbit-scroll">
        {mode === 'emoji' ? (
          emojis.length === 0 && filteredServerEmojis.length === 0 ? (
            <OrbitSearchEmptyState
              compact
              query={searchQuery}
              onClear={searchQuery ? () => setSearchQuery('') : undefined}
            />
          ) : (
            <div className="space-y-3">
              {(emojiCategory === 'server' || emojiCategory === 'all') &&
                filteredServerEmojis.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)] px-1">
                      Sunucu Emojileri
                    </p>
                    <div className="grid grid-cols-8 gap-1">
                      {filteredServerEmojis.map((em) => (
                        <button
                          key={em.id}
                          type="button"
                          onClick={() => onSelectEmoji(`:${em.name}:`)}
                          title={`:${em.name}:`}
                          aria-label={`:${em.name}:`}
                          className="h-9 rounded-[var(--orb-radius-md)] hover:bg-[var(--orb-bg-hover)] active:scale-90 flex items-center justify-center transition-transform cursor-pointer p-1"
                        >
                          <img
                            src={em.imageUrl}
                            alt={`:${em.name}:`}
                            className="w-6 h-6 object-contain rounded-[var(--orb-radius-xs)]"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

              {emojis.length > 0 && (
                <div className="grid grid-cols-8 gap-1">
                  {emojis.map((item) => (
                    <button
                      key={item.emoji}
                      type="button"
                      onClick={() => handlePickEmoji(item.emoji)}
                      title={item.name}
                      aria-label={item.name}
                      className="h-9 rounded-[var(--orb-radius-md)] hover:bg-[var(--orb-bg-hover)] active:scale-90 text-xl flex items-center justify-center transition-transform cursor-pointer"
                    >
                      {item.emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        ) : mode === 'sticker' ? (
          stickers.length === 0 ? (
            <OrbitSearchEmptyState
              compact
              query={searchQuery}
              onClear={searchQuery ? () => setSearchQuery('') : undefined}
            />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {stickers.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    if (onSelectSticker) {
                      onSelectSticker(st.token, st.label);
                    } else {
                      onSelectEmoji(st.token);
                    }
                  }}
                  className={`rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-gradient-to-br ${st.accentBg} hover:border-[var(--orb-accent)] p-2.5 flex flex-col items-center gap-1 transition-all active:scale-95 cursor-pointer`}
                >
                  <OrbitFoxMascot pose={st.pose} size="md" />
                  <span className="text-xs font-bold text-[var(--orb-text-primary)] leading-tight">
                    {st.label}
                  </span>
                  <span className="text-[10px] text-[var(--orb-text-muted)]">
                    {st.caption}
                  </span>
                </button>
              ))}
            </div>
          )
        ) : gifs.length === 0 ? (
          <OrbitSearchEmptyState
            compact
            query={searchQuery}
            onClear={searchQuery ? () => setSearchQuery('') : undefined}
          />
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {gifs.map((preset) => (
              <OrbitAnimatedGif
                key={preset.id}
                url={preset.url}
                name={preset.title}
                compact
                onClick={() => onSelectGif?.({ url: preset.url, name: preset.title })}
              />
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}

export function OrbitImageLightbox({
  image,
  onClose,
}: {
  image: { url: string; name?: string } | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!image) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [image, onClose]);

  return (
    <AnimatePresence>
      {image && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[var(--orb-z-tooltip)] bg-[var(--orb-backdrop)] backdrop-blur-sm flex flex-col items-center justify-center p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label={image.name || 'Fotoğraf önizlemesi'}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl flex items-center justify-between gap-3 pb-3 text-[var(--orb-text-primary)]"
          >
            <p className="text-sm font-medium truncate">{image.name || 'Fotoğraf'}</p>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={image.url}
                download={image.name || 'orbit-gorsel.webp'}
                className="px-3 py-1.5 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-surface)] hover:bg-[var(--orb-bg-hover)] border border-[var(--orb-border-subtle)] text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <Icon icon={Download} size="xs" />
                <span>İndir</span>
              </a>
              {image.url.startsWith('https://') && (
                <a
                  href={image.url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-surface)] hover:bg-[var(--orb-bg-hover)] border border-[var(--orb-border-subtle)] text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                >
                  <Icon icon={ExternalLink} size="xs" />
                  <span>Aç</span>
                </a>
              )}
              <IconButton
                icon={X}
                tone="secondary"
                size="sm"
                label="Görseli kapat"
                onClick={onClose}
              />
            </div>
          </div>

          <motion.img
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            src={image.url}
            alt={image.name || 'Paylaşılan fotoğraf'}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[80vh] max-w-full rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] object-contain shadow-[var(--orb-shadow-4)]"
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
