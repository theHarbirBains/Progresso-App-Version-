import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Avatar, nameInitial } from '../design/Avatar';
import { colors, fonts } from '../design/theme';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { RankFramed } from '../social/RankFrame';
import { useAppTheme } from '../theme/appThemeContext';

/**
 * A client's picture as the Trainer Workspace shows it: in the frame of the highest rank they've
 * reached where the server hands one over (an active client with an account who shows their rank
 * -- social/RankFrame.tsx), else just the picture; and, while you're running a live workout for
 * them, a dot of the accent at its foot, breathing slowly (still under Reduce Motion). The row or
 * page it sits in says who they are and that they're live: this is decoration.
 */
export function ClientAvatar({
  name,
  avatarUrl,
  rankPeak,
  size,
  live = false,
  entrance = false,
  testID,
}: {
  name: string;
  avatarUrl?: string | null;
  rankPeak?: number | null;
  size: number;
  live?: boolean;
  /** The frame settles in as the page opens (a profile's top). */
  entrance?: boolean;
  testID?: string;
}) {
  const accent = useAppTheme().accent.accent;
  const framed = rankPeak !== undefined && rankPeak !== null;
  return (
    <View
      testID={testID}
      style={{ width: size, height: size }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <RankFramed
        peak={rankPeak}
        size={size}
        entrance={entrance}
        testID={testID ? `${testID}-frame` : undefined}
      >
        <Avatar
          uri={avatarUrl}
          initial={nameInitial(name)}
          size={size}
          iconSize={Math.round(size * 0.42)}
          iconColor={colors.textSecondary}
          initialStyle={[styles.initial, { fontSize: Math.round(size * 0.4) }]}
          circle
        />
      </RankFramed>
      {live ? (
        <LiveDot
          accent={accent}
          size={Math.max(10, Math.round(size * 0.24))}
          inset={framed ? size * 0.16 : 0}
        />
      ) : null}
    </View>
  );
}

function LiveDot({ accent, size, inset }: { accent: string; size: number; inset: number }) {
  const reduceMotion = useReduceMotionPreference();
  const breathe = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(breathe, { toValue: 0, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [breathe, reduceMotion]);
  const box = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View style={[styles.dotWrap, box, { right: inset, bottom: inset }]}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { borderRadius: size / 2, backgroundColor: accent },
          {
            opacity: breathe.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }),
            transform: [
              { scale: breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 2] }) },
            ],
          },
        ]}
      />
      <View style={[box, styles.dot, { backgroundColor: accent }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  initial: {
    fontFamily: fonts.display,
    color: colors.textSecondary,
  },
  dotWrap: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    borderWidth: 2,
    borderColor: colors.background,
  },
});
