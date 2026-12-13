import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Timestamp } from 'firebase/firestore';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InviteUserToServersSheet, ServerInviteModal } from './ServerInviteModals';
import * as orbitFirestore from '../../lib/orbitFirestore';
import type { JoinedServerRef, OrbitServer, UserPublicProfile } from '../../lib/orbitTypes';

vi.mock('../../lib/orbitFirestore', () => ({
  createServerInviteWithOptions: vi.fn(),
  fetchServerSnapshotMap: vi.fn(),
  lookupUserByUsername: vi.fn(),
  sendServerInviteViaDm: vi.fn(),
}));

const FAKE_TS = {
  toMillis: () => 1_700_000_000_000,
  toDate: () => new Date(1_700_000_000_000),
} as unknown as Timestamp;

const VIEWER: UserPublicProfile = {
  uid: 'u-self',
  username: 'zeynep_orb',
  displayName: 'Zeynep',
  avatarId: 'eclipse',
  status: 'online',
  bio: '',
  createdAt: FAKE_TS,
  updatedAt: FAKE_TS,
};

const TARGET_USER: UserPublicProfile = {
  uid: 'u-kaan',
  username: 'kaan_dev',
  displayName: 'Kaan Demir',
  avatarId: 'horizon',
  status: 'online',
  bio: '',
  createdAt: FAKE_TS,
  updatedAt: FAKE_TS,
};

const OTHER_USER: UserPublicProfile = {
  uid: 'u-elif',
  username: 'elif_art',
  displayName: 'Elif Kaya',
  avatarId: 'acoustics',
  status: 'idle',
  bio: '',
  createdAt: FAKE_TS,
  updatedAt: FAKE_TS,
};

const SERVERS: JoinedServerRef[] = [
  {
    uid: 'u-self',
    serverId: 'srv-owned',
    name: 'Tasarım Stüdyosu',
    initials: 'TS',
    iconColor: 'from-indigo-500 to-purple-600',
    template: 'community',
    role: 'owner',
    joinedAt: FAKE_TS,
  },
  {
    uid: 'u-self',
    serverId: 'srv-other',
    name: 'Oyun Kulübü',
    initials: 'OK',
    iconColor: 'from-emerald-500 to-teal-600',
    template: 'gaming',
    role: 'member',
    joinedAt: FAKE_TS,
  },
];

const ACTIVE_SERVER: OrbitServer = {
  id: 'srv-owned',
  name: 'Tasarım Stüdyosu',
  initials: 'TS',
  iconColor: 'from-indigo-500 to-purple-600',
  template: 'community',
  ownerUid: 'u-self',
  isDiscoverable: true,
  isVerified: false,
  boostLevel: 1,
  memberCount: 24,
  onlineCount: 6,
  description: '',
  inviteCode: 'TASARIM1',
};

describe('ServerInviteModals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(orbitFirestore.fetchServerSnapshotMap).mockResolvedValue({
      'srv-owned': ACTIVE_SERVER,
      'srv-other': {
        ...ACTIVE_SERVER,
        id: 'srv-other',
        name: 'Oyun Kulübü',
        initials: 'OK',
        ownerUid: 'u-other',
        memberCount: 150,
        onlineCount: 18,
        inviteCode: 'OYUN123',
      },
    });
    vi.mocked(orbitFirestore.sendServerInviteViaDm).mockResolvedValue({
      code: 'ORB999AA',
      inviteUrl: 'https://orbit.chat/davet/ORB999AA',
      expiresAtMs: Date.now() + 7 * 86400 * 1000,
    });
    vi.mocked(orbitFirestore.createServerInviteWithOptions).mockResolvedValue({
      code: 'ORBCUSTM',
      serverId: 'srv-owned',
      serverName: 'Tasarım Stüdyosu',
      serverInitials: 'TS',
      iconColor: 'from-indigo-500 to-purple-600',
      template: 'community',
      verified: false,
      onlineCount: 6,
      memberCount: 24,
      expiresAtMs: 0,
      maxUses: 0,
      usesCount: 0,
      createdBy: 'u-self',
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('groups owned and other servers in InviteUserToServersSheet, filters search, and sends DM invite', async () => {
    const onToast = vi.fn();
    render(
      <InviteUserToServersSheet
        open
        viewer={VIEWER}
        targetUser={TARGET_USER}
        servers={SERVERS}
        activeServer={ACTIVE_SERVER}
        onClose={vi.fn()}
        onToast={onToast}
      />
    );

    expect(screen.getByText('Sunuculara Davet Et')).toBeInTheDocument();
    expect(screen.getByText('Davetler 7 gün içinde geçersiz olacak.')).toBeInTheDocument();
    expect(screen.getByText('Sahibi oldukların')).toBeInTheDocument();
    expect(screen.getByText('Diğer sunucular')).toBeInTheDocument();

    expect(await screen.findByText('150 Üye')).toBeInTheDocument();

    const search = screen.getByLabelText('Sunucularını ara');
    fireEvent.change(search, { target: { value: 'Tasarım' } });
    expect(screen.getByText('Tasarım Stüdyosu')).toBeInTheDocument();
    expect(screen.queryByText('Oyun Kulübü')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Davet et' }));
    await waitFor(() => {
      expect(orbitFirestore.sendServerInviteViaDm).toHaveBeenCalledWith(
        expect.objectContaining({
          sender: VIEWER,
          recipient: TARGET_USER,
          expiresInHours: 168,
        })
      );
    });
    expect(await screen.findByRole('button', { name: 'Davet edildi' })).toBeInTheDocument();
  });

  it('groups friends and contacts in ServerInviteModal, marks existing members, and sends invite', async () => {
    render(
      <ServerInviteModal
        open
        server={ACTIVE_SERVER}
        profile={VIEWER}
        contacts={[TARGET_USER, OTHER_USER]}
        friendUids={[TARGET_USER.uid]}
        serverMemberUids={[OTHER_USER.uid]}
        canManageInvites
        onClose={vi.fn()}
        onToast={vi.fn()}
      />
    );

    expect(screen.getByText('Üye Davet Et')).toBeInTheDocument();
    expect(screen.getByText('Arkadaşların')).toBeInTheDocument();
    expect(screen.getByText('Diğer kişiler')).toBeInTheDocument();
    expect(screen.getByText('Sunucuda')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Davet et' }));
    await waitFor(() => {
      expect(orbitFirestore.sendServerInviteViaDm).toHaveBeenCalledWith(
        expect.objectContaining({
          sender: VIEWER,
          recipient: TARGET_USER,
          server: ACTIVE_SERVER,
        })
      );
    });
    expect(await screen.findByRole('button', { name: 'Davet edildi' })).toBeInTheDocument();
  });
});
