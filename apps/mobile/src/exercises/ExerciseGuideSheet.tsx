import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Card } from '../design/Card';
import { ErrorState } from '../design/ErrorState';
import { SkeletonRows } from '../design/Skeleton';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { useAppTheme } from '../theme/appThemeContext';
import { readExerciseGuide, useBuiltinExtras, type ExerciseGuide } from './builtinExtras';
import { ExerciseDemoGuide } from './guide/ExerciseDemoGuide';
import { EXERCISE_DEMOS } from './guide/exerciseDemos.generated';
import { PushedPage } from './guide/PushedPage';
import { BUILTIN_GUIDES, type TechniqueCard } from './illustrations/builtinGuides.generated';
import { GUIDE_CARDS, type GuideCardPage } from './illustrations/guideCards.generated';
import { TechniqueVisual } from './illustrations/TechniqueVisuals';
import { ExercisePhases, MuscleFigures } from './illustrations/ExerciseIllustration';
import { guidePhases, hasIllustration, muscleMapFor } from './illustrations/exerciseArt';
import { MUSCLE_GROUP_LABELS } from './muscleGroups';

interface Props {
  visible: boolean;
  onClose: () => void;
  exerciseId: string;
  /** Shown while the guide is read. */
  exerciseName: string;
  testID?: string;
}

/** The three phases' text: the bundled guide (howto.mjs), or for an exercise without one, its own. */
function phaseRows(guide: ExerciseGuide): {
  labels: string[];
  rows: string[];
  tips: readonly string[];
} {
  const own = guide.slug ? BUILTIN_GUIDES[guide.slug] : undefined;
  const phases = guide.slug ? guidePhases(guide.slug) : [];
  const labels =
    phases.length === 3 ? phases.map((phase) => phase.label) : ['Setup', 'Movement', 'Finish'];
  if (own) return { labels, rows: [...own.rows], tips: own.tips };
  const steps = guide.executionSteps;
  const rows = [
    guide.setupSteps.join(' '),
    (steps.length > 1 ? steps.slice(0, -1) : steps).join(' '),
    steps.length > 1 ? steps[steps.length - 1] : '',
  ];
  return { labels, rows, tips: [] };
}

/**
 * What an exercise's two cards say, for VoiceOver -- their words are part of the picture: the
 * guide's own phase rows, Key Tips and Common Mistakes (once read), then its Technique & Setup.
 */
function cardLabels(
  slug: string,
  name: string,
  mistakes: readonly string[],
): readonly [string, string] {
  const own = BUILTIN_GUIDES[slug];
  const labels = guidePhases(slug).map((phase) => phase.label);
  return [
    [
      `How to do ${name}.`,
      ...(own?.rows ?? []).map((row, i) => `${i + 1}, ${labels[i] ?? ''}: ${row}`),
      own?.tips.length ? `Key tips: ${own.tips.join(' ')}` : '',
      mistakes.length ? `Common mistakes: ${mistakes.join(' ')}` : '',
    ]
      .filter(Boolean)
      .join(' '),
    [
      `${name}, technique and setup.`,
      ...(own?.technique ?? []).map((card) => `${card.title}: ${card.text}`),
    ].join(' '),
  ];
}

/**
 * How to do a built-in exercise, as a page of its own over whatever opened it -- an iPhone page
 * sheet, swiped down or closed with its X. An exercise with its own two cards (tools/guide-cards)
 * shows just those, swiped between: the demonstration and instructions, then Technique & Setup --
 * bundled, so they show at once, with nothing to read. Otherwise it's laid out like a coaching
 * card: its name and what it targets, a line on what it is and the muscles it works (front and
 * back, primary and secondary); the instructor through its three phases -- the setup, the movement
 * and the way back -- with a numbered row for each; then its Key Tips beside its Common Mistakes.
 * Read when it opens.
 */
/** An exercise's guide, read once `active` (a sheet open, a tab shown), with Try Again. */
export function useExerciseGuide(exerciseId: string, active: boolean) {
  const [guide, setGuide] = useState<ExerciseGuide | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    setError(null);
    readExerciseGuide(exerciseId)
      .then((read) => {
        if (cancelled) return;
        if (read) setGuide(read);
        else setError("This exercise's guide isn't available.");
      })
      .catch(() => {
        if (!cancelled) setError("Couldn't load the guide. Check your connection and try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [active, exerciseId, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { guide: guide && guide.name ? guide : null, error, retry };
}

/** The exercise's own two cards, where it has them (known from its extras, or its guide). */
function useGuideCards(exerciseId: string, guide: ExerciseGuide | null) {
  const slug = useBuiltinExtras(exerciseId)?.slug ?? guide?.slug;
  return { slug, cards: slug ? GUIDE_CARDS[slug] : undefined };
}

export function ExerciseGuideSheet({
  visible,
  onClose,
  exerciseId,
  exerciseName,
  testID = 'exercise-guide',
}: Props) {
  const state = useExerciseGuide(exerciseId, visible);
  const { slug, cards } = useGuideCards(exerciseId, state.guide);
  const demo = slug ? EXERCISE_DEMOS[slug] : undefined;

  // An exercise in the Exercise Guide (Harbir's design, 2026-12-04): its own page over everything,
  // pushed in from the right with Back -- the video, name and muscles at once, its steps once read.
  if (demo && slug) {
    return (
      <Modal
        visible={visible}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={onClose}
      >
        <PushedPage visible={visible} onClosed={onClose} testID={`${testID}-page`}>
          {(back) => (
            <ExerciseDemoGuide
              exerciseId={exerciseId}
              exerciseName={exerciseName}
              slug={slug}
              demo={demo}
              guide={state.guide}
              guideError={state.error}
              onRetry={state.retry}
              onBack={back}
              testID={testID}
            />
          )}
        </PushedPage>
      </Modal>
    );
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View testID={testID} style={styles.page}>
        <View style={styles.header}>
          {/* A card has the title in its own picture. */}
          <View style={styles.headerTitle}>
            {cards ? null : (
              <Text style={styles.guideHeaderText} accessibilityRole="header">
                How to Do It
              </Text>
            )}
          </View>
          <TouchableOpacity
            testID={`${testID}-close`}
            onPress={onClose}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={styles.close}
          >
            <Feather name="x" size={20} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>
        <ExerciseGuideBody
          exerciseId={exerciseId}
          exerciseName={exerciseName}
          state={state}
          testID={testID}
        />
      </View>
    </Modal>
  );
}

/**
 * The guide itself, filling the room it's given -- the sheet's, or an exercise page's How to tab:
 * the exercise's own two cards swiped between where it has them, else How to Do It and Technique
 * & Setup swiped between, each page scrolling on its own; placeholders while it's read, and Try
 * Again if it can't be.
 */
export function ExerciseGuideBody({
  exerciseId,
  exerciseName,
  state,
  testID = 'exercise-guide',
}: {
  exerciseId: string;
  exerciseName: string;
  state: ReturnType<typeof useExerciseGuide>;
  testID?: string;
}) {
  const accent = useAppTheme().accent.accent;
  const { guide: shown, error, retry } = state;
  // What it targets, under its name: the drawn illustration's primary muscles ("Quads / Glutes"),
  // or the exercise's own muscle group.
  const target = shown
    ? (muscleMapFor(shown.slug)?.primaryNames.join(' / ') ?? MUSCLE_GROUP_LABELS[shown.muscleGroup])
    : null;
  const drawn = shown && !shown.illustrationUrl && hasIllustration(shown.slug);
  // Technique & Setup's cards: only a drawn built-in has them.
  const technique = shown?.slug && drawn ? (BUILTIN_GUIDES[shown.slug]?.technique ?? []) : [];
  const { slug, cards } = useGuideCards(exerciseId, shown);
  const labels =
    cards && slug ? cardLabels(slug, shown?.name ?? exerciseName, shown?.commonMistakes ?? []) : [];
  const demo = slug ? EXERCISE_DEMOS[slug] : undefined;

  // An exercise in the Exercise Guide (tools/exercise-guides/demos.json) shows that, inline --
  // its video, name and muscles at once, its steps once read.
  if (demo && slug) {
    return (
      <ExerciseDemoGuide
        exerciseId={exerciseId}
        exerciseName={exerciseName}
        slug={slug}
        demo={demo}
        guide={shown}
        guideError={error}
        onRetry={retry}
        testID={testID}
      />
    );
  }
  if (cards) {
    return (
      <Pager
        testID={testID}
        pages={cards.map((page, i) => (
          <CardPage
            key={i}
            page={page}
            label={labels[i] ?? ''}
            testID={`${testID}-card-page-${i}`}
          />
        ))}
        pagesHeight={(width) => cardsHeight(cards, width)}
        accent={accent}
      />
    );
  }
  if (shown && !error) {
    return (
      <Pager
        testID={testID}
        pages={[
          <ScrollView
            keyboardDismissMode="on-drag"
            key="how"
            contentContainerStyle={styles.content}
          >
            <TitleRow name={shown.name} subtitle={target} testID={testID} />
            <HowToPage guide={shown} drawn={!!drawn} accent={accent} testID={testID} />
          </ScrollView>,
          ...(technique.length > 0 && shown.slug
            ? [
                <ScrollView
                  keyboardDismissMode="on-drag"
                  key="technique"
                  contentContainerStyle={styles.content}
                >
                  <TitleRow
                    name={shown.name}
                    subtitle="Technique & Setup"
                    testID={`${testID}-technique`}
                  />
                  <TechniquePage
                    slug={shown.slug}
                    cards={technique}
                    accent={accent}
                    testID={`${testID}-technique`}
                  />
                </ScrollView>,
              ]
            : []),
        ]}
        accent={accent}
      />
    );
  }
  return (
    <ScrollView keyboardDismissMode="on-drag" contentContainerStyle={styles.content}>
      <TitleRow name={exerciseName} subtitle={null} testID={testID} />
      {error ? (
        <ErrorState testID={`${testID}-error`} message={error} onRetry={retry} />
      ) : (
        <SkeletonRows testID={`${testID}-loading`} count={5} />
      )}
    </ScrollView>
  );
}

/** The exercise's name, and under it what it targets (or which page this is). */
function TitleRow({
  name,
  subtitle,
  testID,
}: {
  name: string;
  subtitle: string | null;
  testID: string;
}) {
  return (
    <View style={styles.titleText}>
      <Text testID={`${testID}-name`} style={styles.name}>
        {name}
      </Text>
      {subtitle ? (
        <Text testID={`${testID}-target`} style={styles.target}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * The guide's pages side by side, swiped between (How to Do It, then Technique & Setup), with the
 * page dots under them -- the current one in the accent -- and a chevron either side to step. Pages
 * of a set height (`pagesHeight`, for a page that wide) are only that tall, so the dots sit right
 * under them; the rest fill the sheet.
 */
function Pager({
  pages,
  accent,
  testID,
  pagesHeight,
}: {
  pages: React.ReactNode[];
  accent: string;
  testID: string;
  pagesHeight?: (width: number) => number;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const [measured, setMeasured] = useState(0);
  const width = measured || windowWidth;
  const [index, setIndex] = useState(0);
  const scroller = useRef<ScrollViewInstance>(null);
  const go = (to: number) => {
    const next = Math.max(0, Math.min(pages.length - 1, to));
    scroller.current?.scrollTo({ x: next * width, animated: true });
    setIndex(next);
  };
  return (
    <View style={styles.pager} onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}>
      <ScrollView
        keyboardDismissMode="on-drag"
        ref={scroller}
        testID={`${testID}-pages`}
        // As tall as they are, as far as there's room (a ScrollView shrinks to fit).
        style={pagesHeight ? { flexGrow: 0, height: pagesHeight(width) } : undefined}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEnabled={pages.length > 1}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
      >
        {pages.map((page, i) => (
          <View key={i} testID={`${testID}-page-${i}`} style={{ width }}>
            {page}
          </View>
        ))}
      </ScrollView>
      {pages.length > 1 ? (
        <View
          testID={`${testID}-page-dots`}
          style={styles.dots}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={`Page ${index + 1} of ${pages.length}`}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) =>
            go(index + (e.nativeEvent.actionName === 'increment' ? 1 : -1))
          }
        >
          <TouchableOpacity
            testID={`${testID}-previous`}
            onPress={() => go(index - 1)}
            disabled={index === 0}
            hitSlop={12}
            style={index === 0 && styles.dimmed}
          >
            <Feather name="chevron-left" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
          {pages.map((_, i) => (
            <View
              key={i}
              testID={`${testID}-page-dot-${i}`}
              style={[
                styles.dot,
                i === index ? [styles.dotActive, { backgroundColor: accent }] : null,
              ]}
            />
          ))}
          <TouchableOpacity
            testID={`${testID}-next`}
            onPress={() => go(index + 1)}
            disabled={index === pages.length - 1}
            hitSlop={12}
            style={index === pages.length - 1 && styles.dimmed}
          >
            <Feather name="chevron-right" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

/** How tall an exercise's cards are on a page this wide: the taller of its two, at its own shape. */
function cardsHeight(cards: readonly GuideCardPage[], pageWidth: number): number {
  return Math.max(...cards.map((page) => Math.ceil((pageWidth - 2 * CARD_GUTTER) / page.aspect)));
}

/**
 * One of an exercise's own cards, the whole page: the page's full width at the card's own shape,
 * from the top, scrolled if it's ever taller than the room there is -- never shrunk, stretched or
 * cropped -- and pinched to zoom in on its smaller print.
 */
function CardPage({ page, label, testID }: { page: GuideCardPage; label: string; testID: string }) {
  const [pageWidth, setPageWidth] = useState(0);
  const width = pageWidth - 2 * CARD_GUTTER;
  return (
    <ScrollView
      keyboardDismissMode="on-drag"
      testID={`${testID}-zoom`}
      style={styles.cardPage}
      contentContainerStyle={styles.cardContent}
      maximumZoomScale={3}
      minimumZoomScale={1}
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      onLayout={(e) => setPageWidth(e.nativeEvent.layout.width)}
    >
      {width > 0 ? (
        <Image
          testID={testID}
          source={page.image}
          style={{ width, height: width / page.aspect }}
          contentFit="contain"
          accessible
          accessibilityRole="image"
          accessibilityLabel={label}
        />
      ) : null}
    </ScrollView>
  );
}

/** Technique & Setup: each card a picture beside its title and a line or two. */
function TechniquePage({
  slug,
  cards,
  accent,
  testID,
}: {
  slug: string;
  cards: readonly TechniqueCard[];
  accent: string;
  testID: string;
}) {
  return (
    <View style={styles.sections}>
      {cards.map((c, i) => (
        <View key={i} testID={`${testID}-card-${i}`} style={styles.part}>
          <View style={styles.techniqueRow}>
            <TechniqueVisual
              slug={slug}
              visual={c.visual}
              accent={accent}
              size={TECHNIQUE_PICTURE}
              testID={`${testID}-card-${i}-picture`}
            />
            <View style={styles.techniqueText}>
              <Text style={styles.techniqueTitle}>{c.title}</Text>
              <Text style={styles.techniqueBody}>{c.text}</Text>
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

function HowToPage({
  guide,
  drawn,
  accent,
  testID,
}: {
  guide: ExerciseGuide;
  drawn: boolean;
  accent: string;
  testID: string;
}) {
  const { labels, rows, tips } = phaseRows(guide);
  const mistakes = guide.commonMistakes;
  return (
    <View style={styles.sections}>
      <View style={styles.intro}>
        {guide.summary ? (
          <Text testID={`${testID}-summary`} style={styles.summary}>
            {guide.summary}
          </Text>
        ) : (
          <View style={styles.summary} />
        )}
        {drawn ? (
          <MuscleFigures slug={guide.slug} height={112} testID={`${testID}-muscles`} />
        ) : null}
      </View>
      {/* A hosted image or no drawing: the muscles in words. */}
      {!drawn ? (
        <Text testID={`${testID}-muscle-groups`} style={styles.muscleGroups}>
          {[guide.muscleGroup, ...guide.secondaryMuscleGroups]
            .map((group) => MUSCLE_GROUP_LABELS[group])
            .join(' · ')}
        </Text>
      ) : null}

      {guide.illustrationUrl ? (
        <Card testID={`${testID}-illustration-card`}>
          <Image
            testID={`${testID}-illustration-image`}
            source={{ uri: guide.illustrationUrl }}
            style={styles.hostedImage}
            contentFit="contain"
            accessibilityLabel={`How ${guide.name} is done`}
          />
        </Card>
      ) : drawn ? (
        <Card testID={`${testID}-illustration-card`}>
          <ExercisePhases slug={guide.slug} accent={accent} testID={`${testID}-illustration`} />
        </Card>
      ) : null}

      {/* Each phase a row on a hairline: its number in mono, its name over what to do. */}
      <View testID={`${testID}-steps`}>
        {rows.map((text, i) =>
          text ? (
            <View key={i} testID={`${testID}-step-${i}`} style={styles.stepRow}>
              <Text style={styles.stepNumberText}>{i + 1}</Text>
              <View style={styles.stepWords}>
                <Text style={styles.stepLabel}>{labels[i]}</Text>
                <Text style={styles.stepText}>{text}</Text>
              </View>
            </View>
          ) : null,
        )}
      </View>

      {tips.length > 0 || mistakes.length > 0 ? (
        <View style={styles.lists}>
          {tips.length > 0 ? (
            <CueList
              title="Key Tips"
              icon="check"
              color={colors.chalk}
              items={tips}
              testID={`${testID}-tips`}
            />
          ) : null}
          {mistakes.length > 0 ? (
            <CueList
              title="Common Mistakes"
              icon="x"
              color={colors.destructive}
              items={mistakes}
              testID={`${testID}-mistakes`}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Key Tips or Common Mistakes: a section on a hairline, its title over its items -- each tip ticked
 * in chalk, each mistake crossed in the destructive red. No ringed icons (Meet Day).
 */
function CueList({
  title,
  icon,
  color,
  items,
  testID,
}: {
  title: string;
  icon: 'check' | 'x';
  color: string;
  items: readonly string[];
  testID: string;
}) {
  return (
    <View testID={testID} style={styles.part}>
      <Text style={styles.listTitle} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.listItems}>
        {items.map((item, i) => (
          <View key={i} style={styles.listItem}>
            <Feather name={icon} size={15} color={color} style={styles.listMark} />
            <Text style={styles.listText}>{item}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** A Technique & Setup card's picture, square. */
const TECHNIQUE_PICTURE = 112;
/** Either side of an exercise's own card: it has its own border and dark margin. */
const CARD_GUTTER = spacing.sm;

const styles = StyleSheet.create({
  pager: {
    flex: 1,
  },
  cardPage: {
    flex: 1,
  },
  cardContent: {
    paddingHorizontal: CARD_GUTTER,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: colors.textMuted,
  },
  dotActive: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
  dimmed: {
    opacity: 0.3,
  },
  techniqueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  techniqueText: {
    flex: 1,
    gap: spacing.xs,
  },
  techniqueTitle: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  techniqueBody: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  // A part of the guide on a hairline (Meet Day): a technique card, Key Tips, Common Mistakes.
  part: {
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  page: {
    flex: 1,
    backgroundColor: colors.background,
    paddingTop: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.md,
  },
  headerTitle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    // Centred on the page, not on what the close button leaves.
    marginLeft: 36 + spacing.md,
  },
  // The sheet's title (How to Do It, or the Exercise Guide's), as a screen's bar.
  guideHeaderText: {
    ...typeScale.headline,
    flex: 1,
    textAlign: 'center',
    color: colors.textPrimary,
  },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    marginLeft: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceLift,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.glassBorderStrong,
  },
  content: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxxl,
  },
  titleText: {
    gap: 2,
  },
  name: {
    ...typeScale.title1,
    color: colors.textPrimary,
  },
  // What it targets ("Quads / Glutes"), or the page ("Technique & Setup").
  target: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  sections: {
    gap: spacing.md,
    marginTop: spacing.md,
  },
  intro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  summary: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    flex: 1,
  },
  muscleGroups: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  hostedImage: {
    width: '100%',
    aspectRatio: 16 / 9,
  },
  // A phase: its number in mono, its name over what to do, on a hairline.
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  stepNumberText: {
    ...typeScale.figureM,
    color: colors.textMuted,
    width: 20,
  },
  stepWords: {
    flex: 1,
    gap: 2,
  },
  stepLabel: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  stepText: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  lists: {
    gap: spacing.lg,
  },
  listTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  listItems: {
    gap: spacing.sm,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  listMark: {
    marginTop: 3,
  },
  listText: {
    ...typeScale.subhead,
    color: colors.textPrimary,
    flex: 1,
  },
});
