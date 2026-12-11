import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Timestamp } from 'firebase/firestore';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DmInboxSidebar } from './DmInboxSidebar';
import { GroupChatModal } from './modals/GroupChatModal';
import { ImageCropModal } from './modals/ImageCropModal';
import {
  createDefaultOrbitSettings,
  type GroupChatItem,
  type UserPersonalNote,
  type UserPublicProfile,
} from '../lib/orbitTypes';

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

const SELF: UserPublicProfile = {
  uid: 'u-self',
  username: 'zeynep_orb',
  displayName: 'Zeynep',
  avatarId: 'eclipse',
  status: 'online',
  bio: '',
  createdAt: FAKE_TS,
  updatedAt: FAKE_TS,
};

const FRIEND_A: UserPublicProfile = {
  uid: 'u-kaan',
  username: 'kaan_dev',
  displayName: 'Kaan Demir',
  avatarId: 'horizon',
  status: 'online',
  bio: '',
  createdAt: FAKE_TS,
  updatedAt: FAKE_TS,
};

const FRIEND_B: UserPublicProfile = {
  uid: 'u-elif',
  username: 'elif_art',
  displayName: 'Elif Kaya',
  avatarId: 'acoustics',
  status: 'idle',
  bio: '',
  createdAt: FAKE_TS,
  updatedAt: FAKE_TS,
};

const SAMPLE_GROUP: GroupChatItem = {
  id: 'grp_test_1',
  name: 'Gece Tayfası',
  initials: 'GT',
  ownerUid: 'u-self',
  iconColor: 'from-blue-600 to-indigo-700',
  memberUids: ['u-self', 'u-kaan'],
  memberProfiles: {
    'u-self': {
      uid: 'u-self',
      username: 'zeynep_orb',
      displayName: 'Zeynep',
      avatarId: 'eclipse',
      status: 'online',
    },
    'u-kaan': {
      uid: 'u-kaan',
      username: 'kaan_dev',
      displayName: 'Kaan Demir',
      avatarId: 'horizon',
      status: 'online',
    },
  },
  lastMessage: 'Sesliye geçelim mi?',
  lastSenderUid: 'u-kaan',
  createdAt: FAKE_TS,
  updatedAt: FAKE_TS,
};

const NOTES_MAP: Record<string, UserPersonalNote> = {
  'u-kaan': {
    ownerUid: 'u-self',
    targetUid: 'u-kaan',
    note: '',
    ignored: false,
    blocked: false,
    isFriend: true,
  },
};

describe('GroupChatModal, ImageCropModal & Group sidebar UI', () => {
  afterEach(() => {
    cleanup();
  });

  it('creates a group chat with selected friends and group name (#13)', async () => {
    const onCreateGroup = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(
      <GroupChatModal
        open
        mode="create"
        selfProfile={SELF}
        friends={[FRIEND_A, FRIEND_B]}
        onClose={onClose}
        onCreateGroup={onCreateGroup}
      />
    );

    fireEvent.change(screen.getByLabelText('Grup Adı'), {
      target: { value: 'Tasarım Masası' },
    });
    fireEvent.click(screen.getByText('Kaan Demir'));
    fireEvent.click(screen.getByRole('button', { name: /Grubu Oluştur \(2 üye\)/i }));

    await waitFor(() => {
      expect(onCreateGroup).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Tasarım Masası',
          members: [FRIEND_A],
        })
      );
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('supports owner member removal and leave confirmation in manage mode (#13)', async () => {
    const onRemoveMember = vi.fn().mockResolvedValue(undefined);
    const onLeaveGroup = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(
      <GroupChatModal
        open
        mode="manage"
        selfProfile={SELF}
        friends={[FRIEND_A, FRIEND_B]}
        group={SAMPLE_GROUP}
        onClose={onClose}
        onUpdateGroupInfo={vi.fn().mockResolvedValue(undefined)}
        onRemoveMember={onRemoveMember}
        onLeaveGroup={onLeaveGroup}
      />
    );

    expect(screen.getByText('Grup Üyeleri (2)')).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('Gruptan çıkar'));
    await waitFor(() => {
      expect(onRemoveMember).toHaveBeenCalledWith(SAMPLE_GROUP, 'u-kaan');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Gruptan Ayrıl' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ayrılmayı Onayla' }));
    await waitFor(() => {
      expect(onLeaveGroup).toHaveBeenCalledWith(SAMPLE_GROUP);
    });
  });

  it('renders desktop and mobile cover previews and zoom controls in ImageCropModal (#27)', () => {
    render(
      <ImageCropModal
        open
        mode="banner"
        sourceDataUrl="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />
    );

    expect(screen.getByText('Masaüstü Kart Önizlemesi')).toBeInTheDocument();
    expect(screen.getByText('Mobil Profil Önizlemesi')).toBeInTheDocument();
    expect(screen.getByText('1.0x')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Yakınlaştır'));
    expect(screen.getByText('1.1x')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sıfırla' }));
    expect(screen.getByText('1.0x')).toBeInTheDocument();
  });

  it('lists group chats with unread badges and creation button in DmInboxSidebar (#13)', () => {
    const onSelectGroup = vi.fn();
    const onOpenCreateGroupModal = vi.fn();

    render(
      <DmInboxSidebar
        profile={SELF}
        threads={[]}
        activeThreadId={null}
        groupChats={[SAMPLE_GROUP]}
        activeGroupChatId={null}
        notesMap={NOTES_MAP}
        onOpenFriendsView={vi.fn()}
        onSelectThread={vi.fn()}
        onSelectGroupChat={onSelectGroup}
        onOpenCreateGroup={onOpenCreateGroupModal}
        onOpenUserProfile={vi.fn()}
      />
    );

    expect(screen.getByText('Grup Sohbetleri')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Gece Tayfası'));
    expect(onSelectGroup).toHaveBeenCalledWith('grp_test_1');

    fireEvent.click(screen.getByRole('button', { name: 'Grup' }));
    expect(onOpenCreateGroupModal).toHaveBeenCalled();
  });
});
