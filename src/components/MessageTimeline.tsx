import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  BarChart3,
  Bell,
  Check,
  CheckCheck,
  ChevronRight,
  Clock,
  Copy,
  CornerUpLeft,
  Crown,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Flag,
  Forward,
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  MessageSquare,
  Mic,
  MoreHorizontal,
  Paperclip,
  Pause,
  Pin,
  Play,
  Plus,
  Rocket,
  RotateCcw,
  Search,
  Send,
  Shield,
  Smile,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { apiFetch, ApiError, resolveMediaUrl, uploadFilesWithProgress } from '../client/api.ts';
import { useAuth } from '../client/AuthContext.tsx';
import { syncReadCursorToFirestore } from '../client/firebase.ts';
import { useToast } from '../client/ToastContext.tsx';
import { wsClient } from '../client/wsClient.ts';
import { CHAT_EFFECT_CATALOG, type ActivityTypeKey, type AvatarFrameKey, type BadgeKey, type OrbitBadge } from '../shared/badges.ts';
import { EMOJI_CATEGORIES, searchEmojis, type EmojiCategoryKey } from '../shared/emojis.ts';
import { SLASH_COMMANDS } from '../shared/templates.ts';
import type { ChatMessage, MessageReadReceipt, PollData, Role, ServerEmoji, UserProfile } from '../shared/types.ts';
import { BotBadge } from './BotBadge.tsx';
import { UserAvatar } from './UserAvatar.tsx';

const GIF_CATEGORIES: Array<{ key: string; label: string }> = [
  { key: 'all', label: 'Tümü' },
  { key: 'reactions', label: 'Tepki' },
  { key: 'celebrate', label: 'Kutlama' },
  { key: 'cosmic', label: 'Kozmik' },
  { key: 'gaming', label: 'Oyun' },
  { key: 'tech', label: 'Teknoloji' },
];

const QUICK_EMOJIS = ['👍', '❤️', '🔥', '😂', '🎉', '👀', '🚀', '✅', '👏', '😮', '🤔', '💯', '🙏', '⚡', '💜', '💎'];

const ORBIT_STICKER_PRESETS: Array<{ id: string; keyword: string; emoji: string; label: string }> = [
  { id: 'nova', keyword: 'nova', emoji: '🪐', label: 'Orbit Nova' },
  { id: 'gg', keyword: 'gg', emoji: '🎮', label: 'GG Oyunu' },
  { id: 'ates', keyword: 'ates', emoji: '🔥', label: 'Seri Ateşi' },
  { id: 'tac', keyword: 'tac', emoji: '👑', label: 'Kurucu Tacı' },
  { id: 'kalp', keyword: 'kalp', emoji: '💜', label: 'Orbit Kalp' },
  { id: 'roket', keyword: 'roket', emoji: '🚀', label: 'Uçuşa Geç' },
];

function convertEmoticonText(text: string): string {
  return text
    .replace(/(^|\s):-?\)(?=$|\s)/g, '$1😊')
    .replace(/(^|\s):-?D(?=$|\s)/g, '$1😃')
    .replace(/(^|\s);-?\)(?=$|\s)/g, '$1😉')
    .replace(/(^|\s):-?\((?=$|\s)/g, '$1😢')
    .replace(/(^|\s):-?P(?=$|\s)/gi, '$1😛')
    .replace(/(^|\s)<3(?=$|\s)/g, '$1❤️')
    .replace(/(^|\s):-?o(?=$|\s)/gi, '$1😮')
    .replace(/(^|\s):\/(?=$|\s)/g, '$1😕');
}

const MESSAGE_REPORT_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'Spam / Reklam', label: 'Spam veya İstenmeyen Reklam' },
  { id: 'Taciz / Zorbalık', label: 'Taciz, Hakaret veya Zorbalık' },
  { id: 'Nefret Söylemi', label: 'Nefret Söylemi veya Ayrımcılık' },
  { id: 'Uygunsuz İçerik', label: 'Uygunsuz / NSFW İçerik' },
  { id: 'Dolandırıcılık / Kimlik Avı', label: 'Dolandırıcılık veya Zararlı Bağlantı' },
  { id: 'Sunucu Kural İhlali', label: 'Topluluk Kuralları İhlali' },
];

interface UploadedAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
}

interface LinkPreviewData {
  url: string;
  domain: string;
  title: string;
  description: string;
}

interface Props {
  mode: 'channel' | 'dm';
  targetId: string;
  serverId?: string;
  channelName?: string;
  isLocked?: boolean;
  slowmodeSeconds?: number;
  canManageChannels?: boolean;
  canSend?: boolean;
  canAttachFiles?: boolean;
  canPin?: boolean;
  canDeleteOthers?: boolean;
  canEditOthers?: boolean;
  mentionCandidates?: UserProfile[];
  mentionableRoles?: Role[];
  memberRoleColors?: Record<string, string>;
  serverEmojis?: ServerEmoji[];
  serverOwnerId?: string;
  serverBadgeLabel?: string;
  serverBadgeColor?: string;
  onChannelUpdated?: () => void;
  onOpenBotProfile?: () => void;
  onOpenProfile: (userId: string) => void;
  onOpenThread?: (threadId: string) => void;
  onForwardMessage?: (message: ChatMessage) => void;
  onMessagesRead?: (targetId: string) => void;
}

function parseUtcMs(iso: string): number {
  const normalized = iso.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso.replace(' ', 'T')}Z`;
  const t = new Date(normalized).getTime();
  return Number.isNaN(t) ? 0 : t;
}

function formatTime(iso: string): string {
  const ms = parseUtcMs(iso);
  if (!ms) return '';
  return new Date(ms).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

function formatFullDateTime(iso: string): string {
  const ms = parseUtcMs(iso);
  if (!ms) return '';
  return new Date(ms).toLocaleString('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isSameCalendarDay(aIso: string, bIso: string): boolean {
  const aMs = parseUtcMs(aIso);
  const bMs = parseUtcMs(bIso);
  if (!aMs || !bMs) return true;
  const a = new Date(aMs);
  const b = new Date(bMs);
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function formatDateDivider(iso: string): string {
  const ms = parseUtcMs(iso);
  if (!ms) return '';
  const d = new Date(ms);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  ) {
    return 'Bugün';
  }
  if (
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate()
  ) {
    return 'Dün';
  }
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function extractFirstUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s<>"']+/i);
  return match ? match[0] : null;
}

function extractGifUrl(text: string): string | null {
  const localMatch = text.match(/(?:^|\s)(\/gifs\/[a-z0-9_-]+\.gif)(?=$|\s)/i);
  if (localMatch) return localMatch[1];
  const remoteMatch = text.match(/https?:\/\/[^\s<>"']+\.(?:gif|webp)(?:\?[^\s<>"']*)?/i);
  return remoteMatch ? remoteMatch[0] : null;
}

function highlightCodeLine(line: string, lineIdx: number): React.ReactNode {
  const tokenRegex = /(\/\/.*$|#.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:const|let|var|function|return|if|else|for|while|import|export|from|type|interface|async|await|try|catch|class|new|true|false|null|undefined|def|elif|SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|JOIN)\b|\b\d+(?:\.\d+)?\b)/g;
  const nodes: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = tokenRegex.exec(line)) !== null) {
    if (m.index > last) nodes.push(line.slice(last, m.index));
    const tok = m[0];
    let cls = 'text-slate-100';
    if (tok.startsWith('//') || tok.startsWith('#')) {
      cls = 'text-slate-500 italic';
    } else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith('`')) {
      cls = 'text-emerald-300';
    } else if (/^\d/.test(tok)) {
      cls = 'text-amber-300';
    } else {
      cls = 'text-fuchsia-300 font-medium';
    }
    nodes.push(
      <span key={`${lineIdx}-${k++}`} className={cls}>
        {tok}
      </span>
    );
    last = tokenRegex.lastIndex;
  }
  if (last < line.length) nodes.push(line.slice(last));
  return nodes.length > 0 ? nodes : '\u00A0';
}

function CodeBlockCard({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const lines = code.split('\n');

  const handleCopy = () => {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="my-2 rounded-xl overflow-hidden border border-[#29293D] bg-[#0B0B12] text-[#F8FAFC] max-w-2xl">
      <div className="px-3 py-1.5 bg-[#151522] border-b border-[#29293D] flex items-center justify-between text-[11px]">
        <span className="font-mono text-[#C084FC] uppercase tracking-wider">{lang || 'kod'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-[#A1A1B5] hover:text-white transition-colors"
        >
          {copied ? <Check className="w-3 h-3 text-[#22C55E]" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'Kopyalandı' : 'Kopyala'}</span>
        </button>
      </div>
      <pre className="p-3 font-mono text-xs overflow-x-auto leading-relaxed">
        <code>
          {lines.map((line, i) => (
            <div key={i}>{highlightCodeLine(line, i)}</div>
          ))}
        </code>
      </pre>
    </div>
  );
}

function VoiceNotePlayer({ url, fileName }: { url: string; fileName: string }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState<1 | 1.5 | 2>(1);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.playbackRate = rate;
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const cycleRate = () => {
    const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  const fmt = (sec: number) => {
    if (!Number.isFinite(sec) || sec <= 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#151522] w-72 max-w-full">
      <audio
        ref={audioRef}
        src={url}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onTimeUpdate={() => setCurrentTime(audioRef.current?.currentTime || 0)}
        onLoadedMetadata={() => setDuration(audioRef.current?.duration || 0)}
      />
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? 'Duraklat' : 'Oynat'}
        className="w-8 h-8 rounded-full bg-[#7C3AED] hover:bg-[#6D28D9] text-white flex items-center justify-center shrink-0 transition-colors"
      >
        {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
      </button>
      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium truncate text-slate-700 dark:text-[#F8FAFC]">
            {fileName || 'Sesli Not'}
          </span>
          <span className="text-[10px] font-mono text-slate-400 dark:text-[#A1A1B5] tabular-nums shrink-0">
            {fmt(currentTime)} / {fmt(duration)}
          </span>
        </div>
        <div
          onClick={(e) => {
            const el = audioRef.current;
            if (!el || !duration) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            el.currentTime = ratio * duration;
          }}
          className="h-1.5 rounded-full bg-slate-200 dark:bg-[#19192A] cursor-pointer overflow-hidden"
        >
          <div className="h-full bg-[#A855F7] transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <button
        type="button"
        onClick={cycleRate}
        className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#19192A] text-[10px] font-mono font-bold text-[#C084FC] shrink-0"
      >
        {rate}x
      </button>
    </div>
  );
}

function SpoilerText({ text, alwaysReveal }: { text: string; alwaysReveal: boolean }) {
  const [revealed, setRevealed] = useState(alwaysReveal);
  useEffect(() => {
    if (alwaysReveal) setRevealed(true);
  }, [alwaysReveal]);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (!alwaysReveal) setRevealed((prev) => !prev);
      }}
      title={revealed ? 'Spoiler içeriği' : 'Spoiler içeriğini görmek için dokun'}
      className={`inline px-1.5 py-0.5 rounded-md transition-all ${
        revealed
          ? 'bg-slate-200/80 dark:bg-[#24243B] text-slate-900 dark:text-[#F8FAFC]'
          : 'bg-slate-800 dark:bg-[#29293D] text-transparent select-none hover:bg-slate-700 dark:hover:bg-[#343450]'
      }`}
    >
      {text}
    </button>
  );
}

function renderInlineTokens(
  segment: string,
  mentionMap: Map<string, UserProfile>,
  roleMentionMap: Map<string, Role>,
  emojiMap: Map<string, ServerEmoji>,
  onOpenProfile: (userId: string) => void,
  keyPrefix: string,
  alwaysRevealSpoilers = false
): React.ReactNode[] {
  const escapedRoleNames = Array.from(roleMentionMap.keys())
    .sort((a, b) => b.length - a.length)
    .map((n) => `@${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
  const roleBranch = escapedRoleNames.length > 0 ? `${escapedRoleNames.join('|')}|` : '';
  const tokenRegex = new RegExp(
    `(\\|\\|[^|\\n]+\\|\\||\\*\\*[^*]+\\*\\*|\\*[^*\\n]+\\*|\`[^\`\\n]+\`|${roleBranch}@[a-zA-Z0-9_.-]{2,32}|:[a-z0-9_]{2,24}:|https?:\\/\\/[^\\s<>"']+)`,
    'gi'
  );
  const parts: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = tokenRegex.exec(segment)) !== null) {
    if (match.index > lastIdx) {
      parts.push(segment.slice(lastIdx, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${partIdx++}`;

    if (token.startsWith('||') && token.endsWith('||') && token.length > 4) {
      parts.push(<SpoilerText key={key} text={token.slice(2, -2)} alwaysReveal={alwaysRevealSpoilers} />);
    } else if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      parts.push(
        <strong key={key} className="font-semibold text-slate-900 dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      parts.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      parts.push(
        <code
          key={key}
          className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-[#19192A] font-mono text-[12px] text-[#7C3AED] dark:text-[#C084FC]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith(':') && token.endsWith(':')) {
      const emojiName = token.slice(1, -1);
      const customEmoji = emojiMap.get(emojiName);
      if (customEmoji) {
        parts.push(
          <img
            key={key}
            src={resolveMediaUrl(customEmoji.url) || customEmoji.url}
            alt={`:${customEmoji.name}:`}
            title={`:${customEmoji.name}:`}
            className="inline-block w-5 h-5 object-contain align-text-bottom mx-0.5"
          />
        );
      } else {
        parts.push(token);
      }
    } else if (token.startsWith('@')) {
      const targetKey = token.slice(1).toLowerCase();
      const matchedRole = roleMentionMap.get(targetKey);
      const user = mentionMap.get(targetKey);
      if (matchedRole) {
        parts.push(
          <span
            key={key}
            style={{
              backgroundColor: `${matchedRole.color || '#7C3AED'}22`,
              color: matchedRole.color || '#C084FC',
              borderColor: `${matchedRole.color || '#7C3AED'}44`,
            }}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md border font-semibold text-[13px]"
          >
            {matchedRole.icon && <span>{matchedRole.icon}</span>}
            <span>@{matchedRole.name}</span>
          </span>
        );
      } else if (user) {
        parts.push(
          <button
            key={key}
            type="button"
            onClick={() => onOpenProfile(user.userId)}
            className="px-1 rounded bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C084FC] hover:bg-[#7C3AED]/25 font-medium"
          >
            @{user.username}
          </button>
        );
      } else {
        parts.push(
          <span key={key} className="px-1 rounded bg-[#7C3AED]/10 text-[#C084FC] font-medium">
            {token}
          </span>
        );
      }
    } else if (token.startsWith('http://') || token.startsWith('https://')) {
      parts.push(
        <a
          key={key}
          href={token}
          target="_blank"
          rel="noreferrer"
          className="text-[#7C3AED] dark:text-[#38BDF8] hover:underline break-all"
        >
          {token}
        </a>
      );
    } else {
      parts.push(token);
    }

    lastIdx = tokenRegex.lastIndex;
  }

  if (lastIdx < segment.length) {
    parts.push(segment.slice(lastIdx));
  }
  return parts;
}

function FormattedMessageContent({
  content,
  mentionMap,
  roleMentionMap,
  emojiMap,
  onOpenProfile,
  edited,
  dimmed,
  alwaysRevealSpoilers = false,
}: {
  content: string;
  mentionMap: Map<string, UserProfile>;
  roleMentionMap: Map<string, Role>;
  emojiMap: Map<string, ServerEmoji>;
  onOpenProfile: (userId: string) => void;
  edited: boolean;
  dimmed: boolean;
  alwaysRevealSpoilers?: boolean;
}) {
  const codeBlockRegex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
  const blocks: Array<{ type: 'text' | 'code'; lang?: string; value: string }> = [];
  let lastIndex = 0;
  let m: RegExpExecArray | null;

  while ((m = codeBlockRegex.exec(content)) !== null) {
    if (m.index > lastIndex) {
      blocks.push({ type: 'text', value: content.slice(lastIndex, m.index) });
    }
    blocks.push({ type: 'code', lang: m[1] || '', value: m[2].replace(/^\n+|\n+$/g, '') });
    lastIndex = codeBlockRegex.lastIndex;
  }
  if (lastIndex < content.length) {
    blocks.push({ type: 'text', value: content.slice(lastIndex) });
  }

  return (
    <div className={`text-sm leading-relaxed break-words text-slate-800 dark:text-[#F8FAFC] ${dimmed ? 'opacity-65' : ''}`}>
      {blocks.map((b, i) =>
        b.type === 'code' ? (
          <CodeBlockCard key={i} lang={b.lang || ''} code={b.value} />
        ) : (
          <span key={i} className="whitespace-pre-wrap">
            {renderInlineTokens(
              b.value,
              mentionMap,
              roleMentionMap,
              emojiMap,
              onOpenProfile,
              `seg-${i}`,
              alwaysRevealSpoilers
            )}
          </span>
        )
      )}
      {edited && <span className="ml-1.5 text-[10px] text-slate-400 dark:text-[#A1A1B5]">(düzenlendi)</span>}
    </div>
  );
}

function PollCard({
  poll,
  onVote,
}: {
  poll: PollData;
  onVote: (pollId: string, optionId: string) => void;
}) {
  return (
    <div className="mt-2 max-w-md rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#151522] p-3.5 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[#A855F7] shrink-0" />
          <p className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">{poll.question}</p>
        </div>
      </div>

      <div className="space-y-1.5">
        {poll.options.map((opt) => {
          const pct = poll.totalVotes > 0 ? Math.round((opt.votes / poll.totalVotes) * 100) : 0;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onVote(poll.id, opt.id)}
              className={`relative w-full text-left rounded-xl border px-3 py-2 overflow-hidden transition-colors ${
                opt.votedByMe
                  ? 'border-[#A855F7] bg-[#7C3AED]/15'
                  : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A] hover:border-[#A855F7]/60'
              }`}
            >
              <div
                className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                  opt.votedByMe ? 'bg-[#7C3AED]/20' : 'bg-slate-200/60 dark:bg-[#29293D]/60'
                }`}
                style={{ width: `${pct}%` }}
              />
              <div className="relative flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-800 dark:text-[#F8FAFC] flex items-center gap-1.5">
                  {opt.votedByMe && <Check className="w-3.5 h-3.5 text-[#C084FC] shrink-0" />}
                  <span>{opt.label}</span>
                </span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-[#A1A1B5] tabular-nums shrink-0">
                  {opt.votes} · %{pct}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] tabular-nums">
        Toplam {poll.totalVotes} oy · {poll.allowMultiple ? 'Çoklu seçime açık' : 'Tekli seçim'}
      </p>
    </div>
  );
}

export function MessageTimeline({
  mode,
  targetId,
  serverId,
  channelName,
  isLocked = false,
  slowmodeSeconds = 0,
  canManageChannels = false,
  canSend = true,
  canAttachFiles = true,
  canPin = false,
  canDeleteOthers = false,
  canEditOthers = false,
  mentionCandidates = [],
  mentionableRoles = [],
  memberRoleColors = {},
  serverEmojis = [],
  serverOwnerId,
  serverBadgeLabel,
  serverBadgeColor,
  onChannelUpdated,
  onOpenBotProfile,
  onOpenProfile,
  onOpenThread,
  onForwardMessage,
  onMessagesRead,
}: Props) {
  const { profile: me, settings } = useAuth();
  const { showToast } = useToast();
  const effectiveCanSend = canSend && (mode !== 'channel' || !isLocked || canManageChannels);
  const [channelModBusy, setChannelModBusy] = useState(false);
  const [composerMenuOpen, setComposerMenuOpen] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  const [draft, setDraft] = useState('');
  const [composerError, setComposerError] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const [pendingAttachments, setPendingAttachments] = useState<UploadedAttachment[]>([]);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const [pollBuilderOpen, setPollBuilderOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [pollAllowMultiple, setPollAllowMultiple] = useState(false);
  const [pollErrors, setPollErrors] = useState<{ question?: string; options?: string }>({});

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleAt, setScheduleAt] = useState('');

  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordCancelRef = useRef<boolean>(false);

  const [pickerTab, setPickerTab] = useState<'none' | 'emoji' | 'gif'>('none');
  const [emojiQuery, setEmojiQuery] = useState('');
  const [emojiCategory, setEmojiCategory] = useState<EmojiCategoryKey>('all');
  const [gifQuery, setGifQuery] = useState('');
  const [gifCategory, setGifCategory] = useState('all');
  const [gifResults, setGifResults] = useState<Array<{ id: string; title: string; previewUrl: string; url: string }>>([]);
  const [brokenGifIds, setBrokenGifIds] = useState<Record<string, boolean>>({});
  const [gifConfigured, setGifConfigured] = useState<boolean | null>(null);
  const [gifLoading, setGifLoading] = useState(false);

  const [reactingMessageId, setReactingMessageId] = useState<string | null>(null);
  const [mobileActiveMsgId, setMobileActiveMsgId] = useState<string | null>(null);
  const [sheetMode, setSheetMode] = useState<'actions' | 'edit' | 'thread' | 'confirmDelete'>('actions');
  const [sheetEditDraft, setSheetEditDraft] = useState('');
  const [sheetEditBusy, setSheetEditBusy] = useState(false);
  const [sheetThreadTitle, setSheetThreadTitle] = useState('');
  const [sheetThreadBusy, setSheetThreadBusy] = useState(false);
  const [sheetAllEmojisOpen, setSheetAllEmojisOpen] = useState(false);
  const msgLongPressTimerRef = useRef<number | null>(null);
  const msgLongPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const msgSwipeTargetRef = useRef<{ id: string; x: number; y: number; triggered: boolean } | null>(null);
  const lastMsgTapRef = useRef<{ id: string; time: number }>({ id: '', time: 0 });
  const suppressMsgClickRef = useRef(false);

  const openMessageSheet = (messageId: string) => {
    setMobileActiveMsgId(messageId);
    setSheetMode('actions');
    setSheetAllEmojisOpen(false);
  };

  const closeMessageSheet = () => {
    setMobileActiveMsgId(null);
    setSheetMode('actions');
    setSheetAllEmojisOpen(false);
  };
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterQuery, setFilterQuery] = useState('');
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const [linkPreviews, setLinkPreviews] = useState<Record<string, LinkPreviewData | null>>({});
  const [revealedMediaIds, setRevealedMediaIds] = useState<Record<string, boolean>>({});
  const [playingGifIds, setPlayingGifIds] = useState<Record<string, boolean>>({});
  const [friendIds, setFriendIds] = useState<Set<string>>(() => new Set());
  const [nitroEmojis, setNitroEmojis] = useState<Array<ServerEmoji & { serverName?: string }>>([]);
  const [aiSummary, setAiSummary] = useState<{ summary: string; messageCount: number; model: string } | null>(null);
  const [aiSummarizing, setAiSummarizing] = useState(false);

  const [reportTargetMsg, setReportTargetMsg] = useState<ChatMessage | null>(null);
  const [reportCategory, setReportCategory] = useState<string>(MESSAGE_REPORT_CATEGORIES[0].id);
  const [reportReasonText, setReportReasonText] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const loadFriendIds = () => {
      apiFetch<{ friends: Array<{ status: string; friend: { userId: string } }> }>('/friends')
        .then((res) => {
          if (!active) return;
          const ids = new Set<string>();
          for (const f of res.friends || []) {
            if (f.status === 'accepted' && f.friend?.userId) ids.add(f.friend.userId);
          }
          setFriendIds(ids);
        })
        .catch(() => {});
    };
    loadFriendIds();
    const unsub = wsClient.onEvent((ev) => {
      if (ev.type === 'friends:updated') loadFriendIds();
    });
    return () => {
      active = false;
      unsub();
    };
  }, [me?.userId]);

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const typingTimerRef = useRef<number | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const seenAckedRef = useRef<Set<string>>(new Set());
  const pendingReadIdsRef = useRef<Set<string>>(new Set());
  const flushReadTimerRef = useRef<number | null>(null);
  const latestVisibleMsgRef = useRef<{ id: string; createdAt: string } | null>(null);

  const roomName = `${mode}:${targetId}`;
  const messagesEndpoint = mode === 'channel' ? `/channels/${targetId}/messages` : `/dm/conversations/${targetId}/messages`;

  // Load cross-server emojis for Orbit Nova subscribers
  useEffect(() => {
    if (me?.nitroTier !== 'nitro') {
      setNitroEmojis([]);
      return;
    }
    apiFetch<{ emojis: Array<ServerEmoji & { serverName?: string }> }>('/nitro/emojis')
      .then((res) => setNitroEmojis(res.emojis || []))
      .catch(() => setNitroEmojis([]));
  }, [me?.nitroTier]);

  // Auto-resize composer textarea cleanly
  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [draft]);

  // Reset composer and transient UI states whenever switching channels/DMs
  useEffect(() => {
    setDraft('');
    setComposerError(null);
    setReplyTo(null);
    setEditingId(null);
    setEditDraft('');
    setPendingAttachments([]);
    setPickerTab('none');
    setReactingMessageId(null);
    setMobileActiveMsgId(null);
    setScheduleOpen(false);
    setFilterOpen(false);
    setFilterQuery('');
    setAiSummary(null);
    setPollBuilderOpen(false);
    setPollQuestion('');
    setPollOptions(['', '']);
    setPollAllowMultiple(false);
    setPollErrors({});
    setShowScrollBottom(false);
    setDragOver(false);
    seenAckedRef.current.clear();
    pendingReadIdsRef.current.clear();
    latestVisibleMsgRef.current = null;
    if (flushReadTimerRef.current) {
      window.clearTimeout(flushReadTimerRef.current);
      flushReadTimerRef.current = null;
    }
  }, [mode, targetId]);

  const loadInitialMessages = useCallback(async () => {
    setLoading(true);
    setMessages([]);
    try {
      const res = await apiFetch<{ messages: ChatMessage[]; hasMore: boolean }>(`${messagesEndpoint}?limit=40`);
      setMessages(res.messages);
      setHasMore(res.hasMore);
      if (res.messages.length === 0 || typeof IntersectionObserver === 'undefined') {
        await apiFetch(mode === 'channel' ? `/channels/${targetId}/read` : `/dm/conversations/${targetId}/read`, {
          method: 'POST',
        }).catch(() => {});
        onMessagesRead?.(targetId);
      }
      window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'auto' }), 40);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Mesajlar yüklenemedi.', 'error');
    } finally {
      setLoading(false);
    }
  }, [messagesEndpoint, mode, targetId, showToast]);

  useEffect(() => {
    void loadInitialMessages();
    wsClient.subscribe(roomName);
    return () => {
      wsClient.unsubscribe(roomName);
      setTypingUsers({});
    };
  }, [loadInitialMessages, roomName]);

  // Listen to WebSocket events for this room
  useEffect(() => {
    return wsClient.onEvent((ev) => {
      const p = ev.payload;
      if (mode === 'channel' && p.channelId !== targetId) {
        if (ev.type !== 'presence:update' && ev.type !== 'typing:start' && ev.type !== 'typing:stop') return;
      }
      if (mode === 'dm' && p.conversationId !== targetId) {
        if (ev.type !== 'presence:update' && ev.type !== 'typing:start' && ev.type !== 'typing:stop') return;
      }

      if (ev.type === 'message:new' || ev.type === 'dm:new') {
        const incoming = p.message as ChatMessage;
        setMessages((prev) => {
          if (prev.some((m) => m.id === incoming.id)) return prev;
          if (incoming.clientNonce) {
            const idx = prev.findIndex((m) => m.clientNonce === incoming.clientNonce);
            if (idx !== -1) {
              const copy = [...prev];
              copy[idx] = incoming;
              return copy;
            }
          }
          return [...prev, incoming];
        });
        window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 30);
      } else if (ev.type === 'message:read_receipt' || ev.type === 'dm:read_receipt') {
        const readIds = new Set(Array.isArray(p.messageIds) ? (p.messageIds as string[]) : []);
        const reader = p.reader as MessageReadReceipt | undefined;
        if (readIds.size > 0 && reader?.userId) {
          setMessages((prev) =>
            prev.map((m) => {
              if (!readIds.has(m.id)) return m;
              if (m.authorId === reader.userId) return m;
              const existing = (m.readBy || []).filter((r) => r.userId !== reader.userId);
              const nextReadBy = [reader, ...existing];
              return {
                ...m,
                readBy: nextReadBy,
                readCount: Math.max(m.readCount || 0, nextReadBy.length),
              };
            })
          );
        }
      } else if (ev.type === 'message:updated' || ev.type === 'dm:updated') {
        const updated = p.message as ChatMessage;
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      } else if (ev.type === 'message:deleted' || ev.type === 'dm:deleted') {
        const deletedId = String(p.messageId || p.dmId || '');
        setMessages((prev) =>
          prev.map((m) => (m.id === deletedId ? { ...m, deletedAt: new Date().toISOString(), content: '', attachments: [], poll: null } : m))
        );
      } else if (ev.type === 'typing:start' && p.targetType === mode && p.targetId === targetId) {
        const uid = String(p.userId);
        const name = String(p.displayName);
        if (uid !== me?.userId) {
          setTypingUsers((prev) => ({ ...prev, [uid]: name }));
          window.setTimeout(() => {
            setTypingUsers((prev) => {
              const next = { ...prev };
              delete next[uid];
              return next;
            });
          }, 4000);
        }
      } else if (ev.type === 'typing:stop' && p.targetType === mode && p.targetId === targetId) {
        const uid = String(p.userId);
        setTypingUsers((prev) => {
          const next = { ...prev };
          delete next[uid];
          return next;
        });
      } else if (ev.type === 'presence:update') {
        const uid = String(p.userId);
        const patch: Partial<UserProfile> = {
          status: p.status as UserProfile['status'],
          isOnline: Boolean(p.isOnline),
          ...(p.customStatus !== undefined ? { customStatus: String(p.customStatus || '') } : {}),
          ...(p.displayName !== undefined ? { displayName: String(p.displayName) } : {}),
          ...(p.discriminator !== undefined ? { discriminator: String(p.discriminator) } : {}),
          ...(p.avatarUrl !== undefined ? { avatarUrl: (p.avatarUrl as string | null) ?? null } : {}),
          ...(p.bannerColor !== undefined ? { bannerColor: String(p.bannerColor) } : {}),
          ...(p.avatarFrame !== undefined ? { avatarFrame: p.avatarFrame as AvatarFrameKey } : {}),
          ...(p.activityType !== undefined ? { activityType: p.activityType as ActivityTypeKey } : {}),
          ...(p.activityText !== undefined ? { activityText: String(p.activityText || '') } : {}),
          ...(p.featuredBadge !== undefined ? { featuredBadge: (p.featuredBadge as BadgeKey | null) ?? null } : {}),
          ...(p.listening !== undefined ? { listening: (p.listening as UserProfile['listening']) ?? null } : {}),
          ...(Array.isArray(p.badges) ? { badges: p.badges as OrbitBadge[] } : {}),
        };
        setMessages((prev) =>
          prev.map((m) => (m.authorId === uid ? { ...m, author: { ...m.author, ...patch } } : m))
        );
      }
    });
  }, [mode, targetId, me?.userId]);

  // Granular viewport-based read receipts: mark specific messages read only when viewed on screen
  useEffect(() => {
    const root = scrollContainerRef.current;
    if (!root || !me?.userId || typeof IntersectionObserver === 'undefined') return;

    const currentMode = mode;
    const currentTargetId = targetId;
    const currentUserId = me.userId;

    const flushPendingReads = () => {
      if (flushReadTimerRef.current) {
        window.clearTimeout(flushReadTimerRef.current);
        flushReadTimerRef.current = null;
      }
      const ids = Array.from(pendingReadIdsRef.current);
      if (ids.length === 0) return;
      pendingReadIdsRef.current.clear();

      const endpoint =
        currentMode === 'channel'
          ? `/channels/${currentTargetId}/messages/read`
          : `/dm/conversations/${currentTargetId}/messages/read`;

      void apiFetch<{ ok: boolean; markedIds: string[] }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ messageIds: ids }),
      })
        .then(() => {
          onMessagesRead?.(currentTargetId);
        })
        .catch(() => {});

      if (latestVisibleMsgRef.current) {
        void syncReadCursorToFirestore(
          currentMode,
          currentTargetId,
          latestVisibleMsgRef.current.id,
          latestVisibleMsgRef.current.createdAt
        ).catch(() => {});
      }
    };

    const visibleNow = new Set<string>();
    const enqueueVisibleNode = (el: HTMLElement) => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const msgId = el.dataset.messageId;
      const authorId = el.dataset.authorId;
      const createdAt = el.dataset.createdAt || '';
      if (!msgId || msgId.startsWith('temp-')) return;
      if (authorId && authorId !== currentUserId && !seenAckedRef.current.has(msgId)) {
        seenAckedRef.current.add(msgId);
        pendingReadIdsRef.current.add(msgId);
        if (!latestVisibleMsgRef.current || createdAt >= latestVisibleMsgRef.current.createdAt) {
          latestVisibleMsgRef.current = { id: msgId, createdAt };
        }
        return true;
      }
      return false;
    };

    const observer = new IntersectionObserver(
      (entries) => {
        let added = false;
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          const msgId = el.dataset.messageId;
          if (entry.isIntersecting) {
            if (msgId) visibleNow.add(msgId);
            if (enqueueVisibleNode(el)) added = true;
          } else if (msgId) {
            visibleNow.delete(msgId);
          }
        }
        if (added) {
          if (flushReadTimerRef.current) window.clearTimeout(flushReadTimerRef.current);
          flushReadTimerRef.current = window.setTimeout(flushPendingReads, 220);
        }
      },
      { root, threshold: 0.05 }
    );

    const targets = root.querySelectorAll<HTMLElement>('[data-message-id]');
    targets.forEach((node) => {
      const msgId = node.dataset.messageId;
      if (msgId && !seenAckedRef.current.has(msgId)) {
        observer.observe(node);
      }
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      let added = false;
      root.querySelectorAll<HTMLElement>('[data-message-id]').forEach((node) => {
        const msgId = node.dataset.messageId;
        if (msgId && visibleNow.has(msgId) && enqueueVisibleNode(node)) {
          added = true;
        }
      });
      if (added) flushPendingReads();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      observer.disconnect();
      if (pendingReadIdsRef.current.size > 0) {
        flushPendingReads();
      }
    };
  }, [messages, mode, targetId, me?.userId, onMessagesRead]);

  // Fetch link previews for visible messages with URLs (when enabled & not in data saver mode)
  useEffect(() => {
    if (settings?.linkPreviewsEnabled === false || settings?.dataSaverMode) return;
    for (const m of messages) {
      if (m.deletedAt) continue;
      if (extractGifUrl(m.content)) continue;
      const url = extractFirstUrl(m.content);
      if (url && linkPreviews[url] === undefined) {
        setLinkPreviews((prev) => ({ ...prev, [url]: null }));
        apiFetch<{ preview: LinkPreviewData | null }>(`/link-preview?url=${encodeURIComponent(url)}`)
          .then((res) => {
            if (res.preview) {
              setLinkPreviews((prev) => ({ ...prev, [url]: res.preview }));
            }
          })
          .catch(() => {});
      }
    }
  }, [messages, linkPreviews, settings?.linkPreviewsEnabled, settings?.dataSaverMode]);

  const emojiLookupMap = useMemo(() => {
    const map = new Map<string, ServerEmoji>();
    for (const em of nitroEmojis) map.set(em.name, em);
    for (const em of serverEmojis) map.set(em.name, em);
    return map;
  }, [serverEmojis, nitroEmojis]);

  const mentionLookupMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const u of mentionCandidates) {
      map.set(u.username.toLowerCase(), u);
    }
    for (const m of messages) {
      if (m.author?.username && !map.has(m.author.username.toLowerCase())) {
        map.set(m.author.username.toLowerCase(), m.author);
      }
    }
    return map;
  }, [mentionCandidates, messages]);

  const roleMentionMap = useMemo(() => {
    const map = new Map<string, Role>();
    for (const r of mentionableRoles) {
      if (r.mentionable && !r.isDefault && r.name.trim()) {
        map.set(r.name.toLowerCase(), r);
      }
    }
    return map;
  }, [mentionableRoles]);

  const loadOlderMessages = async () => {
    if (!messages.length || loadingMore) return;
    setLoadingMore(true);
    const oldest = messages[0].createdAt;
    const prevHeight = scrollContainerRef.current?.scrollHeight || 0;
    try {
      const res = await apiFetch<{ messages: ChatMessage[]; hasMore: boolean }>(
        `${messagesEndpoint}?limit=40&before=${encodeURIComponent(oldest)}`
      );
      setMessages((prev) => [...res.messages, ...prev]);
      setHasMore(res.hasMore);
      requestAnimationFrame(() => {
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight - prevHeight;
        }
      });
    } catch {
      showToast('Eski mesajlar yüklenemedi.', 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  const emitTyping = () => {
    wsClient.send('typing:start', { targetType: mode, targetId });
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      wsClient.send('typing:stop', { targetType: mode, targetId });
    }, 2500);
  };

  const sendPayload = async (
    contentText: string,
    attachmentsToSend: UploadedAttachment[],
    nonce: string,
    replyObj: ChatMessage | null,
    pollInput?: { question: string; options: string[]; allowMultiple: boolean }
  ) => {
    try {
      const res = await apiFetch<{ message: ChatMessage }>(messagesEndpoint, {
        method: 'POST',
        body: JSON.stringify({
          content: contentText,
          replyToId: replyObj?.id || null,
          clientNonce: nonce,
          attachmentIds: attachmentsToSend.map((a) => a.id),
          poll: pollInput,
        }),
      });
      setMessages((prev) => {
        const idx = prev.findIndex((m) => m.clientNonce === nonce);
        if (idx !== -1) {
          const next = [...prev];
          next[idx] = res.message;
          return next;
        }
        if (prev.some((m) => m.id === res.message.id)) return prev;
        return [...prev, res.message];
      });
    } catch (err) {
      setMessages((prev) => prev.map((m) => (m.clientNonce === nonce ? { ...m, status: 'failed' } : m)));
      showToast(err instanceof ApiError ? err.message : 'Mesaj gönderilemedi.', 'error');
    }
  };

  const executeSlashCommand = async (raw: string): Promise<boolean> => {
    const parts = raw.trim().split(/\s+/);
    const cmd = parts[0].toLowerCase();

    if (cmd === '/zar') {
      const max = Math.max(2, Math.min(10000, parseInt(parts[1] || '100', 10) || 100));
      const roll = Math.floor(Math.random() * max) + 1;
      await sendPayload(`🎲 **${me?.displayName || 'Kullanıcı'}** 1-${max} arası zar attı: **${roll}**`, [], crypto.randomUUID(), null);
      setDraft('');
      return true;
    }

    if (cmd === '/yazi-tura') {
      const side = Math.random() < 0.5 ? 'Yazı' : 'Tura';
      await sendPayload(`🪙 **${me?.displayName || 'Kullanıcı'}** para attı: **${side}**`, [], crypto.randomUUID(), null);
      setDraft('');
      return true;
    }

    if (cmd === '/anket') {
      if (mode !== 'channel') {
        showToast('Anket komutu yalnızca sunucu kanallarında kullanılabilir.', 'error');
        return true;
      }
      const body = raw.slice(cmd.length).trim();
      const segs = body.split('|').map((s) => s.trim()).filter(Boolean);
      if (segs.length < 3) {
        showToast('Kullanım: /anket Soru | Seçenek 1 | Seçenek 2', 'error');
        return true;
      }
      const [question, ...options] = segs;
      await sendPayload(`📊 Anket: ${question}`, [], crypto.randomUUID(), null, {
        question: question.slice(0, 140),
        options: options.slice(0, 6),
        allowMultiple: false,
      });
      setDraft('');
      return true;
    }

    if (cmd === '/hatirlat') {
      const mins = Math.max(1, Math.min(10080, parseInt(parts[1] || '15', 10) || 15));
      const note = parts.slice(2).join(' ').trim() || 'ORBIT Hatırlatma';
      try {
        await apiFetch('/reminders', {
          method: 'POST',
          body: JSON.stringify({
            channelId: mode === 'channel' ? targetId : null,
            conversationId: mode === 'dm' ? targetId : null,
            note,
            remindAt: new Date(Date.now() + mins * 60_000).toISOString(),
          }),
        });
        showToast(`${mins} dakika sonrası için hatırlatıcı kuruldu.`, 'success');
        setDraft('');
      } catch (err) {
        showToast(err instanceof ApiError ? err.message : 'Hatırlatıcı kurulamadı.', 'error');
      }
      return true;
    }

    if (cmd === '/temizle') {
      if (mode !== 'channel') {
        showToast('Bu komut yalnızca sunucu kanallarında kullanılabilir.', 'error');
        return true;
      }
      const count = Math.max(1, Math.min(50, parseInt(parts[1] || '10', 10) || 10));
      try {
        const res = await apiFetch<{ deletedCount: number }>(`/channels/${targetId}/purge`, {
          method: 'POST',
          body: JSON.stringify({ count }),
        });
        showToast(`${res.deletedCount} mesaj kanaldan temizlendi.`, 'success');
        setDraft('');
      } catch (err) {
        showToast(err instanceof ApiError ? err.message : 'Kanal temizlenemedi.', 'error');
      }
      return true;
    }

    if (cmd === '/sustur') {
      if (mode !== 'channel' || !serverId) {
        showToast('Bu komut yalnızca sunucu kanallarında kullanılabilir.', 'error');
        return true;
      }
      const targetHandle = (parts[1] || '').replace(/^@/, '').toLowerCase();
      const targetUser = mentionCandidates.find((u) => u.username.toLowerCase() === targetHandle);
      if (!targetUser) {
        showToast('Kullanım: /sustur @kullanici [dakika]', 'error');
        return true;
      }
      const mins = Math.max(1, Math.min(10080, parseInt(parts[2] || '10', 10) || 10));
      try {
        await apiFetch(`/servers/${serverId}/members/${targetUser.userId}/mute`, {
          method: 'POST',
          body: JSON.stringify({ minutes: mins }),
        });
        showToast(`${targetUser.displayName} ${mins} dakika susturuldu.`, 'success');
        setDraft('');
      } catch (err) {
        showToast(err instanceof ApiError ? err.message : 'Üye susturulamadı.', 'error');
      }
      return true;
    }

    return false;
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!me) return;
    if (!draft.trim() && pendingAttachments.length === 0) {
      setComposerError('Boş mesaj gönderilemez. Metin yazın veya dosya ekleyin.');
      composerRef.current?.focus();
      return;
    }
    setComposerError(null);
    const rawTrimmed = draft.trim();
    if (rawTrimmed.startsWith('/') && pendingAttachments.length === 0) {
      const handled = await executeSlashCommand(rawTrimmed);
      if (handled) return;
    }
    const contentText = settings?.convertEmoticons !== false ? convertEmoticonText(rawTrimmed) : rawTrimmed;
    const attachmentsToSend = [...pendingAttachments];
    const currentReply = replyTo;
    const nonce = crypto.randomUUID();

    const optimistic: ChatMessage = {
      id: `temp-${nonce}`,
      channelId: mode === 'channel' ? targetId : undefined,
      conversationId: mode === 'dm' ? targetId : undefined,
      authorId: me.userId,
      author: me,
      content: contentText,
      replyToId: currentReply?.id || null,
      replyTo: currentReply
        ? {
            id: currentReply.id,
            authorId: currentReply.authorId,
            authorName: currentReply.author.displayName,
            content: currentReply.content.slice(0, 140),
          }
        : null,
      clientNonce: nonce,
      editedAt: null,
      deletedAt: null,
      createdAt: new Date().toISOString(),
      attachments: attachmentsToSend.map((a) => ({ ...a, messageId: null, dmId: null, uploaderId: me.userId, createdAt: '' })),
      reactions: [],
      status: 'sending',
    };

    setMessages((prev) => [...prev, optimistic]);
    setDraft('');
    setPendingAttachments([]);
    setReplyTo(null);
    setPickerTab('none');
    setComposerMenuOpen(false);
    wsClient.send('typing:stop', { targetType: mode, targetId });
    window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 30);

    await sendPayload(contentText, attachmentsToSend, nonce, currentReply);
  };

  const sendDirectGif = async (gif: { id: string; title: string; previewUrl: string; url: string }) => {
    if (!me || !effectiveCanSend || !gif.url) return;
    const currentReply = replyTo;
    const nonce = crypto.randomUUID();

    const optimistic: ChatMessage = {
      id: `temp-${nonce}`,
      channelId: mode === 'channel' ? targetId : undefined,
      conversationId: mode === 'dm' ? targetId : undefined,
      authorId: me.userId,
      author: me,
      content: gif.url,
      replyToId: currentReply?.id || null,
      replyTo: currentReply
        ? {
            id: currentReply.id,
            authorId: currentReply.authorId,
            authorName: currentReply.author.displayName,
            content: currentReply.content.slice(0, 140),
          }
        : null,
      clientNonce: nonce,
      editedAt: null,
      deletedAt: null,
      createdAt: new Date().toISOString(),
      attachments: [],
      reactions: [],
      status: 'sending',
    };

    setMessages((prev) => [...prev, optimistic]);
    setReplyTo(null);
    setPickerTab('none');
    setComposerMenuOpen(false);
    setComposerError(null);
    wsClient.send('typing:stop', { targetType: mode, targetId });
    window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 30);

    void apiFetch('/gifs/recent', {
      method: 'POST',
      body: JSON.stringify({ id: gif.id, title: gif.title, previewUrl: gif.previewUrl, url: gif.url }),
    }).catch(() => {});

    await sendPayload(gif.url, [], nonce, currentReply);
  };

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
    const errs: { question?: string; options?: string } = {};
    if (!pollQuestion.trim()) {
      errs.question = 'Anket sorusu boş bırakılamaz.';
    }
    if (cleanedOptions.length < 2) {
      errs.options = 'En az 2 dolu anket seçeneği girmelisiniz.';
    }
    if (Object.keys(errs).length > 0) {
      setPollErrors(errs);
      return;
    }
    setPollErrors({});
    const nonce = crypto.randomUUID();
    await sendPayload(draft.trim() || `📊 Anket: ${pollQuestion.trim()}`, [], nonce, null, {
      question: pollQuestion.trim(),
      options: cleanedOptions,
      allowMultiple: pollAllowMultiple,
    });
    setPollBuilderOpen(false);
    setPollQuestion('');
    setPollOptions(['', '']);
    setPollAllowMultiple(false);
    setDraft('');
    window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
  };

  const handlePollVote = async (pollId: string, optionId: string) => {
    if (mode !== 'channel') return;
    try {
      const res = await apiFetch<{ message: ChatMessage }>(`/channels/${targetId}/polls/${pollId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ optionId }),
      });
      setMessages((prev) => prev.map((m) => (m.id === res.message.id ? res.message : m)));
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Oy kaydedilemedi.', 'error');
    }
  };

  const handleRetryFailed = async (failedMsg: ChatMessage) => {
    if (!failedMsg.clientNonce) return;
    setMessages((prev) => prev.map((m) => (m.id === failedMsg.id ? { ...m, status: 'sending' } : m)));
    await sendPayload(
      failedMsg.content,
      failedMsg.attachments.map((a) => ({ id: a.id, fileName: a.fileName, mimeType: a.mimeType, sizeBytes: a.sizeBytes, url: a.url })),
      failedMsg.clientNonce,
      null
    );
  };

  const uploadFileList = async (files: File[], fromCamera = false) => {
    if (!files.length || !canSend) return;
    if (!canAttachFiles) {
      showToast('Bu kanalda dosya ekleme izniniz bulunmuyor.', 'error');
      return;
    }
    if (fromCamera && settings?.saveCameraUploadsToDevice) {
      for (const f of files.slice(0, 4)) {
        try {
          const objUrl = URL.createObjectURL(f);
          const a = document.createElement('a');
          a.href = objUrl;
          a.download = f.name || `orbit-kamera-${Date.now()}`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
        } catch {
          // ignore local download fallback failure
        }
      }
    }
    const formData = new FormData();
    formData.append('videoQuality', settings?.videoUploadQuality || 'standard');
    for (const f of files.slice(0, 4)) {
      formData.append('files', f);
    }
    setUploadProgress(0);
    try {
      const res = await uploadFilesWithProgress('/files/upload', formData, (pct) => setUploadProgress(pct));
      setPendingAttachments((prev) => [...prev, ...res.files].slice(0, 4));
      setComposerError(null);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Dosya yüklenemedi.', 'error');
    } finally {
      setUploadProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  const handleFileSelect = async (files: FileList | null, fromCamera = false) => {
    if (!files || files.length === 0) return;
    await uploadFileList(Array.from(files), fromCamera);
  };

  const startVoiceNote = async () => {
    if (!canSend || !canAttachFiles || recording) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast('Tarayıcınız ses kaydını desteklemiyor.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      recordChunksRef.current = [];
      recordCancelRef.current = false;
      mediaRecorderRef.current = rec;
      setRecordSeconds(0);
      setRecording(true);

      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => {
          if (s >= 119) {
            rec.stop();
            return 120;
          }
          return s + 1;
        });
      }, 1000);

      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };

      rec.onstop = async () => {
        if (recordTimerRef.current) clearInterval(recordTimerRef.current);
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        setRecordSeconds(0);
        if (recordCancelRef.current || recordChunksRef.current.length === 0) return;

        const blob = new Blob(recordChunksRef.current, { type: rec.mimeType || 'audio/webm' });
        const ext = blob.type.includes('ogg') ? 'ogg' : 'webm';
        const file = new File([blob], `ses-notu-${Date.now()}.${ext}`, { type: blob.type || 'audio/webm' });
        const fd = new FormData();
        fd.append('files', file);
        setUploadProgress(0);
        try {
          const uploaded = await uploadFilesWithProgress('/files/upload', fd, (pct) => setUploadProgress(pct));
          if (uploaded.files.length > 0) {
            await sendPayload('', uploaded.files, crypto.randomUUID(), replyTo);
            setReplyTo(null);
          }
        } catch (err) {
          showToast(err instanceof ApiError ? err.message : 'Ses notu yüklenemedi.', 'error');
        } finally {
          setUploadProgress(null);
        }
      };

      rec.start(250);
    } catch {
      showToast('Mikrofon izni alınamadı.', 'error');
      setRecording(false);
    }
  };

  const stopVoiceNote = (cancel: boolean) => {
    recordCancelRef.current = cancel;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleScheduleMessage = async (sendDateIso: string) => {
    if (!draft.trim()) {
      showToast('Zamanlamak için önce mesaj metni yazın.', 'error');
      return;
    }
    try {
      await apiFetch('/scheduled-messages', {
        method: 'POST',
        body: JSON.stringify({
          channelId: mode === 'channel' ? targetId : null,
          conversationId: mode === 'dm' ? targetId : null,
          content: draft.trim(),
          sendAt: sendDateIso,
        }),
      });
      setDraft('');
      setScheduleOpen(false);
      showToast('Mesaj zamanlandı! Ayarlar > Zamanlanmış Mesajlar bölümünden yönetebilirsiniz.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Mesaj zamanlanamadı.', 'error');
    }
  };

  const handleOpenOrCreateThread = async (msg: ChatMessage, customTitle?: string) => {
    if (msg.threadSummary?.id) {
      onOpenThread?.(msg.threadSummary.id);
      return;
    }
    const title = (customTitle ?? msg.content.slice(0, 60)).trim() || 'Alt Başlık';
    try {
      const res = await apiFetch<{ thread: { id: string } }>(`/messages/${msg.id}/threads`, {
        method: 'POST',
        body: JSON.stringify({ title }),
      });
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msg.id
            ? {
                ...m,
                threadSummary: { id: res.thread.id, title, replyCount: 0, isLocked: false },
              }
            : m
        )
      );
      onOpenThread?.(res.thread.id);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Alt başlık açılamadı.', 'error');
    }
  };

  const handleQuickReminder = async (msg: ChatMessage, minutes: number) => {
    closeMessageSheet();
    try {
      await apiFetch('/reminders', {
        method: 'POST',
        body: JSON.stringify({
          messageId: msg.id,
          channelId: mode === 'channel' ? targetId : null,
          conversationId: mode === 'dm' ? targetId : null,
          note: `${msg.author.displayName}: "${(msg.content || '[Ek]').slice(0, 100)}"`,
          remindAt: new Date(Date.now() + minutes * 60_000).toISOString(),
        }),
      });
      const label =
        minutes >= 1440
          ? `${Math.round(minutes / 1440)} gün`
          : minutes >= 60
          ? `${Math.round(minutes / 60)} saat`
          : `${minutes} dakika`;
      showToast(`${label} sonra hatırlatılacak.`, 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Hatırlatıcı eklenemedi.', 'error');
    }
  };

  const handleEditSave = async (messageId: string, overrideText?: string): Promise<boolean> => {
    const nextText = (overrideText ?? editDraft).trim();
    if (!nextText) {
      showToast('Düzenlenen mesaj boş bırakılamaz.', 'error');
      return false;
    }
    const url = mode === 'channel' ? `/messages/${messageId}` : `/dm/messages/${messageId}`;
    try {
      const res = await apiFetch<{ message: ChatMessage }>(url, {
        method: 'PATCH',
        body: JSON.stringify({ content: nextText }),
      });
      setMessages((prev) => prev.map((m) => (m.id === messageId ? res.message : m)));
      setEditingId(null);
      showToast('Mesaj güncellendi.', 'success');
      return true;
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Mesaj düzenlenemedi.', 'error');
      return false;
    }
  };

  const handleDelete = async (messageId: string) => {
    const url = mode === 'channel' ? `/messages/${messageId}` : `/dm/messages/${messageId}`;
    try {
      await apiFetch(url, { method: 'DELETE' });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Mesaj silinemedi.', 'error');
    }
  };

  const handleReaction = async (messageId: string, emoji: string) => {
    const url = mode === 'channel' ? `/messages/${messageId}/reactions` : `/dm/messages/${messageId}/reactions`;
    setReactingMessageId(null);
    try {
      const res = await apiFetch<{ message: ChatMessage }>(url, {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      });
      setMessages((prev) => prev.map((m) => (m.id === messageId ? res.message : m)));
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Tepki eklenemedi.', 'error');
    }
  };

  const handlePin = async (messageId: string) => {
    const url = mode === 'channel' ? `/messages/${messageId}/pin` : `/dm/messages/${messageId}/pin`;
    try {
      const res = await apiFetch<{ message: ChatMessage }>(url, { method: 'POST' });
      setMessages((prev) => prev.map((m) => (m.id === messageId ? res.message : m)));
      showToast(res.message.isPinned ? 'Mesaj sabitlendi.' : 'Mesaj sabitlemesi kaldırıldı.', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Sabitleme başarısız.', 'error');
    }
  };

  const openReportMessage = (msg: ChatMessage) => {
    setReportTargetMsg(msg);
    setReportCategory(MESSAGE_REPORT_CATEGORIES[0].id);
    setReportReasonText('');
  };

  const submitMessageReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTargetMsg || reportSubmitting) return;
    setReportSubmitting(true);
    try {
      const snippet = reportTargetMsg.content.trim().slice(0, 80);
      const detail = reportReasonText.trim()
        ? `${reportReasonText.trim()}${snippet ? ` (Mesaj: "${snippet}")` : ''}`
        : snippet
        ? `Bildirilen mesaj: "${snippet}"`
        : 'Kullanıcı tarafından moderasyona bildirildi.';
      await apiFetch('/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'message',
          targetId: reportTargetMsg.id,
          serverId: serverId || null,
          category: reportCategory,
          reason: detail,
        }),
      });
      showToast('Şikâyetiniz moderasyon ekibine iletildi.', 'success');
      setReportTargetMsg(null);
      setReportReasonText('');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Şikâyet gönderilemedi.', 'error');
    } finally {
      setReportSubmitting(false);
    }
  };

  const loadGifs = useCallback(async (q: string, category: string) => {
    setGifLoading(true);
    try {
      const res = await apiFetch<{
        configured: boolean;
        results: Array<{ id: string; title: string; previewUrl: string; url: string }>;
      }>(`/gifs/search?q=${encodeURIComponent(q || 'trending')}&category=${encodeURIComponent(category || 'all')}`);
      setGifConfigured(res.configured);
      setGifResults((res.results || []).filter((g) => Boolean(g.url && g.previewUrl)));
    } catch {
      setGifConfigured(false);
    } finally {
      setGifLoading(false);
    }
  }, []);

  const visibleGifResults = useMemo(
    () => gifResults.filter((g) => Boolean(g.url && g.previewUrl) && !brokenGifIds[g.id]),
    [gifResults, brokenGifIds]
  );

  const filteredStandardEmojis = useMemo(
    () => searchEmojis(emojiQuery, emojiCategory),
    [emojiQuery, emojiCategory]
  );

  const filteredServerEmojis = useMemo(() => {
    const q = emojiQuery.trim().toLowerCase();
    if (!q) return serverEmojis;
    return serverEmojis.filter((em) => em.name.toLowerCase().includes(q));
  }, [serverEmojis, emojiQuery]);

  useEffect(() => {
    if (pickerTab === 'gif') {
      const timer = window.setTimeout(() => void loadGifs(gifQuery, gifCategory), 220);
      return () => clearTimeout(timer);
    }
  }, [pickerTab, gifQuery, gifCategory, loadGifs]);

  // Mention autocomplete (users & mentionable server roles)
  const mentionQuery = useMemo(() => {
    const match = draft.match(/(?:^|\s)@([^\s@]{0,24})$/);
    return match ? match[1].toLowerCase() : null;
  }, [draft]);

  const mentionMatches = useMemo(() => {
    if (mentionQuery === null) return [];
    return mentionCandidates
      .filter(
        (u) =>
          u.username.toLowerCase().includes(mentionQuery) ||
          u.displayName.toLowerCase().includes(mentionQuery)
      )
      .slice(0, 5);
  }, [mentionQuery, mentionCandidates]);

  const roleMentionMatches = useMemo(() => {
    if (mentionQuery === null || mode !== 'channel') return [];
    return mentionableRoles
      .filter((r) => r.mentionable && !r.isDefault && r.name.toLowerCase().includes(mentionQuery))
      .slice(0, 4);
  }, [mentionQuery, mentionableRoles, mode]);

  const insertMention = (token: string) => {
    setDraft((prev) => prev.replace(/@([^\s@]{0,24})$/, `@${token} `));
  };

  const slashMatches = useMemo(() => {
    if (!draft.startsWith('/') || draft.includes('\n') || draft.includes(' ')) return [];
    const q = draft.toLowerCase();
    return SLASH_COMMANDS.filter((c) => {
      if (settings?.showGamesInAutocomplete === false && c.category === 'games') return false;
      return c.command.startsWith(q);
    });
  }, [draft, settings?.showGamesInAutocomplete]);

  const inlineEmojiColonQuery = useMemo(() => {
    if (draft.startsWith('/')) return null;
    const match = draft.match(/(?:^|\s):([a-z0-9ğüşıöç_]{2,20})$/i);
    return match ? match[1].toLowerCase() : null;
  }, [draft]);

  const inlineEmojiMatches = useMemo(() => {
    if (!inlineEmojiColonQuery || settings?.emojiAutocomplete === false) return { standard: [], custom: [] };
    return {
      standard: searchEmojis(inlineEmojiColonQuery).slice(0, 6),
      custom: serverEmojis.filter((em) => em.name.toLowerCase().includes(inlineEmojiColonQuery)).slice(0, 4),
    };
  }, [inlineEmojiColonQuery, settings?.emojiAutocomplete, serverEmojis]);

  const inlineStickerMatches = useMemo(() => {
    if (!inlineEmojiColonQuery || settings?.stickersInAutocomplete === false) return [];
    return ORBIT_STICKER_PRESETS.filter(
      (st) => st.keyword.includes(inlineEmojiColonQuery) || st.label.toLowerCase().includes(inlineEmojiColonQuery)
    );
  }, [inlineEmojiColonQuery, settings?.stickersInAutocomplete]);

  const insertInlineEmojiToken = (token: string) => {
    setDraft((prev) => prev.replace(/:([a-z0-9ğüşıöç_]{2,20})$/i, `${token} `));
    composerRef.current?.focus();
  };

  const handleToggleQuickLock = async () => {
    if (mode !== 'channel' || !canManageChannels || channelModBusy) return;
    setChannelModBusy(true);
    try {
      await apiFetch(`/channels/${targetId}`, {
        method: 'PATCH',
        body: JSON.stringify({ isLocked: !isLocked }),
      });
      showToast(!isLocked ? 'Kanal mesaj gönderimine kilitlendi.' : 'Kanal kilidi açıldı.', 'info');
      onChannelUpdated?.();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Kanal kilidi değiştirilemedi.', 'error');
    } finally {
      setChannelModBusy(false);
    }
  };

  const handleQuickSlowmode = async (seconds: number) => {
    if (mode !== 'channel' || !canManageChannels || channelModBusy) return;
    setChannelModBusy(true);
    try {
      await apiFetch(`/channels/${targetId}`, {
        method: 'PATCH',
        body: JSON.stringify({ slowmodeSeconds: seconds }),
      });
      showToast(seconds > 0 ? `Yavaş mod ${seconds} saniye olarak ayarlandı.` : 'Yavaş mod kapatıldı.', 'info');
      onChannelUpdated?.();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Yavaş mod ayarlanamadı.', 'error');
    } finally {
      setChannelModBusy(false);
    }
  };

  const handleSummarizeChannel = useCallback(async () => {
    if (mode !== 'channel' || aiSummarizing) return;
    setAiSummarizing(true);
    try {
      const res = await apiFetch<{ summary: string; messageCount: number; model: string }>('/ai/summarize', {
        method: 'POST',
        body: JSON.stringify({ channelId: targetId, limit: 50 }),
      });
      setAiSummary(res);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Sohbet özetlenemedi.', 'error');
    } finally {
      setAiSummarizing(false);
    }
  }, [aiSummarizing, mode, showToast, targetId]);

  useEffect(() => {
    const onToggleFilter = () => setFilterOpen((prev) => !prev);
    const onAiSummarize = () => {
      void handleSummarizeChannel();
    };
    window.addEventListener('orbit:toggle-filter', onToggleFilter);
    window.addEventListener('orbit:ai-summarize', onAiSummarize);
    return () => {
      window.removeEventListener('orbit:toggle-filter', onToggleFilter);
      window.removeEventListener('orbit:ai-summarize', onAiSummarize);
    };
  }, [handleSummarizeChannel]);

  const isCompact = settings?.messageDensity === 'compact';
  const typingNames = Object.values(typingUsers);

  const visibleMessages = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        m.content.toLowerCase().includes(q) ||
        m.author.displayName.toLowerCase().includes(q) ||
        m.author.username.toLowerCase().includes(q)
    );
  }, [messages, filterQuery]);

  return (
    <div
      className="relative flex flex-col h-full min-h-0"
      onDragOver={(e) => {
        if (!canSend || !canAttachFiles) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        if (!canSend || !canAttachFiles) return;
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files?.length) {
          void uploadFileList(Array.from(e.dataTransfer.files));
        }
      }}
    >
      {dragOver && (
        <div className="absolute inset-3 z-30 rounded-2xl border-2 border-dashed border-[#A855F7] bg-[#7C3AED]/10 backdrop-blur-sm flex items-center justify-center pointer-events-none">
          <div className="text-center space-y-1">
            <Paperclip className="w-7 h-7 text-[#C084FC] mx-auto" />
            <p className="text-sm font-semibold text-[#C084FC]">Dosyaları yüklemek için bırakın</p>
          </div>
        </div>
      )}

      {/* On-demand In-Chat Filter Bar (opened from header menu) */}
      {filterOpen && (
        <div className="px-3 sm:px-4 py-2 border-b border-slate-200 dark:border-[#29293D] bg-white/95 dark:bg-[#10111B]/95 flex items-center gap-2 shrink-0">
          <Search className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
          <input
            type="text"
            autoFocus
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Bu sohbette mesaj filtrele..."
            className="flex-1 bg-transparent text-xs focus:outline-none text-slate-800 dark:text-[#F8FAFC]"
          />
          {filterQuery && (
            <span className="text-[11px] font-mono text-cyan-500 tabular-nums shrink-0">
              {visibleMessages.length} sonuç
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setFilterQuery('');
              setFilterOpen(false);
            }}
            aria-label="Filtreyi kapat"
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {(aiSummary || aiSummarizing) && (
        <div className="mx-3 sm:mx-4 mt-2.5 p-3 rounded-2xl border border-[#7C3AED]/35 bg-[#7C3AED]/10 text-xs space-y-1.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[#C084FC] flex items-center gap-1.5">
              {aiSummarizing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              {aiSummarizing ? 'Kanal özetleniyor...' : `Yapay Zekâ Kanal Özeti (${aiSummary?.messageCount || 0} mesaj)`}
            </span>
            {aiSummary && (
              <button
                type="button"
                onClick={() => setAiSummary(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
                aria-label="Özeti kapat"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {aiSummary && (
            <p className="text-slate-700 dark:text-[#F8FAFC] whitespace-pre-wrap leading-relaxed">{aiSummary.summary}</p>
          )}
        </div>
      )}

      {/* Message List */}
      <div
        ref={scrollContainerRef}
        onScroll={() => {
          const el = scrollContainerRef.current;
          if (!el) return;
          const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
          setShowScrollBottom(dist > 260);
        }}
        className="flex-1 overflow-y-auto px-2.5 sm:px-4 py-2.5 space-y-0.5"
      >
        {hasMore && (
          <div className="flex justify-center pb-4">
            <button
              type="button"
              onClick={loadOlderMessages}
              disabled={loadingMore}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-slate-200/70 dark:bg-[#19192A] hover:bg-slate-200 dark:hover:bg-[#222238] text-slate-700 dark:text-[#F8FAFC] flex items-center gap-2 border dark:border-[#29293D]"
            >
              {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Eski mesajları yükle
            </button>
          </div>
        )}

        {loading ? (
          <div className="space-y-4 py-4">
            {[
              { name: 'w-32', line1: 'w-3/4', line2: 'w-1/2' },
              { name: 'w-28', line1: 'w-5/6', line2: 'w-2/3' },
              { name: 'w-36', line1: 'w-2/3', line2: '' },
              { name: 'w-24', line1: 'w-4/5', line2: 'w-1/3' },
            ].map((row, idx) => (
              <div key={idx} className="flex gap-3">
                <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-[#19192A] orbit-skeleton shrink-0" />
                <div className="flex-1 space-y-2 pt-0.5">
                  <div className={`h-3.5 ${row.name} bg-slate-200 dark:bg-[#19192A] rounded-md orbit-skeleton`} />
                  <div className={`h-4 ${row.line1} bg-slate-200 dark:bg-[#19192A] rounded-md orbit-skeleton`} />
                  {row.line2 && (
                    <div className={`h-3.5 ${row.line2} bg-slate-200/80 dark:bg-[#19192A]/80 rounded-md orbit-skeleton`} />
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : visibleMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
            <div className="max-w-md w-full p-6 rounded-3xl border border-[#7C3AED]/25 bg-gradient-to-br from-[#7C3AED]/10 via-sky-500/5 to-transparent space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#7C3AED] to-cyan-500 text-white flex items-center justify-center mx-auto shadow-md shadow-[#7C3AED]/25 font-display font-bold text-lg">
                {filterQuery.trim() ? <Search className="w-5 h-5" /> : mode === 'channel' ? '#' : '@'}
              </div>
              <h3 className="text-base font-bold font-display">
                {filterQuery.trim()
                  ? 'Eşleşen mesaj bulunamadı'
                  : channelName
                  ? `#${channelName} kanalına hoş geldiniz`
                  : 'Sohbet başlangıcı'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-[#A1A1B5] leading-relaxed">
                {filterQuery.trim()
                  ? 'Farklı bir anahtar kelime deneyin veya filtreyi temizleyin.'
                  : 'Burada henüz mesaj yok. İlk mesajı gönderin, dosya paylaşın veya /yardim komutunu deneyin.'}
              </p>
            </div>
          </div>
        ) : (
          visibleMessages.map((msg, idx) => {
            const prev = visibleMessages[idx - 1];
            const showDateDivider = !prev || !isSameCalendarDay(prev.createdAt, msg.createdAt);
            const grouped =
              !isCompact &&
              prev &&
              !showDateDivider &&
              prev.authorId === msg.authorId &&
              !msg.replyTo &&
              !msg.poll &&
              !prev.deletedAt &&
              !msg.deletedAt &&
              parseUtcMs(msg.createdAt) - parseUtcMs(prev.createdAt) < 5 * 60 * 1000;

            const isOwn = msg.authorId === me?.userId;
            const mentionsMe = Boolean(
              me &&
                !isOwn &&
                !msg.deletedAt &&
                msg.content.toLowerCase().includes(`@${me.username.toLowerCase()}`)
            );
            const gifUrlInText = !msg.deletedAt ? extractGifUrl(msg.content) : null;
            const isGifOnlyMessage = Boolean(gifUrlInText && msg.content.trim() === gifUrlInText);
            const urlInText = !msg.deletedAt && !gifUrlInText ? extractFirstUrl(msg.content) : null;
            const preview = urlInText ? linkPreviews[urlInText] : null;
            const mobileBarOpen = mobileActiveMsgId === msg.id;

            return (
              <React.Fragment key={msg.id}>
                {showDateDivider && (
                  <div className="flex items-center gap-3 py-2.5 select-none">
                    <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800/80" />
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {formatDateDivider(msg.createdAt)}
                    </span>
                    <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800/80" />
                  </div>
                )}

                <div
                  data-message-id={!msg.deletedAt && !msg.id.startsWith('temp-') ? msg.id : undefined}
                  data-author-id={msg.authorId}
                  data-created-at={msg.createdAt}
                  onClick={(e) => {
                    if (msg.deletedAt || msg.id.startsWith('temp-') || editingId === msg.id) return;
                    if (suppressMsgClickRef.current) {
                      suppressMsgClickRef.current = false;
                      return;
                    }
                    const targetEl = e.target instanceof HTMLElement ? e.target : null;
                    if (targetEl?.closest('a, button, input, textarea, select, video, audio, [role="button"]')) return;
                    if (window.getSelection()?.toString().trim()) return;
                    openMessageSheet(msg.id);
                  }}
                  onDoubleClick={(e) => {
                    if (msg.deletedAt || msg.id.startsWith('temp-') || editingId === msg.id) return;
                    if (settings?.doubleTapToReact === false) return;
                    const targetEl = e.target instanceof HTMLElement ? e.target : null;
                    if (targetEl?.closest('a, button, input, textarea, select, video, audio, [role="button"]')) return;
                    closeMessageSheet();
                    void handleReaction(msg.id, settings?.doubleTapEmoji || '❤️');
                  }}
                  onContextMenu={(e) => {
                    if (msg.deletedAt || msg.id.startsWith('temp-') || editingId === msg.id) return;
                    if (window.getSelection()?.toString().trim()) return;
                    e.preventDefault();
                    openMessageSheet(msg.id);
                  }}
                  onTouchStart={(e) => {
                    if (msg.deletedAt || msg.id.startsWith('temp-') || editingId === msg.id) return;
                    const targetEl = e.target instanceof HTMLElement ? e.target : null;
                    if (targetEl?.closest('a, button, input, textarea, select, video, audio, [role="button"]')) return;
                    const touch = e.touches[0];
                    if (!touch) return;
                    msgLongPressStartRef.current = { x: touch.clientX, y: touch.clientY };
                    msgSwipeTargetRef.current = { id: msg.id, x: touch.clientX, y: touch.clientY, triggered: false };
                    if (msgLongPressTimerRef.current) window.clearTimeout(msgLongPressTimerRef.current);
                    msgLongPressTimerRef.current = window.setTimeout(() => {
                      suppressMsgClickRef.current = true;
                      openMessageSheet(msg.id);
                    }, 420);
                  }}
                  onTouchMove={(e) => {
                    const touch = e.touches[0];
                    if (!touch) return;
                    const swipe = msgSwipeTargetRef.current;
                    if (swipe && swipe.id === msg.id && !swipe.triggered && settings?.swipeRightToReply !== false) {
                      const dx = touch.clientX - swipe.x;
                      const dy = touch.clientY - swipe.y;
                      if (dx < -58 && Math.abs(dy) < 28) {
                        swipe.triggered = true;
                        suppressMsgClickRef.current = true;
                        if (msgLongPressTimerRef.current) {
                          window.clearTimeout(msgLongPressTimerRef.current);
                          msgLongPressTimerRef.current = null;
                        }
                        try {
                          navigator.vibrate?.(10);
                        } catch {
                          // ignore
                        }
                        setReplyTo(msg);
                        composerRef.current?.focus();
                      }
                    }
                    if (!msgLongPressStartRef.current || !msgLongPressTimerRef.current) return;
                    const dist = Math.hypot(
                      touch.clientX - msgLongPressStartRef.current.x,
                      touch.clientY - msgLongPressStartRef.current.y
                    );
                    if (dist > 8) {
                      window.clearTimeout(msgLongPressTimerRef.current);
                      msgLongPressTimerRef.current = null;
                    }
                  }}
                  onTouchEnd={() => {
                    if (msgLongPressTimerRef.current) {
                      window.clearTimeout(msgLongPressTimerRef.current);
                      msgLongPressTimerRef.current = null;
                    }
                    const swipe = msgSwipeTargetRef.current;
                    msgSwipeTargetRef.current = null;
                    if (swipe && swipe.id === msg.id && !swipe.triggered && settings?.doubleTapToReact !== false) {
                      const now = Date.now();
                      if (lastMsgTapRef.current.id === msg.id && now - lastMsgTapRef.current.time < 280) {
                        lastMsgTapRef.current = { id: '', time: 0 };
                        suppressMsgClickRef.current = true;
                        closeMessageSheet();
                        void handleReaction(msg.id, settings?.doubleTapEmoji || '❤️');
                      } else {
                        lastMsgTapRef.current = { id: msg.id, time: now };
                      }
                    }
                  }}
                  onTouchCancel={() => {
                    msgSwipeTargetRef.current = null;
                    if (msgLongPressTimerRef.current) {
                      window.clearTimeout(msgLongPressTimerRef.current);
                      msgLongPressTimerRef.current = null;
                    }
                  }}
                  className={`group relative rounded-xl px-2 transition-colors hover:bg-slate-200/40 dark:hover:bg-white/[0.025] ${
                    !msg.deletedAt && !msg.id.startsWith('temp-') ? 'cursor-pointer' : ''
                  } ${
                    grouped ? 'py-[2px]' : isCompact ? 'py-0.5 mt-1' : 'py-1 mt-2'
                  } ${msg.isPinned ? 'bg-indigo-500/[0.04]' : ''} ${
                    mentionsMe ? 'ring-1 ring-amber-400/35 bg-amber-500/[0.07]' : ''
                  } ${mobileBarOpen ? 'bg-[#7C3AED]/10 dark:bg-[#7C3AED]/15' : ''}`}
                >
                  {/* Reply reference */}
                  {msg.replyTo && !msg.deletedAt && (
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pl-11 mb-0.5">
                      <CornerUpLeft className="w-3 h-3 shrink-0" />
                      <span className="font-semibold text-slate-700 dark:text-slate-300">{msg.replyTo.authorName}</span>
                      <span className="truncate max-w-md">{msg.replyTo.content}</span>
                    </div>
                  )}

                  <div className="flex items-start gap-2.5">
                    {grouped ? (
                      <span className="w-9 text-[11px] font-mono text-slate-400/75 dark:text-slate-500 text-right pt-0.5 select-none shrink-0 tabular-nums">
                        {formatTime(msg.createdAt)}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenProfile(msg.authorId)}
                        className="shrink-0 mt-0.5 focus:outline-none"
                      >
                        <UserAvatar
                          src={msg.author.avatarUrl}
                          name={msg.author.displayName}
                          status={msg.author.status}
                          frame={msg.author.avatarFrame}
                          size="md"
                          showStatus={false}
                        />
                      </button>
                    )}

                    <div className="flex-1 min-w-0">
                      {!grouped && (
                        <div className="flex items-center gap-1.5 flex-wrap leading-tight">
                          <button
                            type="button"
                            onClick={() => onOpenProfile(msg.authorId)}
                            style={!msg.webhookName && memberRoleColors[msg.authorId] ? { color: memberRoleColors[msg.authorId] } : undefined}
                            className="text-[14px] font-semibold hover:underline text-slate-900 dark:text-slate-100 inline-flex items-center gap-1"
                          >
                            <span>{msg.webhookName || msg.author.displayName}</span>
                            {(msg.webhookName || msg.author.isBot) && (
                              <BotBadge verified={Boolean(msg.author.isVerifiedBot)} />
                            )}
                            {!msg.webhookName && serverOwnerId && msg.authorId === serverOwnerId && (
                              <Crown className="w-3.5 h-3.5 text-amber-400 inline shrink-0" aria-label="Sunucu Sahibi" />
                            )}
                          </button>
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                            {formatTime(msg.createdAt)}
                          </span>
                          {msg.isAnnouncement && (
                            <span className="text-[11px] font-medium text-[#7C3AED] dark:text-[#C084FC]">· Duyuru</span>
                          )}
                          {msg.isPinned && (
                            <span className="text-[11px] font-medium text-[#F59E0B] inline-flex items-center gap-0.5">
                              · <Pin className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                      )}

                      {msg.deletedAt ? (
                        <p className="text-xs italic text-slate-500 dark:text-[#A1A1B5] py-0.5">Bu mesaj silindi.</p>
                      ) : editingId === msg.id ? (
                        <div className="mt-1 flex items-center gap-2">
                          <input
                            type="text"
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleEditSave(msg.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            autoFocus
                            className="flex-1 h-9 px-3 rounded-lg bg-white dark:bg-[#19192A] border border-[#A855F7]/60 text-sm focus:outline-none focus:ring-2 focus:ring-[#A855F7]"
                          />
                          <button
                            type="button"
                            onClick={() => void handleEditSave(msg.id)}
                            className="h-9 px-3 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Kaydet
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="h-9 px-2.5 rounded-lg text-xs text-slate-500 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white"
                          >
                            İptal
                          </button>
                        </div>
                      ) : (
                        <>
                          {msg.content && !isGifOnlyMessage && (() => {
                            const activeBubble =
                              msg.authorId === me?.userId &&
                              me?.nitroTier === 'nitro' &&
                              settings?.bubbleStyle &&
                              ['nova_pulse', 'aurora_glass', 'nebula_shimmer', 'cyber_edge'].includes(settings.bubbleStyle)
                                ? settings.bubbleStyle
                                : msg.authorId === me?.userId && settings?.bubbleStyle === 'rounded'
                                ? 'rounded'
                                : msg.authorId === me?.userId && settings?.bubbleStyle === 'glass'
                                ? 'glass'
                                : null;

                            const chatEffectClass =
                              msg.author.equippedChatEffect && msg.author.equippedChatEffect !== 'none'
                                ? CHAT_EFFECT_CATALOG.find((e) => e.key === msg.author.equippedChatEffect)?.effectClass || ''
                                : '';

                            const bubbleClass =
                              activeBubble === 'nova_pulse' ||
                              activeBubble === 'aurora_glass' ||
                              activeBubble === 'nebula_shimmer' ||
                              activeBubble === 'cyber_edge'
                                ? `mt-1 inline-block max-w-full orbit-bubble-${activeBubble}`
                                : activeBubble === 'rounded'
                                ? 'mt-1 inline-block max-w-full rounded-2xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] px-3 py-1.5'
                                : activeBubble === 'glass'
                                ? 'mt-1 inline-block max-w-full rounded-2xl bg-white/10 dark:bg-white/[0.04] backdrop-blur-md border border-white/15 px-3 py-1.5'
                                : chatEffectClass
                                ? `mt-1 inline-block max-w-full ${chatEffectClass}`
                                : '';

                            const revealSpoilers =
                              settings?.spoilerDisplayMode === 'always' ||
                              (settings?.spoilerDisplayMode === 'moderated' && (canDeleteOthers || canManageChannels));

                            const body = (
                              <FormattedMessageContent
                                content={msg.content}
                                mentionMap={mentionLookupMap}
                                roleMentionMap={roleMentionMap}
                                emojiMap={emojiLookupMap}
                                onOpenProfile={onOpenProfile}
                                edited={Boolean(msg.editedAt)}
                                dimmed={msg.status === 'sending'}
                                alwaysRevealSpoilers={revealSpoilers}
                              />
                            );
                            return bubbleClass ? <div className={bubbleClass}>{body}</div> : body;
                          })()}

                          {msg.forwardedFrom && (
                            <div className="mt-2 max-w-lg rounded-xl border border-[#7C3AED]/25 bg-slate-100/80 dark:bg-[#151522] p-2.5 space-y-1">
                              <div className="flex items-center gap-1.5 text-[11px] text-[#C084FC] font-semibold">
                                <Forward className="w-3 h-3" />
                                <span>İletilen Mesaj · {msg.forwardedFrom.authorName}</span>
                                {msg.forwardedFrom.channelName && (
                                  <span className="text-slate-400 dark:text-[#A1A1B5] font-normal">(#{msg.forwardedFrom.channelName})</span>
                                )}
                              </div>
                              <p className="text-xs text-slate-600 dark:text-[#F8FAFC] whitespace-pre-wrap break-words">
                                {msg.forwardedFrom.content}
                              </p>
                            </div>
                          )}

                          {msg.poll && <PollCard poll={msg.poll} onVote={(pid, oid) => void handlePollVote(pid, oid)} />}

                          {msg.status === 'failed' && (
                            <button
                              type="button"
                              onClick={() => void handleRetryFailed(msg)}
                              className="mt-1 inline-flex items-center gap-1.5 text-xs text-[#EF4444] hover:text-red-300 font-medium"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Gönderilemedi — Tekrar dene
                            </button>
                          )}

                          {gifUrlInText && (() => {
                            const mediaFilter = settings?.sensitiveMediaFilter || 'blur';
                            const isFromFriendOrMe = isOwn || friendIds.has(msg.authorId);
                            const gifRevealKey = `gif-${msg.id}`;
                            const gifRevealed = Boolean(revealedMediaIds[gifRevealKey]);
                            const hiddenByEmbedSetting = settings?.showEmbedImages === false && !gifRevealed;
                            const shouldBlockGif = mediaFilter === 'block' && !isFromFriendOrMe && !gifRevealed;
                            const shouldBlurGif = mediaFilter === 'blur' && !isOwn && !gifRevealed;
                            const pausedByAutoplay =
                              (settings?.autoplayAnimations === false || settings?.dataSaverMode === true) && !playingGifIds[msg.id];

                            if (hiddenByEmbedSetting) {
                              return (
                                <button
                                  type="button"
                                  onClick={() => setRevealedMediaIds((prev) => ({ ...prev, [gifRevealKey]: true }))}
                                  className="mt-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-100/80 dark:bg-[#151522] text-xs text-slate-600 dark:text-[#A1A1B5] hover:border-[#A855F7]/50 inline-flex items-center gap-2 transition-colors"
                                >
                                  <ImageIcon className="w-4 h-4 text-[#A855F7] shrink-0" />
                                  <span>Bağlantı görseli gizli · Görüntülemek için dokun</span>
                                </button>
                              );
                            }

                            if (shouldBlockGif) {
                              return (
                                <button
                                  type="button"
                                  onClick={() => setRevealedMediaIds((prev) => ({ ...prev, [gifRevealKey]: true }))}
                                  className="mt-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-100/80 dark:bg-[#151522] text-xs text-slate-600 dark:text-[#A1A1B5] hover:border-[#A855F7]/50 inline-flex items-center gap-2 transition-colors"
                                >
                                  <Shield className="w-4 h-4 text-[#A855F7] shrink-0" />
                                  <span>Arkadaş dışı GIF gizlendi · Görüntülemek için tıkla</span>
                                </button>
                              );
                            }

                            if (pausedByAutoplay) {
                              return (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRevealedMediaIds((prev) => ({ ...prev, [gifRevealKey]: true }));
                                    setPlayingGifIds((prev) => ({ ...prev, [msg.id]: true }));
                                  }}
                                  className="mt-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-100/80 dark:bg-[#151522] text-xs text-slate-700 dark:text-[#F8FAFC] hover:border-[#A855F7]/50 inline-flex items-center gap-2 transition-colors"
                                >
                                  <Play className="w-4 h-4 text-[#A855F7] shrink-0" />
                                  <span>
                                    {settings?.dataSaverMode ? 'Veri Tasarrufu · GIF oynatmak için dokun' : 'GIF Duraklatıldı · Oynatmak için tıkla'}
                                  </span>
                                </button>
                              );
                            }

                            return (
                              <div className="relative mt-1.5 inline-block rounded-xl overflow-hidden border border-slate-200 dark:border-[#29293D] bg-[#0B0B12]">
                                <img
                                  src={resolveMediaUrl(gifUrlInText) || gifUrlInText}
                                  alt="GIF"
                                  referrerPolicy="no-referrer"
                                  className={`max-h-56 object-contain transition duration-200 ${
                                    shouldBlurGif ? 'blur-xl scale-105 opacity-80' : ''
                                  }`}
                                />
                                {shouldBlurGif && (
                                  <button
                                    type="button"
                                    onClick={() => setRevealedMediaIds((prev) => ({ ...prev, [gifRevealKey]: true }))}
                                    className="absolute inset-0 flex items-center justify-center bg-[#0B0B12]/45 text-white text-xs font-semibold gap-1.5 hover:bg-[#0B0B12]/55 transition-colors"
                                  >
                                    <Eye className="w-4 h-4" />
                                    <span>GIF&apos;i Göster</span>
                                  </button>
                                )}
                              </div>
                            );
                          })()}

                          {settings?.linkPreviewsEnabled !== false && !settings?.dataSaverMode && preview && !gifUrlInText && (
                            <a
                              href={preview.url}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-2 block max-w-md rounded-xl border border-slate-200 dark:border-[#29293D] bg-white/70 dark:bg-[#151522] p-3 hover:border-[#A855F7]/50 transition-colors"
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                                <span>{preview.domain}</span>
                                <ExternalLink className="w-3 h-3" />
                              </div>
                              <p className="text-sm font-semibold mt-0.5 line-clamp-1">{preview.title}</p>
                              {preview.description && (
                                <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5 line-clamp-2">
                                  {preview.description}
                                </p>
                              )}
                            </a>
                          )}

                          {/* Attachments */}
                          {msg.attachments.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-2">
                              {msg.attachments.map((att) => {
                                const resolvedUrl = resolveMediaUrl(att.url) || att.url;
                                const mediaFilter = settings?.sensitiveMediaFilter || 'blur';
                                const isFromFriendOrMe = isOwn || friendIds.has(msg.authorId);
                                const revealed = Boolean(revealedMediaIds[att.id]);
                                const isVisualMedia = att.mimeType.startsWith('image/') || att.mimeType.startsWith('video/');

                                if (
                                  isVisualMedia &&
                                  (settings?.showUploadedMedia === false || settings?.dataSaverMode === true) &&
                                  !revealed
                                ) {
                                  return (
                                    <button
                                      key={att.id}
                                      type="button"
                                      onClick={() => setRevealedMediaIds((prev) => ({ ...prev, [att.id]: true }))}
                                      className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-100/80 dark:bg-[#151522] text-xs text-slate-600 dark:text-[#A1A1B5] hover:border-[#A855F7]/50 inline-flex items-center gap-2 transition-colors"
                                    >
                                      <ImageIcon className="w-4 h-4 text-[#A855F7] shrink-0" />
                                      <span>
                                        {settings?.dataSaverMode
                                          ? `Veri Tasarrufu (${att.fileName}) · Yüklemek için dokun`
                                          : `Medya gizli (${att.fileName}) · Göster`}
                                      </span>
                                    </button>
                                  );
                                }

                                if (isVisualMedia && mediaFilter === 'block' && !isFromFriendOrMe && !revealed) {
                                  return (
                                    <button
                                      key={att.id}
                                      type="button"
                                      onClick={() => setRevealedMediaIds((prev) => ({ ...prev, [att.id]: true }))}
                                      className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-100/80 dark:bg-[#151522] text-xs text-slate-600 dark:text-[#A1A1B5] hover:border-[#A855F7]/50 inline-flex items-center gap-2 transition-colors"
                                    >
                                      <Shield className="w-4 h-4 text-[#A855F7] shrink-0" />
                                      <span>Arkadaş dışı medya gizlendi ({att.fileName}) · Göster</span>
                                    </button>
                                  );
                                }

                                if (att.mimeType.startsWith('image/')) {
                                  const shouldBlur = mediaFilter === 'blur' && !isOwn && !revealed;
                                  if (shouldBlur) {
                                    return (
                                      <div
                                        key={att.id}
                                        className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-[#29293D] max-w-xs"
                                      >
                                        <img
                                          src={resolvedUrl}
                                          alt={att.fileName}
                                          referrerPolicy="no-referrer"
                                          className="max-h-64 object-cover blur-xl scale-105 opacity-80"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => setRevealedMediaIds((prev) => ({ ...prev, [att.id]: true }))}
                                          className="absolute inset-0 flex items-center justify-center bg-[#0B0B12]/45 text-white text-xs font-semibold gap-1.5 hover:bg-[#0B0B12]/55 transition-colors px-3 text-center"
                                        >
                                          <Eye className="w-4 h-4 shrink-0" />
                                          <span>Görseli Göster</span>
                                        </button>
                                      </div>
                                    );
                                  }
                                  return (
                                    <a
                                      key={att.id}
                                      href={resolvedUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="block rounded-xl overflow-hidden border border-slate-200 dark:border-[#29293D] max-w-xs"
                                    >
                                      <img
                                        src={resolvedUrl}
                                        alt={att.fileName}
                                        referrerPolicy="no-referrer"
                                        className="max-h-64 object-cover"
                                      />
                                      {settings?.showMediaAltText !== false && att.fileName && (
                                        <span className="block px-2.5 py-1 text-[10px] text-slate-500 dark:text-[#A1A1B5] bg-slate-50/90 dark:bg-[#10111B] border-t border-slate-200 dark:border-[#29293D] truncate">
                                          {att.fileName}
                                        </span>
                                      )}
                                    </a>
                                  );
                                }
                                if (att.mimeType.startsWith('video/')) {
                                  const shouldBlur = mediaFilter === 'blur' && !isOwn && !revealed;
                                  if (shouldBlur) {
                                    return (
                                      <div
                                        key={att.id}
                                        className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-[#29293D] max-w-sm bg-[#0B0B12]"
                                      >
                                        <video
                                          src={resolvedUrl}
                                          className="max-h-64 max-w-sm blur-xl scale-105 opacity-70 pointer-events-none"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => setRevealedMediaIds((prev) => ({ ...prev, [att.id]: true }))}
                                          className="absolute inset-0 flex items-center justify-center bg-[#0B0B12]/45 text-white text-xs font-semibold gap-1.5 hover:bg-[#0B0B12]/55 transition-colors px-3"
                                        >
                                          <Eye className="w-4 h-4 shrink-0" />
                                          <span>Videoyu Göster</span>
                                        </button>
                                      </div>
                                    );
                                  }
                                  return (
                                    <video
                                      key={att.id}
                                      src={resolvedUrl}
                                      controls
                                      className="max-h-64 max-w-sm rounded-xl border border-slate-200 dark:border-[#29293D]"
                                    />
                                  );
                                }
                                if (att.mimeType.startsWith('audio/')) {
                                  return <VoiceNotePlayer key={att.id} url={resolvedUrl} fileName={att.fileName} />;
                                }
                                return (
                                  <a
                                    key={att.id}
                                    href={resolvedUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#151522] hover:border-[#A855F7]/50 max-w-xs"
                                  >
                                    <FileText className="w-5 h-5 text-[#A855F7] shrink-0" />
                                    <div className="min-w-0 flex-1">
                                      <p className="text-xs font-medium truncate">{att.fileName}</p>
                                      <p className="text-[11px] font-mono text-slate-500 dark:text-[#A1A1B5]">
                                        {formatBytes(att.sizeBytes)}
                                      </p>
                                    </div>
                                    <Download className="w-4 h-4 text-slate-400 shrink-0" />
                                  </a>
                                );
                              })}
                            </div>
                          )}

                          {/* Thread Summary Pill */}
                          {mode === 'channel' && msg.threadSummary && (
                            <button
                              type="button"
                              onClick={() => onOpenThread?.(msg.threadSummary!.id)}
                              className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#7C3AED]/10 border border-[#7C3AED]/30 hover:bg-[#7C3AED]/20 text-xs text-[#C084FC] font-medium transition-colors"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span className="truncate max-w-[200px]">{msg.threadSummary.title}</span>
                              <span className="font-mono text-[11px] text-[#A855F7]">
                                · {msg.threadSummary.replyCount} yanıt · Alt Konuyu Aç
                              </span>
                            </button>
                          )}

                          {/* Reactions */}
                          {settings?.showReactions !== false && msg.reactions.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {msg.reactions.map((r) => (
                                <button
                                  key={r.emoji}
                                  type="button"
                                  onClick={() => void handleReaction(msg.id, r.emoji)}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-mono border transition-colors tabular-nums ${
                                    r.reactedByMe
                                      ? 'bg-[#7C3AED]/20 border-[#A855F7]/50 text-[#7C3AED] dark:text-[#C084FC]'
                                      : 'bg-slate-100 dark:bg-[#19192A] border-slate-200 dark:border-[#29293D] text-slate-600 dark:text-[#F8FAFC]'
                                  }`}
                                >
                                  <span>{r.emoji}</span>
                                  <span>{r.count}</span>
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Per-Message Read Receipts */}
                          {!msg.id.startsWith('temp-') && msg.status !== 'sending' && msg.status !== 'failed' && (() => {
                            const readers = msg.readBy || [];
                            const readCount = Math.max(msg.readCount || 0, readers.length);
                            const tooltipText = readers
                              .slice(0, 8)
                              .map((r) => `${r.displayName} (${formatTime(r.readAt)})`)
                              .join(', ');
                            if (isOwn) {
                              return (
                                <div
                                  className="mt-1 flex items-center gap-1.5 text-[10px] select-none"
                                  title={readCount > 0 ? `Görenler: ${tooltipText}` : 'İletildi — Henüz görülmedi'}
                                >
                                  {readCount > 0 ? (
                                    <>
                                      <CheckCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                      <span className="font-semibold text-emerald-400">Görüldü</span>
                                      {readers.length > 0 && (
                                        <span className="inline-flex items-center -space-x-1 ml-0.5">
                                          {readers.slice(0, 3).map((r) => (
                                            <span
                                              key={r.userId}
                                              className="w-3.5 h-3.5 rounded-full ring-1 ring-[#151522] bg-[#7C3AED]/30 overflow-hidden inline-flex items-center justify-center text-[8px] font-bold text-[#F8FAFC]"
                                            >
                                              {r.avatarUrl ? (
                                                <img
                                                  src={resolveMediaUrl(r.avatarUrl) || r.avatarUrl}
                                                  alt={r.displayName}
                                                  className="w-full h-full object-cover"
                                                />
                                              ) : (
                                                r.displayName[0]?.toUpperCase()
                                              )}
                                            </span>
                                          ))}
                                        </span>
                                      )}
                                      {readCount > 1 && (
                                        <span className="text-slate-400 dark:text-[#A1A1B5] font-mono tabular-nums">
                                          · {readCount}
                                        </span>
                                      )}
                                    </>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-slate-400/75 dark:text-[#A1A1B5]/60">
                                      <Check className="w-3 h-3" />
                                      <span>İletildi</span>
                                    </span>
                                  )}
                                </div>
                              );
                            }
                            if (readCount > 0) {
                              return (
                                <div
                                  className="mt-1 hidden group-hover:flex items-center gap-1 text-[10px] text-slate-400 dark:text-[#A1A1B5]"
                                  title={`Görenler: ${tooltipText}`}
                                >
                                  <CheckCheck className="w-3 h-3 text-emerald-400/80" />
                                  <span>{readCount} kişi gördü</span>
                                </div>
                              );
                            }
                            return null;
                          })()}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Desktop Streamlined Hover Action Bar */}
                  {!msg.deletedAt && !msg.id.startsWith('temp-') && (
                    <div
                      className="hidden sm:flex transition-opacity duration-150 absolute -top-3 right-3 items-center gap-0.5 rounded-xl bg-white/95 dark:bg-[#161726]/95 backdrop-blur-md border border-slate-200/90 dark:border-[#2E3048] shadow-xl p-0.5 z-10 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto"
                    >
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setReactingMessageId(reactingMessageId === msg.id ? null : msg.id)}
                          title="Tepki ekle"
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A] text-slate-500 dark:text-[#A1A1B5] orbit-press"
                        >
                          <Smile className="w-3.5 h-3.5" />
                        </button>
                        {reactingMessageId === msg.id && (
                          <div className="absolute right-0 top-8 z-30 bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] rounded-xl p-2 shadow-xl grid grid-cols-4 gap-1 w-40 animate-orbit-pop">
                            {QUICK_EMOJIS.slice(0, 8).map((em) => (
                              <button
                                key={em}
                                type="button"
                                onClick={() => void handleReaction(msg.id, em)}
                                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A] text-base orbit-press"
                              >
                                {em}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTo(msg);
                          setMobileActiveMsgId(null);
                        }}
                        title="Yanıtla"
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A] text-slate-500 dark:text-slate-300 orbit-press"
                      >
                        <CornerUpLeft className="w-3.5 h-3.5" />
                      </button>
                      {mode === 'channel' && onOpenThread ? (
                        <button
                          type="button"
                          onClick={() => {
                            void handleOpenOrCreateThread(msg);
                            setMobileActiveMsgId(null);
                          }}
                          title="Alt Konu Aç"
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A] text-slate-500 dark:text-slate-300 orbit-press"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                        </button>
                      ) : (isOwn || canEditOthers) ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(msg.id);
                            setEditDraft(msg.content);
                            setMobileActiveMsgId(null);
                          }}
                          title="Düzenle"
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A] text-slate-500 dark:text-slate-300 orbit-press"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => {
                          setReactingMessageId(null);
                          openMessageSheet(msg.id);
                        }}
                        title="Tüm Seçenekler (İlet, Sabitle, Hatırlatıcı, Düzenle, Sil)"
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A] text-slate-500 dark:text-slate-300 orbit-press"
                      >
                        <MoreHorizontal className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </React.Fragment>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Detailed Message Action Sheet (Tap / Long-Press / Right-Click) */}
      {mobileActiveMsgId && (() => {
        const sheetMsg = visibleMessages.find((m) => m.id === mobileActiveMsgId && !m.deletedAt);
        if (!sheetMsg) return null;
        const sheetIsOwn = sheetMsg.authorId === me?.userId;
        const sheetReaders = sheetMsg.readBy || [];
        const sheetReadCount = Math.max(sheetMsg.readCount || 0, sheetReaders.length);
        const emojiList = sheetAllEmojisOpen ? QUICK_EMOJIS : QUICK_EMOJIS.slice(0, 7);

        return (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4"
            onClick={closeMessageSheet}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#141522] border-t sm:border border-slate-200 dark:border-[#29293D] p-4 pb-safe max-h-[86dvh] overflow-y-auto space-y-3 shadow-2xl animate-orbit-pop"
            >
              <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600/70 mx-auto sm:hidden" />

              {/* Detailed Message Preview Header */}
              <div className="p-3 rounded-2xl bg-slate-100/90 dark:bg-[#19192A]/95 border border-slate-200 dark:border-[#29293D] space-y-2">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar
                      src={sheetMsg.author.avatarUrl}
                      name={sheetMsg.webhookName || sheetMsg.author.displayName}
                      status={sheetMsg.author.status}
                      frame={sheetMsg.author.avatarFrame}
                      size="sm"
                      showStatus={false}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className="text-xs font-bold truncate text-slate-900 dark:text-[#F8FAFC]"
                          style={
                            !sheetMsg.webhookName && memberRoleColors[sheetMsg.authorId]
                              ? { color: memberRoleColors[sheetMsg.authorId] }
                              : undefined
                          }
                        >
                          {sheetMsg.webhookName || sheetMsg.author.displayName}
                        </span>
                        {(sheetMsg.webhookName || sheetMsg.author.isBot) && (
                          <BotBadge verified={Boolean(sheetMsg.author.isVerifiedBot)} />
                        )}
                      </div>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-[#A1A1B5] tabular-nums">
                        {formatFullDateTime(sheetMsg.createdAt)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={closeMessageSheet}
                    aria-label="Menüyü kapat"
                    className="p-1.5 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#222238]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words line-clamp-3 leading-relaxed">
                  {sheetMsg.content || (sheetMsg.attachments.length > 0 ? `${sheetMsg.attachments.length} dosya eki` : 'Mesaj')}
                </p>

                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  {sheetMsg.editedAt && (
                    <span className="px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-[#222238] text-slate-600 dark:text-[#A1A1B5] font-medium">
                      Düzenlendi · {formatTime(sheetMsg.editedAt)}
                    </span>
                  )}
                  {sheetMsg.isPinned && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-300 font-medium inline-flex items-center gap-1">
                      <Pin className="w-2.5 h-2.5" /> Sabitlendi
                    </span>
                  )}
                  {sheetMsg.attachments.length > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-600 dark:text-sky-300 font-medium">
                      {sheetMsg.attachments.length} ek dosya
                    </span>
                  )}
                  {sheetReadCount > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-medium inline-flex items-center gap-1">
                      <CheckCheck className="w-2.5 h-2.5" /> {sheetReadCount} kişi gördü
                    </span>
                  )}
                </div>
              </div>

              {sheetMode === 'edit' ? (
                <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-cyan-600 dark:text-cyan-400 flex items-center gap-1.5">
                      <Edit3 className="w-3.5 h-3.5" />
                      Mesajı Düzenle
                    </span>
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                      {sheetEditDraft.length}/2000
                    </span>
                  </div>
                  <textarea
                    value={sheetEditDraft}
                    onChange={(e) => setSheetEditDraft(e.target.value)}
                    maxLength={2000}
                    rows={4}
                    autoFocus
                    placeholder="Mesaj içeriğini yazın..."
                    className="w-full rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] focus:border-[#A855F7] focus:outline-none p-3 text-sm text-slate-900 dark:text-[#F8FAFC] resize-none"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setSheetMode('actions')}
                      className="h-10 px-4 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#222238]"
                    >
                      Geri
                    </button>
                    <button
                      type="button"
                      disabled={sheetEditBusy || !sheetEditDraft.trim()}
                      onClick={async () => {
                        setSheetEditBusy(true);
                        const ok = await handleEditSave(sheetMsg.id, sheetEditDraft);
                        setSheetEditBusy(false);
                        if (ok) closeMessageSheet();
                      }}
                      className="h-10 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      {sheetEditBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      Değişiklikleri Kaydet
                    </button>
                  </div>
                </div>
              ) : sheetMode === 'thread' ? (
                <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-sky-600 dark:text-sky-400 flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5" />
                      Alt Başlık Oluştur
                    </span>
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                      {sheetThreadTitle.length}/80
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                    Bu mesajın altında düzenli bir tartışma başlatmak için alt başlık adı girin.
                  </p>
                  <input
                    type="text"
                    value={sheetThreadTitle}
                    onChange={(e) => setSheetThreadTitle(e.target.value)}
                    maxLength={80}
                    autoFocus
                    placeholder="Alt başlık adı..."
                    className="w-full h-11 px-3 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] focus:border-sky-500 focus:outline-none text-sm text-slate-900 dark:text-[#F8FAFC]"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setSheetMode('actions')}
                      className="h-10 px-4 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#222238]"
                    >
                      Geri
                    </button>
                    <button
                      type="button"
                      disabled={sheetThreadBusy}
                      onClick={async () => {
                        setSheetThreadBusy(true);
                        await handleOpenOrCreateThread(sheetMsg, sheetThreadTitle);
                        setSheetThreadBusy(false);
                        closeMessageSheet();
                      }}
                      className="h-10 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      {sheetThreadBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MessageSquare className="w-3.5 h-3.5" />}
                      Alt Başlığı Başlat
                    </button>
                  </div>
                </div>
              ) : sheetMode === 'confirmDelete' ? (
                <div className="space-y-3 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-500 flex items-center justify-center shrink-0">
                      <Trash2 className="w-5 h-5" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-rose-600 dark:text-rose-300">Mesajı Kalıcı Olarak Sil</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        Bu mesaj sohbetteki herkes için kaldırılacak. Bu işlem geri alınamaz.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setSheetMode('actions')}
                      className="h-10 px-4 rounded-xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs font-medium text-slate-700 dark:text-slate-200"
                    >
                      Vazgeç
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void handleDelete(sheetMsg.id);
                        closeMessageSheet();
                      }}
                      className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Evet, Mesajı Sil
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Quick Emoji Strip */}
                  <div className="space-y-2">
                    <div className="grid grid-cols-8 gap-1.5">
                      {emojiList.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => {
                            void handleReaction(sheetMsg.id, em);
                            closeMessageSheet();
                          }}
                          className="h-10 rounded-xl bg-slate-100 dark:bg-[#19192A] hover:bg-slate-200 dark:hover:bg-[#222238] border border-slate-200 dark:border-[#29293D] flex items-center justify-center text-lg transition-transform active:scale-95"
                        >
                          {em}
                        </button>
                      ))}
                      {!sheetAllEmojisOpen && (
                        <button
                          type="button"
                          onClick={() => setSheetAllEmojisOpen(true)}
                          title="Daha fazla emoji"
                          aria-label="Daha fazla emoji"
                          className="h-10 rounded-xl bg-slate-100 dark:bg-[#19192A] hover:bg-slate-200 dark:hover:bg-[#222238] border border-slate-200 dark:border-[#29293D] flex items-center justify-center text-slate-500 dark:text-[#A1A1B5]"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Group 1: Reply, Thread, Forward */}
                  <div className="rounded-2xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] divide-y divide-slate-200 dark:divide-[#29293D]/80 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setReplyTo(sheetMsg);
                        closeMessageSheet();
                        window.setTimeout(() => composerRef.current?.focus(), 60);
                      }}
                      className="w-full min-h-[52px] px-4 py-2.5 flex items-center gap-3 text-left hover:bg-slate-100 dark:hover:bg-[#222238] transition-colors"
                    >
                      <CornerUpLeft className="w-4 h-4 text-[#7C3AED] dark:text-[#C084FC] shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Yanıtla</p>
                        <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] truncate">
                          Alıntılayarak doğrudan bu mesaja yanıt yaz
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>

                    {mode === 'channel' && onOpenThread && (
                      <button
                        type="button"
                        onClick={() => {
                          if (sheetMsg.threadSummary?.id) {
                            onOpenThread(sheetMsg.threadSummary.id);
                            closeMessageSheet();
                          } else {
                            setSheetThreadTitle(sheetMsg.content.trim().slice(0, 60) || '');
                            setSheetMode('thread');
                          }
                        }}
                        className="w-full min-h-[52px] px-4 py-2.5 flex items-center gap-3 text-left hover:bg-slate-100 dark:hover:bg-[#222238] transition-colors"
                      >
                        <MessageSquare className="w-4 h-4 text-sky-500 dark:text-sky-400 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                            {sheetMsg.threadSummary ? 'Alt Başlığı Aç' : 'Alt Başlık Oluştur'}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] truncate">
                            {sheetMsg.threadSummary
                              ? `${sheetMsg.threadSummary.title} · ${sheetMsg.threadSummary.replyCount} yanıt`
                              : 'Bu mesaj altında ayrı bir alt konu başlat'}
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    )}

                    {onForwardMessage && (
                      <button
                        type="button"
                        onClick={() => {
                          onForwardMessage(sheetMsg);
                          closeMessageSheet();
                        }}
                        className="w-full min-h-[52px] px-4 py-2.5 flex items-center gap-3 text-left hover:bg-slate-100 dark:hover:bg-[#222238] transition-colors"
                      >
                        <Forward className="w-4 h-4 text-emerald-500 dark:text-emerald-400 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Mesajı İlet</p>
                          <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] truncate">
                            Başka bir kanala veya direkt mesaja gönder
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    )}
                  </div>

                  {/* Group 2: Edit, Pin, Copy, Reminder */}
                  <div className="rounded-2xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] divide-y divide-slate-200 dark:divide-[#29293D]/80 overflow-hidden">
                    {(sheetIsOwn || canEditOthers) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSheetEditDraft(sheetMsg.content);
                          setSheetMode('edit');
                        }}
                        className="w-full min-h-[52px] px-4 py-2.5 flex items-center gap-3 text-left hover:bg-slate-100 dark:hover:bg-[#222238] transition-colors"
                      >
                        <Edit3 className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Mesajı Düzenle</p>
                          <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] truncate">
                            Mesaj metnini güncelle ve yeniden kaydet
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    )}

                    {(canPin || mode === 'dm') && (
                      <button
                        type="button"
                        onClick={() => {
                          void handlePin(sheetMsg.id);
                          closeMessageSheet();
                        }}
                        className="w-full min-h-[52px] px-4 py-2.5 flex items-center gap-3 text-left hover:bg-slate-100 dark:hover:bg-[#222238] transition-colors"
                      >
                        <Pin className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                            {sheetMsg.isPinned ? 'Sabitlemeyi Kaldır' : 'Mesajı Sabitle'}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] truncate">
                            {sheetMsg.isPinned
                              ? 'Sabitlenmiş mesajlar çekmecesinden çıkar'
                              : 'Önemli mesaj olarak sohbetin üstüne sabitle'}
                          </p>
                        </div>
                      </button>
                    )}

                    {sheetMsg.content && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(sheetMsg.content);
                          showToast('Mesaj metni panoya kopyalandı.', 'info');
                          closeMessageSheet();
                        }}
                        className="w-full min-h-[48px] px-4 py-2 flex items-center gap-3 text-left hover:bg-slate-100 dark:hover:bg-[#222238] transition-colors"
                      >
                        <Copy className="w-4 h-4 text-slate-500 dark:text-slate-300 shrink-0" />
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100">Metni Kopyala</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const msgLink = `${window.location.origin}${window.location.pathname}#msg-${sheetMsg.id}`;
                        void navigator.clipboard?.writeText(msgLink);
                        showToast('Mesaj bağlantısı kopyalandı.', 'info');
                        closeMessageSheet();
                      }}
                      className="w-full min-h-[48px] px-4 py-2 flex items-center gap-3 text-left hover:bg-slate-100 dark:hover:bg-[#222238] transition-colors"
                    >
                      <Link2 className="w-4 h-4 text-indigo-500 dark:text-indigo-400 shrink-0" />
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100">Bağlantıyı Kopyala</span>
                    </button>

                    <div className="min-h-[48px] px-4 py-2 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-3 text-sm font-medium text-slate-900 dark:text-slate-100">
                        <Bell className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
                        <span>Hatırlatıcı</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleQuickReminder(sheetMsg, 15)}
                          className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-[#222238] hover:bg-amber-500/20 text-xs font-medium text-amber-700 dark:text-amber-300"
                        >
                          15 dk
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleQuickReminder(sheetMsg, 60)}
                          className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-[#222238] hover:bg-amber-500/20 text-xs font-medium text-amber-700 dark:text-amber-300"
                        >
                          1 saat
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleQuickReminder(sheetMsg, 1440)}
                          className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-[#222238] hover:bg-amber-500/20 text-xs font-medium text-amber-700 dark:text-amber-300"
                        >
                          1 gün
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Group 3: Delete & Report */}
                  {(sheetIsOwn || canDeleteOthers || !sheetIsOwn) && (
                    <div className="rounded-2xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] divide-y divide-slate-200 dark:divide-[#29293D]/80 overflow-hidden">
                      {(sheetIsOwn || canDeleteOthers) && (
                        <button
                          type="button"
                          onClick={() => setSheetMode('confirmDelete')}
                          className="w-full min-h-[52px] px-4 py-2.5 flex items-center gap-3 text-left hover:bg-rose-500/10 transition-colors"
                        >
                          <Trash2 className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-rose-600 dark:text-rose-400">Mesajı Sil</p>
                            <p className="text-[11px] text-rose-500/80 dark:text-rose-400/75 truncate">
                              Mesajı sohbetteki herkes için kalıcı olarak kaldır
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-rose-400 shrink-0" />
                        </button>
                      )}
                      {!sheetIsOwn && (
                        <button
                          type="button"
                          onClick={() => {
                            openReportMessage(sheetMsg);
                            closeMessageSheet();
                          }}
                          className="w-full min-h-[52px] px-4 py-2.5 flex items-center gap-3 text-left hover:bg-amber-500/10 transition-colors"
                        >
                          <Flag className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-amber-600 dark:text-amber-400">Şikâyet Et</p>
                            <p className="text-[11px] text-amber-600/80 dark:text-amber-400/75 truncate">
                              Kural ihlalini moderasyon ekibine bildir
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-amber-400 shrink-0" />
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        );
      })()}

      {/* Scroll to Bottom button */}
      <AnimatePresence>
        {showScrollBottom && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 10, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.94 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onClick={() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' })}
            className="absolute bottom-20 right-5 z-20 h-9 px-3 rounded-full bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold shadow-lg flex items-center gap-1.5 transition-colors whitespace-nowrap orbit-press"
          >
            <ArrowDown className="w-3.5 h-3.5" />
            En Alta İn
          </motion.button>
        )}
      </AnimatePresence>

      {/* Typing indicator */}
      {typingNames.length > 0 && (
        <div className="px-5 py-1 text-xs text-slate-500 dark:text-[#A1A1B5] flex items-center gap-2">
          <span className="inline-flex items-center gap-0.5 shrink-0" aria-hidden="true">
            <span className="w-1.5 h-1.5 rounded-full bg-[#A855F7] orbit-typing-dot" style={{ animationDelay: '0ms' }} />
            <span className="w-1.5 h-1.5 rounded-full bg-[#A855F7] orbit-typing-dot" style={{ animationDelay: '150ms' }} />
            <span className="w-1.5 h-1.5 rounded-full bg-[#A855F7] orbit-typing-dot" style={{ animationDelay: '300ms' }} />
          </span>
          <span className="truncate">{typingNames.join(', ')} yazıyor...</span>
        </div>
      )}

      {/* Composer */}
      <div className="px-2.5 sm:px-4 pb-safe pt-1.5 border-t border-slate-200 dark:border-[#29293D] bg-[#F7F8FC] dark:bg-[#0E0F18] relative">
        {/* Live Poll Builder Popover */}
        {pollBuilderOpen && mode === 'channel' && (
          <form
            noValidate
            onSubmit={handleCreatePoll}
            className="mb-2.5 p-4 rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] space-y-3 animate-orbit-pop"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold font-display flex items-center gap-1.5 text-[#C084FC]">
                <BarChart3 className="w-4 h-4" />
                Canlı Kanal Anketi Oluştur
              </span>
              <button
                type="button"
                onClick={() => {
                  setPollBuilderOpen(false);
                  setPollErrors({});
                }}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1">
              <input
                type="text"
                maxLength={140}
                value={pollQuestion}
                onChange={(e) => {
                  setPollQuestion(e.target.value);
                  if (pollErrors.question) setPollErrors((prev) => ({ ...prev, question: undefined }));
                }}
                placeholder="Anket sorusu nedir?"
                className={`w-full h-9 px-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border text-xs focus:outline-none focus:ring-2 focus:ring-[#A855F7] ${
                  pollErrors.question ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                }`}
              />
              {pollErrors.question && (
                <p role="alert" className="text-[11px] text-[#EF4444]">
                  {pollErrors.question}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              {pollOptions.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={80}
                    value={opt}
                    onChange={(e) => {
                      const next = [...pollOptions];
                      next[idx] = e.target.value;
                      setPollOptions(next);
                      if (pollErrors.options) setPollErrors((prev) => ({ ...prev, options: undefined }));
                    }}
                    placeholder={`Seçenek ${idx + 1}`}
                    className={`flex-1 h-8 px-3 rounded-lg bg-slate-100 dark:bg-[#19192A] border text-xs focus:outline-none focus:ring-2 focus:ring-[#A855F7] ${
                      pollErrors.options ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                    }`}
                  />
                  {pollOptions.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setPollOptions(pollOptions.filter((_, i) => i !== idx))}
                      className="p-1 text-slate-400 hover:text-[#EF4444]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {pollErrors.options && (
                <p role="alert" className="text-[11px] text-[#EF4444]">
                  {pollErrors.options}
                </p>
              )}
              {pollOptions.length < 6 && (
                <button
                  type="button"
                  onClick={() => setPollOptions([...pollOptions, ''])}
                  className="text-xs text-[#C084FC] hover:underline flex items-center gap-1 pt-0.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Seçenek Ekle
                </button>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#A1A1B5] cursor-pointer">
                <input
                  type="checkbox"
                  checked={pollAllowMultiple}
                  onChange={(e) => setPollAllowMultiple(e.target.checked)}
                />
                Çoklu oya izin ver
              </label>
              <button
                type="submit"
                className="h-8 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors"
              >
                Anketi Yayınla
              </button>
            </div>
          </form>
        )}

        {/* Compact Channel Lock / Slowmode Notice (only shown when active) */}
        {mode === 'channel' && (isLocked || slowmodeSeconds > 0) && (
          <div className="mb-1.5 flex items-center gap-2 flex-wrap text-[11px]">
            {isLocked && (
              <span className="inline-flex items-center gap-1 text-[#F59E0B] font-medium">
                <Lock className="w-3 h-3 shrink-0" />
                <span>
                  {canManageChannels ? 'Kanal kilitli (Yönetici)' : 'Bu kanal kilitli; mesaj gönderilemez.'}
                </span>
              </span>
            )}
            {slowmodeSeconds > 0 && (
              <span className="inline-flex items-center gap-1 text-slate-500 dark:text-[#A1A1B5]">
                <Clock className="w-3 h-3 shrink-0 text-[#C084FC]" />
                <span>Yavaş mod: {slowmodeSeconds} sn</span>
              </span>
            )}
          </div>
        )}

        {/* Slash command autocomplete popup */}
        {slashMatches.length > 0 && (
          <div className="absolute bottom-full left-4 right-4 sm:right-auto mb-2 sm:w-[420px] rounded-xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] shadow-2xl overflow-hidden z-30 animate-orbit-pop">
            <div className="px-3 py-2 border-b border-slate-200 dark:border-[#29293D] flex items-center justify-between gap-2 text-[11px] font-bold text-[#C084FC]">
              <span className="flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5" />
                <span>Orbit Bot & Hızlı Komutlar ({slashMatches.length})</span>
              </span>
              {onOpenBotProfile && (
                <button
                  type="button"
                  onClick={onOpenBotProfile}
                  className="text-[10px] font-semibold text-slate-500 dark:text-[#A1A1B5] hover:text-[#C084FC]"
                >
                  Bot Profili →
                </button>
              )}
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-[#29293D]/60">
              {slashMatches.map((sc) => (
                <button
                  key={sc.command}
                  type="button"
                  onClick={() => {
                    setDraft(`${sc.command} `);
                    setComposerError(null);
                    composerRef.current?.focus();
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-[#19192A] space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-mono font-semibold text-[#C084FC]">{sc.usage}</p>
                    {sc.category && (
                      <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#10111B] text-slate-500 dark:text-[#A1A1B5] shrink-0">
                        {sc.category === 'moderation'
                          ? 'Mod'
                          : sc.category === 'music'
                          ? 'Müzik'
                          : sc.category === 'games'
                          ? 'Oyun'
                          : sc.category === 'utility'
                          ? 'Araç'
                          : 'Genel'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">{sc.description}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Schedule Message Popover */}
        {scheduleOpen && (
          <div className="mb-2.5 p-3.5 rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] space-y-2.5 animate-orbit-pop">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold flex items-center gap-1.5 text-[#C084FC]">
                <Clock className="w-4 h-4" />
                Mesajı Zamanla
              </span>
              <button type="button" onClick={() => setScheduleOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleScheduleMessage(new Date(Date.now() + 15 * 60_000).toISOString())}
                className="h-8 px-3 rounded-lg bg-slate-100 dark:bg-[#19192A] hover:bg-[#7C3AED] hover:text-white text-xs font-medium transition-colors"
              >
                +15 Dakika
              </button>
              <button
                type="button"
                onClick={() => void handleScheduleMessage(new Date(Date.now() + 60 * 60_000).toISOString())}
                className="h-8 px-3 rounded-lg bg-slate-100 dark:bg-[#19192A] hover:bg-[#7C3AED] hover:text-white text-xs font-medium transition-colors"
              >
                +1 Saat
              </button>
              <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                <input
                  type="datetime-local"
                  value={scheduleAt}
                  onChange={(e) => setScheduleAt(e.target.value)}
                  className="flex-1 h-8 px-2 rounded-lg bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs"
                />
                <button
                  type="button"
                  disabled={!scheduleAt}
                  onClick={() => {
                    if (scheduleAt) void handleScheduleMessage(new Date(scheduleAt).toISOString());
                  }}
                  className="h-8 px-3 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold disabled:opacity-40"
                >
                  Kur
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Mention autocomplete popup */}
        {(roleMentionMatches.length > 0 || mentionMatches.length > 0) && (
          <div className="absolute bottom-full left-4 mb-2 w-72 rounded-xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] shadow-xl overflow-hidden z-30 animate-orbit-pop">
            {roleMentionMatches.map((r) => (
              <button
                key={`role-${r.id}`}
                type="button"
                onClick={() => insertMention(r.name)}
                className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-slate-100 dark:hover:bg-[#19192A] text-xs border-b border-slate-100 dark:border-[#29293D]/60 last:border-b-0"
              >
                <span
                  className="w-5 h-5 rounded-md flex items-center justify-center text-[11px] shrink-0"
                  style={{ backgroundColor: `${r.color}25`, color: r.color }}
                >
                  {r.icon || <Rocket className="w-3 h-3" />}
                </span>
                <span className="font-semibold truncate" style={{ color: r.color }}>
                  @{r.name}
                </span>
                <span className="text-[10px] text-slate-400 dark:text-[#A1A1B5] ml-auto shrink-0">Rol</span>
              </button>
            ))}
            {mentionMatches.map((u) => (
              <button
                key={u.userId}
                type="button"
                onClick={() => insertMention(u.username)}
                className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-slate-100 dark:hover:bg-[#19192A] text-xs"
              >
                <UserAvatar src={u.avatarUrl} name={u.displayName} frame={u.avatarFrame} size="xs" showStatus={false} />
                <span className="font-medium truncate">{u.displayName}</span>
                <span className="font-mono text-slate-400 dark:text-[#A1A1B5] ml-auto">@{u.username}</span>
              </button>
            ))}
          </div>
        )}

        {/* Emoji & Sticker (:query) autocomplete popup */}
        {(inlineEmojiMatches.standard.length > 0 ||
          inlineEmojiMatches.custom.length > 0 ||
          inlineStickerMatches.length > 0) && (
          <div className="absolute bottom-full left-4 mb-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] shadow-xl overflow-hidden z-30 animate-orbit-pop divide-y divide-slate-100 dark:divide-[#29293D]">
            {(inlineEmojiMatches.standard.length > 0 || inlineEmojiMatches.custom.length > 0) && (
              <div className="p-1.5 space-y-0.5">
                <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#A1A1B5]">
                  Emoji Önerileri
                </p>
                <div className="flex flex-wrap gap-1 px-1 pb-1">
                  {inlineEmojiMatches.standard.map((em) => (
                    <button
                      key={`inline-std-${em.emoji}`}
                      type="button"
                      title={em.name}
                      onClick={() => insertInlineEmojiToken(em.emoji)}
                      className="px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A] text-base flex items-center gap-1.5"
                    >
                      <span>{em.emoji}</span>
                      <span className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">{em.name}</span>
                    </button>
                  ))}
                  {inlineEmojiMatches.custom.map((em) => (
                    <button
                      key={`inline-custom-${em.id}`}
                      type="button"
                      onClick={() => insertInlineEmojiToken(`:${em.name}:`)}
                      className="px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A] text-xs flex items-center gap-1.5"
                    >
                      <img src={resolveMediaUrl(em.url) || em.url} alt={em.name} className="w-4 h-4 object-contain" />
                      <span className="font-mono text-[#C084FC]">:{em.name}:</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {inlineStickerMatches.length > 0 && (
              <div className="p-1.5 space-y-0.5">
                <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#C084FC]">
                  Çıkartmalar
                </p>
                {inlineStickerMatches.map((st) => (
                  <button
                    key={`inline-stk-${st.id}`}
                    type="button"
                    onClick={() => insertInlineEmojiToken(`${st.emoji}`)}
                    className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A] flex items-center gap-2 text-left text-xs"
                  >
                    <span className="text-lg">{st.emoji}</span>
                    <span className="font-semibold text-slate-800 dark:text-[#F8FAFC]">{st.label}</span>
                    <span className="ml-auto text-[10px] font-mono text-slate-400">:{st.keyword}:</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Standalone Emoji OR GIF Picker Popover */}
        {pickerTab !== 'none' && (
          <>
            <div
              className="fixed inset-0 z-20"
              onClick={() => setPickerTab('none')}
              aria-hidden="true"
            />
            <div className="absolute bottom-full right-4 mb-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] shadow-2xl overflow-hidden z-30 animate-orbit-pop">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#29293D] px-3 py-2">
                <span className="text-xs font-bold text-slate-800 dark:text-[#F8FAFC] flex items-center gap-1.5">
                  {pickerTab === 'emoji' ? (
                    <>
                      <Smile className="w-3.5 h-3.5 text-emerald-400" />
                      Emoji
                    </>
                  ) : (
                    <>
                      <span className="px-1 py-0.5 rounded border border-emerald-400/60 text-[10px] font-extrabold leading-none text-emerald-400">
                        GIF
                      </span>
                      GIF Gönder
                    </>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setPickerTab('none')}
                  aria-label="Kapat"
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {pickerTab === 'emoji' ? (
                <div className="p-3 space-y-2.5 max-h-72 overflow-y-auto">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={emojiQuery}
                      onChange={(e) => setEmojiQuery(e.target.value)}
                      placeholder="Emoji ara... (ör. ateş, kalp, roket, gg)"
                      className="w-full h-8 pl-8 pr-7 rounded-lg bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]/70"
                    />
                    {emojiQuery && (
                      <button
                        type="button"
                        onClick={() => setEmojiQuery('')}
                        aria-label="Aramayı temizle"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex gap-1 overflow-x-auto pb-0.5">
                    {EMOJI_CATEGORIES.map((cat) => (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setEmojiCategory(cat.key)}
                        className={`px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
                          emojiCategory === cat.key
                            ? 'bg-[#7C3AED] text-white'
                            : 'bg-slate-100 dark:bg-[#19192A] text-slate-500 dark:text-[#A1A1B5] hover:text-white'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  {filteredStandardEmojis.length === 0 && filteredServerEmojis.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400 dark:text-[#A1A1B5]">
                      Aramanızla eşleşen emoji bulunamadı.
                    </div>
                  ) : (
                    <>
                      {filteredStandardEmojis.length > 0 && (
                        <div className="grid grid-cols-8 gap-1">
                          {filteredStandardEmojis.map((item) => (
                            <button
                              key={`${item.category}-${item.emoji}`}
                              type="button"
                              title={item.name}
                              onClick={() => {
                                setDraft((prev) => prev + item.emoji);
                                setComposerError(null);
                              }}
                              className="h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A] text-lg flex items-center justify-center"
                            >
                              {item.emoji}
                            </button>
                          ))}
                        </div>
                      )}
                      {(filteredServerEmojis.length > 0 || nitroEmojis.length > 0) && (
                        <div className="border-t border-slate-200 dark:border-[#29293D] pt-2 space-y-2">
                          {filteredServerEmojis.length > 0 && (
                            <div className="space-y-1.5">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#A1A1B5]">
                                Sunucu Emojileri
                              </p>
                              <div className="grid grid-cols-6 gap-1.5">
                                {filteredServerEmojis.map((em) => (
                                  <button
                                    key={em.id}
                                    type="button"
                                    title={`:${em.name}:`}
                                    onClick={() => {
                                      setDraft((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}:${em.name}: `);
                                      setComposerError(null);
                                    }}
                                    className="h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A] flex items-center justify-center p-1"
                                  >
                                    <img src={resolveMediaUrl(em.url) || em.url} alt={em.name} className="w-6 h-6 object-contain" />
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                          {me?.nitroTier === 'nitro' && nitroEmojis.length > 0 && (
                            <div className="space-y-1.5">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-[#C084FC]">
                                Orbit Nova Tüm Sunucu Emojileri
                              </p>
                              <div className="grid grid-cols-6 gap-1.5">
                                {nitroEmojis
                                  .filter((ne) => !serverEmojis.some((se) => se.id === ne.id))
                                  .filter((ne) => !emojiQuery.trim() || ne.name.toLowerCase().includes(emojiQuery.trim().toLowerCase()))
                                  .slice(0, 24)
                                  .map((em) => (
                                    <button
                                      key={em.id}
                                      type="button"
                                      title={`:${em.name}: (${em.serverName || 'Diğer Sunucu'})`}
                                      onClick={() => {
                                        setDraft((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}:${em.name}: `);
                                        setComposerError(null);
                                      }}
                                      className="h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A] flex items-center justify-center p-1"
                                    >
                                      <img src={resolveMediaUrl(em.url) || em.url} alt={em.name} className="w-6 h-6 object-contain" />
                                    </button>
                                  ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <div className="p-3 space-y-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={gifQuery}
                      onChange={(e) => setGifQuery(e.target.value)}
                      placeholder="GIF ara... (ör. roket, dans, parti, kedi)"
                      className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A3E635]/60"
                    />
                  </div>
                  <div className="flex gap-1 overflow-x-auto pb-0.5">
                    {GIF_CATEGORIES.map((cat) => (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setGifCategory(cat.key)}
                        className={`px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
                          gifCategory === cat.key
                            ? 'bg-[#7C3AED] text-white'
                            : 'bg-slate-100 dark:bg-[#19192A] text-slate-500 dark:text-[#A1A1B5] hover:text-white'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                  {gifLoading ? (
                    <div className="py-6 text-center text-xs text-slate-400 dark:text-[#A1A1B5]">GIF'ler yükleniyor...</div>
                  ) : gifConfigured === false ? (
                    <div className="py-5 px-2 text-center text-xs text-slate-400 dark:text-[#A1A1B5] space-y-1">
                      <p className="font-medium text-slate-300">GIF yüklenemedi</p>
                    </div>
                  ) : visibleGifResults.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400 dark:text-[#A1A1B5]">
                      Gösterilebilir GIF bulunamadı.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 max-h-52 overflow-y-auto">
                      {visibleGifResults.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          disabled={!effectiveCanSend}
                          onClick={() => void sendDirectGif(g)}
                          title={`${g.title} (Göndermek için dokun)`}
                          className="group/gif relative rounded-lg overflow-hidden border border-[#29293D] hover:border-[#A3E635] bg-[#0B0B12] transition-colors disabled:opacity-40"
                        >
                          <img
                            src={g.previewUrl}
                            alt={g.title}
                            referrerPolicy="no-referrer"
                            onError={() => setBrokenGifIds((prev) => ({ ...prev, [g.id]: true }))}
                            className="w-full h-24 object-cover"
                          />
                          <span className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-gradient-to-t from-black/85 to-transparent text-[10px] font-medium text-white truncate text-left">
                            {g.title}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {/* Reply Banner */}
        {replyTo && (
          <div className="mb-2 px-3 py-1.5 rounded-xl bg-slate-200/70 dark:bg-[#19192A] flex items-center justify-between text-xs">
            <span className="truncate">
              <strong className="text-[#C084FC]">{replyTo.author.displayName}</strong> kullanıcısına yanıt veriliyor
            </span>
            <button type="button" onClick={() => setReplyTo(null)} className="text-slate-400 hover:text-white p-0.5">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Pending attachments & Upload Progress */}
        {(pendingAttachments.length > 0 || uploadProgress !== null) && (
          <div className="mb-2 flex flex-wrap items-center gap-2">
            {pendingAttachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-[#19192A] text-xs"
              >
                <ImageIcon className="w-3.5 h-3.5 text-[#A855F7]" />
                <span className="max-w-[140px] truncate">{att.fileName}</span>
                <button
                  type="button"
                  onClick={() => setPendingAttachments((prev) => prev.filter((p) => p.id !== att.id))}
                  className="text-slate-400 hover:text-[#EF4444]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {uploadProgress !== null && (
              <div className="flex items-center gap-2 text-xs text-[#C084FC] font-mono">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Yükleniyor %{uploadProgress}</span>
              </div>
            )}
          </div>
        )}

        {/* Active Voice Note Recorder Bar */}
        {recording ? (
          <div className="flex items-center justify-between gap-2 pb-2 pt-1">
            <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/30 flex-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444] animate-pulse" />
              <span className="text-xs font-semibold text-[#EF4444]">Ses Notu Kaydediliyor</span>
              <span className="font-mono text-xs text-rose-300 tabular-nums ml-auto">
                {Math.floor(recordSeconds / 60)}:{String(recordSeconds % 60).padStart(2, '0')}
              </span>
            </div>
            <button
              type="button"
              onClick={() => stopVoiceNote(true)}
              className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-[#29293D] text-xs font-medium text-slate-400 hover:text-[#EF4444]"
            >
              İptal
            </button>
            <button
              type="button"
              onClick={() => stopVoiceNote(false)}
              className="min-h-[44px] px-4 rounded-xl bg-[#22C55E] hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Gönder
            </button>
          </div>
        ) : (
          <div className="pb-2 space-y-1.5 relative">
            {composerError && (
              <p role="alert" className="text-xs text-[#EF4444] px-1">
                {composerError}
              </p>
            )}

            {/* Compact (+) Quick Actions Menu */}
            {composerMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setComposerMenuOpen(false)}
                  aria-hidden="true"
                />
                <div className="absolute bottom-full left-0 mb-2 w-60 rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] shadow-2xl p-1.5 text-xs space-y-0.5 z-30 animate-orbit-pop">
                  <button
                    type="button"
                    disabled={!effectiveCanSend || !canAttachFiles}
                    onClick={() => {
                      setComposerMenuOpen(false);
                      fileInputRef.current?.click();
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-[#19192A] disabled:opacity-40 flex items-center gap-2.5"
                  >
                    <Paperclip className="w-4 h-4 text-sky-400 shrink-0" />
                    <span className="flex-1 truncate">Dosya veya Görsel Ekle</span>
                  </button>
                  <button
                    type="button"
                    disabled={!effectiveCanSend || !canAttachFiles}
                    onClick={() => {
                      setComposerMenuOpen(false);
                      cameraInputRef.current?.click();
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-[#19192A] disabled:opacity-40 flex items-center gap-2.5"
                  >
                    <ImageIcon className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="flex-1 truncate">Kamera ile Çek / Yükle</span>
                  </button>
                  {mode === 'channel' && (
                    <button
                      type="button"
                      disabled={!effectiveCanSend}
                      onClick={() => {
                        setComposerMenuOpen(false);
                        setPollBuilderOpen((v) => !v);
                        setPollErrors({});
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-[#19192A] disabled:opacity-40 flex items-center gap-2.5"
                    >
                      <BarChart3 className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Canlı Anket Oluştur</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!effectiveCanSend}
                    onClick={() => {
                      setComposerMenuOpen(false);
                      setScheduleOpen((v) => !v);
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-[#19192A] disabled:opacity-40 flex items-center gap-2.5"
                  >
                    <Clock className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>Mesajı Zamanla</span>
                  </button>
                  <button
                    type="button"
                    disabled={!effectiveCanSend}
                    onClick={() => {
                      setComposerMenuOpen(false);
                      setDraft((prev) => (prev.startsWith('/') ? prev : `/${prev}`));
                      composerRef.current?.focus();
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-[#19192A] disabled:opacity-40 flex items-center gap-2.5"
                  >
                    <Terminal className="w-4 h-4 text-[#C084FC] shrink-0" />
                    <span>Orbit Bot Komutları (/)</span>
                  </button>
                  {mode === 'channel' && canManageChannels && (
                    <div className="pt-1 mt-1 border-t border-slate-100 dark:border-[#29293D] space-y-1">
                      <button
                        type="button"
                        disabled={channelModBusy}
                        onClick={() => {
                          setComposerMenuOpen(false);
                          void handleToggleQuickLock();
                        }}
                        className="w-full px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-[#19192A] flex items-center gap-2.5 text-amber-400"
                      >
                        {isLocked ? <Unlock className="w-4 h-4 shrink-0" /> : <Lock className="w-4 h-4 shrink-0" />}
                        <span>{isLocked ? 'Kanal Kilidini Aç' : 'Kanalı Kilitle'}</span>
                      </button>
                      <div className="px-3 py-1.5 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">Yavaş Mod</span>
                        <select
                          aria-label="Yavaş mod süresi"
                          disabled={channelModBusy}
                          value={slowmodeSeconds}
                          onChange={(e) => {
                            setComposerMenuOpen(false);
                            void handleQuickSlowmode(Number(e.target.value));
                          }}
                          className="h-7 px-2 rounded-lg bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-[11px] outline-none"
                        >
                          <option value={0}>Kapalı</option>
                          <option value={5}>5 sn</option>
                          <option value={10}>10 sn</option>
                          <option value={30}>30 sn</option>
                          <option value={60}>60 sn</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            <form
              noValidate
              onSubmit={handleSend}
              className={`flex items-end gap-1.5 rounded-2xl bg-white dark:bg-[#151522] border px-2 py-1.5 shadow-sm transition-all ${
                composerError
                  ? 'border-[#EF4444] ring-2 ring-[#EF4444]/15'
                  : 'border-slate-200 dark:border-[#29293D] focus-within:border-[#7C3AED]/65 dark:focus-within:border-[#A855F7]/65 focus-within:ring-2 focus-within:ring-[#7C3AED]/15'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,video/mp4,video/webm,audio/*,.pdf,.txt,.md,.json,.zip"
                className="hidden"
                onChange={(e) => void handleFileSelect(e.target.files, false)}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*,video/*"
                capture="environment"
                className="hidden"
                onChange={(e) => void handleFileSelect(e.target.files, true)}
              />

              <button
                type="button"
                disabled={!effectiveCanSend}
                onClick={() => setComposerMenuOpen((v) => !v)}
                title="Eklentiler, anket, zamanlama ve araçlar"
                aria-label="Mesaj araçlarını aç"
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 disabled:opacity-40 ${
                  composerMenuOpen
                    ? 'bg-[#84CC16] text-slate-950 rotate-45'
                    : 'bg-[#A3E635] hover:bg-[#84CC16] text-slate-950'
                }`}
              >
                <Plus className="w-4.5 h-4.5 stroke-[2.4]" />
              </button>

              <textarea
                ref={composerRef}
                rows={1}
                disabled={!effectiveCanSend}
                value={draft}
                onChange={(e) => {
                  const raw = e.target.value;
                  const next =
                    settings?.convertEmoticons !== false && /\s$/.test(raw)
                      ? convertEmoticonText(raw)
                      : raw;
                  setDraft(next);
                  if (composerError) setComposerError(null);
                  emitTyping();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                onPaste={(e) => {
                  const items = e.clipboardData?.files;
                  if (items && items.length > 0) {
                    e.preventDefault();
                    void uploadFileList(Array.from(items));
                  }
                }}
                placeholder={
                  effectiveCanSend
                    ? channelName
                      ? `Mesaj · #${channelName}`
                      : 'Mesaj yaz...'
                    : isLocked
                    ? 'Bu kanal kilitli'
                    : 'Yazma izniniz yok'
                }
                className="flex-1 min-w-0 min-h-[36px] max-h-32 py-1.5 px-1.5 bg-transparent border-0 focus:outline-none text-sm resize-none leading-5 disabled:opacity-50 text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />

              <button
                type="button"
                disabled={!effectiveCanSend}
                onClick={() => {
                  setComposerMenuOpen(false);
                  setPickerTab(pickerTab === 'gif' ? 'none' : 'gif');
                }}
                title="GIF Gönder"
                aria-label="GIF seç"
                className={`h-9 px-1.5 rounded-xl flex items-center justify-center shrink-0 transition-colors disabled:opacity-40 ${
                  pickerTab === 'gif'
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="px-1 py-0.5 rounded border border-current text-[10px] font-extrabold leading-none tracking-tight">
                  GIF
                </span>
              </button>

              <button
                type="button"
                disabled={!effectiveCanSend}
                onClick={() => {
                  setComposerMenuOpen(false);
                  setPickerTab(pickerTab === 'emoji' ? 'none' : 'emoji');
                }}
                title="Emoji"
                aria-label="Emoji seç"
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors disabled:opacity-40 ${
                  pickerTab === 'emoji'
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Smile className="w-4.5 h-4.5" />
              </button>

              <button
                type="button"
                disabled={!effectiveCanSend || !canAttachFiles}
                onClick={() => {
                  setComposerMenuOpen(false);
                  void startVoiceNote();
                }}
                title={canAttachFiles ? 'Sesli Not Kaydet' : 'Ses notu için dosya ekleme izni gerekir'}
                aria-label="Sesli not kaydet"
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-slate-500 dark:text-slate-400 hover:text-rose-400 transition-colors disabled:opacity-40"
              >
                <Mic className="w-4.5 h-4.5" />
              </button>

              <button
                type="submit"
                disabled={!effectiveCanSend}
                aria-label="Mesaj gönder"
                className="w-9 h-9 rounded-xl bg-[#A3E635] hover:bg-[#84CC16] disabled:opacity-40 text-slate-950 flex items-center justify-center shrink-0 shadow-sm transition-all active:scale-95"
              >
                <Send className="w-4 h-4 stroke-[2.2]" />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Multi-Option Message Report Modal */}
      {reportTargetMsg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={() => !reportSubmitting && setReportTargetMsg(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={submitMessageReport}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] p-5 space-y-4 shadow-2xl animate-orbit-enter"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                  <Flag className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold font-display">Mesajı Şikâyet Et</h3>
                  <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                    {reportTargetMsg.author.displayName} · İhlal türünü seçin
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={reportSubmitting}
                onClick={() => setReportTargetMsg(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A] text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {reportTargetMsg.content && (
              <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-xs text-slate-600 dark:text-[#A1A1B5] line-clamp-2 italic">
                &ldquo;{reportTargetMsg.content}&rdquo;
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-[#A1A1B5]">Şikâyet Kategorisi</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {MESSAGE_REPORT_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setReportCategory(cat.id)}
                    className={`px-3 py-2 rounded-xl border text-left text-xs font-medium transition-colors ${
                      reportCategory === cat.id
                        ? 'border-amber-500/70 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A] text-slate-600 dark:text-[#A1A1B5]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">Ek Açıklama (İsteğe bağlı)</label>
              <textarea
                rows={3}
                maxLength={320}
                value={reportReasonText}
                onChange={(e) => setReportReasonText(e.target.value)}
                placeholder="Moderasyon ekibi için kısa not ekleyin..."
                className="w-full p-2.5 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs focus:outline-none focus:ring-2 focus:ring-[#A855F7]"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={reportSubmitting}
                onClick={() => setReportTargetMsg(null)}
                className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-medium"
              >
                Vazgeç
              </button>
              <button
                type="submit"
                disabled={reportSubmitting}
                className="h-9 px-4 rounded-xl bg-[#F59E0B] hover:bg-amber-600 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                {reportSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Şikâyeti Gönder
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
