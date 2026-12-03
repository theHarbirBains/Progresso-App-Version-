import { Feather } from '@expo/vector-icons';
import { useRef } from 'react';
import { Animated, Easing, StyleSheet, TouchableOpacity, View } from 'react-native';
import { haptic } from '../design/haptics';
import { Text } from '../design/Text';
import { colors, minTouchTarget, spacing, typeScale } from '../design/theme';
import type { SocialSummary } from '../lib/socialApi';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';

const HEART = 20;
/** The little burst a like gives off: this many sparks, flying this far from the heart. */
const SPARKS = 6;
const SPARK_REACH = 15;
const SPARK = 4;

/**
 * A workout's likes and comments, under its card: a heart (the accent, once you've liked it)
 * with how many liked it, and a speech bubble with how many comments -- each a full 44pt target.
 * The heart likes or unlikes; the bubble opens the workout at its comments.
 *
 * A like pops (Harbir's pick for Feed): the heart springs up and back with a little bounce,
 * sparks in the accent burst from it, and a light tap is felt, all on the same frame as the tap.
 * Unliking just settles the heart back, with a softer tick. Under Reduce Motion the heart
 * simply changes; the haptics stay.
 */
export function WorkoutSocialBar({
  summary,
  onToggleLike,
  onComments,
  accentColor,
  testID,
}: {
  summary: SocialSummary;
  onToggleLike: () => void;
  onComments: () => void;
  accentColor: string;
  testID: string;
}) {
  const { likeCount, commentCount, likedByMe } = summary;
  const reduceMotion = useReduceMotionPreference();
  const scale = useRef(new Animated.Value(1)).current;
  const burst = useRef(new Animated.Value(0)).current;

  function toggleLike() {
    const liking = !likedByMe;
    haptic(liking ? 'light' : 'selection');
    if (!reduceMotion) {
      scale.stopAnimation();
      burst.stopAnimation();
      if (liking) {
        burst.setValue(0);
        Animated.parallel([
          Animated.sequence([
            Animated.timing(scale, {
              toValue: 1.35,
              duration: 110,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            // A tap with momentum earns a little bounce on the way back.
            Animated.spring(scale, {
              toValue: 1,
              friction: 4,
              tension: 160,
              useNativeDriver: true,
            }),
          ]),
          Animated.timing(burst, {
            toValue: 1,
            duration: 520,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]).start(() => burst.setValue(0));
      } else {
        Animated.sequence([
          Animated.timing(scale, { toValue: 0.86, duration: 80, useNativeDriver: true }),
          Animated.spring(scale, { toValue: 1, friction: 9, tension: 160, useNativeDriver: true }),
        ]).start();
      }
    }
    onToggleLike();
  }

  return (
    <View testID={testID} style={styles.bar}>
      <TouchableOpacity
        testID={`${testID}-like`}
        style={styles.action}
        onPress={toggleLike}
        accessibilityRole="button"
        accessibilityLabel={likedByMe ? 'Unlike' : 'Like'}
        accessibilityState={{ selected: likedByMe }}
        accessibilityHint={`${likeCount} ${likeCount === 1 ? 'like' : 'likes'}`}
      >
        <View style={styles.heart}>
          {Array.from({ length: SPARKS }, (_, i) => {
            const angle = (i / SPARKS) * 2 * Math.PI - Math.PI / 2;
            return (
              <Animated.View
                key={i}
                testID={`${testID}-like-spark-${i}`}
                pointerEvents="none"
                style={[
                  styles.spark,
                  {
                    backgroundColor: accentColor,
                    opacity: burst.interpolate({
                      inputRange: [0, 0.15, 1],
                      outputRange: [0, 1, 0],
                    }),
                    transform: [
                      {
                        translateX: burst.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, Math.cos(angle) * SPARK_REACH],
                        }),
                      },
                      {
                        translateY: burst.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, Math.sin(angle) * SPARK_REACH],
                        }),
                      },
                      {
                        scale: burst.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }),
                      },
                    ],
                  },
                ]}
              />
            );
          })}
          <Animated.View style={{ transform: [{ scale }] }}>
            <Feather
              name="heart"
              size={HEART}
              color={likedByMe ? accentColor : colors.textSecondary}
            />
          </Animated.View>
        </View>
        <Text
          testID={`${testID}-like-count`}
          style={[styles.count, likedByMe ? { color: accentColor } : null]}
        >
          {likeCount}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        testID={`${testID}-comments`}
        style={styles.action}
        onPress={onComments}
        accessibilityRole="button"
        accessibilityLabel={`${commentCount} ${commentCount === 1 ? 'comment' : 'comments'}, open`}
      >
        <Feather name="message-circle" size={20} color={colors.textSecondary} />
        <Text testID={`${testID}-comment-count`} style={styles.count}>
          {commentCount}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    gap: spacing.lg,
    marginTop: spacing.sm,
    marginLeft: -spacing.sm,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: minTouchTarget,
    minWidth: minTouchTarget,
    paddingHorizontal: spacing.sm,
  },
  // The heart's own square: the sparks start from its middle.
  heart: {
    width: HEART,
    height: HEART,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spark: {
    position: 'absolute',
    left: HEART / 2 - SPARK / 2,
    top: HEART / 2 - SPARK / 2,
    width: SPARK,
    height: SPARK,
    borderRadius: SPARK / 2,
  },
  count: {
    ...typeScale.callout,
    color: colors.textSecondary,
  },
});
