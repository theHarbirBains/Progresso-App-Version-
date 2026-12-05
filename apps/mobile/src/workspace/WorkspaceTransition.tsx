import { useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Avatar } from '../design/Avatar';
import { haptic } from '../design/haptics';
import { Text } from '../design/Text';
import { colors, fonts, spacing, typeScale } from '../design/theme';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { withAlpha } from '../theme/accentColor';
import { useAppTheme } from '../theme/appThemeContext';
import { TrainerEmblem } from './TrainerEmblem';
import { WORKSPACES, type Workspace } from './WorkspaceContext';

/** A switch asked for: where to, and the point it grows from (the workspace pill's middle). */
export interface WorkspaceSwitchRequest {
  to: Workspace;
  origin?: { x: number; y: number };
  /** A new one each time, so the same workspace asked for twice plays twice. */
  key: number;
  /**
   * Settles once the workspace's first page has what to show (the Clients page, read from the
   * moment the switcher opened): the cover waits for it, so it lifts off a whole page.
   */
  ready?: Promise<void>;
}

const COVER_MS = 400;
const MARK_DELAY_MS = 120;
/** The least the cover holds once the workspace is in place, so its mark is seen. */
const MIN_HOLD_MS = 240;
/** The most it waits for the page: past it, the page shows with what it has. */
export const MAX_HOLD_MS = 1600;
const REVEAL_MS = 320;
const PING_MS = 720;
const FADE_MS = 200;
const MARK_SIZE = 112;

/**
 * Switching workspaces (Harbir's ask, 2026-12-05: "a more aesthetic and cool animation"): the
 * ground grows out of the workspace pill as a circle, rimmed in the accent, until it covers the
 * app; the workspace's mark -- the whistle medallion, or your own picture -- springs up in the
 * middle with its name, and a ring pings out from it as the other workspace is put in place
 * underneath; then the mark lifts away and the cover fades off the new workspace -- once its first
 * page is in (`ready`, at most MAX_HOLD_MS), so it lifts off a whole page rather than one still
 * filling in (Harbir's call, 2026-12-05). About a second, nothing can be tapped through it, and one
 * haptic marks the moment it lands. Under Reduce Motion the cover simply fades in and out.
 */
export function WorkspaceTransition({
  request,
  onCovered,
  onDone,
  avatarUrl,
  initial,
}: {
  request: WorkspaceSwitchRequest | null;
  /** The cover is whole: switch the workspace under it now. */
  onCovered: (to: Workspace) => void;
  onDone: () => void;
  avatarUrl?: string | null;
  initial: string | null;
}) {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReduceMotionPreference();
  const accent = useAppTheme().accent.accent;
  const cover = useRef(new Animated.Value(0)).current;
  const mark = useRef(new Animated.Value(0)).current;
  const ping = useRef(new Animated.Value(0)).current;
  const reveal = useRef(new Animated.Value(0)).current;
  // The latest callbacks, so a parent's re-render mid-switch never restarts it.
  const covered = useRef(onCovered);
  covered.current = onCovered;
  const done = useRef(onDone);
  done.current = onDone;
  const ready = useRef(request?.ready);
  ready.current = request?.ready;

  const key = request?.key;
  const to = request?.to;
  useEffect(() => {
    if (key === undefined || to === undefined) return undefined;
    cover.setValue(0);
    mark.setValue(0);
    ping.setValue(0);
    reveal.setValue(0);
    let running: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const land = () => {
      if (cancelled) return;
      covered.current(to);
      haptic('medium');
      AccessibilityInfo.announceForAccessibility?.(WORKSPACES[to].title);
    };
    // Once the workspace is in place: hold until its page is in (and drawn -- two frames), at least
    // MIN_HOLD_MS and at most MAX_HOLD_MS, then lift the cover.
    const holdThen = (lift: () => void) => {
      let lifted = false;
      let held = false;
      // Nothing to wait for (My Workspace starts from what it showed last): only the hold.
      let pageIn = !ready.current;
      const go = () => {
        if (lifted || cancelled) return;
        lifted = true;
        lift();
      };
      const maybe = () => {
        if (held && pageIn) go();
      };
      timers.push(
        setTimeout(() => {
          held = true;
          maybe();
        }, MIN_HOLD_MS),
        setTimeout(go, MAX_HOLD_MS),
      );
      void ready.current?.then(() =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            pageIn = true;
            maybe();
          }),
        ),
      );
    };

    if (reduceMotion) {
      mark.setValue(1);
      running = Animated.timing(cover, { toValue: 1, duration: FADE_MS, useNativeDriver: true });
      running.start(() => {
        land();
        if (cancelled) return;
        holdThen(() => {
          running = Animated.timing(reveal, {
            toValue: 1,
            duration: FADE_MS,
            useNativeDriver: true,
          });
          running.start(() => {
            if (!cancelled) done.current();
          });
        });
      });
    } else {
      running = Animated.parallel([
        Animated.timing(cover, {
          toValue: 1,
          duration: COVER_MS,
          easing: Easing.bezier(0.16, 1, 0.3, 1),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(MARK_DELAY_MS),
          // A touch of give as it lands, the one spring here that isn't critically damped.
          Animated.spring(mark, {
            toValue: 1,
            stiffness: 210,
            damping: 17,
            mass: 1,
            useNativeDriver: true,
          }),
        ]),
      ]);
      running.start(() => {
        land();
        if (cancelled) return;
        Animated.timing(ping, {
          toValue: 1,
          duration: PING_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
        holdThen(() => {
          running = Animated.timing(reveal, {
            toValue: 1,
            duration: REVEAL_MS,
            easing: Easing.bezier(0.4, 0, 0.2, 1),
            useNativeDriver: true,
          });
          running.start(() => {
            if (!cancelled) done.current();
          });
        });
      });
    }
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      running?.stop();
    };
  }, [key, to, reduceMotion, cover, mark, ping, reveal]);

  if (!request) return null;

  const info = WORKSPACES[request.to];
  // The circle grows from the pill (or, asked for from elsewhere, the top of the screen) until it
  // reaches the farthest corner.
  const origin = request.origin ?? { x: width / 2, y: 64 };
  const reach = Math.hypot(
    Math.max(origin.x, width - origin.x),
    Math.max(origin.y, height - origin.y),
  );
  const diameter = Math.ceil(reach * 2) + 4;
  const overlayOpacity = reveal.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });

  return (
    <Animated.View
      testID="workspace-transition"
      style={[StyleSheet.absoluteFill, styles.overlay, { opacity: overlayOpacity }]}
      // Nothing is tapped through a switch.
      pointerEvents="auto"
      accessibilityViewIsModal
    >
      {reduceMotion ? (
        <Animated.View style={[StyleSheet.absoluteFill, styles.ground, { opacity: cover }]} />
      ) : (
        <Animated.View
          style={[
            styles.circle,
            {
              width: diameter,
              height: diameter,
              borderRadius: diameter / 2,
              left: origin.x - diameter / 2,
              top: origin.y - diameter / 2,
              borderColor: withAlpha(accent, 0.7),
              transform: [
                { scale: cover.interpolate({ inputRange: [0, 1], outputRange: [0.02, 1] }) },
              ],
            },
          ]}
        />
      )}

      {/* The accent's glow behind the mark, coming up with the cover. */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: cover }]} pointerEvents="none">
        <Svg width={width} height={height}>
          <Defs>
            <RadialGradient id="workspaceGlow" cx="0.5" cy="0.44" r="0.5">
              <Stop offset="0" stopColor={accent} stopOpacity={0.3} />
              <Stop offset="0.55" stopColor={accent} stopOpacity={0.08} />
              <Stop offset="1" stopColor={accent} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={width} height={height} fill="url(#workspaceGlow)" />
        </Svg>
      </Animated.View>

      <Animated.View
        testID="workspace-transition-mark"
        style={[
          styles.middle,
          {
            opacity: mark.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
            transform: [
              {
                translateY: Animated.add(
                  mark.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }),
                  reveal.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }),
                ),
              },
              {
                scale: Animated.add(
                  mark.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }),
                  reveal.interpolate({ inputRange: [0, 1], outputRange: [0, 0.06] }),
                ),
              },
            ],
          },
        ]}
      >
        <View
          testID={
            request.to === 'trainer'
              ? 'workspace-transition-emblem'
              : 'workspace-transition-picture'
          }
          style={styles.markWell}
        >
          {/* The ping: one ring out from the mark as the workspace lands. */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.ping,
              {
                borderColor: accent,
                opacity: ping.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 0.7, 0] }),
                transform: [
                  { scale: ping.interpolate({ inputRange: [0, 1], outputRange: [1, 2.3] }) },
                ],
              },
            ]}
          />
          {request.to === 'trainer' ? (
            <TrainerEmblem size={MARK_SIZE} />
          ) : (
            <View style={[styles.picture, { borderColor: withAlpha(accent, 0.55) }]}>
              <Avatar
                uri={avatarUrl}
                initial={initial}
                size={MARK_SIZE - 8}
                iconSize={44}
                iconColor={colors.textSecondary}
                initialStyle={styles.initial}
                circle
              />
            </View>
          )}
        </View>
        <Text style={styles.title} accessibilityRole="header">
          {info.title}
        </Text>
        <Text style={styles.subtitle}>{info.subtitle}</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    zIndex: 1000,
    elevation: 1000,
  },
  ground: {
    backgroundColor: colors.background,
  },
  circle: {
    position: 'absolute',
    backgroundColor: colors.background,
    borderWidth: 2,
  },
  middle: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  markWell: {
    width: MARK_SIZE,
    height: MARK_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xl,
  },
  ping: {
    position: 'absolute',
    width: MARK_SIZE,
    height: MARK_SIZE,
    borderRadius: MARK_SIZE / 2,
    borderWidth: 2,
  },
  picture: {
    width: MARK_SIZE,
    height: MARK_SIZE,
    borderRadius: MARK_SIZE / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: colors.surfaceRaised,
  },
  initial: {
    fontFamily: fonts.display,
    fontSize: 44,
    color: colors.textSecondary,
  },
  title: {
    ...typeScale.title1,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
});
