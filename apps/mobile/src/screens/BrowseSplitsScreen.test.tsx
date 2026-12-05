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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  addListener: jest.fn(() => jest.fn()),
};

function renderScreen() {
  render(<BrowseSplitsScreen navigation={navigation} route={{} as never} />);
}

beforeEach(() => {
  mockProgramsOpen = true;
  mockPrograms = REAL_PROGRAMS;
  navigation.navigate.mockClear();
  navigation.goBack.mockClear();
});

// Simplified (Harbir's call, 2026-12-04): only the complete splits he has written, by days a week.
describe('Browse Splits', () => {
  it('lists only the complete splits Harbir has written, by days a week', () => {
    renderScreen();

    // Nothing else: no filters, library sections or ready-made splits.
    expect(
      screen.getAllByTestId(/^browse-splits-days-\d+$/).map((group) => group.props.testID),
    ).toEqual([
      'browse-splits-days-2',
      'browse-splits-days-3',
      'browse-splits-days-4',
      'browse-splits-days-5',
      'browse-splits-days-6',
    ]);
    expect(screen.queryByTestId('browse-splits-presets')).toBeNull();
    expect(screen.queryByText(/Ready-Made/)).toBeNull();
    expect(screen.queryByText(/Recommended/)).toBeNull();

    const two = within(screen.getByTestId('browse-splits-days-2'));
    expect(two.getByText('2 Days a Week')).toBeTruthy();
    expect(two.getAllByTestId(/^browse-splits-split-/).map((card) => card.props.testID)).toEqual([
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
    const three = within(screen.getByTestId('browse-splits-days-3'));
    expect(three.getByText('3 Days a Week')).toBeTruthy();
    expect(three.getAllByTestId(/^browse-splits-split-/).map((card) => card.props.testID)).toEqual([
      'browse-splits-split-push-pull-legs-3-day',
      'browse-splits-split-arnold-split-3-day',
      'browse-splits-split-full-body-abc-3-day',
      'browse-splits-split-lower-upper-lower-3-day',
      'browse-splits-split-push-pull-swap-3-day',
      'browse-splits-split-glute-priority-3-day',
      'browse-splits-split-glutes-back-shoulders-3-day',
    ]);
    expect(
      within(screen.getByTestId('browse-splits-days-5'))
        .getAllByTestId(/^browse-splits-split-/)
        .map((card) => card.props.testID),
    ).toEqual([
      'browse-splits-split-push-pull-legs-upper-lower-5-day',
      'browse-splits-split-glutes-back-shoulders-5-day',
      'browse-splits-split-chest-back-arms-priority-5-day',
      'browse-splits-split-lower-body-specialization-5-day',
      'browse-splits-split-bodybuilding-specialization-5-day',
    ]);
    expect(
      within(screen.getByTestId('browse-splits-days-6'))
        .getAllByTestId(/^browse-splits-split-/)
        .map((card) => card.props.testID),
    ).toEqual([
      'browse-splits-split-push-pull-legs-6-day',
      'browse-splits-split-push-pull-legs-ab-6-day',
      'browse-splits-split-arnold-split-6-day',
      'browse-splits-split-arnold-split-ab-6-day',
      'browse-splits-split-push-pull-swap-6-day',
      'browse-splits-split-body-part-specialization-6-day',
    ]);
    // Its name, its one-liner, its days, then how long its workouts are.
    expect(screen.getByTestId('browse-splits-split-push-pull-legs-3-day')).toHaveTextContent(
      /^Push \/ Pull \/ Legs.*The gym’s greatest hits, on repeat\..*Push.*Pull.*Legs.*5–6 exercises a workout$/,
    );
    expect(screen.getByTestId('browse-splits-split-arnold-split-6-day')).toHaveTextContent(
      /Arnold Split.*Chest, Back & Abs.*Shoulders & Arms.*Legs.*6 exercises a workout · The 3 workouts, twice through each week, then a rest day\./,
    );
    expect(
      screen.getByTestId('browse-splits-split-upper-lower-chest-quad-priority'),
    ).toHaveTextContent(
      /^Upper \/ Lower.*Chest & Quad Priority.*A shelf of a chest.*Upper A.*Lower A.*Upper B.*Lower B.*6–8 exercises a workout$/,
    );
    expect(
      within(screen.getByTestId('browse-splits-days-4'))
        .getAllByTestId(/^browse-splits-split-/)
        .map((card) => card.props.testID),
    ).toEqual([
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
    expect(screen.getByTestId('browse-splits-split-upper-lower-glute-priority')).toHaveTextContent(
      /Glute Priority.*Peach first, everything else second.*Lower A – Glute Focus.*5–6 exercises a workout$/,
    );
    expect(
      screen.getByTestId('browse-splits-split-upper-lower-chest-arms-priority'),
    ).toHaveTextContent(
      /Chest & Arms Priority.*sleeve-stretching arms.*Upper A – Chest & Triceps.*Lower B – Hamstring Priority.*6–7 exercises a workout$/,
    );
    // Every split has its one-liner, and every one is different.
    const lines = screen
      .getAllByTestId(/^browse-splits-line-/)
      .map((line) => String(line.props.children));
    expect(new Set(lines).size).toBe(30);
    // Never who a split is written for (Harbir's call).
    expect(screen.getByTestId('browse-splits')).not.toHaveTextContent(/for (men|women)/i);
    expectNoBareText();
  });

  it("opens a split on its program's page, on that variation", () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('browse-splits-split-push-pull-legs-6-day'));
    expect(navigation.navigate).toHaveBeenCalledWith('ProgramDetail', {
      programId: 'push-pull-legs',
      variationId: '6-day',
    });
  });

  it("groups every program's variations by days a week, fewest first, each with its focus", () => {
    mockPrograms = [TEST_PROGRAM, SECOND_PROGRAM];
    renderScreen();

    expect(
      screen.getAllByTestId(/^browse-splits-days-\d+$/).map((group) => group.props.testID),
    ).toEqual(['browse-splits-days-3', 'browse-splits-days-4', 'browse-splits-days-6']);
    const three = within(screen.getByTestId('browse-splits-days-3'));
    expect(three.getAllByTestId(/^browse-splits-split-/).map((card) => card.props.testID)).toEqual([
      'browse-splits-split-test-split-three-balanced',
      'browse-splits-split-test-split-three-strength',
    ]);
    expect(screen.getByTestId('browse-splits-split-test-split-three-strength')).toHaveTextContent(
      /Test Split.*Strength Focus/,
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
    expect(screen.queryByTestId('browse-splits-days-3')).toBeNull();
  });

  it('goes back from its header', () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('app-header-back'));
    expect(navigation.goBack).toHaveBeenCalled();
  });
});
