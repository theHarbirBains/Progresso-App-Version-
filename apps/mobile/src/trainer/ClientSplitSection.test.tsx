import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { fetchWorkoutSplits } from '../workouts/workoutSplitQueries';
import { WORKOUT_SPLIT_PRESETS } from '../workouts/workoutSplitPresets';
import { ClientSplitSection } from './ClientSplitSection';
import { copySplitToClient, fetchClientSplit, presetSplitForClient } from './clientSplit';

jest.mock('../auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('./clientSplit', () => ({
  fetchClientSplit: jest.fn(),
  copySplitToClient: jest.fn(),
  presetSplitForClient: jest.fn(),
}));
jest.mock('../workouts/workoutSplitQueries', () => ({ fetchWorkoutSplits: jest.fn() }));

const client = { id: 'client-1', name: 'Sam' };
const days = [
  { id: 'push', name: 'Push', orderIndex: 1, muscleGroups: ['chest' as const] },
  { id: 'pull', name: 'Pull', orderIndex: 2, muscleGroups: ['back' as const] },
];
const withSplit = {
  detail: { id: 'split-1', name: 'Coach PPL', days },
  plans: new Map([['pull', [{ id: 'p1' }, { id: 'p2' }] as never]]),
  next: { splitId: 'split-1', splitName: 'Coach PPL', day: days[1]!, previousDayName: 'Push' },
};

function renderSection(overrides: { onEdit?: jest.Mock; onCreate?: jest.Mock } = {}) {
  const onEdit = overrides.onEdit ?? jest.fn();
  const onCreate = overrides.onCreate ?? jest.fn();
  render(
    <ClientSplitSection
      client={client}
      focusKey={0}
      onEdit={onEdit}
      onCreate={onCreate}
      accentColor="#E8B04B"
    />,
  );
  return { onEdit, onCreate };
}

beforeEach(() => {
  jest.clearAllMocks();
  jest
    .mocked(useAuth)
    .mockReturnValue({ user: { id: 'coach-1' }, session: { access_token: 'token' } } as never);
});

describe('ClientSplitSection', () => {
  it('shows their next workout as they will see it, the next day marked among the days', async () => {
    jest.mocked(fetchClientSplit).mockResolvedValue(withSplit as never);
    const { onEdit } = renderSection();

    expect(await screen.findByTestId('trainer-client-split-next-day')).toHaveTextContent('Pull');
    expect(screen.getByTestId('trainer-client-split-next')).toHaveTextContent(
      /2 exercises planned · After Push/,
    );
    expect(screen.getByTestId('trainer-client-split-name')).toHaveTextContent('Coach PPL');
    expect(screen.getByTestId('trainer-client-split-day-pull-next')).toBeTruthy();
    expect(screen.queryByTestId('trainer-client-split-day-push-next')).toBeNull();

    fireEvent.press(screen.getByTestId('trainer-client-split-edit-split'));
    expect(onEdit).toHaveBeenCalledWith('split-1');
  });

  it('offers to set one up when they have none -- a new one opens the editor', async () => {
    jest.mocked(fetchClientSplit).mockResolvedValue(null);
    const { onCreate } = renderSection();

    fireEvent.press(await screen.findByTestId('trainer-client-split-set-up'));
    expect(screen.getByText("Set Sam's Split")).toBeTruthy();
    fireEvent.press(screen.getByTestId('trainer-client-split-new'));
    expect(onCreate).toHaveBeenCalled();
  });

  it('sets a preset as theirs, then shows it', async () => {
    jest
      .mocked(fetchClientSplit)
      .mockResolvedValueOnce(null)
      .mockResolvedValue(withSplit as never);
    jest.mocked(presetSplitForClient).mockResolvedValue({ id: 'split-1', name: 'PPL' });
    renderSection();

    fireEvent.press(await screen.findByTestId('trainer-client-split-set-up'));
    fireEvent.press(screen.getByTestId('trainer-client-split-presets'));
    const preset = WORKOUT_SPLIT_PRESETS[0]!;
    fireEvent.press(screen.getByTestId(`trainer-client-split-preset-${preset.id}`));

    await waitFor(() => expect(presetSplitForClient).toHaveBeenCalledWith('client-1', preset));
    expect(await screen.findByTestId('trainer-client-split-next-day')).toHaveTextContent('Pull');
  });

  it('copies one of yours, and says so when it fails', async () => {
    jest.mocked(fetchClientSplit).mockResolvedValue(withSplit as never);
    jest.mocked(fetchWorkoutSplits).mockResolvedValue([{ id: 'mine-1', name: 'My Upper/Lower' }]);
    jest.mocked(copySplitToClient).mockRejectedValue(new Error('No connection'));
    renderSection();

    fireEvent.press(await screen.findByTestId('trainer-client-split-change'));
    fireEvent.press(screen.getByTestId('trainer-client-split-mine'));
    fireEvent.press(await screen.findByTestId('trainer-client-split-mine-mine-1'));

    await waitFor(() =>
      expect(copySplitToClient).toHaveBeenCalledWith('token', 'client-1', 'mine-1'),
    );
    expect(await screen.findByTestId('trainer-client-split-chooser-error')).toHaveTextContent(
      'No connection',
    );
  });

  it('shows an error with a working retry', async () => {
    jest
      .mocked(fetchClientSplit)
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValue(null);
    renderSection();

    expect(await screen.findByTestId('trainer-client-split-error')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Retry'));
    expect(await screen.findByTestId('trainer-client-split-none')).toBeTruthy();
  });
});
