import { render, screen } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { getWorkoutSocial } from '../lib/api';
import { CommentsSheet } from './CommentsSheet';

jest.mock('../auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('../lib/api', () => ({
  getWorkoutSocial: jest.fn(),
  likeWorkout: jest.fn(),
  unlikeWorkout: jest.fn(),
  postComment: jest.fn(),
  deleteComment: jest.fn(),
  reportUser: jest.fn(),
  blockUser: jest.fn(),
}));

const sam = { id: 'sam', username: 'sam', displayName: 'Sam Lee', avatarUrl: null };

beforeEach(() => {
  (useAuth as jest.Mock).mockReturnValue({ user: { id: 'me' }, session: { access_token: 't' } });
  (getWorkoutSocial as jest.Mock).mockReset().mockResolvedValue({
    likeCount: 3,
    likedByMe: false,
    likers: [sam],
    comments: [
      {
        id: 'c1',
        workoutId: 'w1',
        user: sam,
        body: 'Strong!',
        createdAt: '2026-11-10T10:00:00Z',
        canDelete: false,
      },
    ],
  });
});

function renderSheet(workoutId: string | null) {
  return render(
    <CommentsSheet
      workoutId={workoutId}
      onClose={jest.fn()}
      onOpenPerson={jest.fn()}
      accentColor="#D99A50"
      onAccentColor="#12110F"
    />,
  );
}

describe('CommentsSheet', () => {
  it('opens on just the comments and the box -- the likes stay on the card', async () => {
    renderSheet('w1');

    expect(await screen.findByText('Strong!')).toBeTruthy();
    expect(screen.getByTestId('comments-sheet-comments-input')).toBeTruthy();
    expect(screen.queryByTestId('comments-sheet-comments-like')).toBeNull();
    expect(getWorkoutSocial).toHaveBeenCalledWith('t', 'w1');
  });

  it('is closed, and reads nothing, with no workout open', () => {
    renderSheet(null);

    expect(screen.queryByTestId('comments-sheet')).toBeNull();
    expect(getWorkoutSocial).not.toHaveBeenCalled();
  });
});
