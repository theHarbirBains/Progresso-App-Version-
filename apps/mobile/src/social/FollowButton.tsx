import { useEffect, useRef } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { PrimaryButton, SecondaryButton } from '../design/Button';
import { haptic } from '../design/haptics';
import type { FollowStatus } from '../lib/followsApi';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { springs } from '../design/motion';

/** How long after a tap a change of status still counts as that tap's answer. */
const ANSWER_WINDOW_MS = 15_000;

/**
 * Follow, Requested or Following, by where you stand with someone -- the same small buttons Find
 * People always used. Follow sends a request; Requested cancels it; Following unfollows.
 *
 * The follow morph (Harbir's pick for section 6): when a tap's answer comes back, the button
 * changes in place -- Follow in the accent to Requested or Following outlined, or back -- with a
 * quick spring and a light tap, all three the same width so nothing beside it moves. A change
 * nobody tapped for (the list read again) just changes. Under Reduce Motion it just changes too;
 * the tap stays.
 *
 * `followLabel` names the follow ("Follow Back"); with no `onUnfollow`, Requested and Following
 * only say where things stand (a notification's Follow Back).
 */
export function FollowButton({
  status,
  loading,
  onFollow,
  onUnfollow,
  testID,
  size = 'sm',
  followLabel = 'Follow',
}: {
  status: FollowStatus;
  loading?: boolean;
  onFollow: () => void;
  onUnfollow?: () => void;
  testID: string;
  size?: 'sm' | 'md';
  followLabel?: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const pop = useRef(new Animated.Value(1)).current;
  const shown = useRef(status);
  // When this button was last tapped, so only a tap's own answer morphs.
  const tappedAt = useRef(0);

  useEffect(() => {
    if (shown.current === status) return;
    shown.current = status;
    if (Date.now() - tappedAt.current > ANSWER_WINDOW_MS) return;
    tappedAt.current = 0;
    haptic('light');
    if (reduceMotion) return;
    pop.setValue(0);
    Animated.spring(pop, {
      toValue: 1,
      ...springs.pop,
      useNativeDriver: true,
    }).start();
  }, [status, reduceMotion, pop]);

  const tapped = (action: () => void) => () => {
    tappedAt.current = Date.now();
    action();
  };

  const morph = {
    opacity: pop.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }),
    transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] }) }],
  };

  return (
    <Animated.View
      testID={`${testID}-morph`}
      style={[size === 'sm' ? styles.small : styles.medium, morph]}
    >
      {status === 'accepted' || status === 'pending' ? (
        <SecondaryButton
          testID={`${testID}-${status === 'accepted' ? 'following' : 'requested'}`}
          label={status === 'accepted' ? 'Following' : 'Requested'}
          size={size}
          loading={loading}
          disabled={!onUnfollow}
          onPress={onUnfollow ? tapped(onUnfollow) : () => {}}
        />
      ) : (
        <PrimaryButton
          testID={`${testID}-follow`}
          label={followLabel}
          size={size}
          loading={loading}
          onPress={tapped(onFollow)}
        />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Wide enough for "Following" and "Requested", so Follow is the same width and the morph
  // happens in place.
  small: {
    minWidth: 104,
  },
  medium: {
    minWidth: 120,
  },
});
