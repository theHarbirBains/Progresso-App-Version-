import { act, render, screen } from '@testing-library/react-native';
import { WorkspaceTransition, type WorkspaceSwitchRequest } from './WorkspaceTransition';

let mockReduceMotion = false;
jest.mock('../navigation/navigationTransitions', () => ({
  useReduceMotionPreference: () => mockReduceMotion,
}));

function play(request: WorkspaceSwitchRequest | null) {
  const onCovered = jest.fn();
  const onDone = jest.fn();
  const view = render(
    <WorkspaceTransition
      request={request}
      onCovered={onCovered}
      onDone={onDone}
      avatarUrl={null}
      initial="H"
    />,
  );
  return { onCovered, onDone, view };
}

describe('WorkspaceTransition', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockReduceMotion = false;
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('shows nothing until a switch is asked for', () => {
    play(null);
    expect(screen.queryByTestId('workspace-transition')).toBeNull();
  });

  it("covers the app with the Trainer Workspace's mark, switches under it, then lets go", () => {
    const { onCovered, onDone } = play({ to: 'trainer', origin: { x: 200, y: 60 }, key: 1 });

    expect(screen.getByTestId('workspace-transition')).toHaveTextContent(/Trainer Workspace/);
    expect(screen.getByTestId('workspace-transition')).toHaveTextContent(/Clients & Coaching/);
    expect(screen.getByTestId('workspace-transition-emblem')).toBeTruthy();
    // Not before the cover is whole.
    expect(onCovered).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(onCovered).toHaveBeenCalledWith('trainer');
    expect(onCovered).toHaveBeenCalledTimes(1);

    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('going back to My Workspace shows your own picture and its name', () => {
    const { onCovered } = play({ to: 'personal', key: 2 });
    expect(screen.getByTestId('workspace-transition')).toHaveTextContent(/My Workspace/);
    expect(screen.queryByTestId('workspace-transition-emblem')).toBeNull();
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(onCovered).toHaveBeenCalledWith('personal');
  });

  it('under Reduce Motion only fades, and still switches', () => {
    mockReduceMotion = true;
    const { onCovered, onDone } = play({ to: 'trainer', key: 3 });
    act(() => {
      jest.advanceTimersByTime(400);
    });
    expect(onCovered).toHaveBeenCalledWith('trainer');
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
