import React, { useState } from 'react';
import { Check, Copy, ExternalLink, ShieldAlert } from 'lucide-react';
import { Button, Icon, Modal } from '../design-system';
import {
  extractUrlsFromText,
  parseOrbitMarkdown,
  type InlineMarkdownToken,
} from '../lib/orbitMarkdown';
import { extractStandaloneSticker, splitStickerSegments } from '../lib/orbitStickers';
import type { ServerEmojiItem } from '../lib/orbitTypes';
import { OrbitFoxMascot } from './OrbitFoxMascot';

function renderTextWithCustomEmojis(text: string, emojiMap: Map<string, ServerEmojiItem>) {
  const segments = splitStickerSegments(text);
  return segments.map((seg, segIdx) => {
    if (seg.type === 'sticker') {
      return (
        <span
          key={`st-${segIdx}`}
          title={`${seg.sticker.label} · ${seg.sticker.caption}`}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 mx-0.5 rounded-[var(--orb-radius-sm)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] align-middle"
        >
          <OrbitFoxMascot pose={seg.sticker.pose} size="xs" />
          <span className="text-[11px] font-semibold text-[var(--orb-text-primary)]">
            {seg.sticker.caption}
          </span>
        </span>
      );
    }

    const partText = seg.value;
    if (emojiMap.size === 0 || !partText.includes(':')) {
      return <React.Fragment key={`txt-${segIdx}`}>{partText}</React.Fragment>;
    }

    const parts = partText.split(/(:[a-z0-9_]{2,24}:)/g);
    return (
      <React.Fragment key={`txt-${segIdx}`}>
        {parts.map((part, idx) => {
          if (part.startsWith(':') && part.endsWith(':') && part.length >= 4) {
            const key = part.slice(1, -1);
            const custom = emojiMap.get(key);
            if (custom) {
              return (
                <img
                  key={idx}
                  src={custom.imageUrl}
                  alt={part}
                  title={part}
                  className="inline-block w-5 h-5 align-text-bottom mx-0.5 rounded-[var(--orb-radius-xs)] object-contain"
                />
              );
            }
          }
          return <React.Fragment key={idx}>{part}</React.Fragment>;
        })}
      </React.Fragment>
    );
  });
}

function renderTokens(
  tokens: InlineMarkdownToken[],
  currentUsername: string,
  emojiMap: Map<string, ServerEmojiItem>,
  onMentionClick?: (handle: string) => void,
  onOpenLink?: (url: string) => void
) {
  return tokens.map((tok, i) => {
    switch (tok.type) {
      case 'bold':
        return (
          <strong key={i} className="font-bold text-[var(--orb-text-primary)]">
            {tok.value}
          </strong>
        );
      case 'italic':
        return (
          <em key={i} className="italic">
            {tok.value}
          </em>
        );
      case 'code':
        return (
          <code
            key={i}
            className="px-1.5 py-0.5 rounded-[var(--orb-radius-sm)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] font-mono text-xs text-[var(--orb-accent-text)]"
          >
            {tok.value}
          </code>
        );
      case 'mention': {
        const isSelfOrAll =
          tok.handle === currentUsername.toLowerCase() ||
          tok.handle === 'herkes' ||
          tok.handle === 'everyone';
        return (
          <button
            key={i}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMentionClick?.(tok.handle);
            }}
            className={`px-1 rounded-[var(--orb-radius-sm)] font-semibold transition-colors cursor-pointer ${
              isSelfOrAll
                ? 'bg-[var(--orb-warning-soft)] text-[var(--orb-warning-text)] hover:opacity-90'
                : 'bg-[var(--orb-accent-soft)] text-[var(--orb-accent-text)] hover:opacity-90'
            }`}
          >
            {tok.raw}
          </button>
        );
      }
      case 'link':
        return (
          <a
            key={i}
            href={tok.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              e.stopPropagation();
              if (onOpenLink) {
                e.preventDefault();
                onOpenLink(tok.url);
              }
            }}
            className="text-[var(--orb-info-text)] hover:underline break-all"
          >
            {tok.url}
          </a>
        );
      default:
        return <React.Fragment key={i}>{renderTextWithCustomEmojis(tok.value, emojiMap)}</React.Fragment>;
    }
  });
}

export function OrbitMarkdown({
  content,
  currentUsername,
  showEmbeds = true,
  openLinksInApp = false,
  linkWarning = false,
  serverEmojis = [],
  onMentionClick,
}: {
  content: string;
  currentUsername: string;
  showEmbeds?: boolean;
  openLinksInApp?: boolean;
  linkWarning?: boolean;
  serverEmojis?: ServerEmojiItem[];
  onMentionClick?: (handle: string) => void;
}) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const standaloneSticker = extractStandaloneSticker(content);
  if (standaloneSticker) {
    return (
      <div
        title={standaloneSticker.label}
        className={`inline-flex flex-col items-center gap-1.5 p-3 rounded-[var(--orb-radius-xl)] border border-[var(--orb-border-subtle)] bg-gradient-to-br ${standaloneSticker.accentBg}`}
      >
        <OrbitFoxMascot pose={standaloneSticker.pose} size="lg" label={standaloneSticker.label} />
        <span className="text-[11px] font-bold text-[var(--orb-text-primary)]">
          {standaloneSticker.caption}
        </span>
      </div>
    );
  }

  const shouldInterceptLink = Boolean(openLinksInApp || linkWarning);
  const handleInterceptLink = shouldInterceptLink
    ? (url: string) => {
        setCopiedUrl(false);
        setPreviewUrl(url);
      }
    : undefined;

  const blocks = parseOrbitMarkdown(content);
  const urls = showEmbeds ? extractUrlsFromText(content) : [];
  const emojiMap = new Map<string, ServerEmojiItem>();
  for (const em of serverEmojis) {
    emojiMap.set(em.name, em);
  }

  let previewHost = '';
  if (previewUrl) {
    try {
      previewHost = new URL(previewUrl).hostname;
    } catch {
      previewHost = previewUrl;
    }
  }

  return (
    <div className="space-y-1.5 text-sm text-[var(--orb-text-primary)] leading-relaxed break-words">
      {blocks.map((block, idx) => {
        if (block.type === 'codeblock') {
          return (
            <pre
              key={idx}
              className="rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-primary)] border border-[var(--orb-border-subtle)] p-3 overflow-x-auto text-xs font-mono text-[var(--orb-text-primary)] leading-relaxed"
            >
              {block.language && (
                <div className="text-[11px] uppercase tracking-wider text-[var(--orb-text-muted)] mb-1.5">
                  {block.language}
                </div>
              )}
              <code>{block.code}</code>
            </pre>
          );
        }

        if (block.type === 'blockquote') {
          return (
            <div
              key={idx}
              className="pl-3 border-l-2 border-[var(--orb-border-strong)] text-[var(--orb-text-muted)] italic"
            >
              {renderTokens(
                block.tokens,
                currentUsername,
                emojiMap,
                onMentionClick,
                handleInterceptLink
              )}
            </div>
          );
        }

        return (
          <p key={idx}>
            {renderTokens(
              block.tokens,
              currentUsername,
              emojiMap,
              onMentionClick,
              handleInterceptLink
            )}
          </p>
        );
      })}

      {urls.length > 0 && (
        <div className="space-y-1.5 pt-1">
          {urls.map((url) => {
            let host = url;
            try {
              host = new URL(url).hostname;
            } catch {
              // keep raw
            }
            return (
              <a
                key={url}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  e.stopPropagation();
                  if (handleInterceptLink) {
                    e.preventDefault();
                    handleInterceptLink(url);
                  }
                }}
                className="block max-w-sm rounded-[var(--orb-radius-lg)] orbit-surface hover:border-[var(--orb-accent)] px-3 py-2.5 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--orb-info-text)] truncate">
                    {host}
                  </span>
                  <Icon icon={ExternalLink} size="xs" tone="muted" className="shrink-0" />
                </div>
                <p className="text-xs text-[var(--orb-text-muted)] truncate mt-0.5">{url}</p>
              </a>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(previewUrl)}
        onClose={() => setPreviewUrl(null)}
        title="Harici Bağlantı Önizlemesi"
        description={previewHost || 'Dış web bağlantısı'}
        size="sm"
      >
        {previewUrl && (
          <div className="space-y-4">
            {linkWarning && (
              <div className="rounded-[var(--orb-radius-md)] border border-[var(--orb-warning)] bg-[var(--orb-warning-soft)] p-3 flex items-start gap-2.5 text-xs text-[var(--orb-warning-text)]">
                <Icon icon={ShieldAlert} size="sm" tone="warning" className="shrink-0 mt-0.5" />
                <span>
                  Orbit dışındaki bir web adresini açmak üzeresin. Yalnızca güvendiğin kaynaklara
                  devam et.
                </span>
              </div>
            )}

            <div className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] p-3 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-info-text)]">
                {previewHost}
              </p>
              <p className="text-xs font-mono text-[var(--orb-text-primary)] break-all select-all">
                {previewUrl}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={copiedUrl ? Check : Copy}
                onClick={() => {
                  void navigator.clipboard?.writeText(previewUrl);
                  setCopiedUrl(true);
                }}
              >
                {copiedUrl ? 'Kopyalandı' : 'Bağlantıyı Kopyala'}
              </Button>
              <a
                href={previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setPreviewUrl(null)}
                className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-[var(--orb-radius-md)] bg-[var(--orb-accent)] text-[var(--orb-text-on-accent)] text-xs font-semibold hover:opacity-90 transition-opacity"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Tarayıcıda Aç</span>
              </a>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

