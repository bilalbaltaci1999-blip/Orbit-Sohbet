import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Timestamp } from 'firebase/firestore';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ChannelSettingsModal,
  ServerMenuSheet,
  ServerSettingsModal,
} from './ServerMenuAndModals';
import type {
  JoinedServerRef,
  OrbitServer,
  ServerCategoryItem,
  ServerChannelItem,
  UserPublicProfile,
} from '../../lib/orbitTypes';

vi.mock('../../lib/firebase', () => ({
  auth: { currentUser: { uid: 'u-owner', getIdToken: vi.fn().mockResolvedValue('tok') } },
}));

vi.mock('../../lib/orbitSmtp', () => ({
  fetchSmtpStatus: vi.fn().mockResolvedValue({ configured: true, senderEmail: 'noreply@orbit.chat' }),
  sendSmtpServerInvite: vi.fn(),
}));

vi.mock('../../lib/orbitFirestore', () => ({
  boostServerWithOrbs: vi.fn(),
  createServerCategory: vi.fn(),
  createServerChannel: vi.fn(),
  createServerEmoji: vi.fn(),
  createServerEvent: vi.fn(),
  createServerInviteWithOptions: vi.fn(),
  deleteServerChannel: vi.fn(),
  deleteServerEmoji: vi.fn(),
  duplicateServerChannel: vi.fn(),
  leaveOrbitServer: vi.fn(),
  revokeServerInvite: vi.fn(),
  updateChannelPermissionOverrides: vi.fn(),
  updateJoinedServerPrefs: vi.fn().mockResolvedValue(undefined),
  updateOrbitServerSettings: vi.fn().mockResolvedValue(undefined),
  updateServerCategorySettings: vi.fn().mockResolvedValue(undefined),
  updateServerChannelSettings: vi.fn().mockResolvedValue(undefined),
  updateServerEmoji: vi.fn(),
  updateServerMemberProfile: vi.fn(),
}));

const FAKE_TS = {
  toMillis: () => 1_700_000_000_000,
  toDate: () => new Date(1_700_000_000_000),
} as unknown as Timestamp;

const OWNER_PROFILE: UserPublicProfile = {
  uid: 'u-owner',
  username: 'zeynep_orb',
  displayName: 'Zeynep',
  avatarId: 'eclipse',
  status: 'online',
  bio: '',
  createdAt: FAKE_TS,
  updatedAt: FAKE_TS,
};

const MEMBER_PROFILE: UserPublicProfile = {
  ...OWNER_PROFILE,
  uid: 'u-member',
  username: 'kaan_dev',
  displayName: 'Kaan',
};

const SERVER: OrbitServer = {
  id: 'srv-1',
  name: 'Tasarım Kulübü',
  initials: 'TK',
  iconColor: 'from-indigo-500 to-purple-600',
  template: 'community',
  ownerUid: 'u-owner',
  isDiscoverable: true,
  isVerified: false,
  boostLevel: 1,
  memberCount: 24,
  onlineCount: 8,
  description: 'Tasarım tartışmaları',
  inviteCode: 'TK1234',
};

const MEMBERSHIP: JoinedServerRef = {
  uid: 'u-owner',
  serverId: 'srv-1',
  name: 'Tasarım Kulübü',
  initials: 'TK',
  iconColor: 'from-indigo-500 to-purple-600',
  template: 'community',
  role: 'owner',
  joinedAt: FAKE_TS,
};

const CATEGORIES: ServerCategoryItem[] = [
  { id: 'cat-1', serverId: 'srv-1', name: 'Genel', position: 0 },
];

const CHANNEL: ServerChannelItem = {
  id: 'ch-1',
  serverId: 'srv-1',
  categoryId: 'cat-1',
  name: 'sohbet',
  type: 'text',
  topic: 'Genel sohbet kanalı',
  position: 0,
  isPrivate: false,
  createdBy: 'u-owner',
};

describe('ServerMenuAndModals UI & Permissions', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders localized Turkish online count and metadata in ServerMenuSheet', () => {
    render(
      <ServerMenuSheet
        open
        server={SERVER}
        membership={MEMBERSHIP}
        profile={OWNER_PROFILE}
        onClose={vi.fn()}
        onMarkAllRead={vi.fn()}
        onOpenBrowseChannels={vi.fn()}
        onOpenServerSettings={vi.fn()}
        onOpenCreateChannel={vi.fn()}
        onOpenCreateCategory={vi.fn()}
        onOpenCreateEvent={vi.fn()}
        onOpenServerProfileEdit={vi.fn()}
        onOpenSafetyReport={vi.fn()}
      />
    );

    expect(screen.getByText('8 Çevrim İçi')).toBeInTheDocument();
    expect(screen.getByText('24 Üye')).toBeInTheDocument();
    expect(screen.queryByText(/Online/i)).not.toBeInTheDocument();
  });

  it('hides phantom 1 badge when invites/emojis are empty and moves email invites to Davetler tab', async () => {
    render(
      <ServerSettingsModal
        open
        server={SERVER}
        profile={OWNER_PROFILE}
        invites={[]}
        emojis={[]}
        canManageInvites
        canManageEmojis
        onClose={vi.fn()}
        onLeftServer={vi.fn()}
        onToast={vi.fn()}
      />
    );

    // Genel tab should not render SMTP email invite section anymore
    expect(screen.queryByText('E-posta ile Davet Gönder')).not.toBeInTheDocument();

    // Invites and Emojis tabs should have no "1" badge when arrays are empty
    const invitesTab = screen.getByRole('tab', { name: 'Davetler' });
    const emojisTab = screen.getByRole('tab', { name: 'Emojiler' });
    expect(invitesTab).toHaveTextContent(/^Davetler$/);
    expect(emojisTab).toHaveTextContent(/^Emojiler$/);

    // Clicking Davetler reveals SMTP email invite section
    fireEvent.click(invitesTab);
    expect(await screen.findByText('E-posta ile Davet Gönder')).toBeInTheDocument();
  });

  it('locks ChannelSettingsModal inputs and hides Kaydet when member lacks edit/delete permission', () => {
    render(
      <ChannelSettingsModal
        open
        channel={CHANNEL}
        categories={CATEGORIES}
        pinnedMessages={[]}
        inviteCode="TK1234"
        membership={MEMBERSHIP}
        userUid={MEMBER_PROFILE.uid}
        canDelete={false}
        canManagePermissions={false}
        onClose={vi.fn()}
        onDeleted={vi.fn()}
        onToast={vi.fn()}
      />
    );

    expect(
      screen.getByText(/Kanal ayarlarını yalnızca kanal yönetim yetkisi olan üyeler düzenleyebilir/i)
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Kanal Adı')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Kaydet' })).not.toBeInTheDocument();
  });
});
