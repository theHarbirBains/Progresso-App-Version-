import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';
import Svg, { Defs, Pattern, Rect } from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton, SecondaryButton } from '../design/Button';
import { haptic } from '../design/haptics';
import { Screen } from '../design/Screen';
import { SkeletonCards } from '../design/Skeleton';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import type { RootStackScreenProps } from '../navigation/types';
import { prCheer, showPrCheer } from '../notifications/reminderScheduler';
import { useReminders } from '../notifications/remindersContext';
import { useProfile } from '../profile/ProfileProvider';
import { useProgressTheme } from '../progress/useProgressTheme';
import {
  STORY_CANVAS,
  STORY_CAPTURE,
  ShareStory,
  type StoryBackground,
} from '../sharing/ShareCard';
import { ShareBackgroundControl } from '../sharing/ShareBackgroundControl';
import { backdropById, defaultBackdrop } from '../sharing/shareBackdrops';
import { SharePhotoFramer } from '../sharing/SharePhotoFramer';
import { fetchShareCardData, type ShareCardData } from '../sharing/shareCardData';
import {
  DEFAULT_SHARE_LOOK,
  readShareLook,
  writeShareLook,
  type ShareLook,
} from '../sharing/shareLook';
import { SHARE_TEMPLATES } from '../sharing/shareTemplates';
import { useSharePhoto } from '../sharing/useSharePhoto';
import { useAppTheme } from '../theme/appThemeContext';
import { FinishMoment } from '../workouts/FinishMoment';

type Props = RootStackScreenProps<'ShareWorkout'>;

/** The room between one template and the next. */
const GAP = spacing.md;
/** How much of the templates either side shows, so it reads as one to swipe through. */
const PEEK = 22;

/** A see-through card's preview: the checks that say so. Never in the image itself. */
function SeeThrough({ width, height }: { width: number; height: number }) {
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height} pointerEvents="none">
      <Defs>
        <Pattern id="checks" width={16} height={16} patternUnits="userSpaceOnUse">
          <Rect width={16} height={16} fill="#8A8A8A" />
          <Rect width={8} height={8} fill="#6E6E6E" />
          <Rect x={8} y={8} width={8} height={8} fill="#6E6E6E" />
        </Pattern>
      </Defs>
      <Rect width={width} height={height} fill="url(#checks)" />
    </Svg>
  );
}

// A finished workout as a story image (9:16) for Instagram, TikTok and the like (Harbir's
// redesign, 2026-12-03): its templates side by side to swipe through -- the one in the middle is
// the one shared -- with a dot each under them, then what it sits on (the theme's photo, your own
// or see-through), then Share (the one filled button), which opens the system share sheet, and
// Save to Photos. Each story is laid out at its one size (360x640pt, captured at 1080x1920), so
// the image never depends on the phone -- only the previews are scaled. The template and
// background chosen are kept on the phone for next time. The image is made on the phone and only
// leaves through the share sheet or into the person's own Photos -- nothing is uploaded. Opened as
// the workout is finished, a new PR in it is cheered with a notification ("KEEP GOING, HARBIR!"),
// when PR Cheers is on; the achievements it earned wait until this page is left
// (AchievementUnlockHost).
export function ShareWorkoutScreen({ route, navigation }: Props) {
  const { workoutId, justFinished = false } = route.params;
  const { profile } = useProfile();
  const reminders = useReminders();
  const cheered = useRef(false);
  const { user, session } = useAuth();
  const userId = user?.id ?? '';
  const accessToken = session?.access_token;
  const { theme, weightUnit } = useProgressTheme();
  const { theme: appTheme } = useAppTheme();

  // One story a template; the one in view is captured.
  const storyRefs = useRef<(ViewInstance | null)[]>([]);
  const scrollRef = useRef<ScrollViewInstance>(null);

  const [cardData, setCardData] = useState<ShareCardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  // The room above the controls: the previews fill it.
  const [stage, setStage] = useState<{ width: number; height: number } | null>(null);

  const [look, setLook] = useState<ShareLook>(DEFAULT_SHARE_LOOK);
  const [lookRead, setLookRead] = useState(false);
  const index = Math.max(
    0,
    SHARE_TEMPLATES.findIndex((template) => template.id === look.template),
  );

  const [busy, setBusy] = useState<'share' | 'save' | null>(null);
  // A workout just finished: the finish moment plays over the page first (Harbir's pick) -- and
  // gives way at once if the workout can't be read, so the error and Retry show.
  const [finishing, setFinishing] = useState(justFinished);
  useEffect(() => {
    if (loadError) setFinishing(false);
  }, [loadError]);

  const sharePhoto = useSharePhoto(userId, profile?.avatarUrl ?? null);
  // Which photo each template has drawn, so a story is never captured before it -- and the photos
  // that couldn't be drawn, which are never tried again on this page.
  const [drawn, setDrawn] = useState<Record<number, string>>({});
  const [unloadable, setUnloadable] = useState<ReadonlySet<string>>(new Set());
  const [actionError, setActionError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  // Adjust Photo: where Your Photo sits in the card.
  const [adjusting, setAdjusting] = useState(false);

  // Read the look kept on the phone as the page opens.
  useEffect(() => {
    if (!userId) return;
    let live = true;
    void readShareLook(userId).then((kept) => {
      if (!live) return;
      setLook(kept);
      setLookRead(true);
    });
    return () => {
      live = false;
    };
  }, [userId]);

  const changeLook = useCallback(
    (next: Partial<ShareLook>) => {
      setLook((previous) => {
        const merged = { ...previous, ...next };
        if (userId) void writeShareLook(userId, merged);
        return merged;
      });
      setSaved(false);
    },
    [userId],
  );

  // What the stories sit on. Your Photo without a photo that can be drawn is the background chosen
  // -- with none chosen, the theme's own photo where it's one of the six.
  const photoFailed =
    look.background === 'photo' &&
    sharePhoto.photo !== null &&
    unloadable.has(sharePhoto.photo.key);
  const backdropId = look.backdrop ?? defaultBackdrop(appTheme);
  const background = useMemo<StoryBackground>(() => {
    if (look.background === 'clear') return { kind: 'clear', key: 'clear' };
    if (look.background === 'photo' && sharePhoto.photo && !photoFailed) {
      return { kind: 'photo', key: sharePhoto.photo.key, photo: sharePhoto.photo };
    }
    const backdrop = backdropById(backdropId);
    return backdrop.kind === 'photo'
      ? { kind: 'theme', key: `backdrop:${backdrop.id}`, source: backdrop.photo }
      : { kind: 'design', key: `design:${backdrop.id}`, design: backdrop.id };
  }, [look.background, sharePhoto.photo, photoFailed, backdropId]);

  // Drawn -- or never to be (the card is then captured on the app's plain ground). A design is
  // drawn with the card.
  const backgroundReady =
    background.kind === 'clear' ||
    background.kind === 'design' ||
    drawn[index] === background.key ||
    unloadable.has(background.key);
  const waiting = !backgroundReady || sharePhoto.picking || sharePhoto.resolving;

  const load = useCallback(async () => {
    if (!userId || !accessToken) return;
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchShareCardData(workoutId, userId);
      setCardData(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load workout');
    } finally {
      setLoading(false);
    }
  }, [workoutId, userId, accessToken]);

  useEffect(() => {
    load();
  }, [load]);

  // Once, as the finished workout's figures arrive -- the PR labels are worked out with them.
  useEffect(() => {
    if (!justFinished || !cardData || cheered.current) return;
    if (!reminders.active || !reminders.settings?.prCheers.on) return;
    cheered.current = true;
    const firstName = profile?.displayName?.trim().split(/\s+/)[0] || null;
    const cheer = prCheer(firstName, cardData.workoutName, cardData.topSets, weightUnit);
    if (cheer) void showPrCheer(cheer);
  }, [justFinished, cardData, reminders.active, reminders.settings, profile, weightUnit]);

  // Each preview as big as the room allows: the full height, or the width less a peek either side.
  const previewWidth = stage
    ? Math.min(
        stage.width - 2 * (PEEK + GAP),
        (stage.height * STORY_CANVAS.width) / STORY_CANVAS.height,
      )
    : 0;
  const scale = previewWidth / STORY_CANVAS.width;
  const previewHeight = STORY_CANVAS.height * scale;
  const pitch = previewWidth + GAP;
  const sideInset = stage ? (stage.width - previewWidth) / 2 : 0;

  // On the template kept from last time, once the stage is measured and the look read.
  const placed = useRef(false);
  useEffect(() => {
    if (placed.current || !stage || !lookRead || !cardData || pitch <= 0) return;
    placed.current = true;
    scrollRef.current?.scrollTo({ x: index * pitch, animated: false });
  }, [stage, lookRead, cardData, pitch, index]);

  function handleStageLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    setStage({ width, height });
  }

  function handleScrollEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (pitch <= 0) return;
    const landed = Math.min(
      SHARE_TEMPLATES.length - 1,
      Math.max(0, Math.round(event.nativeEvent.contentOffset.x / pitch)),
    );
    if (landed !== index) {
      haptic('selection');
      changeLook({ template: SHARE_TEMPLATES[landed]!.id });
    }
  }

  /** The story in view as a 1080x1920 PNG on the phone -- see-through where it's see-through. */
  async function captureStory(): Promise<string> {
    const story = storyRefs.current[index];
    if (!story) throw new Error('The card is not ready yet');
    return captureRef(story, { ...STORY_CAPTURE, format: 'png', quality: 1 });
  }

  async function handleShare() {
    setActionError(null);
    setSaved(false);
    setBusy('share');
    try {
      const uri = await captureStory();
      if (!(await Sharing.isAvailableAsync())) {
        setActionError('Sharing is not available on this device.');
        return;
      }
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
    } catch (err) {
      // Covers real capture/share failures. Neither iOS nor Android reject
      // shareAsync's promise on a plain user dismissal of the share sheet,
      // so anything that does land here is a genuine failure, not a cancel.
      setActionError(err instanceof Error ? err.message : 'Failed to share workout');
    } finally {
      setBusy(null);
    }
  }

  // Saved into the person's own Photos, asking first. Full access is asked for (not add-only):
  // the photo-library wording every build already carries covers it, so it can never be missing.
  async function handleSave() {
    setActionError(null);
    setSaved(false);
    setBusy('save');
    try {
      let permission = await MediaLibrary.getPermissionsAsync(false);
      if (!permission.granted && permission.canAskAgain) {
        permission = await MediaLibrary.requestPermissionsAsync(false);
      }
      if (!permission.granted) {
        setActionError('Allow Progresso to use Photos in iPhone Settings to save the card.');
        return;
      }
      await MediaLibrary.saveToLibraryAsync(await captureStory());
      setSaved(true);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save the card');
    } finally {
      setBusy(null);
    }
  }

  const header = (
    <AppHeader
      title="Share Workout"
      // Sharing slides up as a short task (navigationTransitions.ts), so it
      // closes rather than going back.
      leftAction={{
        icon: 'x',
        onPress: () => navigation.goBack(),
        accessibilityLabel: 'Close',
        testID: 'share-workout-close',
      }}
    />
  );

  // The finish moment plays over whatever the page is showing -- it starts as the page opens,
  // and its totals roll in once the saved workout is read.
  const moment = finishing ? (
    <FinishMoment
      testID="finish-moment"
      totals={cardData}
      weightUnit={weightUnit}
      onDone={() => setFinishing(false)}
    />
  ) : null;

  if (loading) {
    return (
      <View style={styles.page}>
        <Screen scroll={false} header={header}>
          <SkeletonCards testID="share-workout-loading" heights={[480]} />
        </Screen>
        {moment}
      </View>
    );
  }

  if (loadError || !cardData) {
    return (
      <Screen scroll={false} header={header}>
        <Text testID="share-workout-load-error" style={styles.errorText}>
          {loadError ?? 'Failed to load workout'}
        </Text>
        <SecondaryButton testID="share-workout-retry" label="Retry" onPress={load} />
      </Screen>
    );
  }

  return (
    <View style={styles.page}>
      <Screen scroll={false} padded={false} contentContainerStyle={styles.content} header={header}>
        <View testID="share-card-stage" style={styles.stage} onLayout={handleStageLayout}>
          {/* Drawn from the start (each photo starts loading), shown once the room is measured. */}
          <View style={[styles.stage, { opacity: stage ? 1 : 0 }]}>
            <ScrollView
              keyboardDismissMode="on-drag"
              ref={scrollRef}
              testID="share-templates"
              horizontal
              showsHorizontalScrollIndicator={false}
              snapToInterval={pitch}
              decelerationRate="fast"
              disableIntervalMomentum
              contentContainerStyle={{ paddingHorizontal: sideInset, gap: GAP }}
              onMomentumScrollEnd={handleScrollEnd}
              accessibilityLabel="Templates"
            >
              {SHARE_TEMPLATES.map((template, i) => (
                // Scales the preview only: the story inside keeps its own size, so the captured
                // image is the same on every phone.
                <View
                  key={template.id}
                  testID={`share-template-${template.id}`}
                  accessibilityLabel={`${template.name} template, ${i + 1} of ${
                    SHARE_TEMPLATES.length
                  }`}
                  accessibilityState={{ selected: i === index }}
                  style={[styles.preview, { width: previewWidth, height: previewHeight }]}
                >
                  {background.kind === 'clear' ? (
                    <SeeThrough width={previewWidth} height={previewHeight} />
                  ) : null}
                  <View
                    style={{
                      position: 'absolute',
                      left: (previewWidth - STORY_CANVAS.width) / 2,
                      top: (previewHeight - STORY_CANVAS.height) / 2,
                      transform: [{ scale }],
                    }}
                  >
                    <ShareStory
                      storyRef={(view) => {
                        storyRefs.current[i] = view;
                      }}
                      template={template.id}
                      data={cardData}
                      weightUnit={weightUnit}
                      background={background}
                      accent={theme.accent}
                      onAccent={theme.onAccent}
                      onBackgroundLoad={(key) =>
                        setDrawn((previous) => ({ ...previous, [i]: key }))
                      }
                      onBackgroundError={(key) =>
                        setUnloadable((previous) => new Set(previous).add(key))
                      }
                    />
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>

        {/* A dot a template, the one in the middle filled (never a longer pill). */}
        <View
          testID="share-template-dots"
          style={styles.dots}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {SHARE_TEMPLATES.map((template, i) => (
            <View
              key={template.id}
              testID={`share-template-dot-${i}`}
              style={[styles.dot, i === index && styles.dotCurrent]}
            />
          ))}
        </View>

        <View style={styles.actions}>
          <ShareBackgroundControl
            background={look.background}
            onChange={(next) => changeLook({ background: next })}
            state={sharePhoto}
            backdrop={backdropId}
            onBackdrop={(next) => changeLook({ backdrop: next })}
            onAdjust={() => setAdjusting(true)}
            accentColor={theme.accent}
            onAccentColor={theme.onAccent}
            disabled={busy !== null}
          />
          {sharePhoto.error ? (
            <Text testID="share-photo-error" style={styles.actionError}>
              {sharePhoto.error}
            </Text>
          ) : photoFailed ? (
            <Text testID="share-photo-failed" style={styles.actionNote}>
              {"Your photo couldn't be loaded, so the card sits on its background."}
            </Text>
          ) : null}
          <PrimaryButton
            testID="share-workout-share"
            label="Share"
            loading={busy === 'share'}
            disabled={busy !== null || waiting}
            onPress={handleShare}
            accentColor={theme.accent}
            onAccentColor={theme.onAccent}
          />
          <SecondaryButton
            testID="share-workout-save"
            label={saved ? 'Saved to Photos' : 'Save to Photos'}
            icon={saved ? 'check' : 'download'}
            loading={busy === 'save'}
            disabled={busy !== null || waiting}
            onPress={handleSave}
          />
          {actionError ? (
            <Text testID="share-workout-share-error" style={styles.actionError}>
              {actionError}
            </Text>
          ) : null}
        </View>
      </Screen>
      {sharePhoto.photo?.size && cardData ? (
        <SharePhotoFramer
          visible={adjusting}
          photo={sharePhoto.photo}
          // The card in view, over the photo as it's being framed.
          renderStory={(photo) => (
            <ShareStory
              template={SHARE_TEMPLATES[index]!.id}
              data={cardData}
              weightUnit={weightUnit}
              background={{ kind: 'photo', key: photo.key, photo }}
              accent={theme.accent}
              onAccent={theme.onAccent}
              testID="share-photo-framer-card"
            />
          )}
          accentColor={theme.accent}
          onAccentColor={theme.onAccent}
          onDone={(frame) => {
            sharePhoto.adjust(frame);
            setAdjusting(false);
          }}
          onClose={() => setAdjusting(false)}
        />
      ) : null}
      {moment}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  content: {
    flex: 1,
    gap: spacing.md,
    paddingBottom: spacing.lg,
  },
  // Takes whatever height is left above the controls; the previews are scaled to fit it.
  stage: {
    flex: 1,
    justifyContent: 'center',
  },
  preview: {
    borderRadius: radii.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.textMuted,
  },
  dotCurrent: {
    backgroundColor: colors.textPrimary,
  },
  actions: {
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  errorText: {
    ...typeScale.callout,
    color: colors.destructive,
    textAlign: 'center',
  },
  actionError: {
    ...typeScale.callout,
    color: colors.destructive,
    textAlign: 'center',
  },
  actionNote: {
    ...typeScale.callout,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
