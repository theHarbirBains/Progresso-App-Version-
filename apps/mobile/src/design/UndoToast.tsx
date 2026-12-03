import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { TextButton } from './Button';
import { Text } from './Text';
import { colors, radii, spacing, typeScale } from './theme';

/**
 * Something just removed, with a moment to take it back (Harbir's quality pass, 2026-12-03 --
 * undo toasts): a raised strip at the foot of the page saying what went, and Undo. It rises in
 * with a critically damped spring and fades back out; the page decides how long it waits (the
 * set removals' UNDO_MS, longer with VoiceOver, which hears it as it appears). Under Reduce
 * Motion it fades only.
 */
export function UndoToast({
  message,
  visible,
  onUndo,
  testID = 'undo-toast',
}: {
  message: string;
  visible: boolean;
  onUndo: () => void;
  testID?: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const shown = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const [mounted, setMounted] = useState(visible);
  // What it says stays while it fades out, even once the page has moved on.
  const [words, setWords] = useState(message);

  useEffect(() => {
    if (visible) {
      setWords(message);
      setMounted(true);
      AccessibilityInfo.announceForAccessibility(`${message}. Undo available.`);
      Animated.spring(shown, {
        toValue: 1,
        stiffness: 300,
        damping: 30,
        mass: 1,
        useNativeDriver: true,
      }).start();
      return;
    }
    Animated.timing(shown, { toValue: 0, duration: 160, useNativeDriver: true }).start(
      ({ finished }) => {
        if (finished) setMounted(false);
      },
    );
  }, [visible, message, shown]);

  if (!mounted) return null;
  return (
    <View pointerEvents="box-none" style={styles.layer}>
      <Animated.View
        testID={testID}
        accessibilityLiveRegion="polite"
        style={[
          styles.toast,
          {
            opacity: shown,
            transform: reduceMotion
              ? []
              : [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
          },
        ]}
      >
        <Text testID={`${testID}-message`} style={styles.message} numberOfLines={2}>
          {words}
        </Text>
        <TextButton testID={`${testID}-undo`} label="Undo" onPress={onUndo} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    borderRadius: radii.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineStrong,
    backgroundColor: colors.surfaceRaised,
  },
  message: {
    ...typeScale.subhead,
    color: colors.textPrimary,
    flex: 1,
  },
});
