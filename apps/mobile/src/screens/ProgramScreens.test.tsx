import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { SECOND_PROGRAM, TEST_PROGRAM } from '../programs/__fixtures__/programs';
import { activateProgram } from '../programs/programActivation';
import { ProgramHostProvider, type ProgramHost } from '../programs/programHost';
import { forgetSwaps, setSwap } from '../programs/programSwaps';
import type { WorkoutProgram } from '../programs/programTypes';
import { NO_PREFERENCES, type ProgramPreferences } from '../programs/recommendations';
import { expectNoBareText } from '../testUtils/expectNoBareText';
import { ProgramAddedScreen } from './ProgramAddedScreen';
import { ProgramDayScreen } from './ProgramDayScreen';
import { ProgramDetailScreen } from './ProgramDetailScreen';
import { ProgramExerciseScreen } from './ProgramExerciseScreen';
import { ProgramGuidanceScreen } from './ProgramGuidanceScreen';
import { ProgramVariationsScreen } from './ProgramVariationsScreen';
import { WorkoutProgramsScreen } from './WorkoutProgramsScreen';

// Nothing is written yet; these tests stand in made-up programs. The catalogue itself is the
// real one: the library lists it before anything is written.
let mockPrograms: WorkoutProgram[] = [];
jest.mock('../programs/programCatalog', () => ({
  PROGRAM_CATALOG: jest.requireActual('../programs/programCatalog').PROGRAM_CATALOG,
  get WORKOUT_PROGRAMS() {
    return mockPrograms;
  },
}));
jest.mock('../auth/AuthProvider', () => ({ useAuth: jest.fn() }));
const mockUpdateProfile = jest.fn();
jest.mock('../profile/ProfileProvider', () => ({
  useProfile: () => ({ profile: null, updateProfile: mockUpdateProfile }),
  useProfileIfAny: () => null,
}));
jest.mock('../programs/programActivation', () => ({ activateProgram: jest.fn() }));

const navigation = {
  navigate: jest.fn(),
  push: jest.fn(),
  goBack: jest.fn(),
  popTo: jest.fn(),
  setParams: jest.fn(),
  addListener: jest.fn(() => jest.fn()),
};
const route = <T,>(params: T) => ({ key: 'k', name: 'x', params }) as never;
const props = <T,>(params: T) => ({ navigation: navigation as never, route: route(params) });

beforeEach(() => {
  mockPrograms = [TEST_PROGRAM, SECOND_PROGRAM];
  Object.values(navigation).forEach((fn) => fn.mockClear());
  jest.mocked(useAuth).mockReturnValue({ user: { id: 'user-1' } } as never);
  mockUpdateProfile.mockReset().mockResolvedValue({});
  jest.mocked(activateProgram).mockReset().mockResolvedValue({ id: 'split-9', name: 'x' });
});

// The browser on its own page (onboarding's sheet starts on it; in the app it's Workout Splits'
// Programs tab), with the host's preferences for Recommended for You.
function renderBrowser(preferences: ProgramPreferences = NO_PREFERENCES) {
  return render(
    <ProgramHostProvider host={{ mode: 'onboarding', chosen: null, preferences, use: jest.fn() }}>
      <WorkoutProgramsScreen {...props(undefined)} />
    </ProgramHostProvider>,
  );
}

// Push / Pull / Legs as if written: a made-up program under the catalogue's ids, so the library's
// titles for it open.
const WRITTEN_PPL: WorkoutProgram = {
  ...TEST_PROGRAM,
  id: 'push-pull-legs',
  name: 'Push / Pull / Legs',
  variations: [
    { ...TEST_PROGRAM.variations[0]!, id: '3-day', default: true },
    { ...TEST_PROGRAM.variations[2]!, id: '6-day', default: false },
  ],
};

// A catalogue program as if written: made-up days under its own ids, so its titles are listed.
function writtenAs(programId: string, name: string, variationIds: string[]): WorkoutProgram {
  return {
    ...TEST_PROGRAM,
    id: programId,
    name,
    variations: variationIds.map((variationId, i) => ({
      ...TEST_PROGRAM.variations[0]!,
      id: variationId,
      default: i === 0,
    })),
  };
}

describe('WorkoutProgramsScreen -- the Split Library', () => {
  const id = (rest: string) => `workout-programs-browser-${rest}`;

  it("lists only the titles written, in the library's sections and order, each with its days a week", () => {
    mockPrograms = [WRITTEN_PPL];
    renderBrowser();

    expect(screen.getByTestId(id('intro'))).toHaveTextContent('2 splits in 2 categories.');
    // Only the days a week the titles listed have, then All.
    for (const days of ['3', '6', 'all'])
      expect(screen.getByTestId(id(`days-${days}`))).toBeTruthy();
    for (const days of ['2', '4', '5', '7'])
      expect(screen.queryByTestId(id(`days-${days}`))).toBeNull();
    expect(screen.getByTestId(id('section-traditional'))).toHaveTextContent(
      /Traditional Workout Splits.*The classic ways to split a training week\.1Push \/ Pull \/ Legs36/,
    );
    expect(screen.getByTestId(id('section-traditional-0')).props.accessibilityLabel).toBe(
      'Push / Pull / Legs. 3 or 6 days a week. Opens it.',
    );
    expect(screen.getByTestId(id('section-time-efficient'))).toHaveTextContent(
      /Three-Day Push \/ Pull \/ Legs3/,
    );
    // Titles not written yet, and sections with none, aren't listed.
    expect(screen.queryByText('Arnold Split')).toBeNull();
    expect(screen.queryByTestId(id('section-strength'))).toBeNull();
    expect(screen.queryByTestId(id('recommended'))).toBeNull();
    expectNoBareText();
  });

  it('says programs are on their way while none is written', () => {
    mockPrograms = [];
    renderBrowser();
    expect(screen.getByTestId(id('gym-empty'))).toHaveTextContent(
      /Workout programs are on their way/,
    );
  });

  it('shows a few titles of each section, and the rest on Show All', () => {
    mockPrograms = [
      WRITTEN_PPL,
      writtenAs('arnold-split', 'Arnold Split', ['3-day', '6-day']),
      writtenAs('upper-lower', 'Upper / Lower', ['2-day', '4-day']),
      writtenAs('full-body', 'Full Body', ['2-day', '3-day', '4-day']),
      writtenAs('bro-split', 'Bro Split', ['5-day']),
    ];
    renderBrowser();

    expect(screen.getByTestId(id('section-traditional-3'))).toBeTruthy();
    expect(screen.queryByTestId(id('section-traditional-4'))).toBeNull();
    expect(screen.getByTestId(id('section-traditional-more'))).toHaveTextContent(/Show All 6/);

    fireEvent.press(screen.getByTestId(id('section-traditional-more')));
    expect(screen.getByTestId(id('section-traditional-5'))).toHaveTextContent(
      /Chest & Back \/ Shoulders & Arms \/ Legs/,
    );
    expect(screen.getByTestId(id('section-traditional-more'))).toHaveTextContent(/Show Less/);
    fireEvent.press(screen.getByTestId(id('section-traditional-more')));
    expect(screen.queryByTestId(id('section-traditional-4'))).toBeNull();
  });

  it('narrows to one frequency', () => {
    mockPrograms = [WRITTEN_PPL];
    renderBrowser();
    fireEvent.press(screen.getByTestId(id('days-6')));

    expect(screen.getByTestId(id('section-traditional'))).toBeTruthy();
    expect(screen.queryByTestId(id('section-time-efficient'))).toBeNull();
    expect(screen.getByTestId(id('count'))).toHaveTextContent('1 of 2 splits');

    fireEvent.press(screen.getByTestId(id('days-3')));
    expect(screen.getByTestId(id('section-time-efficient'))).toBeTruthy();
  });

  it('opens a title on the days chosen', () => {
    mockPrograms = [WRITTEN_PPL];
    renderBrowser();

    fireEvent.press(screen.getByTestId(id('section-traditional-0')));
    expect(navigation.navigate).toHaveBeenLastCalledWith('ProgramDetail', {
      programId: 'push-pull-legs',
      variationId: '3-day',
    });

    fireEvent.press(screen.getByTestId(id('days-6')));
    fireEvent.press(screen.getByTestId(id('section-traditional-0')));
    expect(navigation.navigate).toHaveBeenLastCalledWith('ProgramDetail', {
      programId: 'push-pull-legs',
      variationId: '6-day',
    });
  });

  it('opens on their own days a week, with what is recommended for them and why', () => {
    mockPrograms = [WRITTEN_PPL, TEST_PROGRAM];
    renderBrowser({ ...NO_PREFERENCES, daysPerWeek: 3, goals: ['build_muscle'] });

    expect(screen.getByTestId(id('count'))).toHaveTextContent(/of 2 splits/);
    expect(screen.getByTestId(id('recommended-test-split'))).toHaveTextContent(
      /Test Split.*Fits your 3 days a week.*Built for muscle/,
    );
    // Browsing another frequency leaves the recommendations out.
    fireEvent.press(screen.getByTestId(id('days-all')));
    expect(screen.getByTestId(id('recommended'))).toBeTruthy();
    fireEvent.press(screen.getByTestId(id('days-6')));
    expect(screen.queryByTestId(id('recommended'))).toBeNull();
  });

  it('filters only by what the titles listed offer, together, and says when nothing matches', () => {
    mockPrograms = [
      WRITTEN_PPL,
      writtenAs('calisthenics', 'Calisthenics', ['ppl-3-day', 'ppl-6-day']),
      writtenAs('bro-split', 'Bro Split', ['5-day']),
    ];
    renderBrowser();

    // None of them leaves anything out, so there's nothing to filter that by.
    expect(screen.queryByTestId(id('filter-exclusion'))).toBeNull();
    fireEvent.press(screen.getByTestId(id('filter-style')));
    expect(screen.queryByTestId(id('option-powerbuilding'))).toBeNull();
    fireEvent.press(screen.getByTestId(id('option-calisthenics')));
    expect(screen.getByTestId(id('section-athletic-hybrid'))).toHaveTextContent(/Calisthenics PPL/);
    expect(screen.queryByTestId(id('section-traditional'))).toBeNull();

    fireEvent.press(screen.getByTestId(id('days-5')));
    expect(screen.getByTestId(id('none'))).toHaveTextContent(/No splits match/);
    fireEvent.press(screen.getByTestId(id('clear-all')));
    expect(screen.getByTestId(id('section-traditional'))).toBeTruthy();
  });

  it('closes the sheet from its first page in onboarding', () => {
    const close = jest.fn();
    render(
      <ProgramHostProvider
        host={{
          mode: 'onboarding',
          chosen: null,
          preferences: NO_PREFERENCES,
          use: jest.fn(),
          close,
        }}
      >
        <WorkoutProgramsScreen {...props(undefined)} />
      </ProgramHostProvider>,
    );

    fireEvent.press(screen.getByTestId('workout-programs-close'));
    expect(close).toHaveBeenCalled();
  });
});

describe('Home workouts', () => {
  const id = (rest: string) => `workout-programs-browser-${rest}`;
  // A home program as if written: a dumbbell bench press and pull-ups, then push-ups.
  const HOME_PROGRAM: WorkoutProgram = {
    ...TEST_PROGRAM,
    id: 'home-split',
    name: 'Home Split',
    setting: 'home',
    variations: [
      {
        ...TEST_PROGRAM.variations[0]!,
        id: 'home-3',
        equipment: 'dumbbells',
        days: [
          {
            name: 'Upper',
            muscleGroups: ['chest', 'back'],
            exercises: [
              { slug: 'db-bench-press', sets: 3, reps: 10 },
              { slug: 'bw-pull-up', sets: 3, reps: 8 },
            ],
          },
          { name: 'Lower', muscleGroups: ['quads'], exercises: [{ slug: 'bw-push-up', sets: 3 }] },
          { name: 'Full', muscleGroups: ['chest'], exercises: [{ slug: 'bw-push-up', sets: 3 }] },
        ],
      },
    ],
  };

  it('keeps gym and home apart, home saying its programs are on their way', () => {
    mockPrograms = [WRITTEN_PPL];
    renderBrowser();
    expect(screen.getByTestId(id('section-traditional'))).toBeTruthy();

    fireEvent.press(screen.getByTestId(id('setting-home')));
    expect(screen.getByTestId(id('home-empty'))).toHaveTextContent(
      /Home workouts are on their way/,
    );
    expect(screen.queryByTestId(id('section-traditional'))).toBeNull();

    fireEvent.press(screen.getByTestId(id('setting-gym')));
    expect(screen.getByTestId(id('section-traditional'))).toBeTruthy();
  });

  it('opens on Home for someone who trains with dumbbells or nothing', () => {
    renderBrowser({ ...NO_PREFERENCES, equipment: 'dumbbells' });
    expect(screen.getByTestId(id('home-empty'))).toBeTruthy();
  });

  it("says what a home program needs, what they haven't got, and marks those exercises", () => {
    mockPrograms = [HOME_PROGRAM];
    render(
      <ProgramHostProvider
        host={{
          mode: 'app',
          chosen: null,
          preferences: { ...NO_PREFERENCES, homeEquipment: ['adjustable_dumbbells'] },
          use: jest.fn(),
        }}
      >
        <ProgramDetailScreen {...props({ programId: 'home-split' })} />
      </ProgramHostProvider>,
    );

    expect(screen.getByTestId('program-detail-equipment')).toHaveTextContent(
      /Equipment Needed.*Dumbbells or Adjustable Dumbbells, Bench, Pull-Up Bar/,
    );
    expect(screen.getByTestId('program-detail-equipment-missing')).toHaveTextContent(
      /You Don't Have.*Bench, Pull-Up Bar/,
    );

    fireEvent.press(screen.getByTestId('program-detail-tabs-workouts'));
    expect(screen.getByTestId('program-detail-exercise-0')).toHaveTextContent(/Needs Bench/);
    expect(screen.getByTestId('program-detail-exercise-1')).toHaveTextContent(/Needs Pull-Up Bar/);
  });

  it("marks nothing for someone who hasn't said what they have", () => {
    mockPrograms = [HOME_PROGRAM];
    render(<ProgramDetailScreen {...props({ programId: 'home-split' })} />);

    expect(screen.getByTestId('program-detail-equipment')).toHaveTextContent(/Equipment Needed/);
    expect(screen.queryByTestId('program-detail-equipment-missing')).toBeNull();
  });
});

describe('ProgramDetailScreen', () => {
  it('overviews the program: what it is, how often, who for, each day, and why', () => {
    render(<ProgramDetailScreen {...props({ programId: 'test-split' })} />);

    expect(screen.getByTestId('program-detail-hero')).toHaveTextContent(
      /Popular.*Test Split.*3-Day · Balanced · Traditional.*Tag One.*Tag Two.*Use Program/,
    );
    const page = screen.getByTestId('program-detail');
    expect(page).toHaveTextContent(/A program made up for the tests\./);
    expect(page).toHaveTextContent(/Frequency.*3 or 6 days per week/);
    expect(page).toHaveTextContent(/Experience.*Beginner to Advanced.*Equipment.*Full Gym/);
    expect(screen.queryByTestId('program-detail-focus')).toBeNull();
    expect(page).toHaveTextContent(/Push.*Chest, Shoulders, Triceps.*Pull.*Back, Biceps/);
    expect(page).toHaveTextContent(/Why Choose This Split\?.*Benefit one.*Benefit two/);
    expectNoBareText();
  });

  it('switches schedules, opens the variations and each day', () => {
    render(<ProgramDetailScreen {...props({ programId: 'test-split', tab: 'schedule' })} />);

    expect(screen.getByTestId('program-detail-day-0')).toHaveTextContent(
      /^Push.*Chest, Shoulders, Triceps.*2 exercises/,
    );
    // Named, never numbered (Harbir's call).
    expect(screen.getByTestId('program-detail-day-0')).not.toHaveTextContent(/Day \d/);
    expect(screen.getByTestId('program-detail-note')).toHaveTextContent(
      /A note on the three-day schedule/,
    );
    fireEvent.press(screen.getByTestId('program-detail-schedule-6-Day'));
    expect(navigation.setParams).toHaveBeenCalledWith({ variationId: 'six' });

    fireEvent.press(screen.getByTestId('program-detail-variation'));
    expect(navigation.navigate).toHaveBeenCalledWith('ProgramVariations', {
      programId: 'test-split',
      variationId: 'three-balanced',
    });
    fireEvent.press(screen.getByTestId('program-detail-day-1'));
    expect(navigation.navigate).toHaveBeenCalledWith('ProgramDay', {
      programId: 'test-split',
      variationId: 'three-balanced',
      dayIndex: 1,
    });
  });

  it("shows each day's exercises, as planned, a day at a time", () => {
    render(<ProgramDetailScreen {...props({ programId: 'test-split', tab: 'workouts' })} />);

    expect(screen.getByTestId('program-detail-day-title')).toHaveTextContent(/^Push$/);
    expect(screen.getByTestId('program-detail-exercise-0')).toHaveTextContent(
      /Barbell Bench Press.*3 sets · 6–8 reps · Rest 2 min.*A note on this exercise/,
    );
    fireEvent.press(screen.getByTestId('program-detail-day-1'));
    expect(screen.getByTestId('program-detail-exercise-1')).toHaveTextContent(/2 sets · 30–45 s/);
    fireEvent.press(screen.getByTestId('program-detail-exercise-0'));
    expect(navigation.navigate).toHaveBeenCalledWith('ProgramExercise', {
      slug: 'db-bent-over-row',
      programId: 'test-split',
      variationId: 'three-balanced',
      dayIndex: 1,
      exerciseIndex: 0,
    });
  });

  it('lists the guidance topics and the variations', () => {
    render(<ProgramDetailScreen {...props({ programId: 'test-split', tab: 'guidance' })} />);

    fireEvent.press(screen.getByTestId('program-detail-guidance-recovery'));
    expect(navigation.navigate).toHaveBeenCalledWith('ProgramGuidance', {
      programId: 'test-split',
      topic: 'recovery',
    });
    expect(screen.getByTestId('program-detail-guidance-variations')).toBeTruthy();
  });

  it('uses the program, once confirmed, as a split of their own and their active one', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    render(<ProgramDetailScreen {...props({ programId: 'test-split', variationId: 'six' })} />);

    fireEvent.press(screen.getByTestId('program-detail-use'));
    expect(alert).toHaveBeenCalledWith(
      'Use Test Split?',
      expect.stringMatching(/your active split.*stay as they are/),
      expect.any(Array),
    );
    const buttons = alert.mock.calls[0]![2]!;
    await act(async () => {
      buttons.find((b) => b.text === 'Use Program')!.onPress!();
    });

    expect(activateProgram).toHaveBeenCalledWith(
      'user-1',
      TEST_PROGRAM,
      expect.objectContaining({ id: 'six' }),
      { swaps: {}, repRange: null },
    );
    expect(mockUpdateProfile).toHaveBeenCalledWith({ activeWorkoutSplitId: 'split-9' });
    expect(navigation.navigate).toHaveBeenCalledWith('ProgramAdded', {
      programId: 'test-split',
      variationId: 'six',
      splitId: 'split-9',
    });
    alert.mockRestore();
  });

  it('only remembers the choice in onboarding, without asking', async () => {
    const use = jest.fn().mockResolvedValue(null);
    render(
      <ProgramHostProvider
        host={{ mode: 'onboarding', chosen: null, preferences: NO_PREFERENCES, use }}
      >
        <ProgramDetailScreen {...props({ programId: 'test-split' })} />
      </ProgramHostProvider>,
    );

    await act(async () => {
      fireEvent.press(screen.getByTestId('program-detail-use'));
    });
    expect(use).toHaveBeenCalledWith({
      programId: 'test-split',
      variationId: 'three-balanced',
      swaps: {},
    });
    expect(activateProgram).not.toHaveBeenCalled();
    expect(navigation.navigate).toHaveBeenCalledWith('ProgramAdded', {
      programId: 'test-split',
      variationId: 'three-balanced',
      splitId: null,
    });
  });
});

describe("Swapping a program's exercises", () => {
  afterEach(() => forgetSwaps());

  it('offers each exercise with alternatives its choices, and shows the one picked in its place', () => {
    render(
      <ProgramDayScreen
        {...props({ programId: 'test-split', variationId: 'three-balanced', dayIndex: 0 })}
      />,
    );
    // The lateral raise has no alternatives: nothing to swap.
    expect(screen.queryByTestId('program-day-exercise-1-swap')).toBeNull();

    fireEvent.press(screen.getByTestId('program-day-exercise-0-swap'));
    expect(screen.getByTestId('program-swap-aim')).toHaveTextContent(
      'A note on this exercise. · 3 sets · 6–8 reps',
    );
    expect(screen.getByTestId('program-swap-option-bb-bench-press')).toHaveTextContent(
      /The program's first choice/,
    );
    expect(screen.getByTestId('program-swap-in-use')).toBeTruthy();
    fireEvent.press(screen.getByTestId('program-swap-option-db-bench-press'));

    expect(screen.getByTestId('program-day-exercise-0')).toHaveTextContent(
      /Dumbbell Bench Press.*Instead of Barbell Bench Press/,
    );
    // Its page is the one picked, with the place's other choices.
    fireEvent.press(screen.getByTestId('program-day-exercise-0'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('ProgramExercise', {
      slug: 'db-bench-press',
      programId: 'test-split',
      variationId: 'three-balanced',
      dayIndex: 0,
      exerciseIndex: 0,
    });
    expectNoBareText();
  });

  it('uses the program with what was picked, and asks to use it again once a pick changes', async () => {
    const use = jest.fn().mockResolvedValue(null);
    const host = (chosen: ProgramHost['chosen']): ProgramHost => ({
      mode: 'onboarding',
      chosen,
      preferences: NO_PREFERENCES,
      use,
    });
    setSwap(TEST_PROGRAM, TEST_PROGRAM.variations[0]!, 0, 0, 'db-bench-press');
    const { rerender } = render(
      <ProgramHostProvider host={host(null)}>
        <ProgramDetailScreen
          {...props({ programId: 'test-split', variationId: 'three-balanced' })}
        />
      </ProgramHostProvider>,
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('program-detail-use'));
    });
    expect(use).toHaveBeenCalledWith({
      programId: 'test-split',
      variationId: 'three-balanced',
      swaps: { '0.0': 'db-bench-press' },
    });

    // Chosen with those picks; a pick changed since, it's offered again.
    rerender(
      <ProgramHostProvider
        host={host({
          programId: 'test-split',
          variationId: 'three-balanced',
          swaps: { '0.0': 'db-bench-press' },
        })}
      >
        <ProgramDetailScreen
          {...props({ programId: 'test-split', variationId: 'three-balanced' })}
        />
      </ProgramHostProvider>,
    );
    expect(screen.getByTestId('program-detail-chosen')).toBeTruthy();
    act(() => setSwap(TEST_PROGRAM, TEST_PROGRAM.variations[0]!, 0, 0, 'bb-bench-press'));
    expect(screen.getByTestId('program-detail-use')).toBeTruthy();
  });

  it("says how the Men's Push / Pull / Legs runs its week on 6 days", () => {
    mockPrograms = jest
      .requireActual('../programs/programCatalog')
      .WORKOUT_PROGRAMS.filter((program: WorkoutProgram) => program.id === 'push-pull-legs');
    render(
      <ProgramDetailScreen
        {...props({ programId: 'push-pull-legs', variationId: '6-day', tab: 'schedule' })}
      />,
    );
    expect(screen.getByTestId('program-detail-week')).toBeTruthy();
    expect(
      screen.getByText('Push, Pull and Legs, twice through each week, then a rest day.'),
    ).toBeTruthy();
    expect(screen.getByTestId('program-detail-day-2')).toHaveTextContent(/Legs/);
    expect(screen.queryByTestId('program-detail-day-3')).toBeNull();
  });
});

describe('ProgramDayScreen', () => {
  it('lists the day, what it trains, and its exercises to open', () => {
    render(
      <ProgramDayScreen
        {...props({ programId: 'test-split', variationId: 'three-balanced', dayIndex: 0 })}
      />,
    );

    const page = screen.getByTestId('program-day');
    expect(page).toHaveTextContent(/Push.*Chest, Shoulders, Triceps.*2 exercises · 6 sets/);
    expect(page).not.toHaveTextContent(/Day \d/);
    expect(screen.getByTestId('program-day-exercise-1')).toHaveTextContent(
      /Dumbbell Lateral Raise.*3 sets · 12–15 reps/,
    );
    fireEvent.press(screen.getByTestId('program-day-exercise-1'));
    expect(navigation.navigate).toHaveBeenCalledWith(
      'ProgramExercise',
      expect.objectContaining({ slug: 'db-lateral-raise', dayIndex: 0, exerciseIndex: 1 }),
    );
  });
});

describe('ProgramExerciseScreen', () => {
  const planned = {
    slug: 'bb-bench-press',
    programId: 'test-split',
    variationId: 'three-balanced',
    dayIndex: 0,
    exerciseIndex: 0,
  };

  it('shows how to do it, and what the program plans for it', () => {
    render(<ProgramExerciseScreen {...props(planned)} />);

    expect(screen.getByTestId('program-exercise')).toHaveTextContent(/Barbell Bench Press/);
    expect(screen.getByTestId('program-exercise-plan')).toHaveTextContent(
      /3 sets · 6–8 reps.*2 min.*A note on this exercise/,
    );
    for (const i of [0, 1, 2]) {
      expect(screen.getByTestId(`program-exercise-step-${i}`)).toHaveTextContent(
        new RegExp(`${i + 1}`),
      );
    }
  });

  it("offers the program's alternatives, each opening its own page", () => {
    render(<ProgramExerciseScreen {...props(planned)} />);

    fireEvent.press(screen.getByTestId('program-exercise-tabs-alternatives'));
    fireEvent.press(screen.getByTestId('program-exercise-alternative-db-bench-press'));
    expect(navigation.push).toHaveBeenCalledWith('ProgramExercise', { slug: 'db-bench-press' });
  });

  it("gives the program's tips first, then the exercise's Key Tips", () => {
    render(<ProgramExerciseScreen {...props(planned)} />);

    fireEvent.press(screen.getByTestId('program-exercise-tabs-tips'));
    expect(screen.getByTestId('program-exercise-program-tips')).toHaveTextContent(
      /A tip from the program/,
    );
    expect(screen.getByTestId('program-exercise-key-tips')).toBeTruthy();
  });

  it('shows an alternative on its own, without a plan or alternatives', () => {
    render(<ProgramExerciseScreen {...props({ slug: 'db-bench-press' })} />);

    expect(screen.queryByTestId('program-exercise-plan')).toBeNull();
    expect(screen.queryByTestId('program-exercise-tabs-alternatives')).toBeNull();
    expect(screen.getByTestId('program-exercise')).toHaveTextContent(/Dumbbell Bench Press/);
  });
});

describe('ProgramGuidanceScreen', () => {
  it("gives the program's own words, then how Progresso helps", () => {
    render(<ProgramGuidanceScreen {...props({ programId: 'test-split', topic: 'progression' })} />);

    expect(screen.getByTestId('program-guidance-program')).toHaveTextContent(
      /The program says this about progression/,
    );
    expect(screen.getByTestId('program-guidance-app')).toHaveTextContent(/go up in weight/);
  });

  it('says only how Progresso helps where the program has said nothing', () => {
    render(<ProgramGuidanceScreen {...props({ programId: 'test-split', topic: 'recovery' })} />);

    expect(screen.queryByTestId('program-guidance-program')).toBeNull();
    expect(screen.getByTestId('program-guidance-app')).toHaveTextContent(/warm-up/);
  });
});

describe('ProgramVariationsScreen', () => {
  it("lists each schedule's variations, the one showing ticked, and goes back on one chosen", () => {
    render(
      <ProgramVariationsScreen
        {...props({ programId: 'test-split', variationId: 'three-balanced' })}
      />,
    );

    expect(screen.getByTestId('program-variation-three-balanced')).toHaveTextContent(
      /Balanced \(Default\).*3 days a week.*A note on the balanced focus/,
    );
    expect(
      screen.getByTestId('program-variation-three-balanced').props.accessibilityState.selected,
    ).toBe(true);
    fireEvent.press(screen.getByTestId('program-variation-three-strength'));
    expect(navigation.popTo).toHaveBeenCalledWith(
      'ProgramDetail',
      { programId: 'test-split', variationId: 'three-strength' },
      { merge: true },
    );
  });
});

describe('ProgramAddedScreen', () => {
  it('says the program is added, with the split, a way to it and to more programs', () => {
    render(
      <ProgramAddedScreen
        {...props({ programId: 'test-split', variationId: 'three-balanced', splitId: 'split-9' })}
      />,
    );

    expect(screen.getByTestId('program-added')).toHaveTextContent(/Program Added!/);
    expect(screen.getByTestId('program-added-split')).toHaveTextContent(
      /Test Split \(3-Day, Balanced\).*3-Day Split · Push · Pull · Legs/,
    );
    fireEvent.press(screen.getByTestId('program-added-view-split'));
    expect(navigation.navigate).toHaveBeenCalledWith('WorkoutSplitView', { splitId: 'split-9' });
    // In the app the programs are Workout Splits' Programs tab.
    fireEvent.press(screen.getByTestId('program-added-explore'));
    expect(navigation.popTo).toHaveBeenCalledWith('WorkoutSplits', { tab: 'programs' });
  });

  it('goes on with onboarding once a program is chosen there', async () => {
    const finish = jest.fn();
    const host: ProgramHost = {
      mode: 'onboarding',
      chosen: null,
      preferences: NO_PREFERENCES,
      use: jest.fn(),
      finish,
    };
    render(
      <ProgramHostProvider host={host}>
        <ProgramAddedScreen
          {...props({ programId: 'test-split', variationId: 'three-balanced', splitId: null })}
        />
      </ProgramHostProvider>,
    );

    expect(screen.getByTestId('program-added')).toHaveTextContent(
      /Program Chosen!.*as soon as your account is made/,
    );
    expect(screen.queryByTestId('program-added-view-split')).toBeNull();
    fireEvent.press(screen.getByTestId('program-added-continue'));
    await waitFor(() => expect(finish).toHaveBeenCalled());
  });
});
