import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { JoinedServerRef, UserPublicProfile } from '../../lib/orbitTypes';

const mockGetDoc = vi.fn();
const mockCreateServerInviteWithOptions = vi.fn();
const mockCreateOrGetDmThread = vi.fn();
const mockSendDmMessage = vi.fn();

vi.mock('firebase/firestore', () => ({
  doc: (...segments: unknown[]) => ({ path: segments.slice(1).join('/') }),
  getDoc: (ref: { path: string }) => mockGetDoc(ref),
}));

vi.mock('../../lib/firebase', () => ({
  db: {},
}));

vi.mock('../../lib/orbitFirestore', () => ({
  createServerInviteWithOptions: (...args: unknown[]) => mockCreateServerInviteWithOptions(...args),
  createOrGetDmThread: (...args: unknown[]) => mockCreateOrGetDmThread(...args),
  sendDmMessage: (...args: unknown[]) => mockSendDmMessage(...args),
  translateOrbitFirestoreError: (_err: unknown, fallback: string) => fallback,
}));

import { OrbitInviteToServerModal } from './OrbitInviteToServerModal';

const MOCK_TS = { toMillis: () => 1700000000000, seconds: 1700000000, nanoseconds: 0 } as never;

const VIEWER: UserPublicProfile = {
  uid: 'uid-viewer',
  username: 'solostorex',
  displayName: 'Solo Storex',
  avatarId: 'eclipse',
  status: 'online',
  bio: '',
  createdAt: MOCK_TS,
  updatedAt: MOCK_TS,
};

const TARGET: UserPublicProfile = {
  uid: 'uid-target',
  username: 'arkadas_1',
  displayName: 'Deniz',
  avatarId: 'horizon',
  status: 'online',
  bio: '',
  createdAt: MOCK_TS,
  updatedAt: MOCK_TS,
};

const SERVERS: JoinedServerRef[] = [
  {
    serverId: 'srv-owned',
    uid: 'uid-viewer',
    name: 'Kurucunun Yörüngesi',
    initials: 'KY',
    iconColor: 'from-indigo-600 to-violet-700',
    template: 'custom',
    role: 'owner',
  },
  {
    serverId: 'orbit-resmi',
    uid: 'uid-viewer',
    name: 'Orbit Resmi Topluluğu',
    initials: 'OR',
    iconColor: 'from-sky-500 to-indigo-600',
    template: 'community',
    role: 'member',
  },
];

describe('OrbitInviteToServerModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetDoc.mockImplementation(async (ref: { path: string }) => {
      if (ref.path === 'servers/srv-owned') {
        return {
          exists: () => true,
          data: () => ({
            id: 'srv-owned',
            name: 'Kurucunun Yörüngesi',
            initials: 'KY',
            iconColor: 'from-indigo-600 to-violet-700',
            ownerUid: 'uid-viewer',
            inviteCode: 'OWN123',
            memberCount: 14,
            onlineCount: 4,
            isVerified: false,
            isDiscoverable: false,
            boostLevel: 0,
            description: '',
            template: 'custom',
          }),
        };
      }
      if (ref.path === 'servers/srv-owned/members/uid-target') {
        return { exists: () => false };
      }
      if (ref.path === 'servers/orbit-resmi') {
        return {
          exists: () => true,
          data: () => ({
            id: 'orbit-resmi',
            name: 'Orbit Resmi Topluluğu',
            initials: 'OR',
            iconColor: 'from-sky-500 to-indigo-600',
            ownerUid: 'uid-admin',
            inviteCode: 'ORBITRESMI',
            memberCount: 120,
            onlineCount: 25,
            isVerified: true,
            isDiscoverable: true,
            boostLevel: 2,
            description: '',
            template: 'community',
          }),
        };
      }
      if (ref.path === 'servers/orbit-resmi/members/uid-target') {
        return { exists: () => true };
      }
      return { exists: () => false };
    });

    mockCreateServerInviteWithOptions.mockResolvedValue({ code: 'INV7DAY' });
    mockCreateOrGetDmThread.mockResolvedValue('dm-thread-1');
    mockSendDmMessage.mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
  });

  it('groups owned and other servers, marks existing members, filters by search, and sends 7-day DM invite', async () => {
    const user = userEvent.setup();
    const onInvited = vi.fn();

    render(
      <OrbitInviteToServerModal
        open
        viewer={VIEWER}
        targetUser={TARGET}
        viewerServers={SERVERS}
        onClose={vi.fn()}
        onInvited={onInvited}
      />
    );

    expect(screen.getByText('Sunuculara Davet Et')).toBeInTheDocument();
    expect(screen.getByText('Davetler 7 gün içinde geçersiz olacak.')).toBeInTheDocument();
    expect(screen.getByText('Sahibi oldukların')).toBeInTheDocument();
    expect(screen.getByText('Diğer sunucular')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('14 Üye')).toBeInTheDocument();
      expect(screen.getByText('Zaten üye')).toBeInTheDocument();
    });

    const inviteButtons = screen.getAllByRole('button', { name: 'Davet et' });
    expect(inviteButtons).toHaveLength(1);
    await user.click(inviteButtons[0]);

    await waitFor(() => {
      expect(mockCreateServerInviteWithOptions).toHaveBeenCalledWith(
        expect.objectContaining({
          createdBy: 'uid-viewer',
          expiresInHours: 168,
          maxUses: 0,
        })
      );
      expect(mockCreateOrGetDmThread).toHaveBeenCalledWith(VIEWER, TARGET);
      expect(mockSendDmMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          threadId: 'dm-thread-1',
          content: expect.stringContaining('/davet/INV7DAY'),
        })
      );
      expect(screen.getByRole('button', { name: 'Gönderildi' })).toBeInTheDocument();
      expect(onInvited).toHaveBeenCalledTimes(1);
    });

    const searchInput = screen.getByPlaceholderText('Sunucularını ara');
    await user.type(searchInput, 'Resmi');
    expect(screen.queryByText('Kurucunun Yörüngesi')).not.toBeInTheDocument();
    expect(screen.getByText('Orbit Resmi Topluluğu')).toBeInTheDocument();
  });
});
