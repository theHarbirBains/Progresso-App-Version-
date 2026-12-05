import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Image } from 'expo-image';
import {
  forgetBuiltinExtras,
  setBuiltinSources,
  type BuiltinExtras,
  type ExerciseGuide,
} from './builtinExtras';
import { ExerciseDetailsCard } from './ExerciseDetailsCard';
import { ExerciseGuideSheet } from './ExerciseGuideSheet';
import { ExercisePhoto } from './ExercisePhoto';
import { HowToPill } from './HowToPill';
import { illustrationFor } from './illustrations/exerciseArt';
import { BUILTIN_GUIDES } from './illustrations/builtinGuides.generated';
import { ExerciseThumbnail } from './illustrations/ExerciseIllustration';
import { GUIDE_CARDS } from './illustrations/guideCards.generated';
import { EXERCISE_RENDERS, RENDER_ANCHORS } from './illustrations/renders.generated';
import { removeOwnPhoto, saveOwnPhoto, setOwnPhotoSource, type OwnPhotoSource } from './ownPhotos';

jest.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn() } }));

const benchGuide: ExerciseGuide = {
  name: 'Dumbbell Bench Press',
  muscleGroup: 'chest',
  equipment: 'dumbbell',
  movementType: 'bilateral',
  measurementType: 'weight_reps',
  slug: 'db-bench-press',
  secondaryMuscleGroups: ['shoulders', 'triceps'],
  movementPattern: 'horizontal_push',
  summary: 'A flat-bench press that lets each arm move freely.',
  setupSteps: ['Lie back with the dumbbells at your chest.'],
  executionSteps: ['Press them up.', 'Lower them slowly.'],
  commonMistakes: ['Flaring the elbows.'],
  illustrationUrl: null,
};

const extras = new Map<string, BuiltinExtras>([
  [
    'bench-id',
    {
      slug: 'db-bench-press',
      secondaryMuscleGroups: ['shoulders', 'triceps'],
      searchAliases: [],
      movementPattern: 'horizontal_push',
      illustrationUrl: null,
    },
  ],
]);

let guideReads = 0;
beforeEach(() => {
  forgetBuiltinExtras();
  guideReads = 0;
  setBuiltinSources({
    extras: async () => extras,
    guide: async (id) => {
      guideReads += 1;
      return id === 'bench-id' ? benchGuide : null;
    },
  });
});

afterAll(() => setBuiltinSources(null));

describe('HowToPill', () => {
  it("offers a built-in's guide under its name, and nothing for a person's own exercise", async () => {
    render(
      <>
        <HowToPill
          testID="pill"
          exerciseId="bench-id"
          name="Dumbbell Bench Press"
          accentColor="#D99A50"
        />
        <HowToPill testID="own-pill" exerciseId="own-id" name="My Press" accentColor="#D99A50" />
      </>,
    );

    const pill = await screen.findByTestId('pill');
    expect(pill).toHaveTextContent(/How to Do It/);
    expect(screen.queryByTestId('own-pill')).toBeNull();
    fireEvent.press(pill);
    expect(await screen.findByTestId('pill-sheet-demo-guide')).toBeTruthy();
    expect(await screen.findByTestId('pill-sheet-steps')).toBeTruthy();
  });
});

describe('ExerciseGuideSheet', () => {
  it('opens every built-in on the Exercise Guide -- a blank stage until it has its video', async () => {
    render(
      <ExerciseGuideSheet
        visible
        onClose={jest.fn()}
        exerciseId="bench-id"
        exerciseName="Dumbbell Bench Press"
      />,
    );

    expect(await screen.findByTestId('exercise-guide-demo-guide')).toBeTruthy();
    // No video for it yet: the stage is left blank, never the old drawing.
    expect(screen.getByTestId('exercise-guide-blank-stage')).toBeTruthy();
    expect(screen.queryByTestId('exercise-guide-video')).toBeNull();
    expect(screen.queryByTestId('exercise-guide-still')).toBeNull();
    // Everything else is there: its name, muscles, steps, Key Tips and Common Mistakes (PRs and
    // Logs too, for someone signed in -- ExerciseDemoGuide's own tests).
    expect(screen.getByTestId('exercise-guide-title')).toHaveTextContent('Dumbbell Bench Press');
    expect(screen.getByTestId('exercise-guide-muscles')).toBeTruthy();
    expect(await screen.findByTestId('exercise-guide-steps')).toHaveTextContent(/Press them up/);
    expect(screen.getByTestId('exercise-guide-tips')).toBeTruthy();
    expect(screen.getByTestId('exercise-guide-mistakes')).toHaveTextContent(/Flaring the elbows/);
  });

  it('plays the video on the stage where the exercise has one', async () => {
    setBuiltinSources({
      extras: async () =>
        new Map([
          [
            'deck-id',
            {
              slug: 'mc-pec-deck',
              secondaryMuscleGroups: ['shoulders'],
              searchAliases: [],
              movementPattern: 'fly',
              illustrationUrl: null,
            },
          ],
        ]),
      guide: async () => ({ ...benchGuide, name: 'Pec Deck', slug: 'mc-pec-deck' }),
    });
    render(
      <ExerciseGuideSheet
        visible
        onClose={jest.fn()}
        exerciseId="deck-id"
        exerciseName="Pec Deck"
      />,
    );
    expect(await screen.findByTestId('exercise-guide-video')).toBeTruthy();
    expect(screen.queryByTestId('exercise-guide-blank-stage')).toBeNull();
  });

  it("says when the guide can't be read, and Retry reads it again", async () => {
    let fail = true;
    setBuiltinSources({
      extras: async () => extras,
      guide: async () => {
        if (fail) throw new Error('offline');
        return benchGuide;
      },
    });
    render(
      <ExerciseGuideSheet
        visible
        onClose={jest.fn()}
        exerciseId="bench-id"
        exerciseName="Dumbbell Bench Press"
      />,
    );

    expect(await screen.findByTestId('exercise-guide-error')).toBeTruthy();
    fail = false;
    fireEvent.press(screen.getByTestId('exercise-guide-error-retry'));
    expect(await screen.findByTestId('exercise-guide-steps')).toBeTruthy();
  });

  it('goes back with its Back', async () => {
    const onClose = jest.fn();
    render(
      <ExerciseGuideSheet
        visible
        onClose={onClose}
        exerciseId="bench-id"
        exerciseName="Dumbbell Bench Press"
      />,
    );
    await screen.findByTestId('exercise-guide-steps');
    fireEvent.press(screen.getByTestId('exercise-guide-back'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('reads a guide once a session', async () => {
    const { unmount } = render(
      <ExerciseGuideSheet
        visible
        onClose={jest.fn()}
        exerciseId="bench-id"
        exerciseName="Dumbbell Bench Press"
      />,
    );
    await screen.findByTestId('exercise-guide-steps');
    unmount();
    render(
      <ExerciseGuideSheet
        visible
        onClose={jest.fn()}
        exerciseId="bench-id"
        exerciseName="Dumbbell Bench Press"
      />,
    );
    await screen.findByTestId('exercise-guide-steps');
    expect(guideReads).toBe(1);
  });
});

describe('ExercisePhoto for a built-in', () => {
  it('shows the illustrated instructor in place of the first letter, and opens the guide when tapped', async () => {
    render(
      <ExercisePhoto
        testID="photo"
        uri={null}
        name="Dumbbell Bench Press"
        exerciseId="bench-id"
        slug="db-bench-press"
      />,
    );

    expect(screen.getByTestId('photo-illustration')).toBeTruthy();
    expect(screen.getByTestId('photo-guide').props.accessibilityLabel).toBe(
      'How to do Dumbbell Bench Press',
    );
    fireEvent.press(screen.getByTestId('photo-guide'));
    expect(await screen.findByTestId('photo-guide-sheet-steps')).toBeTruthy();
  });

  it("looks the illustration up by the exercise's id when it isn't given one", async () => {
    render(
      <ExercisePhoto testID="photo" uri={null} name="Dumbbell Bench Press" exerciseId="bench-id" />,
    );
    expect(await screen.findByTestId('photo-illustration')).toBeTruthy();
  });

  it("keeps a machine photo, and a person's own exercise its first letter", async () => {
    render(
      <ExercisePhoto
        testID="photo"
        uri="https://example.com/m.jpg"
        name="Dumbbell Bench Press"
        exerciseId="bench-id"
      />,
    );
    expect(screen.queryByTestId('photo-illustration')).toBeNull();
    expect(screen.getByTestId('photo-zoom')).toBeTruthy();

    render(<ExercisePhoto testID="own" uri={null} name="My Press" exerciseId="someone-elses-id" />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByTestId('own-illustration')).toBeNull();
    expect(screen.queryByTestId('own-guide')).toBeNull();
  });

  it('shows everything as before when nothing has plugged in the guides', () => {
    setBuiltinSources(null);
    render(
      <ExercisePhoto testID="photo" uri={null} name="Dumbbell Bench Press" exerciseId="bench-id" />,
    );
    expect(screen.queryByTestId('photo-illustration')).toBeNull();
  });
});

describe('ExerciseDetailsCard for a built-in', () => {
  const details = {
    muscleGroup: 'chest' as const,
    movementType: 'bilateral' as const,
    photoUrl: null,
    gym: null,
    equipment: 'dumbbell' as const,
    grip: null,
    attachment: null,
    loadType: null,
    pulleyPosition: null,
    pulley: null,
  };

  it('offers How to Do It beside the illustration', async () => {
    render(
      <ExerciseDetailsCard
        details={details}
        exerciseName="Dumbbell Bench Press"
        testID="card"
        exerciseId="bench-id"
      />,
    );
    const howTo = await screen.findByTestId('card-how-to');
    fireEvent.press(howTo);
    await waitFor(() => expect(screen.getByTestId('card-guide-steps')).toBeTruthy());
  });

  it("offers nothing more for a person's own exercise", async () => {
    render(
      <ExerciseDetailsCard
        details={details}
        exerciseName="My Press"
        testID="card"
        exerciseId="mine"
      />,
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByTestId('card-how-to')).toBeNull();
  });
});

describe('a photo of your own machine for a built-in', () => {
  const details = {
    muscleGroup: 'chest' as const,
    movementType: 'bilateral' as const,
    photoUrl: null,
    gym: null,
    equipment: 'dumbbell' as const,
    grip: null,
    attachment: null,
    loadType: null,
    pulleyPosition: null,
    pulley: null,
  };
  const saved = new Map<string, string>();
  const stub: OwnPhotoSource = {
    read: async () => new Map(saved),
    save: async (exerciseId) => {
      saved.set(exerciseId, 'https://example.test/my-machine.jpg');
      return 'https://example.test/my-machine.jpg';
    },
    remove: async (exerciseId) => {
      saved.delete(exerciseId);
    },
  };

  beforeEach(() => {
    saved.clear();
    setOwnPhotoSource(stub);
  });
  afterEach(() => setOwnPhotoSource(null));

  it('is offered on the exercise page, and How to Do It stays there once it replaces the drawing', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    render(
      <ExerciseDetailsCard
        details={details}
        exerciseName="Dumbbell Bench Press"
        testID="card"
        exerciseId="bench-id"
      />,
    );
    const action = await screen.findByTestId('card-photo-action');
    expect(action).toHaveTextContent('Add Your Machine Photo');
    fireEvent.press(action);
    expect(alert).toHaveBeenCalledWith(
      'Add Your Machine Photo',
      expect.any(String),
      expect.arrayContaining([expect.objectContaining({ text: 'Take Photo' })]),
    );
    alert.mockRestore();

    await act(async () => {
      await saveOwnPhoto('bench-id', 'file:///picked.jpg');
    });
    expect(screen.getByTestId('card-photo-action')).toHaveTextContent('Change Photo');
    // The drawing gives way to the photo; the guide is still a tap away.
    expect(screen.queryByTestId('card-photo-illustration')).toBeNull();
    expect(screen.getByTestId('card-how-to')).toBeTruthy();
  });

  it('shows in place of the drawing wherever the exercise is, until it is removed', async () => {
    saved.set('bench-id', 'https://example.test/my-machine.jpg');
    render(
      <ExercisePhoto
        testID="photo"
        uri={null}
        name="Dumbbell Bench Press"
        exerciseId="bench-id"
        slug="db-bench-press"
      />,
    );
    await waitFor(() => expect(screen.queryByTestId('photo-illustration')).toBeNull());

    await act(async () => {
      await removeOwnPhoto('bench-id');
    });
    expect(screen.getByTestId('photo-illustration')).toBeTruthy();
  });
});

describe('the 3D renders', () => {
  it('has, for every rendered exercise, a frame and its positions for each drawn frame, and a thumbnail', () => {
    for (const [slug, rendered] of Object.entries(EXERCISE_RENDERS)) {
      const frames = illustrationFor(slug)?.frames.length;
      expect(frames).toBeGreaterThan(0);
      expect(rendered.frames).toHaveLength(frames!);
      expect(rendered.anchors).toHaveLength(frames!);
      expect(rendered.thumb).toBeTruthy();
      for (const points of rendered.anchors) {
        expect(points).toHaveLength(RENDER_ANCHORS.length * 2);
        // Every part is in the picture.
        for (const v of points) expect(v >= 0 && v <= 1).toBe(true);
      }
    }
  });

  it('shows a rendered exercise in a list by its thumbnail', () => {
    render(<ExerciseThumbnail slug="db-bench-press" size={44} testID="thumb" />);
    expect(screen.UNSAFE_getByType(Image).props.source).toBe(
      EXERCISE_RENDERS['db-bench-press'].thumb,
    );
  });
});

describe("an exercise's own guide cards (no longer shown -- every built-in is on the Exercise Guide)", () => {
  it('are, for each exercise that has them, an active built-in with two whole pages', () => {
    const slugs = Object.keys(GUIDE_CARDS);
    expect(slugs.length).toBeGreaterThan(0);
    for (const slug of slugs) {
      expect(BUILTIN_GUIDES[slug]).toBeTruthy();
      expect(GUIDE_CARDS[slug]).toHaveLength(2);
      for (const page of GUIDE_CARDS[slug]) {
        expect(page.image).toBeTruthy();
        expect(page.aspect).toBeGreaterThan(0.4);
        expect(page.aspect).toBeLessThan(1.5);
      }
    }
  });
});
