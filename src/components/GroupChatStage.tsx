import React, { useEffect, useRef, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { MessageSquare, Send, Settings2, Users, AlertCircle, LoaderCircle } from 'lucide-react';
import { Button, Icon, ScrollArea } from '../design-system';
import { db } from '../lib/firebase';
import { sendGroupChatMessage } from '../lib/orbitFirestore';
import type { GroupChatItem, UserPublicProfile } from '../lib/orbitTypes';
import { OrbitAvatar } from './OrbitBrand';

interface GroupMessage {
  id: string;
  groupId?: string;
  memberUids?: string[];
  authorUid: string;
  authorName: string;
  authorAvatarId: UserPublicProfile['avatarId'];
  content: string;
  createdAt?: { toMillis?: () => number; toDate?: () => Date } | null;
}

function formatMessageTime(value?: GroupMessage['createdAt']): string {
  try {
    const date = value?.toDate?.();
    if (!date || Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('tr-TR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return '';
  }
}

export function GroupChatStage({
  group,
  profile,
  onOpenManage,
  onToast,
}: {
  group: GroupChatItem;
  profile: UserPublicProfile;
  onOpenManage: () => void;
  onToast: (message: string) => void;
}) {
  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setLoading(true);
    setLoadError(false);
    const q = query(collection(db, 'groupChats', group.id, 'messages'), orderBy('createdAt', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setMessages(snapshot.docs.map((item) => ({ id: item.id, ...(item.data() as Omit<GroupMessage, 'id'>) })));
      setLoading(false);
      setLoadError(false);
    }, (error) => {
      console.error('Group chat messages listener error:', error);
      setLoading(false);
      setLoadError(true);
      onToast('Grup mesajları yüklenemedi. Bağlantıyı ve grup erişim izinlerini kontrol edin.');
    });
    return () => unsubscribe();
  }, [group.id, onToast, retryKey]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: messages.length > 1 ? 'smooth' : 'auto', block: 'end' });
  }, [messages.length]);

  const send = async (event?: { preventDefault: () => void }) => {
    event?.preventDefault();
    const content = draft.trim();
    if (!content || sending) return;
    if (content.length > 2000) {
      onToast('Grup mesajı en fazla 2.000 karakter olabilir.');
      return;
    }
    setSending(true);
    try {
      await sendGroupChatMessage({ group, profile, content });
      setDraft('');
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Grup mesajı gönderilemedi. Tekrar deneyin.');
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  };

  const resizeDraft = (element: HTMLTextAreaElement) => {
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 128)}px`;
  };

  return (
    <section className="flex min-w-0 min-h-0 flex-1 flex-col bg-[var(--orb-bg-base)]">
      <header className="flex items-center gap-3 border-b border-[var(--orb-divider)] px-3 py-3 sm:px-4">
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br ${group.iconColor} text-sm font-bold text-white`}>
          {group.photoUrl ? <img src={group.photoUrl} alt="" className="h-full w-full object-cover" /> : group.initials}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-bold text-[var(--orb-text-primary)]">{group.name}</h2>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-[var(--orb-text-muted)]"><Users size={12} /> {group.memberUids.length} üye · Grup sohbeti</p>
        </div>
        <Button variant="secondary" size="sm" onClick={onOpenManage} aria-label="Grup ayarlarını aç">
          <Icon icon={Settings2} size="xs" /> <span className="hidden sm:inline">Grup Ayarları</span><span className="sm:hidden">Ayarlar</span>
        </Button>
      </header>

      <ScrollArea className="min-h-0 flex-1">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-3 py-4 sm:px-4 sm:py-5">
          <div className="rounded-2xl border border-[var(--orb-divider)] bg-[var(--orb-bg-dock)]/50 px-4 py-6 text-center sm:py-8">
            <div className="orbit-surface mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl text-[var(--orb-accent-text)] sm:h-14 sm:w-14">
              <Icon icon={MessageSquare} size="lg" />
            </div>
            <h3 className="text-base font-bold text-[var(--orb-text-primary)] sm:text-lg">{group.name}</h3>
            <p className="mx-auto mt-1 max-w-md text-sm text-[var(--orb-text-muted)]">Grup sohbetinin başlangıcı. Mesajlarını burada paylaşabilir, konuşmayı birlikte sürdürebilirsin.</p>
          </div>

          {loading && (
            <div className="flex items-center justify-center gap-2 py-5 text-sm text-[var(--orb-text-muted)]" role="status">
              <LoaderCircle size={16} className="animate-spin" /> Mesajlar yükleniyor…
            </div>
          )}
          {!loading && loadError && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-sm text-[var(--orb-text-secondary)]" role="alert">
              <AlertCircle size={17} className="mt-0.5 shrink-0 text-red-400" />
              <div><p className="font-medium">Mesajlar yüklenemedi.</p><p className="mt-1 text-xs text-[var(--orb-text-muted)]">Bağlantını kontrol edip gruptan çıkmadan tekrar deneyebilirsin.</p><Button variant="secondary" size="sm" className="mt-2" onClick={() => { setLoading(true); setLoadError(false); setRetryKey((key) => key + 1); }}>Tekrar dene</Button></div>
            </div>
          )}
          {!loading && !loadError && messages.length === 0 && (
            <p className="py-5 text-center text-sm text-[var(--orb-text-muted)]">Henüz mesaj yok. İlk mesajı sen gönder.</p>
          )}

          {messages.map((message, index) => {
            const previous = messages[index - 1];
            const sameAuthor = previous?.authorUid && previous.authorUid === message.authorUid;
            return (
              <article key={message.id} className={`group flex items-start gap-3 ${sameAuthor ? '-mt-2' : ''}`}>
                <div className="w-9 shrink-0">
                  {!sameAuthor && <OrbitAvatar avatarId={message.authorAvatarId || 'monogram'} displayName={message.authorName || 'Orbit üyesi'} size="sm" />}
                </div>
                <div className="min-w-0 flex-1 rounded-xl px-2 py-1 transition-colors group-hover:bg-[var(--orb-bg-dock)]/60">
                  {!sameAuthor && (
                    <div className="mb-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-sm font-semibold text-[var(--orb-text-primary)]">{message.authorName || 'Orbit üyesi'}</span>
                      <time className="text-[10px] text-[var(--orb-text-muted)]">{formatMessageTime(message.createdAt)}</time>
                    </div>
                  )}
                  <p className="whitespace-pre-wrap break-words text-sm leading-6 text-[var(--orb-text-secondary)]">{message.content}</p>
                </div>
              </article>
            );
          })}
          <div ref={bottomRef} />
        </div>
      </ScrollArea>

      <form onSubmit={(event) => { void send(event); }} className="border-t border-[var(--orb-divider)] bg-[var(--orb-bg-base)] p-3 sm:p-4">
        <div className="mx-auto flex max-w-4xl items-end gap-2 rounded-2xl border border-[var(--orb-border)] bg-[var(--orb-bg-dock)] p-2 transition-colors focus-within:border-[var(--orb-accent)]">
          <textarea
            ref={textareaRef}
            aria-label="Grup mesajı"
            value={draft}
            onChange={(event) => { setDraft(event.target.value.slice(0, 2000)); resizeDraft(event.currentTarget); }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void send(event);
              }
            }}
            placeholder={`${group.name} grubuna mesaj gönder…`}
            rows={1}
            maxLength={2000}
            className="max-h-32 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-sm leading-5 text-[var(--orb-text-primary)] outline-none placeholder:text-[var(--orb-text-muted)]"
          />
          <Button type="submit" size="sm" disabled={!draft.trim() || sending} aria-label="Grup mesajını gönder">
            {sending ? <Icon icon={LoaderCircle} size="xs" /> : <Icon icon={Send} size="xs" />}
            <span className="hidden sm:inline">{sending ? 'Gönderiliyor…' : 'Gönder'}</span>
          </Button>
        </div>
        <div className="mx-auto mt-1 flex max-w-4xl items-center justify-between gap-2 px-1 text-[10px] text-[var(--orb-text-muted)]">
          <span>Enter ile gönder · Shift+Enter ile yeni satır</span>
          <span>{draft.length}/2000</span>
        </div>
      </form>
    </section>
  );
}
