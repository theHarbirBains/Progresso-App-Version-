import { useContext, type ReactNode } from 'react';
import { ActivityIndicator, Animated, StyleSheet, View } from 'react-native';
import { balancedLines, Text } from './Text';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from './IconButton';
import { MenuButton, SideMenuContext } from './SideMenu';
import { TutorialTarget } from '../tutorials/TutorialProvider';
import { colors, minTouchTarget, spacing, typeScale } from './theme';

interface HeaderAction {
  icon: keyof typeof Feather.glyphMap;
  onPress: () => void;
  accessibilityLabel: string;
  disabled?: boolean;
  /** A small count badge on this action's corner -- see IconButton's own doc. */
  badgeCount?: number;
  testID?: string;
  /** What a first-time tutorial's step calls it, to point at it (tutorials/tutorials.ts). */
  tutorialTarget?: string;
}

interface Props {
  title?: string;
  subtitle?: string;
  /** Renders a standard back IconButton. Ignored if `leftAction` is given. */
  onBack?: () => void;
  /** A custom left action, for the rare screen that needs something other than Back. */
  leftAction?: HeaderAction;
  /** A second icon immediately after `leftAction`/the Back button, for a screen that needs two left-side actions (e.g. Feed's menu + search). Ignored if there's no primary left action to sit next to. */
  leftAction2?: HeaderAction;
  rightAction?: HeaderAction;
  /** A second icon after `rightAction` (e.g. Feed's "+" then a notifications bell), independent of whether `rightAction` itself is given. */
  rightAction2?: HeaderAction;
  /** Replaces `rightAction` with a spinner -- e.g. a header-level save in progress. */
  loading?: boolean;
  /** Default true: pads for the device's top safe area, matching Screen's own inset handling. */
  safeArea?: boolean;
  /** Something other than text in the title's place (e.g. Feed's workspace switcher); replaces title/subtitle when given. */
  titleContent?: ReactNode;
  /** A tab's own page: the title large and left-aligned, every action a bare glyph on the right. */
  large?: boolean;
  /**
   * With `large`: the page's scroll position (Screen's `scrollY`). The header becomes a compact
   * bar -- its actions, and the title small in the middle, fading in as the page's own
   * LargeTitle scrolls away, with a hairline under it once anything has gone under. A page pushed
   * onto another (the Exercise Library) keeps its Back on the bar's left (`onBack`).
   */
  scrollY?: Animated.Value;
  /**
   * The side menu's button, on the left (a tab's own page -- Harbir's call, 2026-12-03). Where
   * there's no side menu (a test), the room it would take.
   */
  menu?: boolean;
  /** What a first-time tutorial's step calls the menu button, to point at it. */
  menuTutorialTarget?: string;
  testID?: string;
}

/** How far the page scrolls before its large title has gone and the bar's small one is in. */
export const TITLE_COLLAPSED_AT = 44;

/**
 * A tab's own title, large, as the first thing on its page (Meet Day, iOS's large title): it
 * scrolls away with the page as the bar's small title fades in (AppHeader's `scrollY`), and a
 * pull past the top stretches it a little, from its left edge -- or, `centered` (Progress,
 * Harbir's call), centred on the page and stretching from its middle.
 */
export function LargeTitle({
  title,
  scrollY,
  centered = false,
  testID,
}: {
  title: string;
  scrollY: Animated.Value;
  centered?: boolean;
  testID?: string;
}) {
  const scale = scrollY.interpolate({
    inputRange: [-160, 0],
    outputRange: [1.1, 1],
    extrapolate: 'clamp',
  });
  const opacity = scrollY.interpolate({
    inputRange: [0, TITLE_COLLAPSED_AT],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  return (
    <Animated.View
      testID={testID}
      style={[
        styles.largeTitleRow,
        centered && styles.largeTitleRowCentered,
        { opacity, transform: [{ scale }] },
      ]}
    >
      <View style={[styles.largeTitleText, centered && styles.largeTitleTextCentered]}>
        <Text style={styles.largeTitle} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
      </View>
    </Animated.View>
  );
}

// Component Logic: a fixed three-slot row (left icon slot, flexible title
// column, right icon slot) where each icon slot renders its IconButton or
// an equal-width empty spacer -- never a fourth wrapper, never conditional
// row layouts -- so the title stays centered/aligned the same way whether
// or not either action is present, matching the symmetric-header pattern
// already used by the live-workout header.
export function AppHeader({
  title,
  subtitle,
  onBack,
  leftAction,
  leftAction2,
  rightAction,
  rightAction2,
  loading,
  safeArea = true,
  titleContent,
  large = false,
  scrollY,
  menu = false,
  menuTutorialTarget,
  testID,
}: Props) {
  const insets = useSafeAreaInsets();
  const hasMenu = useContext(SideMenuContext) !== null;

  // A tab's own page whose title is on the page (LargeTitle): a compact bar over it.
  if (large && scrollY) {
    const actions = [leftAction, leftAction2, rightAction2, rightAction].filter(
      (action): action is HeaderAction => Boolean(action),
    );
    const smallTitle = scrollY.interpolate({
      inputRange: [TITLE_COLLAPSED_AT - 16, TITLE_COLLAPSED_AT],
      outputRange: [0, 1],
      extrapolate: 'clamp',
    });
    const line = scrollY.interpolate({
      inputRange: [4, TITLE_COLLAPSED_AT],
      outputRange: [0, 1],
      extrapolate: 'clamp',
    });
    return (
      <View testID={testID} style={safeArea && { paddingTop: insets.top }}>
        <View style={styles.barRow}>
          {menu && !onBack && hasMenu ? (
            <View style={styles.barBack}>
              <Targeted id={menuTutorialTarget}>
                <MenuButton testID={testID ? `${testID}-menu` : undefined} />
              </Targeted>
            </View>
          ) : null}
          {onBack ? (
            <View style={styles.barBack}>
              <IconButton
                bare
                testID="app-header-back"
                icon="arrow-left"
                onPress={onBack}
                accessibilityLabel="Back"
              />
            </View>
          ) : null}
          <View
            testID={testID ? `${testID}-centre` : undefined}
            pointerEvents="box-none"
            style={styles.barCentre}
          >
            {titleContent ??
              (title ? (
                // VoiceOver reads the page's own large title; this is its echo.
                <Animated.View
                  testID={testID ? `${testID}-small-title` : undefined}
                  style={{ opacity: smallTitle }}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <Text style={styles.barTitle} numberOfLines={1}>
                    {title}
                  </Text>
                </Animated.View>
              ) : null)}
          </View>
          {loading ? <ActivityIndicator size="small" color={colors.textSecondary} /> : null}
          <View style={styles.largeActions}>
            {actions.map((action) => (
              <Targeted key={action.testID ?? action.icon} id={action.tutorialTarget}>
                <IconButton
                  bare
                  testID={action.testID}
                  icon={action.icon}
                  onPress={action.onPress}
                  accessibilityLabel={action.accessibilityLabel}
                  disabled={action.disabled}
                  badgeCount={action.badgeCount}
                />
              </Targeted>
            ))}
          </View>
        </View>
        <Animated.View
          testID={testID ? `${testID}-line` : undefined}
          style={[styles.barLine, { opacity: line }]}
        />
      </View>
    );
  }

  // A tab's own page (Meet Day): its title large and left-aligned on the screen's one left edge,
  // every action a bare glyph on the right -- no back arrow. What stands in for the title (a
  // trainer's workspace switcher) is centred across the whole header instead (Harbir's call).
  if (large) {
    const actions = [leftAction, leftAction2, rightAction2, rightAction].filter(
      (action): action is HeaderAction => Boolean(action),
    );
    return (
      <View
        testID={testID}
        style={[styles.largeRow, safeArea && { paddingTop: insets.top + spacing.sm }]}
      >
        {menu && hasMenu ? (
          <Targeted id={menuTutorialTarget}>
            <MenuButton testID={testID ? `${testID}-menu` : undefined} />
          </Targeted>
        ) : null}
        <View style={styles.titleColumn}>
          {titleContent ? null : (
            <>
              {title ? (
                <View style={styles.largeTitleText}>
                  <Text style={styles.largeTitle} numberOfLines={1} accessibilityRole="header">
                    {title}
                  </Text>
                </View>
              ) : null}
              {subtitle ? <Text style={styles.largeSubtitle}>{subtitle}</Text> : null}
            </>
          )}
        </View>
        {titleContent ? (
          <View
            testID={testID ? `${testID}-centre` : undefined}
            pointerEvents="box-none"
            style={styles.largeCentre}
          >
            {titleContent}
          </View>
        ) : null}
        {loading ? <ActivityIndicator size="small" color={colors.textSecondary} /> : null}
        <View style={styles.largeActions}>
          {actions.map((action) => (
            <Targeted key={action.testID ?? action.icon} id={action.tutorialTarget}>
              <IconButton
                bare
                testID={action.testID}
                icon={action.icon}
                onPress={action.onPress}
                accessibilityLabel={action.accessibilityLabel}
                disabled={action.disabled}
                badgeCount={action.badgeCount}
              />
            </Targeted>
          ))}
        </View>
      </View>
    );
  }
  const left =
    leftAction ??
    (onBack
      ? {
          icon: 'arrow-left' as const,
          onPress: onBack,
          accessibilityLabel: 'Back',
          testID: 'app-header-back',
        }
      : null);
  // leftAction2 needs a primary left action to sit next to (there's no
  // "second action, no first" case); rightAction2 doesn't have that
  // constraint since the primary right slot always renders something
  // (rightAction, the loading spinner, or a spacer) regardless.
  const showLeftSecondary = Boolean(left && leftAction2);
  const showRightSecondary = Boolean(rightAction2);
  // A one-word title ("Progresso", "@username") stays on one line, shrinking
  // to fit rather than breaking mid-word ("Progres / so") -- at the larger
  // iOS text sizes with four icons beside it, it can't fit at full size. A
  // title of several words still wraps between them.
  const titleFit =
    title && !/\s/.test(title.trim())
      ? { numberOfLines: 1, adjustsFontSizeToFit: true }
      : undefined;

  return (
    <View testID={testID} style={[styles.row, safeArea && { paddingTop: insets.top + spacing.md }]}>
      {menu ? (
        hasMenu ? (
          <Targeted id={menuTutorialTarget}>
            <MenuButton testID={testID ? `${testID}-menu` : undefined} bare={false} />
          </Targeted>
        ) : (
          <View style={styles.spacer} />
        )
      ) : left ? (
        <IconButton
          testID={left.testID}
          icon={left.icon}
          onPress={left.onPress}
          accessibilityLabel={left.accessibilityLabel}
          disabled={left.disabled}
          badgeCount={left.badgeCount}
        />
      ) : (
        <View style={styles.spacer} />
      )}

      {/* A real second left action, or -- when only the right side has one
          -- a blank spacer of the same width, so both sides stay equal and
          the title column (and its centered text) doesn't skew toward
          whichever side has more icons. */}
      {showLeftSecondary ? (
        <IconButton
          testID={leftAction2!.testID}
          icon={leftAction2!.icon}
          onPress={leftAction2!.onPress}
          accessibilityLabel={leftAction2!.accessibilityLabel}
          disabled={leftAction2!.disabled}
          badgeCount={leftAction2!.badgeCount}
        />
      ) : showRightSecondary ? (
        <View style={styles.spacer} />
      ) : null}

      <View style={styles.titleColumn}>
        {titleContent ?? (
          <>
            {title ? (
              <Text style={styles.title} {...balancedLines} {...titleFit}>
                {title}
              </Text>
            ) : null}
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </>
        )}
      </View>

      {loading ? (
        <View style={styles.spacer}>
          <ActivityIndicator size="small" color={colors.textSecondary} />
        </View>
      ) : rightAction ? (
        <Targeted id={rightAction.tutorialTarget}>
          <IconButton
            testID={rightAction.testID}
            icon={rightAction.icon}
            onPress={rightAction.onPress}
            accessibilityLabel={rightAction.accessibilityLabel}
            disabled={rightAction.disabled}
            badgeCount={rightAction.badgeCount}
          />
        </Targeted>
      ) : (
        <View style={styles.spacer} />
      )}

      {/* Mirrors the left side's own secondary-or-spacer slot above. */}
      {showRightSecondary ? (
        <Targeted id={rightAction2!.tutorialTarget}>
          <IconButton
            testID={rightAction2!.testID}
            icon={rightAction2!.icon}
            onPress={rightAction2!.onPress}
            accessibilityLabel={rightAction2!.accessibilityLabel}
            disabled={rightAction2!.disabled}
            badgeCount={rightAction2!.badgeCount}
          />
        </Targeted>
      ) : showLeftSecondary ? (
        <View style={styles.spacer} />
      ) : null}
    </View>
  );
}

/** A header control a first-time tutorial can point at (tutorials/TutorialProvider.tsx). */
function Targeted({ id, children }: { id: string | undefined; children: ReactNode }) {
  return id ? <TutorialTarget id={id}>{children}</TutorialTarget> : <>{children}</>;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    // Unlike Screen's widgets (deliberately edge-to-edge, see DESIGN.md's
    // Feed section), a header's title text and icons (the hamburger/side
    // menu, a '+', Back) read as cramped flush against the screen edge --
    // this keeps its own standard screen gutter instead.
    paddingHorizontal: spacing.xxl,
    paddingBottom: spacing.lg,
  },
  spacer: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleColumn: {
    flex: 1,
  },
  title: {
    ...typeScale.screenTitle,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    ...typeScale.body,
    color: colors.textSecondary,
    marginTop: 2,
    textAlign: 'center',
  },
  largeRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.xs,
    paddingLeft: spacing.lg,
    paddingRight: spacing.xs,
    paddingBottom: spacing.sm,
  },
  largeTitleText: {
    alignSelf: 'flex-start',
  },
  largeTitleTextCentered: {
    alignSelf: 'center',
  },
  largeTitle: {
    ...typeScale.largeTitle,
    color: colors.textPrimary,
  },
  largeSubtitle: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    marginTop: 2,
  },
  largeActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  // The compact bar over a page with its own LargeTitle: the actions on the right, a 44pt row.
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.xs,
    height: minTouchTarget,
    paddingRight: spacing.xs,
  },
  // Back, on the bar's left: everything else stays on the right.
  barBack: {
    marginRight: 'auto',
    paddingLeft: spacing.xs,
    zIndex: 1,
  },
  // Centred on the screen within the bar, whatever sits either side.
  barCentre: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barTitle: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  barLine: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.hairline,
  },
  // The page's own large title, on the screen's left edge; stretched from that edge by a pull.
  largeTitleRow: {
    paddingHorizontal: spacing.lg,
    transformOrigin: 'left center',
  },
  largeTitleRowCentered: {
    transformOrigin: 'center',
  },
  // Centred on the screen, level with the actions (their 44pt row), whatever sits either side.
  largeCentre: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: spacing.sm,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
