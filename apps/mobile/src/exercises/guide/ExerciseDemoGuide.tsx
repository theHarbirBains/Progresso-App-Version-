import { Feather } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ErrorState } from '../../design/ErrorState';
import { Press } from '../../design/Press';
import { SkeletonRows } from '../../design/Skeleton';
import { Text } from '../../design/Text';
import { colors, radii, spacing, typeScale } from '../../design/theme';
import { useReduceMotionPreference } from '../../navigation/navigationTransitions';
import { useProfileIfAny } from '../../profile/profileContext';
import { useAppTheme } from '../../theme/appThemeContext';
import { withAlpha } from '../../theme/accentColor';
import type { ExerciseGuide } from '../builtinExtras';
import { BUILTIN_CATALOG } from '../illustrations/builtinCatalog.generated';
import { BUILTIN_GUIDES } from '../illustrations/builtinGuides.generated';
import { LOAD_TYPE_LABELS, type LoadType } from '../machineLoad';
import type { MuscleGroup } from '../muscleGroups';
import { figureSexFor } from '../MuscleBrowseStrip';
import { ExerciseVideo } from '../videos/ExerciseVideo';
import type { ExerciseDemo } from './exerciseDemos.generated';
import { ExerciseRecordsSheets } from './ExerciseRecordsSheets';
import { Cues, Heading, MuscleGroups, Pages, Setup, Steps } from './GuidePanel';

/** An exercise's name as a title over its variation: "Chest-Supported T-Bar Row" over "Upper Handles (Pronated Grip)". */
export function guideTitle(name: string): { title: string; variant: string | null } {
  const at = name.indexOf(' — ');
  return at < 0
    ? { title: name, variant: null }
    : { title: name.slice(0, at), variant: name.slice(at + 3) };
}

/**
 * Setup, the guide's second page, only where it says something (Harbir's call, 2026-12-04: not
 * every exercise or machine has any use for it): how it's held, what's held and how it's loaded,
 * as recorded -- shown with two of them or more, else no second page at all.
 */
export function setupFacts(
  guide: Pick<ExerciseGuide, 'grip' | 'attachment' | 'loadType'> | null,
): { label: string; value: string }[] {
  if (!guide) return [];
  const facts = [
    { label: 'Grip', value: guide.grip },
    { label: 'Handles', value: guide.attachment },
    {
      label: 'Loading',
      value: guide.loadType ? LOAD_TYPE_LABELS[guide.loadType as LoadType] : null,
    },
  ].filter((fact): fact is { label: string; value: string } => !!fact.value);
  return facts.length >= 2 ? facts : [];
}

/** The muscles it works: its own group, then the groups it also works, by the catalogue. */
function muscleGroupsOf(
  slug: string | null,
  guide: Pick<ExerciseGuide, 'muscleGroup' | 'secondaryMuscleGroups'> | null,
): { primary: MuscleGroup | null; secondary: MuscleGroup[] } {
  const entry = slug ? BUILTIN_CATALOG[slug] : undefined;
  const primary = (guide?.muscleGroup ?? entry?.muscle ?? null) as MuscleGroup | null;
  const secondary = (guide?.secondaryMuscleGroups ?? entry?.secondaryGroups ?? []) as MuscleGroup[];
  return { primary, secondary: secondary.filter((group) => group !== primary) };
}

/** The bar of controls over the stage: its row's height, under the safe area. */
const TOP_BAR = 56;
/** The panel's top corners, rising over the stage. */
const PANEL_RADIUS = radii.xl;
/** The stage behind a demonstration video: Harbir's videos' own white, so it runs edge to edge. */
const STAGE_WHITE = '#FFFFFF';
/** Critically damped, about 0.45s: the panel settling in (Meet Day's springs, no bounce). */
const SETTLE = { stiffness: 195, damping: 28, mass: 1, useNativeDriver: true } as const;

/**
 * The Exercise Guide (Harbir's design, 2026-12-04, after his reference -- every built-in's page since
 * 2026-12-05, his call): his demonstration video is the page's only picture, on its own white stage
 * running edge to edge, playing round and round by itself -- no Pause, no length; until an exercise
 * has its video, the stage is left blank (his call) but for a quiet "Video coming soon" (his ask,
 * 2026-12-05), the rest of the page all there. Over it, at the top, Back and (for someone signed in)
 * PRs and Logs, each a sheet over the page with just what it says. A dark panel rises over the
 * video's foot with the exercise's name and its Muscle Groups -- the group it's for, Primary, then
 * the groups it also works, Secondary, each on his figure -- and, where the exercise has a setup
 * worth telling, Setup a swipe away. Scrolling up slides the panel over the video (dimming and
 * easing back behind it) to its Instructions -- its own setup and steps, numbered -- then Key Tips
 * and Common Mistakes. A chevron at the panel's top says there's more, and takes you there or back.
 *
 * Full screen (`onBack`) from wherever How to Do It opens; inline -- no bar of its own, no PRs or
 * Logs -- in an exercise page's How To tab, whose own tabs hold its records and history.
 * Everything about the exercise is the catalogue's; the video, name and muscles show at once, its
 * steps once its guide is read (or, where it's given them, the bundled steps at once -- a program's
 * page, before there's an account). What a page adds of its own (`children`: a program's plan)
 * sits under the muscles.
 */
export function ExerciseDemoGuide({
  exerciseId,
  exerciseName,
  slug = null,
  demo,
  guide,
  guideError,
  onRetry,
  fallbackSteps,
  children,
  onBack,
  testID = 'exercise-guide',
}: {
  /** Its id, for PRs and Logs; without one (a program's page, from the catalogue) neither shows. */
  exerciseId?: string;
  /** Its name as it was opened with, shown at once (the guide's own once read). */
  exerciseName: string;
  /** Its catalogue slug, once known: its muscles and Key Tips at once. */
  slug?: string | null;
  /** Its demonstration -- null (or one without a video) leaves the stage blank. */
  demo: ExerciseDemo | null;
  /** Its guide (steps, tips, setup), once read; null while it's read. */
  guide: ExerciseGuide | null;
  guideError: string | null;
  onRetry: () => void;
  /** Steps to show without a guide read (a program's page: the catalogue's own, bundled). */
  fallbackSteps?: readonly string[];
  /** What the page adds under the muscles (a program's plan, its alternatives). */
  children?: ReactNode;
  /** Full screen, with Back (and PRs and Logs); without it, inline in an exercise page. */
  onBack?: () => void;
  testID?: string;
}) {
  const full = !!onBack;
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [box, setBox] = useState({ width: window.width, height: window.height });
  const reduceMotion = useReduceMotionPreference();
  const accent = useAppTheme().accent.accent;
  // Someone signed in (their profile's in) has PRs and Logs.
  const profile = useProfileIfAny();
  const signedIn = !!profile;
  const sex = figureSexFor(profile?.gender);

  const { title, variant } = guideTitle(guide?.name ?? exerciseName);
  const muscles = muscleGroupsOf(slug, guide);
  const facts = setupFacts(guide);
  const steps = guide ? [...guide.setupSteps, ...guide.executionSteps] : (fallbackSteps ?? null);
  const tips = (slug ? BUILTIN_GUIDES[slug]?.tips : undefined) ?? [];
  const mistakes = guide?.commonMistakes ?? [];
  const video = demo?.video ?? null;

  // The stage: under the bar (full screen), then the video at the page's width and its own shape.
  const barBottom = full ? insets.top + TOP_BAR : 0;
  // A blank stage keeps a video's shape, so nothing moves once the video arrives.
  const videoHeight = Math.round(box.width / (demo?.aspect ?? 1));
  const stageHeight = barBottom + videoHeight;
  const panelTop = stageHeight - PANEL_RADIUS;
  // How far the panel travels until it meets the bar (or the page's top, inline).
  const travel = Math.max(1, panelTop - barBottom);
  const stageColor = video ? STAGE_WHITE : colors.surface;

  const scrollY = useRef(new Animated.Value(0)).current;
  const scrollRef = useRef<ScrollViewInstance>(null);
  // The status bar's ink: dark while the white stage is under it, light once the panel's up.
  const [overStage, setOverStage] = useState(true);
  // The video pauses once the panel covers it.
  const [covered, setCovered] = useState(false);
  const [toInstructions, setToInstructions] = useState(true);
  const [sheet, setSheet] = useState<'prs' | 'logs' | null>(null);
  // Under Reduce Motion it never starts by itself: one Play over it, until it's tapped.
  const [played, setPlayed] = useState(false);
  const offerPlay = !!video && reduceMotion && !played;

  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
    useNativeDriver: true,
    listener: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = event.nativeEvent.contentOffset.y;
      const stage = y < travel - spacing.xxl;
      setOverStage((was) => (was === stage ? was : stage));
      const hidden = y >= travel - 2;
      setCovered((was) => (was === hidden ? was : hidden));
      const down = y < travel / 2;
      setToInstructions((was) => (was === down ? was : down));
    },
  });

  // Pulled down, the stage stretches with it from the top; pushed up, it eases back behind the
  // panel at a third of the speed, dimming.
  const stageShift = scrollY.interpolate({
    inputRange: [-stageHeight, 0, travel],
    outputRange: [stageHeight / 2, 0, -travel * 0.35],
    extrapolateRight: 'clamp',
  });
  const stageScale = scrollY.interpolate({
    inputRange: [-stageHeight, 0],
    outputRange: [2, 1],
    extrapolateRight: 'clamp',
  });
  const dim = scrollY.interpolate({
    inputRange: [0, travel],
    outputRange: [0, 0.55],
    extrapolate: 'clamp',
  });
  // The bar's ground fades in as the panel slides under it.
  const barGround = scrollY.interpolate({
    inputRange: [travel - 56, travel],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const hintTurn = scrollY.interpolate({
    inputRange: [travel * 0.35, travel * 0.7],
    outputRange: ['0deg', '180deg'],
    extrapolate: 'clamp',
  });

  // The page's one authored moment: the panel settles up into place as it opens, and its chevron
  // nudges twice to say there's more. Under Reduce Motion, both are simply there.
  const settle = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) {
      settle.setValue(1);
      return undefined;
    }
    const nudge = Animated.timing(bob, {
      toValue: 1,
      duration: 360,
      easing: Easing.out(Easing.exp),
      useNativeDriver: true,
    });
    const back = Animated.timing(bob, {
      toValue: 0,
      duration: 420,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    });
    const run = Animated.sequence([
      Animated.spring(settle, { ...SETTLE, toValue: 1 }),
      Animated.delay(240),
      nudge,
      back,
      nudge,
      back,
    ]);
    run.start();
    return () => run.stop();
  }, [reduceMotion, settle, bob]);
  const settleShift = settle.interpolate({ inputRange: [0, 1], outputRange: [48, 0] });
  const bobShift = bob.interpolate({ inputRange: [0, 1], outputRange: [0, -5] });

  const goToggle = () =>
    scrollRef.current?.scrollTo({ y: toInstructions ? travel : 0, animated: !reduceMotion });

  return (
    <View
      testID={`${testID}-demo-guide`}
      style={styles.page}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        if (width !== box.width || height !== box.height) setBox({ width, height });
      }}
    >
      {full ? <StatusBar style={overStage && video ? 'dark' : 'light'} animated /> : null}

      {/* The stage, behind everything: the video -- or, until it has one, left blank. */}
      <Animated.View
        testID={video ? undefined : `${testID}-blank-stage`}
        pointerEvents="none"
        accessible={!!video}
        accessibilityRole={video ? 'image' : undefined}
        accessibilityLabel={video ? `${title} demonstration` : undefined}
        style={[
          styles.stage,
          {
            height: stageHeight,
            paddingTop: barBottom,
            backgroundColor: stageColor,
            transform: [{ translateY: stageShift }, { scale: stageScale }],
          },
        ]}
      >
        {video ? (
          <ExerciseVideo
            urls={{ video, poster: demo?.poster ?? null }}
            width={box.width}
            height={videoHeight}
            accentColor={accent}
            exerciseName={title}
            loop
            bare
            playAnyway={played}
            active={!covered}
            testID={`${testID}-video`}
          />
        ) : (
          // Until his video's in (Harbir's ask, 2026-12-05): a quiet note that it's on its way,
          // centred in what the panel leaves of the stage.
          <View
            testID={`${testID}-video-coming-soon`}
            accessible
            accessibilityLabel="Demonstration video coming soon"
            style={[styles.soon, { width: box.width, height: videoHeight - PANEL_RADIUS }]}
          >
            <Feather name="video" size={26} color={colors.textMuted} />
            <Text style={styles.soonText}>Video coming soon</Text>
          </View>
        )}
        <Animated.View style={[StyleSheet.absoluteFill, styles.dim, { opacity: dim }]} />
      </Animated.View>

      <Animated.ScrollView
        ref={scrollRef}
        keyboardDismissMode="on-drag"
        testID={`${testID}-scroll`}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        // The bounce at the top stretches the stage; at the foot, the panel's own ground shows.
        contentContainerStyle={styles.scrollContent}
      >
        {/* Where the stage shows through -- and, under Reduce Motion, its one Play. */}
        <View style={[styles.through, { height: panelTop, paddingTop: barBottom }]}>
          {offerPlay ? (
            <Pressable
              testID={`${testID}-play`}
              onPress={() => setPlayed(true)}
              hitSlop={8}
              style={styles.play}
              accessibilityRole="button"
              accessibilityLabel={`Play the ${title} demonstration`}
            >
              <Feather name="play" size={22} color={colors.textPrimary} style={styles.playIcon} />
            </Pressable>
          ) : null}
        </View>
        <Animated.View
          testID={`${testID}-panel`}
          style={[
            styles.panel,
            {
              minHeight: box.height - barBottom,
              paddingBottom: insets.bottom + spacing.xxxl,
              opacity: settle,
              transform: [{ translateY: settleShift }],
            },
          ]}
        >
          <Pressable
            testID={`${testID}-more`}
            onPress={goToggle}
            hitSlop={12}
            style={styles.more}
            accessibilityRole="button"
            accessibilityLabel={toInstructions ? 'Show the instructions' : 'Back to the video'}
          >
            <Animated.View style={{ transform: [{ translateY: bobShift }, { rotate: hintTurn }] }}>
              <Feather name="chevrons-up" size={22} color={accent} />
            </Animated.View>
          </Pressable>

          <View style={styles.titleBlock}>
            <Text
              testID={`${testID}-title`}
              style={styles.title}
              accessibilityRole="header"
              numberOfLines={2}
            >
              {title}
            </Text>
            {variant ? (
              <Text testID={`${testID}-variant`} style={styles.variant}>
                {variant}
              </Text>
            ) : null}
          </View>

          <Pages
            width={box.width}
            accent={accent}
            testID={testID}
            pages={[
              <MuscleGroups
                key="muscles"
                primary={muscles.primary}
                secondary={muscles.secondary}
                sex={sex}
                width={box.width - spacing.xl * 2}
                testID={`${testID}-muscles`}
              />,
              ...(facts.length > 0
                ? [<Setup key="setup" facts={facts} testID={`${testID}-setup`} />]
                : []),
            ]}
          />

          {children}

          <Heading title="Instructions" testID={`${testID}-instructions-heading`} />
          {steps ? (
            <Steps steps={steps} testID={testID} />
          ) : guideError ? (
            <ErrorState testID={`${testID}-error`} message={guideError} onRetry={onRetry} />
          ) : (
            <SkeletonRows testID={`${testID}-loading`} count={4} />
          )}

          {steps && tips.length > 0 ? (
            <>
              <Heading title="Key Tips" testID={`${testID}-tips-heading`} />
              <Cues items={tips} kind="do" testID={`${testID}-tips`} />
            </>
          ) : null}
          {mistakes.length > 0 ? (
            <>
              <Heading title="Common Mistakes" testID={`${testID}-mistakes-heading`} />
              <Cues items={mistakes} kind="avoid" testID={`${testID}-mistakes`} />
            </>
          ) : null}
        </Animated.View>
      </Animated.ScrollView>

      {full ? (
        <>
          {/* The bar's own ground, once the panel's under it. */}
          <Animated.View
            pointerEvents="none"
            style={[styles.barGround, { height: barBottom, opacity: barGround }]}
          />
          <View style={[styles.bar, { paddingTop: insets.top }]} pointerEvents="box-none">
            <BarButton testID={`${testID}-back`} icon="arrow-left" label="Back" onPress={onBack} />
            <View style={styles.barSpacer} pointerEvents="none" />
            {signedIn && exerciseId ? (
              <>
                <BarButton
                  testID={`${testID}-prs`}
                  icon="trending-up"
                  label="PRs"
                  accessibilityLabel={`${title} PRs`}
                  onPress={() => setSheet('prs')}
                />
                <BarButton
                  testID={`${testID}-logs`}
                  icon="book-open"
                  label="Logs"
                  accessibilityLabel={`${title} logs`}
                  onPress={() => setSheet('logs')}
                />
              </>
            ) : null}
          </View>
          {signedIn && exerciseId ? (
            <ExerciseRecordsSheets
              exerciseId={exerciseId}
              exerciseName={title}
              measurementType={guide?.measurementType}
              open={sheet}
              onClose={() => setSheet(null)}
              testID={`${testID}-records`}
            />
          ) : null}
        </>
      ) : null}
    </View>
  );
}

/** A control on the bar over the stage: a dark pill, so it reads on the white and the dark alike. */
function BarButton({
  icon,
  label,
  onPress,
  accessibilityLabel,
  testID,
}: {
  icon: ComponentProps<typeof Feather>['name'];
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
  testID: string;
}) {
  return (
    <Press
      testID={testID}
      onPress={onPress}
      hitSlop={4}
      style={styles.barButton}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
    >
      <Feather name={icon} size={16} color={colors.textPrimary} />
      <Text style={styles.barLabel}>{label}</Text>
    </Press>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  stage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  dim: {
    backgroundColor: colors.background,
  },
  soon: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  soonText: {
    ...typeScale.subhead,
    color: colors.textMuted,
  },
  scrollContent: {
    flexGrow: 1,
  },
  through: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  play: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(colors.background, 0.78),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.glassBorderStrong,
  },
  // The triangle's weight sits left of its box: nudged to look centred.
  playIcon: {
    marginLeft: 3,
  },
  // The dark panel over the stage's foot: its top corners round, a soft shadow up onto the video
  // so it reads as resting on it.
  panel: {
    backgroundColor: colors.background,
    borderTopLeftRadius: PANEL_RADIUS,
    borderTopRightRadius: PANEL_RADIUS,
    borderCurve: 'continuous',
    paddingTop: spacing.xs,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: -6 },
  },
  more: {
    alignSelf: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  titleBlock: {
    paddingHorizontal: spacing.xl,
    gap: spacing.xs,
    marginBottom: spacing.lg,
  },
  title: {
    ...typeScale.largeTitle,
    color: colors.textPrimary,
  },
  variant: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  barGround: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.background,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairlineStrong,
  },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: TOP_BAR - 44,
  },
  barSpacer: {
    flex: 1,
  },
  barButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    height: 44,
    paddingHorizontal: spacing.md + 2,
    borderRadius: radii.pill,
    backgroundColor: withAlpha(colors.background, 0.78),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.glassBorderStrong,
  },
  barLabel: {
    ...typeScale.subhead,
    fontWeight: '600',
    color: colors.textPrimary,
  },
});
