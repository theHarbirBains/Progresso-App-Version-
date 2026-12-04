import { useEffect, useState } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import { Image } from 'expo-image';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { Text } from './Text';
import { colors, typeScale } from './theme';
import { Feather } from '@expo/vector-icons';

interface Props {
  /** The profile picture URL, or null/undefined to show the existing fallback. */
  uri?: string | null;
  /** Pre-computed initial letter (e.g. displayName's first char) shown when there's no picture. Null falls back to the person icon. */
  initial: string | null;
  /** Exact pixel size of the square/circular image -- every call site passes its own existing avatar container's size so the fallback path renders identically to before. */
  size: number;
  iconSize: number;
  iconColor: string;
  initialStyle?: StyleProp<TextStyle>;
  /**
   * With no picture, a circle of `size` holding the initial (or the person icon), so a row lines up
   * the same with or without one -- for a call site with no circle of its own (Feed's cards).
   */
  circle?: boolean;
  testID?: string;
}

/**
 * The letter a person's picture falls back to: the first of their name, or of their username
 * without its "@" ("@sam" is "S"), upper-cased; null with neither, for the person icon.
 */
export function nameInitial(name: string | null | undefined): string | null {
  const first = Array.from((name ?? '').replace(/^[\s@]+/, ''))[0];
  return first ? first.toUpperCase() : null;
}

/** How long a photo takes to fade in once it arrives. */
export const IMAGE_FADE_MS = 180;

/**
 * A profile picture or its fallback -- shared by every place one shows (Profile, Feed's workout
 * cards, Find People, Notifications, Settings' Personal Information, a trainer's client detail),
 * and by ExercisePhoto for a machine photo. A photo is drawn round at `size`; with none, or one
 * that fails to load (a deleted file), the initial or the person icon instead of a broken image
 * -- inside the call site's own container (its background, border and layout stay its own), or,
 * with `circle`, in a circle of `size` of its own.
 */
export function Avatar({
  uri,
  initial,
  size,
  iconSize,
  iconColor,
  initialStyle,
  circle,
  testID,
}: Props) {
  const [failed, setFailed] = useState(false);
  const reduceMotion = useReduceMotionPreference();

  useEffect(() => {
    setFailed(false);
  }, [uri]);

  if (uri && !failed) {
    return (
      <Image
        testID={testID}
        source={{ uri }}
        // Over the raised surface it fades in on, rather than popping in when it arrives (no
        // BlurHash is stored for a photo); at once under Reduce Motion.
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.surfaceRaised,
        }}
        transition={reduceMotion ? 0 : IMAGE_FADE_MS}
        contentFit="cover"
        cachePolicy="memory-disk"
        accessibilityRole="image"
        accessibilityLabel="Profile picture"
        onError={() => setFailed(true)}
      />
    );
  }

  // With a circle of its own, the circle carries the testID.
  const fallbackTestID = circle ? undefined : testID;
  const fallback = initial ? (
    <Text
      testID={fallbackTestID}
      style={initialStyle ?? (circle ? [styles.initial, { fontSize: size * 0.4 }] : undefined)}
    >
      {initial}
    </Text>
  ) : (
    <Feather testID={fallbackTestID} name="user" size={iconSize} color={iconColor} />
  );
  if (!circle) return fallback;
  return (
    <View
      testID={testID}
      style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}
      accessibilityRole="image"
      accessibilityLabel="Profile picture"
    >
      {fallback}
    </View>
  );
}

const styles = StyleSheet.create({
  // The picture's place, empty: the raised surface a photo fades in over.
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
    overflow: 'hidden',
  },
  initial: {
    ...typeScale.headline,
    color: colors.textSecondary,
  },
});
