import React, { useEffect, useRef, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { MessageSquare, Send, Settings2, Users } from 'lucide-react';
import { Button, Icon, ScrollArea } from '../design-system';
import { db } from '../lib/firebase';
import { sendGroupChatMessage } from '../lib/orbitFirestore';
import type { GroupChatItem, UserPublicProfile } from '../lib/orbitTypes';
import { OrbitAvatar } from './OrbitBrand';

interface GroupMessage {
  id: string;
  groupId: string;
  memberUids: string[];
  authorUid: string;
  authorName: string;
  authorAvatarId: UserPublicProfile['avatarId'];
  content: string;
  createdAt?: { toMillis?: () => number; toDate?: () => Date } | null;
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
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setLoading(true);
    const q = query(collection(db, 'groupChats', group.id, 'messages'), orderBy('createdAt', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setMessages(snapshot.docs.map((item) => ({ id: item.id, ...(item.data() as Omit<GroupMessage, 'id'>) })));
      setLoading(false);
    }, (error) => {
      console.error('Group chat messages listener error:', error);
      setLoading(false);
      onToast('Grup mesajları yüklenemedi. Firebase erişim kurallarını kontrol edin.');
    });
    return () => unsubscribe();
  }, [group.id, onToast]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content || sending) return;
    setSending(true);
    try {
      await sendGroupChatMessage({ group, profile, content });
      setDraft('');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Grup mesajı gönderilemedi.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="flex min-w-0 min-h-0 flex-1 flex-col bg-[var(--orb-bg-base)]">
      <header className="flex items-center gap-3 border-b border-[var(--orb-divider)] px-4 py-3">
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br ${group.iconColor} text-sm font-bold text-white`}>
          {group.photoUrl ? <img src={group.photoUrl} alt="" className="h-full w-full object-cover" /> : group.initials}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-bold text-[var(--orb-text-primary)]">{group.name}</h2>
          <p className="flex items-center gap-1 text-xs text-[var(--orb-text-muted)]"><Users size={12} /> {group.memberUids.length} üye</p>
        </div>
        <Button variant="secondary" size="sm" onClick={onOpenManage}><Icon icon={Settings2} size="xs" /> Grup Ayarları</Button>
      </header>

      <ScrollArea className="min-h-0 flex-1">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-5">
          <div className="py-8 text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl orbit-surface text-[var(--orb-accent-text)]"><Icon icon={MessageSquare} size="lg" /></div>
            <h3 className="text-lg font-bold text-[var(--orb-text-primary)]">{group.name}</h3>
            <p className="mt-1 text-sm text-[var(--orb-text-muted)]">Grup sohbetinin başlangıcı. Mesajlarını burada paylaşabilirsin.</p>
          </div>
          {loading && <p className="text-center text-xs text-[var(--orb-text-muted)]">Mesajlar yükleniyor…</p>}
          {!loading && messages.length === 0 && <p className="text-center text-xs text-[var(--orb-text-muted)]">Henüz mesaj yok. İlk mesajı sen gönder.</p>}
          {messages.map((message) => (
            <article key={message.id} className="flex items-start gap-3">
              <OrbitAvatar avatarId={message.authorAvatarId || 'monogram'} displayName={message.authorName || 'Orbit üyesi'} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-sm font-semibold text-[var(--orb-text-primary)]">{message.authorName || 'Orbit üyesi'}</span>
                  <time className="text-[10px] text-[var(--orb-text-muted)]">{message.createdAt?.toDate?.().toLocaleString('tr-TR') || ''}</time>
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[var(--orb-text-secondary)]">{message.content}</p>
              </div>
            </article>
          ))}
          <div ref={bottomRef} />
        </div>
      </ScrollArea>

      <form onSubmit={send} className="border-t border-[var(--orb-divider)] p-3 sm:p-4">
        <div className="mx-auto flex max-w-4xl items-end gap-2 rounded-xl border border-[var(--orb-border)] bg-[var(--orb-bg-dock)] p-2">
          <textarea
            aria-label="Grup mesajı"
            value={draft}
            onChange={(event) => setDraft(event.target.value.slice(0, 2000))}
            onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void send(event); } }}
            placeholder={`${group.name} grubuna mesaj gönder…`}
            rows={1}
            className="max-h-32 min-h-10 flex-1 resize-y bg-transparent px-2 py-2 text-sm text-[var(--orb-text-primary)] outline-none placeholder:text-[var(--orb-text-muted)]"
          />
          <Button type="submit" size="sm" disabled={!draft.trim() || sending} aria-label="Grup mesajını gönder"><Icon icon={Send} size="xs" /> Gönder</Button>
        </div>
        <p className="mx-auto mt-1 max-w-4xl px-1 text-[10px] text-[var(--orb-text-muted)]">Enter ile gönder · Shift+Enter ile yeni satır</p>
      </form>
    </section>
  );
}
