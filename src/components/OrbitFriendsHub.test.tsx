import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Timestamp } from 'firebase/firestore';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DmInboxSidebar } from './DmInboxSidebar';
import { OrbitFriendsHub } from './OrbitFriendsHub';
import * as orbitFirestore from '../lib/orbitFirestore';
import { createDefaultOrbitSettings, type UserPersonalNote, type UserPublicProfile } from '../lib/orbitTypes';

vi.mock('../lib/orbitFirestore', () => ({
  createOrGetDmThread: vi.fn(),
  fetchUserProfile: vi.fn(),
  lookupUserByUsername: vi.fn(),
  notifyFriendAddedOrAccepted: vi.fn().mockResolvedValue(undefined),
  upsertPersonalNote: vi.fn(),
}));

vi.mock('../context/SettingsContext', () => ({
  useOrbitSettings: () => ({
    settings: createDefaultOrbitSettings('u-self'),
    loading: false,
    updateSettings: vi.fn(),
  }),
}));

const FAKE_TS = {
  toMillis: () => 1_700_000_000_000,
  toDate: () => new Date(1_700_000_000_000),
} as unknown as Timestamp;

const SELF_PROFILE: UserPublicProfile = {
  uid: 'u-self',
  username: 'zeynep_orb',
  displayName: 'Zeynep',
  avatarId: 'eclipse',
  status: 'online',
  bio: 'Orbit beta üyesi',
  createdAt: FAKE_TS,
  updatedAt: FAKE_TS,
};

const FRIEND_ONLINE: UserPublicProfile = {
  uid: 'u-kaan',
  username: 'kaan_dev',
  displayName: 'Kaan Demir',
  avatarId: 'horizon',
  status: 'online',
  customStatus: 'Orbit geliştiriyor',
  customStatusEmoji: '🚀',
  customStatusExpiresAtMs: 0,
  bio: '',
  createdAt: FAKE_TS,
  updatedAt: FAKE_TS,
};

const FRIEND_OFFLINE: UserPublicProfile = {
  uid: 'u-elif',
  username: 'elif_tasarim',
  displayName: 'Elif Kaya',
  avatarId: 'acoustics',
  status: 'offline',
  bio: '',
  createdAt: FAKE_TS,
  updatedAt: FAKE_TS,
};

const BLOCKED_USER: UserPublicProfile = {
  uid: 'u-spam',
  username: 'spam_user',
  displayName: 'Spam Hesap',
  avatarId: 'monogram',
  status: 'offline',
  bio: '',
  createdAt: FAKE_TS,
  updatedAt: FAKE_TS,
};

const NOTES_MAP: Record<string, UserPersonalNote> = {
  'u-kaan': {
    ownerUid: 'u-self',
    targetUid: 'u-kaan',
    note: 'Tasarım partneri',
    ignored: false,
    blocked: false,
    isFriend: true,
  },
  'u-elif': {
    ownerUid: 'u-self',
    targetUid: 'u-elif',
    note: '',
    ignored: false,
    blocked: false,
    isFriend: true,
  },
  'u-spam': {
    ownerUid: 'u-self',
    targetUid: 'u-spam',
    note: '',
    ignored: false,
    blocked: true,
    isFriend: false,
  },
};

describe('OrbitFriendsHub & DmInboxSidebar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(orbitFirestore.fetchUserProfile).mockResolvedValue(null);
    vi.mocked(orbitFirestore.upsertPersonalNote).mockResolvedValue(undefined);
    vi.mocked(orbitFirestore.createOrGetDmThread).mockResolvedValue('dm_u-kaan_u-self');
  });

  afterEach(() => {
    cleanup();
  });

  it('filters online/all/blocked friends, supports live search, and starts DM', async () => {
    const onSelectThread = vi.fn();
    render(
      <OrbitFriendsHub
        profile={SELF_PROFILE}
        notesMap={NOTES_MAP}
        liveProfilesByUid={{
          'u-kaan': FRIEND_ONLINE,
          'u-elif': FRIEND_OFFLINE,
          'u-spam': BLOCKED_USER,
        }}
        liveStatusByUid={{
          'u-kaan': 'online',
          'u-elif': 'offline',
          'u-spam': 'offline',
        }}
        initialTab="online"
        onSelectThread={onSelectThread}
        onOpenUserProfile={vi.fn()}
      />
    );

    // Online tab shows Kaan (online) and hides Elif (offline) in primary list
    expect(screen.getByText('ÇEVRİM İÇİ — 1')).toBeInTheDocument();
    expect(screen.getAllByText('Kaan Demir').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Elif Kaya')).not.toBeInTheDocument();

    // Switch to Tümü tab
    fireEvent.click(screen.getByRole('button', { name: /Tümü/i }));
    expect(screen.getByText('TÜM ARKADAŞLAR — 2')).toBeInTheDocument();
    expect(screen.getByText('Elif Kaya')).toBeInTheDocument();

    // Search filters friends list
    const searchInput = screen.getByLabelText('Arkadaşlarda ara');
    fireEvent.change(searchInput, { target: { value: 'elif' } });
    expect(screen.getByText('TÜM ARKADAŞLAR — 1')).toBeInTheDocument();
    expect(screen.getByText('Elif Kaya')).toBeInTheDocument();

    // Clear search and start DM with Kaan
    fireEvent.change(searchInput, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaan Demir ile mesajlaş' }));
    await waitFor(() => {
      expect(orbitFirestore.createOrGetDmThread).toHaveBeenCalledWith(SELF_PROFILE, FRIEND_ONLINE);
      expect(onSelectThread).toHaveBeenCalledWith('dm_u-kaan_u-self');
    });

    // Switch to Engellenen and unblock
    fireEvent.click(screen.getByRole('button', { name: /Engellenen/i }));
    expect(screen.getByText('Spam Hesap')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Engeli Kaldır' }));
    await waitFor(() => {
      expect(orbitFirestore.upsertPersonalNote).toHaveBeenCalledWith(
        expect.objectContaining({
          ownerUid: 'u-self',
          targetUid: 'u-spam',
          blocked: false,
        })
      );
    });
  });

  it('adds a friend by @username and displays quick message preview', async () => {
    const newFriend: UserPublicProfile = {
      uid: 'u-mert',
      username: 'mert_yildiz',
      displayName: 'Mert Yıldız',
      avatarId: 'horizon',
      status: 'online',
      bio: '',
      createdAt: FAKE_TS,
      updatedAt: FAKE_TS,
    };
    vi.mocked(orbitFirestore.lookupUserByUsername).mockResolvedValue(newFriend);

    const onToast = vi.fn();
    render(
      <OrbitFriendsHub
        profile={SELF_PROFILE}
        notesMap={{}}
        initialTab="add"
        onSelectThread={vi.fn()}
        onOpenUserProfile={vi.fn()}
        onToast={onToast}
      />
    );

    const input = screen.getByLabelText('Arkadaş kullanıcı adı');
    fireEvent.change(input, { target: { value: '@Mert_Yildiz' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => {
      expect(orbitFirestore.lookupUserByUsername).toHaveBeenCalledWith('mert_yildiz');
      expect(orbitFirestore.upsertPersonalNote).toHaveBeenCalledWith(
        expect.objectContaining({
          ownerUid: 'u-self',
          targetUid: 'u-mert',
          isFriend: true,
          blocked: false,
          ignored: false,
        })
      );
    });

    expect(await screen.findByText('Mert Yıldız')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mesaj Gönder' })).toBeInTheDocument();
    expect(onToast).toHaveBeenCalledWith('@mert_yildiz arkadaş olarak eklendi.');
  });

  it('renders top-level Arkadaşlar navigation in DmInboxSidebar and routes cleanly', () => {
    const onOpenFriendsView = vi.fn();
    render(
      <DmInboxSidebar
        profile={SELF_PROFILE}
        threads={[]}
        activeThreadId={null}
        notesMap={NOTES_MAP}
        liveProfilesByUid={{
          'u-kaan': FRIEND_ONLINE,
          'u-elif': FRIEND_OFFLINE,
        }}
        liveStatusByUid={{
          'u-kaan': 'online',
          'u-elif': 'offline',
        }}
        onOpenFriendsView={onOpenFriendsView}
        onSelectThread={vi.fn()}
        onOpenUserProfile={vi.fn()}
      />
    );

    const friendsNav = screen.getByRole('button', { name: /^Arkadaşlar \(/i });
    fireEvent.click(friendsNav);
    expect(onOpenFriendsView).toHaveBeenCalledWith('online');

    const addButtons = screen.getAllByRole('button', { name: 'Arkadaş Ekle' });
    fireEvent.click(addButtons[0]);
    expect(onOpenFriendsView).toHaveBeenCalledWith('add');
  });
});
