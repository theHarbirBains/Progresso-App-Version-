import { fireEvent, render, screen } from '@testing-library/react-native';
import { expectNoBareText } from '../testUtils/expectNoBareText';
import type { ExerciseRow } from './exerciseQueries';
import { ExerciseInfoSheet, exerciseInfoRows } from './ExerciseInfoSheet';

const mine: ExerciseRow = {
  id: 'ex-mine',
  name: 'Cable Fly',
  muscleGroup: 'chest',
  movementType: 'unilateral',
  loggingStyle: null,
  measurementType: 'weight_reps',
  photoUrl: 'https://example.com/fly.jpg',
  gym: 'Fit4Less Downtown',
  equipment: 'cable',
  grip: 'Neutral',
  attachment: 'Single Handle',
  pulleyPosition: 'mid',
  loadType: 'single_stack',
  setupDetails: 'Seat on 4, handles at chest height',
  secondaryMuscleGroups: ['shoulders'],
  isActive: true,
  createdBy: 'user-1',
};

describe('ExerciseInfoSheet', () => {
  it('lists only what the exercise records -- never an empty line', () => {
    expect(exerciseInfoRows(mine)).toEqual([
      { label: 'Main Muscle', value: 'Chest' },
      { label: 'Also Works', value: 'Shoulders' },
      { label: 'Equipment', value: 'Cable' },
      { label: 'Grip', value: 'Neutral' },
      { label: 'Handle', value: 'Single Handle' },
      { label: 'Cable', value: 'Mid pulley' },
      { label: 'Loading', value: 'Single stack' },
      { label: 'Sides', value: 'Unilateral' },
      { label: 'Logged As', value: 'Weight and reps' },
      { label: 'Gym', value: 'Fit4Less Downtown' },
    ]);
    const bare: ExerciseRow = {
      ...mine,
      gym: null,
      equipment: null,
      grip: '  ',
      attachment: null,
      pulleyPosition: null,
      loadType: null,
      secondaryMuscleGroups: [],
      movementType: 'bilateral',
      measurementType: 'bodyweight',
    };
    expect(exerciseInfoRows(bare).map((r) => r.label)).toEqual([
      'Main Muscle',
      'Sides',
      'Logged As',
    ]);
  });

  it('shows their own exercise with its photo and setup notes, and edits it', () => {
    const onEdit = jest.fn();
    render(<ExerciseInfoSheet exercise={mine} onClose={jest.fn()} onEdit={onEdit} />);
    expect(screen.getByTestId('exercise-info-name')).toHaveTextContent('Cable Fly');
    expect(screen.getByTestId('exercise-info-photo')).toBeTruthy();
    expect(screen.getByTestId('exercise-info-setup')).toHaveTextContent(/Seat on 4/);
    fireEvent.press(screen.getByTestId('exercise-info-edit'));
    expect(onEdit).toHaveBeenCalledWith(mine);
    expectNoBareText();
  });

  it('never offers to edit someone else’s', () => {
    const shared: ExerciseRow = {
      ...mine,
      createdBy: 'coach-1',
      shared: { source: 'trainer', ownerId: 'coach-1', ownerName: 'Coach', inLibrary: false },
    };
    render(<ExerciseInfoSheet exercise={shared} onClose={jest.fn()} onEdit={jest.fn()} />);
    expect(screen.getByText('Your trainer · Coach')).toBeTruthy();
    expect(screen.queryByTestId('exercise-info-edit')).toBeNull();
  });
});
