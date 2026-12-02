import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAppTheme } from '../theme/appThemeContext';
import { GlassBackground } from './GlassBackground';
import { haptic } from './haptics';
import { HolidayLights } from './HolidayDecorations';
import { TabGlyph, type TabGlyphName } from './TabGlyph';
import { Text } from './Text';
import { colors, minTouchTarget, spacing, typeScale } from './theme';

export type BottomNavDestination =
  | 'feed'
  | 'train'
  | 'nutrition'
  | 'progress'
  | 'you'
  // The Trainer Workspace's tabs.
  | 'clients'
  | 'activity'
  | 'sessions';

/** The Trainer Workspace's tabs. Given, the bar shows these three in place of the five personal ones. */
export interface TrainerTabs {
  onNavigateClients: () => void;
  onNavigateActivity: () => void;
  onNavigateSessions: () => void;
}

interface NavItem {
  destination: BottomNavDestination;
  testID: string;
  label: string;
  /** One glyph per concept (Meet Day): a Feather glyph, or one Progresso draws on Feather's grid. */
  icon: keyof typeof Feather.glyphMap | { glyph: TabGlyphName };
  onPress: () => void;
  /** This tab's own accent when it's the active one -- Train and Nutrition each carry their mode's accent (the same neutral white by default since the black-and-white redesign, or the user's own custom choice per mode). Omit for a neutral tab (Feed/Progress/You), which uses `neutralAccentColor` instead. */
  accentColor?: string;
}

interface Props {
  /** The tab of the page you're on, or null on a page that belongs to none. */
  active: BottomNavDestination | null;
  /** The Trainer Workspace: its three tabs replace the five, and the bar's top edge turns amber. */
  trainerTabs?: TrainerTabs;
  onNavigateFeed: () => void;
  onNavigateTrain: () => void;
  onNavigateNutrition: () => void;
  onNavigateProgress: () => void;
  onNavigateYou: () => void;
  workoutAccentColor: string;
  nutritionAccentColor: string;
  /** The accent a mode-agnostic tab (Feed/Progress/You) uses when active -- whichever of Train/Nutrition the user was in most recently. */
  neutralAccentColor: string;
  paddingBottom: number;
  onLayout?: (event: LayoutChangeEvent) => void;
  testID?: string;
}

/** The Trainer Workspace's three tabs: a group for Clients, a pulse for Activity, a clock for Sessions. */
function trainerItems(tabs: TrainerTabs): NavItem[] {
  return [
    {
      destination: 'clients',
      testID: 'bottom-nav-clients',
      label: 'Clients',
      icon: 'users',
      onPress: tabs.onNavigateClients,
    },
    {
      destination: 'activity',
      testID: 'bottom-nav-activity',
      label: 'Activity',
      icon: 'activity',
      onPress: tabs.onNavigateActivity,
    },
    {
      destination: 'sessions',
      testID: 'bottom-nav-sessions',
      label: 'Sessions',
      icon: 'clock',
      onPress: tabs.onNavigateSessions,
    },
  ];
}

/**
 * THE bottom navigation -- the only one in the app, and the app's sole means
 * of switching between Train and Nutrition content now (there is no
 * Workout/Nutrition toggle any more -- see DESIGN.md's Feed/navigation
 * section). Five fixed tabs, each always the same label/icon regardless of
 * where you are: Feed (the landing screen/personal activity feed), Train,
 * Nutrition, Progress, You. Mounted once in App.tsx as a sibling of the whole
 * screen-stack navigator, so it persists across every push/pop.
 *
 * Normal in-flow layout (not an absolutely-positioned overlay) so the
 * navigator's content area is naturally sized to end above it -- no screen
 * ever needs its own bottom padding to clear it.
 *
 * Train and Nutrition each carry their own fixed accent, so the active tab's
 * colour is always the same regardless of which tab you came from. The
 * mode-agnostic tabs (Feed/Progress/You) use `neutralAccentColor` --
 * whichever of the two you were most recently in.
 *
 * In a trainer's Trainer Workspace (`trainerTabs`) the five become that
 * workspace's three -- Clients, Activity, Sessions -- in the same places and
 * style, and the bar's top edge is a thin line of the accent, so a glance at
 * the bottom of the screen says which workspace you're in.
 *
 * Navigation UI only: it calls back, it does not navigate. It is not a second
 * navigation system on top of the single stack navigator.
 */
export function BottomNavBar({
  active,
  trainerTabs,
  onNavigateFeed,
  onNavigateTrain,
  onNavigateNutrition,
  onNavigateProgress,
  onNavigateYou,
  workoutAccentColor,
  nutritionAccentColor,
  neutralAccentColor,
  paddingBottom,
  onLayout,
  testID,
}: Props) {
  const { decorating } = useAppTheme();
  const personal: NavItem[] = [
    {
      destination: 'feed',
      testID: 'bottom-nav-feed',
      label: 'Feed',
      icon: 'home',
      onPress: onNavigateFeed,
    },
    {
      destination: 'train',
      testID: 'bottom-nav-train',
      label: 'Workouts',
      icon: { glyph: 'dumbbell' },
      onPress: onNavigateTrain,
      accentColor: workoutAccentColor,
    },
    {
      destination: 'nutrition',
      testID: 'bottom-nav-nutrition',
      label: 'Nutrition',
      icon: { glyph: 'fork-knife' },
      onPress: onNavigateNutrition,
      accentColor: nutritionAccentColor,
    },
    {
      destination: 'progress',
      testID: 'bottom-nav-progress',
      label: 'Progress',
      icon: 'bar-chart-2',
      onPress: onNavigateProgress,
    },
    {
      destination: 'you',
      testID: 'bottom-nav-you',
      label: 'You',
      icon: 'user',
      onPress: onNavigateYou,
    },
  ];
  const items = trainerTabs ? trainerItems(trainerTabs) : personal;

  return (
    <View
      testID={testID ?? 'bottom-nav-bar'}
      style={[
        styles.bar,
        { paddingBottom },
        trainerTabs ? { borderTopColor: neutralAccentColor } : null,
      ]}
      onLayout={onLayout}
      accessibilityRole="tablist"
    >
      <GlassBackground variant="chrome" bordered={false} />
      {/* Through the holidays, lights along the top (Settings > Appearance > Holiday Decorations). */}
      {decorating ? <HolidayLights /> : null}
      {items.map((item) => {
        const selected = item.destination === active;
        const color = selected ? (item.accentColor ?? neutralAccentColor) : colors.textMuted;
        return (
          <Pressable
            key={item.destination}
            testID={item.testID}
            style={styles.item}
            onPress={() => {
              // Moving to another tab is a selection, felt as one; the tab you're on stays quiet.
              if (!selected) haptic('selection');
              item.onPress();
            }}
            accessibilityRole="tab"
            accessibilityLabel={item.label}
            accessibilityState={{ selected }}
          >
            {typeof item.icon === 'string' ? (
              <Feather name={item.icon} size={24} color={color} />
            ) : (
              <TabGlyph name={item.icon.glyph} color={color} />
            )}
            <Text style={[styles.label, { color }]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    borderTopColor: colors.glassBorderStrong,
    paddingTop: spacing.sm,
    overflow: 'hidden',
  },
  // A comfortable target: at least 56 wide and 48 tall (the 44pt minimum plus
  // room for the label).
  item: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minWidth: 56,
    minHeight: minTouchTarget + spacing.xs,
  },
  label: {
    ...typeScale.caption,
  },
});
