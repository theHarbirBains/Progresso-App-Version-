import { Feather } from '@expo/vector-icons';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type HostInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AppMenuRoute, AppMenuSection } from '../navigation/appMenuSections';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { withAlpha } from '../theme/accentColor';
import { haptic } from './haptics';
import { IconButton } from './IconButton';
import { Text } from './Text';
import { colors, minTouchTarget, spacing, typeScale } from './theme';

/** Where the menu button is on screen: the menu opens from it. */
export interface MenuAnchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface SideMenuContextValue {
  open: (anchor?: MenuAnchor) => void;
}

/** Lets a page's menu button open the one side menu mounted over the whole app (App.tsx). */
export const SideMenuContext = createContext<SideMenuContextValue | null>(null);

/** How long the button waits for its own position before opening from the usual place. */
const MEASURE_WAIT_MS = 60;

/**
 * The side menu's button, on the left of every tab's header (AppHeader's `menu`): three lines.
 * It opens the menu from where it is. Nothing at all outside the app's menu (a test, a sheet).
 */
export function MenuButton({
  testID = 'open-menu',
  bare = true,
}: {
  testID?: string;
  /** A glyph alone (a large header's), or in the plain header's button. */
  bare?: boolean;
}) {
  const menu = useContext(SideMenuContext);
  const ref = useRef<HostInstance>(null);
  if (!menu) return null;
  return (
    <View ref={ref} collapsable={false}>
      <IconButton
        bare={bare}
        testID={testID}
        icon="menu"
        accessibilityLabel="Open menu"
        onPress={() => {
          let opened = false;
          const openAt = (anchor?: MenuAnchor) => {
            if (opened) return;
            opened = true;
            menu.open(anchor);
          };
          const node = ref.current;
          if (node && typeof node.measureInWindow === 'function') {
            node.measureInWindow((x, y, width, height) =>
              openAt(width > 0 && height > 0 ? { x, y, width, height } : undefined),
            );
          }
          // A position that never comes (nothing measures here) never holds the menu back.
          setTimeout(() => openAt(), MEASURE_WAIT_MS);
        }}
      />
    </View>
  );
}

const CIRCLE = 44;
const ROW_GAP = spacing.sm;
const GROUP_GAP = spacing.md;
/** How far each row waits after the one above it as they roll out. */
const STAGGER_MS = 34;

interface Props {
  visible: boolean;
  /** The menu button it opened from; the usual top-left place without one. */
  anchor?: MenuAnchor;
  sections: AppMenuSection[];
  /** The page showing: its row is lit in the accent. */
  activeRoute: string | undefined;
  onNavigate: (route: AppMenuRoute) => void;
  onClose: () => void;
  accentColor: string;
  onAccentColor: string;
}

/**
 * The side menu (back at Harbir's request, 2026-12-03, in the style of the reference he sent): the
 * page dims, the menu button becomes a close, and the destinations roll out of the side (his
 * call): a column of round buttons down the left edge under the button, each rolling in from
 * beyond the screen's edge -- turning as it travels, as a wheel would, one after another top to
 * bottom -- and its name easing in beside it as it lands. The page showing is lit in the accent. A tap
 * on a row goes there; a tap anywhere else, the close, Android's back or VoiceOver's escape
 * closes it. Mounted once over the whole app (header, page and tab bar), it scrolls on a phone
 * too short for every row. Under Reduce Motion the rows just fade in and out.
 */
export function SideMenu({
  visible,
  anchor,
  sections,
  activeRoute,
  onNavigate,
  onClose,
  accentColor,
  onAccentColor,
}: Props) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotionPreference();
  const [mounted, setMounted] = useState(visible);
  const dim = useRef(new Animated.Value(0)).current;
  const rows = sections.flatMap((section, s) =>
    section.items.map((item) => ({ ...item, groupStart: s > 0 && item === section.items[0] })),
  );
  // One value per row, kept across opens.
  const pops = useRef<Animated.Value[]>([]);
  while (pops.current.length < rows.length) pops.current.push(new Animated.Value(0));

  const from = anchor ?? {
    x: spacing.lg,
    y: insets.top + spacing.xs,
    width: minTouchTarget,
    height: minTouchTarget,
  };
  // The circles line up under the button, never closer than 12pt to the screen's edge.
  const circleLeft = Math.max(spacing.md, from.x + from.width / 2 - CIRCLE / 2);
  const listTop = from.y + from.height + spacing.sm;

  useEffect(() => {
    const values = pops.current.slice(0, rows.length);
    if (visible) {
      setMounted(true);
      values.forEach((value) => value.stopAnimation());
      Animated.timing(dim, {
        toValue: 1,
        duration: reduceMotion ? 120 : 200,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
      if (reduceMotion) {
        Animated.parallel(
          values.map((value) =>
            Animated.timing(value, { toValue: 1, duration: 150, useNativeDriver: true }),
          ),
        ).start();
      } else {
        Animated.stagger(
          STAGGER_MS,
          values.map((value) =>
            // A wheel rolled in: it arrives with a touch of give, then settles upright.
            Animated.spring(value, {
              toValue: 1,
              stiffness: 260,
              damping: 21,
              mass: 1,
              useNativeDriver: true,
            }),
          ),
        ).start();
      }
      return;
    }
    if (!mounted) return;
    // Closing: everything goes at once, quickly, then the menu is gone.
    Animated.parallel([
      Animated.timing(dim, {
        toValue: 0,
        duration: reduceMotion ? 120 : 180,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }),
      // Rolling back out the way they came, all together.
      ...values.map((value) =>
        Animated.timing(value, {
          toValue: 0,
          duration: reduceMotion ? 120 : 180,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ),
    ]).start(({ finished }) => {
      if (finished) setMounted(false);
    });
    // Only when it opens or closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Android's back closes it.
  useEffect(() => {
    if (!visible) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  if (!mounted) return null;

  // How far a circle travels to roll in: from just beyond the screen's left edge.
  const travel = circleLeft + CIRCLE + spacing.sm;
  // A wheel turns its travel over its radius: from that far back, to upright as it lands.
  const turned = `${-Math.round(((travel / (CIRCLE / 2)) * 180) / Math.PI)}deg`;
  const rollIn = (pop: Animated.Value) => ({
    transform: [
      { translateX: pop.interpolate({ inputRange: [0, 1], outputRange: [-travel, 0] }) },
      { rotate: pop.interpolate({ inputRange: [0, 1], outputRange: [turned, '0deg'] }) },
    ],
  });
  // The name follows once its circle is nearly there.
  const labelIn = (pop: Animated.Value) => ({
    opacity: pop.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, 0, 1] }),
    transform: [{ translateX: pop.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }],
  });

  return (
    <View
      testID="side-menu"
      style={StyleSheet.absoluteFill}
      // The only thing VoiceOver reads while open; while it goes, already gone to it and to touch.
      accessibilityViewIsModal={visible}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
      onAccessibilityEscape={onClose}
      pointerEvents={visible ? 'auto' : 'none'}
    >
      <Animated.View style={[StyleSheet.absoluteFill, styles.dim, { opacity: dim }]}>
        <Pressable
          testID="side-menu-backdrop"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessible={false}
        />
      </Animated.View>

      {/* The button it opened from, now a close. */}
      <Animated.View
        style={[
          styles.close,
          { left: from.x, top: from.y, width: from.width, height: from.height, opacity: dim },
        ]}
      >
        <IconButton
          bare
          testID="side-menu-close"
          icon="x"
          onPress={onClose}
          accessibilityLabel="Close menu"
          color={colors.textPrimary}
        />
      </Animated.View>

      <ScrollView
        keyboardDismissMode="on-drag"
        style={[styles.list, { top: listTop }]}
        contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + spacing.lg }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Room around the rows closes it too. */}
        <Pressable style={styles.listFill} onPress={onClose} accessible={false}>
          {rows.map((row, i) => {
            const active = row.route === activeRoute;
            const pop = pops.current[i]!;
            return (
              <Animated.View
                key={row.route}
                testID={`side-menu-row-${row.route}`}
                style={[row.groupStart && styles.groupStart, reduceMotion && { opacity: pop }]}
              >
                <Pressable
                  testID={`side-menu-${row.route}`}
                  onPress={() => {
                    haptic('selection');
                    onNavigate(row.route);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={row.label}
                  accessibilityState={{ selected: active }}
                  style={[styles.row, { paddingLeft: circleLeft }]}
                >
                  {({ pressed }) => (
                    <>
                      <Animated.View
                        testID={`side-menu-circle-${row.route}`}
                        style={[
                          styles.circle,
                          active && { backgroundColor: accentColor, borderColor: accentColor },
                          pressed && !active && styles.circlePressed,
                          reduceMotion ? null : rollIn(pop),
                        ]}
                      >
                        <Feather
                          name={row.icon}
                          size={20}
                          color={active ? onAccentColor : colors.textPrimary}
                        />
                      </Animated.View>
                      <Animated.View style={reduceMotion ? null : labelIn(pop)}>
                        <Text style={[styles.label, pressed && styles.labelPressed]}>
                          {row.label}
                        </Text>
                      </Animated.View>
                    </>
                  )}
                </Pressable>
              </Animated.View>
            );
          })}
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  // The page, dimmed almost to the ground, still faintly there (deeper at Harbir's ask, 2026-12-03).
  dim: {
    backgroundColor: withAlpha(colors.background, 0.96),
  },
  close: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  listContent: {
    flexGrow: 1,
  },
  listFill: {
    flexGrow: 1,
    gap: ROW_GAP,
  },
  groupStart: {
    marginTop: GROUP_GAP,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.lg,
    paddingRight: spacing.xl,
  },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineStrong,
  },
  circlePressed: {
    backgroundColor: colors.surfaceRaised,
  },
  label: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  labelPressed: {
    color: colors.textSecondary,
  },
});
