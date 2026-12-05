import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { createVideoPlayer } from 'expo-video';
import * as navigationTransitions from '../../navigation/navigationTransitions';
import { fetchExerciseLogs, type ExerciseLog } from '../../workouts/workoutQueries';
import { forgetBuiltinExtras, setBuiltinSources, type ExerciseGuide } from '../builtinExtras';
import { ExerciseGuideSheet } from '../ExerciseGuideSheet';
import { BUILTIN_GUIDES } from '../illustrations/builtinGuides.generated';
import { ExerciseDemoGuide, guideTitle, setupFacts } from './ExerciseDemoGuide';
import { EXERCISE_DEMOS } from './exerciseDemos.generated';

let mockProfile: { id: string; weightUnit: 'kg'; gender: null } | null = null;
jest.mock('../../profile/profileContext', () => ({
  ...jest.requireActual('../../profile/profileContext'),
  useProfileIfAny: () => mockProfile,
}));
jest.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
jest.mock('../../lib/supabase', () => ({ supabase: { from: jest.fn() } }));
jest.mock('../../workouts/topSetRanges', () => ({
  useRangeFor: () => () => ({ min: 8, max: 12 }),
}));
jest.mock('../../workouts/workoutQueries', () => ({
  ...jest.requireActual('../../workouts/workoutQueries'),
  fetchExerciseLogs: jest.fn(),
}));

const SLUG = 'mc-pec-deck';
const PILOT = 'pl-t-bar-row-upper';

const pecDeck: ExerciseGuide = {
  name: 'Pec Deck',
  muscleGroup: 'chest',
  equipment: 'machine',
  movementType: 'bilateral',
  measurementType: 'weight_reps',
  slug: SLUG,
  secondaryMuscleGroups: ['shoulders'],
  movementPattern: 'fly',
  summary: 'Bringing the pads together in front of the chest.',
  setupSteps: [
    'Set the seat so the handles are level with your chest.',
    'Sit back and take the handles.',
  ],
  executionSteps: [
    'Bring the handles together in front of your chest.',
    'Squeeze your chest.',
    'Open slowly back to the start.',
  ],
  commonMistakes: ['Bending the elbows more as you squeeze.', 'Letting the weight slam.'],
  illustrationUrl: null,
  grip: 'Vertical handles',
  attachment: null,
  loadType: 'single_stack',
};

const set = (id: string, weightKg: number, reps: number, setIndex = 0) => ({
  id,
  setIndex,
  side: null,
  weightKg,
  reps,
  durationSeconds: null,
  completedAt: '2026-11-01T10:00:00Z',
});
const logs: ExerciseLog[] = [
  {
    workoutId: 'w1',
    workoutExerciseId: 'we1',
    performedAt: '2026-11-01T10:00:00Z',
    measurementType: 'weight_reps',
    sets: [set('a', 50, 10), set('b', 55, 8, 1)],
  },
  {
    workoutId: 'w2',
    workoutExerciseId: 'we2',
    performedAt: '2026-11-08T10:00:00Z',
    measurementType: 'weight_reps',
    sets: [set('c', 55, 10)],
  },
];

function renderGuide(props: Partial<Parameters<typeof ExerciseDemoGuide>[0]> = {}) {
  const onBack = jest.fn();
  const onRetry = jest.fn();
  render(
    <ExerciseDemoGuide
      exerciseId="pec-id"
      exerciseName="Pec Deck"
      slug={SLUG}
      demo={EXERCISE_DEMOS[SLUG]!}
      guide={pecDeck}
      guideError={null}
      onRetry={onRetry}
      onBack={onBack}
      {...props}
    />,
  );
  return { onBack, onRetry };
}

function latestPlayer() {
  const made = jest.mocked(createVideoPlayer).mock.results;
  return made[made.length - 1]!.value as {
    loop: boolean;
    muted: boolean;
    play: jest.Mock;
    listeners: Record<string, (event?: unknown) => void>;
  };
}

beforeEach(() => {
  mockProfile = { id: 'user-1', weightUnit: 'kg', gender: null };
  jest.mocked(createVideoPlayer).mockClear();
  jest.mocked(fetchExerciseLogs).mockReset().mockResolvedValue(logs);
});

describe('the guide data', () => {
  it('lists the pilot and the exercises Harbir sent a video for, each video bundled', () => {
    // His videos (2026-12-04): two for exercises the library had, six for new built-ins made for
    // them; then (2026-12-05) twenty-one more -- Mountain Climber and Banded Lateral Walk brought
    // back, Balance Dome Crunch, Bench Leg Pull-In and Cat-Cow made for theirs.
    const videos = [
      'cb-pushdown-single-arm',
      'mc-pec-deck',
      'bb-thruster',
      'sm-front-squat',
      'bw-single-leg-box-squat',
      'db-side-lying-lateral-raise',
      'cb-kneeling-row',
      'mc-rowing-machine',
      'db-incline-bench-press',
      'bb-spider-curl',
      'kb-row',
      'bw-glute-bridge',
      'db-decline-chest-fly',
      'cb-lat-pulldown-underhand',
      'bb-upright-row',
      'db-incline-curl',
      'bb-front-squat',
      'bw-pull-up',
      'bw-mountain-climber',
      'db-curl',
      'bw-ab-wheel-rollout',
      'ot-balance-dome-crunch',
      'bw-cat-cow',
      'bd-lateral-walk',
      'db-cross-body-hammer-curl',
      'db-concentration-curl',
      'bb-reverse-lunge',
      'bw-bench-leg-pull-in',
      'db-bent-over-row',
    ];
    expect(Object.keys(EXERCISE_DEMOS)).toEqual([PILOT, ...videos]);
    // Square, a few seconds a loop, silent, with a first frame to show while each loads.
    for (const slug of videos) {
      expect(EXERCISE_DEMOS[slug]).toMatchObject({ aspect: 1, audio: false, steps: [] });
      expect(EXERCISE_DEMOS[slug]!.video).not.toBeNull();
      expect(EXERCISE_DEMOS[slug]!.poster).not.toBeNull();
      expect(EXERCISE_DEMOS[slug]!.seconds).toBeGreaterThan(1);
    }
  });

  it('splits a name into its title and its variation', () => {
    expect(guideTitle('Chest-Supported T-Bar Row — Upper Handles (Pronated Grip)')).toEqual({
      title: 'Chest-Supported T-Bar Row',
      variant: 'Upper Handles (Pronated Grip)',
    });
    expect(guideTitle('Leg Press')).toEqual({ title: 'Leg Press', variant: null });
  });

  it('tells a setup only where there is one worth telling: two details or more', () => {
    expect(setupFacts(pecDeck)).toEqual([
      { label: 'Grip', value: 'Vertical handles' },
      { label: 'Loading', value: 'Single stack' },
    ]);
    expect(setupFacts({ grip: 'Overhand', attachment: null, loadType: null })).toEqual([]);
    expect(setupFacts(null)).toEqual([]);
  });
});

// Harbir's design (2026-12-04): his video the only picture, playing round and round; Back, PRs
// and Logs over it; the name and Muscle Groups on a panel rising over it; Instructions below.
describe('ExerciseDemoGuide', () => {
  it('plays his video by itself, round and round, with no controls and no length', () => {
    renderGuide();
    const player = latestPlayer();
    expect(jest.mocked(createVideoPlayer).mock.calls[0]![0]).toMatchObject({
      uri: EXERCISE_DEMOS[SLUG]!.video,
    });
    expect(player.loop).toBe(true);
    expect(player.muted).toBe(true);
    act(() => player.listeners.statusChange!({ status: 'readyToPlay' }));
    expect(player.play).toHaveBeenCalled();
    expect(screen.queryByTestId('exercise-guide-video-control')).toBeNull();
    expect(screen.queryByTestId('exercise-guide-video-surface')).toBeNull();
    expect(screen.queryByText(/^\d+:\d\d$/)).toBeNull();
    expect(screen.queryByTestId('exercise-guide-video-coming-soon')).toBeNull();
  });

  it('heads its panel with the name, then its muscle groups -- primary, then secondary', () => {
    renderGuide();
    expect(screen.getByTestId('exercise-guide-title')).toHaveTextContent('Pec Deck');
    expect(screen.getByText('Muscle Groups')).toBeTruthy();
    expect(screen.getByLabelText('Chest, primary')).toBeTruthy();
    expect(screen.getByLabelText('Shoulders, secondary')).toBeTruthy();
    expect(screen.getByTestId('exercise-guide-muscles-chest')).toHaveTextContent('ChestPrimary');
  });

  it('numbers its own setup and steps as Instructions, then its Key Tips and Common Mistakes', () => {
    renderGuide();
    const steps = screen.getByTestId('exercise-guide-steps');
    expect(within(steps).getAllByTestId(/^exercise-guide-step-\d$/)).toHaveLength(5);
    expect(screen.getByTestId('exercise-guide-step-1')).toHaveTextContent(
      '1.Set the seat so the handles are level with your chest.',
    );
    expect(screen.getByTestId('exercise-guide-step-5')).toHaveTextContent(
      '5.Open slowly back to the start.',
    );
    for (const tip of BUILTIN_GUIDES[SLUG]!.tips) {
      expect(within(screen.getByTestId('exercise-guide-tips')).getByText(tip)).toBeTruthy();
    }
    expect(screen.getByTestId('exercise-guide-mistakes')).toHaveTextContent(
      /Bending the elbows more as you squeeze\..*Letting the weight slam\./,
    );
  });

  it('has Setup a swipe away only where it says something', () => {
    renderGuide();
    expect(screen.getByTestId('exercise-guide-setup')).toHaveTextContent(
      /Setup.*Grip.*Vertical handles.*Loading.*Single stack/,
    );
    expect(screen.getByTestId('exercise-guide-dots')).toBeTruthy();
  });

  it('has one page and no dots with no setup worth telling', () => {
    renderGuide({ guide: { ...pecDeck, loadType: null } });
    expect(screen.queryByTestId('exercise-guide-setup')).toBeNull();
    expect(screen.queryByTestId('exercise-guide-dots')).toBeNull();
  });

  it('shows the video, name and muscles at once, and its steps once read', () => {
    renderGuide({ guide: null });
    expect(screen.getByTestId('exercise-guide-title')).toHaveTextContent('Pec Deck');
    expect(screen.getByLabelText('Chest, primary')).toBeTruthy();
    expect(screen.getByTestId('exercise-guide-loading')).toBeTruthy();
    expect(screen.queryByTestId('exercise-guide-steps')).toBeNull();
  });

  it("says when its steps can't be read, with Try Again", () => {
    const { onRetry } = renderGuide({ guide: null, guideError: "Couldn't load the guide." });
    fireEvent.press(screen.getByTestId('exercise-guide-error-retry'));
    expect(onRetry).toHaveBeenCalled();
  });

  it('goes back from its bar', () => {
    const { onBack } = renderGuide();
    fireEvent.press(screen.getByTestId('exercise-guide-back'));
    expect(onBack).toHaveBeenCalled();
  });

  it('opens PRs as a sheet with just its PR and nothing else', async () => {
    renderGuide();
    fireEvent.press(screen.getByTestId('exercise-guide-prs'));
    expect(await screen.findByTestId('exercise-guide-records-pr')).toHaveTextContent(
      /55kg × 10.*Your best top set/,
    );
    expect(fetchExerciseLogs).toHaveBeenCalledWith('user-1', 'pec-id');
    // No true single logged, so no 1 Rep Max.
    expect(screen.queryByTestId('exercise-guide-records-one-rep-max')).toBeNull();
  });

  it('opens Logs as a sheet: every time it was done, newest first, its PRs marked', async () => {
    renderGuide();
    fireEvent.press(screen.getByTestId('exercise-guide-logs'));
    expect(await screen.findByTestId('exercise-guide-records-log-0')).toHaveTextContent(
      /1 set.*PR.*55kg × 10/,
    );
    expect(screen.getByTestId('exercise-guide-records-log-1')).toHaveTextContent(
      /2 sets.*55kg × 8/,
    );
    expect(screen.queryByTestId('exercise-guide-records-log-1-pr')).toBeNull();
    expect(screen.getByTestId('exercise-guide-records-logs-count')).toHaveTextContent('2 times');
  });

  it('says so with nothing logged yet', async () => {
    jest.mocked(fetchExerciseLogs).mockResolvedValue([]);
    renderGuide();
    fireEvent.press(screen.getByTestId('exercise-guide-prs'));
    expect(await screen.findByTestId('exercise-guide-records-empty')).toHaveTextContent(
      'No PR yet',
    );
    expect(
      screen.getByText('Log Pec Deck in a workout and your best set shows here.'),
    ).toBeTruthy();
  });

  it("says when its logs can't be read, and tries again", async () => {
    jest.mocked(fetchExerciseLogs).mockRejectedValueOnce(new Error('offline'));
    renderGuide();
    fireEvent.press(screen.getByTestId('exercise-guide-logs'));
    fireEvent.press(await screen.findByTestId('exercise-guide-records-error-retry'));
    expect(await screen.findByTestId('exercise-guide-records-log-0')).toBeTruthy();
  });

  it('offers no PRs or Logs to someone signed out', () => {
    mockProfile = null;
    renderGuide();
    expect(screen.getByTestId('exercise-guide-back')).toBeTruthy();
    expect(screen.queryByTestId('exercise-guide-prs')).toBeNull();
    expect(screen.queryByTestId('exercise-guide-logs')).toBeNull();
  });

  it('inline, on an exercise page, has no bar of its own', () => {
    renderGuide({ onBack: undefined });
    expect(screen.queryByTestId('exercise-guide-back')).toBeNull();
    expect(screen.queryByTestId('exercise-guide-prs')).toBeNull();
    expect(screen.getByTestId('exercise-guide-title')).toBeTruthy();
  });

  it('leaves the stage blank until the exercise has its video, the rest of the page all there', () => {
    renderGuide({ slug: PILOT, demo: EXERCISE_DEMOS[PILOT]!, guide: null, exerciseName: 'Row' });
    expect(screen.getByTestId('exercise-guide-blank-stage')).toBeTruthy();
    // Saying the video's on its way.
    expect(screen.getByTestId('exercise-guide-video-coming-soon')).toHaveTextContent(
      /Video demo coming soon/,
    );
    expect(screen.queryByTestId('exercise-guide-still')).toBeNull();
    expect(createVideoPlayer).not.toHaveBeenCalled();
    expect(screen.getByTestId('exercise-guide-title')).toHaveTextContent('Row');
    expect(screen.getByTestId('exercise-guide-muscles')).toBeTruthy();
  });

  it('takes the steps it is given, at once, where no guide is read (a program page)', () => {
    renderGuide({
      slug: 'db-bench-press',
      demo: null,
      guide: null,
      exerciseName: 'Dumbbell Bench Press',
      fallbackSteps: ['Lie back.', 'Press.', 'Lower.'],
    });
    expect(screen.getByTestId('exercise-guide-steps')).toHaveTextContent(/Lie back/);
    expect(screen.queryByTestId('exercise-guide-loading')).toBeNull();
    expect(screen.getByTestId('exercise-guide-blank-stage')).toBeTruthy();
  });

  it('offers one Play under Reduce Motion, where it never starts by itself', () => {
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    renderGuide();
    const player = latestPlayer();
    act(() => player.listeners.statusChange!({ status: 'readyToPlay' }));
    expect(player.play).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('exercise-guide-play'));
    expect(player.play).toHaveBeenCalled();
    jest.restoreAllMocks();
  });
});

describe('ExerciseGuideSheet with the Exercise Guide', () => {
  beforeEach(() => {
    forgetBuiltinExtras();
    setBuiltinSources({
      extras: async () =>
        new Map([
          [
            'pec-id',
            {
              slug: SLUG,
              secondaryMuscleGroups: ['shoulders'],
              searchAliases: [],
              movementPattern: 'fly',
              illustrationUrl: null,
            },
          ],
        ]),
      guide: async () => pecDeck,
    });
  });

  it('opens a demonstrated exercise on its own page, pushed in, and Back takes it away', async () => {
    const onClose = jest.fn();
    render(
      <ExerciseGuideSheet visible onClose={onClose} exerciseId="pec-id" exerciseName="Pec Deck" />,
    );
    expect(await screen.findByTestId('exercise-guide-page')).toBeTruthy();
    expect(await screen.findByTestId('exercise-guide-steps')).toBeTruthy();
    fireEvent.press(screen.getByTestId('exercise-guide-back'));
    await waitFor(() => expect(onClose).toHaveBeenCalled(), { timeout: 3000 });
  });
});
