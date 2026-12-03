import { StyleSheet, View } from 'react-native';
import { Card } from '../design/Card';
import { HeroFigure, StatStrip } from '../design/StatStrip';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { FoodImage } from './FoodImage';
import { wholeFigure } from './wholeFigures';
import { photoCredit } from './foodSource';

interface FoodFactsTestIDs {
  summary?: string;
  serving?: string;
  calories?: string;
  protein?: string;
  carbs?: string;
  fat?: string;
  attribution?: string;
  source?: string;
}

interface Props {
  /** Used to choose the food's glyph when it has no photo. */
  name: string;
  /** The food's real photo, when it has one. */
  imageUrl?: string | null;
  servingSize: number;
  servingUnit: string;
  /** The serving as its source words it ("100 g · 1 medium ≈ 110 g"); shown instead of size and unit. */
  servingLabel?: string | null;
  calories: number;
  /** null = the provider genuinely didn't report it -- shown as "—", never a fabricated 0. */
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  /** Open Food Facts' ODbL license asks integrations to credit the source. */
  showAttribution: boolean;
  /** Where the figures come from (foodSource.ts), shown when there's no Open Food Facts credit. */
  sourceText?: string | null;
  testIDs?: FoodFactsTestIDs;
}

function formatMacro(value: number | null): string {
  return value === null ? '—' : `${wholeFigure(value)} g`;
}

interface FoodMacrosProps {
  /** null = not reported (or, on the log step, no amount yet) -- shown as "—", never a fabricated 0. */
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  testIDs?: Pick<FoodFactsTestIDs, 'protein' | 'carbs' | 'fat'>;
  testID?: string;
}

/**
 * Protein / carbs / fat as one strip of mono figures between hairlines (Meet Day) -- FoodFacts'
 * and the log step's. One not reported (or, on the log step, no amount yet) is "—", never 0.
 */
export function FoodMacros({ proteinG, carbsG, fatG, testIDs = {}, testID }: FoodMacrosProps) {
  const macros = [
    { label: 'Protein', value: proteinG, testID: testIDs.protein },
    { label: 'Carbs', value: carbsG, testID: testIDs.carbs },
    { label: 'Fat', value: fatG, testID: testIDs.fat },
  ];
  return (
    <View testID={testID} style={styles.macros}>
      <StatStrip
        figures={macros.map((macro) => ({
          value: formatMacro(macro.value),
          label: macro.label,
          valueTestID: macro.testID,
          accessibilityLabel:
            macro.value === null
              ? `${macro.label}, not given`
              : `${macro.label}, ${wholeFigure(macro.value)} grams`,
        }))}
      />
    </View>
  );
}

// One food's nutrition at a glance -- Search Food's detail (a scanned product
// opens straight on LogFoodStep, which shares FoodMacros), in Meet Day: the one
// hero card holds the food's picture (its photo, or a category glyph) and its
// calories as the page's big mono figure, the serving under them; then protein /
// carbs / fat as one strip of figures. The Open Food Facts credit sits beneath.
export function FoodFacts({
  name,
  imageUrl,
  servingSize,
  servingUnit,
  servingLabel,
  calories,
  proteinG,
  carbsG,
  fatG,
  showAttribution,
  sourceText,
  testIDs = {},
}: Props) {
  return (
    <View style={styles.stack}>
      <Card hero testID={testIDs.summary}>
        <View style={styles.summaryRow}>
          <FoodImage testID="food-facts-image" uri={imageUrl} name={name} size={88} zoomable />
          <View style={styles.summaryBody}>
            <HeroFigure
              testID={testIDs.calories}
              value={String(wholeFigure(calories))}
              tail=" cal"
              label={
                <Text testID={testIDs.serving} style={styles.serving}>
                  Serving: {servingLabel?.trim() || `${servingSize} ${servingUnit}`}
                </Text>
              }
            />
          </View>
        </View>
      </Card>

      <FoodMacros proteinG={proteinG} carbsG={carbsG} fatG={fatG} testIDs={testIDs} />

      {showAttribution ? (
        <Text testID={testIDs.attribution} style={styles.attribution}>
          Data from Open Food Facts
        </Text>
      ) : sourceText ? (
        <Text testID={testIDs.source} style={styles.attribution}>
          Source: {sourceText}
          {photoCredit(imageUrl) ? ` · ${photoCredit(imageUrl)}` : ''}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: spacing.lg,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  summaryBody: {
    flex: 1,
  },
  serving: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  // Protein / carbs / fat: one strip between hairlines.
  macros: {
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
  },
  attribution: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
});
