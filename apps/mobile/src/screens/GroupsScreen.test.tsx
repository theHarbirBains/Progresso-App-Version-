import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { listGroupInvites, listGroups, respondToGroupInvite } from '../lib/api';
import { GroupsScreen } from './GroupsScreen';

jest.mock('../auth/AuthProvider', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../lib/api', () => ({
  listGroupInvites: jest.fn(),
  listGroups: jest.fn(),
  respondToGroupInvite: jest.fn(),
}));

jest.mock('../progress/useProgressTheme', () => ({
  useProgressTheme: () => ({ theme: { accent: '#3DDC97', onAccent: '#000000' }, weightUnit: 'kg' }),
}));

const mockUseAuth = useAuth as jest.Mock;
const mockListGroups = listGroups as jest.Mock;
const mockInvites = listGroupInvites as jest.Mock;
const mockRespond = respondToGroupInvite as jest.Mock;

const mockNavigate = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = { navigate: mockNavigate, goBack: jest.fn() };

const live = {
  id: 'g1',
  name: 'Thursday legs',
  hostId: 'me',
  startedAt: '2026-10-06T09:00:00.000Z',
  myRole: 'host',
};

beforeEach(() => {
  mockUseAuth.mockReturnValue({ session: { access_token: 'token-1' }, user: { id: 'me' } });
  mockListGroups.mockReset().mockResolvedValue([live]);
  mockInvites.mockReset().mockResolvedValue([]);
  mockRespond.mockReset().mockResolvedValue({ ok: true });
  mockNavigate.mockClear();
});

describe('GroupsScreen', () => {
  it('lists the live groups, and opens one', async () => {
    render(<GroupsScreen navigation={navigation} route={{} as never} />);

    fireEvent.press(await screen.findByTestId('group-row-g1'));
    expect(mockNavigate).toHaveBeenCalledWith('GroupSession', { groupId: 'g1' });
  });

  it('says who wants to start a live workout with you', async () => {
    mockInvites.mockResolvedValue([
      {
        groupId: 'g4',
        name: 'Pull Crew',
        hostDisplayName: 'Jo',
        invitedById: 'sam',
        invitedByDisplayName: 'Sam',
        invitedAt: '2026-10-05T00:00:00.000Z',
      },
    ]);
    render(<GroupsScreen navigation={navigation} route={{} as never} />);

    expect(await screen.findByTestId('group-invite-g4')).toHaveTextContent(
      /Pull Crew.*Sam wants to start a live workout with you/,
    );
  });

  it('accepting an invite joins the group and opens it', async () => {
    mockInvites.mockResolvedValue([
      {
        groupId: 'g3',
        name: 'Friday arms',
        hostDisplayName: 'Jo',
        invitedAt: '2026-10-05T00:00:00.000Z',
      },
    ]);
    render(<GroupsScreen navigation={navigation} route={{} as never} />);

    fireEvent.press(await screen.findByTestId('group-invite-accept-g3'));

    await waitFor(() => expect(mockRespond).toHaveBeenCalledWith('token-1', 'g3', 'accept'));
    expect(mockNavigate).toHaveBeenCalledWith('GroupSession', { groupId: 'g3' });
  });

  it('feels a success as an invite is accepted', async () => {
    const Haptics = jest.requireMock<{ notificationAsync: jest.Mock }>('expo-haptics');
    Haptics.notificationAsync.mockClear();
    mockInvites.mockResolvedValue([
      {
        groupId: 'g3',
        name: 'Friday arms',
        hostDisplayName: 'Jo',
        invitedAt: '2026-10-05T00:00:00.000Z',
      },
    ]);
    render(<GroupsScreen navigation={navigation} route={{} as never} />);

    fireEvent.press(await screen.findByTestId('group-invite-accept-g3'));

    await waitFor(() => expect(Haptics.notificationAsync).toHaveBeenCalledWith('success'));
  });
});
