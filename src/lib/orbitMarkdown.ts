export type InlineMarkdownToken =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'code'; value: string }
  | { type: 'mention'; handle: string; raw: string }
  | { type: 'link'; url: string };

export type OrbitMarkdownBlock =
  | { type: 'codeblock'; language: string; code: string }
  | { type: 'blockquote'; tokens: InlineMarkdownToken[] }
  | { type: 'paragraph'; tokens: InlineMarkdownToken[] };

const INLINE_REGEX =
  /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|@[a-zA-Z0-9_]{2,24}|https:\/\/[^\s<>()]+[^\s<>().,;!?])/g;

export function tokenizeInlineMarkdown(text: string): InlineMarkdownToken[] {
  const tokens: InlineMarkdownToken[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(INLINE_REGEX)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, idx) });
    }
    const raw = match[0];
    if (raw.startsWith('`') && raw.endsWith('`') && raw.length >= 2) {
      tokens.push({ type: 'code', value: raw.slice(1, -1) });
    } else if (raw.startsWith('**') && raw.endsWith('**') && raw.length >= 4) {
      tokens.push({ type: 'bold', value: raw.slice(2, -2) });
    } else if (raw.startsWith('*') && raw.endsWith('*') && raw.length >= 2) {
      tokens.push({ type: 'italic', value: raw.slice(1, -1) });
    } else if (raw.startsWith('@')) {
      tokens.push({ type: 'mention', handle: raw.slice(1).toLowerCase(), raw });
    } else if (raw.startsWith('https://')) {
      tokens.push({ type: 'link', url: raw });
    } else {
      tokens.push({ type: 'text', value: raw });
    }
    lastIndex = idx + raw.length;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) });
  }
  return tokens;
}

export function parseOrbitMarkdown(content: string): OrbitMarkdownBlock[] {
  const blocks: OrbitMarkdownBlock[] = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;

  const pushTextSection = (segment: string) => {
    const lines = segment.split('\n');
    for (const line of lines) {
      if (!line.trim()) continue;
      if (line.startsWith('> ')) {
        blocks.push({
          type: 'blockquote',
          tokens: tokenizeInlineMarkdown(line.slice(2)),
        });
      } else {
        blocks.push({
          type: 'paragraph',
          tokens: tokenizeInlineMarkdown(line),
        });
      }
    }
  };

  for (const match of content.matchAll(fenceRegex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      pushTextSection(content.slice(lastIndex, idx));
    }
    blocks.push({
      type: 'codeblock',
      language: (match[1] || '').trim(),
      code: (match[2] || '').replace(/\n$/, ''),
    });
    lastIndex = idx + match[0].length;
  }

  if (lastIndex < content.length) {
    pushTextSection(content.slice(lastIndex));
  }

  if (blocks.length === 0 && content.trim()) {
    blocks.push({ type: 'paragraph', tokens: tokenizeInlineMarkdown(content) });
  }
  return blocks;
}

export function extractUrlsFromText(text: string): string[] {
  const matches = text.match(/https:\/\/[^\s<>()]+[^\s<>().,;!?]/g) || [];
  return Array.from(new Set(matches)).slice(0, 2);
}

export function extractMentions(text: string): string[] {
  const matches = text.match(/@[a-zA-Z0-9_]{2,24}/g) || [];
  const clean = matches.map((m) => m.slice(1).toLowerCase());
  return Array.from(new Set(clean)).slice(0, 20);
}

export function shouldGroupMessages(
  prev:
    | {
        authorUid: string;
        createdAt?: { toMillis?: () => number } | null;
      }
    | null
    | undefined,
  curr: {
    authorUid: string;
    replyPreview?: string;
    createdAt?: { toMillis?: () => number } | null;
  }
): boolean {
  if (!prev) return false;
  if (prev.authorUid !== curr.authorUid) return false;
  if (curr.replyPreview) return false;
  const prevMs = prev.createdAt?.toMillis?.();
  const currMs = curr.createdAt?.toMillis?.();
  if (typeof prevMs !== 'number' || typeof currMs !== 'number') return false;
  const diff = currMs - prevMs;
  return diff >= 0 && diff < 5 * 60 * 1000;
}
