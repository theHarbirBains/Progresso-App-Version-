import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';
import { Card } from '../design/Card';
import { colors, typeScale } from '../design/theme';
import { arePropsEqual, ExerciseCard } from './ExerciseCard';
import { removeWaitingSets, UNDO_MS } from './setRemovals';
import type { DragHoldTarget } from './useDragReorder';

/** Opens the exercise's menu, where reorder, its own range and remove are. */
function openMenu() {
  fireEvent.press(screen.getByTestId('exercise-card-menu'));
}

const baseProps = {
  exerciseName: 'Barbell Bench Press',
  muscleGroup: 'chest' as const,
  movementType: 'bilateral' as const,
  sets: [{ id: 's1', setIndex: 1, weight: '', reps: '', completed: false, canComplete: false }],
  unilateralSets: [],
  onChangeWeight: jest.fn(),
  onChangeReps: jest.fn(),
  onToggleComplete: jest.fn(),
  onAddSet: jest.fn(),
  onRemoveExercise: jest.fn(),
  accentColor: '#2F80FF',
  onAccentColor: '#06201C',
  testID: 'exercise-card',
};

const oneUnilateralSet = [
  {
    setIndex: 1,
    left: { id: 'l1', weight: '42.5', reps: '10', completed: false, canComplete: true },
    right: { id: 'r1', weight: '40', reps: '10', completed: false, canComplete: true },
  },
];

/** Last time's sets as logged: weight (kg) and reps, in order. */
function lastTimeOf(
  sets: {
    weightKg: number | null;
    reps: number | null;
    side?: 'left' | 'right';
    durationSeconds?: number;
  }[],
) {
  return {
    performedAt: '2026-09-01T10:00:00Z',
    sets: sets.map((set, i) => ({
      id: `p${i + 1}`,
      setIndex: set.side ? Math.floor(i / 2) + 1 : i + 1,
      weightKg: set.weightKg,
      reps: set.reps,
      durationSeconds: set.durationSeconds ?? null,
      side: set.side ?? null,
      completedAt: '2026-09-01T10:05:00Z',
    })),
  } as never;
}

describe('ExerciseCard', () => {
  it('shows the exercise name and the muscle group from real exercise data (not hardcoded)', () => {
    render(<ExerciseCard {...baseProps} muscleGroup="shoulders" />);

    expect(screen.getByText('Barbell Bench Press')).toBeTruthy();
    expect(screen.getByText('Shoulders')).toBeTruthy();
  });

  it('names its gym and handle after the muscle, as the library does', () => {
    render(<ExerciseCard {...baseProps} gym="Fit4Less Downtown" attachment="Wide grip bar" />);

    expect(screen.getByTestId('exercise-card-muscle-group')).toHaveTextContent(
      'Chest · Fit4Less Downtown · Wide grip bar',
    );
  });

  it("shows the exercise's initial when it has no photo, with nothing to open", () => {
    render(<ExerciseCard {...baseProps} />);

    expect(screen.getByTestId('exercise-card-photo')).toHaveTextContent('B');
    expect(screen.queryByTestId('exercise-card-photo-zoom')).toBeNull();
  });

  it('shows its photo when it has one, opening full size on a tap', () => {
    render(<ExerciseCard {...baseProps} photoUrl="https://example.com/bench.jpg" />);

    expect(screen.queryByTestId('exercise-card-photo-lightbox')).toBeNull();
    fireEvent.press(screen.getByTestId('exercise-card-photo-zoom'));
    expect(screen.getByTestId('exercise-card-photo-lightbox')).toBeTruthy();
  });

  it('renders exactly one set row for a newly added exercise', () => {
    render(<ExerciseCard {...baseProps} />);

    expect(screen.getByTestId('exercise-card-set-s1')).toBeTruthy();
  });

  it('calls onAddSet when Add Set is pressed', () => {
    const onAddSet = jest.fn();
    render(<ExerciseCard {...baseProps} onAddSet={onAddSet} />);

    fireEvent.press(screen.getByTestId('exercise-card-add-set'));

    expect(onAddSet).toHaveBeenCalled();
  });

  it('calls onRemoveExercise when the remove control is pressed', () => {
    const onRemoveExercise = jest.fn();
    render(<ExerciseCard {...baseProps} onRemoveExercise={onRemoveExercise} />);

    expect(screen.queryByTestId('exercise-card-remove')).toBeNull();
    openMenu();
    fireEvent.press(screen.getByTestId('exercise-card-remove'));

    expect(onRemoveExercise).toHaveBeenCalled();
    // The menu closes once an action is taken.
    expect(screen.queryByTestId('exercise-card-actions')).toBeNull();
  });

  it('offers no remove control on a set row when onRemoveSet is omitted', () => {
    render(<ExerciseCard {...baseProps} />);

    expect(screen.queryByTestId('exercise-card-set-s1-remove')).toBeNull();
  });

  describe('a set swiped away (or removed with VoiceOver)', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    /** VoiceOver's Remove on a row's lights -- what a swipe does too (SwipeToRemove.test.tsx). */
    function removeRow(rowTestID: string) {
      fireEvent(screen.getByTestId(`${rowTestID}-lights`), 'accessibilityAction', {
        nativeEvent: { actionName: 'remove' },
      });
    }

    const threeSets = [
      { id: 's1', setIndex: 1, weight: '100', reps: '8', completed: true, canComplete: true },
      { id: 's2', setIndex: 2, weight: '80', reps: '6', completed: true, canComplete: true },
      {
        id: 's3',
        setIndex: 3,
        weight: '60',
        reps: '6',
        completed: true,
        canComplete: true,
        isDrop: true,
      },
    ];

    it('waits with Undo where it was, then removes it by its id -- nothing asked first', async () => {
      const onRemoveSet = jest.fn().mockResolvedValue(['s1']);
      render(<ExerciseCard {...baseProps} onRemoveSet={onRemoveSet} />);
      // No remove button: a live set swipes away.
      expect(screen.queryByTestId('exercise-card-set-s1-remove')).toBeNull();

      removeRow('exercise-card-set-s1');
      expect(screen.queryByTestId('exercise-card-set-s1')).toBeNull();
      expect(screen.getByTestId('exercise-card-removed')).toHaveTextContent(/Set 1 removed/);
      expect(onRemoveSet).not.toHaveBeenCalled();

      await act(async () => {
        jest.advanceTimersByTime(UNDO_MS);
      });
      expect(onRemoveSet).toHaveBeenCalledWith('s1');
      expect(screen.queryByTestId('exercise-card-removed')).toBeNull();
    });

    it('comes back on Undo, and is never removed', async () => {
      const onRemoveSet = jest.fn().mockResolvedValue(['s1']);
      render(<ExerciseCard {...baseProps} onRemoveSet={onRemoveSet} />);

      removeRow('exercise-card-set-s1');
      fireEvent.press(screen.getByTestId('exercise-card-removed-undo'));
      expect(screen.getByTestId('exercise-card-set-s1')).toBeTruthy();

      await act(async () => {
        jest.advanceTimersByTime(UNDO_MS * 4);
      });
      expect(onRemoveSet).not.toHaveBeenCalled();
    });

    it('takes the drops under a working set with it, and says so', () => {
      render(<ExerciseCard {...baseProps} sets={threeSets} onRemoveSet={jest.fn()} />);

      removeRow('exercise-card-set-s2');
      expect(screen.getByTestId('exercise-card-removed')).toHaveTextContent(
        /Set 2 and its drop sets removed/,
      );
      expect(screen.queryByTestId('exercise-card-set-s3')).toBeNull();
      expect(screen.getByTestId('exercise-card-set-s1')).toBeTruthy();
    });

    it('goes at once when Finish comes first -- one waiting is never saved with the workout', async () => {
      const onRemoveSet = jest.fn().mockResolvedValue(['s1']);
      render(<ExerciseCard {...baseProps} onRemoveSet={onRemoveSet} />);

      removeRow('exercise-card-set-s1');
      let removed: string[] = [];
      await act(async () => {
        removed = await removeWaitingSets();
      });
      expect(onRemoveSet).toHaveBeenCalledWith('s1');
      expect(removed).toEqual(['s1']);

      // Its time running out later removes nothing twice.
      await act(async () => {
        jest.advanceTimersByTime(UNDO_MS);
      });
      expect(onRemoveSet).toHaveBeenCalledTimes(1);
    });

    it("removes a unilateral set's two sides by the left side's id", async () => {
      const onRemoveSet = jest.fn().mockResolvedValue(['l1', 'r1']);
      render(
        <ExerciseCard
          {...baseProps}
          movementType="unilateral"
          unilateralSets={oneUnilateralSet}
          onRemoveSet={onRemoveSet}
        />,
      );

      removeRow('exercise-card-set-1');
      await act(async () => {
        jest.advanceTimersByTime(UNDO_MS);
      });
      expect(onRemoveSet).toHaveBeenCalledWith('l1');
    });
  });

  it('does not render reorder controls when onMoveUp/onMoveDown are omitted', () => {
    render(<ExerciseCard {...baseProps} />);
    openMenu();

    expect(screen.queryByTestId('exercise-card-move-up')).toBeNull();
    expect(screen.queryByTestId('exercise-card-move-down')).toBeNull();
  });

  it('calls onMoveUp/onMoveDown when reorder controls are pressed', () => {
    const onMoveUp = jest.fn();
    const onMoveDown = jest.fn();
    render(<ExerciseCard {...baseProps} onMoveUp={onMoveUp} onMoveDown={onMoveDown} />);

    openMenu();
    fireEvent.press(screen.getByTestId('exercise-card-move-up'));
    openMenu();
    fireEvent.press(screen.getByTestId('exercise-card-move-down'));

    expect(onMoveUp).toHaveBeenCalled();
    expect(onMoveDown).toHaveBeenCalled();
  });

  it('does not render RIR, RPE, or estimated calories anywhere', () => {
    render(<ExerciseCard {...baseProps} />);

    expect(screen.queryByText(/RIR/i)).toBeNull();
    expect(screen.queryByText(/RPE/i)).toBeNull();
    expect(screen.queryByText(/calor/i)).toBeNull();
  });

  it('shows no Last Time when there is no prior session', () => {
    render(<ExerciseCard {...baseProps} />);

    expect(screen.queryByTestId('exercise-card-previous-session')).toBeNull();
  });

  it("shows last time's sets inside today's -- the k-th beside the k-th, warm-ups and drops none -- and copies one in on a tap", () => {
    const onChangeWeight = jest.fn();
    const onChangeReps = jest.fn();
    render(
      <ExerciseCard
        {...baseProps}
        weightUnit="kg"
        onChangeWeight={onChangeWeight}
        onChangeReps={onChangeReps}
        sets={[
          {
            id: 'w',
            setIndex: 1,
            weight: '',
            reps: '',
            completed: false,
            canComplete: false,
            isWarmup: true,
          },
          { id: 's1', setIndex: 2, weight: '', reps: '', completed: false, canComplete: false },
          { id: 's2', setIndex: 3, weight: '', reps: '', completed: false, canComplete: false },
        ]}
        lastTime={lastTimeOf([
          { weightKg: 100, reps: 5 },
          { weightKg: 97.5, reps: 5 },
          { weightKg: 95, reps: 6 },
        ])}
      />,
    );

    expect(screen.getByTestId('exercise-card-previous-session')).toHaveTextContent(
      /^Last time · Sep 1, 2026$/,
    );
    expect(screen.getByText('Last')).toBeTruthy();
    // The warm-up has none; the working sets are beside last time's first and second.
    expect(screen.queryByTestId('exercise-card-set-w-last')).toBeNull();
    expect(screen.getByTestId('exercise-card-set-s1-last')).toHaveTextContent('100×5');
    expect(screen.getByTestId('exercise-card-set-s2-last')).toHaveTextContent('97.5×5');
    // No carousel any more.
    expect(screen.queryByTestId('exercise-card-previous-dot-0')).toBeNull();

    fireEvent.press(screen.getByTestId('exercise-card-set-s2-last'));
    expect(onChangeWeight).toHaveBeenCalledWith('s2', '97.5');
    expect(onChangeReps).toHaveBeenCalledWith('s2', '5');
  });

  it("shows a unilateral exercise's last time on each side", () => {
    render(
      <ExerciseCard
        {...baseProps}
        weightUnit="kg"
        movementType="unilateral"
        sets={[]}
        unilateralSets={oneUnilateralSet}
        lastTime={lastTimeOf([
          { weightKg: 20, reps: 10, side: 'left' },
          { weightKg: 19, reps: 9, side: 'right' },
        ])}
      />,
    );

    expect(screen.getByTestId('exercise-card-set-1-left-last')).toHaveTextContent('20×10');
    expect(screen.getByTestId('exercise-card-set-1-right-last')).toHaveTextContent('19×9');
  });

  it('calls onViewHistory when View History is pressed', () => {
    const onViewHistory = jest.fn();
    render(
      <ExerciseCard
        {...baseProps}
        lastTime={lastTimeOf([{ weightKg: 100, reps: 5 }])}
        onViewHistory={onViewHistory}
      />,
    );

    fireEvent.press(screen.getByTestId('exercise-card-view-history'));

    expect(onViewHistory).toHaveBeenCalled();
  });

  it('renders multiple sets in order when there are several', () => {
    render(
      <ExerciseCard
        {...baseProps}
        sets={[
          { id: 's1', setIndex: 1, weight: '100', reps: '8', completed: true, canComplete: true },
          { id: 's2', setIndex: 2, weight: '', reps: '', completed: false, canComplete: false },
        ]}
      />,
    );

    expect(screen.getByTestId('exercise-card-set-s1')).toBeTruthy();
    expect(screen.getByTestId('exercise-card-set-s2')).toBeTruthy();
  });
});

describe('ExerciseCard (unilateral exercise)', () => {
  it('renders Left/Right rows per logical set instead of a single weight/reps row', () => {
    render(
      <ExerciseCard
        {...baseProps}
        exerciseName="Bulgarian Split Squat"
        muscleGroup="quadriceps"
        movementType="unilateral"
        sets={[]}
        unilateralSets={oneUnilateralSet}
      />,
    );

    const row = screen.getByTestId('exercise-card-set-1');
    expect(row).toBeTruthy();
    expect(screen.getByTestId('exercise-card-set-1-left-weight').props.value).toBe('42.5');
    expect(screen.getByTestId('exercise-card-set-1-right-weight').props.value).toBe('40');
  });

  it('makes it explicit that weight is per side', () => {
    render(
      <ExerciseCard
        {...baseProps}
        movementType="unilateral"
        sets={[]}
        unilateralSets={oneUnilateralSet}
      />,
    );

    expect(screen.getByTestId('exercise-card-per-side-note')).toHaveTextContent(
      'Weight is per side',
    );
  });

  it('does not show the per-side note for a bilateral exercise', () => {
    render(<ExerciseCard {...baseProps} />);

    expect(screen.queryByTestId('exercise-card-per-side-note')).toBeNull();
  });

  it('reports the completed set by its id, so the screen can route it to the unilateral path', () => {
    const onToggleComplete = jest.fn();
    render(
      <ExerciseCard
        {...baseProps}
        movementType="unilateral"
        sets={[]}
        unilateralSets={oneUnilateralSet}
        onToggleComplete={onToggleComplete}
      />,
    );

    fireEvent.press(screen.getByTestId('exercise-card-set-1-complete'));

    expect(onToggleComplete).toHaveBeenCalledWith('l1');
  });

  it('requires BOTH sides to be valid before the set can be completed', () => {
    render(
      <ExerciseCard
        {...baseProps}
        movementType="unilateral"
        sets={[]}
        unilateralSets={[
          {
            setIndex: 1,
            left: { id: 'l1', weight: '42.5', reps: '10', completed: false, canComplete: true },
            right: { id: 'r1', weight: '', reps: '', completed: false, canComplete: false },
          },
        ]}
      />,
    );

    expect(
      screen.getByTestId('exercise-card-set-1-complete').props.accessibilityState.disabled,
    ).toBe(true);
  });

  it("routes weight and reps changes by the side's own set id", () => {
    const onChangeWeight = jest.fn();
    const onChangeReps = jest.fn();
    render(
      <ExerciseCard
        {...baseProps}
        movementType="unilateral"
        sets={[]}
        unilateralSets={oneUnilateralSet}
        onChangeWeight={onChangeWeight}
        onChangeReps={onChangeReps}
      />,
    );

    fireEvent.changeText(screen.getByTestId('exercise-card-set-1-left-weight'), '45');
    fireEvent.changeText(screen.getByTestId('exercise-card-set-1-right-reps'), '8');

    expect(onChangeWeight).toHaveBeenCalledWith('l1', '45');
    expect(onChangeReps).toHaveBeenCalledWith('r1', '8');
  });
});

describe('ExerciseCard -- a widget, with its records, last time and today', () => {
  const previousSession = {
    dateDisplay: 'Sep 1, 2026',
    topSetDisplay: '225 lb × 5',
    topSetNumber: 1,
    sets: [
      { setNumber: 1, weightDisplay: '225', unit: 'lb' as const, reps: 5, side: null },
      {
        setNumber: 2,
        weightDisplay: '42.5',
        unit: 'lb' as const,
        reps: 10,
        side: 'right' as const,
      },
    ],
  };

  it('is a section on a hairline -- never a card -- with the muscle group as plain text, not a badge', () => {
    render(<ExerciseCard {...baseProps} />);

    expect(screen.UNSAFE_queryAllByType(Card)).toHaveLength(0);
    expect(StyleSheet.flatten(screen.getByTestId('exercise-card').props.style)).toMatchObject({
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.hairlineStrong,
    });
    const muscle = screen.getByTestId('exercise-card-muscle-group');
    expect(StyleSheet.flatten(muscle.props.style).backgroundColor).toBeUndefined();
  });

  it('opens and closes its menu from a named 44pt "more" glyph, each action named for assistive tech', () => {
    render(
      <ExerciseCard
        {...baseProps}
        onMoveUp={jest.fn()}
        onMoveDown={jest.fn()}
        onEditProgression={jest.fn()}
      />,
    );

    const more = screen.getByTestId('exercise-card-menu');
    expect(more.props.accessibilityLabel).toBe('Barbell Bench Press options');
    expect(more.props.accessibilityState).toEqual({ expanded: false });
    expect(StyleSheet.flatten(more.props.style).height).toBeGreaterThanOrEqual(44);

    openMenu();
    expect(screen.getByTestId('exercise-card-menu').props.accessibilityState).toEqual({
      expanded: true,
    });
    for (const [id, label] of [
      ['exercise-card-move-up', 'Move exercise up'],
      ['exercise-card-move-down', 'Move exercise down'],
      ['exercise-card-range', 'Change the rep range for Barbell Bench Press'],
      ['exercise-card-remove', 'Remove exercise'],
    ] as const) {
      const control = screen.getByTestId(id);
      expect(control.props.accessibilityLabel).toBe(label);
      expect(StyleSheet.flatten(control.props.style).minHeight).toBeGreaterThanOrEqual(44);
    }

    openMenu();
    expect(screen.queryByTestId('exercise-card-actions')).toBeNull();
  });

  it('opens its own rep range from the menu', () => {
    const onEditProgression = jest.fn();
    render(<ExerciseCard {...baseProps} onEditProgression={onEditProgression} />);

    openMenu();
    fireEvent.press(screen.getByTestId('exercise-card-range'));

    expect(onEditProgression).toHaveBeenCalled();
  });

  it('names a range only when the exercise has one of its own', () => {
    const { rerender } = render(<ExerciseCard {...baseProps} />);
    expect(screen.queryByTestId('exercise-card-own-range')).toBeNull();

    rerender(<ExerciseCard {...baseProps} ownRangeText="Own range 3–5" />);
    expect(screen.getByTestId('exercise-card-own-range')).toHaveTextContent('Own range 3–5');
  });

  it("reads last time's set aloud with the set it's beside, and what a tap does", () => {
    render(
      <ExerciseCard
        {...baseProps}
        weightUnit="kg"
        lastTime={lastTimeOf([{ weightKg: 100, reps: 5 }])}
      />,
    );

    const last = screen.getByTestId('exercise-card-set-s1-last');
    expect(last.props.accessibilityLabel).toBe('Set 1, last time 100×5');
    expect(last.props.accessibilityHint).toBe('Copies it into this set');
  });

  it("shows last time's set faint, in mono, as on an attempt card", () => {
    render(
      <ExerciseCard
        {...baseProps}
        weightUnit="kg"
        lastTime={lastTimeOf([{ weightKg: 100, reps: 5 }])}
      />,
    );

    const value = within(screen.getByTestId('exercise-card-set-s1-last')).getByText('100×5');
    expect(StyleSheet.flatten(value.props.style)).toMatchObject({
      fontFamily: typeScale.figureS.fontFamily,
      color: colors.textMuted,
    });
  });

  it("has no Today heading -- the sets' own columns head them", () => {
    render(<ExerciseCard {...baseProps} lastTime={lastTimeOf([{ weightKg: 100, reps: 5 }])} />);

    expect(screen.queryByText('Today')).toBeNull();
    expect(screen.getByText('Set')).toBeTruthy();
  });

  it('gives Add Set a full-width 44pt secondary button', () => {
    render(<ExerciseCard {...baseProps} />);

    const add = screen.getByTestId('exercise-card-add-set');
    expect(add).toHaveTextContent('+ Add Set');
    expect(add.props.accessibilityLabel).toBe('Add Set');
    expect(StyleSheet.flatten(add.props.style).minHeight).toBeGreaterThanOrEqual(44);
  });

  it('labels each unilateral side L and R', () => {
    render(
      <ExerciseCard
        {...baseProps}
        movementType="unilateral"
        sets={[]}
        unilateralSets={oneUnilateralSet}
      />,
    );

    const set = within(screen.getByTestId('exercise-card-set-1'));
    expect(set.getByText('L')).toBeTruthy();
    expect(set.getByText('R')).toBeTruthy();
    expect(screen.getByTestId('exercise-card-set-1-left-weight').props.accessibilityLabel).toBe(
      'Set 1 left weight',
    );
  });
});

// Regression coverage for the reported bug: ActiveWorkoutScreen rebuilds
// every exercise's sets/unilateralSets/previousSession as fresh array/object
// literals on every render (they're derived from one flat setInputs map
// covering the whole workout), so typing into ONE exercise's set used to
// re-render every OTHER exercise's card too -- on the screen most core to
// the app's live-tracking use case. ExerciseCard is now memoized with a
// custom comparator (arePropsEqual, exported for exactly this) that checks
// those props by value instead of reference. Tested directly against the
// comparator rather than via a Profiler render-count harness -- a timing
// measurement is inherently noisy under parallel test-suite load (observed
// flaking here), where a deterministic equality check on the actual
// mechanism is not.
describe('ExerciseCard.arePropsEqual', () => {
  it('treats new-but-equal sets/unilateralSets/previousSession arrays as equal', () => {
    const previousSession = {
      dateDisplay: 'Jan 1, 2026',
      sets: [{ setNumber: 1, weightDisplay: '100', unit: 'kg' as const, reps: 5, side: null }],
    };
    const prev = { ...baseProps, previousSession, unilateralSets: oneUnilateralSet };
    const next = {
      ...baseProps,
      sets: [...baseProps.sets],
      unilateralSets: oneUnilateralSet.map((s) => ({ ...s })),
      previousSession: { ...previousSession, sets: [...previousSession.sets] },
    };

    expect(arePropsEqual(prev, next)).toBe(true);
  });

  it('detects a real change in one set among several', () => {
    const prev = { ...baseProps, sets: [...baseProps.sets, { ...baseProps.sets[0], id: 's2' }] };
    const next = {
      ...prev,
      sets: [{ ...prev.sets[0], weight: '100' }, prev.sets[1]],
    };

    expect(arePropsEqual(prev, next)).toBe(false);
  });

  it('detects a real change in a unilateral side', () => {
    const prev = { ...baseProps, unilateralSets: oneUnilateralSet };
    const next = {
      ...baseProps,
      unilateralSets: [
        { ...oneUnilateralSet[0], left: { ...oneUnilateralSet[0].left, weight: '50' } },
      ],
    };

    expect(arePropsEqual(prev, next)).toBe(false);
  });

  // Every set-mutation callback is deliberately ignored by the comparator
  // (see its own comment) -- a fresh closure reference every render must
  // never by itself force a re-render, or the whole fix is defeated.
  it('ignores identity changes in the set-mutation callbacks', () => {
    const prev = { ...baseProps };
    const next = {
      ...baseProps,
      onChangeWeight: jest.fn(),
      onChangeReps: jest.fn(),
      onToggleComplete: jest.fn(),
      onAddSet: jest.fn(),
      onRemoveExercise: jest.fn(),
    };

    expect(arePropsEqual(prev, next)).toBe(true);
  });

  // The one exception: onMoveUp/onMoveDown are position-based, so a stale
  // reference after a reorder would move the wrong exercise -- these ARE
  // compared by identity, which only works because ActiveWorkoutScreen
  // caches one stable handler per index/direction (see that file).
  it('treats a changed onMoveUp/onMoveDown reference as a real change', () => {
    const onMoveUp = () => {};
    const prev = { ...baseProps, onMoveUp };
    const next = { ...baseProps, onMoveUp: () => {} };

    expect(arePropsEqual(prev, next)).toBe(false);
    expect(arePropsEqual(prev, { ...baseProps, onMoveUp })).toBe(true);
  });
});

describe('ExerciseCard by what the exercise measures', () => {
  it('heads a timed exercise with one Time column, and its last session with times', () => {
    render(
      <ExerciseCard
        {...baseProps}
        exerciseName="Plank"
        measurementType="timed"
        sets={[
          {
            id: 's1',
            setIndex: 1,
            weight: '',
            reps: '',
            duration: '',
            completed: false,
            canComplete: false,
          },
        ]}
        lastTime={lastTimeOf([{ weightKg: null, reps: null, durationSeconds: 75 }])}
      />,
    );

    expect(screen.getAllByText('Time').length).toBeGreaterThan(0);
    expect(screen.queryByText('Weight')).toBeNull();
    expect(screen.getByTestId('exercise-card-set-s1-last')).toHaveTextContent('1:15');
    expect(screen.getByLabelText('Set 1, last time 1:15')).toBeTruthy();
  });

  it("shows a bodyweight exercise's last session as reps", () => {
    render(
      <ExerciseCard
        {...baseProps}
        exerciseName="Push-Up"
        measurementType="bodyweight"
        lastTime={lastTimeOf([{ weightKg: null, reps: 20 }])}
      />,
    );

    expect(screen.getByTestId('exercise-card-set-s1-last')).toHaveTextContent('20 reps');
    expect(screen.queryByText('Weight')).toBeNull();
  });

  it('says reps are per side for a unilateral bodyweight exercise', () => {
    render(
      <ExerciseCard
        {...baseProps}
        movementType="unilateral"
        measurementType="bodyweight"
        sets={[]}
        unilateralSets={oneUnilateralSet}
      />,
    );

    expect(screen.getByText('Reps are per side')).toBeTruthy();
  });
});

describe('ExerciseCard progression', () => {
  const lastSession = {
    dateDisplay: 'Oct 1, 2026',
    topSetDisplay: '50 lb × 12',
    topSetNumber: 1,
    sets: [
      { setNumber: 1, weightDisplay: '50', unit: 'lb' as const, reps: 12, side: null },
      { setNumber: 2, weightDisplay: '45', unit: 'lb' as const, reps: 10, side: null },
    ],
  };
  const flags = { 1: 'Hit 12! Go up to 55 lb today.' };

  it('shows the all-time best with its date', () => {
    render(
      <ExerciseCard
        {...baseProps}
        previousSession={lastSession}
        allTimeBest={{
          measurementType: 'weight_reps',
          weightKg: 60 * 0.45359237,
          reps: 9,
          durationSeconds: null,
          achievedAt: '2026-09-02T12:00:00.000Z',
        }}
      />,
    );

    // The rep range isn't named: the best is within it by default.
    expect(screen.getByTestId('exercise-card-best')).toHaveTextContent(
      /^All-time best60 lb × 9Sep 2, 2026$/,
    );
  });

  it('says to go up, once, when a set of last time reached the top', () => {
    render(<ExerciseCard {...baseProps} previousSession={lastSession} lastTimeFlags={flags} />);

    const cue = screen.getByTestId('exercise-card-progression-cue');
    expect(cue).toHaveTextContent(/Hit 12! Go up to 55 lb today\./);
    expect(cue.props.accessibilityLabel).toBe('Hit 12! Go up to 55 lb today.');
    expect(screen.queryByTestId('exercise-card-cue')).toBeNull();
  });

  it("says when today's top set reaches the top of the range", () => {
    render(
      <ExerciseCard
        {...baseProps}
        sessionCue="Top of your range. Increase the weight next time."
      />,
    );

    expect(screen.getByTestId('exercise-card-session-cue')).toHaveTextContent(
      /Top of your range\. Increase the weight next time\./,
    );
  });

  it("says Today, in the accent, once one of today's sets is the best", () => {
    render(
      <ExerciseCard
        {...baseProps}
        allTimeBest={{
          measurementType: 'bodyweight',
          weightKg: null,
          reps: 21,
          durationSeconds: null,
          achievedAt: null,
        }}
      />,
    );

    const best = screen.getByTestId('exercise-card-best');
    expect(best).toHaveTextContent(/21 reps.*Today/);
    expect(StyleSheet.flatten(within(best).getByText('21 reps').props.style).color).toBe(
      baseProps.accentColor,
    );
  });

  it('shows none of it when there is nothing to say', () => {
    render(<ExerciseCard {...baseProps} previousSession={lastSession} />);

    expect(screen.queryByTestId('exercise-card-best')).toBeNull();
    expect(screen.queryByTestId('exercise-card-previous-set-1-flag')).toBeNull();
    expect(screen.queryByTestId('exercise-card-session-cue')).toBeNull();
  });

  it("re-renders when last time's messages, the all-time best or the session cue change, and not otherwise", () => {
    const props = { ...baseProps, previousSession: lastSession, lastTimeFlags: flags };
    expect(arePropsEqual(props, { ...props, lastTimeFlags: { ...flags } })).toBe(true);
    expect(
      arePropsEqual(props, { ...props, lastTimeFlags: { 1: 'Hit 12! Go up to 60 lb today.' } }),
    ).toBe(false);
    expect(arePropsEqual(props, { ...props, lastTimeFlags: {} })).toBe(false);
    const best = {
      measurementType: 'weight_reps' as const,
      weightKg: 27,
      reps: 9,
      durationSeconds: null,
      achievedAt: '2026-09-02T12:00:00.000Z',
    };
    expect(
      arePropsEqual({ ...props, allTimeBest: best }, { ...props, allTimeBest: { ...best } }),
    ).toBe(true);
    expect(arePropsEqual(props, { ...props, allTimeBest: best })).toBe(false);
    expect(arePropsEqual(props, { ...props, ownRangeText: 'Own range 3–5' })).toBe(false);
    expect(arePropsEqual(props, { ...props, sessionCue: 'Top of your range.' })).toBe(false);
  });
});

describe('ExerciseCard -- drag to reorder', () => {
  // The card's hold (useDragReorder): what its name and grip pick it up by.
  const hold = {
    key: 'we1',
    controls: {
      pickUp: jest.fn(),
      move: jest.fn(),
      drop: jest.fn(),
      cancel: jest.fn(),
      setLayout: jest.fn(),
    },
    offset: { value: 0 },
    center: { value: -1 },
  } as unknown as DragHoldTarget;
  const handle = (compact: boolean, dragged = false) => ({
    hold,
    compact,
    dragged,
    accessibilityActions: [{ name: 'moveDown', label: 'Move down' }],
    onAccessibilityAction: jest.fn(),
  });

  it('has a grip VoiceOver can move it with, beside its menu', () => {
    render(<ExerciseCard {...baseProps} reorder={handle(false)} />);

    const grip = screen.getByTestId('exercise-card-grip');
    expect(grip.props.accessibilityLabel).toBe('Move Barbell Bench Press');
    expect(grip.props.accessibilityActions).toEqual([{ name: 'moveDown', label: 'Move down' }]);
    expect(screen.getByTestId('exercise-card-menu')).toBeTruthy();
    expect(screen.getByTestId('exercise-card-set-s1-weight')).toBeTruthy();
  });

  it('shrinks to its row while one is dragged: its name, how many sets, and its grip', () => {
    render(<ExerciseCard {...baseProps} reorder={handle(true, true)} />);

    expect(screen.getByTestId('exercise-card-muscle-group')).toHaveTextContent(/Chest · 1 set$/);
    expect(screen.getByTestId('exercise-card-grip')).toBeTruthy();
    expect(screen.queryByTestId('exercise-card-menu')).toBeNull();
    expect(screen.queryByTestId('exercise-card-set-s1-weight')).toBeNull();
    expect(screen.queryByTestId('exercise-card-add-set')).toBeNull();
  });

  it('picks the card up when its name or its grip is held', () => {
    render(<ExerciseCard {...baseProps} reorder={handle(false)} />);

    for (const part of ['title', 'grip']) {
      const held = createGestureController(`exercise-card-${part}-hold`);
      held.begin({ absoluteY: 300 });
      held.activate({ absoluteY: 300 });
      held.end({ absoluteY: 300 });
    }
    return act(async () => {}).then(() => {
      expect(hold.controls.pickUp).toHaveBeenCalledTimes(2);
      expect(hold.controls.pickUp).toHaveBeenCalledWith('we1');
      expect(hold.controls.drop).toHaveBeenCalledTimes(2);
    });
  });

  it('has no grip where the order is not changed by hand', () => {
    render(<ExerciseCard {...baseProps} />);
    expect(screen.queryByTestId('exercise-card-grip')).toBeNull();
  });

  it('re-renders when it shrinks, is picked up, or its moves change -- and not otherwise', () => {
    const resting = handle(false);
    expect(
      arePropsEqual({ ...baseProps, reorder: resting }, { ...baseProps, reorder: { ...resting } }),
    ).toBe(true);
    expect(
      arePropsEqual(
        { ...baseProps, reorder: resting },
        { ...baseProps, reorder: { ...resting, compact: true } },
      ),
    ).toBe(false);
    expect(
      arePropsEqual(
        { ...baseProps, reorder: resting },
        { ...baseProps, reorder: { ...resting, dragged: true } },
      ),
    ).toBe(false);
    expect(
      arePropsEqual(
        { ...baseProps, reorder: resting },
        { ...baseProps, reorder: { ...resting, accessibilityActions: [] } },
      ),
    ).toBe(false);
    expect(arePropsEqual({ ...baseProps }, { ...baseProps, reorder: resting })).toBe(false);
  });
});
