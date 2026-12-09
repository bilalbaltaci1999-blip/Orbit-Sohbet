const DRAFT_PREFIX = 'orbit:draft:';

export function getChannelDraftKey(serverId: string, channelId: string): string {
  return `${DRAFT_PREFIX}ch:${serverId}:${channelId}`;
}

export function getDmDraftKey(threadId: string): string {
  return `${DRAFT_PREFIX}dm:${threadId}`;
}

export function loadDraft(key: string): string {
  if (typeof window === 'undefined' || !key) return '';
  try {
    return window.localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

export function saveDraft(key: string, value: string): void {
  if (typeof window === 'undefined' || !key) return;
  try {
    if (!value.trim()) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value.slice(0, 2000));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function clearDraft(key: string): void {
  if (typeof window === 'undefined' || !key) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}
