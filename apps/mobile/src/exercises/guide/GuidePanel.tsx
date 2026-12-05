import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { Text } from '../../design/Text';
import { colors, radii, spacing, typeScale } from '../../design/theme';
import { withAlpha } from '../../theme/accentColor';
import { MUSCLE_GROUP_LABELS, type MuscleGroup } from '../muscleGroups';
import { MUSCLE_TILES } from '../muscleTiles.generated';

// The Exercise Guide's dark panel, part by part (ExerciseDemoGuide.tsx lays them out): its pages --
// Muscle Groups, and Setup where it has one -- then each part's heading, the steps, Key Tips and
// Common Mistakes.

/** A muscle tile's widest, and the room between tiles. */
const TILE_MAX = 76;
const TILE_GAP = spacing.md;

/**
 * The panel's pages, swiped between (Muscle Groups, then Setup where it has one), with a dot each
 * under them -- the one showing in the accent. One page, no dots.
 */
export function Pages({
  pages,
  width,
  accent,
  testID,
}: {
  pages: ReactNode[];
  width: number;
  accent: string;
  testID: string;
}) {
  const [index, setIndex] = useState(0);
  const pager = useRef<ScrollViewInstance>(null);
  const go = (to: number) => {
    const next = Math.max(0, Math.min(pages.length - 1, to));
    pager.current?.scrollTo({ x: next * width, animated: true });
    setIndex(next);
  };
  return (
    <View style={styles.pages}>
      <ScrollView
        ref={pager}
        keyboardDismissMode="on-drag"
        testID={`${testID}-pages`}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEnabled={pages.length > 1}
        onMomentumScrollEnd={(event) =>
          setIndex(Math.round(event.nativeEvent.contentOffset.x / Math.max(1, width)))
        }
      >
        {pages.map((page, i) => (
          <View key={i} testID={`${testID}-page-${i}`} style={[styles.pageSlot, { width }]}>
            {page}
          </View>
        ))}
      </ScrollView>
      {pages.length > 1 ? (
        <View
          testID={`${testID}-dots`}
          style={styles.dots}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={`Page ${index + 1} of ${pages.length}`}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(event) =>
            go(index + (event.nativeEvent.actionName === 'increment' ? 1 : -1))
          }
        >
          {pages.map((_, i) => (
            <Pressable key={i} onPress={() => go(i)} hitSlop={8} accessible={false}>
              <View
                testID={`${testID}-dot-${i}`}
                style={[styles.dot, i === index && { backgroundColor: accent }]}
              />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Muscle Groups: the group it's for, Primary, then a hairline and the groups it also works,
 * Secondary -- each on Harbir's figure (Browse by Muscle's, a woman's for a woman), its muscles
 * lit in chalk, a secondary one fainter (the Exercise Guide's Meet Day). The tiles share the row,
 * never wider than they need.
 */
export function MuscleGroups({
  primary,
  secondary,
  sex,
  width,
  testID,
}: {
  primary: MuscleGroup | null;
  secondary: readonly MuscleGroup[];
  sex: 'male' | 'female';
  width: number;
  testID: string;
}) {
  const tiles = [
    ...(primary ? [{ group: primary, role: 'Primary' as const }] : []),
    ...secondary.map((group) => ({ group, role: 'Secondary' as const })),
  ];
  const parted = primary !== null && secondary.length > 0;
  const room = width - (tiles.length - 1) * TILE_GAP - (parted ? TILE_GAP + 1 : 0);
  const side = Math.floor(Math.min(TILE_MAX, room / Math.max(1, tiles.length)));
  return (
    <View testID={testID}>
      <Text style={styles.pageTitle} accessibilityRole="header">
        Muscle Groups
      </Text>
      <View style={styles.tiles}>
        {tiles.map(({ group, role }, i) => (
          <View key={group} style={styles.tileRow}>
            {parted && i === 1 ? <View style={styles.tileRule} /> : null}
            <MuscleTile
              group={group}
              role={role}
              sex={sex}
              side={side}
              testID={`${testID}-${group}`}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

function MuscleTile({
  group,
  role,
  sex,
  side,
  testID,
}: {
  group: MuscleGroup;
  role: 'Primary' | 'Secondary';
  sex: 'male' | 'female';
  side: number;
  testID: string;
}) {
  const art = MUSCLE_TILES[sex][group];
  const name = MUSCLE_GROUP_LABELS[group];
  const ink = role === 'Primary' ? colors.chalk : withAlpha(colors.chalk, 0.45);
  return (
    <View
      testID={testID}
      style={[styles.tile, { width: side }]}
      accessible
      accessibilityLabel={`${name}, ${role.toLowerCase()}`}
    >
      <View style={[styles.tileArt, { width: side, height: Math.round(side * 1.08) }]}>
        {art ? (
          <>
            <Image
              source={art.figure}
              style={styles.tileImage}
              contentFit="contain"
              accessibilityIgnoresInvertColors
            />
            <Image
              source={art.muscle}
              tintColor={ink}
              style={styles.tileImage}
              contentFit="contain"
              accessibilityIgnoresInvertColors
            />
          </>
        ) : (
          <Feather name="activity" size={22} color={ink} />
        )}
      </View>
      <Text style={styles.tileName} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {name}
      </Text>
      <Text style={styles.tileRole}>{role}</Text>
    </View>
  );
}

/** Setup: how it's held, what's held and how it's loaded -- a block each, side by side. */
export function Setup({
  facts,
  testID,
}: {
  facts: { label: string; value: string }[];
  testID: string;
}) {
  return (
    <View testID={testID}>
      <Text style={styles.pageTitle} accessibilityRole="header">
        Setup
      </Text>
      <View style={styles.facts}>
        {facts.map((fact) => (
          <View
            key={fact.label}
            testID={`${testID}-${fact.label.toLowerCase()}`}
            style={styles.fact}
            accessible
            accessibilityLabel={`${fact.label}: ${fact.value}`}
          >
            <Text style={styles.factLabel}>{fact.label}</Text>
            <Text style={styles.factValue} numberOfLines={3}>
              {fact.value}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** A part of the panel: its name between two hairlines (Harbir's reference). */
export function Heading({ title, testID }: { title: string; testID: string }) {
  return (
    <View testID={testID} style={styles.heading}>
      <View style={styles.headingRule} />
      <Text style={styles.headingText} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.headingRule} />
    </View>
  );
}

/** The steps, numbered. */
export function Steps({ steps, testID }: { steps: readonly string[]; testID: string }) {
  return (
    <View testID={`${testID}-steps`} style={styles.list}>
      {steps.map((text, i) => (
        <View key={i} testID={`${testID}-step-${i + 1}`} style={styles.step}>
          <Text style={styles.stepNumber}>{i + 1}.</Text>
          <Text style={styles.stepText}>{text}</Text>
        </View>
      ))}
    </View>
  );
}

/** Key Tips (a chalk tick each) or Common Mistakes (a red cross each). */
export function Cues({
  items,
  kind,
  testID,
}: {
  items: readonly string[];
  kind: 'do' | 'avoid';
  testID: string;
}) {
  return (
    <View testID={testID} style={styles.list}>
      {items.map((item) => (
        <View key={item} style={styles.cue}>
          <Feather
            name={kind === 'do' ? 'check' : 'x'}
            size={16}
            color={kind === 'do' ? colors.chalk : colors.destructive}
            style={styles.cueMark}
          />
          <Text style={styles.cueText}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pages: {
    gap: spacing.md,
  },
  pageSlot: {
    paddingHorizontal: spacing.xl,
  },
  pageTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  tiles: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: TILE_GAP,
  },
  tileRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: TILE_GAP,
  },
  // Between the primary and the secondaries.
  tileRule: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: colors.hairlineStrong,
    marginBottom: spacing.xxl,
  },
  tile: {
    alignItems: 'center',
    gap: 2,
  },
  tileArt: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surfaceRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.glassBorderStrong,
    overflow: 'hidden',
    marginBottom: spacing.xs,
  },
  tileImage: {
    position: 'absolute',
    top: spacing.xs,
    left: spacing.xs,
    right: spacing.xs,
    bottom: spacing.xs,
  },
  tileName: {
    ...typeScale.footnote,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  tileRole: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
  facts: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  fact: {
    flex: 1,
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surfaceRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.glassBorderStrong,
  },
  factLabel: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  factValue: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  dots: {
    flexDirection: 'row',
    alignSelf: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: colors.textMuted,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    marginTop: spacing.xxl,
    marginBottom: spacing.md,
  },
  headingRule: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.hairlineStrong,
  },
  headingText: {
    ...typeScale.headline,
    color: colors.textSecondary,
  },
  list: {
    paddingHorizontal: spacing.xl,
    gap: spacing.md,
  },
  step: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  stepNumber: {
    ...typeScale.reading,
    color: colors.textMuted,
    minWidth: 22,
  },
  stepText: {
    ...typeScale.reading,
    color: colors.textSecondaryBright,
    flex: 1,
  },
  cue: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  cueMark: {
    marginTop: 3,
  },
  cueText: {
    ...typeScale.subhead,
    color: colors.textSecondaryBright,
    flex: 1,
  },
});
