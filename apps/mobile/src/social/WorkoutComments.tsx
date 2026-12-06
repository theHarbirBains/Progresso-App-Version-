import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Animated, StyleSheet, View, type TextInputInstance } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { Avatar, nameInitial } from '../design/Avatar';
import { RankFramed } from './RankFrame';
import { BottomSheet } from '../design/BottomSheet';
import { PrimaryButton } from '../design/Button';
import { ErrorState } from '../design/ErrorState';
import { haptic } from '../design/haptics';
import { IconButton } from '../design/IconButton';
import { ListRow } from '../design/ListRow';
import { Part } from '../design/Part';
import { SkeletonRows } from '../design/Skeleton';
import { Text } from '../design/Text';
import { TextInput } from '../design/TextInput';
import { colors, fonts, minTouchTarget, spacing, typeScale } from '../design/theme';
import type { FollowUser } from '../lib/followsApi';
import {
  deleteComment,
  getWorkoutSocial,
  likeWorkout,
  postComment,
  unlikeWorkout,
  type WorkoutComment,
  type WorkoutSocial,
} from '../lib/api';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { formatCardDate } from '../workouts/workoutFormat';
import { LikeHeart, useLikePop } from './LikeHeart';
import { personLabel } from './PeopleList';
import { PersonActionsSheet } from './PersonActionsSheet';
import { Press } from '../design/Press';

/** The longest comment (the database's own limit). */
export const COMMENT_MAX = 500;

/** "Liked by Sam", "Liked by Sam and Jo", "Liked by Sam and 3 others". */
export function likedByLine(likers: FollowUser[], likeCount: number): string | null {
  if (likeCount === 0 || likers.length === 0) return null;
  const first = personLabel(likers[0]!).title;
  if (likeCount === 1) return `Liked by ${first}`;
  if (likeCount === 2 && likers[1]) return `Liked by ${first} and ${personLabel(likers[1]).title}`;
  return `Liked by ${first} and ${likeCount - 1} others`;
}

/**
 * A finished workout's likes and comments, on its own page: a heart to like it (the accent once
 * you have) with who liked it -- tap for everyone -- then the comments, oldest first, each with
 * its writer (opening their profile), when, and a "..." to delete it (yours, or any on your
 * workout) or report it (someone else's), and a box to add one. Read when the page opens and
 * after each change; nothing from someone blocked either way shows.
 *
 * Meet Day (section 6): a part of the page on a hairline, no card. The heart pops as Feed's does
 * (`LikeHeart`), and a comment you send lands -- springing into place with a light tap -- then
 * `onPosted` lets the page bring it into view.
 */
export function WorkoutComments({
  workoutId,
  accentColor,
  onAccentColor,
  onOpenPerson,
  onPosted,
  inSheet = false,
  testID = 'workout-comments',
}: {
  workoutId: string;
  accentColor: string;
  onAccentColor: string;
  onOpenPerson: (userId: string) => void;
  /** After a comment you sent has landed on the page: the page can bring it into view. */
  onPosted?: () => void;
  /**
   * In the comment sheet (CommentsSheet): just the comments and the box, ready to type -- the
   * likes stay on the card, and the sheet's own header names it.
   */
  inSheet?: boolean;
  testID?: string;
}) {
  const { user, session } = useAuth();
  const me = user?.id ?? '';
  const accessToken = session?.access_token;
  const [social, setSocial] = useState<WorkoutSocial | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [likersOpen, setLikersOpen] = useState(false);
  const [reporting, setReporting] = useState<WorkoutComment | null>(null);
  // The comments you just sent, landing: they spring into place.
  const [landing, setLanding] = useState<ReadonlySet<string>>(new Set());
  const likePop = useLikePop();
  // In the sheet, the box is ready to type in as soon as the comments are in -- once.
  const inputRef = useRef<TextInputInstance>(null);
  const focused = useRef(false);
  const ready = social !== null;
  useEffect(() => {
    if (!inSheet || !ready || focused.current) return;
    focused.current = true;
    inputRef.current?.focus();
  }, [inSheet, ready]);

  const load = useCallback(async (): Promise<WorkoutSocial | null> => {
    if (!accessToken) return null;
    try {
      const next = await getWorkoutSocial(accessToken, workoutId);
      setSocial(next);
      setError(null);
      return next;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load likes and comments');
      return null;
    }
  }, [accessToken, workoutId]);

  // Once a sent comment is on the page, the page may bring it into view.
  useEffect(() => {
    if (landing.size > 0) onPosted?.();
    // Only when a comment lands.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landing]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleLike() {
    if (!accessToken || !social) return;
    const liking = !social.likedByMe;
    likePop.pop(liking);
    // Shown at once; put back if it doesn't save.
    setSocial({
      ...social,
      likedByMe: liking,
      likeCount: social.likeCount + (liking ? 1 : -1),
    });
    try {
      if (liking) await likeWorkout(accessToken, workoutId);
      else await unlikeWorkout(accessToken, workoutId);
      await load();
    } catch {
      setSocial(social);
    }
  }

  async function send() {
    const body = draft.trim();
    if (!accessToken || !body || sending) return;
    setSending(true);
    const before = new Set(social?.comments.map((comment) => comment.id) ?? []);
    try {
      await postComment(accessToken, workoutId, body);
      setDraft('');
      const next = await load();
      // Comment lands (Harbir's pick): yours springs into place, with a light tap.
      const landed = (next?.comments ?? [])
        .filter((comment) => !before.has(comment.id) && comment.user.id === me)
        .map((comment) => comment.id);
      if (landed.length > 0) {
        haptic('light');
        setLanding(new Set(landed));
      }
    } catch (err) {
      Alert.alert('Comment not posted', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setSending(false);
    }
  }

  function commentActions(comment: WorkoutComment) {
    const buttons: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [];
    if (comment.canDelete) {
      buttons.push({
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          if (!accessToken) return;
          deleteComment(accessToken, comment.id)
            .then(load)
            .catch((err: unknown) =>
              Alert.alert(
                'Comment not deleted',
                err instanceof Error ? err.message : 'Please try again.',
              ),
            );
        },
      });
    }
    if (comment.user.id !== me) {
      buttons.push({ text: 'Report', onPress: () => setReporting(comment) });
    }
    buttons.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert('Comment', undefined, buttons);
  }

  if (error && !social) {
    return <ErrorState testID={`${testID}-error`} message={error} onRetry={() => void load()} />;
  }
  if (!social) return <SkeletonRows testID={`${testID}-loading`} count={2} />;

  const likedBy = likedByLine(social.likers, social.likeCount);

  return (
    <Part
      testID={testID}
      first={inSheet}
      title={
        inSheet
          ? undefined
          : social.comments.length > 0
            ? `${social.comments.length} ${social.comments.length === 1 ? 'Comment' : 'Comments'}`
            : 'Comments'
      }
    >
      {inSheet ? null : (
        <View style={styles.likeRow}>
          <Press
            testID={`${testID}-like`}
            style={styles.likeButton}
            onPress={() => void toggleLike()}
            accessibilityRole="button"
            accessibilityLabel={social.likedByMe ? 'Unlike' : 'Like'}
            accessibilityState={{ selected: social.likedByMe }}
          >
            <LikeHeart
              liked={social.likedByMe}
              accentColor={accentColor}
              size={22}
              pop={likePop}
              sparkTestID={`${testID}-like-spark`}
            />
          </Press>
          {likedBy ? (
            <Press
              testID={`${testID}-liked-by`}
              style={styles.likedBy}
              onPress={() => setLikersOpen(true)}
              accessibilityRole="button"
              accessibilityHint="Shows everyone who liked it"
            >
              <Text style={styles.likedByText} numberOfLines={1}>
                {likedBy}
              </Text>
            </Press>
          ) : (
            <Text style={styles.muted}>Be the first to like it</Text>
          )}
        </View>
      )}

      {social.comments.length === 0 ? (
        <Text testID={`${testID}-none`} style={styles.muted}>
          No comments yet.
        </Text>
      ) : (
        <View>
          {social.comments.map((comment, index) => {
            const { title } = personLabel(comment.user);
            return (
              <Landing key={comment.id} landing={landing.has(comment.id)}>
                <View
                  testID={`${testID}-comment-${comment.id}`}
                  style={[styles.comment, index > 0 && styles.commentDivider]}
                >
                  <Press
                    onPress={() => onOpenPerson(comment.user.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`${title}, open profile`}
                  >
                    <RankFramed peak={comment.user.rankPeak} size={32}>
                      <Avatar
                        uri={comment.user.avatarUrl}
                        initial={nameInitial(title)}
                        size={32}
                        iconSize={16}
                        iconColor={colors.textSecondary}
                        circle
                      />
                    </RankFramed>
                  </Press>
                  <View style={styles.commentBody}>
                    <Text style={styles.commentMeta} numberOfLines={1}>
                      <Text style={styles.commentName}>{title}</Text>
                      {`  ${formatCardDate(comment.createdAt)}`}
                    </Text>
                    <Text
                      testID={`${testID}-comment-${comment.id}-body`}
                      style={styles.commentText}
                    >
                      {comment.body}
                    </Text>
                  </View>
                  {comment.canDelete || comment.user.id !== me ? (
                    <IconButton
                      testID={`${testID}-comment-${comment.id}-more`}
                      icon="more-horizontal"
                      onPress={() => commentActions(comment)}
                      accessibilityLabel={`More options for ${title}'s comment`}
                      color={colors.textMuted}
                    />
                  ) : null}
                </View>
              </Landing>
            );
          })}
        </View>
      )}

      <View style={styles.composer}>
        <View style={styles.composerInput}>
          <TextInput
            testID={`${testID}-input`}
            placeholder="Add a comment"
            accessibilityLabel="Add a comment"
            inputRef={inputRef}
            value={draft}
            onChangeText={setDraft}
            multiline
            maxLength={COMMENT_MAX}
          />
        </View>
        <PrimaryButton
          testID={`${testID}-send`}
          label="Post"
          size="sm"
          loading={sending}
          disabled={draft.trim().length === 0}
          onPress={() => void send()}
          accentColor={accentColor}
          onAccentColor={onAccentColor}
        />
      </View>

      <BottomSheet
        swipeToDismiss
        visible={likersOpen}
        onClose={() => setLikersOpen(false)}
        testID={`${testID}-likers`}
      >
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Likes</Text>
          <View>
            {social.likers.map((liker, index) => {
              const { title, subtitle } = personLabel(liker);
              return (
                <ListRow
                  key={liker.id}
                  testID={`${testID}-liker-${liker.id}`}
                  style={index > 0 ? styles.commentDivider : undefined}
                  leading={
                    <RankFramed peak={liker.rankPeak} size={36}>
                      <Avatar
                        uri={liker.avatarUrl}
                        initial={nameInitial(title)}
                        size={36}
                        iconSize={16}
                        iconColor={colors.textSecondary}
                        circle
                      />
                    </RankFramed>
                  }
                  title={title}
                  subtitle={subtitle}
                  onPress={() => {
                    setLikersOpen(false);
                    onOpenPerson(liker.id);
                  }}
                />
              );
            })}
          </View>
        </View>
      </BottomSheet>

      <PersonActionsSheet
        person={reporting?.user ?? null}
        commentId={reporting?.id}
        onClose={() => setReporting(null)}
        onBlocked={() => {
          setReporting(null);
          void load();
        }}
      />
    </Part>
  );
}

/**
 * A comment you just sent, landing (Harbir's pick): it springs up into its place. Any other
 * comment is simply there; under Reduce Motion so is yours.
 */
function Landing({ landing, children }: { landing: boolean; children: ReactNode }) {
  const reduceMotion = useReduceMotionPreference();
  const arrive = useRef(new Animated.Value(landing && !reduceMotion ? 0 : 1)).current;
  useEffect(() => {
    if (!landing || reduceMotion) {
      arrive.setValue(1);
      return;
    }
    Animated.spring(arrive, {
      toValue: 1,
      stiffness: 260,
      damping: 22,
      mass: 1,
      useNativeDriver: true,
    }).start();
  }, [landing, reduceMotion, arrive]);
  return (
    <Animated.View
      testID={landing ? 'comment-landing' : undefined}
      style={{
        opacity: arrive,
        transform: [
          { translateY: arrive.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) },
          { scale: arrive.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

// Meet Day (section 6): a part of the workout's page on a hairline, no card -- the heart and who
// liked it, the comments on hairlines, the box to add one.
const styles = StyleSheet.create({
  likeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  likeButton: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -spacing.md,
  },
  likedBy: {
    flex: 1,
    minHeight: minTouchTarget,
    justifyContent: 'center',
  },
  likedByText: {
    ...typeScale.subhead,
    color: colors.textPrimary,
  },
  muted: {
    ...typeScale.subhead,
    color: colors.textMuted,
  },
  comment: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  commentDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  commentBody: {
    flex: 1,
    gap: 2,
  },
  commentMeta: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  commentName: {
    ...typeScale.footnote,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
  },
  commentText: {
    ...typeScale.subhead,
    color: colors.textPrimary,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  composerInput: {
    flex: 1,
  },
  sheet: {
    gap: spacing.sm,
    padding: spacing.lg,
  },
  sheetTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
});
