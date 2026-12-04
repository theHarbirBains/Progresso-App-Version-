import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Press } from '../design/Press';
import { Text } from '../design/Text';
import { colors, fonts, radii, spacing, typeScale } from '../design/theme';
import { FoodImage } from './FoodImage';
import type { FoodLogRow } from './foodLogQueries';
import { amountText, servingMeasures } from './logQuantity';
import { wholeFigure } from './wholeFigures';

/**
 * A food card's width. About one and a half show across a phone, so the row plainly carries on
 * to the side.
 */
export const FOOD_CARD_WIDTH = 216;
const CARD_GAP = spacing.sm;
const PICTURE = 52;

/** The three macros, each by its letter. */
const MACROS = [
  { key: 'protein', letter: 'P', of: (log: FoodLogRow) => log.proteinG },
  { key: 'carbs', letter: 'C', of: (log: FoodLogRow) => log.carbsG },
  { key: 'fat', letter: 'F', of: (log: FoodLogRow) => log.fatG },
] as const;

// A food landing in the row: a soft, nearly critically damped spring (damping ratio about 0.9, a
// 0.4 s response), from a little smaller and faded to its place.
const LANDING = { stiffness: 247, damping: 28, mass: 1, useNativeDriver: true } as const;

/** A quiet tile after the foods: Copy Yesterday, Log Food. */
export interface FoodCarouselShortcut {
  key: string;
  testID: string;
  label: string;
  spoken: string;
  icon: keyof typeof Feather.glyphMap;
  onPress: () => void;
}

interface Props {
  logs: FoodLogRow[];
  accentColor: string;
  /** A food tapped: its sheet, to change the amount or delete it. */
  onOpen: (log: FoodLogRow) => void;
  /** VoiceOver's Delete, on each card. */
  onDelete: (log: FoodLogRow) => void;
  shortcuts: FoodCarouselShortcut[];
  /** How far the row reaches past its card's padding, so the cards scroll right to its edges. */
  bleed: number;
  /** Marks where a sideways drag belongs to the foods, not the page's turn of the day. */
  swipeZone: {
    onTouchStart: () => void;
    onTouchEnd: () => void;
    onTouchCancel: () => void;
  };
  reduceMotion: boolean;
  /**
   * Whether the page is in view. A food logged from another page lands once the page is back in
   * view, so it's seen arriving; meanwhile its place waits empty.
   */
  focused?: boolean;
  testID?: string;
}

/**
 * A food card that lands (Meet Day's "food lands"): one logged since the row first showed springs
 * in from a little smaller, once the page is in view. Every other card is simply there. Under
 * Reduce Motion nothing moves.
 */
function Landing({
  landing,
  play,
  reduceMotion,
  testID,
  children,
}: {
  landing: boolean;
  play: boolean;
  reduceMotion: boolean;
  testID: string;
  children: ReactNode;
}) {
  const [arrival] = useState(() => new Animated.Value(landing && !reduceMotion ? 0 : 1));
  useEffect(() => {
    if (!play) return undefined;
    const spring = Animated.spring(arrival, { toValue: 1, ...LANDING });
    spring.start();
    return () => spring.stop();
  }, [play, arrival]);
  return (
    <Animated.View
      testID={testID}
      style={{
        opacity: arrival,
        transform: [{ scale: arrival.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

/** A log's amount as it was typed, or in servings: "2 cookies", "150 g", "1 serving". */
export function logAmountText(log: FoodLogRow): string {
  return amountText(
    log.enteredAmount ?? log.quantity,
    log.enteredUnit ?? 'servings',
    servingMeasures(log).pieces,
  );
}

/**
 * The day's foods as a row of cards, scrolled sideways either way, in the order they were logged
 * (Meet Day): each its picture, its name, its calories in mono with the amount beside them, and
 * its protein, carbs and fat by their letters. A tap opens it (its amount, Delete). Copy Yesterday
 * and Log Food follow the foods as quiet outlined tiles. A food logged since the row showed is
 * scrolled into view and lands there.
 */
export function FoodCarousel({
  logs,
  accentColor,
  onOpen,
  onDelete,
  shortcuts,
  bleed,
  swipeZone,
  reduceMotion,
  focused = true,
  testID = 'nutrition-today-foods-scroll',
}: Props) {
  const scroll = useRef<ScrollViewInstance>(null);
  // The foods already shown: one that wasn't is new, and comes into view. The first render only
  // records them.
  const known = useRef<Set<string> | null>(null);
  const shown = known.current;
  useEffect(() => {
    const before = known.current;
    known.current = new Set(logs.map((log) => log.id));
    if (!before) return;
    const index = logs.findIndex((log) => !before.has(log.id));
    if (index < 0) return;
    scroll.current?.scrollTo({ x: index * (FOOD_CARD_WIDTH + CARD_GAP), animated: !reduceMotion });
  }, [logs, reduceMotion]);

  return (
    <View {...swipeZone} style={[styles.zone, { marginHorizontal: -bleed }]}>
      <ScrollView
        ref={scroll}
        horizontal
        keyboardDismissMode="on-drag"
        testID={testID}
        style={styles.scroll}
        contentContainerStyle={[styles.row, { paddingHorizontal: bleed }]}
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToOffsets={logs.map((_, index) => index * (FOOD_CARD_WIDTH + CARD_GAP))}
        keyboardShouldPersistTaps="handled"
      >
        {logs.map((log) => {
          const amount = logAmountText(log);
          const calories = wholeFigure(log.calories);
          return (
            <Landing
              key={log.id}
              landing={shown !== null && !shown.has(log.id)}
              play={focused}
              reduceMotion={reduceMotion}
              testID={`food-log-landing-${log.id}`}
            >
              <Pressable
                testID={`food-log-row-${log.id}`}
                onPress={() => onOpen(log)}
                style={({ pressed }) => [styles.card, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={`${log.foodNameSnapshot}, ${amount}: ${calories} calories, ${wholeFigure(
                  log.proteinG,
                )} grams protein, ${wholeFigure(log.carbsG)} grams carbs, ${wholeFigure(log.fatG)} grams fat`}
                accessibilityHint="Opens it, to change the amount or delete it."
                accessibilityActions={[{ name: 'delete', label: 'Delete' }]}
                onAccessibilityAction={(event) => {
                  if (event.nativeEvent.actionName === 'delete') onDelete(log);
                }}
              >
                <FoodImage
                  testID={`food-log-image-${log.id}`}
                  uri={log.imageUrl}
                  name={log.foodNameSnapshot}
                  size={PICTURE}
                />
                <View style={styles.info}>
                  <Text style={styles.name} numberOfLines={1}>
                    {log.foodNameSnapshot}
                  </Text>
                  <View style={styles.calorieLine}>
                    <Text style={styles.calories}>
                      {calories}
                      <Text style={styles.calorieUnit}> cal</Text>
                    </Text>
                    <Text
                      testID={`food-log-amount-${log.id}`}
                      style={styles.amount}
                      numberOfLines={1}
                    >
                      {amount}
                    </Text>
                  </View>
                  <Text style={styles.macros} numberOfLines={1}>
                    {MACROS.map((macro, index) => (
                      <Text key={macro.key}>
                        {index > 0 ? '  ' : ''}
                        <Text style={styles.macroLetter}>{macro.letter}</Text>{' '}
                        <Text style={styles.macroValue}>{wholeFigure(macro.of(log))}</Text>
                      </Text>
                    ))}
                  </Text>
                </View>
              </Pressable>
            </Landing>
          );
        })}
        {shortcuts.map((shortcut) => (
          <Press
            key={shortcut.key}
            testID={shortcut.testID}
            onPress={shortcut.onPress}
            style={styles.shortcut}
            accessibilityRole="button"
            accessibilityLabel={shortcut.spoken}
          >
            <Feather name={shortcut.icon} size={18} color={accentColor} />
            <Text style={styles.shortcutLabel} numberOfLines={2}>
              {shortcut.label}
            </Text>
          </Press>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  // Whatever height the foods card has left -- the row sits at its top, as tall as its cards:
  // the row never grows past them, so Copy Yesterday and Log Food stand exactly a card's height
  // (Harbir's call, 2026-12-04 -- stretched to the room left, they stood taller than the foods).
  zone: {
    flexGrow: 1,
  },
  scroll: {
    flexGrow: 0,
  },
  row: {
    gap: CARD_GAP,
  },
  card: {
    width: FOOD_CARD_WIDTH,
    minHeight: PICTURE + 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineStrong,
    backgroundColor: colors.surface,
  },
  // A card lights while it's pressed, as a row does.
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },
  info: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  name: {
    ...typeScale.subhead,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
  },
  calorieLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  calories: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
  calorieUnit: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  amount: {
    ...typeScale.footnote,
    color: colors.textMuted,
    flexShrink: 1,
  },
  macros: {
    ...typeScale.figureS,
  },
  macroLetter: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  macroValue: {
    ...typeScale.figureS,
    color: colors.textSecondary,
  },
  // Copy Yesterday and Log Food: narrow outlined tiles, like the ways to log above, as tall as the
  // food cards beside them (the row's height -- never less than a card's).
  shortcut: {
    width: 84,
    minHeight: PICTURE + 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 2,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineStrong,
  },
  shortcutLabel: {
    ...typeScale.footnote,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
    textAlign: 'center',
  },
});
