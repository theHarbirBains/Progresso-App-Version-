import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { SECOND_PROGRAM, TEST_PROGRAM } from '../programs/__fixtures__/programs';
import type { WorkoutProgram } from '../programs/programTypes';
import { expectNoBareText } from '../testUtils/expectNoBareText';
import { BrowseSplitsScreen } from './BrowseSplitsScreen';

// The programs written, as a test stands them in -- the real ones by default.
const REAL_PROGRAMS: WorkoutProgram[] = jest.requireActual(
  '../programs/programCatalog',
).WORKOUT_PROGRAMS;
let mockPrograms: WorkoutProgram[] = [];
let mockProgramsOpen = true;
jest.mock('../programs/programsAvailability', () => ({
  get PROGRAMS_OPEN() {
    return mockProgramsOpen;
  },
}));
jest.mock('../programs/programCatalog', () => ({
  PROGRAM_CATALOG: jest.requireActual('../programs/programCatalog').PROGRAM_CATALOG,
  get WORKOUT_PROGRAMS() {
    return mockPrograms;
  },
}));

// The person's own days a week, which the page opens on.
let mockDays: number | null = null;
jest.mock('../profile/ProfileProvider', () => ({
  useProfile: () => ({ profile: { workoutFrequencyDays: mockDays } }),
}));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  addListener: jest.fn(() => jest.fn()),
};

function renderScreen(params?: { days?: number }) {
  render(<BrowseSplitsScreen navigation={navigation} route={{ params } as never} />);
}

/** Switches to that many days a week, and reads the splits listed for it. */
function showDays(days: number): string[] {
  fireEvent.press(screen.getByTestId(`browse-splits-picker-${days}`));
  return within(screen.getByTestId(`browse-splits-days-${days}`))
    .getAllByTestId(/^browse-splits-split-/)
    .map((card) => card.props.testID);
}

/** The days a week the switch offers. */
function pickerDays(): string[] {
  return screen
    .getAllByTestId(/^browse-splits-picker-\d+$/)
    .map((option) => option.props.testID.replace('browse-splits-picker-', ''));
}

beforeEach(() => {
  mockDays = null;
  mockProgramsOpen = true;
  mockPrograms = REAL_PROGRAMS;
  navigation.navigate.mockClear();
  navigation.goBack.mockClear();
});

// Simplified (Harbir's call, 2026-12-04): only the complete splits he has written, one days a week
// at a time.
describe('Browse Splits', () => {
  it('lists only the complete splits Harbir has written, one days a week at a time', () => {
    renderScreen();

    // A switch of the days a week there are splits for; nothing else: no filters, library sections
    // or ready-made splits.
    expect(pickerDays()).toEqual(['2', '3', '4', '5', '6']);
    expect(screen.getByText('DAYS PER WEEK')).toBeTruthy();
    expect(screen.queryByTestId('browse-splits-presets')).toBeNull();
    expect(screen.queryByText(/Ready-Made/)).toBeNull();
    expect(screen.queryByText(/Recommended/)).toBeNull();

    // With no days a week saved, it opens on the fewest -- and shows only that many days' splits.
    expect(screen.getAllByTestId(/^browse-splits-days-\d+$/)).toHaveLength(1);
    expect(screen.getByTestId('browse-splits-count')).toHaveTextContent(
      '4 splits for 2 days a week',
    );
    expect(showDays(2)).toEqual([
      'browse-splits-split-upper-lower-2-day',
      'browse-splits-split-full-body-ab-2-day',
      'browse-splits-split-full-body-strength-hypertrophy-2-day',
      'browse-splits-split-push-pull-2-day',
    ]);
    expect(
      screen.getByTestId('browse-splits-split-full-body-strength-hypertrophy-2-day'),
    ).toHaveTextContent(
      /^Full Body.*Strength & Hypertrophy.*One day to move some serious weight\..*Full Body A – Strength Emphasis.*Full Body B – Hypertrophy Emphasis.*6–9 exercises a workout$/,
    );

    const lines = new Set<string>();
    const readLines = () =>
      screen
        .getAllByTestId(/^browse-splits-line-/)
        .forEach((line) => lines.add(String(line.props.children)));
    readLines();

    expect(showDays(3)).toEqual([
      'browse-splits-split-push-pull-legs-3-day',
      'browse-splits-split-arnold-split-3-day',
      'browse-splits-split-full-body-abc-3-day',
      'browse-splits-split-lower-upper-lower-3-day',
      'browse-splits-split-push-pull-swap-3-day',
      'browse-splits-split-glute-priority-3-day',
      'browse-splits-split-glutes-back-shoulders-3-day',
    ]);
    // Only the days picked: the 2-day splits have gone.
    expect(screen.getAllByTestId(/^browse-splits-days-\d+$/)).toHaveLength(1);
    expect(screen.queryByTestId('browse-splits-split-push-pull-2-day')).toBeNull();
    expect(screen.getByTestId('browse-splits-count')).toHaveTextContent(
      '7 splits for 3 days a week',
    );
    // Its name, its one-liner, its days, then how long its workouts are.
    expect(screen.getByTestId('browse-splits-split-push-pull-legs-3-day')).toHaveTextContent(
      /^Push \/ Pull \/ Legs.*The gym’s greatest hits, on repeat\..*Push.*Pull.*Legs.*5–6 exercises a workout$/,
    );
    readLines();

    expect(showDays(4)).toEqual([
      'browse-splits-split-upper-lower-chest-quad-priority',
      'browse-splits-split-upper-lower-glute-priority',
      'browse-splits-split-upper-lower-chest-arms-priority',
      'browse-splits-split-upper-lower-back-shoulder-priority',
      'browse-splits-split-upper-lower-chest-back-priority',
      'browse-splits-split-upper-lower-arms-shoulders-priority',
      'browse-splits-split-upper-lower-back-biceps-priority',
      'browse-splits-split-upper-lower-chest-priority',
      'browse-splits-split-upper-lower-back-glute-priority',
      'browse-splits-split-upper-lower-upper-body-glute-priority',
    ]);
    expect(
      screen.getByTestId('browse-splits-split-upper-lower-chest-quad-priority'),
    ).toHaveTextContent(
      /^Upper \/ Lower.*Chest & Quad Priority.*A shelf of a chest.*Upper A.*Lower A.*Upper B.*Lower B.*6–8 exercises a workout$/,
    );
    expect(screen.getByTestId('browse-splits-split-upper-lower-glute-priority')).toHaveTextContent(
      /Glute Priority.*Peach first, everything else second.*Lower A – Glute Focus.*5–6 exercises a workout$/,
    );
    expect(
      screen.getByTestId('browse-splits-split-upper-lower-chest-arms-priority'),
    ).toHaveTextContent(
      /Chest & Arms Priority.*sleeve-stretching arms.*Upper A – Chest & Triceps.*Lower B – Hamstring Priority.*6–7 exercises a workout$/,
    );
    readLines();

    expect(showDays(5)).toEqual([
      'browse-splits-split-push-pull-legs-upper-lower-5-day',
      'browse-splits-split-glutes-back-shoulders-5-day',
      'browse-splits-split-chest-back-arms-priority-5-day',
      'browse-splits-split-lower-body-specialization-5-day',
      'browse-splits-split-bodybuilding-specialization-5-day',
    ]);
    readLines();

    expect(showDays(6)).toEqual([
      'browse-splits-split-push-pull-legs-6-day',
      'browse-splits-split-push-pull-legs-ab-6-day',
      'browse-splits-split-arnold-split-6-day',
      'browse-splits-split-arnold-split-ab-6-day',
      'browse-splits-split-push-pull-swap-6-day',
      'browse-splits-split-body-part-specialization-6-day',
    ]);
    expect(screen.getByTestId('browse-splits-split-arnold-split-6-day')).toHaveTextContent(
      /Arnold Split.*Chest, Back & Abs.*Shoulders & Arms.*Legs.*6 exercises a workout · The 3 workouts, twice through each week, then a rest day\./,
    );
    readLines();

    // Every split has its one-liner, and every one is different.
    expect(lines.size).toBe(30);
    // Never who a split is written for (Harbir's call).
    expect(screen.getByTestId('browse-splits')).not.toHaveTextContent(/for (men|women)/i);
    expectNoBareText();
  });

  it("opens on the person's own days a week, or the nearest there are splits for", () => {
    mockDays = 4;
    renderScreen();
    expect(screen.getByTestId('browse-splits-picker-4').props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(screen.getByTestId('browse-splits-days-4')).toBeTruthy();
    expect(screen.queryByTestId('browse-splits-days-2')).toBeNull();
  });

  it('opens on the days a Workout Splits tile asked for, over their own', () => {
    mockDays = 4;
    renderScreen({ days: 5 });
    expect(screen.getByTestId('browse-splits-days-5')).toBeTruthy();
    expect(screen.getByTestId('browse-splits-picker-5').props.accessibilityState).toMatchObject({
      selected: true,
    });
    // And moves on from there.
    expect(showDays(3)).toHaveLength(7);
  });

  it('opens 7 days a week on the 6-day splits', () => {
    mockDays = 7;
    renderScreen();
    expect(screen.getByTestId('browse-splits-days-6')).toBeTruthy();
    expect(screen.getByTestId('browse-splits-count')).toHaveTextContent(
      '6 splits for 6 days a week',
    );
  });

  it("opens a split on its program's page, on that variation", () => {
    renderScreen();
    showDays(6);
    fireEvent.press(screen.getByTestId('browse-splits-split-push-pull-legs-6-day'));
    expect(navigation.navigate).toHaveBeenCalledWith('ProgramDetail', {
      programId: 'push-pull-legs',
      variationId: '6-day',
    });
  });

  it("groups every program's variations by days a week, fewest first, each with its focus", () => {
    mockPrograms = [TEST_PROGRAM, SECOND_PROGRAM];
    renderScreen();

    expect(pickerDays()).toEqual(['3', '4', '6']);
    expect(screen.getByTestId('browse-splits-count')).toHaveTextContent(
      '2 splits for 3 days a week',
    );
    expect(showDays(3)).toEqual([
      'browse-splits-split-test-split-three-balanced',
      'browse-splits-split-test-split-three-strength',
    ]);
    expect(screen.getByTestId('browse-splits-split-test-split-three-strength')).toHaveTextContent(
      /Test Split.*Strength Focus/,
    );
    expect(showDays(4)).toEqual(['browse-splits-split-second-program-four']);
    expect(screen.getByTestId('browse-splits-count')).toHaveTextContent(
      '1 split for 4 days a week',
    );
    expect(screen.getByTestId('browse-splits-split-second-program-four')).toHaveTextContent(
      /1 exercise a workout/,
    );
  });

  it('says programs are on their way with none written', () => {
    mockPrograms = [];
    renderScreen();
    expect(screen.getByTestId('browse-splits-empty')).toHaveTextContent(
      /Workout programs are on their way/,
    );
  });

  it('lists nothing while programs are closed', () => {
    mockProgramsOpen = false;
    renderScreen();
    expect(screen.getByTestId('browse-splits-empty')).toBeTruthy();
    expect(screen.queryByTestId('browse-splits-picker')).toBeNull();
    expect(screen.queryByTestId(/^browse-splits-days-/)).toBeNull();
  });

  it('goes back from its header', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('app-header-back'));
    expect(navigation.goBack).toHaveBeenCalled();
  });
});
