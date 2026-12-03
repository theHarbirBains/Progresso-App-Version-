import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { TextButton } from '../design/Button';
import { PhotoLightbox } from '../design/PhotoLightbox';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import { useBuiltinExtras } from './builtinExtras';
import { EQUIPMENT_LABELS } from './equipment';
import type { BuiltinExtras } from './builtinExtras';
import type { ExerciseDetails } from './exerciseQueries';
import { hasIllustration, illustrationFor } from './illustrations/exerciseArt';
import { Frame, usePrefix } from './illustrations/ExerciseIllustration';
import { EXERCISE_RENDERS } from './illustrations/renders.generated';
import { ExerciseVideo } from './videos/ExerciseVideo';
import { exerciseVideoFor } from './videos/exerciseVideoSource';
import { LOAD_TYPE_LABELS, pulleyPositionText, pulleyText } from './machineLoad';
import {
  MOVEMENT_CATEGORY_LABELS,
  movementCategoryOf,
  movementPatternLabel,
} from './movementCategories';
import { MOVEMENT_TYPE_LABELS } from './movementTypes';
import { MUSCLE_GROUP_LABELS } from './muscleGroups';
import { changeOwnPhoto } from './ownPhotoActions';
import { canKeepOwnPhotos, useOwnPhoto } from './ownPhotos';

/** The tallest the picture at the top draws. */
const HERO_MAX = 300;

/**
 * The picture at the top of an exercise's page, as large as the card allows: the person's own
 * photo of the machine (a built-in) or the exercise's photo (their own exercise), else a
 * built-in's movement -- its 3D render's last frame, or its drawing's -- and nothing for one of
 * their own without a photo. A built-in's opens How to Do It; a photo opens full screen.
 */
function Hero({
  slug,
  photoUri,
  width,
  onOpenGuide,
  exerciseName,
  testID,
}: {
  slug: string | null;
  photoUri: string | null;
  width: number;
  onOpenGuide?: () => void;
  exerciseName: string;
  testID: string;
}) {
  const prefix = usePrefix();
  const [photoOpen, setPhotoOpen] = useState(false);
  const side = Math.min(Math.round(width * 0.8), HERO_MAX);
  if (photoUri) {
    return (
      <>
        <TouchableOpacity
          testID={`${testID}-photo`}
          onPress={() => setPhotoOpen(true)}
          activeOpacity={0.85}
          accessibilityRole="imagebutton"
          accessibilityLabel={`${exerciseName} photo. View full screen`}
          style={[styles.hero, { width, height: side }]}
        >
          <Image
            source={{ uri: photoUri }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
            accessibilityIgnoresInvertColors
          />
        </TouchableOpacity>
        <PhotoLightbox
          testID={`${testID}-lightbox`}
          visible={photoOpen}
          uri={photoUri}
          onClose={() => setPhotoOpen(false)}
        />
      </>
    );
  }
  const rendered = slug ? EXERCISE_RENDERS[slug] : undefined;
  const drawn = rendered ? null : illustrationFor(slug);
  if (!rendered && !drawn) return null;
  let art: ReactNode;
  if (rendered) {
    art = (
      <Image
        testID={`${testID}-render`}
        source={rendered.frames[rendered.frames.length - 1]}
        style={{ width: side, height: side }}
        contentFit="contain"
        accessibilityIgnoresInvertColors
      />
    );
  } else if (drawn) {
    const vb = drawn.viewBox;
    const scale = Math.min(side / vb.width, side / vb.height);
    art = (
      <View testID={`${testID}-drawing`}>
        <Frame
          frame={drawn.frames[drawn.frames.length - 1]}
          viewBox={vb}
          width={Math.round(vb.width * scale)}
          height={Math.round(vb.height * scale)}
          prefix={prefix}
        />
      </View>
    );
  }
  return (
    <TouchableOpacity
      testID={`${testID}-hero`}
      onPress={onOpenGuide}
      disabled={!onOpenGuide}
      activeOpacity={0.85}
      accessibilityRole={onOpenGuide ? 'button' : 'image'}
      accessibilityLabel={`${exerciseName}${onOpenGuide ? '. How to Do It' : ''}`}
      style={[styles.hero, styles.heroArt, { width, height: side }]}
    >
      {art}
    </TouchableOpacity>
  );
}

/** One fact about it: a muted label over its value ("Attachment" over "V-Handle"). */
function Fact({ label, value, testID }: { label: string; value: string; testID: string }) {
  return (
    <View testID={testID} style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

/** What it's done with, one fact at a time, in the order a person sets it up. */
function factsFor(
  details: ExerciseDetails,
  extras: BuiltinExtras | null,
): { key: string; label: string; value: string }[] {
  const category = movementCategoryOf(extras?.movementPattern);
  const pattern = movementPatternLabel(extras?.movementPattern);
  return [
    details.equipment
      ? { key: 'equipment', label: 'Equipment', value: EQUIPMENT_LABELS[details.equipment] }
      : null,
    details.grip ? { key: 'grip', label: 'Grip', value: details.grip } : null,
    details.attachment
      ? { key: 'attachment', label: 'Attachment', value: details.attachment }
      : null,
    details.pulleyPosition && pulleyPositionText(details.pulleyPosition)
      ? {
          key: 'pulley',
          label: 'Cable',
          value: pulleyPositionText(details.pulleyPosition) as string,
        }
      : null,
    details.loadType
      ? { key: 'load', label: 'Loading', value: LOAD_TYPE_LABELS[details.loadType] }
      : null,
    details.pulley
      ? { key: 'oldPulley', label: 'Pulley', value: pulleyText(details.pulley) }
      : null,
    pattern
      ? {
          key: 'movement',
          label: 'Movement',
          value: category ? `${pattern} · ${MOVEMENT_CATEGORY_LABELS[category]}` : pattern,
        }
      : null,
    details.movementType === 'unilateral'
      ? { key: 'sides', label: 'Sides', value: MOVEMENT_TYPE_LABELS.unilateral }
      : null,
    details.gym ? { key: 'gym', label: 'Gym', value: details.gym } : null,
  ].filter((fact): fact is { key: string; label: string; value: string } => fact !== null);
}

/**
 * The top of an exercise's own page (ProgressExerciseDetail's Summary), after Hevy's, in Meet Day
 * (section 3 step 3 -- Harbir's pick: the picture, then the top set): the picture across the page,
 * its name in title1, then its muscle -- "Back · also Biceps, Shoulders". What it's done with is
 * its own part, lower down (ExerciseSetup). A built-in's picture opens How to Do It. Nothing until
 * it's read: the page's figures are whole without it.
 */
export function ExerciseOverview({
  details,
  exerciseId,
  exerciseName,
  accentColor,
  onOpenGuide,
  testID = 'exercise-overview',
}: {
  details: ExerciseDetails | null;
  exerciseId: string;
  exerciseName: string;
  accentColor: string;
  /** Opens How to Do It (the page's How To tab); absent where the exercise has none. */
  onOpenGuide?: () => void;
  testID?: string;
}) {
  const extras = useBuiltinExtras(exerciseId);
  const own = useOwnPhoto(exerciseId);
  const { width: screenWidth } = useWindowDimensions();
  const [width, setWidth] = useState(Math.max(0, screenWidth - spacing.lg * 2));
  if (!details) return null;
  const slug = extras?.slug ?? null;
  const photoUri = own ?? details.photoUrl ?? null;
  // A built-in's demonstration video, where it has one and a provider's on (exerciseVideoSource).
  const video = exerciseVideoFor(slug);
  const hasHero = !!video || !!photoUri || (!!slug && hasIllustration(slug));
  // The muscles it also works: read with it (a custom exercise's, as its owner chose), else a
  // built-in's from its extras.
  const secondary = (
    details.secondaryMuscleGroups?.length
      ? details.secondaryMuscleGroups
      : (extras?.secondaryMuscleGroups ?? [])
  ).filter((group) => group !== details.muscleGroup);

  return (
    <View
      testID={testID}
      style={styles.body}
      onLayout={(event) => setWidth(Math.round(event.nativeEvent.layout.width))}
    >
      {video ? (
        <ExerciseVideo
          testID={`${testID}-video`}
          urls={video}
          width={width}
          height={Math.min(Math.round(width * 0.8), 300)}
          accentColor={accentColor}
          exerciseName={exerciseName}
        />
      ) : hasHero ? (
        <Hero
          slug={slug}
          photoUri={photoUri}
          width={width}
          onOpenGuide={onOpenGuide}
          exerciseName={exerciseName}
          testID={testID}
        />
      ) : null}

      <View style={styles.block}>
        <Text testID={`${testID}-name`} style={styles.name} accessibilityRole="header">
          {exerciseName}
        </Text>
        <Text testID={`${testID}-muscles`} style={styles.muscleLine}>
          {MUSCLE_GROUP_LABELS[details.muscleGroup]}
          {secondary.length > 0 ? (
            <Text testID={`${testID}-secondary`}>
              {` · also ${secondary.map((group) => MUSCLE_GROUP_LABELS[group]).join(', ')}`}
            </Text>
          ) : null}
        </Text>
      </View>
    </View>
  );
}

/**
 * What an exercise is done with (its page's Setup, under its records): equipment, grip,
 * attachment, where its cable starts, how it's loaded, its movement, one side at a time, its gym --
 * a muted label over each -- then Add Your Machine Photo for a built-in. Nothing to show, nothing.
 */
export function ExerciseSetup({
  details,
  exerciseId,
  testID = 'exercise-overview',
}: {
  details: ExerciseDetails | null;
  exerciseId: string;
  testID?: string;
}) {
  const extras = useBuiltinExtras(exerciseId);
  const own = useOwnPhoto(exerciseId);
  if (!details) return null;
  const facts = factsFor(details, extras);
  const photo = !!extras && canKeepOwnPhotos();
  if (facts.length === 0 && !photo) return null;
  return (
    <View testID={`${testID}-setup`} style={styles.setup}>
      <Text style={styles.heading} accessibilityRole="header">
        Setup
      </Text>
      {facts.length > 0 ? (
        <View testID={`${testID}-facts`} style={styles.facts}>
          {facts.map((fact) => (
            <Fact
              key={fact.key}
              testID={`${testID}-fact-${fact.key}`}
              label={fact.label}
              value={fact.value}
            />
          ))}
        </View>
      ) : null}
      {photo ? (
        <View style={styles.actions}>
          <TextButton
            testID={`${testID}-photo-action`}
            label={own ? 'Change Photo' : 'Add Your Machine Photo'}
            onPress={() => changeOwnPhoto({ exerciseId, hasPhoto: !!own })}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: spacing.lg,
  },
  hero: {
    borderRadius: radii.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceRaised,
  },
  heroArt: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  block: {
    gap: spacing.xs,
  },
  name: {
    ...typeScale.title1,
    color: colors.textPrimary,
  },
  // "Back · also Biceps, Shoulders".
  muscleLine: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  // A section of the page on a hairline, as Workout Detail's.
  setup: {
    gap: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  heading: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: spacing.md,
  },
  fact: {
    width: '50%',
    paddingRight: spacing.md,
    gap: 2,
  },
  factLabel: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  factValue: {
    ...typeScale.subhead,
    fontFamily: typeScale.buttonLabel.fontFamily,
    color: colors.textPrimary,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.lg,
  },
});
