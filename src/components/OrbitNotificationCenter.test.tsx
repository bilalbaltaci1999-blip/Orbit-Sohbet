import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Timestamp } from 'firebase/firestore';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OrbitNotificationItem } from '../lib/orbitTypes';
import { OrbitNotificationCenter } from './OrbitNotificationCenter';

const makeTs = (ms: number): Timestamp =>
  ({
    toMillis: () => ms,
    toDate: () => new Date(ms),
  }) as unknown as Timestamp;

const NOW = Date.now();

const SAMPLE_NOTIFICATIONS: OrbitNotificationItem[] = [
  {
    id: 'n-mention',
    recipientUid: 'u-self',
    senderUid: 'u-kaan',
    senderName: 'Kaan Demir',
    senderAvatarId: 'eclipse',
    type: 'mention',
    title: '#genel-sohbet • Kaan Demir seni etiketledi',
    body: '@zeynep toplantı 20:00 olarak güncellendi.',
    dedupeKey: 'n-mention',
    read: false,
    serverId: 'srv-1',
    channelId: 'ch-genel',
    messageId: 'm-1',
    targetUrl: '/?server=srv-1&channel=ch-genel&msg=m-1',
    createdAt: makeTs(NOW - 30_000),
  },
  {
    id: 'n-call',
    recipientUid: 'u-self',
    senderUid: 'u-elif',
    senderName: 'Elif Kaya',
    senderAvatarId: 'horizon',
    type: 'voice_call',
    title: 'Elif Kaya seni sesli aramaya çağırıyor',
    body: 'Direkt Arama daveti gönderdi.',
    dedupeKey: 'n-call',
    read: false,
    dmThreadId: 'dm_u-elif_u-self',
    targetUrl: '/?dm=dm_u-elif_u-self',
    createdAt: makeTs(NOW - 120_000),
  },
  {
    id: 'n-dm',
    recipientUid: 'u-self',
    senderUid: 'u-mert',
    senderName: 'Mert Yıldız',
    senderAvatarId: 'acoustics',
    type: 'dm',
    title: 'Mert Yıldız sana mesaj gönderdi',
    body: 'Dosyayı paylaştım, bakabilir misin?',
    dedupeKey: 'n-dm',
    read: true,
    dmThreadId: 'dm_u-mert_u-self',
    messageId: 'm-9',
    targetUrl: '/?dm=dm_u-mert_u-self&msg=m-9',
    createdAt: makeTs(NOW - 600_000),
  },
];

describe('OrbitNotificationCenter', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders live unread counts, filters tabs, navigates on click, and handles bulk/item actions', () => {
    const onClose = vi.fn();
    const onNavigate = vi.fn();
    const onMarkRead = vi.fn();
    const onMarkAllRead = vi.fn();
    const onDeleteNotification = vi.fn();
    const onClearAllNotifications = vi.fn();
    const onChangeStatus = vi.fn();
    const onOpenStatusModal = vi.fn();
    const onOpenBookmarks = vi.fn();
    const onOpenReminders = vi.fn();
    const onOpenNotificationSettings = vi.fn();

    render(
      <OrbitNotificationCenter
        open
        notifications={SAMPLE_NOTIFICATIONS}
        currentStatus="online"
        orbsBalance={1250}
        bookmarksCount={3}
        pendingRemindersCount={1}
        onClose={onClose}
        onNavigate={onNavigate}
        onMarkRead={onMarkRead}
        onMarkAllRead={onMarkAllRead}
        onDeleteNotification={onDeleteNotification}
        onClearAllNotifications={onClearAllNotifications}
        onChangeStatus={onChangeStatus}
        onOpenStatusModal={onOpenStatusModal}
        onOpenBookmarks={onOpenBookmarks}
        onOpenReminders={onOpenReminders}
        onOpenNotificationSettings={onOpenNotificationSettings}
      />
    );

    expect(screen.getByRole('dialog', { name: 'Bildirim Merkezi' })).toBeInTheDocument();
    expect(screen.getByText('2 okunmamış')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Tümü (3)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Okunmamış (2)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Bahsetme & DM (2)' })).toBeInTheDocument();

    // Filter to Okunmamış
    fireEvent.click(screen.getByRole('tab', { name: 'Okunmamış (2)' }));
    expect(screen.getByText('#genel-sohbet • Kaan Demir seni etiketledi')).toBeInTheDocument();
    expect(screen.queryByText('Mert Yıldız sana mesaj gönderdi')).not.toBeInTheDocument();

    // Filter to Bahsetme & DM
    fireEvent.click(screen.getByRole('tab', { name: 'Bahsetme & DM (2)' }));
    expect(screen.getByText('#genel-sohbet • Kaan Demir seni etiketledi')).toBeInTheDocument();
    expect(screen.getByText('Mert Yıldız sana mesaj gönderdi')).toBeInTheDocument();
    expect(screen.queryByText('Elif Kaya seni sesli aramaya çağırıyor')).not.toBeInTheDocument();

    // Switch back to Tümü and click notification item
    fireEvent.click(screen.getByRole('tab', { name: 'Tümü (3)' }));
    fireEvent.click(screen.getByText('#genel-sohbet • Kaan Demir seni etiketledi'));
    expect(onNavigate).toHaveBeenCalledWith(SAMPLE_NOTIFICATIONS[0]);

    // Item-level mark read & delete do not trigger navigation
    const markReadBtns = screen.getAllByRole('button', { name: 'Okundu işaretle' });
    fireEvent.click(markReadBtns[0]);
    expect(onMarkRead).toHaveBeenCalledWith('n-mention', true);
    expect(onNavigate).toHaveBeenCalledTimes(1);

    const deleteBtns = screen.getAllByRole('button', { name: 'Bildirimi sil' });
    fireEvent.click(deleteBtns[1]);
    expect(onDeleteNotification).toHaveBeenCalledWith('n-call');

    // Bulk mark all read & clear all
    fireEvent.click(screen.getByRole('button', { name: 'Tümünü okundu işaretle' }));
    expect(onMarkAllRead).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Tüm bildirimleri temizle' }));
    expect(onClearAllNotifications).toHaveBeenCalledTimes(1);

    // Open Notification Settings closes drawer and routes to settings
    fireEvent.click(screen.getByRole('button', { name: 'Bildirim Ayarları' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onOpenNotificationSettings).toHaveBeenCalledTimes(1);
  });

  it('shows empty state when notification list is empty', () => {
    render(
      <OrbitNotificationCenter
        open
        notifications={[]}
        currentStatus="dnd"
        orbsBalance={0}
        bookmarksCount={0}
        pendingRemindersCount={0}
        onClose={vi.fn()}
        onNavigate={vi.fn()}
        onMarkRead={vi.fn()}
        onMarkAllRead={vi.fn()}
        onDeleteNotification={vi.fn()}
        onClearAllNotifications={vi.fn()}
        onChangeStatus={vi.fn()}
        onOpenStatusModal={vi.fn()}
        onOpenBookmarks={vi.fn()}
        onOpenReminders={vi.fn()}
        onOpenNotificationSettings={vi.fn()}
      />
    );

    expect(screen.getByText('Henüz bildirim yok')).toBeInTheDocument();
  });

  it('closes on Escape or outside click while ignoring clicks on trigger elements', () => {
    const onClose = vi.fn();
    render(
      <div>
        <button type="button" data-orbit-notif-trigger>
          Bildirim
        </button>
        <div data-testid="outside-area">Dış Alan</div>
        <OrbitNotificationCenter
          open
          notifications={[]}
          currentStatus="online"
          orbsBalance={100}
          bookmarksCount={0}
          pendingRemindersCount={0}
          onClose={onClose}
          onNavigate={vi.fn()}
          onMarkRead={vi.fn()}
          onMarkAllRead={vi.fn()}
          onDeleteNotification={vi.fn()}
          onClearAllNotifications={vi.fn()}
          onChangeStatus={vi.fn()}
          onOpenStatusModal={vi.fn()}
          onOpenBookmarks={vi.fn()}
          onOpenReminders={vi.fn()}
          onOpenNotificationSettings={vi.fn()}
        />
      </div>
    );

    fireEvent.mouseDown(screen.getByRole('button', { name: 'Bildirim' }));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.mouseDown(screen.getByTestId('outside-area'));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
